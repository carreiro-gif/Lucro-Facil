import express, { type Request, type Response, type NextFunction } from "express";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { getAdminDb, hasExplicitAdminCredentials, verifyBearerToken, type VerifiedCaller } from "./firebaseAdmin.js";
import {
  DEFAULT_ADMIN_EMAIL,
  SlidingWindowRateLimiter,
  computeEffectiveSubscriptionState,
  isOriginAllowed,
  isSimulationEndpointAllowed,
  isValidFirestoreId,
  processVerifiedStoneWebhookEvent,
  resolveSafeAppOrigin,
  validateChatInput,
  validatePlanAndCycle,
  verifyStoneEventWithPagarmeApi,
  verifyStoneSignatureOrSecret,
} from "./security.js";
import brendiWebhookHandler from "./brendi-webhook.js";
import { runBrendiRecovery } from "./brendi-recovery.js";

interface AuthenticatedRequest extends Request {
  authUser?: VerifiedCaller;
  rawBody?: Buffer;
}

const app = express();
app.set("trust proxy", 1);
const PORT = Number(process.env.PORT) || 3000;

const chatLimiter = new SlidingWindowRateLimiter(20, 60_000);
const paymentLimiter = new SlidingWindowRateLimiter(10, 60_000);
const statusLimiter = new SlidingWindowRateLimiter(30, 60_000);
const webhookLimiter = new SlidingWindowRateLimiter(120, 60_000);
const recoveryLimiter = new SlidingWindowRateLimiter(5, 60_000);

function getClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || "unknown";
}

// Strict CORS allowlist middleware (no wildcard '*' on API endpoints)
app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = typeof req.headers.origin === "string" ? req.headers.origin : undefined;
  const host = typeof req.headers.host === "string" ? req.headers.host : undefined;

  if (origin) {
    res.setHeader("Vary", "Origin");
    if (!isOriginAllowed(origin, host)) {
      if (req.path.startsWith("/api/")) {
        res.status(403).json({ error: "Origem não autorizada." });
        return;
      }
    } else {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
      res.setHeader("Access-Control-Max-Age", "600");
    }
  }

  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }

  next();
});

app.use(
  express.json({
    limit: "512kb",
    verify: (req: AuthenticatedRequest, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    req.authUser = await verifyBearerToken(req.headers.authorization);
    next();
  } catch {
    res.status(401).json({ error: "Autenticação necessária." });
  }
}

async function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const caller = req.authUser;
  if (!caller) {
    res.status(401).json({ error: "Autenticação necessária." });
    return;
  }

  if (caller.email === DEFAULT_ADMIN_EMAIL) {
    next();
    return;
  }

  try {
    const db = getAdminDb();
    const userSnap = await db.collection("users").doc(caller.uid).get();
    if (userSnap.exists && userSnap.data()?.role === "admin") {
      next();
      return;
    }
  } catch {
    // Fall through to 403 if role cannot be verified
  }

  res.status(403).json({ error: "Acesso restrito a administradores." });
}

// 1. Authenticated AI Chat Proxy (Xande)
app.post("/api/chat", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const uid = req.authUser!.uid;
  const rate = chatLimiter.consume(`chat:${uid}`);
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSeconds));
    res.status(429).json({ error: "Limite temporário de mensagens atingido. Aguarde alguns segundos." });
    return;
  }

  const parsed = validateChatInput(req.body);
  if ("error" in parsed) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("[XANDE-API] GEMINI_API_KEY ausente no ambiente do servidor.");
    res.status(503).json({
      error: "Serviço do consultor temporariamente indisponível no servidor.",
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });

    const chat = ai.chats.create({
      model: "gemini-3.5-flash",
      config: {
        systemInstruction: parsed.systemInstruction,
        temperature: 0.7,
      },
    });

    const responseStream = await chat.sendMessageStream({ message: parsed.fullPrompt });

    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Transfer-Encoding", "chunked");

    for await (const chunk of responseStream) {
      if (chunk.text) {
        res.write(chunk.text);
      }
    }
    res.end();
  } catch (error: any) {
    console.error("[XANDE-API] Falha ao processar consulta:", error?.message || "Erro interno");
    if (!res.headersSent) {
      res.status(500).json({
        error: "Erro ao processar conversa com o consultor.",
      });
    }
  }
});

// 2. Authenticated Checkout Creation (Stone / Pagar.me V5)
app.post("/api/create-payment", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const caller = req.authUser!;
  const rate = paymentLimiter.consume(`payment:${caller.uid}`);
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSeconds));
    res.status(429).json({ error: "Muitas tentativas de checkout. Aguarde um instante." });
    return;
  }

  const validation = validatePlanAndCycle(req.body?.plan, req.body?.billingCycle);
  if ("error" in validation) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const { plan, billingCycle, entry, priceCents } = validation;
  const isYearly = billingCycle === "yearly";

  const apiKey = process.env.STONE_SECRET_KEY;
  if (!apiKey) {
    console.error("[STONE-API] STONE_SECRET_KEY não configurada.");
    res.status(503).json({
      error: "Gateway de pagamento não configurado no servidor.",
    });
    return;
  }

  const safeOrigin = resolveSafeAppOrigin(
    typeof req.headers.origin === "string" ? req.headers.origin : undefined,
    typeof req.headers.host === "string" ? req.headers.host : undefined,
    req.protocol
  );

  const authHeader = "Basic " + Buffer.from(apiKey.trim() + ":").toString("base64");
  const payload = {
    payment_method: "checkout",
    currency: "BRL",
    interval: isYearly ? "year" : "month",
    interval_count: 1,
    customer: {
      name: `Cliente Cardápio Blindado - ${caller.uid.slice(0, 12)}`,
      email: caller.email || "comercial@lucrofacil.pro",
      type: "individual",
      document: "11111111111",
    },
    items: [
      {
        description: `Assinatura Cardápio Blindado - Plano ${entry.name} (${isYearly ? "Anual" : "Mensal"})`,
        pricing_scheme: {
          scheme_type: "flat",
          price: priceCents,
        },
        quantity: 1,
      },
    ],
    checkout: {
      customer_editable: true,
      payment_methods: ["credit_card", "pix"],
      accepted_multi_payment_methods: [["credit_card"], ["pix"]],
      credit_card: {
        capture: true,
        statement_descriptor: "LUCRO FACIL",
      },
      pix: {
        expires_in: 86400,
      },
      success_url: `${safeOrigin}/?payment_status=success`,
      skip_checkout_success_page: true,
    },
    metadata: {
      userId: caller.uid,
      plan,
      billingCycle,
    },
  };

  try {
    const response = await fetch("https://api.pagar.me/core/v5/subscriptions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: authHeader,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      console.error("[STONE-API] Erro da Pagar.me ao criar assinatura. Status:", response.status);
      res.status(502).json({ error: "Não foi possível iniciar o checkout no gateway de pagamento." });
      return;
    }

    const data = (await response.json()) as any;
    const checkoutUrl = data.checkout_url || (data.checkout && data.checkout.url) || data.payment_link;

    if (!checkoutUrl) {
      console.error("[STONE-API] URL de checkout ausente na resposta da Pagar.me.");
      res.status(502).json({ error: "Gateway não retornou um link de pagamento válido." });
      return;
    }

    // Best-effort pending session tracking via Admin SDK when credentials are available
    if (data.id && hasExplicitAdminCredentials() && isValidFirestoreId(String(data.id))) {
      try {
        const db = getAdminDb();
        await db.collection("payment_sessions").doc(String(data.id)).set({
          subscriptionId: String(data.id),
          userId: caller.uid,
          plan,
          billingCycle,
          amountCents: priceCents,
          status: "pending",
          createdAt: new Date().toISOString(),
        });
      } catch (sessionErr: any) {
        console.warn("[STONE-API] Aviso ao registrar sessão de pagamento:", sessionErr?.message);
      }
    }

    res.json({
      checkout_url: checkoutUrl,
      is_simulated: false,
      subscription_id: data.id,
    });
  } catch (error: any) {
    console.error("[STONE-API] Exceção ao criar pagamento:", error?.message || "Erro interno");
    res.status(500).json({ error: "Erro interno ao iniciar pagamento." });
  }
});

// 3. Authoritative Server Subscription Verification Endpoint
app.get("/api/subscription-status", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const caller = req.authUser!;
  const rate = statusLimiter.consume(`status:${caller.uid}`);
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSeconds));
    res.status(429).json({ error: "Muitas verificações em sequência." });
    return;
  }

  try {
    const db = getAdminDb();
    const userSnap = await db.collection("users").doc(caller.uid).get();
    if (!userSnap.exists) {
      res.status(404).json({ error: "Perfil não encontrado." });
      return;
    }

    const data = userSnap.data() || {};
    const state = computeEffectiveSubscriptionState(data);
    res.json({
      verifiedByServer: true,
      plan: data.plan || "starter",
      status: state.effectiveStatus,
      isAccessActive: state.isAccessActive,
      planExpiry: data.planExpiry || "",
      trialEnd: data.trialEnd || "",
      maxStores: data.maxStores ?? 1,
    });
  } catch (err: any) {
    console.warn("[SUBSCRIPTION-STATUS] Admin Firestore indisponível:", err?.message || "erro");
    res.status(503).json({
      verifiedByServer: false,
      error: "Não foi possível verificar a assinatura no servidor.",
    });
  }
});

// 4. Hardened Stone / Pagar.me Webhook Endpoint (Signature/API verification + Transaction Idempotency)
app.post("/api/stone-webhook", async (req: AuthenticatedRequest, res: Response) => {
  const ip = getClientIp(req);
  const rate = webhookLimiter.consume(`stone-webhook:${ip}`);
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSeconds));
    res.status(429).json({ error: "Rate limit exceeded." });
    return;
  }

  const webhookSecret = (process.env.STONE_WEBHOOK_SECRET || "").trim();
  const stoneSecretKey = (process.env.STONE_SECRET_KEY || "").trim();

  if (!webhookSecret && !stoneSecretKey) {
    console.error("[STONE-WEBHOOK] Nem STONE_WEBHOOK_SECRET nem STONE_SECRET_KEY estão configurados.");
    res.status(503).json({ error: "Webhook não configurado." });
    return;
  }

  let authoritativeData: any = undefined;
  let requireSessionMatch = false;

  if (webhookSecret) {
    const rawBody = req.rawBody ?? JSON.stringify(req.body || {});
    const isAuthentic = verifyStoneSignatureOrSecret({
      headers: req.headers,
      rawBody,
      webhookSecret,
    });

    if (!isAuthentic) {
      console.warn("[STONE-WEBHOOK] Assinatura ou segredo do webhook inválido.");
      res.status(401).json({ error: "Webhook não autenticado." });
      return;
    }
  } else {
    // Fallback when STONE_WEBHOOK_SECRET is not set: NEVER trust unverified payload directly;
    // verify the transaction directly with Pagar.me V5 API and require strict payment_sessions + amount matching.
    const verifiedRemote = await verifyStoneEventWithPagarmeApi({
      event: req.body,
      stoneSecretKey,
    });
    if ("error" in verifiedRemote) {
      console.warn("[STONE-WEBHOOK] Falha na verificação remota Pagar.me:", verifiedRemote.error);
      res.status(verifiedRemote.status).json({ error: verifiedRemote.error });
      return;
    }
    authoritativeData = verifiedRemote.data;
    requireSessionMatch = true;
  }

  try {
    const adminDb = getAdminDb();
    const result = await processVerifiedStoneWebhookEvent({
      db: adminDb as any,
      event: req.body,
      authoritativeData,
      requireSessionMatch,
    });

    if (result.status === "deduplicated") {
      res.status(200).json({ ok: true, deduplicated: true, reason: result.reason });
      return;
    }

    res.status(200).json({ ok: true, status: result.status, reason: result.reason });
  } catch (err: any) {
    const code = err?.message;
    if (
      code === "INVALID_USER_ID" ||
      code === "INVALID_PLAN_OR_CYCLE" ||
      code === "MISSING_IDEMPOTENCY_KEY" ||
      code === "MISSING_AUTHORITATIVE_METADATA"
    ) {
      res.status(400).json({ error: "Dados do evento inválidos." });
      return;
    }
    if (
      code === "PAYMENT_SESSION_NOT_FOUND" ||
      code === "PAYMENT_SESSION_MISMATCH" ||
      code === "AMOUNT_MISMATCH" ||
      code === "MISSING_PAID_AMOUNT"
    ) {
      console.warn("[STONE-WEBHOOK] Ativação rejeitada por divergência de sessão ou valor:", code);
      res.status(422).json({ error: "Cobrança não corresponde a uma sessão/valor válido." });
      return;
    }
    if (code === "USER_NOT_FOUND") {
      res.status(404).json({ error: "Usuário associado não encontrado." });
      return;
    }
    console.error("[STONE-WEBHOOK] Erro ao processar webhook:", err?.message || "Erro interno");
    res.status(500).json({ error: "Erro interno ao processar webhook." });
  }
});

// 5. Dev-Only Admin Simulation Endpoint (Strictly disabled in production)
app.post("/api/simulate-payment-success", requireAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  if (!isSimulationEndpointAllowed(process.env)) {
    res.status(403).json({ error: "Endpoint de simulação desabilitado neste ambiente." });
    return;
  }

  const targetUserId = req.body?.userId;
  if (!isValidFirestoreId(targetUserId)) {
    res.status(400).json({ error: "userId inválido." });
    return;
  }

  const validation = validatePlanAndCycle(req.body?.plan, req.body?.billingCycle);
  if ("error" in validation) {
    res.status(400).json({ error: validation.error });
    return;
  }

  try {
    const adminDb = getAdminDb();
    const userRef = adminDb.collection("users").doc(targetUserId);
    const snap = await userRef.get();
    if (!snap.exists) {
      res.status(404).json({ error: "Usuário não encontrado." });
      return;
    }

    const now = new Date();
    const days = validation.billingCycle === "yearly" ? 365 : 30;
    const expiryDate = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();

    await userRef.set(
      {
        plan: validation.plan,
        status: "active",
        planExpiry: expiryDate,
        maxStores: validation.entry.maxStores,
        billingCycle: validation.billingCycle,
        isSimulated: true,
        lastPaymentAt: now.toISOString(),
      },
      { merge: true }
    );

    res.json({ success: true, isSimulated: true, plan: validation.plan, planExpiry: expiryDate });
  } catch (err: any) {
    console.error("[SIMULATOR] Erro ao atualizar assinatura simulada:", err?.message || "Erro interno");
    res.status(500).json({ error: "Falha ao atualizar assinatura simulada no servidor." });
  }
});

// Recuperação Brendi (admin): dry-run é o padrão; execução real exige
// dryRun=false + confirmação explícita. Ver api/brendi-recovery.ts.
app.post("/api/admin/brendi-recovery", requireAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  const caller = req.authUser!;
  const rate = recoveryLimiter.consume(`brendi-recovery:${caller.uid}`);
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSeconds));
    res.status(429).json({ error: "Muitas execuções de recuperação em sequência." });
    return;
  }

  const dryRun = req.body?.dryRun !== false;
  if (!dryRun && req.body?.confirm !== "RECUPERAR_BRENDI_DEZEMBRO") {
    res.status(400).json({
      error: "Execução real exige confirm: \"RECUPERAR_BRENDI_DEZEMBRO\". Sem isso, rode em dry-run.",
    });
    return;
  }

  try {
    const report = await runBrendiRecovery(
      { db: getAdminDb(), requestedByUid: caller.uid },
      {
        dryRun,
        maxBatches: typeof req.body?.maxBatches === "number" ? req.body.maxBatches : undefined,
        storeUuid: typeof req.body?.storeUuid === "string" ? req.body.storeUuid : undefined,
      }
    );
    const fatalConfig = report.errors.some(
      (e) => e.code === "oauth_not_configured" || e.code === "store_user_not_found"
    );
    res.status(fatalConfig ? 503 : 200).json(report);
  } catch (err: any) {
    console.error("[BRENDI-RECOVERY] Erro inesperado:", err?.message || "Erro interno");
    res.status(500).json({ error: "Erro interno na recuperação Brendi." });
  }
});

// Brendi OpenDelivery Webhook Route
app.all("/api/brendi-webhook", (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const rate = webhookLimiter.consume(`brendi-webhook:${ip}`);
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSeconds));
    res.status(429).json({ error: "Rate limit exceeded." });
    return;
  }
  return brendiWebhookHandler(req, res);
});

// API Healthcheck
app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ status: "ok" });
});

export { app, startServer };
export default app;

let serverStarted = false;

async function startServer() {
  if (serverStarted) return;
  serverStarted = true;

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  if (!process.env.VERCEL) {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Cardápio Blindado Server running on http://localhost:${PORT}`);
    });
  }
}

if (!process.env.VERCEL) {
  startServer();
}
