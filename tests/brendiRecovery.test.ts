import test from 'node:test';
import assert from 'node:assert/strict';
import { clearBrendiTokenCache } from '../api/brendi-webhook';
import { runBrendiRecovery } from '../api/brendi-recovery';

const STORE_UUID = 'af48a2e0-7850-4d49-b2f2-c254c9b5880e';
process.env.BRENDI_CLIENT_ID = 'test-client-id';
process.env.BRENDI_CLIENT_SECRET = 'test-client-secret';
process.env.BRENDI_STORE_UUID = STORE_UUID;

function createFakeFirestore(initial: Record<string, any> = {}) {
  const store = new Map<string, any>();
  store.set('users/admin1', {
    email: 'espacocarreiro@gmail.com',
    integrations: { brendi: { storeUuid: STORE_UUID } },
  });
  for (const [path, data] of Object.entries(initial)) store.set(path, structuredClone(data));
  const writes: string[] = [];

  const makeDocRef = (docPath: string): any => ({
    path: docPath,
    async get() {
      const exists = store.has(docPath);
      return { exists, id: docPath.split('/').pop(), data: () => (exists ? structuredClone(store.get(docPath)) : undefined) };
    },
    async set(data: any, opts?: { merge?: boolean }) {
      writes.push(docPath);
      store.set(docPath, opts?.merge && store.has(docPath) ? { ...store.get(docPath), ...structuredClone(data) } : structuredClone(data));
    },
    collection: (sub: string) => makeCollectionRef(`${docPath}/${sub}`),
  });
  const makeCollectionRef = (colPath: string): any => ({
    doc: (id: string) => makeDocRef(`${colPath}/${id}`),
    where(field: string, _op: string, value: any) {
      return {
        limit: () => ({
          async get() {
            const docs: any[] = [];
            for (const [key, data] of store.entries()) {
              if (!key.startsWith(`${colPath}/`) || key.slice(colPath.length + 1).includes('/')) continue;
              const val = field.split('.').reduce((acc: any, part) => acc?.[part], data);
              if (val === value) docs.push({ id: key.slice(colPath.length + 1), data: () => structuredClone(data) });
            }
            return { empty: docs.length === 0, docs: docs.slice(0, 1) };
          },
        }),
      };
    },
    async get() {
      const docs: any[] = [];
      for (const [key, data] of store.entries()) {
        if (!key.startsWith(`${colPath}/`) || key.slice(colPath.length + 1).includes('/')) continue;
        docs.push({ id: key.slice(colPath.length + 1), data: () => structuredClone(data) });
      }
      return { empty: docs.length === 0, docs };
    },
  });

  const db: any = {
    collection: (name: string) => makeCollectionRef(name),
    async runTransaction(fn: (tx: any) => Promise<any>) {
      const pending: Array<{ path: string; data: any }> = [];
      const tx = {
        async get(ref: any) {
          const exists = store.has(ref.path);
          return { exists, data: () => (exists ? structuredClone(store.get(ref.path)) : undefined) };
        },
        set(ref: any, data: any) {
          pending.push({ path: ref.path, data: structuredClone(data) });
        },
      };
      const result = await fn(tx);
      for (const write of pending) {
        writes.push(write.path);
        store.set(write.path, write.data);
      }
      return result;
    },
  };
  return { db, store, writes };
}

function orderPayload(orderId: string, total = 50) {
  return {
    id: orderId,
    merchantId: STORE_UUID,
    createdAt: '2026-12-20T22:00:00.000Z',
    status: 'CONCLUDED',
    items: [{ name: 'Big Carreiro', quantity: 1, unitPrice: total, totalPrice: total }],
    total: { orderAmount: total },
    payments: { methods: [{ method: 'PIX', value: total, status: 'PAID' }] },
  };
}

function createMockFetch(opts: {
  pollingBatches: Array<{ status: number; events?: any[] }>;
  orders?: Record<string, { status: number; body?: any }>;
  store?: Map<string, any>;
}) {
  const calls: Array<{ url: string; method: string; body?: any; orderSavedAtAck?: boolean }> = [];
  let pollIndex = 0;
  const fetchFn = async (url: string, init: any = {}) => {
    const method = init.method || 'GET';
    let body: any = undefined;
    try { body = init.body ? JSON.parse(init.body) : undefined; } catch { body = undefined; }
    calls.push({ url: String(url), method, body });
    const respond = (status: number, payload?: any) => ({
      status,
      ok: status >= 200 && status < 300,
      json: async () => payload,
    });

    if (String(url).includes('/oauth/token')) return respond(200, { access_token: 'fake-token', expires_in: 3600 });
    if (String(url).includes('/v1/events:polling')) {
      const batch = opts.pollingBatches[Math.min(pollIndex++, opts.pollingBatches.length - 1)];
      return batch.status === 204 ? respond(204) : respond(batch.status, batch.events || []);
    }
    if (String(url).includes('/v1/events/acknowledgment')) {
      const call = calls[calls.length - 1];
      call.orderSavedAtAck = (body || []).every((e: any) =>
        opts.store ? opts.store.has(`users/admin1/brendi_orders/${e.orderId}`) : false
      );
      return respond(200, {});
    }
    const orderMatch = String(url).match(/\/v1\/orders\/(.+)$/);
    if (orderMatch) {
      const entry = opts.orders?.[decodeURIComponent(orderMatch[1])];
      if (!entry) return respond(404, {});
      return respond(entry.status, entry.body);
    }
    return respond(404, {});
  };
  return { fetchFn: fetchFn as any, calls };
}

const ev = (id: string, orderId: string, eventType = 'CONCLUDED') => ({ id, orderId, eventType, merchantId: STORE_UUID });

test('dry-run padrão: só conta a fila, sem buscar pedido, gravar ou ack', async () => {
  clearBrendiTokenCache();
  const { db, store, writes } = createFakeFirestore({
    'users/admin1/brendi_orders/order-a': { id: 'order-a', orderId: 'order-a', total: 40, createdAt: '2026-12-25T22:00:00.000Z', orderStatus: 'CONCLUDED', items: [] },
  });
  const { fetchFn, calls } = createMockFetch({
    pollingBatches: [{ status: 200, events: [ev('e1', 'order-a'), ev('e2', 'order-b', 'CREATED')] }],
    store,
  });

  const report = await runBrendiRecovery({ db, fetchFn }); // sem options = dry-run

  assert.equal(report.dryRun, true);
  assert.equal(report.ok, true);
  assert.equal(report.queue.eventsSeen, 2);
  assert.equal(report.queue.distinctOrdersSeen, 2);
  assert.equal(report.queue.existingOrdersInBatch, 1);
  assert.equal(report.queue.newOrdersInBatch, 1);
  assert.equal(report.acknowledged, 0);
  assert.equal(writes.length, 0);
  assert.equal(calls.some((c) => c.url.includes('/v1/orders/')), false);
  assert.equal(calls.some((c) => c.url.includes('acknowledgment')), false);
  const polling = calls.find((c) => c.url.includes('events:polling'))!;
  assert.equal(polling.url.includes('eventType'), false);
  assert.equal(JSON.stringify(report).includes('fake-token'), false);
});

test('execução real: polling sem filtro, grava, completa R$0, relê e só então ack', async () => {
  clearBrendiTokenCache();
  const { db, store } = createFakeFirestore({
    'users/admin1/brendi_orders/order-incompleto': {
      id: 'order-incompleto', orderId: 'order-incompleto', total: 0,
      items: [{ name: 'Produto', quantity: 1, unitPrice: 0, totalPrice: 0 }],
      orderStatus: 'UNKNOWN', status: 'UNKNOWN', dataIntegrity: 'missing_total',
      createdAt: '2026-12-22T22:00:00.000Z', receivedAt: '2026-12-22T22:00:00.000Z',
      channel: 'Brendi Delivery', merchantId: STORE_UUID, userId: 'admin1',
      paymentStatus: 'INSUFFICIENT_DATA', paymentStage: 'UNKNOWN', settlementStatus: 'UNKNOWN',
      orderingBasis: 'received_at_conservative',
    },
  });
  const { fetchFn, calls } = createMockFetch({
    pollingBatches: [
      { status: 200, events: [ev('e1', 'order-novo'), ev('e2', 'order-incompleto')] },
      { status: 204 },
    ],
    orders: {
      'order-novo': { status: 200, body: orderPayload('order-novo', 50) },
      'order-incompleto': { status: 200, body: orderPayload('order-incompleto', 35) },
    },
    store,
  });

  const report = await runBrendiRecovery({ db, fetchFn, requestedByUid: 'admin1' }, { dryRun: false });

  assert.equal(report.ok, true, JSON.stringify(report.errors));
  assert.equal(report.recovered, 1);
  assert.equal(report.completedIncomplete, 1);
  assert.equal(report.acknowledged, 2);
  assert.equal(report.snapshotBefore?.brendiOrders.count, 1);
  assert.equal(report.snapshotAfter?.brendiOrders.count, 2);
  assert.equal(store.get('users/admin1/brendi_orders/order-incompleto').total, 35);
  assert.equal(store.get('users/admin1/brendi_orders/order-novo').total, 50);
  assert.ok(report.runId && store.has(`users/admin1/brendi_recovery_runs/${report.runId}`));

  for (const polling of calls.filter((c) => c.url.includes('events:polling'))) {
    assert.equal(polling.url, 'https://api.brendi.com.br/v1/events:polling');
  }
  const ack = calls.find((c) => c.url.includes('acknowledgment'))!;
  assert.deepEqual(ack.body, [
    { id: 'e1', orderId: 'order-novo', eventType: 'CONCLUDED' },
    { id: 'e2', orderId: 'order-incompleto', eventType: 'CONCLUDED' },
  ]);
  assert.equal(ack.orderSavedAtAck, true); // ack só depois de gravar
});

test('erro num pedido: para, ack só do gravado, sem ack do que falhou', async () => {
  clearBrendiTokenCache();
  const { db, store } = createFakeFirestore();
  const { fetchFn, calls } = createMockFetch({
    pollingBatches: [{ status: 200, events: [ev('e1', 'order-ok'), ev('e2', 'order-erro'), ev('e3', 'order-depois')] }],
    orders: {
      'order-ok': { status: 200, body: orderPayload('order-ok', 50) },
      'order-erro': { status: 500 },
      'order-depois': { status: 200, body: orderPayload('order-depois', 50) },
    },
    store,
  });

  const report = await runBrendiRecovery({ db, fetchFn }, { dryRun: false });

  assert.equal(report.ok, false);
  assert.equal(report.stoppedEarly, true);
  assert.equal(report.recovered, 1);
  assert.equal(report.acknowledged, 1);
  assert.equal(report.errors[0].code, 'order_fetch_http_error');
  const ack = calls.find((c) => c.url.includes('acknowledgment'))!;
  assert.deepEqual(ack.body, [{ id: 'e1', orderId: 'order-ok', eventType: 'CONCLUDED' }]);
  assert.equal(store.has('users/admin1/brendi_orders/order-depois'), false);
});

test('dedupe: mesmo pedido em dois eventos grava uma vez e confirma os dois', async () => {
  clearBrendiTokenCache();
  const { db, store } = createFakeFirestore();
  const { fetchFn } = createMockFetch({
    pollingBatches: [
      { status: 200, events: [ev('e1', 'order-x'), ev('e2', 'order-x')] },
      { status: 204 },
    ],
    orders: { 'order-x': { status: 200, body: orderPayload('order-x', 50) } },
    store,
  });

  const report = await runBrendiRecovery({ db, fetchFn }, { dryRun: false });

  assert.equal(report.ok, true, JSON.stringify(report.errors));
  assert.equal(report.recovered, 1);
  assert.equal(report.duplicatesAvoided, 1);
  assert.equal(report.acknowledged, 2);
  assert.equal([...store.keys()].filter((k) => k.includes('brendi_orders/order-x')).length, 1);
});

test('fila vazia (204): nada grava, nada confirma, relatório limpo', async () => {
  clearBrendiTokenCache();
  const { db, writes } = createFakeFirestore();
  const { fetchFn, calls } = createMockFetch({ pollingBatches: [{ status: 204 }] });

  const report = await runBrendiRecovery({ db, fetchFn }, { dryRun: false });

  assert.equal(report.ok, true);
  assert.equal(report.queue.eventsSeen, 0);
  assert.equal(report.acknowledged, 0);
  assert.equal(calls.some((c) => c.url.includes('acknowledgment')), false);
  assert.equal(writes.filter((w) => w.includes('brendi_orders/')).length, 0);
});
