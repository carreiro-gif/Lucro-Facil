import type { Firestore } from "firebase-admin/firestore";
import {
  clearBrendiTokenCache,
  extractMerchantId,
  findUserByStoreUuid,
  getBrendiAccessToken,
  getConfiguredDefaultStoreUuid,
  normalizeBrendiOrderPayload,
  resolveBrendiOAuthCredentials,
  saveBrendiOrderIdempotent,
} from "./brendi-webhook.js";

/**
 * Recuperação Brendi (dezembro/2026) — Etapa 0 + Etapa 1 do plano
 * `plano-recuperacao-consolidacao-dezembro-brendi-2026-12-27.md`.
 *
 * Regras de segurança (não relaxar):
 * - Polling SEM filtro de eventType (filtrar confirmaria e apagaria os
 *   eventos fora do filtro na Brendi — perda definitiva).
 * - Acknowledgment só depois de gravar E reler conferindo, lote <= 100.
 * - Erro em qualquer evento: para a execução; o que falhou NÃO recebe ack
 *   (só os já gravados e conferidos do lote são confirmados).
 * - Dry-run (padrão): só conta a fila; não busca pedidos, não grava, não ack.
 * - Nunca logar/retornar segredo, token ou dados pessoais; relatório só com
 *   contagens, totais e IDs de evento/pedido.
 * - Não consolida faturamento manual nem liga produtos (decisões separadas).
 */

export const BRENDI_API_BASE = "https://api.brendi.com.br";
export const BRENDI_POLLING_PATH = "/v1/events:polling";
export const BRENDI_ACK_PATH = "/v1/events/acknowledgment";
export const RECOVERY_BATCH_SIZE = 100;
export const RECOVERY_DEFAULT_MAX_BATCHES = 10;
export const RECOVERY_HARD_MAX_BATCHES = 50;

export interface BrendiQueueEvent {
  id: string;
  orderId: string;
  eventType: string;
  merchantId?: string;
}

export interface RecoverySnapshot {
  takenAt: string;
  brendiOrders: {
    count: number;
    totalSum: number;
    december2026Count: number;
    december2026TotalSum: number;
    incompleteZeroTotalCount: number;
    byStatus: Record<string, number>;
    orderIds: string[];
  };
  salesData: { count: number; totalSum: number };
}

export interface RecoveryError {
  stage: string;
  code: string;
  status?: number;
  eventId?: string;
  orderId?: string;
}

export interface BrendiRecoveryReport {
  ok: boolean;
  dryRun: boolean;
  startedAt: string;
  finishedAt: string;
  runId: string | null;
  snapshotBefore: RecoverySnapshot | null;
  snapshotAfter: Omit<RecoverySnapshot, "brendiOrders"> & {
    brendiOrders: Omit<RecoverySnapshot["brendiOrders"], "orderIds">;
  } | null;
  queue: {
    batchesPolled: number;
    eventsSeen: number;
    distinctOrdersSeen: number;
    eventTypes: Record<string, number>;
    queueMayHaveMore: boolean;
    existingOrdersInBatch: number | null;
    newOrdersInBatch: number | null;
  };
  recovered: number;
  completedIncomplete: number;
  updated: number;
  duplicatesAvoided: number;
  acknowledged: number;
  ackFailed: number;
  stoppedEarly: boolean;
  stopReason: string | null;
  errors: RecoveryError[];
}

export interface BrendiRecoveryDeps {
  db: Firestore;
  fetchFn?: typeof fetch;
  now?: () => Date;
  /** Usuário admin que disparou (só para registro da execução). */
  requestedByUid?: string;
}

export interface BrendiRecoveryOptions {
  dryRun?: boolean;
  maxBatches?: number;
  storeUuid?: string;
}

function sanitizeId(raw: unknown): string {
  return String(raw ?? "").replace(/[^a-zA-Z0-9_\-]/g, "_").slice(0, 128);
}

export function parseQueueEvents(body: any): BrendiQueueEvent[] {
  const rawList = Array.isArray(body) ? body : Array.isArray(body?.events) ? body.events : [];
  const events: BrendiQueueEvent[] = [];
  for (const raw of rawList) {
    if (!raw || typeof raw !== "object") continue;
    const id = sanitizeId(raw.id ?? raw.eventId);
    const orderId = sanitizeId(raw.orderId ?? raw.order?.id ?? raw.order?.orderId);
    const eventType = String(raw.eventType ?? raw.code ?? raw.type ?? raw.event ?? "").trim();
    if (!id || !orderId || !eventType) continue;
    const merchantId = extractMerchantId(raw) || undefined;
    events.push({ id, orderId, eventType, merchantId });
  }
  return events;
}

function round2(v: number): number {
  return Number(v.toFixed(2));
}

async function takeSnapshot(db: Firestore, userId: string, takenAt: string): Promise<RecoverySnapshot> {
  const ordersSnap = await db.collection("users").doc(userId).collection("brendi_orders").get();
  let totalSum = 0;
  let december2026Count = 0;
  let december2026TotalSum = 0;
  let incompleteZeroTotalCount = 0;
  const byStatus: Record<string, number> = {};
  const orderIds: string[] = [];

  for (const docSnap of ordersSnap.docs) {
    const data: any = docSnap.data() || {};
    orderIds.push(docSnap.id);
    const total = typeof data.total === "number" && Number.isFinite(data.total) ? data.total : 0;
    totalSum += total;
    if (total <= 0) incompleteZeroTotalCount++;
    const status = String(data.orderStatus || data.status || "UNKNOWN");
    byStatus[status] = (byStatus[status] || 0) + 1;
    const createdAt = String(data.createdAt || "");
    if (createdAt.startsWith("2026-12")) {
      december2026Count++;
      december2026TotalSum += total;
    }
  }

  let salesCount = 0;
  let salesTotalSum = 0;
  try {
    const salesSnap = await db.collection("users").doc(userId).collection("sales_data").get();
    salesCount = salesSnap.docs.length;
    for (const docSnap of salesSnap.docs) {
      const data: any = docSnap.data() || {};
      const value = [data.totalAmount, data.total, data.revenue, data.amount].find(
        (v) => typeof v === "number" && Number.isFinite(v)
      );
      if (typeof value === "number") salesTotalSum += value;
    }
  } catch {
    // sales_data é só referência da Etapa 0; ausência não bloqueia a recuperação.
  }

  return {
    takenAt,
    brendiOrders: {
      count: ordersSnap.docs.length,
      totalSum: round2(totalSum),
      december2026Count,
      december2026TotalSum: round2(december2026TotalSum),
      incompleteZeroTotalCount,
      byStatus,
      orderIds,
    },
    salesData: { count: salesCount, totalSum: round2(salesTotalSum) },
  };
}

function snapshotForReport(snapshot: RecoverySnapshot | null): BrendiRecoveryReport["snapshotAfter"] {
  if (!snapshot) return null;
  const { orderIds: _orderIds, ...brendiOrders } = snapshot.brendiOrders;
  return { takenAt: snapshot.takenAt, brendiOrders, salesData: snapshot.salesData };
}

export async function runBrendiRecovery(
  deps: BrendiRecoveryDeps,
  options: BrendiRecoveryOptions = {}
): Promise<BrendiRecoveryReport> {
  const db = deps.db;
  const fetchFn = deps.fetchFn ?? fetch;
  const now = deps.now ?? (() => new Date());
  const dryRun = options.dryRun !== false;
  const maxBatches = Math.min(
    RECOVERY_HARD_MAX_BATCHES,
    Math.max(1, Math.floor(options.maxBatches ?? RECOVERY_DEFAULT_MAX_BATCHES) || RECOVERY_DEFAULT_MAX_BATCHES)
  );
  const storeUuid = (options.storeUuid || getConfiguredDefaultStoreUuid()).trim();
  const startedAt = now().toISOString();

  const report: BrendiRecoveryReport = {
    ok: false,
    dryRun,
    startedAt,
    finishedAt: startedAt,
    runId: null,
    snapshotBefore: null,
    snapshotAfter: null,
    queue: {
      batchesPolled: 0,
      eventsSeen: 0,
      distinctOrdersSeen: 0,
      eventTypes: {},
      queueMayHaveMore: false,
      existingOrdersInBatch: null,
      newOrdersInBatch: null,
    },
    recovered: 0,
    completedIncomplete: 0,
    updated: 0,
    duplicatesAvoided: 0,
    acknowledged: 0,
    ackFailed: 0,
    stoppedEarly: false,
    stopReason: null,
    errors: [],
  };

  const finish = (): BrendiRecoveryReport => {
    report.finishedAt = now().toISOString();
    report.ok = report.errors.length === 0 && !report.stoppedEarly;
    return report;
  };
  const fail = (error: RecoveryError): BrendiRecoveryReport => {
    report.errors.push(error);
    report.stoppedEarly = true;
    report.stopReason = error.code;
    return finish();
  };

  const oauthCreds = resolveBrendiOAuthCredentials();
  if (!oauthCreds) {
    return fail({ stage: "oauth", code: "oauth_not_configured" });
  }

  // Etapa 0 — fotografia de segurança (contagens/totais; sem dados pessoais).
  const homeUser = await findUserByStoreUuid(db, storeUuid);
  if (!homeUser) {
    return fail({ stage: "snapshot", code: "store_user_not_found" });
  }
  const homeUserId = homeUser.userId;
  try {
    report.snapshotBefore = await takeSnapshot(db, homeUserId, startedAt);
  } catch {
    return fail({ stage: "snapshot", code: "snapshot_failed" });
  }

  let token = await getBrendiAccessToken(oauthCreds.clientId, oauthCreds.clientSecret, fetchFn);
  if (!token) {
    return fail({ stage: "oauth", code: "oauth_token_failed" });
  }

  const authedFetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const doFetch = (bearer: string) =>
      fetchFn(url, {
        ...init,
        redirect: "error",
        signal: AbortSignal.timeout(15000),
        headers: {
          Accept: "application/json",
          ...(init.headers || {}),
          Authorization: `Bearer ${bearer}`,
        },
      });
    let res = await doFetch(token as string);
    if (res.status === 401) {
      clearBrendiTokenCache();
      const refreshed = await getBrendiAccessToken(oauthCreds.clientId, oauthCreds.clientSecret, fetchFn);
      if (refreshed) {
        token = refreshed;
        res = await doFetch(refreshed);
      }
    }
    return res;
  };

  const pollQueue = async (): Promise<{ status: number; events: BrendiQueueEvent[] }> => {
    // SEM filtro de eventType — regra de ouro do plano (filtrar apaga eventos).
    const res = await authedFetch(`${BRENDI_API_BASE}${BRENDI_POLLING_PATH}`, { method: "GET" });
    if (res.status === 204) return { status: 204, events: [] };
    if (!res.ok) return { status: res.status, events: [] };
    const body = await res.json().catch(() => null);
    return { status: res.status, events: parseQueueEvents(body).slice(0, RECOVERY_BATCH_SIZE) };
  };

  const countQueueBatch = (events: BrendiQueueEvent[]) => {
    report.queue.eventsSeen += events.length;
    for (const event of events) {
      report.queue.eventTypes[event.eventType] = (report.queue.eventTypes[event.eventType] || 0) + 1;
    }
  };

  // Dry-run: uma única leitura da fila, só contagem. Sem buscar pedidos,
  // sem gravar, sem ack. Fila total é desconhecida se o lote vier cheio,
  // porque sem ack o próximo polling repete os mesmos eventos mais antigos.
  if (dryRun) {
    let polled: { status: number; events: BrendiQueueEvent[] };
    try {
      polled = await pollQueue();
    } catch {
      return fail({ stage: "polling", code: "polling_request_failed" });
    }
    report.queue.batchesPolled = 1;
    if (polled.status !== 204 && polled.status !== 200) {
      return fail({ stage: "polling", code: "polling_http_error", status: polled.status });
    }
    countQueueBatch(polled.events);
    const distinctOrderIds = [...new Set(polled.events.map((e) => e.orderId))];
    report.queue.distinctOrdersSeen = distinctOrderIds.length;
    report.queue.queueMayHaveMore = polled.events.length >= RECOVERY_BATCH_SIZE;

    let existing = 0;
    for (const orderId of distinctOrderIds) {
      const snap = await db.collection("users").doc(homeUserId).collection("brendi_orders").doc(orderId).get();
      const exists = typeof snap.exists === "function" ? (snap as any).exists() : snap.exists;
      if (exists) existing++;
    }
    report.queue.existingOrdersInBatch = existing;
    report.queue.newOrdersInBatch = distinctOrderIds.length - existing;
    report.snapshotAfter = snapshotForReport(report.snapshotBefore);
    return finish();
  }

  // Execução real: grava a Etapa 0 antes de tocar na fila. Se não conseguir
  // registrar a fotografia, não começa (sem fotografia, sem recuperação).
  const runId = `brendi-recovery-${startedAt.replace(/[^0-9]/g, "").slice(0, 14)}`;
  report.runId = runId;
  const runRef = db.collection("users").doc(homeUserId).collection("brendi_recovery_runs").doc(runId);
  try {
    await runRef.set({
      runId,
      dryRun: false,
      status: "running",
      startedAt,
      requestedByUid: deps.requestedByUid || null,
      snapshotBefore: report.snapshotBefore,
    });
  } catch {
    return fail({ stage: "snapshot", code: "snapshot_persist_failed" });
  }

  const seenEventIds = new Set<string>();
  const seenOrderIds = new Set<string>();

  const acknowledge = async (events: BrendiQueueEvent[]): Promise<boolean> => {
    if (events.length === 0) return true;
    try {
      const res = await authedFetch(`${BRENDI_API_BASE}${BRENDI_ACK_PATH}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          events.slice(0, RECOVERY_BATCH_SIZE).map((e) => ({ id: e.id, orderId: e.orderId, eventType: e.eventType }))
        ),
      });
      if (!res.ok) {
        report.ackFailed += events.length;
        report.errors.push({ stage: "acknowledgment", code: "ack_http_error", status: res.status });
        return false;
      }
      report.acknowledged += events.length;
      return true;
    } catch {
      report.ackFailed += events.length;
      report.errors.push({ stage: "acknowledgment", code: "ack_request_failed" });
      return false;
    }
  };

  let fatal: RecoveryError | null = null;

  for (let batch = 0; batch < maxBatches && !fatal; batch++) {
    let polled: { status: number; events: BrendiQueueEvent[] };
    try {
      polled = await pollQueue();
    } catch {
      fatal = { stage: "polling", code: "polling_request_failed" };
      break;
    }
    report.queue.batchesPolled++;
    if (polled.status === 204 || polled.events.length === 0) {
      if (polled.status !== 204 && polled.status !== 200) {
        fatal = { stage: "polling", code: "polling_http_error", status: polled.status };
      }
      report.queue.queueMayHaveMore = false;
      break;
    }
    if (polled.status !== 200) {
      fatal = { stage: "polling", code: "polling_http_error", status: polled.status };
      break;
    }
    countQueueBatch(polled.events);
    report.queue.queueMayHaveMore = polled.events.length >= RECOVERY_BATCH_SIZE;
    if (batch === maxBatches - 1 && report.queue.queueMayHaveMore) {
      report.stoppedEarly = true;
      report.stopReason = "max_batches_reached";
    }

    const verifiedForAck: BrendiQueueEvent[] = [];

    for (const event of polled.events) {
      if (seenEventIds.has(event.id)) {
        // Evento já confirmado reapareceu: parar para não girar em loop.
        report.duplicatesAvoided++;
        fatal = { stage: "polling", code: "event_reappeared_after_ack", eventId: event.id, orderId: event.orderId };
        break;
      }
      seenEventIds.add(event.id);
      seenOrderIds.add(event.orderId);

      // Buscar o pedido completo (um a um), como no enriquecimento do webhook.
      let fullOrder: any = null;
      try {
        const res = await authedFetch(
          `${BRENDI_API_BASE}/v1/orders/${encodeURIComponent(event.orderId)}`,
          { method: "GET" }
        );
        if (!res.ok) {
          fatal = { stage: "order_fetch", code: "order_fetch_http_error", status: res.status, eventId: event.id, orderId: event.orderId };
          break;
        }
        fullOrder = await res.json().catch(() => null);
      } catch {
        fatal = { stage: "order_fetch", code: "order_fetch_request_failed", eventId: event.id, orderId: event.orderId };
        break;
      }
      if (!fullOrder || typeof fullOrder !== "object") {
        fatal = { stage: "order_fetch", code: "order_fetch_empty", eventId: event.id, orderId: event.orderId };
        break;
      }

      const fetchedOrderId = sanitizeId(fullOrder?.id || fullOrder?.orderId || fullOrder?.order?.id);
      if (fetchedOrderId !== event.orderId) {
        fatal = { stage: "order_fetch", code: "order_id_mismatch", eventId: event.id, orderId: event.orderId };
        break;
      }
      const fetchedMerchantId = extractMerchantId(fullOrder);
      if (event.merchantId && fetchedMerchantId && event.merchantId !== fetchedMerchantId) {
        fatal = { stage: "order_fetch", code: "merchant_mismatch", eventId: event.id, orderId: event.orderId };
        break;
      }
      const merchantId = fetchedMerchantId || event.merchantId || storeUuid;
      const matchedUser = merchantId === storeUuid ? homeUser : await findUserByStoreUuid(db, merchantId);
      if (!matchedUser) {
        fatal = { stage: "order_save", code: "store_user_not_found", eventId: event.id, orderId: event.orderId };
        break;
      }

      const nowIso = now().toISOString();
      const incoming = normalizeBrendiOrderPayload({
        payload: { ...fullOrder, order: fullOrder.order || fullOrder },
        orderId: event.orderId,
        merchantId,
        targetUserId: matchedUser.userId,
        nowIso,
        lastEnrichmentStatus: "recovered_polling",
      });

      let saved: Awaited<ReturnType<typeof saveBrendiOrderIdempotent>>;
      try {
        saved = await saveBrendiOrderIdempotent(db, matchedUser.userId, incoming, nowIso);
      } catch {
        fatal = { stage: "order_save", code: "order_save_failed", eventId: event.id, orderId: event.orderId };
        break;
      }

      // Reler e conferir antes de confirmar para a Brendi.
      let verified = false;
      try {
        const snap = await db
          .collection("users")
          .doc(matchedUser.userId)
          .collection("brendi_orders")
          .doc(event.orderId)
          .get();
        const exists = typeof snap.exists === "function" ? (snap as any).exists() : snap.exists;
        const data: any = exists ? snap.data() || {} : null;
        verified = Boolean(
          data &&
            sanitizeId(data.orderId || data.id) === event.orderId &&
            (incoming.total <= 0 || (typeof data.total === "number" && data.total > 0)) &&
            (incoming.items.length === 0 || (Array.isArray(data.items) && data.items.length > 0))
        );
      } catch {
        verified = false;
      }
      if (!verified) {
        fatal = { stage: "order_verify", code: "order_verify_failed", eventId: event.id, orderId: event.orderId };
        break;
      }

      if (!saved.existedBefore) {
        report.recovered++;
      } else if ((saved.previousTotal ?? 0) <= 0 && incoming.total > 0) {
        report.completedIncomplete++;
      } else if (!saved.changed) {
        report.duplicatesAvoided++;
      } else {
        report.updated++;
      }
      verifiedForAck.push(event);
    }

    report.queue.distinctOrdersSeen = seenOrderIds.size;

    // Ack somente dos gravados e conferidos (inclusive lote parcial antes
    // de um erro). O evento que falhou nunca entra no ack.
    const ackOk = await acknowledge(verifiedForAck);
    if (!ackOk && !fatal) {
      fatal = { stage: "acknowledgment", code: "ack_failed_stop" };
    }
    if (fatal) break;
    if (polled.events.length < RECOVERY_BATCH_SIZE) {
      // Lote parcial: próxima volta confirma o 204/vazio, sem girar à toa
      // além do limite de lotes.
      continue;
    }
  }

  if (fatal) {
    report.errors.push(fatal);
    report.stoppedEarly = true;
    report.stopReason = fatal.code;
  }

  try {
    report.snapshotAfter = snapshotForReport(await takeSnapshot(db, homeUserId, now().toISOString()));
  } catch {
    report.errors.push({ stage: "snapshot", code: "snapshot_after_failed" });
  }

  const finalReport = finish();
  try {
    const { snapshotBefore: _before, ...reportSummary } = finalReport;
    await runRef.set(
      { status: finalReport.ok ? "completed" : "stopped", finishedAt: finalReport.finishedAt, report: reportSummary },
      { merge: true }
    );
  } catch {
    // O relatório já foi produzido; falha ao arquivar não desfaz a recuperação.
    console.warn("[BRENDI-RECOVERY] Falha ao arquivar relatório da execução.");
  }
  return finalReport;
}
