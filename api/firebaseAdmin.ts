import fs from "fs";
import path from "path";
import crypto from "crypto";
import { initializeApp, getApps, getApp, cert, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

interface LocalAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function readLocalAppletConfig(): LocalAppletConfig {
  try {
    const configPath = path.join(process.cwd(), "firebase-applet-config.json");
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, "utf-8"));
    }
  } catch {
    // Ignore read errors if config file is unavailable
  }
  return {};
}

function parseServiceAccountJson(rawSa: string): {
  projectId?: string;
  clientEmail?: string;
  privateKey?: string;
} | null {
  let cleanSa = rawSa.trim();
  if (
    (cleanSa.startsWith("'") && cleanSa.endsWith("'")) ||
    (cleanSa.startsWith('"') && cleanSa.endsWith('"') && !cleanSa.endsWith('"}'))
  ) {
    cleanSa = cleanSa.slice(1, -1).trim();
  }

  let parsed: any = null;
  try {
    parsed = JSON.parse(cleanSa);
  } catch {
    try {
      const decoded = Buffer.from(rawSa.trim(), "base64").toString("utf-8");
      parsed = JSON.parse(decoded);
    } catch {
      return null;
    }
  }

  if (!parsed || typeof parsed !== "object") return null;
  const privateKey = String(parsed.private_key || parsed.privateKey || "").replace(/\\n/g, "\n");
  const clientEmail = String(parsed.client_email || parsed.clientEmail || "").trim();
  const projectId = String(parsed.project_id || parsed.projectId || "").trim() || undefined;
  if (!clientEmail || !privateKey) return null;

  return { projectId, clientEmail, privateKey };
}

let cachedHasCredentials: boolean | null = null;
let adminDbInstance: Firestore | null = null;

export function hasExplicitAdminCredentials(): boolean {
  if (cachedHasCredentials !== null) return cachedHasCredentials;
  const rawSa = (process.env.FIREBASE_SERVICE_ACCOUNT || process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  if (rawSa && parseServiceAccountJson(rawSa)) {
    cachedHasCredentials = true;
    return true;
  }
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || "").replace(/^["']|["']$/g, "").trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || "").replace(/^["']|["']$/g, "").trim();
  if (clientEmail && privateKey) {
    cachedHasCredentials = true;
    return true;
  }
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.K_SERVICE) {
    cachedHasCredentials = true;
    return true;
  }
  cachedHasCredentials = false;
  return false;
}

export function resolveFirebaseProjectId(): string {
  const localCfg = readLocalAppletConfig();
  const rawSa = (process.env.FIREBASE_SERVICE_ACCOUNT || process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  const saProjectId = rawSa ? parseServiceAccountJson(rawSa)?.projectId : undefined;
  return (
    saProjectId ||
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    localCfg.projectId ||
    "lucro-facil-28aaf"
  )
    .replace(/^["']|["']$/g, "")
    .trim();
}

export function getAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }

  const fallbackProjectId = resolveFirebaseProjectId();

  const rawSa = (process.env.FIREBASE_SERVICE_ACCOUNT || process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  if (rawSa) {
    const parsed = parseServiceAccountJson(rawSa);
    if (parsed?.clientEmail && parsed?.privateKey) {
      cachedHasCredentials = true;
      return initializeApp({
        credential: cert({
          projectId: parsed.projectId || fallbackProjectId,
          clientEmail: parsed.clientEmail,
          privateKey: parsed.privateKey,
        }),
        projectId: parsed.projectId || fallbackProjectId,
      });
    }
  }

  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || "").replace(/^["']|["']$/g, "").trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || "")
    .replace(/^["']|["']$/g, "")
    .trim()
    .replace(/\\n/g, "\n");

  if (clientEmail && privateKey) {
    cachedHasCredentials = true;
    return initializeApp({
      credential: cert({
        projectId: fallbackProjectId,
        clientEmail,
        privateKey,
      }),
      projectId: fallbackProjectId,
    });
  }

  // Fallback initialization: verifyIdToken() works with projectId alone;
  // Firestore writes require ADC/IAM (roles/datastore.user) or explicit service account credentials.
  return initializeApp({
    projectId: fallbackProjectId,
  });
}

export function getAdminDb(): Firestore {
  if (!adminDbInstance) {
    const app = getAdminApp();
    const localCfg = readLocalAppletConfig();
    const databaseId = (
      process.env.FIREBASE_DATABASE_ID ||
      process.env.VITE_FIREBASE_DATABASE_ID ||
      localCfg.firestoreDatabaseId ||
      ""
    ).trim();

    adminDbInstance = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
    try {
      adminDbInstance.settings({ ignoreUndefinedProperties: true });
    } catch {
      // Ignore if already configured
    }
  }
  return adminDbInstance;
}

export interface VerifiedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
}

export async function verifyBearerToken(authHeader?: string | string[]): Promise<VerifiedCaller> {
  const raw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!raw || typeof raw !== "string" || !raw.startsWith("Bearer ")) {
    throw new Error("MISSING_TOKEN");
  }
  const token = raw.slice(7).trim();
  if (!token || token.length > 8192) {
    throw new Error("INVALID_TOKEN");
  }

  const decoded = await verifyFirebaseIdToken(token, resolveFirebaseProjectId());
  return {
    uid: decoded.uid,
    email: String(decoded.email || "").toLowerCase().trim(),
    emailVerified: Boolean(decoded.email_verified),
  };
}

// Verificação direta do ID token do Firebase, sem firebase-admin/auth:
// no servidor publicado esse módulo quebra ao carregar (cadeia
// jwks-rsa -> jose, ERR_REQUIRE_ESM, mesmo erro que derrubou o webhook em
// 22/12/2026) e todo token válido caía em "Autenticação necessária.".
// Aqui conferimos assinatura RS256 com os certificados públicos do Google
// e as claims obrigatórias (aud, iss, exp, iat, sub), igual ao verifyIdToken.
const GOOGLE_SECURETOKEN_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
let certsCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function fetchGoogleCerts(fetchFn: typeof fetch): Promise<Record<string, string>> {
  if (certsCache && certsCache.expiresAt > Date.now()) return certsCache.certs;
  const res = await fetchFn(GOOGLE_SECURETOKEN_CERTS_URL, {
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error("CERTS_UNAVAILABLE");
  const certs = (await res.json()) as Record<string, string>;
  const maxAge = /max-age=(\d+)/.exec(res.headers.get("cache-control") || "");
  const ttlMs = maxAge ? Number(maxAge[1]) * 1000 : 60 * 60 * 1000;
  certsCache = { certs, expiresAt: Date.now() + Math.min(ttlMs, 24 * 60 * 60 * 1000) };
  return certs;
}

function decodeJwtPart(part: string): any {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf-8"));
}

export async function verifyFirebaseIdToken(
  token: string,
  projectId: string,
  fetchFn: typeof fetch = fetch,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): Promise<{ uid: string; email?: string; email_verified?: boolean }> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("INVALID_TOKEN");
  const header = decodeJwtPart(parts[0]);
  const payload = decodeJwtPart(parts[1]);
  if (header.alg !== "RS256" || !header.kid) throw new Error("INVALID_TOKEN");
  if (payload.aud !== projectId) throw new Error("INVALID_TOKEN_AUDIENCE");
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error("INVALID_TOKEN_ISSUER");
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSeconds) {
    throw new Error("TOKEN_EXPIRED");
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSeconds + 300) {
    throw new Error("INVALID_TOKEN");
  }
  if (!payload.sub || typeof payload.sub !== "string") throw new Error("INVALID_TOKEN");

  const certs = await fetchGoogleCerts(fetchFn);
  const certPem = certs[header.kid];
  if (!certPem) throw new Error("INVALID_TOKEN_KEY");
  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${parts[0]}.${parts[1]}`);
  const valid = verifier.verify(certPem, Buffer.from(parts[2], "base64url"));
  if (!valid) throw new Error("INVALID_TOKEN_SIGNATURE");

  return { uid: payload.sub, email: payload.email, email_verified: payload.email_verified };
}
