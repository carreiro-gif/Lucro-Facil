import type { Firestore } from "firebase-admin/firestore";
import { getAdminDb } from "./firebaseAdmin.js";
import {
  DEFAULT_ADMIN_EMAIL,
  isOriginAllowed,
  isValidBrendiOrderUrl,
  decideBrendiWebhookAuth,
  verifyBrendiSignature,
  isFetchedOrderMatch,
} from "./security.js";
import type {
  BrendiDataIntegrity,
  BrendiOrderItem,
  BrendiOrderItemAddon,
  BrendiOrderOperationalStatus,
  BrendiOrderingBasis,
  BrendiPaymentStage,
  BrendiPaymentStatus,
  BrendiSettlementStatus,
  FeeDetail,
  PaymentDetail,
} from "../types.js";

// Known Brendi & Marketplace identifiers
const IFOOD_MERCHANT_ID = "6ed5af29-ea4c-4282-9d22-171d9ccb8fe6";
const FOOD99_SHOP_ID = "5764608110883508219";

const CLOCK_SKEW_TOLERANCE_MS = 10 * 60 * 1000;
const MIN_VALID_YEAR = 2020;

const ORDER_STATUS_RANK: Record<BrendiOrderOperationalStatus, number> = {
  UNKNOWN: 0,
  CREATED: 1,
  CONFIRMED: 2,
  PREPARING: 3,
  READY_FOR_PICKUP: 4,
  PICKUP_AREA_ASSIGNED: 5,
  PICKED_UP: 6,
  DISPATCHED: 7,
  DELIVERED: 8,
  CONCLUDED: 9,
  CANCELLATION_REQUESTED: 10,
  CANCELLED: 11,
};

const PAYMENT_STATUS_RANK: Record<BrendiPaymentStatus, number> = {
  INSUFFICIENT_DATA: 0,
  AWAITING_CONFIRMATION: 1,
  PARTIALLY_CONFIRMED: 2,
  CONFIRMED: 3,
};

const SETTLEMENT_STATUS_RANK: Record<BrendiSettlementStatus, number> = {
  UNKNOWN: 0,
  NOT_APPLICABLE: 0,
  PENDING_PAYOUT: 1,
  SETTLED_TO_STORE: 2,
};

const NON_SETTLED_PAYMENT_STATUSES = new Set([
  "AUTHORIZED",
  "PENDING",
  "AWAITING_PAYMENT",
  "UNPAID",
  "PROCESSING",
  "FAILED",
  "REFUNDED",
  "VOIDED",
  "CANCELLED",
  "CANCELED",
]);

const STORE_SIDE_FEE_TYPES = new Set([
  "marketplacefee",
  "commission",
  "platformfee",
  "paymentfee",
  "anticipationfee",
  "gatewayfee",
]);

const GENERIC_ITEM_NAMES = new Set(["", "produto", "item", "sem nome", "unknown"]);

export function getConfiguredDefaultStoreUuid(): string {
  return (process.env.BRENDI_STORE_UUID || "af48a2e0-7850-4d49-b2f2-c254c9b5880e").trim();
}

function getConfiguredWebhookSecret(): string {
  return (process.env.BRENDI_WEBHOOK_SECRET || "").trim();
}

export function resolveBrendiOAuthCredentials(): { clientId: string; clientSecret: string } | null {
  const clientId = (process.env.BRENDI_CLIENT_ID || "").trim();
  const clientSecret = (process.env.BRENDI_CLIENT_SECRET || "").trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function parseMoneyValue(value: any, depth = 0): number | undefined {
  if (depth > 4 || value === null || value === undefined) return undefined;
  if (typeof value === "number") {
    return Number.isFinite(value) ? Number(value) : undefined;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    let normalized = trimmed;
    if (/^-?\d{1,3}(\.\d{3})*,\d+$/.test(trimmed)) {
      normalized = trimmed.replace(/\./g, "").replace(",", ".");
    } else if (/^-?\d+,\d+$/.test(trimmed)) {
      normalized = trimmed.replace(",", ".");
    } else if (!/^-?\d+(\.\d+)?$/.test(trimmed)) {
      return undefined;
    }
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  if (typeof value === "object") {
    if ("orderAmount" in value) {
      const nested = parseMoneyValue(value.orderAmount, depth + 1);
      if (nested !== undefined) return nested;
    }
    if ("value" in value) {
      const nested = parseMoneyValue(value.value, depth + 1);
      if (nested !== undefined) return nested;
    }
    if ("amount" in value) {
      const nested = parseMoneyValue(value.amount, depth + 1);
      if (nested !== undefined) return nested;
    }
  }
  return undefined;
}

function roundMoney(v: number): number {
  return Number(v.toFixed(2));
}

export function isValidConfirmedTimestamp(ts: unknown, nowMs: number = Date.now()): boolean {
  if (ts === null || ts === undefined) return false;
  let ms: number;
  if (typeof ts === "number") {
    if (!Number.isFinite(ts) || ts <= 0) return false;
    ms = ts;
  } else if (typeof ts === "string") {
    const trimmed = ts.trim();
    if (!trimmed || !/\b20\d{2}\b/.test(trimmed)) return false;
    ms = Date.parse(trimmed);
  } else {
    return false;
  }
  if (!Number.isFinite(ms)) return false;
  const year = new Date(ms).getUTCFullYear();
  if (year < MIN_VALID_YEAR) return false;
  if (ms > nowMs + CLOCK_SKEW_TOLERANCE_MS) return false;
  return true;
}

function toValidIsoTimestamp(ts: unknown, nowMs: number = Date.now()): string | undefined {
  if (!isValidConfirmedTimestamp(ts, nowMs)) return undefined;
  const ms = typeof ts === "number" ? ts : Date.parse(String(ts).trim());
  return new Date(ms).toISOString();
}

export function extractMerchantId(payload: any, req?: any): string {
  const candidates = [
    req?.headers?.["x-app-merchantid"],
    req?.headers?.["x-brendi-store-id"],
    payload?.merchantId,
    payload?.storeId,
    payload?.establishmentId,
    payload?.storeUuid,
    payload?.order?.merchantId,
    payload?.order?.storeId,
    payload?.order?.establishmentId,
    payload?.order?.storeUuid,
    payload?.merchant?.id,
    payload?.store?.id,
    payload?.order?.merchant?.id,
    payload?.order?.store?.id,
    req?.query?.storeUuid,
    req?.query?.merchantId,
    // virtualBrand is strictly the last fallback
    payload?.virtualBrand,
  ];
  for (const c of candidates) {
    const str = c !== null && c !== undefined ? String(c).trim() : "";
    if (str) return str;
  }
  return "";
}

// Helper to determine channel from OpenDelivery payload & merchantId
function resolveSalesChannel(merchantId?: string, rawPayload?: any): string {
  const mId = (merchantId || "").trim();
  const salesChannel = String(rawPayload?.salesChannel || rawPayload?.order?.salesChannel || rawPayload?.channel || "").toUpperCase();
  const orderType = String(rawPayload?.orderType || rawPayload?.order?.orderType || rawPayload?.type || rawPayload?.deliveryType || "").toUpperCase();
  const isDelivery = orderType.includes("DELIV") || salesChannel.includes("DELIV") || Boolean(rawPayload?.deliveryAddress || rawPayload?.order?.delivery?.deliveryAddress);

  if (mId === IFOOD_MERCHANT_ID || mId.toLowerCase().includes("ifood") || salesChannel.includes("IFOOD")) {
    return "iFood";
  }

  if (mId === FOOD99_SHOP_ID || mId.toLowerCase().includes("99food") || salesChannel.includes("99FOOD") || salesChannel.includes("99")) {
    return "99Food";
  }

  const defaultStoreUuid = getConfiguredDefaultStoreUuid();
  if ((defaultStoreUuid && mId === defaultStoreUuid) || mId.toLowerCase().includes("brendi") || salesChannel.includes("BRENDI")) {
    return isDelivery ? "Brendi Delivery" : "Brendi Balcão";
  }

  if (salesChannel.includes("BALCAO") || salesChannel.includes("INDOOR") || orderType.includes("TAKEOUT") || orderType.includes("DINE_IN")) {
    return "Brendi Balcão";
  }

  return isDelivery ? "Brendi Delivery" : "Brendi Balcão";
}

// Find target store owner user in Firestore strictly by registered Store UUID
export async function findUserByStoreUuid(
  db: Firestore,
  storeUuid: string
): Promise<{ userId: string; email?: string; webhookSecret?: string; storeUuid?: string } | null> {
  const cleanStoreUuid = (storeUuid || "").trim().toLowerCase();
  if (!cleanStoreUuid) {
    return null;
  }

  // 1. Query users where integrations.brendi.storeUuid == storeUuid
  try {
    const q = await db.collection("users")
      .where("integrations.brendi.storeUuid", "==", storeUuid.trim())
      .limit(1)
      .get();

    if (!q.empty) {
      const docSnap = q.docs[0];
      const data = docSnap.data() || {};
      return {
        userId: docSnap.id,
        email: data.email,
        webhookSecret: data.integrations?.brendi?.webhookSecret,
        storeUuid: data.integrations?.brendi?.storeUuid,
      };
    }
  } catch (err: any) {
    console.warn("[BRENDI-WEBHOOK] Direct query on integrations.brendi.storeUuid:", err?.message || "erro");
  }

  // 2. Scan users collection for case-insensitive storeUuid match
  try {
    const snapshot = await db.collection("users").get();

    for (const docSnap of snapshot.docs) {
      const data = docSnap.data() || {};
      const userStoreUuid = String(data.integrations?.brendi?.storeUuid || "").trim().toLowerCase();
      if (userStoreUuid && userStoreUuid === cleanStoreUuid) {
        return {
          userId: docSnap.id,
          email: data.email,
          webhookSecret: data.integrations?.brendi?.webhookSecret,
          storeUuid: data.integrations?.brendi?.storeUuid,
        };
      }
    }

    const defaultStoreUuid = getConfiguredDefaultStoreUuid().toLowerCase();
    if (defaultStoreUuid && cleanStoreUuid === defaultStoreUuid) {
      for (const docSnap of snapshot.docs) {
        const data = docSnap.data() || {};
        if (data.email?.toLowerCase().trim() === DEFAULT_ADMIN_EMAIL) {
          return {
            userId: docSnap.id,
            email: data.email,
            webhookSecret: data.integrations?.brendi?.webhookSecret || getConfiguredWebhookSecret(),
            storeUuid: getConfiguredDefaultStoreUuid(),
          };
        }
      }
    }
  } catch (err: any) {
    console.warn("[BRENDI-WEBHOOK] Could not scan users collection:", err?.message || "erro");
  }

  return null;
}

// Token cache for Brendi OpenDelivery API
const brendiTokenCache: { [key: string]: { token: string; expiresAt: number } } = {};

export function clearBrendiTokenCache(): void {
  for (const k of Object.keys(brendiTokenCache)) {
    delete brendiTokenCache[k];
  }
}

export async function getBrendiAccessToken(
  clientId: string,
  clientSecret: string,
  fetchFn: typeof fetch = fetch
): Promise<string | null> {
  if (!clientId || !clientSecret) return null;
  const cacheKey = clientId;
  const now = Date.now();
  if (brendiTokenCache[cacheKey] && brendiTokenCache[cacheKey].expiresAt > now + 60000) {
    return brendiTokenCache[cacheKey].token;
  }

  try {
    const res = await fetchFn("https://api.brendi.com.br/oauth/token", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId.trim(),
        client_secret: clientSecret.trim(),
        grant_type: "client_credentials",
      }).toString(),
    });

    if (!res.ok) {
      console.warn(`[BRENDI-OAUTH] Falha ao obter token (Status ${res.status})`);
      return null;
    }

    const data: any = await res.json();
    if (data.access_token) {
      const expiresInSec = Number(data.expires_in || 3600);
      brendiTokenCache[cacheKey] = {
        token: data.access_token,
        expiresAt: now + expiresInSec * 1000,
      };
      return data.access_token;
    }
  } catch (err: any) {
    console.warn("[BRENDI-OAUTH] Erro na requisição de token OAuth:", err?.message || "erro");
  }
  return null;
}

async function fetchBrendiOrderDetails(
  orderUrl: string,
  token: string,
  fetchFn: typeof fetch = fetch
): Promise<any | null> {
  if (!isValidBrendiOrderUrl(orderUrl) || !token) return null;
  try {
    const res = await fetchFn(orderUrl, {
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      console.warn(`[BRENDI-ORDER] Falha ao buscar detalhes do pedido (Status ${res.status})`);
      return null;
    }

    return await res.json();
  } catch (err: any) {
    console.warn("[BRENDI-ORDER] Erro ao buscar orderURL:", err?.message || "erro");
  }
  return null;
}

function extractAddonsFromItem(item: any): BrendiOrderItemAddon[] {
  const rawAddons =
    item?.options ??
    item?.addons ??
    item?.subItems ??
    item?.extras ??
    item?.garnishes ??
    item?.complements;
  if (!Array.isArray(rawAddons)) return [];

  const addons: BrendiOrderItemAddon[] = [];
  for (const a of rawAddons) {
    if (!a || typeof a !== "object") continue;
    const name = String(a.name || a.title || a.description || a.optionName || "").trim();
    const rawQty = a.quantity ?? a.qty ?? a.amount;
    const quantity = rawQty === undefined ? 1 : Number(rawQty);
    const parsedUnit = parseMoneyValue(a.unitPrice ?? a.price ?? a.unit_price);
    const parsedTotal = parseMoneyValue(a.totalPrice ?? a.total ?? a.total_price);

    let unitPrice = parsedUnit;
    let totalPrice = parsedTotal;
    if (unitPrice === undefined && totalPrice !== undefined && Number.isFinite(quantity) && quantity > 0) {
      unitPrice = totalPrice / quantity;
    }
    if (unitPrice === undefined) unitPrice = 0;
    if (totalPrice === undefined) {
      totalPrice = Number.isFinite(quantity) ? unitPrice * quantity : 0;
    }

    const addon: BrendiOrderItemAddon = {
      name: name || "Adicional",
      quantity: Number.isFinite(quantity) ? quantity : 1,
      unitPrice: Number.isFinite(unitPrice) ? roundMoney(unitPrice) : unitPrice,
      totalPrice: Number.isFinite(totalPrice) ? roundMoney(totalPrice) : totalPrice,
    };
    const id = a.id ?? a.optionId ?? a.productId;
    if (id !== undefined && id !== null && String(id).trim()) addon.id = String(id).trim();
    const externalCode = a.externalCode ?? a.sku ?? a.code;
    if (externalCode !== undefined && externalCode !== null && String(externalCode).trim()) {
      addon.externalCode = String(externalCode).trim();
    }
    addons.push(addon);
  }
  return addons;
}

// Normalize incoming item objects from OpenDelivery / table / comanda / bill structures
export function extractItems(rawPayload: any): BrendiOrderItem[] {
  const candidates = [
    rawPayload?.order?.items,
    rawPayload?.items,
    rawPayload?.order?.orderItems,
    rawPayload?.table?.items,
    rawPayload?.order?.table?.items,
    rawPayload?.comanda?.items,
    rawPayload?.order?.comanda?.items,
    rawPayload?.bill?.items,
    rawPayload?.order?.bill?.items,
  ];

  let rawItems: any[] | null = null;
  for (const candidate of candidates) {
    if (Array.isArray(candidate) && candidate.length > 0) {
      rawItems = candidate;
      break;
    }
  }
  if (!rawItems) return [];

  return rawItems
    .filter((item) => item && typeof item === "object")
    .map((item: any) => {
      const name = String(item.name || item.productName || item.description || item.title || "Produto").trim();
      const rawQty = item.quantity ?? item.qty ?? item.amount;
      const quantity = rawQty === undefined ? 1 : Number(rawQty);

      const parsedUnit = parseMoneyValue(item.unitPrice ?? item.price ?? item.unit_price);
      const parsedTotal = parseMoneyValue(item.totalPrice ?? item.total ?? item.total_price);

      let unitPrice = parsedUnit;
      let totalPrice = parsedTotal;

      if (unitPrice === undefined && totalPrice !== undefined && Number.isFinite(quantity) && quantity > 0) {
        unitPrice = totalPrice / quantity;
      }
      if (unitPrice === undefined) unitPrice = 0;

      if (totalPrice === undefined) {
        totalPrice = Number.isFinite(quantity) ? unitPrice * quantity : NaN;
      }

      const addons = extractAddonsFromItem(item);
      const addonsSum = addons.reduce(
        (sum, a) => sum + (Number.isFinite(a.totalPrice) ? Number(a.totalPrice) : a.unitPrice * a.quantity),
        0
      );

      let addonsIncludedInTotal: boolean | undefined =
        typeof item.addonsIncludedInTotal === "boolean" ? item.addonsIncludedInTotal : undefined;

      if (addonsIncludedInTotal === undefined && addons.length > 0 && addonsSum > 0 && Number.isFinite(totalPrice) && Number.isFinite(unitPrice) && Number.isFinite(quantity)) {
        const baseSum = unitPrice * quantity;
        if (Math.abs(totalPrice - (baseSum + addonsSum)) <= 0.05) {
          addonsIncludedInTotal = true;
        } else if (Math.abs(totalPrice - baseSum) <= 0.05) {
          addonsIncludedInTotal = false;
        }
      }

      const normalized: BrendiOrderItem = {
        name,
        quantity,
        unitPrice: Number.isFinite(unitPrice) ? roundMoney(unitPrice) : unitPrice,
        totalPrice: Number.isFinite(totalPrice) ? roundMoney(totalPrice) : totalPrice,
      };

      const id = item.id ?? item.itemId ?? item.productId;
      if (id !== undefined && id !== null && String(id).trim()) normalized.id = String(id).trim();
      const externalCode = item.externalCode ?? item.sku ?? item.code;
      if (externalCode !== undefined && externalCode !== null && String(externalCode).trim()) {
        normalized.externalCode = String(externalCode).trim();
      }
      const notes = item.notes || item.specialInstructions || item.observations;
      if (notes) normalized.notes = String(notes);
      if (addons.length > 0) normalized.addons = addons;
      if (addonsIncludedInTotal !== undefined) normalized.addonsIncludedInTotal = addonsIncludedInTotal;

      return normalized;
    });
}

function sumItemLine(item: BrendiOrderItem, includeAddonsIfUnknown: boolean): number {
  const base =
    typeof item.totalPrice === "number" && Number.isFinite(item.totalPrice)
      ? item.totalPrice
      : item.unitPrice * item.quantity;
  const addonsSum = Array.isArray(item.addons)
    ? item.addons.reduce(
        (s, a) => s + (typeof a.totalPrice === "number" && Number.isFinite(a.totalPrice) ? a.totalPrice : a.unitPrice * a.quantity),
        0
      )
    : 0;

  if (addonsSum <= 0) return base;
  if (item.addonsIncludedInTotal === true) return base;
  if (item.addonsIncludedInTotal === false) return base + addonsSum;
  return includeAddonsIfUnknown ? base + addonsSum : base;
}

// Extract overall order total along with its source
export function extractTotalWithSource(
  rawPayload: any,
  items: BrendiOrderItem[]
): { total: number; source: "explicit" | "items_fallback" | "missing" } {
  const possibleValues = [
    rawPayload?.order?.total?.orderAmount,
    rawPayload?.total?.orderAmount,
    rawPayload?.order?.total?.value,
    rawPayload?.total?.value,
    rawPayload?.order?.orderAmount,
    rawPayload?.orderAmount,
    rawPayload?.order?.totalAmount,
    rawPayload?.totalAmount,
    rawPayload?.order?.total,
    rawPayload?.total,
  ];

  for (const v of possibleValues) {
    const parsed = parseMoneyValue(v);
    if (parsed !== undefined && Number.isFinite(parsed) && parsed >= 0) {
      return { total: roundMoney(parsed), source: "explicit" };
    }
  }

  if (items.length > 0) {
    const validItems = items.filter(
      (it) =>
        Number.isFinite(it.quantity) &&
        it.quantity > 0 &&
        Number.isFinite(it.unitPrice) &&
        it.unitPrice >= 0 &&
        (it.totalPrice === undefined || (Number.isFinite(it.totalPrice) && it.totalPrice >= 0))
    );
    if (validItems.length === items.length) {
      const sum = validItems.reduce((acc, it) => acc + sumItemLine(it, false), 0);
      return { total: roundMoney(sum), source: "items_fallback" };
    }
  }

  return { total: 0, source: "missing" };
}

// Legacy helper preserved for compatibility
function extractTotal(rawPayload: any, items: BrendiOrderItem[]): number {
  return extractTotalWithSource(rawPayload, items).total;
}

// Recursively remove sensitive data (credit card PAN, CVV, passwords, secrets, tokens)
export function sanitizeSafePaymentObject(data: any): any {
  if (data === null || data === undefined) return undefined;
  if (typeof data !== "object") {
    if (typeof data === "string" && /\b(?:\d[ -]*?){13,19}\b/.test(data)) {
      return "[MASKED]";
    }
    return data;
  }
  if (Array.isArray(data)) {
    const arr = data.map(sanitizeSafePaymentObject).filter((v) => v !== undefined);
    return arr.length > 0 ? arr : undefined;
  }

  const sensitiveKeyRegex = /(card.*num|pan|cvv|cvc|security.*code|password|passwd|secret|token|private)/i;
  const cleaned: Record<string, any> = {};

  for (const [key, val] of Object.entries(data)) {
    if (sensitiveKeyRegex.test(key)) {
      continue;
    }
    const sanitizedVal = sanitizeSafePaymentObject(val);
    if (sanitizedVal !== undefined) {
      cleaned[key] = sanitizedVal;
    }
  }

  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

function mapRawPaymentStage(rawStatus?: string): BrendiPaymentStage | undefined {
  if (!rawStatus) return undefined;
  const s = rawStatus.trim().toUpperCase();
  if (s === "SETTLED") return "SETTLED";
  if (s === "CAPTURED" || s === "PAID") return "CAPTURED";
  if (s === "AUTHORIZED" || s === "PRE_AUTHORIZED" || s === "PREAUTHORIZED") return "AUTHORIZED";
  if (s === "PENDING" || s === "AWAITING_PAYMENT" || s === "UNPAID" || s === "PROCESSING") return "PENDING";
  if (s === "REFUNDED" || s === "VOIDED") return "REFUNDED";
  if (s === "FAILED" || s === "CANCELLED" || s === "CANCELED" || s === "DECLINED") return "FAILED";
  return undefined;
}

// Extract real payment details from OpenDelivery standard payload
export function extractPayments(rawPayload: any): PaymentDetail[] {
  const paymentsObj =
    rawPayload?.order?.payments ??
    rawPayload?.payments ??
    rawPayload?.order?.payment ??
    rawPayload?.payment;

  let rawMethods: any[] = [];

  if (Array.isArray(paymentsObj)) {
    rawMethods = paymentsObj;
  } else if (Array.isArray(paymentsObj?.methods)) {
    rawMethods = paymentsObj.methods;
  } else if (Array.isArray(paymentsObj?.payments)) {
    rawMethods = paymentsObj.payments;
  } else if (paymentsObj && typeof paymentsObj === "object") {
    if (
      paymentsObj.method ||
      paymentsObj.value !== undefined ||
      paymentsObj.amount !== undefined ||
      paymentsObj.type ||
      paymentsObj.status ||
      paymentsObj.prepaid !== undefined ||
      paymentsObj.pending !== undefined
    ) {
      rawMethods = [paymentsObj];
    }
  }

  // Fallback: check top-level or order-level paymentMethod string
  if (rawMethods.length === 0) {
    const singleMethod = rawPayload?.order?.paymentMethod || rawPayload?.paymentMethod;
    if (singleMethod && typeof singleMethod === "string") {
      const singleAmount = parseMoneyValue(
        rawPayload?.order?.total?.orderAmount ?? rawPayload?.total?.orderAmount ?? rawPayload?.total
      );
      const singleType = rawPayload?.order?.paymentType || rawPayload?.paymentType || undefined;
      rawMethods = [
        {
          method: singleMethod,
          value: singleAmount,
          type: singleType,
          status: rawPayload?.order?.paymentStatus ?? rawPayload?.paymentStatus,
          paidAt: rawPayload?.order?.paidAt ?? rawPayload?.paidAt,
        },
      ];
    }
  }

  const results: PaymentDetail[] = [];

  for (const m of rawMethods) {
    if (!m || typeof m !== "object") continue;

    const prepaid = parseMoneyValue(m.prepaid);
    const pending = parseMoneyValue(m.pending);

    let amount = parseMoneyValue(m.value ?? m.amount ?? m.total);
    if (amount === undefined) {
      if (prepaid !== undefined && pending !== undefined && (prepaid > 0 || pending > 0)) {
        amount = prepaid + pending;
      } else if (prepaid !== undefined && prepaid > 0) {
        amount = prepaid;
      } else if (pending !== undefined && pending > 0) {
        amount = pending;
      }
    }
    if (amount !== undefined) amount = roundMoney(amount);

    const rawMethodStr = m.method || m.name || m.paymentMethod || m.code || undefined;
    const method = rawMethodStr ? String(rawMethodStr).trim().toUpperCase() : undefined;

    let type: string | undefined = undefined;
    if (m.type || m.paymentType || m.mode) {
      type = String(m.type || m.paymentType || m.mode).trim().toUpperCase();
    } else if (prepaid !== undefined) {
      type = prepaid > 0 ? "ONLINE" : "OFFLINE";
    }

    const rawStatus = m.status || m.paymentStatus || m.state || undefined;
    const status = rawStatus ? String(rawStatus).trim().toUpperCase() : undefined;
    const stage = mapRawPaymentStage(status);

    const transactionId = m.transactionId || m.authorizationCode || m.tid || m.nsu || undefined;
    const provider = m.provider || m.acquirer || m.issuer || m.card?.acquirer || undefined;
    const brand = m.card?.brand || m.brand || undefined;

    const rawChange = parseMoneyValue(m.cash?.changeFor ?? m.changeFor);
    const changeFor = rawChange !== undefined ? roundMoney(rawChange) : undefined;

    const paidAt = m.paidAt || m.date || undefined;
    const capturedAt = m.capturedAt || undefined;
    const settledAt = m.settledAt || undefined;

    if (method !== undefined || amount !== undefined || status !== undefined || prepaid !== undefined || pending !== undefined) {
      const detail: PaymentDetail = {};
      if (amount !== undefined) detail.amount = amount;
      if (method !== undefined) detail.method = method;
      if (type !== undefined) detail.type = type;
      if (status !== undefined) detail.status = status;
      if (stage !== undefined) detail.stage = stage;
      if (prepaid !== undefined && prepaid >= 0) detail.prepaid = roundMoney(prepaid);
      if (pending !== undefined && pending >= 0) detail.pending = roundMoney(pending);
      if (transactionId) detail.transactionId = String(transactionId);
      if (provider) detail.provider = String(provider);
      if (paidAt) detail.paidAt = String(paidAt);
      if (capturedAt) detail.capturedAt = String(capturedAt);
      if (settledAt) detail.settledAt = String(settledAt);
      if (rawMethodStr) detail.rawMethod = String(rawMethodStr);
      if (brand) detail.brand = String(brand).toUpperCase();
      if (changeFor !== undefined) detail.changeFor = changeFor;

      results.push(detail);
    }
  }

  return results;
}

// Extract real discount and coupon information from payload
export function extractDiscounts(rawPayload: any): { discountAmount?: number; couponAmount?: number; hasCoupon?: boolean } {
  let discountAmount: number | undefined = undefined;

  const rawDiscount = parseMoneyValue(
    rawPayload?.order?.total?.discount ??
    rawPayload?.total?.discount ??
    rawPayload?.order?.discount ??
    rawPayload?.discount
  );

  if (rawDiscount !== undefined && rawDiscount > 0) {
    discountAmount = roundMoney(rawDiscount);
  }

  const rawDiscounts = rawPayload?.order?.discounts || rawPayload?.discounts;
  if (discountAmount === undefined && Array.isArray(rawDiscounts) && rawDiscounts.length > 0) {
    const sum = rawDiscounts.reduce((acc: number, d: any) => {
      const val = parseMoneyValue(d?.amount ?? d?.value) ?? 0;
      return acc + (val > 0 ? val : 0);
    }, 0);
    if (sum > 0) {
      discountAmount = roundMoney(sum);
    }
  }

  let couponAmount: number | undefined = undefined;
  const rawCoupon = parseMoneyValue(
    rawPayload?.order?.couponAmount ??
    rawPayload?.couponAmount ??
    rawPayload?.order?.coupon?.value ??
    rawPayload?.order?.coupon?.amount ??
    (typeof rawPayload?.order?.coupon === "number" ? rawPayload?.order?.coupon : undefined) ??
    (typeof rawPayload?.coupon === "number" ? rawPayload?.coupon : undefined)
  );

  if (rawCoupon !== undefined && rawCoupon > 0) {
    couponAmount = roundMoney(rawCoupon);
  }

  const rawBenefits = rawPayload?.order?.benefits || rawPayload?.benefits;
  if (couponAmount === undefined && Array.isArray(rawBenefits)) {
    const couponBenefit = rawBenefits.find((b: any) =>
      String(b?.target || b?.type || "").toUpperCase().includes("COUPON") ||
      String(b?.name || "").toUpperCase().includes("CUPOM")
    );
    if (couponBenefit) {
      const bVal = parseMoneyValue(couponBenefit.value ?? couponBenefit.amount) ?? 0;
      if (bVal > 0) {
        couponAmount = roundMoney(bVal);
      }
    }
  }

  const hasCoupon =
    couponAmount !== undefined && couponAmount > 0
      ? true
      : Boolean(rawPayload?.hasCoupon || rawPayload?.order?.hasCoupon || undefined);

  return {
    discountAmount,
    couponAmount,
    hasCoupon: hasCoupon ? true : undefined,
  };
}

// Extract real fees present in the OpenDelivery payload
export function extractFees(rawPayload: any): { fees: FeeDetail[]; deliveryFee?: number; serviceFee?: number } {
  const fees: FeeDetail[] = [];

  const rawDelivery = parseMoneyValue(
    rawPayload?.order?.total?.deliveryFee ??
    rawPayload?.total?.deliveryFee ??
    rawPayload?.order?.deliveryFee ??
    rawPayload?.deliveryFee
  );
  const deliveryFee = rawDelivery !== undefined && rawDelivery >= 0 ? roundMoney(rawDelivery) : undefined;

  if (deliveryFee !== undefined && deliveryFee > 0) {
    fees.push({
      type: "deliveryFee",
      amount: deliveryFee,
      sourceType: "real",
      description: "Taxa de entrega registrada no pedido",
    });
  }

  const rawService = parseMoneyValue(
    rawPayload?.order?.total?.serviceFee ??
    rawPayload?.total?.serviceFee ??
    rawPayload?.order?.serviceFee ??
    rawPayload?.serviceFee
  );
  const serviceFee = rawService !== undefined && rawService >= 0 ? roundMoney(rawService) : undefined;

  if (serviceFee !== undefined && serviceFee > 0) {
    fees.push({
      type: "serviceFee",
      amount: serviceFee,
      sourceType: "real",
      description: "Taxa de serviço registrada no pedido",
    });
  }

  const rawAdditionalFees = parseMoneyValue(
    rawPayload?.order?.total?.additionalFees ??
    rawPayload?.total?.additionalFees ??
    rawPayload?.order?.additionalFees ??
    rawPayload?.additionalFees
  );
  if (rawAdditionalFees !== undefined && rawAdditionalFees > 0) {
    fees.push({
      type: "additionalFees",
      amount: roundMoney(rawAdditionalFees),
      sourceType: "real",
      description: "Taxas adicionais registradas no pedido",
    });
  }

  const rawFees = rawPayload?.order?.fees || rawPayload?.fees;
  if (Array.isArray(rawFees)) {
    for (const f of rawFees) {
      if (!f || typeof f !== "object") continue;
      const amount = parseMoneyValue(f.amount ?? f.value);
      if (amount !== undefined && Number.isFinite(amount)) {
        fees.push({
          type: String(f.type || f.name || "fee"),
          amount: roundMoney(amount),
          percentage: typeof f.percentage === "number" ? f.percentage : undefined,
          sourceType: "real",
          description: f.description || f.name || undefined,
        });
      }
    }
  }

  const rawMarketplaceFee = parseMoneyValue(rawPayload?.order?.marketplaceFee ?? rawPayload?.marketplaceFee);
  if (rawMarketplaceFee !== undefined && rawMarketplaceFee > 0) {
    fees.push({
      type: "marketplaceFee",
      amount: roundMoney(rawMarketplaceFee),
      sourceType: "real",
      description: "Taxa de marketplace enviada pela plataforma",
    });
  }

  const rawCommission = parseMoneyValue(rawPayload?.order?.commission ?? rawPayload?.commission);
  if (rawCommission !== undefined && rawCommission > 0) {
    fees.push({
      type: "commission",
      amount: roundMoney(rawCommission),
      sourceType: "real",
      description: "Comissão da plataforma enviada no pedido",
    });
  }

  const rawPlatformFee = parseMoneyValue(rawPayload?.order?.platformFee ?? rawPayload?.platformFee);
  if (rawPlatformFee !== undefined && rawPlatformFee > 0) {
    fees.push({
      type: "platformFee",
      amount: roundMoney(rawPlatformFee),
      sourceType: "real",
      description: "Taxa da plataforma enviada no pedido",
    });
  }

  return { fees, deliveryFee, serviceFee };
}

// Extract subtotal if available or sum from items
export function extractSubtotal(rawPayload: any, items: BrendiOrderItem[]): number | undefined {
  const possibleSubtotals = [
    rawPayload?.order?.total?.itemsPrice,
    rawPayload?.total?.itemsPrice,
    rawPayload?.order?.total?.subTotal,
    rawPayload?.total?.subTotal,
    rawPayload?.order?.subTotal,
    rawPayload?.subTotal,
    rawPayload?.subtotal,
  ];

  for (const v of possibleSubtotals) {
    const parsed = parseMoneyValue(v);
    if (parsed !== undefined && Number.isFinite(parsed) && parsed >= 0) {
      return roundMoney(parsed);
    }
  }

  if (items.length > 0) {
    const valid = items.every(
      (it) => Number.isFinite(it.quantity) && it.quantity > 0 && Number.isFinite(it.unitPrice) && it.unitPrice >= 0
    );
    if (valid) {
      const sum = items.reduce((s, it) => s + sumItemLine(it, false), 0);
      return roundMoney(sum);
    }
  }

  return undefined;
}

// Preserve safe raw payment metadata without sensitive information
export function extractSafeRawPaymentData(rawPayload: any): any {
  const rawPayments =
    rawPayload?.order?.payments ??
    rawPayload?.payments ??
    rawPayload?.order?.payment ??
    rawPayload?.payment;

  if (rawPayments && typeof rawPayments === "object") {
    return sanitizeSafePaymentObject(rawPayments);
  }

  return undefined;
}

// Clean undefined / NaN / Infinity fields to avoid Firestore crashes
export function cleanUndefined(obj: any): any {
  if (obj === undefined) return null;
  if (obj === null) return null;
  if (typeof obj === "number") return Number.isFinite(obj) ? obj : null;
  if (Array.isArray(obj)) return obj.map(cleanUndefined);
  if (typeof obj === "object") {
    const cleaned: any = {};
    for (const key of Object.keys(obj)) {
      if (obj[key] !== undefined) {
        cleaned[key] = cleanUndefined(obj[key]);
      }
    }
    return cleaned;
  }
  return obj;
}

// Resolve operational order status strictly separated from payment status
export function resolveOrderStatus(payload: any): {
  orderStatus: BrendiOrderOperationalStatus | null;
  rawOrderStatus: string;
  isPaymentOnlyEvent: boolean;
} {
  const rawCandidate =
    payload?.order?.status ??
    payload?.status ??
    payload?.code ??
    payload?.event ??
    payload?.eventType ??
    "";
  const raw = String(rawCandidate || "").trim().toUpperCase();

  if (!raw) {
    return { orderStatus: "UNKNOWN", rawOrderStatus: "", isPaymentOnlyEvent: false };
  }

  if (raw === "PAID") {
    return { orderStatus: null, rawOrderStatus: "PAID", isPaymentOnlyEvent: true };
  }

  switch (raw) {
    case "CREATED":
    case "PLC":
    case "PLACED":
      return { orderStatus: "CREATED", rawOrderStatus: raw, isPaymentOnlyEvent: false };
    case "CONFIRMED":
    case "CFM":
      return { orderStatus: "CONFIRMED", rawOrderStatus: raw, isPaymentOnlyEvent: false };
    case "PREPARING":
    case "IN_PREPARATION":
      return { orderStatus: "PREPARING", rawOrderStatus: raw, isPaymentOnlyEvent: false };
    case "READY_FOR_PICKUP":
    case "RTP":
      return { orderStatus: "READY_FOR_PICKUP", rawOrderStatus: raw, isPaymentOnlyEvent: false };
    case "PICKUP_AREA_ASSIGNED":
      return { orderStatus: "PICKUP_AREA_ASSIGNED", rawOrderStatus: raw, isPaymentOnlyEvent: false };
    case "PICKED_UP":
      return { orderStatus: "PICKED_UP", rawOrderStatus: raw, isPaymentOnlyEvent: false };
    case "DISPATCHED":
    case "DSP":
      return { orderStatus: "DISPATCHED", rawOrderStatus: raw, isPaymentOnlyEvent: false };
    case "DELIVERED":
      return { orderStatus: "DELIVERED", rawOrderStatus: raw, isPaymentOnlyEvent: false };
    case "CONCLUDED":
    case "CON":
    case "FINALIZADO":
      return { orderStatus: "CONCLUDED", rawOrderStatus: raw, isPaymentOnlyEvent: false };
    case "CANCELLED":
    case "CANCELED":
    case "CAN":
      return { orderStatus: "CANCELLED", rawOrderStatus: raw, isPaymentOnlyEvent: false };
    case "CANCELLATION_REQUESTED":
      return { orderStatus: "CANCELLATION_REQUESTED", rawOrderStatus: raw, isPaymentOnlyEvent: false };
    // CLOSED and any unconfirmed code remain strictly UNKNOWN
    default:
      return { orderStatus: "UNKNOWN", rawOrderStatus: raw, isPaymentOnlyEvent: false };
  }
}

function resolveSettlementStatus(rawPayload: any): BrendiSettlementStatus {
  const settlementObj =
    rawPayload?.order?.settlement ??
    rawPayload?.settlement ??
    rawPayload?.order?.payout ??
    rawPayload?.payout;

  if (!settlementObj || typeof settlementObj !== "object") return "UNKNOWN";

  if (settlementObj.settledToStore === true) return "SETTLED_TO_STORE";

  const status = String(settlementObj.status || settlementObj.state || "").trim().toUpperCase();
  if (
    status === "SETTLED_TO_STORE" ||
    status === "PAID_OUT" ||
    status === "TRANSFERRED" ||
    status === "REPASSED" ||
    status === "COMPLETED"
  ) {
    return "SETTLED_TO_STORE";
  }
  if (
    status === "PENDING_PAYOUT" ||
    status === "PENDING" ||
    status === "SCHEDULED" ||
    status === "WAITING"
  ) {
    return "PENDING_PAYOUT";
  }
  return "UNKNOWN";
}

// Strict resolution of customer payment status, stage, and store settlement status
export function resolvePaymentInfo(
  rawPayload: any,
  payments: PaymentDetail[],
  total: number,
  nowMs: number = Date.now()
): {
  paymentStatus: BrendiPaymentStatus;
  paymentStage: BrendiPaymentStage;
  settlementStatus: BrendiSettlementStatus;
  prepaidAmount?: number;
  pendingAmount?: number;
} {
  const paymentsContainer =
    rawPayload?.order?.payments ??
    rawPayload?.payments ??
    rawPayload?.order?.payment ??
    rawPayload?.payment;

  const containerPrepaid =
    paymentsContainer && typeof paymentsContainer === "object" && !Array.isArray(paymentsContainer)
      ? parseMoneyValue(paymentsContainer.prepaid)
      : undefined;
  const containerPending =
    paymentsContainer && typeof paymentsContainer === "object" && !Array.isArray(paymentsContainer)
      ? parseMoneyValue(paymentsContainer.pending)
      : undefined;

  let confirmedAmount = 0;
  let pendingAmount = 0;
  let hasExplicitPending = false;
  let hasAuthorized = false;
  let hasSettled = false;
  let hasCaptured = false;
  let hasRefunded = false;
  let hasFailed = false;
  let hasMethodPrepaidOrPending = false;

  for (const m of payments) {
    const statusUpper = String(m.status || "").trim().toUpperCase();
    const methodUpper = String(m.method || "").trim().toUpperCase();
    const typeUpper = String(m.type || "").trim().toUpperCase();
    const isExplicitNonSettled = NON_SETTLED_PAYMENT_STATUSES.has(statusUpper);

    const methodPending = typeof m.pending === "number" && Number.isFinite(m.pending) && m.pending > 0 ? m.pending : 0;
    const methodPrepaid = typeof m.prepaid === "number" && Number.isFinite(m.prepaid) && m.prepaid > 0 ? m.prepaid : 0;
    const methodAmount = typeof m.amount === "number" && Number.isFinite(m.amount) && m.amount > 0 ? m.amount : 0;

    if (m.prepaid !== undefined || m.pending !== undefined) {
      hasMethodPrepaidOrPending = true;
    }

    if (methodPending > 0) {
      pendingAmount += methodPending;
      hasExplicitPending = true;
    }

    // Strict timestamp validation — NEVER overrides explicit non-settled statuses or pending > 0
    const hasValidSettledAt = isValidConfirmedTimestamp(m.settledAt, nowMs);
    const hasValidCapturedAt = isValidConfirmedTimestamp(m.capturedAt, nowMs);
    const hasValidPaidAt = isValidConfirmedTimestamp(m.paidAt, nowMs);

    if (statusUpper === "REFUNDED" || statusUpper === "VOIDED") {
      hasRefunded = true;
      continue;
    }

    if (statusUpper === "FAILED" || statusUpper === "CANCELLED" || statusUpper === "CANCELED" || statusUpper === "DECLINED") {
      hasFailed = true;
      continue;
    }

    if (statusUpper === "AUTHORIZED" || statusUpper === "PRE_AUTHORIZED" || statusUpper === "PREAUTHORIZED") {
      hasAuthorized = true;
      if (methodPending <= 0 && methodAmount > 0) {
        pendingAmount += methodAmount;
      }
      continue;
    }

    if (statusUpper === "PENDING" || statusUpper === "AWAITING_PAYMENT" || statusUpper === "UNPAID" || statusUpper === "PROCESSING") {
      hasExplicitPending = true;
      if (methodPending <= 0 && methodAmount > 0) {
        pendingAmount += methodAmount;
      }
      continue;
    }

    if (statusUpper === "SETTLED") {
      hasSettled = true;
      confirmedAmount += methodPending > 0 ? methodPrepaid : (methodPrepaid > 0 ? methodPrepaid : methodAmount);
      continue;
    }

    if (statusUpper === "CAPTURED" || statusUpper === "PAID") {
      hasCaptured = true;
      confirmedAmount += methodPending > 0 ? methodPrepaid : (methodPrepaid > 0 ? methodPrepaid : methodAmount);
      continue;
    }

    // If no explicit non-settled status: evaluate validated timestamps and prepaid amounts
    if (!isExplicitNonSettled) {
      if (hasValidSettledAt && methodPending <= 0.01) {
        hasSettled = true;
        confirmedAmount += methodPrepaid > 0 ? methodPrepaid : methodAmount;
        continue;
      }
      if (hasValidCapturedAt && methodPending <= 0.01) {
        hasCaptured = true;
        confirmedAmount += methodPrepaid > 0 ? methodPrepaid : methodAmount;
        continue;
      }
      if (hasValidPaidAt && methodPending <= 0.01) {
        hasCaptured = true;
        confirmedAmount += methodPrepaid > 0 ? methodPrepaid : methodAmount;
        continue;
      }
      if (methodPrepaid > 0) {
        hasCaptured = true;
        confirmedAmount += methodPrepaid;
        continue;
      }
    }

    // OFFLINE / CASH without explicit confirmation or pendency => INSUFFICIENT_DATA
    if (typeUpper === "OFFLINE" || methodUpper === "CASH") {
      continue;
    }
  }

  // Factor container-level prepaid/pending ONLY if methods didn't already carry them
  if (!hasMethodPrepaidOrPending) {
    if (containerPending !== undefined && containerPending > 0) {
      pendingAmount = Math.max(pendingAmount, containerPending);
      hasExplicitPending = true;
    }
    if (containerPrepaid !== undefined && containerPrepaid > 0 && !hasAuthorized && !hasRefunded && !hasFailed) {
      const containerStatus =
        paymentsContainer && typeof paymentsContainer === "object" && !Array.isArray(paymentsContainer)
          ? String(paymentsContainer.status || "").trim().toUpperCase()
          : "";
      if (!NON_SETTLED_PAYMENT_STATUSES.has(containerStatus)) {
        confirmedAmount = Math.max(confirmedAmount, containerPrepaid);
        hasCaptured = true;
      }
    }
  }

  const finalPrepaid = confirmedAmount > 0 ? roundMoney(confirmedAmount) : (containerPrepaid !== undefined && containerPrepaid === 0 ? 0 : undefined);
  const finalPending = pendingAmount > 0 ? roundMoney(pendingAmount) : (containerPending !== undefined && containerPending === 0 ? 0 : undefined);

  let paymentStage: BrendiPaymentStage = "UNKNOWN";
  if (hasSettled) paymentStage = "SETTLED";
  else if (hasCaptured) paymentStage = "CAPTURED";
  else if (hasAuthorized) paymentStage = "AUTHORIZED";
  else if (hasRefunded) paymentStage = "REFUNDED";
  else if (hasFailed) paymentStage = "FAILED";
  else if (hasExplicitPending) paymentStage = "PENDING";
  else if (payments.length === 0 && containerPrepaid === undefined && containerPending === undefined) {
    paymentStage = "NONE";
  }

  const settlementStatus = resolveSettlementStatus(rawPayload);

  // Never falsely mark total <= 0 as CONFIRMED
  if (!Number.isFinite(total) || total <= 0) {
    return {
      paymentStatus: hasAuthorized || hasExplicitPending ? "AWAITING_CONFIRMATION" : "INSUFFICIENT_DATA",
      paymentStage,
      settlementStatus,
      prepaidAmount: finalPrepaid,
      pendingAmount: finalPending,
    };
  }

  const tolerance = 0.01;
  let paymentStatus: BrendiPaymentStatus = "INSUFFICIENT_DATA";

  if (confirmedAmount > tolerance && pendingAmount > tolerance) {
    paymentStatus = "PARTIALLY_CONFIRMED";
  } else if (confirmedAmount >= total - tolerance && pendingAmount <= tolerance) {
    paymentStatus = "CONFIRMED";
  } else if (confirmedAmount > tolerance && confirmedAmount < total - tolerance) {
    paymentStatus = "PARTIALLY_CONFIRMED";
  } else if (hasAuthorized) {
    paymentStatus = "AWAITING_CONFIRMATION";
  } else if (hasExplicitPending || pendingAmount > tolerance) {
    paymentStatus = "AWAITING_CONFIRMATION";
  } else if (hasRefunded || hasFailed) {
    paymentStatus = "INSUFFICIENT_DATA";
  }

  return {
    paymentStatus,
    paymentStage,
    settlementStatus,
    prepaidAmount: finalPrepaid,
    pendingAmount: finalPending,
  };
}

// Reconcile order total against items, addons, fees, and discounts without double-counting
export function reconcileOrderTotal(input: {
  total: number;
  items: BrendiOrderItem[];
  fees?: FeeDetail[];
  deliveryFee?: number;
  serviceFee?: number;
  discountAmount?: number;
  couponAmount?: number;
}): {
  reconciled: boolean;
  expectedCandidates: number[];
  bestExpected: number;
  diff: number;
} {
  const { total, items, fees = [], deliveryFee, serviceFee, discountAmount, couponAmount } = input;

  if (!Number.isFinite(total) || total < 0) {
    return { reconciled: false, expectedCandidates: [0], bestExpected: 0, diff: Math.abs(total || 0) };
  }

  // Item base candidates (avoid double-counting addons; handle optional addonsIncludedInTotal)
  const itemsWithoutUnknownAddons = items.reduce((s, it) => s + sumItemLine(it, false), 0);
  const itemsWithUnknownAddons = items.reduce((s, it) => s + sumItemLine(it, true), 0);
  const itemCandidates =
    Math.abs(itemsWithoutUnknownAddons - itemsWithUnknownAddons) > 0.01
      ? [itemsWithoutUnknownAddons, itemsWithUnknownAddons]
      : [itemsWithoutUnknownAddons];

  // Fees sum deduplicating deliveryFee/serviceFee and excluding store-side deductions
  let feesSum = 0;
  let sawDeliveryFee = false;
  let sawServiceFee = false;

  for (const f of fees) {
    if (!f || !Number.isFinite(f.amount) || f.amount <= 0) continue;
    const typeLower = String(f.type || "").trim().toLowerCase();
    if (STORE_SIDE_FEE_TYPES.has(typeLower)) continue;
    if (typeLower === "deliveryfee" || typeLower === "delivery") {
      if (sawDeliveryFee) continue;
      sawDeliveryFee = true;
    } else if (typeLower === "servicefee" || typeLower === "service") {
      if (sawServiceFee) continue;
      sawServiceFee = true;
    }
    feesSum += f.amount;
  }

  if (!sawDeliveryFee && typeof deliveryFee === "number" && Number.isFinite(deliveryFee) && deliveryFee > 0) {
    feesSum += deliveryFee;
  }
  if (!sawServiceFee && typeof serviceFee === "number" && Number.isFinite(serviceFee) && serviceFee > 0) {
    feesSum += serviceFee;
  }

  // Discount candidates (avoid double-counting coupon vs discount when mirrored)
  const d = typeof discountAmount === "number" && Number.isFinite(discountAmount) && discountAmount > 0 ? discountAmount : 0;
  const c = typeof couponAmount === "number" && Number.isFinite(couponAmount) && couponAmount > 0 ? couponAmount : 0;
  const discountCandidates =
    d > 0 && c > 0
      ? [Math.max(d, c), d + c]
      : [Math.max(d, c)];

  const expectedCandidates: number[] = [];
  for (const itSum of itemCandidates) {
    for (const disc of discountCandidates) {
      const candidate = roundMoney(Math.max(0, itSum + feesSum - disc));
      if (!expectedCandidates.some((x) => Math.abs(x - candidate) <= 0.01)) {
        expectedCandidates.push(candidate);
      }
    }
  }

  let bestExpected = expectedCandidates[0] ?? 0;
  let minDiff = Math.abs(total - bestExpected);
  for (const cand of expectedCandidates) {
    const diff = Math.abs(total - cand);
    if (diff < minDiff) {
      minDiff = diff;
      bestExpected = cand;
    }
  }

  const tolerance = Math.max(0.1, total * 0.02);
  return {
    reconciled: minDiff <= tolerance,
    expectedCandidates,
    bestExpected,
    diff: roundMoney(minDiff),
  };
}

export function evaluateItemsQuality(items: BrendiOrderItem[]): {
  isEmpty: boolean;
  hasInvalidValues: boolean;
  isGenericNamesOnly: boolean;
  hasIds: number;
  hasAddons: number;
  addonCount: number;
  score: number;
} {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      isEmpty: true,
      hasInvalidValues: false,
      isGenericNamesOnly: false,
      hasIds: 0,
      hasAddons: 0,
      addonCount: 0,
      score: 0,
    };
  }

  let hasInvalidValues = false;
  let nonGenericCount = 0;
  let hasIds = 0;
  let hasAddons = 0;
  let addonCount = 0;

  for (const it of items) {
    if (!it || typeof it !== "object") {
      hasInvalidValues = true;
      continue;
    }
    const nameLower = String(it.name || "").trim().toLowerCase();
    if (!GENERIC_ITEM_NAMES.has(nameLower)) nonGenericCount++;

    if (!Number.isFinite(it.quantity) || it.quantity <= 0) hasInvalidValues = true;
    if (!Number.isFinite(it.unitPrice) || it.unitPrice < 0) hasInvalidValues = true;
    if (it.totalPrice !== undefined && (!Number.isFinite(it.totalPrice) || it.totalPrice < 0)) hasInvalidValues = true;

    if (it.id || it.externalCode) hasIds++;
    if (Array.isArray(it.addons) && it.addons.length > 0) {
      hasAddons++;
      addonCount += it.addons.length;
      for (const a of it.addons) {
        if (!Number.isFinite(a.quantity) || a.quantity <= 0 || !Number.isFinite(a.unitPrice) || a.unitPrice < 0) {
          hasInvalidValues = true;
        }
      }
    }
  }

  const isGenericNamesOnly = nonGenericCount === 0;
  let score = 0;
  if (!hasInvalidValues) {
    score += 100;
    if (!isGenericNamesOnly) score += 20;
    score += Math.min(hasIds, 10) * 3;
    score += Math.min(hasAddons, 10) * 3;
  }

  return {
    isEmpty: false,
    hasInvalidValues,
    isGenericNamesOnly,
    hasIds,
    hasAddons,
    addonCount,
    score,
  };
}

export function extractEventFreshness(
  rawPayload: any,
  nowMs: number = Date.now()
): { eventVersion?: number; eventTimestamp?: string; orderingBasis: BrendiOrderingBasis } {
  const versionCandidates = [
    rawPayload?.eventVersion,
    rawPayload?.version,
    rawPayload?.sequence,
    rawPayload?.order?.version,
    rawPayload?.eventSequence,
  ];
  let eventVersion: number | undefined = undefined;
  for (const v of versionCandidates) {
    const n = typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v.trim()) : NaN;
    if (Number.isInteger(n) && n >= 0) {
      eventVersion = n;
      break;
    }
  }

  // Note: NEVER use order.createdAt as eventTimestamp
  const tsCandidates = [
    rawPayload?.eventTimestamp,
    rawPayload?.occurredAt,
    rawPayload?.eventDate,
    rawPayload?.order?.updatedAt,
    rawPayload?.updatedAt,
    rawPayload?.timestamp,
  ];
  let eventTimestamp: string | undefined = undefined;
  for (const ts of tsCandidates) {
    const iso = toValidIsoTimestamp(ts, nowMs);
    if (iso) {
      eventTimestamp = iso;
      break;
    }
  }

  const orderingBasis: BrendiOrderingBasis =
    eventVersion !== undefined
      ? "event_version"
      : eventTimestamp !== undefined
      ? "event_timestamp"
      : "received_at_conservative";

  return { eventVersion, eventTimestamp, orderingBasis };
}

export function compareEventFreshness(
  existing: { lastEventVersion?: number; lastEventAt?: string } | null | undefined,
  incoming: { lastEventVersion?: number; lastEventAt?: string }
): { relation: "newer" | "equal" | "stale" | "unknown"; basis: BrendiOrderingBasis } {
  if (!existing) {
    const basis: BrendiOrderingBasis =
      incoming.lastEventVersion !== undefined
        ? "event_version"
        : incoming.lastEventAt !== undefined
        ? "event_timestamp"
        : "received_at_conservative";
    return { relation: "newer", basis };
  }

  if (typeof existing.lastEventVersion === "number" && typeof incoming.lastEventVersion === "number") {
    if (incoming.lastEventVersion > existing.lastEventVersion) return { relation: "newer", basis: "event_version" };
    if (incoming.lastEventVersion < existing.lastEventVersion) return { relation: "stale", basis: "event_version" };
    return { relation: "equal", basis: "event_version" };
  }

  if (existing.lastEventAt && incoming.lastEventAt) {
    const exMs = Date.parse(existing.lastEventAt);
    const inMs = Date.parse(incoming.lastEventAt);
    if (Number.isFinite(exMs) && Number.isFinite(inMs)) {
      if (inMs > exMs) return { relation: "newer", basis: "event_timestamp" };
      if (inMs < exMs) return { relation: "stale", basis: "event_timestamp" };
      return { relation: "equal", basis: "event_timestamp" };
    }
  }

  return { relation: "unknown", basis: "received_at_conservative" };
}

function computeDataIntegrity(items: BrendiOrderItem[], total: number): BrendiDataIntegrity {
  const hasItems = Array.isArray(items) && items.length > 0 && !evaluateItemsQuality(items).hasInvalidValues;
  const hasTotal = typeof total === "number" && Number.isFinite(total) && total > 0;
  if (hasItems && hasTotal) return "complete";
  if (!hasItems && !hasTotal) return "missing_both";
  if (!hasItems) return "missing_items";
  return "missing_total";
}

function stableEqualsIgnoringTimestamps(a: any, b: any): boolean {
  const strip = (obj: any) => {
    if (!obj || typeof obj !== "object") return obj;
    const copy: Record<string, any> = {};
    for (const k of Object.keys(obj).sort()) {
      if (k === "updatedAt" || k === "receivedAt") continue;
      copy[k] = obj[k];
    }
    return copy;
  };
  return JSON.stringify(strip(a)) === JSON.stringify(strip(b));
}

function fillMissingAuxiliaryFields(
  target: Record<string, any>,
  incoming: Record<string, any>
): boolean {
  let filled = false;
  const scalarFields = [
    "displayId",
    "customerName",
    "customerPhone",
    "deliveryType",
    "deliveryFee",
    "serviceFee",
    "discountAmount",
    "couponAmount",
    "hasCoupon",
    "subtotal",
    "rawPaymentData",
  ];
  for (const field of scalarFields) {
    if (
      (target[field] === undefined || target[field] === null || target[field] === "") &&
      incoming[field] !== undefined &&
      incoming[field] !== null &&
      incoming[field] !== ""
    ) {
      target[field] = incoming[field];
      filled = true;
    }
  }
  if ((!Array.isArray(target.payments) || target.payments.length === 0) && Array.isArray(incoming.payments) && incoming.payments.length > 0) {
    target.payments = incoming.payments;
    filled = true;
  }
  if ((!Array.isArray(target.fees) || target.fees.length === 0) && Array.isArray(incoming.fees) && incoming.fees.length > 0) {
    target.fees = incoming.fees;
    filled = true;
  }
  if ((!Array.isArray(target.items) || target.items.length === 0) && Array.isArray(incoming.items) && incoming.items.length > 0) {
    const q = evaluateItemsQuality(incoming.items);
    if (!q.hasInvalidValues) {
      target.items = incoming.items;
      filled = true;
    }
  }
  if ((!Number.isFinite(target.total) || target.total <= 0) && Number.isFinite(incoming.total) && incoming.total > 0) {
    target.total = incoming.total;
    filled = true;
  }
  if (
    target.lastEnrichmentStatus !== incoming.lastEnrichmentStatus &&
    incoming.lastEnrichmentStatus === "oauth_not_configured" &&
    !target.lastEnrichmentStatus
  ) {
    target.lastEnrichmentStatus = incoming.lastEnrichmentStatus;
    filled = true;
  }
  return filled;
}

export interface IncomingBrendiOrderData {
  id: string;
  orderId: string;
  displayId?: string;
  createdAt: string;
  channel: string;
  merchantId: string;
  items: BrendiOrderItem[];
  total: number;
  totalSource?: "explicit" | "items_fallback" | "missing";
  subtotal?: number;
  deliveryFee?: number;
  serviceFee?: number;
  discountAmount?: number;
  hasCoupon?: boolean;
  couponAmount?: number;
  payments?: PaymentDetail[];
  fees?: FeeDetail[];
  rawPaymentData?: any;
  orderStatus: BrendiOrderOperationalStatus | null;
  rawOrderStatus: string;
  isPaymentOnlyEvent?: boolean;
  paymentStatus: BrendiPaymentStatus;
  paymentStage: BrendiPaymentStage;
  settlementStatus: BrendiSettlementStatus;
  prepaidAmount?: number;
  pendingAmount?: number;
  orderingBasis: BrendiOrderingBasis;
  lastEventAt?: string;
  lastEventVersion?: number;
  lastEnrichmentStatus?: string;
  customerName?: string;
  customerPhone?: string;
  deliveryType?: string;
  userId: string;
  receivedAt: string;
  updatedAt: string;
}

// Pure merge function executed inside Firestore transaction (zero I/O, zero side effects)
export function mergeBrendiOrder(
  existing: Record<string, any> | null,
  incoming: IncomingBrendiOrderData,
  nowIso: string
): { doc: Record<string, any>; changed: boolean; reason: string; staleIgnored: boolean } {
  const { isPaymentOnlyEvent, totalSource, ...incomingCleanFields } = incoming;

  if (!existing) {
    const initialOrderStatus: BrendiOrderOperationalStatus = incoming.orderStatus ?? "UNKNOWN";
    const incomingQuality = evaluateItemsQuality(incoming.items);
    const safeItems = incomingQuality.hasInvalidValues ? [] : incoming.items;
    const safeTotal = Number.isFinite(incoming.total) && incoming.total >= 0 ? roundMoney(incoming.total) : 0;

    const doc = cleanUndefined({
      ...incomingCleanFields,
      items: safeItems,
      total: safeTotal,
      status: initialOrderStatus,
      orderStatus: initialOrderStatus,
      dataIntegrity: computeDataIntegrity(safeItems, safeTotal),
      receivedAt: incoming.receivedAt || nowIso,
      updatedAt: nowIso,
    });
    return { doc, changed: true, reason: "created", staleIgnored: false };
  }

  const merged: Record<string, any> = { ...existing };
  const { relation, basis } = compareEventFreshness(existing, incoming);

  // Stale event handling: never downgrade status, payment, items, or total
  if (relation === "stale") {
    const filled = fillMissingAuxiliaryFields(merged, incomingCleanFields);
    merged.dataIntegrity = computeDataIntegrity(merged.items || [], Number(merged.total || 0));
    merged.ignoredStaleEventCount = Number(existing.ignoredStaleEventCount || 0) + 1;
    merged.lastIgnoredEventAt = nowIso;
    merged.updatedAt = nowIso;
    return {
      doc: cleanUndefined(merged),
      changed: true,
      reason: filled ? "stale_filled_missing_auxiliary" : "stale_ignored",
      staleIgnored: true,
    };
  }

  // 1. Operational status (strictly independent of paymentStatus)
  const existingOrderStatus: BrendiOrderOperationalStatus =
    (existing.orderStatus as BrendiOrderOperationalStatus) ||
    (existing.status as BrendiOrderOperationalStatus) ||
    "UNKNOWN";
  let nextOrderStatus: BrendiOrderOperationalStatus = existingOrderStatus;

  if (!isPaymentOnlyEvent && incoming.orderStatus !== null) {
    if (existingOrderStatus === "CANCELLED") {
      // Terminal state — never revert
      nextOrderStatus = "CANCELLED";
    } else if (incoming.orderStatus === "CANCELLED") {
      nextOrderStatus = "CANCELLED";
      if (!merged.cancelledAt) merged.cancelledAt = nowIso;
      if (existingOrderStatus === "CANCELLATION_REQUESTED") {
        merged.cancellationOutcome = "confirmed";
        merged.cancellationResolvedAt = nowIso;
      }
    } else if (incoming.orderStatus === "CANCELLATION_REQUESTED") {
      // Distinct state — does NOT set cancelledAt
      nextOrderStatus = "CANCELLATION_REQUESTED";
    } else if (existingOrderStatus === "CANCELLATION_REQUESTED") {
      if (
        relation === "newer" &&
        (incoming.orderStatus === "DELIVERED" || incoming.orderStatus === "CONCLUDED")
      ) {
        nextOrderStatus = incoming.orderStatus;
        merged.cancellationOutcome = "rejected_or_continued";
        merged.cancellationResolvedAt = nowIso;
      } else {
        nextOrderStatus = "CANCELLATION_REQUESTED";
      }
    } else if (incoming.orderStatus === "UNKNOWN") {
      nextOrderStatus = existingOrderStatus;
    } else {
      const existingRank = ORDER_STATUS_RANK[existingOrderStatus] ?? 0;
      const incomingRank = ORDER_STATUS_RANK[incoming.orderStatus] ?? 0;
      if (incomingRank >= existingRank) {
        nextOrderStatus = incoming.orderStatus;
      }
    }
  }

  merged.orderStatus = nextOrderStatus;
  merged.status = nextOrderStatus;
  if (incoming.rawOrderStatus && (relation === "newer" || !existing.rawOrderStatus)) {
    merged.rawOrderStatus = incoming.rawOrderStatus;
  }

  // 2. Payment status, stage & settlement status (strictly independent of orderStatus)
  const existingPayStatus: BrendiPaymentStatus =
    (existing.paymentStatus as BrendiPaymentStatus) || "INSUFFICIENT_DATA";
  const existingPayStage: BrendiPaymentStage =
    (existing.paymentStage as BrendiPaymentStage) || "UNKNOWN";
  const existingSettlement: BrendiSettlementStatus =
    (existing.settlementStatus as BrendiSettlementStatus) || "UNKNOWN";

  if (
    relation === "newer" &&
    (incoming.paymentStage === "REFUNDED" || incoming.paymentStage === "FAILED")
  ) {
    merged.paymentStage = incoming.paymentStage;
    if (existingPayStatus !== "CONFIRMED" || incoming.paymentStage === "REFUNDED") {
      merged.paymentStatus = incoming.paymentStatus;
    }
  } else {
    const existingPayRank = PAYMENT_STATUS_RANK[existingPayStatus] ?? 0;
    const incomingPayRank = PAYMENT_STATUS_RANK[incoming.paymentStatus] ?? 0;
    if (incomingPayRank > existingPayRank) {
      merged.paymentStatus = incoming.paymentStatus;
      merged.paymentStage = incoming.paymentStage;
    } else if (incomingPayRank === existingPayRank && incoming.paymentStage !== "UNKNOWN" && incoming.paymentStage !== "NONE") {
      // Allow AUTHORIZED -> CAPTURED -> SETTLED refinement on same/newer event
      if (
        existingPayStage === "UNKNOWN" ||
        existingPayStage === "NONE" ||
        (existingPayStage === "CAPTURED" && incoming.paymentStage === "SETTLED") ||
        (existingPayStage === "PENDING" && incoming.paymentStage === "AUTHORIZED")
      ) {
        merged.paymentStage = incoming.paymentStage;
      }
    }
  }

  const existingSettRank = SETTLEMENT_STATUS_RANK[existingSettlement] ?? 0;
  const incomingSettRank = SETTLEMENT_STATUS_RANK[incoming.settlementStatus] ?? 0;
  if (incomingSettRank > existingSettRank) {
    merged.settlementStatus = incoming.settlementStatus;
  }

  if (incoming.prepaidAmount !== undefined && (relation === "newer" || existing.prepaidAmount === undefined)) {
    merged.prepaidAmount = incoming.prepaidAmount;
  }
  if (incoming.pendingAmount !== undefined && (relation === "newer" || existing.pendingAmount === undefined)) {
    merged.pendingAmount = incoming.pendingAmount;
  }

  // 3. Items protection (never replace valid items with empty/degraded arrays)
  const existingItems: BrendiOrderItem[] = Array.isArray(existing.items) ? existing.items : [];
  const incomingItems: BrendiOrderItem[] = Array.isArray(incoming.items) ? incoming.items : [];
  const existingQ = evaluateItemsQuality(existingItems);
  const incomingQ = evaluateItemsQuality(incomingItems);

  if (existingItems.length === 0) {
    if (!incomingQ.isEmpty && !incomingQ.hasInvalidValues) {
      merged.items = incomingItems;
    }
  } else if (!incomingQ.isEmpty && !incomingQ.hasInvalidValues) {
    const lostIds = existingQ.hasIds > 0 && incomingQ.hasIds === 0;
    const lostAddons = existingQ.hasAddons > 0 && incomingQ.hasAddons === 0;
    const degradedToGeneric = !existingQ.isGenericNamesOnly && incomingQ.isGenericNamesOnly;
    const isDegraded = degradedToGeneric || lostIds || lostAddons;

    if (!isDegraded) {
      if (relation === "newer" || incomingQ.score > existingQ.score) {
        merged.items = incomingItems;
      }
    }
  }

  // 4. Total protection + reconciliation
  const existingTotal = typeof existing.total === "number" && Number.isFinite(existing.total) ? existing.total : 0;
  const incomingTotal = typeof incoming.total === "number" && Number.isFinite(incoming.total) ? incoming.total : 0;

  const effectiveFees =
    Array.isArray(incoming.fees) && incoming.fees.length > 0 ? incoming.fees : (existing.fees || []);
  const effectiveDeliveryFee = incoming.deliveryFee ?? existing.deliveryFee;
  const effectiveServiceFee = incoming.serviceFee ?? existing.serviceFee;
  const effectiveDiscount = incoming.discountAmount ?? existing.discountAmount;
  const effectiveCoupon = incoming.couponAmount ?? existing.couponAmount;

  if (existingTotal <= 0 && incomingTotal > 0) {
    merged.total = roundMoney(incomingTotal);
  } else if (incomingTotal > 0 && Math.abs(incomingTotal - existingTotal) > 0.01) {
    const incomingReconcile = reconcileOrderTotal({
      total: incomingTotal,
      items: merged.items || [],
      fees: effectiveFees,
      deliveryFee: effectiveDeliveryFee,
      serviceFee: effectiveServiceFee,
      discountAmount: effectiveDiscount,
      couponAmount: effectiveCoupon,
    });
    const isExplicitNewerUpdate =
      relation === "newer" &&
      (totalSource === "explicit" || totalSource === undefined) &&
      !incomingQ.hasInvalidValues;

    if (isExplicitNewerUpdate || (incomingReconcile.reconciled && relation !== "unknown")) {
      merged.previousTotal = existingTotal;
      merged.total = roundMoney(incomingTotal);
    }
  }

  // 5. Fill auxiliary metadata (never replace populated arrays with empty)
  fillMissingAuxiliaryFields(merged, incomingCleanFields);

  if (relation === "newer") {
    if (incoming.subtotal !== undefined) merged.subtotal = incoming.subtotal;
    if (incoming.deliveryFee !== undefined) merged.deliveryFee = incoming.deliveryFee;
    if (incoming.serviceFee !== undefined) merged.serviceFee = incoming.serviceFee;
    if (incoming.discountAmount !== undefined) merged.discountAmount = incoming.discountAmount;
    if (incoming.couponAmount !== undefined) merged.couponAmount = incoming.couponAmount;
    if (incoming.hasCoupon !== undefined) merged.hasCoupon = incoming.hasCoupon;
    if (Array.isArray(incoming.payments) && incoming.payments.length > 0) merged.payments = incoming.payments;
    if (Array.isArray(incoming.fees) && incoming.fees.length > 0) merged.fees = incoming.fees;
    if (incoming.rawPaymentData !== undefined) merged.rawPaymentData = incoming.rawPaymentData;
    if (incoming.lastEnrichmentStatus !== undefined) merged.lastEnrichmentStatus = incoming.lastEnrichmentStatus;
    if (incoming.lastEventVersion !== undefined) merged.lastEventVersion = incoming.lastEventVersion;
    if (incoming.lastEventAt !== undefined) merged.lastEventAt = incoming.lastEventAt;
    merged.orderingBasis = basis;
  } else {
    if (existing.lastEventVersion === undefined && incoming.lastEventVersion !== undefined) {
      merged.lastEventVersion = incoming.lastEventVersion;
    }
    if (!existing.lastEventAt && incoming.lastEventAt) {
      merged.lastEventAt = incoming.lastEventAt;
    }
    if (!existing.orderingBasis) {
      merged.orderingBasis = basis;
    }
  }

  // Preserve original createdAt and receivedAt
  merged.createdAt = existing.createdAt || incoming.createdAt;
  merged.receivedAt = existing.receivedAt || incoming.receivedAt || nowIso;
  merged.dataIntegrity = computeDataIntegrity(merged.items || [], Number(merged.total || 0));

  const cleanedMerged = cleanUndefined(merged);
  const cleanedExisting = cleanUndefined(existing);

  if (stableEqualsIgnoringTimestamps(cleanedExisting, cleanedMerged)) {
    return { doc: cleanedExisting, changed: false, reason: "unchanged", staleIgnored: false };
  }

  cleanedMerged.updatedAt = nowIso;
  return { doc: cleanedMerged, changed: true, reason: "merged", staleIgnored: false };
}


/**
 * Normalização única do pedido Brendi (webhook e recuperação usam exatamente
 * as mesmas extrações). Não altera fórmula/cálculo: só monta o registro.
 */
export function normalizeBrendiOrderPayload(input: {
  payload: any;
  orderId: string;
  merchantId: string;
  targetUserId: string;
  nowIso: string;
  nowMs?: number;
  lastEnrichmentStatus?: string;
}): IncomingBrendiOrderData {
  const { payload: workingPayload, orderId, merchantId, targetUserId, nowIso } = input;
  const nowMs = input.nowMs ?? Date.parse(nowIso);
  const items = extractItems(workingPayload);
  const totalInfo = extractTotalWithSource(workingPayload, items);
  const createdAt =
    workingPayload.createdAt ||
    workingPayload.order?.createdAt ||
    workingPayload.orderTiming?.schedule?.startDateTime ||
    nowIso;
  const statusInfo = resolveOrderStatus(workingPayload);
  const payments = extractPayments(workingPayload);
  const paymentInfo = resolvePaymentInfo(workingPayload, payments, totalInfo.total, nowMs);
  const { discountAmount, couponAmount, hasCoupon } = extractDiscounts(workingPayload);
  const { fees, deliveryFee, serviceFee } = extractFees(workingPayload);
  const freshness = extractEventFreshness(workingPayload, nowMs);
  return {
    id: orderId,
    orderId,
    displayId: workingPayload.displayId || workingPayload.order?.displayId || undefined,
    createdAt,
    channel: resolveSalesChannel(merchantId, workingPayload),
    merchantId,
    items,
    total: totalInfo.total,
    totalSource: totalInfo.source,
    subtotal: extractSubtotal(workingPayload, items),
    deliveryFee,
    serviceFee,
    discountAmount,
    hasCoupon,
    couponAmount,
    payments: payments.length > 0 ? payments : undefined,
    fees: fees.length > 0 ? fees : undefined,
    rawPaymentData: extractSafeRawPaymentData(workingPayload),
    orderStatus: statusInfo.orderStatus,
    rawOrderStatus: statusInfo.rawOrderStatus,
    isPaymentOnlyEvent: statusInfo.isPaymentOnlyEvent,
    paymentStatus: paymentInfo.paymentStatus,
    paymentStage: paymentInfo.paymentStage,
    settlementStatus: paymentInfo.settlementStatus,
    prepaidAmount: paymentInfo.prepaidAmount,
    pendingAmount: paymentInfo.pendingAmount,
    orderingBasis: freshness.orderingBasis,
    lastEventAt: freshness.eventTimestamp,
    lastEventVersion: freshness.eventVersion,
    lastEnrichmentStatus: input.lastEnrichmentStatus,
    customerName: workingPayload.order?.customer?.name || workingPayload.customer?.name || undefined,
    customerPhone: workingPayload.order?.customer?.phone?.number || workingPayload.customer?.phone || undefined,
    deliveryType:
      workingPayload.orderType ||
      workingPayload.order?.orderType ||
      workingPayload.type ||
      workingPayload.deliveryType ||
      undefined,
    userId: targetUserId,
    receivedAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Gravação idempotente única (webhook e recuperação): documento por orderId,
 * merge protetivo em transação, nunca apaga nem duplica.
 */
export async function saveBrendiOrderIdempotent(
  db: Firestore,
  targetUserId: string,
  incomingOrder: IncomingBrendiOrderData,
  nowIso: string
): Promise<{
  doc: Record<string, any>;
  changed: boolean;
  reason: string;
  staleIgnored: boolean;
  existedBefore: boolean;
  previousTotal: number | null;
  previousDataIntegrity: string | null;
}> {
  const userOrderRef = db.collection("users").doc(targetUserId).collection("brendi_orders").doc(incomingOrder.orderId);
  return db.runTransaction(async (tx) => {
    const existingSnap = await tx.get(userOrderRef);
    const snapExists =
      typeof existingSnap.exists === "function" ? (existingSnap as any).exists() : existingSnap.exists;
    const existingData = snapExists ? (existingSnap.data() || {}) : null;
    const mergedResult = mergeBrendiOrder(existingData, incomingOrder, nowIso);
    if (mergedResult.changed) {
      tx.set(userOrderRef, mergedResult.doc);
    }
    return {
      ...mergedResult,
      existedBefore: Boolean(existingData),
      previousTotal:
        existingData && typeof existingData.total === "number" && Number.isFinite(existingData.total)
          ? existingData.total
          : existingData
            ? 0
            : null,
      previousDataIntegrity: existingData ? String(existingData.dataIntegrity || "") || null : null,
    };
  });
}

export interface BrendiWebhookDeps {
  db?: Firestore;
  fetchFn?: typeof fetch;
}

// Main Vercel Serverless / Express Handler logic (supports optional deps for deterministic tests)
export async function handleBrendiWebhook(req: any, res: any, deps?: BrendiWebhookDeps) {
  const origin = typeof req.headers?.origin === "string" ? req.headers.origin : undefined;
  const host = typeof req.headers?.host === "string" ? req.headers.host : undefined;

  if (origin) {
    res.setHeader("Vary", "Origin");
    if (!isOriginAllowed(origin, host)) {
      return res.status(403).json({ error: "Origem não autorizada." });
    }
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-webhook-secret, x-brendi-secret");
  }

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method === "GET") {
    return res.status(200).json({
      status: "ok",
      message: "Brendi Webhook Endpoint ativo. Envie requisições POST com os eventos OpenDelivery.",
    });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }

  const payload = req.body || {};

  try {
    const rawOrderId = String(
      payload.orderId ||
      payload.order?.id ||
      payload.id ||
      payload.order?.orderId ||
      payload.eventId ||
      `order_${Date.now()}`
    );
    const orderId = rawOrderId.replace(/[^a-zA-Z0-9_\-]/g, "_").slice(0, 128) || `order_${Date.now()}`;
    const merchantId = extractMerchantId(payload, req);

    const db = deps?.db ?? getAdminDb();
    const matchedUser = await findUserByStoreUuid(db, merchantId);

    if (!matchedUser) {
      console.warn(`[BRENDI-WEBHOOK] Nenhuma loja encontrada para Store UUID "${merchantId}". Pedido ${orderId} ignorado.`);
      return res.status(404).json({
        success: false,
        error: "Loja não encontrada para o Store UUID informado.",
        orderId,
      });
    }

    // Fail-closed Webhook Secret Validation (timing-safe; never bypass when header omitted)
    const expectedSecret = (matchedUser.webhookSecret || getConfiguredWebhookSecret()).trim();
    const incomingSecret = String(
      req.headers["x-webhook-secret"] ||
      req.headers["x-brendi-secret"] ||
      req.headers["x-api-key"] ||
      req.headers["webhook-secret"] ||
      (req.headers["authorization"] ? String(req.headers["authorization"]).replace(/^Bearer\s+/i, "") : "")
    ).trim();

    const signature = String(req.headers["x-app-signature"] || "");
    const signatureValid = signature ? verifyBrendiSignature(signature, req.rawBody ?? JSON.stringify(payload), process.env.BRENDI_CLIENT_SECRET || "") : false;
    const authDecision = signature
      ? (signatureValid ? "secret" : "reject")
      : decideBrendiWebhookAuth(expectedSecret, incomingSecret, isValidBrendiOrderUrl(payload.orderURL));
    if (authDecision === "reject") {
      console.warn(`[BRENDI-WEBHOOK] Autenticação falhou para a loja ${merchantId}.`);
      return res.status(401).json({ error: "Credencial do webhook inválida ou ausente." });
    }

    const targetUserId = matchedUser.userId;

    let workingPayload = payload;
    let items = extractItems(workingPayload);
    let totalInfo = extractTotalWithSource(workingPayload, items);
    let lastEnrichmentStatus: string | undefined = undefined;

    // Fetch full order details OUTSIDE Firestore transaction so retries never repeat HTTP calls
    if (payload.orderURL && (items.length === 0 || authDecision === "verified_order_url") && isValidBrendiOrderUrl(payload.orderURL)) {
      const oauthCreds = resolveBrendiOAuthCredentials();
      if (!oauthCreds) {
        lastEnrichmentStatus = "oauth_not_configured";
        console.warn("[BRENDI-OAUTH] BRENDI_CLIENT_ID / BRENDI_CLIENT_SECRET ausentes; salvando evento sem enriquecimento externo.");
      } else {
        const token = await getBrendiAccessToken(oauthCreds.clientId, oauthCreds.clientSecret, deps?.fetchFn);
        if (token) {
          const fullOrder = await fetchBrendiOrderDetails(payload.orderURL, token, deps?.fetchFn);
          const fetchedMerchant = extractMerchantId(fullOrder);
          const fetchedOrderId = String(fullOrder?.id || fullOrder?.orderId || fullOrder?.order?.id || "");
          if (fullOrder && isFetchedOrderMatch(fetchedMerchant, merchantId, fetchedOrderId, orderId)) {
            workingPayload = { ...payload, ...fullOrder, order: fullOrder };
            items = extractItems(workingPayload);
            totalInfo = extractTotalWithSource(workingPayload, items);
            lastEnrichmentStatus = items.length > 0 ? "enriched" : "enriched_empty_items";
          } else {
            lastEnrichmentStatus = "order_fetch_failed";
          }
        } else {
          lastEnrichmentStatus = "oauth_token_failed";
        }
      }
    }

    if (authDecision === "verified_order_url" && lastEnrichmentStatus !== "enriched" && lastEnrichmentStatus !== "enriched_empty_items") {
      console.warn(`[BRENDI-WEBHOOK] Evento sem segredo não comprovado via orderURL para a loja ${merchantId}: ${lastEnrichmentStatus || "sem_enriquecimento"}.`);
      return res.status(401).json({ error: "Evento não comprovado." });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const incomingOrder = normalizeBrendiOrderPayload({
      payload: workingPayload,
      orderId,
      merchantId,
      targetUserId,
      nowIso,
      nowMs,
      lastEnrichmentStatus,
    });
    const channel = incomingOrder.channel;

    const txResult = await saveBrendiOrderIdempotent(db, targetUserId, incomingOrder, nowIso);

    if (!txResult.changed) {
      return res.status(200).json({
        success: true,
        message: "Pedido já registrado anteriormente sem alterações",
        orderId,
        channel,
        status: txResult.doc.orderStatus,
        orderStatus: txResult.doc.orderStatus,
        paymentStatus: txResult.doc.paymentStatus,
        lastEnrichmentStatus,
      });
    }

    return res.status(200).json({
      success: true,
      message: txResult.staleIgnored
        ? "Evento fora de ordem ignorado com proteção dos dados atuais"
        : "Evento OpenDelivery processado com sucesso",
      orderId,
      channel,
      status: txResult.doc.orderStatus,
      orderStatus: txResult.doc.orderStatus,
      paymentStatus: txResult.doc.paymentStatus,
      dataIntegrity: txResult.doc.dataIntegrity,
      lastEnrichmentStatus,
    });
  } catch (err: any) {
    console.error("[BRENDI-WEBHOOK] Erro ao processar evento:", err?.message || "Erro interno");
    return res.status(500).json({
      success: false,
      error: "Erro interno ao processar pedido.",
    });
  }
}

export default async function handler(req: any, res: any) {
  return handleBrendiWebhook(req, res);
}

export { extractTotal, resolveSalesChannel };
