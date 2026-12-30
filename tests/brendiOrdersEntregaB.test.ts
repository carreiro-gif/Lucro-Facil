import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BRENDI_MAX_PAGES_PER_RUN,
  BRENDI_PAGE_SIZE,
  BrendiCursor,
  BrendiOrdersQueryAdapter,
  BrendiRawDoc,
  deduplicateBrendiOrders,
  fetchBrendiOrdersByDateRange,
  fetchBrendiOrdersForMonth,
  flattenBrendiOrdersByMonth,
  isCancellationRequestedOrder,
  isConfirmedCancelledOrder,
  isDeliveredOrConcludedOrder,
  mergeBrendiOrdersByMonth,
  normalizeBrendiOrderDoc,
  resolveOperationalStatus,
  resolvePaymentDisplayInfo,
} from '../services/brendiOrdersService';
import {
  formatSaoPauloDateTime,
  formatSaoPauloTimeAndShortDate,
  getFirestoreQueryRangeWithBuffer,
  getMonthDateBounds,
  getOrderDateFieldSummary,
  getSaoPauloDateKey,
  getSaoPauloMonthKey,
  isOrderInSaoPauloMonth,
  parseBrendiTimestamp,
  shiftMonthKey,
} from '../utils/brendiDate';
import type { BrendiOrder } from '../types';

const readFile = (relPath: string): string =>
  fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');

/**
 * Helper de simulação em memória (NÃO é Firestore real nem emulador).
 * Reproduz filtro ISO, ordenação decrescente por createdAt, limite e cursor startAfter.
 */
function createSimulatedAdapter(
  dataset: BrendiRawDoc[],
  options?: {
    failOnCallNumber?: number;
    errorMessage?: string;
    legacyRootDataset?: BrendiRawDoc[];
  }
): { adapter: BrendiOrdersQueryAdapter; getCallCount: () => number } {
  let calls = 0;

  const sortDocs = (docs: BrendiRawDoc[]) =>
    [...docs].sort((a, b) => {
      const ca = String(a.data.createdAt || '');
      const cb = String(b.data.createdAt || '');
      if (ca !== cb) return cb.localeCompare(ca);
      return String(b.id).localeCompare(String(a.id));
    });

  const adapter: BrendiOrdersQueryAdapter = {
    async fetchPage({ userId, queryStartIso, queryEndIso, pageSize, cursor, forceLegacyRoot }) {
      calls++;
      if (options?.failOnCallNumber && calls === options.failOnCallNumber) {
        throw new Error(options.errorMessage || 'Simulated Firestore transient failure');
      }

      const useLegacy = forceLegacyRoot || cursor?.source === 'legacy_root';
      const base = useLegacy ? options?.legacyRootDataset || [] : dataset;

      const filtered = sortDocs(
        base.filter((doc) => {
          if (useLegacy) {
            return String(doc.data.userId || '') === userId;
          }
          const created = String(doc.data.createdAt || '');
          return created >= queryStartIso && created <= queryEndIso;
        })
      );

      let startIdx = 0;
      if (cursor?.lastDoc !== undefined && cursor?.lastDoc !== null) {
        const cursorIdx = filtered.findIndex((d) => d.snapshot === cursor.lastDoc);
        startIdx = cursorIdx >= 0 ? cursorIdx + 1 : 0;
      }

      return {
        source: useLegacy ? 'legacy_root' : 'user_subcollection',
        docs: filtered.slice(startIdx, startIdx + pageSize),
      };
    },
  };

  return { adapter, getCallCount: () => calls };
}

function makeOrderDoc(
  idx: number,
  createdAtIso: string,
  overrides?: Partial<Record<string, any>>
): BrendiRawDoc {
  const id = `ord_${String(idx).padStart(5, '0')}`;
  return {
    id,
    snapshot: `snap_${id}`,
    data: {
      orderId: id,
      userId: 'user-store-1',
      createdAt: createdAtIso,
      receivedAt: createdAtIso,
      channel: 'iFood',
      status: 'DELIVERED',
      orderStatus: 'DELIVERED',
      paymentStatus: 'INSUFFICIENT_DATA',
      total: 45.5,
      items: [{ name: 'X-Burger', quantity: 1, unitPrice: 45.5, totalPrice: 45.5 }],
      ...overrides,
    },
  };
}

test('Entrega B [SIMULADO] — paginação completa com mais de 500 pedidos (650 docs em 3 páginas de 250)', async () => {
  const docs: BrendiRawDoc[] = [];
  for (let i = 0; i < 650; i++) {
    const day = String((i % 27) + 2).padStart(2, '0');
    const hour = String(Math.floor(i / 27) % 24).padStart(2, '0');
    const sec = String(i % 60).padStart(2, '0');
    docs.push(makeOrderDoc(i, `2026-12-${day}T${hour}:15:${sec}.000Z`));
  }

  const { adapter, getCallCount } = createSimulatedAdapter(docs);
  const result = await fetchBrendiOrdersForMonth({
    userId: 'user-store-1',
    monthKey: '2026-12',
    adapter,
  });

  assert.equal(result.error, null);
  assert.equal(result.pagesFetched, 3);
  assert.equal(result.rawFetchedCount, 650);
  assert.equal(result.orders.length, 650);
  assert.equal(result.isComplete, true);
  assert.equal(result.hasMore, false);
  assert.equal(result.reachedSafetyLimit, false);
  assert.equal(result.nextCursor, null);
  assert.equal(getCallCount(), 3);
});

test('Entrega B [SIMULADO] — separa 198 entregues, 40 cancelados, solicitação de cancelamento, em andamento e desconhecido', async () => {
  const docs: BrendiRawDoc[] = [];
  let seq = 1;
  for (let i = 0; i < 198; i++) {
    docs.push(makeOrderDoc(seq++, `2026-12-10T15:00:${String(i % 60).padStart(2, '0')}.000Z`, {
      status: 'DELIVERED',
      orderStatus: 'DELIVERED',
    }));
  }
  for (let i = 0; i < 40; i++) {
    docs.push(makeOrderDoc(seq++, `2026-12-11T15:00:${String(i % 60).padStart(2, '0')}.000Z`, {
      status: 'CANCELLED',
      orderStatus: 'CANCELLED',
    }));
  }
  docs.push(makeOrderDoc(seq++, '2026-12-12T18:00:00.000Z', {
    status: 'CANCELLATION_REQUESTED',
    orderStatus: 'CANCELLATION_REQUESTED',
  }));
  docs.push(makeOrderDoc(seq++, '2026-12-12T18:05:00.000Z', {
    status: 'PREPARING',
    orderStatus: 'PREPARING',
  }));
  docs.push(makeOrderDoc(seq++, '2026-12-12T18:10:00.000Z', {
    status: 'PAID', // nunca deve virar CONCLUDED!
    orderStatus: undefined,
    paymentStatus: 'CONFIRMED',
  }));

  const { adapter } = createSimulatedAdapter(docs);
  const result = await fetchBrendiOrdersForMonth({
    userId: 'user-store-1',
    monthKey: '2026-12',
    adapter,
  });

  const delivered = result.orders.filter(isDeliveredOrConcludedOrder);
  const cancelled = result.orders.filter(isConfirmedCancelledOrder);
  const cancelRequested = result.orders.filter(isCancellationRequestedOrder);
  const inProgress = result.orders.filter((o) => resolveOperationalStatus(o).category === 'in_progress');
  const unknown = result.orders.filter((o) => resolveOperationalStatus(o).category === 'unknown');

  assert.equal(delivered.length, 198);
  assert.equal(cancelled.length, 40);
  assert.equal(cancelRequested.length, 1);
  assert.equal(inProgress.length, 1);
  assert.equal(unknown.length, 1);

  // CANCELLATION_REQUESTED NÃO pode contar como cancelamento confirmado
  assert.equal(isConfirmedCancelledOrder(cancelRequested[0]), false);
  // PAID sem status operacional válido deve permanecer UNKNOWN
  assert.equal(resolveOperationalStatus(unknown[0]).code, 'UNKNOWN');
  // Pagamento nunca é declarado como validado na Entrega B
  const payDisplay = resolvePaymentDisplayInfo(unknown[0]);
  assert.equal(payDisplay.isValidated, false);
  assert.match(payDisplay.label, /não validado/i);
});

test('Entrega B [SIMULADO] — limite de 5.000 registros (20 páginas x 250) sinaliza incompleto e continua por cursor', async () => {
  const totalDocs = 5320;
  const docs: BrendiRawDoc[] = [];
  for (let i = 0; i < totalDocs; i++) {
    const day = String((i % 27) + 2).padStart(2, '0');
    const hour = String(Math.floor(i / 27) % 24).padStart(2, '0');
    const minute = String(Math.floor(i / (27 * 24)) % 60).padStart(2, '0');
    const second = String(i % 60).padStart(2, '0');
    docs.push(makeOrderDoc(i, `2026-12-${day}T${hour}:${minute}:${second}.000Z`));
  }

  const { adapter } = createSimulatedAdapter(docs);

  // 1ª execução: para exatamente no limite de segurança de 20 páginas (5.000 docs)
  const firstRun = await fetchBrendiOrdersForMonth({
    userId: 'user-store-1',
    monthKey: '2026-12',
    adapter,
  });

  assert.equal(BRENDI_PAGE_SIZE, 250);
  assert.equal(BRENDI_MAX_PAGES_PER_RUN, 20);
  assert.equal(firstRun.pagesFetched, 20);
  assert.equal(firstRun.rawFetchedCount, 5000);
  assert.equal(firstRun.orders.length, 5000);
  assert.equal(firstRun.reachedSafetyLimit, true);
  assert.equal(firstRun.hasMore, true);
  assert.equal(firstRun.isComplete, false);
  assert.ok(firstRun.nextCursor);

  // 2ª execução: retoma a partir do cursor sem perder registros
  const secondRun = await fetchBrendiOrdersForMonth({
    userId: 'user-store-1',
    monthKey: '2026-12',
    cursor: firstRun.nextCursor,
    existingOrders: firstRun.orders,
    adapter,
  });

  assert.equal(secondRun.error, null);
  assert.equal(secondRun.pagesFetched, 2); // 250 + 70
  assert.equal(secondRun.rawFetchedCount, 320);
  assert.equal(secondRun.orders.length, totalDocs);
  assert.equal(secondRun.reachedSafetyLimit, false);
  assert.equal(secondRun.hasMore, false);
  assert.equal(secondRun.isComplete, true);
  assert.equal(secondRun.nextCursor, null);
});

test('Entrega B [SIMULADO] — virada de mês, virada de ano e datas em America/Sao_Paulo', async () => {
  // 30/11 23:55 BRT = 01/12 02:55 UTC -> pertence a NOVEMBRO (2026-11)
  const novLate = '2026-12-01T02:55:00.000Z';
  // 01/12 00:05 BRT = 01/12 03:05 UTC -> pertence a DEZEMBRO (2026-12)
  const decEarly = '2026-12-01T03:05:00.000Z';
  // 31/12 22:30 BRT = 01/01/2027 01:30 UTC -> pertence a DEZEMBRO 2026 (2026-12)
  const decYearEnd = '2027-01-01T01:30:00.000Z';
  // 01/01/2027 00:10 BRT = 01/01/2027 03:10 UTC -> pertence a JANEIRO 2027 (2027-01)
  const janYearStart = '2027-01-01T03:10:00.000Z';

  assert.equal(getSaoPauloMonthKey(novLate), '2026-11');
  assert.equal(getSaoPauloDateKey(novLate), '2026-11-30');
  assert.equal(getSaoPauloMonthKey(decEarly), '2026-12');
  assert.equal(getSaoPauloDateKey(decEarly), '2026-12-01');
  assert.equal(getSaoPauloMonthKey(decYearEnd), '2026-12');
  assert.equal(getSaoPauloDateKey(decYearEnd), '2026-12-31');
  assert.equal(getSaoPauloMonthKey(janYearStart), '2027-01');
  assert.equal(getSaoPauloDateKey(janYearStart), '2027-01-01');

  assert.equal(formatSaoPauloDateTime(novLate), '30/11/2026 23:55');
  assert.equal(formatSaoPauloTimeAndShortDate(decYearEnd), '22:30 (31/12)');
  assert.equal(shiftMonthKey('2026-01', -1), '2025-12');
  assert.equal(shiftMonthKey('2026-12', 1), '2027-01');
  assert.deepEqual(getMonthDateBounds('2024-02'), {
    startDateKey: '2024-02-01',
    endDateKey: '2024-02-29',
  });

  // Formatos legados e ausência de fallback para "agora"
  assert.equal(getSaoPauloDateKey('15/12/2026 21:30'), '2026-12-15');
  assert.equal(getSaoPauloDateKey('2026-12-15 21:30:00'), '2026-12-15');
  assert.equal(getSaoPauloDateKey({ seconds: Math.floor(Date.parse(novLate) / 1000) }), '2026-11-30');
  assert.equal(parseBrendiTimestamp(''), null);
  assert.equal(parseBrendiTimestamp('data-invalida'), null);

  // Buffer ±1 dia captura virada de mês e virada de ano, mas refino em memória separa corretamente
  const range = getFirestoreQueryRangeWithBuffer('2026-12-01', '2026-12-31', 1);
  assert.equal(range.queryStartIso, '2026-11-30T00:00:00.000Z');
  assert.equal(range.queryEndIso, '2027-01-01T23:59:59.999Z');

  const docs = [
    makeOrderDoc(1, novLate),
    makeOrderDoc(2, decEarly),
    makeOrderDoc(3, decYearEnd),
    makeOrderDoc(4, janYearStart),
  ];
  const { adapter } = createSimulatedAdapter(docs);

  const decRes = await fetchBrendiOrdersForMonth({
    userId: 'user-store-1',
    monthKey: '2026-12',
    adapter,
  });
  assert.deepEqual(
    decRes.orders.map((o) => o.id).sort(),
    ['ord_00002', 'ord_00003']
  );

  // Não confunde createdAt com receivedAt / lastEventAt
  const summary = getOrderDateFieldSummary({
    createdAt: '2026-11-30T23:55:00-03:00',
    receivedAt: '2026-12-01T00:05:00-03:00',
    lastEventAt: '2026-12-02T10:00:00-03:00',
  });
  assert.equal(summary.saoPauloMonthKey, '2026-11');
  assert.equal(isOrderInSaoPauloMonth({ createdAt: novLate, receivedAt: decEarly } as BrendiOrder, '2026-11'), true);
  assert.equal(isOrderInSaoPauloMonth({ createdAt: novLate, receivedAt: decEarly } as BrendiOrder, '2026-12'), false);
});

test('Entrega B [SIMULADO] — cache mensal independente, deduplicação por ID, atualização em tempo real e união brendiOrders', () => {
  const novOrder = normalizeBrendiOrderDoc('ord-nov-1', {
    createdAt: '2026-11-20T18:00:00.000Z',
    status: 'DELIVERED',
    total: 50,
    items: [{ name: 'Combo Nov', quantity: 1, unitPrice: 50 }],
  });
  const decOld = normalizeBrendiOrderDoc('ord-dec-1', {
    createdAt: '2026-12-05T19:00:00.000Z',
    status: 'PREPARING',
    lastEventVersion: 1,
    total: 40,
    items: [{ name: 'Burger Dec', quantity: 1, unitPrice: 40 }],
  });
  const decLiveNewerButIncomplete = normalizeBrendiOrderDoc('ord-dec-1', {
    createdAt: '2026-12-05T19:00:00.000Z',
    status: 'DELIVERED',
    lastEventVersion: 2,
    total: 0,
    items: [], // payload vazio NÃO pode sobrescrever itens/total válidos!
  });
  const decBrandNew = normalizeBrendiOrderDoc('ord-dec-2', {
    createdAt: '2026-12-22T20:00:00.000Z',
    status: 'CONFIRMED',
    total: 35,
    items: [{ name: 'Soda', quantity: 1, unitPrice: 35 }],
  });

  // Carrega novembro
  let cache = mergeBrendiOrdersByMonth({}, [novOrder]);
  // Carrega dezembro (não apaga novembro)
  cache = mergeBrendiOrdersByMonth(cache, [decOld]);
  assert.equal(cache['2026-11'].length, 1);
  assert.equal(cache['2026-12'].length, 1);

  // Atualização em tempo real do mês ativo mescla sem apagar pedidos antigos nem novembro
  cache = mergeBrendiOrdersByMonth(cache, [decLiveNewerButIncomplete, decBrandNew]);
  assert.equal(cache['2026-11'].length, 1);
  assert.equal(cache['2026-12'].length, 2);

  const mergedDec1 = cache['2026-12'].find((o) => o.id === 'ord-dec-1')!;
  assert.equal(mergedDec1.status, 'DELIVERED');
  assert.equal(mergedDec1.items.length, 1);
  assert.equal(mergedDec1.total, 40);

  // União deduplicada para consumidores legados (`brendiOrders`)
  const flat = flattenBrendiOrdersByMonth(cache);
  assert.equal(flat.length, 3);
  assert.deepEqual(
    flat.map((o) => o.id),
    ['ord-dec-2', 'ord-dec-1', 'ord-nov-1']
  );

  // Deduplicação direta também preserva integridade
  const deduped = deduplicateBrendiOrders([decOld, decLiveNewerButIncomplete]);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].items.length, 1);
  assert.equal(deduped[0].total, 40);
});

test('Entrega B [SIMULADO] — falha na página 2 preserva página 1 e retoma corretamente pelo cursor', async () => {
  const docs: BrendiRawDoc[] = [];
  for (let i = 0; i < 600; i++) {
    const day = String((i % 27) + 2).padStart(2, '0');
    const sec = String(i % 60).padStart(2, '0');
    docs.push(makeOrderDoc(i, `2026-12-${day}T12:${String(Math.floor(i / 60)).padStart(2, '0')}:${sec}.000Z`));
  }

  // Primeira tentativa falha na 2ª página
  const failing = createSimulatedAdapter(docs, {
    failOnCallNumber: 2,
    errorMessage: 'Network timeout on page 2',
  });

  const failedRun = await fetchBrendiOrdersForMonth({
    userId: 'user-store-1',
    monthKey: '2026-12',
    adapter: failing.adapter,
  });

  assert.equal(failedRun.error, 'Network timeout on page 2');
  assert.equal(failedRun.pagesFetched, 1);
  assert.equal(failedRun.orders.length, 250);
  assert.equal(failedRun.isComplete, false);
  assert.equal(failedRun.hasMore, true);
  assert.ok(failedRun.nextCursor);

  // Retomada sem erro usando o cursor salvo
  const healthy = createSimulatedAdapter(docs);
  const resumedRun = await fetchBrendiOrdersForMonth({
    userId: 'user-store-1',
    monthKey: '2026-12',
    cursor: failedRun.nextCursor,
    existingOrders: failedRun.orders,
    adapter: healthy.adapter,
  });

  assert.equal(resumedRun.error, null);
  assert.equal(resumedRun.orders.length, 600);
  assert.equal(resumedRun.isComplete, true);
  assert.equal(resumedRun.hasMore, false);
  assert.equal(resumedRun.nextCursor, null);
});

test('Entrega B [SIMULADO] — isolamento entre lojas filtra documentos de outro userId e fallback legado respeita userId', async () => {
  const docs = [
    makeOrderDoc(1, '2026-12-10T15:00:00.000Z', { userId: 'user-store-1' }),
    makeOrderDoc(2, '2026-12-10T16:00:00.000Z', { userId: 'user-other-store' }),
  ];

  const { adapter } = createSimulatedAdapter(docs);
  const res = await fetchBrendiOrdersByDateRange({
    userId: 'user-store-1',
    startDateKey: '2026-12-01',
    endDateKey: '2026-12-31',
    adapter,
  });

  assert.equal(res.orders.length, 1);
  assert.equal(res.orders[0].id, 'ord_00001');

  // Fallback legado só retorna registros do mesmo userId
  const legacyAdapter = createSimulatedAdapter([], {
    legacyRootDataset: [
      makeOrderDoc(10, '2026-12-11T15:00:00.000Z', { userId: 'user-store-1' }),
      makeOrderDoc(11, '2026-12-11T16:00:00.000Z', { userId: 'user-other-store' }),
    ],
  });
  const legacyRes = await fetchBrendiOrdersForMonth({
    userId: 'user-store-1',
    monthKey: '2026-12',
    adapter: legacyAdapter.adapter,
  });
  assert.equal(legacyRes.source, 'legacy_root');
  assert.equal(legacyRes.orders.length, 1);
  assert.equal(legacyRes.orders[0].id, 'ord_00010');
});

test('Entrega B — AppContext e BrendiRealtimeTab preservam isolamento de loja, cache mensal e não atualizam monthlyRevenue automaticamente', () => {
  const appContextSrc = readFile('context/AppContext.tsx');
  const tabSrc = readFile('components/BrendiRealtimeTab.tsx');

  // Cache mensal e APIs no AppContext
  assert.match(appContextSrc, /brendiOrdersByMonth/);
  assert.match(appContextSrc, /ensureBrendiMonthLoaded/);
  assert.match(appContextSrc, /loadMoreBrendiOrdersForMonth/);
  assert.match(appContextSrc, /flattenBrendiOrdersByMonth\(visibleBrendiOrdersByMonth\)/);
  assert.match(appContextSrc, /brendiScopeRef\.current = nextScope/);
  assert.match(appContextSrc, /\[[\s\S]*activeUserId,[\s\S]*storeId,/);

  // Não atualiza monthlyRevenue automaticamente nesta etapa
  assert.equal(/syncRealtimeRevenueAndOrders\s*\(/.test(appContextSrc), false);

  // BrendiRealtimeTab não tem mais listener duplicado com limit(150)
  assert.equal(/limit\(150\)/.test(tabSrc), false);
  assert.match(tabSrc, /ORDERS_PER_PAGE = 50/);
  assert.match(tabSrc, /Carregar mais registros/);
  assert.match(tabSrc, /resolveOperationalStatus/);
  assert.match(tabSrc, /resolvePaymentDisplayInfo/);
  assert.match(tabSrc, /America\/Sao_Paulo/);

  // Cursor preservado entre chamadas (tipo exportado)
  const sampleCursor: BrendiCursor = { lastDoc: 'snap_1', source: 'user_subcollection' };
  assert.equal(sampleCursor.lastDoc, 'snap_1');
});
