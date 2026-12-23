import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  clearBrendiTokenCache,
  compareEventFreshness,
  evaluateItemsQuality,
  extractEventFreshness,
  extractItems,
  extractMerchantId,
  extractPayments,
  extractSubtotal,
  extractTotalWithSource,
  handleBrendiWebhook,
  isValidConfirmedTimestamp,
  mergeBrendiOrder,
  parseMoneyValue,
  reconcileOrderTotal,
  resolveBrendiOAuthCredentials,
  resolveOrderStatus,
  resolvePaymentInfo,
  type IncomingBrendiOrderData,
} from '../api/brendi-webhook';

function createMockResponse() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: any = undefined;
  let ended = false;
  return {
    headers,
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
    get ended() {
      return ended;
    },
    setHeader(k: string, v: string) {
      headers[k] = v;
    },
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: any) {
      body = payload;
      ended = true;
      return this;
    },
    end() {
      ended = true;
      return this;
    },
  };
}

function createFakeFirestore(
  initialUsers: Array<{ id: string; data: Record<string, any> }>,
  options?: { failFirstTxAttempts?: number; onFirstTxConflict?: (store: Map<string, any>) => void }
) {
  const store = new Map<string, any>();
  for (const u of initialUsers) {
    store.set(`users/${u.id}`, structuredClone(u.data));
  }

  let txAttempts = 0;
  let txSets = 0;
  let remainingConflicts = options?.failFirstTxAttempts ?? 0;

  const makeDocRef = (docPath: string) => ({
    path: docPath,
    async get() {
      const exists = store.has(docPath);
      return {
        exists,
        data: () => (exists ? structuredClone(store.get(docPath)) : undefined),
      };
    },
    async set(data: any, opts?: { merge?: boolean }) {
      if (opts?.merge && store.has(docPath)) {
        store.set(docPath, { ...structuredClone(store.get(docPath)), ...structuredClone(data) });
      } else {
        store.set(docPath, structuredClone(data));
      }
    },
    collection(subName: string) {
      return makeCollectionRef(`${docPath}/${subName}`);
    },
  });

  const makeCollectionRef = (colPath: string): any => ({
    doc(id: string) {
      return makeDocRef(`${colPath}/${id}`);
    },
    where(field: string, op: string, value: any) {
      return {
        limit() {
          return {
            async get() {
              const matches: Array<{ id: string; data: () => any }> = [];
              for (const [key, docData] of store.entries()) {
                if (!key.startsWith(`${colPath}/`) || key.slice(colPath.length + 1).includes('/')) continue;
                const val = field.split('.').reduce((acc: any, part) => acc?.[part], docData);
                if (op === '==' && val === value) {
                  matches.push({
                    id: key.slice(colPath.length + 1),
                    data: () => structuredClone(docData),
                  });
                }
              }
              return { empty: matches.length === 0, docs: matches.slice(0, 1) };
            },
          };
        },
      };
    },
    async get() {
      const docs: Array<{ id: string; data: () => any }> = [];
      for (const [key, docData] of store.entries()) {
        if (!key.startsWith(`${colPath}/`) || key.slice(colPath.length + 1).includes('/')) continue;
        docs.push({
          id: key.slice(colPath.length + 1),
          data: () => structuredClone(docData),
        });
      }
      return { empty: docs.length === 0, docs };
    },
  });

  const db = {
    collection: (name: string) => makeCollectionRef(name),
    async runTransaction(fn: (tx: any) => Promise<any>) {
      for (let attempt = 0; attempt < 5; attempt++) {
        txAttempts++;
        const pendingWrites: Array<{ path: string; data: any }> = [];
        const tx = {
          async get(ref: { path: string }) {
            const exists = store.has(ref.path);
            return {
              exists,
              data: () => (exists ? structuredClone(store.get(ref.path)) : undefined),
            };
          },
          set(ref: { path: string }, data: any) {
            pendingWrites.push({ path: ref.path, data: structuredClone(data) });
          },
        };
        const result = await fn(tx);
        if (remainingConflicts > 0) {
          remainingConflicts--;
          if (options?.onFirstTxConflict) options.onFirstTxConflict(store);
          continue; // simulate Firestore contention retry
        }
        for (const w of pendingWrites) {
          txSets++;
          store.set(w.path, w.data);
        }
        return result;
      }
      throw new Error('Transaction exceeded max retries');
    },
  };

  return {
    db: db as any,
    store,
    get txAttempts() {
      return txAttempts;
    },
    get txSets() {
      return txSets;
    },
  };
}

function withEnv<T>(vars: Record<string, string | undefined>, fn: () => Promise<T> | T): Promise<T> {
  const prev: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(vars)) {
    prev[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const [k, v] of Object.entries(prev)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    });
}

const TEST_USER = {
  id: 'tenant_1',
  data: {
    email: 'loja@exemplo.com',
    integrations: {
      brendi: {
        storeUuid: 'store-uuid-12345',
        webhookSecret: 'webhook-secret-xyz',
      },
    },
  },
};

// ============================================================================
// 1. OAUTH CREDENTIALS & FAIL-CLOSED WEBHOOK AUTH
// ============================================================================

test('OAuth credentials read exclusively BRENDI_CLIENT_ID / BRENDI_CLIENT_SECRET and never use webhookSecret', async () => {
  await withEnv(
    {
      BRENDI_CLIENT_ID: undefined,
      BRENDI_CLIENT_SECRET: undefined,
      BRENDI_WEBHOOK_SECRET: 'webhook-secret-xyz',
    },
    async () => {
      assert.equal(resolveBrendiOAuthCredentials(), null);

      const fake = createFakeFirestore([TEST_USER]);
      let fetchCalls = 0;
      const res = createMockResponse();
      await handleBrendiWebhook(
        {
          method: 'POST',
          headers: { 'x-webhook-secret': 'webhook-secret-xyz' },
          body: {
            orderId: 'ord_oauth_missing',
            storeId: 'store-uuid-12345',
            orderURL: 'https://api.brendi.com.br/v1/orders/ord_oauth_missing',
            status: 'CONFIRMED',
            total: 49.9,
          },
        },
        res,
        {
          db: fake.db,
          fetchFn: (async () => {
            fetchCalls++;
            throw new Error('Should not call fetch when OAuth env vars are missing');
          }) as typeof fetch,
        }
      );

      assert.equal(res.statusCode, 200);
      assert.equal(fetchCalls, 0);
      const saved = fake.store.get('users/tenant_1/brendi_orders/ord_oauth_missing');
      assert.ok(saved);
      assert.equal(saved.lastEnrichmentStatus, 'oauth_not_configured');
      assert.equal(saved.orderStatus, 'CONFIRMED');
      assert.equal(saved.dataIntegrity, 'missing_items');
    }
  );
});

test('Webhook authentication fails closed (401) when secret is missing or invalid', async () => {
  const fake = createFakeFirestore([TEST_USER]);
  for (const headers of [{}, { 'x-webhook-secret': 'wrong-secret' }]) {
    const res = createMockResponse();
    await handleBrendiWebhook(
      {
        method: 'POST',
        headers,
        body: { orderId: 'ord_unauth', storeId: 'store-uuid-12345', status: 'CONFIRMED', total: 10 },
      },
      res,
      { db: fake.db }
    );
    assert.equal(res.statusCode, 401);
  }
  assert.equal(fake.store.has('users/tenant_1/brendi_orders/ord_unauth'), false);
});

// ============================================================================
// 2. MERCHANT ID PRIORITY
// ============================================================================

test('extractMerchantId prioritizes headers/storeUuid/merchantId/establishmentId over virtualBrand', () => {
  assert.equal(
    extractMerchantId({ virtualBrand: 'vb-wrong', storeUuid: 'uuid-real' }, { headers: {} }),
    'uuid-real'
  );
  assert.equal(
    extractMerchantId({ virtualBrand: 'vb-wrong', establishmentId: 'est-real' }, { headers: {} }),
    'est-real'
  );
  assert.equal(
    extractMerchantId({ virtualBrand: 'vb-wrong', merchantId: 'm-real' }, { headers: { 'x-brendi-store-id': 'hdr-real' } }),
    'hdr-real'
  );
  assert.equal(extractMerchantId({ virtualBrand: 'vb-fallback' }, { headers: {} }), 'vb-fallback');
});

// ============================================================================
// 3. FIRESTORE TRANSACTION RETRY, NO HTTP RETRY, AND PURE IDEMPOTENCY
// ============================================================================

test('Transaction contention triggers retry safely without repeating OAuth/orderURL HTTP calls', async () => {
  clearBrendiTokenCache();
  await withEnv(
    {
      BRENDI_CLIENT_ID: 'client-id-test-retry',
      BRENDI_CLIENT_SECRET: 'client-secret-test-retry',
    },
    async () => {
      const orderPath = 'users/tenant_1/brendi_orders/ord_tx_retry';
      const fake = createFakeFirestore([TEST_USER], {
        failFirstTxAttempts: 1,
        onFirstTxConflict: (store) => {
          // Concurrent update lands first with higher status and valid payments
          store.set(orderPath, {
            id: 'ord_tx_retry',
            orderId: 'ord_tx_retry',
            createdAt: '2026-12-20T12:00:00.000Z',
            channel: 'Brendi Delivery',
            merchantId: 'store-uuid-12345',
            items: [{ id: 'it-1', name: 'X-Burger', quantity: 1, unitPrice: 30, totalPrice: 30 }],
            total: 30,
            status: 'DISPATCHED',
            orderStatus: 'DISPATCHED',
            paymentStatus: 'CONFIRMED',
            paymentStage: 'CAPTURED',
            settlementStatus: 'UNKNOWN',
            lastEventVersion: 3,
          });
        },
      });

      let tokenCalls = 0;
      let orderCalls = 0;
      const mockFetch = (async (url: string) => {
        if (String(url).includes('/oauth/token')) {
          tokenCalls++;
          return new Response(JSON.stringify({ access_token: 'tok-123', expires_in: 3600 }), { status: 200 });
        }
        orderCalls++;
        return new Response(
          JSON.stringify({
            id: 'ord_tx_retry',
            merchantId: 'store-uuid-12345',
            status: 'CONFIRMED',
            eventVersion: 2,
            items: [{ id: 'it-1', name: 'X-Burger', quantity: 1, unitPrice: 30, totalPrice: 30 }],
            total: { orderAmount: { value: 30, currency: 'BRL' } },
          }),
          { status: 200 }
        );
      }) as typeof fetch;

      const res = createMockResponse();
      await handleBrendiWebhook(
        {
          method: 'POST',
          headers: { 'x-webhook-secret': 'webhook-secret-xyz' },
          body: {
            orderId: 'ord_tx_retry',
            storeId: 'store-uuid-12345',
            orderURL: 'https://api.brendi.com.br/v1/orders/ord_tx_retry',
            status: 'CONFIRMED',
          },
        },
        res,
        { db: fake.db, fetchFn: mockFetch }
      );

      assert.equal(res.statusCode, 200);
      assert.equal(fake.txAttempts, 2, 'Transaction must have retried once after conflict');
      assert.equal(tokenCalls, 1, 'OAuth token HTTP call must NOT be retried inside transaction');
      assert.equal(orderCalls, 1, 'orderURL HTTP call must NOT be retried inside transaction');

      // On retry, merge saw concurrent DISPATCHED v3 and did NOT downgrade to CONFIRMED v2!
      const finalDoc = fake.store.get(orderPath);
      assert.equal(finalDoc.orderStatus, 'DISPATCHED');
      assert.equal(finalDoc.paymentStatus, 'CONFIRMED');
      assert.equal(finalDoc.ignoredStaleEventCount, 1);
    }
  );
});

test('Pure idempotency: identical resend does not invoke tx.set()', async () => {
  const fake = createFakeFirestore([TEST_USER]);
  const payload = {
    orderId: 'ord_idem',
    storeId: 'store-uuid-12345',
    eventVersion: 1,
    eventTimestamp: '2026-12-20T15:00:00.000Z',
    order: {
      status: 'CONCLUDED',
      items: [{ id: '1', name: 'Smash Duplo', quantity: 2, unitPrice: 25, totalPrice: 50 }],
      total: { orderAmount: { value: 50, currency: 'BRL' } },
      payments: [{ method: 'PIX', type: 'ONLINE', status: 'CAPTURED', value: 50, paidAt: '2026-12-20T15:00:00.000Z' }],
    },
  };

  const res1 = createMockResponse();
  await handleBrendiWebhook(
    { method: 'POST', headers: { 'x-webhook-secret': 'webhook-secret-xyz' }, body: payload },
    res1,
    { db: fake.db }
  );
  assert.equal(res1.statusCode, 200);
  assert.equal(fake.txSets, 1);

  const res2 = createMockResponse();
  await handleBrendiWebhook(
    { method: 'POST', headers: { 'x-webhook-secret': 'webhook-secret-xyz' }, body: payload },
    res2,
    { db: fake.db }
  );
  assert.equal(res2.statusCode, 200);
  assert.equal(fake.txSets, 1, 'Identical resend must NOT call tx.set() again');
});

// ============================================================================
// 4. OPERATIONAL STATUS SEPARATION & CANCELLATION LIFECYCLE
// ============================================================================

test('resolveOrderStatus keeps PAID payment-only, CLOSED UNKNOWN, and maps confirmed OpenDelivery codes', () => {
  assert.deepEqual(resolveOrderStatus({ code: 'PAID' }), {
    orderStatus: null,
    rawOrderStatus: 'PAID',
    isPaymentOnlyEvent: true,
  });

  assert.deepEqual(resolveOrderStatus({ code: 'CLOSED' }), {
    orderStatus: 'UNKNOWN',
    rawOrderStatus: 'CLOSED',
    isPaymentOnlyEvent: false,
  });

  for (const unconfirmed of ['FINISHED', 'COMPLETED', 'OPEN', 'PENDING', 'BILL_REQUESTED', 'UPDATE', 'CAR']) {
    const r = resolveOrderStatus({ status: unconfirmed });
    assert.equal(r.orderStatus, 'UNKNOWN', `${unconfirmed} must stay UNKNOWN`);
    assert.equal(r.rawOrderStatus, unconfirmed);
  }

  assert.equal(resolveOrderStatus({ code: 'PLC' }).orderStatus, 'CREATED');
  assert.equal(resolveOrderStatus({ code: 'CFM' }).orderStatus, 'CONFIRMED');
  assert.equal(resolveOrderStatus({ code: 'RTP' }).orderStatus, 'READY_FOR_PICKUP');
  assert.equal(resolveOrderStatus({ code: 'DSP' }).orderStatus, 'DISPATCHED');
  assert.equal(resolveOrderStatus({ code: 'CON' }).orderStatus, 'CONCLUDED');
  assert.equal(resolveOrderStatus({ code: 'CAN' }).orderStatus, 'CANCELLED');
  assert.equal(resolveOrderStatus({ status: 'CANCELLATION_REQUESTED' }).orderStatus, 'CANCELLATION_REQUESTED');

  // order.status takes priority over payload.code
  assert.equal(resolveOrderStatus({ code: 'CLOSED', order: { status: 'DELIVERED' } }).orderStatus, 'DELIVERED');
});

test('PAID event never alters orderStatus; CANCELLED is terminal; CANCELLATION_REQUESTED is distinct and resolvable', () => {
  const base: IncomingBrendiOrderData = {
    id: 'ord_stat',
    orderId: 'ord_stat',
    createdAt: '2026-12-20T12:00:00.000Z',
    channel: 'Brendi Delivery',
    merchantId: 'store-uuid-12345',
    items: [{ id: '1', name: 'Burger', quantity: 1, unitPrice: 30, totalPrice: 30 }],
    total: 30,
    orderStatus: 'PREPARING',
    rawOrderStatus: 'PREPARING',
    paymentStatus: 'AWAITING_CONFIRMATION',
    paymentStage: 'AUTHORIZED',
    settlementStatus: 'UNKNOWN',
    orderingBasis: 'event_version',
    lastEventVersion: 1,
    userId: 'tenant_1',
    receivedAt: '2026-12-20T12:00:00.000Z',
    updatedAt: '2026-12-20T12:00:00.000Z',
  };

  const created = mergeBrendiOrder(null, base, '2026-12-20T12:00:00.000Z').doc;

  // PAID event must NOT turn PREPARING into CONCLUDED
  const afterPaid = mergeBrendiOrder(
    created,
    { ...base, orderStatus: null, rawOrderStatus: 'PAID', isPaymentOnlyEvent: true, paymentStatus: 'CONFIRMED', paymentStage: 'CAPTURED', lastEventVersion: 2 },
    '2026-12-20T12:01:00.000Z'
  ).doc;
  assert.equal(afterPaid.orderStatus, 'PREPARING');
  assert.equal(afterPaid.paymentStatus, 'CONFIRMED');

  // CANCELLATION_REQUESTED does NOT set cancelledAt
  const afterCancelReq = mergeBrendiOrder(
    afterPaid,
    { ...base, orderStatus: 'CANCELLATION_REQUESTED', rawOrderStatus: 'CANCELLATION_REQUESTED', paymentStatus: 'CONFIRMED', paymentStage: 'CAPTURED', lastEventVersion: 3 },
    '2026-12-20T12:02:00.000Z'
  ).doc;
  assert.equal(afterCancelReq.orderStatus, 'CANCELLATION_REQUESTED');
  assert.equal(afterCancelReq.cancelledAt, undefined);

  // Branch A: rejected/continued -> DELIVERED on newer event
  const afterContinued = mergeBrendiOrder(
    afterCancelReq,
    { ...base, orderStatus: 'DELIVERED', rawOrderStatus: 'DELIVERED', paymentStatus: 'CONFIRMED', paymentStage: 'CAPTURED', lastEventVersion: 4 },
    '2026-12-20T12:10:00.000Z'
  ).doc;
  assert.equal(afterContinued.orderStatus, 'DELIVERED');
  assert.equal(afterContinued.cancellationOutcome, 'rejected_or_continued');
  assert.ok(afterContinued.cancellationResolvedAt);

  // Branch B: confirmed cancellation -> CANCELLED (terminal)
  const afterCancelled = mergeBrendiOrder(
    afterCancelReq,
    { ...base, orderStatus: 'CANCELLED', rawOrderStatus: 'CANCELLED', paymentStatus: 'CONFIRMED', paymentStage: 'CAPTURED', lastEventVersion: 4 },
    '2026-12-20T12:05:00.000Z'
  ).doc;
  assert.equal(afterCancelled.orderStatus, 'CANCELLED');
  assert.equal(afterCancelled.cancellationOutcome, 'confirmed');
  assert.ok(afterCancelled.cancelledAt);

  // Newer non-cancelled event cannot revert terminal CANCELLED
  const afterRevertAttempt = mergeBrendiOrder(
    afterCancelled,
    { ...base, orderStatus: 'CONCLUDED', rawOrderStatus: 'CONCLUDED', paymentStatus: 'CONFIRMED', paymentStage: 'CAPTURED', lastEventVersion: 5 },
    '2026-12-20T12:08:00.000Z'
  ).doc;
  assert.equal(afterRevertAttempt.orderStatus, 'CANCELLED');
});

// ============================================================================
// 5. STRICT paidAt VALIDATION & PAYMENT / SETTLEMENT INDEPENDENCE
// ============================================================================

test('Strict paidAt validation rejects garbage, ancient, and future dates, and never overrides non-settled statuses or pending > 0', () => {
  const nowMs = Date.parse('2026-12-22T12:00:00.000Z');
  assert.equal(isValidConfirmedTimestamp('2026-12-22T11:55:00.000Z', nowMs), true);
  assert.equal(isValidConfirmedTimestamp('sim', nowMs), false);
  assert.equal(isValidConfirmedTimestamp('true', nowMs), false);
  assert.equal(isValidConfirmedTimestamp('1', nowMs), false);
  assert.equal(isValidConfirmedTimestamp('2019-12-31T23:59:59.000Z', nowMs), false);
  assert.equal(isValidConfirmedTimestamp('2026-12-22T14:00:00.000Z', nowMs), false);

  for (const status of ['AUTHORIZED', 'PENDING', 'AWAITING_PAYMENT', 'UNPAID', 'PROCESSING', 'FAILED', 'REFUNDED', 'VOIDED', 'CANCELLED']) {
    const payload = {
      order: {
        payments: [{ method: 'CREDIT', type: 'ONLINE', status, value: 50, paidAt: '2026-12-22T11:55:00.000Z' }],
      },
    };
    const info = resolvePaymentInfo(payload, extractPayments(payload), 50, nowMs);
    assert.notEqual(info.paymentStatus, 'CONFIRMED', `${status} + paidAt must NEVER become CONFIRMED`);
  }

  // Valid paidAt with pending > 0 must NOT become CONFIRMED
  const pendingPayload = {
    order: {
      payments: [{ method: 'PIX', type: 'ONLINE', value: 50, pending: 20, prepaid: 30, paidAt: '2026-12-22T11:55:00.000Z' }],
    },
  };
  const pendingInfo = resolvePaymentInfo(pendingPayload, extractPayments(pendingPayload), 50, nowMs);
  assert.equal(pendingInfo.paymentStatus, 'PARTIALLY_CONFIRMED');

  // Garbage paidAt without status must stay INSUFFICIENT_DATA
  const garbagePayload = {
    order: {
      payments: [{ method: 'CREDIT', type: 'ONLINE', value: 50, paidAt: 'invalid-date' }],
    },
  };
  const garbageInfo = resolvePaymentInfo(garbagePayload, extractPayments(garbagePayload), 50, nowMs);
  assert.equal(garbageInfo.paymentStatus, 'INSUFFICIENT_DATA');
});

test('Payment statuses distinguish AUTHORIZED, CONFIRMED, PARTIALLY_CONFIRMED, OFFLINE, total <= 0, and settlementStatus', () => {
  const nowMs = Date.parse('2026-12-22T12:00:00.000Z');

  // AUTHORIZED alone
  const authPayload = { order: { payments: [{ method: 'CREDIT', type: 'ONLINE', status: 'AUTHORIZED', value: 60 }] } };
  const authInfo = resolvePaymentInfo(authPayload, extractPayments(authPayload), 60, nowMs);
  assert.equal(authInfo.paymentStatus, 'AWAITING_CONFIRMATION');
  assert.equal(authInfo.paymentStage, 'AUTHORIZED');

  // CAPTURED full total -> CONFIRMED, while settlementStatus remains UNKNOWN
  const capPayload = { order: { payments: [{ method: 'CREDIT', type: 'ONLINE', status: 'CAPTURED', value: 60 }] } };
  const capInfo = resolvePaymentInfo(capPayload, extractPayments(capPayload), 60, nowMs);
  assert.equal(capInfo.paymentStatus, 'CONFIRMED');
  assert.equal(capInfo.paymentStage, 'CAPTURED');
  assert.equal(capInfo.settlementStatus, 'UNKNOWN');

  // Explicit payout/settlement object
  const payoutPayload = {
    order: {
      payments: [{ method: 'CREDIT', type: 'ONLINE', status: 'SETTLED', value: 60 }],
      settlement: { status: 'SETTLED_TO_STORE' },
    },
  };
  assert.equal(resolvePaymentInfo(payoutPayload, extractPayments(payoutPayload), 60, nowMs).settlementStatus, 'SETTLED_TO_STORE');

  // OFFLINE / CASH with no confirmation or pendency -> INSUFFICIENT_DATA
  const cashPayload = { order: { payments: [{ method: 'CASH', type: 'OFFLINE', value: 60 }] } };
  const cashInfo = resolvePaymentInfo(cashPayload, extractPayments(cashPayload), 60, nowMs);
  assert.equal(cashInfo.paymentStatus, 'INSUFFICIENT_DATA');
  assert.equal(cashInfo.paymentStage, 'UNKNOWN');

  // total <= 0 never falsely CONFIRMED
  const zeroPayload = { order: { payments: [{ method: 'PIX', type: 'ONLINE', status: 'CAPTURED', value: 0 }] } };
  assert.notEqual(resolvePaymentInfo(zeroPayload, extractPayments(zeroPayload), 0, nowMs).paymentStatus, 'CONFIRMED');
});

// ============================================================================
// 6. ITEMS EXTRACTION, MONEY PARSING, RECONCILIATION & QUALITY
// ============================================================================

test('Extracts items from table/comanda/bill, handles addons, zero-price courtesy, and {value, currency} objects', () => {
  assert.equal(parseMoneyValue({ value: 45.9, currency: 'BRL' }), 45.9);
  assert.equal(parseMoneyValue({ orderAmount: { value: '1.234,56', currency: 'BRL' } }), 1234.56);

  const tablePayload = {
    table: {
      items: [
        {
          id: 't1',
          name: 'Burger Casa',
          quantity: 1,
          unitPrice: { value: 30, currency: 'BRL' },
          totalPrice: { value: 38, currency: 'BRL' },
          options: [{ id: 'a1', name: 'Bacon Extra', quantity: 2, unitPrice: { value: 4, currency: 'BRL' } }],
        },
        {
          id: 't2',
          name: 'Molho Cortesia',
          quantity: 1,
          unitPrice: 0,
          totalPrice: 0,
        },
      ],
    },
    order: { total: { orderAmount: { value: 38, currency: 'BRL' } } },
  };
  const items = extractItems(tablePayload);
  assert.equal(items.length, 2);
  assert.equal(items[0].addons?.length, 1);
  assert.equal(items[0].addonsIncludedInTotal, true);
  assert.equal(items[1].unitPrice, 0);
  assert.equal(evaluateItemsQuality(items).hasInvalidValues, false);
  assert.deepEqual(extractTotalWithSource(tablePayload, items), { total: 38, source: 'explicit' });

  assert.equal(extractItems({ comanda: { items: [{ name: 'Chopp', qty: 2, price: 12 }] } }).length, 1);
  assert.equal(extractItems({ bill: { items: [{ name: 'Batata', qty: 1, price: 18 }] } }).length, 1);
  assert.equal(extractSubtotal({ order: { total: { subTotal: { value: 38, currency: 'BRL' } } } }, items), 38);
});

test('reconcileOrderTotal avoids double-counting addons, duplicated fees, store-side deductions, and mirrored discounts', () => {
  // Addons excluded from item.totalPrice
  const r1 = reconcileOrderTotal({
    total: 48,
    items: [
      {
        id: '1',
        name: 'Burger',
        quantity: 1,
        unitPrice: 30,
        totalPrice: 30,
        addonsIncludedInTotal: false,
        addons: [{ name: 'Cheddar', quantity: 1, unitPrice: 8, totalPrice: 8 }],
      },
    ],
    fees: [
      { type: 'deliveryFee', amount: 10, sourceType: 'real' },
      { type: 'deliveryFee', amount: 10, sourceType: 'real' }, // duplicate
      { type: 'marketplaceFee', amount: 15, sourceType: 'real' }, // store-side deduction
    ],
    deliveryFee: 10,
  });
  assert.equal(r1.reconciled, true);
  assert.equal(r1.bestExpected, 48);

  // Discount + coupon mirrored (10 total discount, not 20)
  const rMirrored = reconcileOrderTotal({
    total: 40,
    items: [{ id: '1', name: 'Combo', quantity: 1, unitPrice: 50, totalPrice: 50 }],
    discountAmount: 10,
    couponAmount: 10,
  });
  assert.equal(rMirrored.reconciled, true);

  // Discount + coupon distinct/additive (5 + 10 = 15)
  const rAdditive = reconcileOrderTotal({
    total: 35,
    items: [{ id: '1', name: 'Combo', quantity: 1, unitPrice: 50, totalPrice: 50 }],
    discountAmount: 5,
    couponAmount: 10,
  });
  assert.equal(rAdditive.reconciled, true);
});

test('Merge protects intact items/total from degraded payloads while allowing legitimate newer qty updates', () => {
  const existing = {
    id: 'ord_q',
    orderId: 'ord_q',
    createdAt: '2026-12-20T12:00:00.000Z',
    channel: 'Brendi Delivery',
    merchantId: 'store-uuid-12345',
    items: [
      {
        id: 'p1',
        name: 'X-Bacon Especial',
        quantity: 2,
        unitPrice: 30,
        totalPrice: 60,
        addons: [{ id: 'ad1', name: 'Ovo', quantity: 1, unitPrice: 4, totalPrice: 4 }],
        addonsIncludedInTotal: false,
      },
    ],
    total: 64,
    status: 'CONFIRMED' as const,
    orderStatus: 'CONFIRMED' as const,
    paymentStatus: 'INSUFFICIENT_DATA' as const,
    paymentStage: 'UNKNOWN' as const,
    settlementStatus: 'UNKNOWN' as const,
    lastEventVersion: 1,
  };

  // Degraded payload (empty items, zero total)
  const afterEmpty = mergeBrendiOrder(
    existing,
    {
      ...existing,
      items: [],
      total: 0,
      totalSource: 'missing',
      rawOrderStatus: 'CONFIRMED',
      orderingBasis: 'event_version',
      lastEventVersion: 2,
      userId: 'tenant_1',
      receivedAt: '2026-12-20T12:01:00.000Z',
      updatedAt: '2026-12-20T12:01:00.000Z',
    },
    '2026-12-20T12:01:00.000Z'
  ).doc;
  assert.equal(afterEmpty.items.length, 1);
  assert.equal(afterEmpty.total, 64);

  // Degraded payload (generic name, lost ID/addons)
  const afterDegraded = mergeBrendiOrder(
    existing,
    {
      ...existing,
      items: [{ name: 'Produto', quantity: 1, unitPrice: 64, totalPrice: 64 }],
      total: 64,
      totalSource: 'explicit',
      rawOrderStatus: 'CONFIRMED',
      orderingBasis: 'event_version',
      lastEventVersion: 2,
      userId: 'tenant_1',
      receivedAt: '2026-12-20T12:01:00.000Z',
      updatedAt: '2026-12-20T12:01:00.000Z',
    },
    '2026-12-20T12:01:00.000Z'
  ).doc;
  assert.equal(afterDegraded.items[0].name, 'X-Bacon Especial');
  assert.equal(afterDegraded.items[0].addons.length, 1);

  // Legitimate newer update changing quantity (structurally intact, keeps IDs & addons)
  const afterQtyChange = mergeBrendiOrder(
    existing,
    {
      ...existing,
      items: [
        {
          id: 'p1',
          name: 'X-Bacon Especial',
          quantity: 1,
          unitPrice: 30,
          totalPrice: 30,
          addons: [{ id: 'ad1', name: 'Ovo', quantity: 1, unitPrice: 4, totalPrice: 4 }],
          addonsIncludedInTotal: false,
        },
      ],
      total: 34,
      totalSource: 'explicit',
      rawOrderStatus: 'CONFIRMED',
      orderingBasis: 'event_version',
      lastEventVersion: 2,
      userId: 'tenant_1',
      receivedAt: '2026-12-20T12:02:00.000Z',
      updatedAt: '2026-12-20T12:02:00.000Z',
    },
    '2026-12-20T12:02:00.000Z'
  ).doc;
  assert.equal(afterQtyChange.items[0].quantity, 1);
  assert.equal(afterQtyChange.total, 34);
  assert.equal(afterQtyChange.previousTotal, 64);
});

// ============================================================================
// 7. EVENT FRESHNESS & CONSERVATIVE ORDERING
// ============================================================================

test('Event freshness ignores order.createdAt and handles stale & received_at_conservative safely', () => {
  const nowMs = Date.parse('2026-12-22T12:00:00.000Z');
  const onlyCreatedAt = extractEventFreshness({ order: { createdAt: '2026-12-20T10:00:00.000Z' } }, nowMs);
  assert.equal(onlyCreatedAt.eventTimestamp, undefined);
  assert.equal(onlyCreatedAt.orderingBasis, 'received_at_conservative');

  assert.deepEqual(
    compareEventFreshness(
      { lastEventVersion: 5, lastEventAt: '2026-12-20T10:00:00.000Z' },
      { lastEventVersion: 4, lastEventAt: '2026-12-20T12:00:00.000Z' }
    ),
    { relation: 'stale', basis: 'event_version' }
  );

  // Stale event fills only missing auxiliary field while protecting status/items/total
  const staleRes = mergeBrendiOrder(
    {
      id: 'ord_s',
      orderId: 'ord_s',
      createdAt: '2026-12-20T12:00:00.000Z',
      channel: 'Brendi Delivery',
      merchantId: 'store-uuid-12345',
      items: [{ id: '1', name: 'Burger', quantity: 1, unitPrice: 30, totalPrice: 30 }],
      total: 30,
      status: 'DELIVERED',
      orderStatus: 'DELIVERED',
      paymentStatus: 'CONFIRMED',
      paymentStage: 'CAPTURED',
      settlementStatus: 'UNKNOWN',
      lastEventVersion: 5,
    },
    {
      id: 'ord_s',
      orderId: 'ord_s',
      displayId: '#42',
      createdAt: '2026-12-20T12:00:00.000Z',
      channel: 'Brendi Delivery',
      merchantId: 'store-uuid-12345',
      items: [],
      total: 0,
      orderStatus: 'CREATED',
      rawOrderStatus: 'CREATED',
      paymentStatus: 'INSUFFICIENT_DATA',
      paymentStage: 'UNKNOWN',
      settlementStatus: 'UNKNOWN',
      orderingBasis: 'event_version',
      lastEventVersion: 2,
      userId: 'tenant_1',
      receivedAt: '2026-12-20T12:05:00.000Z',
      updatedAt: '2026-12-20T12:05:00.000Z',
    },
    '2026-12-20T12:05:00.000Z'
  );
  assert.equal(staleRes.staleIgnored, true);
  assert.equal(staleRes.doc.orderStatus, 'DELIVERED');
  assert.equal(staleRes.doc.paymentStatus, 'CONFIRMED');
  assert.equal(staleRes.doc.items.length, 1);
  assert.equal(staleRes.doc.total, 30);
  assert.equal(staleRes.doc.displayId, '#42');
  assert.equal(staleRes.doc.ignoredStaleEventCount, 1);
});

// ============================================================================
// 8. INTEGRATIONS CONNECTION TEST FALSE-POSITIVE FIX
// ============================================================================

test('pages/Integrations.tsx handleTestConnection no longer reports false positives on error or offline', () => {
  const code = fs.readFileSync(path.join(process.cwd(), 'pages/Integrations.tsx'), 'utf8');
  assert.doesNotMatch(code, /Credenciais formatadas corretamente\. Salve para registrar no sistema\./);
  assert.doesNotMatch(code, /Credenciais formatadas com sucesso! Salve para concluir a ativação\./);
  assert.match(code, /não valida assinatura POST nem credenciais OAuth/);
  assert.match(code, /O endpoint do webhook respondeu com erro/);
});
