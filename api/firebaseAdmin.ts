import fs from "fs";
import path from "path";
import { initializeApp, getApps, getApp, cert, type App } from "firebase-admin/app";
import type { Auth } from "firebase-admin/auth";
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

export function getAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }

  const localCfg = readLocalAppletConfig();
  const fallbackProjectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    localCfg.projectId ||
    "lucro-facil-28aaf"
  )
    .replace(/^["']|["']$/g, "")
    .trim();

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

export async function getAdminAuth(): Promise<Auth> {
  const { getAuth } = await import("firebase-admin/auth");
  return getAuth(getAdminApp());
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

  const decoded = await (await getAdminAuth()).verifyIdToken(token);
  return {
    uid: decoded.uid,
    email: String(decoded.email || "").toLowerCase().trim(),
    emailVerified: Boolean(decoded.email_verified),
  };
}
