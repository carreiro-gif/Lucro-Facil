import {
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  where,
  type QueryConstraint,
} from 'firebase/firestore';
import { db } from '../firebase';
import type {
  BrendiOrder,
  BrendiOrderOperationalStatus,
  BrendiPaymentStatus,
} from '../types';
import {
  compareBrendiOrdersDesc,
  getFirestoreQueryRangeWithBuffer,
  getMonthDateBounds,
  getSaoPauloMonthKey,
  isTimestampWithinSaoPauloDateRange,
  isValidDateKey,
  isValidMonthKey,
  parseBrendiTimestamp,
} from '../utils/brendiDate';

export const BRENDI_PAGE_SIZE = 250;
export const BRENDI_MAX_PAGES_PER_RUN = 20; // 20 x 250 = 5.000 documentos por execução
export const BRENDI_DEFAULT_BUFFER_DAYS = 1;
export const BRENDI_REALTIME_WINDOW_SIZE = 250;

export type BrendiLoadStatus =
  | 'idle'
  | 'loading'
  | 'complete'
  | 'partial_limit'
  | 'error';

export type BrendiOrderSource =
  | 'user_subcollection'
  | 'legacy_root'
  | 'mixed'
  | 'empty';

export interface BrendiCursor {
  lastDoc: unknown;
  lastCreatedAt?: string;
  lastId?: string;
  source?: 'user_subcollection' | 'legacy_root';
}

export interface BrendiRawDoc {
  id: string;
  data: Record<string, any>;
  snapshot: unknown;
}

export interface BrendiOrderQueryPage {
  docs: BrendiRawDoc[];
  source: 'user_subcollection' | 'legacy_root';
}

export interface BrendiOrdersQueryAdapter {
  fetchPage: (params: {
    userId: string;
    queryStartIso: string;
    queryEndIso: string;
    pageSize: number;
    cursor?: BrendiCursor | null;
    forceLegacyRoot?: boolean;
  }) => Promise<BrendiOrderQueryPage>;
}

export interface BrendiRangeQueryResult {
  orders: BrendiOrder[];
  rawFetchedCount: number;
  pagesFetched: number;
  hasMore: boolean;
  reachedSafetyLimit: boolean;
  isComplete: boolean;
  nextCursor: BrendiCursor | null;
  source: BrendiOrderSource;
  error: string | null;
  monthKey?: string;
  startDateKey: string;
  endDateKey: string;
  loadedAt: string;
}

export interface BrendiMonthCacheMeta {
  monthKey: string;
  status: BrendiLoadStatus;
  pagesFetched: number;
  rawFetchedCount: number;
  orderCount: number;
  hasMore: boolean;
  reachedSafetyLimit: boolean;
  isComplete: boolean;
  nextCursor: BrendiCursor | null;
  error: string | null;
  source: BrendiOrderSource;
  loadedAt: string | null;
  isRealtimeAttached: boolean;
}

export const createEmptyMonthMeta = (monthKey: string): BrendiMonthCacheMeta => ({
  monthKey,
  status: 'idle',
  pagesFetched: 0,
  rawFetchedCount: 0,
  orderCount: 0,
  hasMore: false,
  reachedSafetyLimit: false,
  isComplete: false,
  nextCursor: null,
  error: null,
  source: 'empty',
  loadedAt: null,
  isRealtimeAttached: false,
});

const OPERATIONAL_DELIVERED = new Set(['DELIVERED', 'CONCLUDED', 'FINALIZADO']);
const OPERATIONAL_CANCELLED = new Set(['CANCELLED', 'CANCELADO']);
const OPERATIONAL_IN_PROGRESS = new Set([
  'CREATED',
  'CONFIRMED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'PICKUP_AREA_ASSIGNED',
  'PICKED_UP',
  'DISPATCHED',
]);

/**
 * Classificação exclusivamente operacional do pedido.
 * Nunca deriva orderStatus a partir de paymentStatus (ex: PAID nunca vira CONCLUDED),
 * e nunca trata CANCELLATION_REQUESTED como cancelamento confirmado.
 */
export const resolveOperationalStatus = (
  order: Partial<BrendiOrder>
): {
  code: BrendiOrderOperationalStatus;
  label: string;
  category: 'delivered' | 'cancelled' | 'cancellation_requested' | 'in_progress' | 'unknown';
} => {
  const raw = String(order.orderStatus ?? order.status ?? '')
    .trim()
    .toUpperCase();

  if (raw === 'DELIVERED') {
    return { code: 'DELIVERED', label: 'Entregue', category: 'delivered' };
  }
  if (raw === 'CONCLUDED' || raw === 'FINALIZADO') {
    return { code: 'CONCLUDED', label: 'Concluído', category: 'delivered' };
  }
  if (OPERATIONAL_CANCELLED.has(raw)) {
    return { code: 'CANCELLED', label: 'Cancelado', category: 'cancelled' };
  }
  if (raw === 'CANCELLATION_REQUESTED') {
    return {
      code: 'CANCELLATION_REQUESTED',
      label: 'Cancelamento solicitado',
      category: 'cancellation_requested',
    };
  }
  if (OPERATIONAL_IN_PROGRESS.has(raw)) {
    const labels: Record<string, string> = {
      CREATED: 'Criado',
      CONFIRMED: 'Confirmado',
      PREPARING: 'Em preparo',
      READY_FOR_PICKUP: 'Pronto para retirada',
      PICKUP_AREA_ASSIGNED: 'Área de retirada definida',
      PICKED_UP: 'Coletado',
      DISPATCHED: 'Saiu para entrega',
    };
    return {
      code: raw as BrendiOrderOperationalStatus,
      label: labels[raw] || 'Em andamento',
      category: 'in_progress',
    };
  }

  return { code: 'UNKNOWN', label: 'Desconhecido', category: 'unknown' };
};

/**
 * Apresentação honesta do estágio financeiro informado pelo webhook.
 * Nesta Entrega B nenhum pagamento é declarado como financeiramente validado/liquidado
 * como faturamento oficial.
 */
export const resolvePaymentDisplayInfo = (
  order: Partial<BrendiOrder>
): {
  code: BrendiPaymentStatus;
  label: string;
  note: string;
  isValidated: false;
} => {
  const raw = String(order.paymentStatus ?? '')
    .trim()
    .toUpperCase();

  switch (raw) {
    case 'CONFIRMED':
      return {
        code: 'CONFIRMED',
        label: 'Pagamento informado (não validado)',
        note: 'Registro do webhook ainda pendente de conciliação financeira.',
        isValidated: false,
      };
    case 'PARTIALLY_CONFIRMED':
      return {
        code: 'PARTIALLY_CONFIRMED',
        label: 'Parcialmente informado',
        note: 'Valor parcial informado pelo webhook; não validado como repasse.',
        isValidated: false,
      };
    case 'AWAITING_CONFIRMATION':
      return {
        code: 'AWAITING_CONFIRMATION',
        label: 'Aguardando confirmação',
        note: 'Pagamento pendente de confirmação externa.',
        isValidated: false,
      };
    default:
      return {
        code: 'INSUFFICIENT_DATA',
        label: 'Pagamento não validado',
        note: 'Dados insuficientes para confirmar pagamento ou repasse.',
        isValidated: false,
      };
  }
};

export const isConfirmedCancelledOrder = (order: Partial<BrendiOrder>): boolean => {
  return resolveOperationalStatus(order).category === 'cancelled';
};

export const isDeliveredOrConcludedOrder = (order: Partial<BrendiOrder>): boolean => {
  return resolveOperationalStatus(order).category === 'delivered';
};

export const isCancellationRequestedOrder = (order: Partial<BrendiOrder>): boolean => {
  return resolveOperationalStatus(order).category === 'cancellation_requested';
};

/**
 * Normaliza documento do Firestore preservando todos os campos da Entrega A
 * sem inventar datas (`createdAt`) ou status (`CONCLUDED`).
 */
export const normalizeBrendiOrderDoc = (
  docId: string,
  raw: Record<string, any>
): BrendiOrder => {
  const d = raw || {};
  const createdAtValue = d.createdAt;
  let createdAtStr = '';
  if (typeof createdAtValue === 'string') {
    createdAtStr = createdAtValue;
  } else if (createdAtValue) {
    const parsed = parseBrendiTimestamp(createdAtValue);
    createdAtStr = parsed ? parsed.toISOString() : '';
  }

  const rawStatus =
    typeof d.status === 'string' && d.status.trim()
      ? d.status.trim()
      : typeof d.orderStatus === 'string' && d.orderStatus.trim()
      ? d.orderStatus.trim()
      : 'UNKNOWN';

  const normalized: BrendiOrder = {
    id: docId,
    orderId: typeof d.orderId === 'string' && d.orderId.trim() ? d.orderId : docId,
    displayId: d.displayId,
    createdAt: createdAtStr,
    channel: d.channel || 'Brendi',
    merchantId: d.merchantId,
    items: Array.isArray(d.items) ? d.items : [],
    total: Number.isFinite(Number(d.total)) ? Number(d.total) : 0,
    previousTotal: d.previousTotal !== undefined ? Number(d.previousTotal) : undefined,
    subtotal: d.subtotal !== undefined ? Number(d.subtotal) : undefined,
    deliveryFee: d.deliveryFee !== undefined ? Number(d.deliveryFee) : undefined,
    serviceFee: d.serviceFee !== undefined ? Number(d.serviceFee) : undefined,
    status: rawStatus,
    orderStatus: d.orderStatus,
    rawOrderStatus: d.rawOrderStatus,
    paymentStatus: d.paymentStatus,
    paymentStage: d.paymentStage,
    settlementStatus: d.settlementStatus,
    prepaidAmount: d.prepaidAmount !== undefined ? Number(d.prepaidAmount) : undefined,
    pendingAmount: d.pendingAmount !== undefined ? Number(d.pendingAmount) : undefined,
    dataIntegrity: d.dataIntegrity,
    orderingBasis: d.orderingBasis,
    lastEventAt: typeof d.lastEventAt === 'string' ? d.lastEventAt : undefined,
    lastEventVersion:
      typeof d.lastEventVersion === 'number' ? d.lastEventVersion : undefined,
    lastEnrichmentStatus: d.lastEnrichmentStatus,
    cancelledAt: d.cancelledAt,
    cancellationOutcome: d.cancellationOutcome,
    cancellationResolvedAt: d.cancellationResolvedAt,
    ignoredStaleEventCount:
      typeof d.ignoredStaleEventCount === 'number'
        ? d.ignoredStaleEventCount
        : undefined,
    lastIgnoredEventAt: d.lastIgnoredEventAt,
    customerName: d.customerName,
    customerPhone: d.customerPhone,
    deliveryType: d.deliveryType,
    userId: d.userId,
    processed: Boolean(d.processed),
    hasCoupon: d.hasCoupon,
    couponAmount: d.couponAmount !== undefined ? Number(d.couponAmount) : undefined,
    discountAmount:
      d.discountAmount !== undefined ? Number(d.discountAmount) : undefined,
    payments: Array.isArray(d.payments) ? d.payments : undefined,
    fees: Array.isArray(d.fees) ? d.fees : undefined,
    rawPaymentData: d.rawPaymentData,
    receivedAt: typeof d.receivedAt === 'string' ? d.receivedAt : undefined,
    updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : undefined,
  };

  return normalized;
};

const getOrderVersionScore = (order: BrendiOrder): {
  version: number;
  eventMs: number;
  updatedMs: number;
  itemsCount: number;
  hasTotal: number;
} => ({
  version: typeof order.lastEventVersion === 'number' ? order.lastEventVersion : -1,
  eventMs: parseBrendiTimestamp(order.lastEventAt)?.getTime() ?? -1,
  updatedMs: parseBrendiTimestamp(order.updatedAt ?? order.receivedAt)?.getTime() ?? -1,
  itemsCount: Array.isArray(order.items) ? order.items.length : 0,
  hasTotal: Number(order.total || 0) > 0 ? 1 : 0,
});

/**
 * Resolve conflito entre duas leituras do mesmo ID de pedido sem nunca sobrescrever
 * itens válidos por array vazio ou total válido por zero.
 */
const mergeDuplicateOrderPair = (
  current: BrendiOrder,
  candidate: BrendiOrder
): BrendiOrder => {
  const curScore = getOrderVersionScore(current);
  const candScore = getOrderVersionScore(candidate);

  let primary = current;
  let secondary = candidate;

  if (candScore.version > curScore.version) {
    primary = candidate;
    secondary = current;
  } else if (candScore.version === curScore.version) {
    if (candScore.eventMs > curScore.eventMs) {
      primary = candidate;
      secondary = current;
    } else if (candScore.eventMs === curScore.eventMs) {
      if (candScore.updatedMs > curScore.updatedMs) {
        primary = candidate;
        secondary = current;
      } else if (candScore.updatedMs === curScore.updatedMs) {
        const curQuality = curScore.itemsCount * 10 + curScore.hasTotal;
        const candQuality = candScore.itemsCount * 10 + candScore.hasTotal;
        if (candQuality > curQuality) {
          primary = candidate;
          secondary = current;
        }
      }
    }
  }

  const primaryItems = Array.isArray(primary.items) ? primary.items : [];
  const secondaryItems = Array.isArray(secondary.items) ? secondary.items : [];
  const safeItems = primaryItems.length > 0 ? primaryItems : secondaryItems;

  const primaryTotal = Number(primary.total || 0);
  const secondaryTotal = Number(secondary.total || 0);
  const isConfirmedCancel =
    isConfirmedCancelledOrder(primary) || isConfirmedCancelledOrder(secondary);
  const safeTotal =
    primaryTotal > 0 ? primaryTotal : !isConfirmedCancel && secondaryTotal > 0 ? secondaryTotal : primaryTotal;

  return {
    ...secondary,
    ...primary,
    items: safeItems,
    total: safeTotal,
    createdAt: primary.createdAt || secondary.createdAt || '',
  };
};

export const deduplicateBrendiOrders = (orders: BrendiOrder[]): BrendiOrder[] => {
  const map = new Map<string, BrendiOrder>();
  for (const order of orders) {
    if (!order) continue;
    const key = String(order.id || order.orderId || '').trim();
    if (!key) continue;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, order);
    } else {
      map.set(key, mergeDuplicateOrderPair(existing, order));
    }
  }
  return Array.from(map.values()).sort(compareBrendiOrdersDesc);
};

/**
 * Mescla pedidos nos respectivos baldes mensais (em America/Sao_Paulo, via createdAt)
 * preservando integralmente os pedidos dos demais meses.
 */
export const mergeBrendiOrdersByMonth = (
  existingByMonth: Record<string, BrendiOrder[]>,
  incomingOrders: BrendiOrder[]
): Record<string, BrendiOrder[]> => {
  if (!incomingOrders || incomingOrders.length === 0) return existingByMonth;

  const groupedIncoming = new Map<string, BrendiOrder[]>();
  for (const order of incomingOrders) {
    const monthKey = getSaoPauloMonthKey(order.createdAt);
    if (!monthKey) continue;
    const bucket = groupedIncoming.get(monthKey);
    if (bucket) {
      bucket.push(order);
    } else {
      groupedIncoming.set(monthKey, [order]);
    }
  }

  if (groupedIncoming.size === 0) return existingByMonth;

  const next: Record<string, BrendiOrder[]> = { ...existingByMonth };
  groupedIncoming.forEach((ordersForMonth, monthKey) => {
    const existing = existingByMonth[monthKey] || [];
    next[monthKey] = deduplicateBrendiOrders([...existing, ...ordersForMonth]);
  });

  return next;
};

export const flattenBrendiOrdersByMonth = (
  byMonth: Record<string, BrendiOrder[]>
): BrendiOrder[] => {
  const all: BrendiOrder[] = [];
  for (const orders of Object.values(byMonth)) {
    if (Array.isArray(orders)) {
      all.push(...orders);
    }
  }
  return deduplicateBrendiOrders(all);
};

/**
 * Adaptador padrão do Firestore Client SDK.
 * Respeita isolamento estrito por `userId` e não exige índices compostos extras.
 */
export const createFirestoreBrendiAdapter = (): BrendiOrdersQueryAdapter => ({
  async fetchPage({
    userId,
    queryStartIso,
    queryEndIso,
    pageSize,
    cursor,
    forceLegacyRoot,
  }) {
    const useLegacy = forceLegacyRoot || cursor?.source === 'legacy_root';

    if (!useLegacy) {
      const ordersColRef = collection(db, 'users', userId, 'brendi_orders');
      const constraints: QueryConstraint[] = [
        where('createdAt', '>=', queryStartIso),
        where('createdAt', '<=', queryEndIso),
        orderBy('createdAt', 'desc'),
      ];
      if (cursor?.lastDoc) {
        constraints.push(startAfter(cursor.lastDoc));
      }
      constraints.push(limit(pageSize));

      const snap = await getDocs(query(ordersColRef, ...constraints));
      return {
        source: 'user_subcollection',
        docs: snap.docs.map((docSnap) => ({
          id: docSnap.id,
          data: docSnap.data() as Record<string, any>,
          snapshot: docSnap,
        })),
      };
    }

    // Fallback legado estritamente isolado por userId (somente leitura)
    const rootRef = collection(db, 'brendi_orders');
    const rootConstraints: QueryConstraint[] = [where('userId', '==', userId)];
    if (cursor?.lastDoc) {
      rootConstraints.push(startAfter(cursor.lastDoc));
    }
    rootConstraints.push(limit(pageSize));

    const snap = await getDocs(query(rootRef, ...rootConstraints));
    return {
      source: 'legacy_root',
      docs: snap.docs.map((docSnap) => ({
        id: docSnap.id,
        data: docSnap.data() as Record<string, any>,
        snapshot: docSnap,
      })),
    };
  },
});

export interface FetchBrendiOrdersRangeParams {
  userId: string;
  startDateKey: string;
  endDateKey: string;
  monthKey?: string;
  pageSize?: number;
  maxPages?: number;
  bufferDays?: number;
  cursor?: BrendiCursor | null;
  existingOrders?: BrendiOrder[];
  adapter?: BrendiOrdersQueryAdapter;
  onPageLoaded?: (partial: {
    pagesFetched: number;
    rawFetchedCount: number;
    ordersCount: number;
  }) => void;
}

/**
 * Consulta paginada completa com cursor `startAfter`, limite operacional de segurança
 * (20 páginas x 250 = 5.000 docs por execução), buffer de ±1 dia para America/Sao_Paulo,
 * deduplicação por ID real e tratamento explícito de erros e carregamentos parciais.
 */
export const fetchBrendiOrdersByDateRange = async (
  params: FetchBrendiOrdersRangeParams
): Promise<BrendiRangeQueryResult> => {
  const {
    userId,
    startDateKey,
    endDateKey,
    monthKey,
    pageSize = BRENDI_PAGE_SIZE,
    maxPages = BRENDI_MAX_PAGES_PER_RUN,
    bufferDays = BRENDI_DEFAULT_BUFFER_DAYS,
    cursor: initialCursor = null,
    existingOrders = [],
    adapter = createFirestoreBrendiAdapter(),
    onPageLoaded,
  } = params;

  const loadedAt = new Date().toISOString();

  if (!userId || !userId.trim()) {
    return {
      orders: [],
      rawFetchedCount: 0,
      pagesFetched: 0,
      hasMore: false,
      reachedSafetyLimit: false,
      isComplete: false,
      nextCursor: null,
      source: 'empty',
      error: 'Usuário/loja não identificado para consulta Brendi.',
      monthKey,
      startDateKey,
      endDateKey,
      loadedAt,
    };
  }

  if (!isValidDateKey(startDateKey) || !isValidDateKey(endDateKey)) {
    return {
      orders: [],
      rawFetchedCount: 0,
      pagesFetched: 0,
      hasMore: false,
      reachedSafetyLimit: false,
      isComplete: false,
      nextCursor: null,
      source: 'empty',
      error: `Intervalo de datas inválido: ${startDateKey} até ${endDateKey}.`,
      monthKey,
      startDateKey,
      endDateKey,
      loadedAt,
    };
  }

  const normalizedStart = startDateKey <= endDateKey ? startDateKey : endDateKey;
  const normalizedEnd = startDateKey <= endDateKey ? endDateKey : startDateKey;
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const safeMaxPages = Math.max(1, Math.floor(maxPages));
  const { queryStartIso, queryEndIso } = getFirestoreQueryRangeWithBuffer(
    normalizedStart,
    normalizedEnd,
    bufferDays
  );

  const collectedRaw: BrendiOrder[] = [...existingOrders];
  let pagesFetched = 0;
  let rawFetchedCount = 0;
  let currentCursor: BrendiCursor | null = initialCursor;
  let hasMore = false;
  let reachedSafetyLimit = false;
  let errorMessage: string | null = null;
  let usedUserSub = false;
  let usedLegacyRoot = false;
  let forceLegacyRoot = initialCursor?.source === 'legacy_root';

  try {
    for (let pageIdx = 0; pageIdx < safeMaxPages; pageIdx++) {
      let page = await adapter.fetchPage({
        userId,
        queryStartIso,
        queryEndIso,
        pageSize: safePageSize,
        cursor: currentCursor,
        forceLegacyRoot,
      });

      // Fallback para coleção raiz legada apenas na 1ª página vazia sem cursor anterior
      if (
        pageIdx === 0 &&
        !initialCursor &&
        !forceLegacyRoot &&
        page.source === 'user_subcollection' &&
        page.docs.length === 0
      ) {
        const legacyPage = await adapter.fetchPage({
          userId,
          queryStartIso,
          queryEndIso,
          pageSize: safePageSize,
          cursor: null,
          forceLegacyRoot: true,
        });
        if (legacyPage.docs.length > 0) {
          page = legacyPage;
          forceLegacyRoot = true;
        }
      }

      if (page.source === 'user_subcollection' && page.docs.length > 0) {
        usedUserSub = true;
      }
      if (page.source === 'legacy_root' && page.docs.length > 0) {
        usedLegacyRoot = true;
      }

      pagesFetched++;
      rawFetchedCount += page.docs.length;

      for (const rawDoc of page.docs) {
        // Isolamento estrito entre lojas: ignora documento explicitamente de outro userId
        if (rawDoc.data?.userId && String(rawDoc.data.userId) !== userId) {
          continue;
        }
        const order = normalizeBrendiOrderDoc(rawDoc.id, rawDoc.data);
        if (isTimestampWithinSaoPauloDateRange(order.createdAt, normalizedStart, normalizedEnd)) {
          collectedRaw.push(order);
        }
      }

      const lastDoc = page.docs[page.docs.length - 1];
      if (lastDoc) {
        currentCursor = {
          lastDoc: lastDoc.snapshot,
          lastCreatedAt:
            typeof lastDoc.data?.createdAt === 'string'
              ? lastDoc.data.createdAt
              : undefined,
          lastId: lastDoc.id,
          source: page.source,
        };
      }

      onPageLoaded?.({
        pagesFetched,
        rawFetchedCount,
        ordersCount: collectedRaw.length,
      });

      if (page.docs.length < safePageSize) {
        hasMore = false;
        reachedSafetyLimit = false;
        currentCursor = null;
        break;
      }

      if (pageIdx === safeMaxPages - 1) {
        hasMore = true;
        reachedSafetyLimit = true;
      }
    }
  } catch (err: any) {
    errorMessage =
      err instanceof Error ? err.message : 'Erro desconhecido ao consultar pedidos Brendi.';
    hasMore = true;
    reachedSafetyLimit = false;
  }

  const deduped = deduplicateBrendiOrders(collectedRaw);
  const source: BrendiOrderSource =
    usedUserSub && usedLegacyRoot
      ? 'mixed'
      : usedUserSub
      ? 'user_subcollection'
      : usedLegacyRoot
      ? 'legacy_root'
      : 'empty';

  return {
    orders: deduped,
    rawFetchedCount,
    pagesFetched,
    hasMore,
    reachedSafetyLimit,
    isComplete: !hasMore && !reachedSafetyLimit && !errorMessage,
    nextCursor: hasMore ? currentCursor : null,
    source,
    error: errorMessage,
    monthKey,
    startDateKey: normalizedStart,
    endDateKey: normalizedEnd,
    loadedAt,
  };
};

export interface FetchBrendiOrdersForMonthParams {
  userId: string;
  monthKey: string;
  pageSize?: number;
  maxPages?: number;
  bufferDays?: number;
  cursor?: BrendiCursor | null;
  existingOrders?: BrendiOrder[];
  adapter?: BrendiOrdersQueryAdapter;
  onPageLoaded?: FetchBrendiOrdersRangeParams['onPageLoaded'];
}

export const fetchBrendiOrdersForMonth = async (
  params: FetchBrendiOrdersForMonthParams
): Promise<BrendiRangeQueryResult> => {
  if (!isValidMonthKey(params.monthKey)) {
    return {
      orders: [],
      rawFetchedCount: 0,
      pagesFetched: 0,
      hasMore: false,
      reachedSafetyLimit: false,
      isComplete: false,
      nextCursor: null,
      source: 'empty',
      error: `Mês inválido: "${params.monthKey}". Use o formato YYYY-MM.`,
      monthKey: params.monthKey,
      startDateKey: '',
      endDateKey: '',
      loadedAt: new Date().toISOString(),
    };
  }

  const { startDateKey, endDateKey } = getMonthDateBounds(params.monthKey);
  return fetchBrendiOrdersByDateRange({
    ...params,
    startDateKey,
    endDateKey,
    monthKey: params.monthKey.trim(),
  });
};

export interface SubscribeBrendiMonthRealtimeParams {
  userId: string;
  monthKey: string;
  windowSize?: number;
  bufferDays?: number;
  onOrders: (orders: BrendiOrder[], meta: { reachedWindowLimit: boolean; source: BrendiOrderSource }) => void;
  onError?: (error: Error) => void;
}

/**
 * Listener em tempo real focado na janela do mês ativo (com buffer de ±1 dia).
 * Mantém o mês atual atualizado ao vivo sem apagar o histórico paginado já carregado.
 */
export const subscribeBrendiMonthRealtime = (
  params: SubscribeBrendiMonthRealtimeParams
): (() => void) => {
  const {
    userId,
    monthKey,
    windowSize = BRENDI_REALTIME_WINDOW_SIZE,
    bufferDays = BRENDI_DEFAULT_BUFFER_DAYS,
    onOrders,
    onError,
  } = params;

  if (!userId || !isValidMonthKey(monthKey)) {
    return () => {};
  }

  const { startDateKey, endDateKey } = getMonthDateBounds(monthKey);
  const { queryStartIso, queryEndIso } = getFirestoreQueryRangeWithBuffer(
    startDateKey,
    endDateKey,
    bufferDays
  );

  const ordersColRef = collection(db, 'users', userId, 'brendi_orders');
  const q = query(
    ordersColRef,
    where('createdAt', '>=', queryStartIso),
    where('createdAt', '<=', queryEndIso),
    orderBy('createdAt', 'desc'),
    limit(windowSize)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const orders: BrendiOrder[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, any>;
        if (d?.userId && String(d.userId) !== userId) return;
        const normalized = normalizeBrendiOrderDoc(docSnap.id, d);
        if (isTimestampWithinSaoPauloDateRange(normalized.createdAt, startDateKey, endDateKey)) {
          orders.push(normalized);
        }
      });
      onOrders(deduplicateBrendiOrders(orders), {
        reachedWindowLimit: snapshot.size >= windowSize,
        source: snapshot.size > 0 ? 'user_subcollection' : 'empty',
      });
    },
    (error) => {
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
};
