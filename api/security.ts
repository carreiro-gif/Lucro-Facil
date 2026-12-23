import crypto from "crypto";
import {
  evaluateSubscriptionStateDetailed,
  parseFlexibleSubscriptionDateMs,
} from "../utils/subscriptionDates.js";

export const DEFAULT_ADMIN_EMAIL = "espacocarreiro@gmail.com";
export const DEFAULT_CANONICAL_APP_URL = "https://app-cardapioblindado.vercel.app";

export type PlanId = "starter" | "growth" | "pro";
export type BillingCycle = "monthly" | "yearly";

export interface PlanCatalogEntry {
  id: PlanId;
  name: string;
  monthlyPriceCents: number;
  yearlyPriceCents: number;
  maxStores: number;
}

export const PLAN_CATALOG: Record<PlanId, PlanCatalogEntry> = {
  starter: {
    id: "starter",
    name: "BLINDADO",
    monthlyPriceCents: 4990,
    yearlyPriceCents: 49900,
    maxStores: 1,
  },
  growth: {
    id: "growth",
    name: "BLINDADO PLUS",
    monthlyPriceCents: 7990,
    yearlyPriceCents: 79900,
    maxStores: 5,
  },
  pro: {
    id: "pro",
    name: "BLINDADO PRO",
    monthlyPriceCents: 12990,
    yearlyPriceCents: 129900,
    maxStores: 999,
  },
};

export function validatePlanAndCycle(
  rawPlan: unknown,
  rawCycle: unknown
): { ok: true; plan: PlanId; billingCycle: BillingCycle; entry: PlanCatalogEntry; priceCents: number } | { ok: false; error: string } {
  if (typeof rawPlan !== "string" || !rawPlan.trim()) {
    return { ok: false, error: "Plano inválido ou não informado." };
  }
  const planNormalized = rawPlan.toLowerCase().trim() as PlanId;
  if (!Object.prototype.hasOwnProperty.call(PLAN_CATALOG, planNormalized)) {
    return { ok: false, error: "Plano desconhecido. Valores permitidos: starter, growth, pro." };
  }

  const cycleInput = rawCycle === undefined || rawCycle === null || rawCycle === ""
    ? "monthly"
    : String(rawCycle).toLowerCase().trim();

  if (cycleInput !== "monthly" && cycleInput !== "yearly") {
    return { ok: false, error: "Ciclo de cobrança inválido. Valores permitidos: monthly, yearly." };
  }

  const entry = PLAN_CATALOG[planNormalized];
  const priceCents = cycleInput === "yearly" ? entry.yearlyPriceCents : entry.monthlyPriceCents;
  return {
    ok: true,
    plan: planNormalized,
    billingCycle: cycleInput,
    entry,
    priceCents,
  };
}

export function isValidFirestoreId(id: unknown): id is string {
  return typeof id === "string" && id.length > 0 && id.length <= 128 && /^[a-zA-Z0-9_\-]+$/.test(id);
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function getAllowedOrigins(env: NodeJS.ProcessEnv = process.env): Set<string> {
  const allowed = new Set<string>([DEFAULT_CANONICAL_APP_URL]);

  if (env.APP_URL) {
    try {
      allowed.add(new URL(env.APP_URL).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }

  if (env.VERCEL_URL) {
    const urlStr = env.VERCEL_URL.startsWith("http") ? env.VERCEL_URL : `https://${env.VERCEL_URL}`;
    try {
      allowed.add(new URL(urlStr).origin);
    } catch {
      // Ignore malformed VERCEL_URL
    }
  }

  if (env.ALLOWED_ORIGINS) {
    for (const item of env.ALLOWED_ORIGINS.split(",")) {
      const trimmed = item.trim();
      if (!trimmed) continue;
      try {
        allowed.add(new URL(trimmed).origin);
      } catch {
        // Ignore malformed entry
      }
    }
  }

  if (env.NODE_ENV !== "production" && env.VERCEL_ENV !== "production") {
    allowed.add("http://localhost:3000");
    allowed.add("http://127.0.0.1:3000");
    allowed.add("http://localhost:5173");
    allowed.add("http://127.0.0.1:5173");
  }

  return allowed;
}

export function isOriginAllowed(
  origin: string | undefined,
  requestHost?: string,
  env: NodeJS.ProcessEnv = process.env
): boolean {
  if (!origin) return true; // Non-browser / server-to-server / same-origin without Origin header
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }

  if (requestHost && parsedOrigin.host.toLowerCase() === requestHost.toLowerCase()) {
    return true;
  }

  const allowed = getAllowedOrigins(env);
  return allowed.has(parsedOrigin.origin);
}

export function resolveSafeAppOrigin(
  requestOrigin: string | undefined,
  requestHost: string | undefined,
  protocol: string | undefined,
  env: NodeJS.ProcessEnv = process.env
): string {
  if (env.APP_URL) {
    try {
      return new URL(env.APP_URL).origin;
    } catch {
      // Ignore invalid APP_URL
    }
  }
  if (requestOrigin && isOriginAllowed(requestOrigin, requestHost, env)) {
    try {
      return new URL(requestOrigin).origin;
    } catch {
      // Ignore invalid origin
    }
  }
  if (requestHost && /^[a-zA-Z0-9.\-:]+$/.test(requestHost)) {
    const safeProto = protocol === "http" && requestHost.startsWith("localhost") ? "http" : "https";
    return `${safeProto}://${requestHost}`;
  }
  return DEFAULT_CANONICAL_APP_URL;
}

export class SlidingWindowRateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly hits = new Map<string, number[]>();

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  consume(key: string, nowMs: number = Date.now()): {
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
  } {
    const cutoff = nowMs - this.windowMs;
    const timestamps = (this.hits.get(key) || []).filter((ts) => ts > cutoff);

    if (timestamps.length >= this.maxRequests) {
      const oldest = timestamps[0];
      const retryAfterMs = Math.max(1000, oldest + this.windowMs - nowMs);
      this.hits.set(key, timestamps);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    timestamps.push(nowMs);
    this.hits.set(key, timestamps);

    // Occasional lightweight cleanup so inactive keys don't accumulate indefinitely
    if (this.hits.size > 2000) {
      for (const [k, list] of this.hits.entries()) {
        if (list.length === 0 || list[list.length - 1] <= cutoff) {
          this.hits.delete(k);
        }
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - timestamps.length),
      retryAfterSeconds: 0,
    };
  }
}

export function validateChatInput(body: any):
  | { ok: true; fullPrompt: string; systemInstruction?: string }
  | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Payload inválido." };
  }
  const { fullPrompt, systemInstruction } = body;
  if (typeof fullPrompt !== "string" || !fullPrompt.trim()) {
    return { ok: false, error: "O campo fullPrompt é obrigatório." };
  }
  if (fullPrompt.length > 30000) {
    return { ok: false, error: "Mensagem excede o limite máximo permitido." };
  }
  if (systemInstruction !== undefined) {
    if (typeof systemInstruction !== "string") {
      return { ok: false, error: "O campo systemInstruction deve ser texto." };
    }
    if (systemInstruction.length > 100000) {
      return { ok: false, error: "Contexto excede o limite máximo permitido." };
    }
  }
  return { ok: true, fullPrompt, systemInstruction };
}

export function isSimulationEndpointAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NODE_ENV === "production" || env.VERCEL_ENV === "production") {
    return false;
  }
  return env.ENABLE_PAYMENT_SIMULATION === "true";
}

export function verifyStoneSignatureOrSecret(params: {
  headers: Record<string, string | string[] | undefined>;
  rawBody: Buffer | string;
  webhookSecret: string;
}): boolean {
  const secret = params.webhookSecret.trim();
  if (!secret) return false;

  const getHeader = (name: string): string => {
    const val = params.headers[name] ?? params.headers[name.toLowerCase()];
    if (Array.isArray(val)) return String(val[0] || "").trim();
    return typeof val === "string" ? val.trim() : "";
  };

  // 1. HMAC-SHA256 signature headers (e.g. x-hub-signature, x-pagarme-signature, x-webhook-signature)
  const sigHeader =
    getHeader("x-pagarme-signature") ||
    getHeader("x-hub-signature-256") ||
    getHeader("x-hub-signature") ||
    getHeader("x-webhook-signature");

  if (sigHeader) {
    const providedHex = sigHeader.replace(/^sha256=/i, "").trim().toLowerCase();
    const bodyBuf = Buffer.isBuffer(params.rawBody)
      ? params.rawBody
      : Buffer.from(params.rawBody || "", "utf8");
    const expectedHex = crypto.createHmac("sha256", secret).update(bodyBuf).digest("hex").toLowerCase();
    if (timingSafeEqualStrings(providedHex, expectedHex)) {
      return true;
    }
  }

  // 2. Shared secret header
  const headerSecret = getHeader("x-webhook-secret") || getHeader("x-stone-secret");
  if (headerSecret && timingSafeEqualStrings(headerSecret, secret)) {
    return true;
  }

  // 3. Authorization header (Bearer <secret> or Basic <base64(secret:)> / <base64(user:secret)>)
  const authHeader = getHeader("authorization");
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token && timingSafeEqualStrings(token, secret)) {
      return true;
    }
  } else if (authHeader.toLowerCase().startsWith("basic ")) {
    try {
      const decoded = Buffer.from(authHeader.slice(6).trim(), "base64").toString("utf8");
      const colonIdx = decoded.indexOf(":");
      const userPart = colonIdx >= 0 ? decoded.slice(0, colonIdx) : decoded;
      const passPart = colonIdx >= 0 ? decoded.slice(colonIdx + 1) : "";
      if (
        (userPart && timingSafeEqualStrings(userPart, secret)) ||
        (passPart && timingSafeEqualStrings(passPart, secret))
      ) {
        return true;
      }
    } catch {
      return false;
    }
  }

  return false;
}

export const DEFAULT_PAYMENT_GRACE_DAYS = 3;
export const MAX_PAYMENT_GRACE_DAYS = 7;

const PAID_EVENT_TYPES = new Set(["subscription.paid", "invoice.paid"]);
const PENDING_EVENT_TYPES = new Set([
  "subscription.created",
  "invoice.created",
  "invoice.updated",
  "charge.pending",
  "charge.waiting_payment",
  "charge.processing",
  "order.pending",
]);
const PENDING_STATUSES = new Set([
  "pending",
  "waiting_payment",
  "processing",
  "scheduled",
  "created",
  "not_authorized",
]);
const CANCELED_EVENT_TYPES = new Set(["subscription.canceled", "subscription.cancelled"]);
const REFUNDED_EVENT_TYPES = new Set(["charge.refunded"]);
const CHARGEBACK_EVENT_TYPES = new Set(["charge.chargedback"]);
const FAILED_EVENT_TYPES = new Set([
  "invoice.payment_failed",
  "charge.payment_failed",
  "subscription.payment_failed",
]);

function cleanIdComponent(raw: unknown): string {
  if (typeof raw !== "string" && typeof raw !== "number") return "";
  return String(raw).replace(/[^a-zA-Z0-9_\-]/g, "_").slice(0, 96);
}

export function extractAuthoritativePaidAmountCents(sourceData: any): number | null {
  if (!sourceData || typeof sourceData !== "object") return null;

  const txStatus = String(sourceData?.last_transaction?.status || "").toLowerCase();
  const candidates: Array<unknown> = [
    sourceData?.paid_amount,
    sourceData?.charge?.paid_amount,
    sourceData?.last_transaction?.paid_amount,
    txStatus === "paid" || txStatus === "captured" ? sourceData?.last_transaction?.amount : undefined,
    sourceData?.amount,
    sourceData?.charge?.amount,
    sourceData?.total_amount,
    sourceData?.current_cycle?.amount,
  ];

  if (Array.isArray(sourceData?.items) && sourceData.items.length === 1) {
    const item = sourceData.items[0];
    const qty = Number(item?.quantity ?? 1);
    if (qty === 1) {
      candidates.push(item?.pricing_scheme?.price);
    }
  }

  for (const val of candidates) {
    if (typeof val === "number" && Number.isFinite(val) && val > 0) {
      return Math.round(val);
    }
  }

  return null;
}

export function extractStableChargeLockKeys(
  eventType: string,
  sourceData: any,
  event: any
): string[] {
  const keys = new Set<string>();

  const chargeId = cleanIdComponent(
    sourceData?.charge?.id ||
      sourceData?.last_transaction?.charge_id ||
      sourceData?.latest_invoice?.charge?.id ||
      (eventType.startsWith("charge.") ? sourceData?.id : undefined) ||
      event?.data?.charge?.id
  );
  if (chargeId) {
    keys.add(`charge_${chargeId}`);
  }

  const invoiceId = cleanIdComponent(
    sourceData?.invoice?.id ||
      sourceData?.latest_invoice?.id ||
      (eventType.startsWith("invoice.") ? sourceData?.id : undefined) ||
      event?.data?.invoice?.id
  );
  if (invoiceId) {
    keys.add(`invoice_${invoiceId}`);
  }

  const subscriptionId = cleanIdComponent(
    sourceData?.subscription?.id ||
      (eventType.startsWith("subscription.") ? sourceData?.id : undefined) ||
      event?.data?.subscription?.id
  );
  const cycleId = cleanIdComponent(
    sourceData?.current_cycle?.id ||
      sourceData?.cycle?.id ||
      event?.data?.current_cycle?.id ||
      event?.data?.cycle?.id
  );
  if (cycleId) {
    keys.add(`cycle_${subscriptionId || "none"}_${cycleId}`);
  }

  const periodAnchor =
    sourceData?.current_cycle?.start_at ||
    sourceData?.cycle?.start_at ||
    event?.data?.current_cycle?.start_at ||
    event?.data?.cycle?.start_at ||
    (!cycleId ? sourceData?.paid_at || sourceData?.charge?.paid_at || event?.created_at : undefined);
  if (subscriptionId && typeof periodAnchor === "string" && periodAnchor.length >= 10) {
    const dayBucket = cleanIdComponent(periodAnchor.slice(0, 10));
    if (dayBucket) {
      keys.add(`period_${subscriptionId}_${dayBucket}`);
    }
  }

  if (keys.size === 0) {
    const fallbackId = cleanIdComponent(sourceData?.id || event?.data?.id);
    if (fallbackId) {
      keys.add(`payment_${fallbackId}`);
    }
  }

  return Array.from(keys).sort();
}

export async function verifyStoneEventWithPagarmeApi(params: {
  event: any;
  stoneSecretKey: string;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: true; data: any } | { ok: false; status: number; error: string }> {
  const fetchFn = params.fetchImpl || fetch;
  const eventType = String(params.event?.type || "").trim();

  if (PENDING_EVENT_TYPES.has(eventType)) {
    return { ok: true, data: params.event?.data || {} };
  }

  const isActionable =
    PAID_EVENT_TYPES.has(eventType) ||
    CANCELED_EVENT_TYPES.has(eventType) ||
    REFUNDED_EVENT_TYPES.has(eventType) ||
    CHARGEBACK_EVENT_TYPES.has(eventType) ||
    FAILED_EVENT_TYPES.has(eventType);

  if (!isActionable) {
    return { ok: true, data: params.event?.data || {} };
  }

  const data = params.event?.data;
  const subscriptionId =
    data?.subscription?.id || (eventType.startsWith("subscription.") ? data?.id : undefined);
  const invoiceId = data?.id && eventType.startsWith("invoice.") ? data.id : undefined;
  const chargeId = data?.id && eventType.startsWith("charge.") ? data.id : undefined;

  let endpoint = "";
  if (chargeId && typeof chargeId === "string" && isValidFirestoreId(chargeId)) {
    endpoint = `https://api.pagar.me/core/v5/charges/${encodeURIComponent(chargeId)}`;
  } else if (invoiceId && typeof invoiceId === "string" && isValidFirestoreId(invoiceId)) {
    endpoint = `https://api.pagar.me/core/v5/invoices/${encodeURIComponent(invoiceId)}`;
  } else if (subscriptionId && typeof subscriptionId === "string" && isValidFirestoreId(subscriptionId)) {
    endpoint = `https://api.pagar.me/core/v5/subscriptions/${encodeURIComponent(subscriptionId)}`;
  } else {
    return { ok: false, status: 400, error: "Identificador de transação inválido no webhook." };
  }

  const authHeader = "Basic " + Buffer.from(params.stoneSecretKey.trim() + ":").toString("base64");

  const res = await fetchFn(endpoint, {
    method: "GET",
    headers: {
      Authorization: authHeader,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    return { ok: false, status: 401, error: "Não foi possível confirmar o evento na API Stone/Pagar.me." };
  }

  const remoteData: any = await res.json();
  const remoteStatus = String(remoteData?.status || "").toLowerCase();
  const lastTxStatus = String(remoteData?.last_transaction?.status || "").toLowerCase();

  if (PAID_EVENT_TYPES.has(eventType)) {
    if (remoteStatus !== "paid" && remoteStatus !== "active") {
      return { ok: false, status: 409, error: `Status remoto não confirmado como pago (${remoteStatus}).` };
    }
  } else if (CANCELED_EVENT_TYPES.has(eventType)) {
    if (remoteStatus !== "canceled" && remoteStatus !== "cancelled" && !remoteData?.canceled_at) {
      return { ok: false, status: 409, error: `Cancelamento não confirmado na API remota (${remoteStatus}).` };
    }
  } else if (REFUNDED_EVENT_TYPES.has(eventType)) {
    const hasRefund =
      remoteStatus === "refunded" ||
      lastTxStatus === "refunded" ||
      Number(remoteData?.refunded_amount || 0) > 0;
    if (!hasRefund) {
      return { ok: false, status: 409, error: `Estorno não confirmado na API remota (${remoteStatus}).` };
    }
  } else if (CHARGEBACK_EVENT_TYPES.has(eventType)) {
    const hasChargeback = remoteStatus === "chargedback" || lastTxStatus === "chargedback";
    if (!hasChargeback) {
      return { ok: false, status: 409, error: `Chargeback não confirmado na API remota (${remoteStatus}).` };
    }
  } else if (FAILED_EVENT_TYPES.has(eventType)) {
    const hasFailure =
      remoteStatus === "failed" ||
      remoteStatus === "payment_failed" ||
      remoteStatus === "unpaid" ||
      lastTxStatus === "failed";
    if (!hasFailure) {
      return { ok: false, status: 409, error: `Falha de pagamento não confirmada na API remota (${remoteStatus}).` };
    }
  }

  // Enrich invoice/charge responses with authoritative subscription metadata if needed
  const linkedSubId = remoteData?.subscription?.id;
  if (
    !remoteData?.metadata?.userId &&
    typeof linkedSubId === "string" &&
    isValidFirestoreId(linkedSubId) &&
    !endpoint.includes(`/subscriptions/`)
  ) {
    try {
      const subRes = await fetchFn(
        `https://api.pagar.me/core/v5/subscriptions/${encodeURIComponent(linkedSubId)}`,
        {
          method: "GET",
          headers: {
            Authorization: authHeader,
            Accept: "application/json",
          },
        }
      );
      if (subRes.ok) {
        const subData: any = await subRes.json();
        remoteData.subscription = subData;
      }
    } catch {
      // Keep original remoteData; transaction checks will enforce session/metadata completeness
    }
  }

  return { ok: true, data: remoteData };
}

export interface TransactionLikeDb {
  runTransaction<T>(fn: (tx: {
    get(ref: any): Promise<{ exists: boolean; data(): any }>;
    set(ref: any, data: any, options?: { merge?: boolean }): void;
  }) => Promise<T>): Promise<T>;
  collection(name: string): {
    doc(id: string): any;
  };
}

function docSnapExists(snap: { exists: boolean | (() => boolean) }): boolean {
  return typeof snap.exists === "function" ? Boolean((snap as any).exists()) : Boolean(snap.exists);
}

export async function processVerifiedStoneWebhookEvent(params: {
  db: TransactionLikeDb;
  event: any;
  authoritativeData?: any;
  requireSessionMatch?: boolean;
  graceDays?: number;
  now?: Date;
}): Promise<{
  status:
    | "activated"
    | "deduplicated"
    | "ignored"
    | "ignored_pending"
    | "canceled_scheduled"
    | "canceled"
    | "suspended"
    | "past_due"
    | "expired";
  reason?: string;
  userId?: string;
  plan?: PlanId;
  planExpiry?: string;
  idempotencyKey?: string;
}> {
  const { db, event, authoritativeData } = params;
  const now = params.now || new Date();
  const nowMs = now.getTime();
  const eventType = String(event?.type || "").trim();
  const usingAuthoritativeRemote = authoritativeData !== undefined;
  const sourceData = usingAuthoritativeRemote ? authoritativeData : event?.data;

  // 1. Pending events must NEVER activate or extend a subscription
  if (PENDING_EVENT_TYPES.has(eventType)) {
    return { status: "ignored_pending", reason: "pending_event_type" };
  }

  const isPaidEvent = PAID_EVENT_TYPES.has(eventType);
  const isCanceledEvent = CANCELED_EVENT_TYPES.has(eventType);
  const isRefundedEvent = REFUNDED_EVENT_TYPES.has(eventType);
  const isChargebackEvent = CHARGEBACK_EVENT_TYPES.has(eventType);
  const isFailedEvent = FAILED_EVENT_TYPES.has(eventType);

  if (!isPaidEvent && !isCanceledEvent && !isRefundedEvent && !isChargebackEvent && !isFailedEvent) {
    return { status: "ignored" };
  }

  const rawSourceStatus = String(sourceData?.status || "").toLowerCase();
  if (isPaidEvent && rawSourceStatus && PENDING_STATUSES.has(rawSourceStatus)) {
    return { status: "ignored_pending", reason: `pending_status_${rawSourceStatus}` };
  }

  // Never trust untrusted event.data.metadata when running in remote-verification mode
  const metadata = usingAuthoritativeRemote
    ? authoritativeData?.metadata || authoritativeData?.subscription?.metadata
    : event?.data?.metadata || event?.data?.subscription?.metadata;

  const sessionIdRaw =
    sourceData?.subscription?.id ||
    (eventType.startsWith("subscription.") ? sourceData?.id : undefined) ||
    metadata?.sessionId ||
    (!usingAuthoritativeRemote ? event?.data?.subscription?.id : undefined);
  const sessionId = isValidFirestoreId(sessionIdRaw) ? sessionIdRaw : undefined;

  const rawEventId = event?.id || `${eventType}_${sourceData?.id || event?.data?.id || ""}`;
  const cleanEventId = cleanIdComponent(rawEventId);
  if (!cleanEventId || cleanEventId === cleanIdComponent(`${eventType}_`)) {
    throw new Error("MISSING_IDEMPOTENCY_KEY");
  }

  const chargeLockKeys = isPaidEvent ? extractStableChargeLockKeys(eventType, sourceData, event) : [];
  const webhookRef = db.collection("processed_webhooks").doc(cleanEventId);
  const chargeLockRefs = chargeLockKeys.map((k) => db.collection("processed_charges").doc(k));
  const sessionRef = sessionId ? db.collection("payment_sessions").doc(sessionId) : null;

  return db.runTransaction(async (tx) => {
    const processedSnap = await tx.get(webhookRef);
    const chargeSnaps = await Promise.all(chargeLockRefs.map((ref) => tx.get(ref)));
    const sessionSnap = sessionRef ? await tx.get(sessionRef) : null;

    if (docSnapExists(processedSnap)) {
      return {
        status: "deduplicated" as const,
        reason: "event_already_processed",
        idempotencyKey: cleanEventId,
      };
    }

    const sessionExists = sessionSnap ? docSnapExists(sessionSnap) : false;
    const sessionData = sessionExists ? sessionSnap!.data() || {} : null;

    if (isPaidEvent && params.requireSessionMatch && !sessionExists) {
      throw new Error("PAYMENT_SESSION_NOT_FOUND");
    }

    // Resolve userId authoritatively (session + authoritative metadata, never client metadata)
    const metaUserId = metadata?.userId;
    if (metaUserId !== undefined && !isValidFirestoreId(metaUserId)) {
      throw new Error("INVALID_USER_ID");
    }
    if (sessionExists && sessionData?.userId && metaUserId && sessionData.userId !== metaUserId) {
      throw new Error("PAYMENT_SESSION_MISMATCH");
    }

    const resolvedUserId = (sessionExists ? sessionData?.userId : undefined) || metaUserId;
    if (!isValidFirestoreId(resolvedUserId)) {
      throw new Error(usingAuthoritativeRemote ? "MISSING_AUTHORITATIVE_METADATA" : "INVALID_USER_ID");
    }

    const userRef = db.collection("users").doc(resolvedUserId);
    const userSnap = await tx.get(userRef);
    if (!docSnapExists(userSnap)) {
      throw new Error("USER_NOT_FOUND");
    }

    const existingUser = userSnap.data() || {};
    const existingExpiryMs = parseFlexibleSubscriptionDateMs(existingUser.planExpiry);
    const processedAt = now.toISOString();

    // ------------------------------------------------------------------
    // PAID ACTIVATION / RENEWAL
    // ------------------------------------------------------------------
    if (isPaidEvent) {
      const rawPlan = (sessionExists ? sessionData?.plan : undefined) ?? metadata?.plan;
      const rawCycle = (sessionExists ? sessionData?.billingCycle : undefined) ?? metadata?.billingCycle ?? "monthly";

      if (sessionExists && metadata?.plan && sessionData?.plan && metadata.plan !== sessionData.plan) {
        throw new Error("PAYMENT_SESSION_MISMATCH");
      }
      if (
        sessionExists &&
        metadata?.billingCycle &&
        sessionData?.billingCycle &&
        metadata.billingCycle !== sessionData.billingCycle
      ) {
        throw new Error("PAYMENT_SESSION_MISMATCH");
      }

      const validated = validatePlanAndCycle(rawPlan, rawCycle);
      if (!validated.ok) {
        throw new Error("INVALID_PLAN_OR_CYCLE");
      }

      if (sessionExists && typeof sessionData?.amountCents === "number" && sessionData.amountCents !== validated.priceCents) {
        throw new Error("AMOUNT_MISMATCH");
      }

      const paidAmountCents = extractAuthoritativePaidAmountCents(sourceData);
      if (params.requireSessionMatch && paidAmountCents === null) {
        throw new Error("MISSING_PAID_AMOUNT");
      }
      if (paidAmountCents !== null && paidAmountCents !== validated.priceCents) {
        throw new Error("AMOUNT_MISMATCH");
      }

      // Check charge-level idempotency across distinct event types (e.g. invoice.paid + subscription.paid)
      const duplicateChargeIdx = chargeSnaps.findIndex((snap) => docSnapExists(snap));
      if (duplicateChargeIdx >= 0) {
        tx.set(webhookRef, {
          eventId: cleanEventId,
          eventType,
          userId: resolvedUserId,
          status: "deduplicated_by_charge",
          matchedChargeKey: chargeLockKeys[duplicateChargeIdx],
          processedAt,
        });
        return {
          status: "deduplicated" as const,
          reason: "charge_already_credited",
          userId: resolvedUserId,
          plan: validated.plan,
          planExpiry: existingUser.planExpiry || undefined,
          idempotencyKey: cleanEventId,
        };
      }

      const baseMs = !Number.isNaN(existingExpiryMs) && existingExpiryMs > nowMs ? existingExpiryMs : nowMs;
      const durationDays = validated.billingCycle === "yearly" ? 365 : 30;
      const newExpiry = new Date(baseMs + durationDays * 24 * 60 * 60 * 1000).toISOString();

      tx.set(webhookRef, {
        eventId: cleanEventId,
        eventType,
        userId: resolvedUserId,
        plan: validated.plan,
        billingCycle: validated.billingCycle,
        amountCents: validated.priceCents,
        paidAmountCents: paidAmountCents ?? validated.priceCents,
        chargeKeys: chargeLockKeys,
        status: "activated",
        processedAt,
      });

      for (const lockRef of chargeLockRefs) {
        tx.set(lockRef, {
          eventId: cleanEventId,
          eventType,
          userId: resolvedUserId,
          plan: validated.plan,
          billingCycle: validated.billingCycle,
          amountCents: validated.priceCents,
          sessionId: sessionId || null,
          creditedAt: processedAt,
        });
      }

      if (sessionRef && sessionExists) {
        tx.set(
          sessionRef,
          {
            status: "paid",
            paidAt: processedAt,
            lastEventId: cleanEventId,
            paidAmountCents: paidAmountCents ?? validated.priceCents,
          },
          { merge: true }
        );
      }

      tx.set(
        userRef,
        {
          plan: validated.plan,
          status: "active",
          planExpiry: newExpiry,
          maxStores: validated.entry.maxStores,
          billingCycle: validated.billingCycle,
          paymentProvider: "stone",
          subscriptionId: sessionId || existingUser.subscriptionId || "",
          lastPaymentId: String(sourceData?.id || event?.data?.id || cleanEventId),
          lastPaymentAt: processedAt,
          updatedByWebhookAt: processedAt,
          paymentStatus: "paid",
          cancelAtPeriodEnd: false,
          canceledAt: null,
          graceUntil: null,
          suspendedReason: null,
          suspendedAt: null,
          paymentFailureCount: 0,
        },
        { merge: true }
      );

      return {
        status: "activated" as const,
        userId: resolvedUserId,
        plan: validated.plan,
        planExpiry: newExpiry,
        idempotencyKey: cleanEventId,
      };
    }

    // ------------------------------------------------------------------
    // CANCELLATION (Scheduled cancellation preserves remaining paid period)
    // ------------------------------------------------------------------
    if (isCanceledEvent) {
      const hasRemainingPaidPeriod = !Number.isNaN(existingExpiryMs) && existingExpiryMs > nowMs;

      tx.set(webhookRef, {
        eventId: cleanEventId,
        eventType,
        userId: resolvedUserId,
        status: hasRemainingPaidPeriod ? "canceled_scheduled" : "canceled",
        processedAt,
      });

      if (hasRemainingPaidPeriod) {
        tx.set(
          userRef,
          {
            status: "active",
            cancelAtPeriodEnd: true,
            canceledAt: processedAt,
            autoRenew: false,
            updatedByWebhookAt: processedAt,
          },
          { merge: true }
        );
        return {
          status: "canceled_scheduled" as const,
          userId: resolvedUserId,
          planExpiry: existingUser.planExpiry,
          idempotencyKey: cleanEventId,
        };
      }

      tx.set(
        userRef,
        {
          status: "cancelled",
          cancelAtPeriodEnd: false,
          canceledAt: processedAt,
          autoRenew: false,
          updatedByWebhookAt: processedAt,
        },
        { merge: true }
      );
      return {
        status: "canceled" as const,
        userId: resolvedUserId,
        idempotencyKey: cleanEventId,
      };
    }

    // ------------------------------------------------------------------
    // REFUND / CHARGEBACK (Confirmed revocation policy; allows future legit renewal)
    // ------------------------------------------------------------------
    if (isRefundedEvent || isChargebackEvent) {
      const lastTxStatus = String(sourceData?.last_transaction?.status || "").toLowerCase();
      const confirmedByPayload = isRefundedEvent
        ? rawSourceStatus === "refunded" ||
          lastTxStatus === "refunded" ||
          Number(sourceData?.refunded_amount || 0) > 0 ||
          rawSourceStatus === ""
        : rawSourceStatus === "chargedback" || lastTxStatus === "chargedback" || rawSourceStatus === "";

      if (!confirmedByPayload) {
        return { status: "ignored", reason: "unconfirmed_dispute_status" };
      }

      const reason = isChargebackEvent ? "chargeback" : "refund";
      tx.set(webhookRef, {
        eventId: cleanEventId,
        eventType,
        userId: resolvedUserId,
        status: "suspended",
        reason,
        processedAt,
      });

      if (sessionRef && sessionExists) {
        tx.set(sessionRef, { status: reason, updatedAt: processedAt }, { merge: true });
      }

      tx.set(
        userRef,
        {
          status: "cancelled",
          paymentStatus: reason,
          suspendedReason: reason,
          suspendedAt: processedAt,
          previousPlanExpiry: existingUser.planExpiry || "",
          planExpiry: processedAt,
          cancelAtPeriodEnd: false,
          graceUntil: null,
          updatedByWebhookAt: processedAt,
        },
        { merge: true }
      );

      return {
        status: "suspended" as const,
        reason,
        userId: resolvedUserId,
        idempotencyKey: cleanEventId,
      };
    }

    // ------------------------------------------------------------------
    // PAYMENT FAILED (Preserves active paid period and configurable grace period)
    // ------------------------------------------------------------------
    const rawGraceDays = params.graceDays ?? DEFAULT_PAYMENT_GRACE_DAYS;
    const boundedGraceDays = Math.max(0, Math.min(MAX_PAYMENT_GRACE_DAYS, rawGraceDays));
    const failureCount = Number(existingUser.paymentFailureCount || 0) + 1;
    const hasPaidPeriodLeft = !Number.isNaN(existingExpiryMs) && existingExpiryMs > nowMs;
    const graceEndMs = !Number.isNaN(existingExpiryMs)
      ? existingExpiryMs + boundedGraceDays * 24 * 60 * 60 * 1000
      : NaN;
    const withinGraceWindow = !Number.isNaN(graceEndMs) && nowMs <= graceEndMs;

    if (hasPaidPeriodLeft || withinGraceWindow) {
      const graceUntilIso = new Date(graceEndMs).toISOString();
      tx.set(webhookRef, {
        eventId: cleanEventId,
        eventType,
        userId: resolvedUserId,
        status: "past_due",
        graceUntil: graceUntilIso,
        processedAt,
      });

      tx.set(
        userRef,
        {
          status: "active",
          paymentStatus: "past_due",
          graceUntil: graceUntilIso,
          lastPaymentFailedAt: processedAt,
          paymentFailureCount: failureCount,
          updatedByWebhookAt: processedAt,
        },
        { merge: true }
      );

      return {
        status: "past_due" as const,
        userId: resolvedUserId,
        planExpiry: existingUser.planExpiry,
        idempotencyKey: cleanEventId,
      };
    }

    tx.set(webhookRef, {
      eventId: cleanEventId,
      eventType,
      userId: resolvedUserId,
      status: "expired",
      processedAt,
    });

    tx.set(
      userRef,
      {
        status: "expired",
        paymentStatus: "failed",
        graceUntil: null,
        lastPaymentFailedAt: processedAt,
        paymentFailureCount: failureCount,
        updatedByWebhookAt: processedAt,
      },
      { merge: true }
    );

    return {
      status: "expired" as const,
      userId: resolvedUserId,
      idempotencyKey: cleanEventId,
    };
  });
}

export function verifyBrendiWebhookSecret(expectedSecret: string, incomingSecret: string): boolean {
  const expected = expectedSecret.trim();
  const incoming = incomingSecret.trim();
  if (!expected || !incoming) {
    return false;
  }
  return timingSafeEqualStrings(expected, incoming);
}

export function verifyBrendiSignature(signature: string, rawBody: Buffer | string, clientSecret: string): boolean {
  const provided = signature.replace(/^sha256=/i, "").trim().toLowerCase();
  if (!provided || !clientSecret.trim()) return false;
  const bodyBuf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody || "", "utf8");
  const expected = crypto.createHmac("sha256", clientSecret.trim()).update(bodyBuf).digest("hex").toLowerCase();
  return timingSafeEqualStrings(provided, expected);
}

export type BrendiWebhookAuthDecision = "secret" | "verified_order_url" | "reject";
export function decideBrendiWebhookAuth(expectedSecret: string, incomingSecret: string, hasValidOrderUrl: boolean): BrendiWebhookAuthDecision {
  if (incomingSecret.trim()) {
    return verifyBrendiWebhookSecret(expectedSecret, incomingSecret) ? "secret" : "reject";
  }
  // Brendi may not send a secret header. Absence is never enough by itself:
  // caller must prove the event by fetching the order from a valid Brendi URL
  // with OAuth credentials before anything is saved.
  return hasValidOrderUrl ? "verified_order_url" : "reject";
}

export function isValidBrendiOrderUrl(rawUrl: unknown): boolean {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    return host === "api.brendi.com.br" || host.endsWith(".brendi.com.br");
  } catch {
    return false;
  }
}

export function computeEffectiveSubscriptionState(profile: {
  role?: string;
  plan?: string;
  status?: string;
  trialEnd?: unknown;
  planExpiry?: unknown;
  paymentStatus?: string;
  graceUntil?: unknown;
  email?: string;
  serverCreatedAt?: unknown;
}, nowMs: number = Date.now()): {
  isAdmin: boolean;
  effectiveStatus: "active" | "trial" | "expired" | "cancelled";
  isAccessActive: boolean;
} {
  const detailed = evaluateSubscriptionStateDetailed(profile, nowMs);
  return {
    isAdmin: detailed.isAdmin,
    effectiveStatus: detailed.effectiveStatus,
    isAccessActive: detailed.isAccessActive,
  };
}

export function isFetchedOrderMatch(fetchedMerchant: unknown, merchantId: string, fetchedOrderId: unknown, orderId: string): boolean {
  const merchant = typeof fetchedMerchant === "string" ? fetchedMerchant.trim() : "";
  const fetchedId = typeof fetchedOrderId === "string" ? fetchedOrderId.trim() : "";
  if (!merchant || !fetchedId || !merchantId || !orderId) return false;
  return merchant === merchantId && fetchedId.replace(/[^a-zA-Z0-9_\-]/g, "_") === orderId;
}
