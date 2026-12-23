import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {
  PLAN_CATALOG,
  SlidingWindowRateLimiter,
  computeEffectiveSubscriptionState,
  isOriginAllowed,
  isSimulationEndpointAllowed,
  isValidBrendiOrderUrl,
  processVerifiedStoneWebhookEvent,
  resolveSafeAppOrigin,
  validateChatInput,
  validatePlanAndCycle,
  decideBrendiWebhookAuth,
  isFetchedOrderMatch,
  verifyBrendiWebhookSecret,
  verifyStoneEventWithPagarmeApi,
  verifyStoneSignatureOrSecret,
} from '../api/security';
import {
  runLegacyTenantMigration,
  type MigrationFirestoreLike,
} from '../scripts/migrateLegacyTenantData';

const ROOT = process.cwd();
const readRepoFile = (relPath: string): string =>
  fs.readFileSync(path.join(ROOT, relPath), 'utf8');

// ============================================================================
// Helper: In-memory Firestore transaction mock for webhook idempotency tests
// ============================================================================
function createInMemoryTxDb(initial: Record<string, Record<string, any>>) {
  const store = new Map<string, Record<string, any>>();
  const versions = new Map<string, number>();

  for (const [col, docs] of Object.entries(initial)) {
    for (const [id, data] of Object.entries(docs)) {
      const key = `${col}/${id}`;
      store.set(key, { ...data });
      versions.set(key, 1);
    }
  }

  return {
    store,
    collection(colName: string) {
      return {
        doc(id: string) {
          return { __path: `${colName}/${id}` };
        },
      };
    },
    async runTransaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      const MAX_ATTEMPTS = 8;
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const readVersions = new Map<string, number>();
        const staged = new Map<string, Record<string, any>>();
        const tx = {
          async get(ref: { __path: string }) {
            // Yield microtask to allow genuine concurrent interleaving in Promise.all tests
            await Promise.resolve();
            if (!readVersions.has(ref.__path)) {
              readVersions.set(ref.__path, versions.get(ref.__path) ?? 0);
            }
            const val = staged.get(ref.__path) ?? store.get(ref.__path);
            return {
              exists: val !== undefined,
              data: () => (val ? { ...val } : undefined),
            };
          },
          set(ref: { __path: string }, data: Record<string, any>, options?: { merge?: boolean }) {
            const current = staged.get(ref.__path) ?? store.get(ref.__path) ?? {};
            staged.set(ref.__path, options?.merge ? { ...current, ...data } : { ...data });
          },
        };

        const result = await fn(tx);
        await Promise.resolve();

        // Check optimistic concurrency conflict against any document read in this attempt
        let conflicted = false;
        for (const [pathKey, seenVersion] of readVersions.entries()) {
          if ((versions.get(pathKey) ?? 0) !== seenVersion) {
            conflicted = true;
            break;
          }
        }
        if (conflicted) {
          continue;
        }

        for (const [k, v] of staged.entries()) {
          store.set(k, v);
          versions.set(k, (versions.get(k) ?? 0) + 1);
        }
        return result;
      }
      throw new Error('TX_CONTENTION_ABORTED');
    },
  };
}

// ============================================================================
// 1. PROFILE / SUBSCRIPTION ESCALATION & EXPIRATION PROTECTION
// ============================================================================
test('AuthContext: filterSafeProfileUpdates allows safe fields and blocks privilege/subscription tampering', async () => {
  const { filterSafeProfileUpdates } = await import('../context/AuthContext');

  const safe = filterSafeProfileUpdates({
    defaultStoreName: '  Burger Blindado  ',
    onboardingComplete: true,
  });
  assert.deepEqual(safe, {
    defaultStoreName: 'Burger Blindado',
    onboardingComplete: true,
  });

  const forbiddenFields = [
    { plan: 'pro' },
    { status: 'active' },
    { role: 'admin' },
    { trialEnd: '2099-01-01T00:00:00.000Z' },
    { planExpiry: '2099-01-01T00:00:00.000Z' },
    { maxStores: 999 },
    { serverCreatedAt: '2099-01-01T00:00:00.000Z' },
  ];

  for (const payload of forbiddenFields) {
    assert.throws(
      () => filterSafeProfileUpdates(payload),
      /Alteração não permitida/,
      `Should reject mutation of ${Object.keys(payload)[0]}`
    );
  }
});

test('Subscription expiration: rejects expired trials, forged far-future trialEnd, and active plans missing/past planExpiry', () => {
  const now = Date.parse('2026-06-15T12:00:00.000Z');

  // Expired trial
  assert.deepEqual(
    computeEffectiveSubscriptionState(
      {
        role: 'client',
        plan: 'starter',
        status: 'trial',
        trialEnd: '2026-06-01T00:00:00.000Z',
      },
      now
    ),
    { isAdmin: false, effectiveStatus: 'expired', isAccessActive: false }
  );

  // Tampered trialEnd in year 2099 is capped at serverCreatedAt + 14 days
  assert.deepEqual(
    computeEffectiveSubscriptionState(
      {
        role: 'client',
        plan: 'starter',
        status: 'trial',
        trialEnd: '2099-12-31T00:00:00.000Z',
        serverCreatedAt: '2026-05-01T00:00:00.000Z',
      },
      now
    ),
    { isAdmin: false, effectiveStatus: 'expired', isAccessActive: false }
  );

  // Active status without valid planExpiry fails closed
  assert.deepEqual(
    computeEffectiveSubscriptionState(
      {
        role: 'client',
        plan: 'pro',
        status: 'active',
        planExpiry: '',
      },
      now
    ),
    { isAdmin: false, effectiveStatus: 'expired', isAccessActive: false }
  );

  // Active status with past planExpiry fails closed
  assert.deepEqual(
    computeEffectiveSubscriptionState(
      {
        role: 'client',
        plan: 'pro',
        status: 'active',
        planExpiry: '2026-06-10T00:00:00.000Z',
      },
      now
    ),
    { isAdmin: false, effectiveStatus: 'expired', isAccessActive: false }
  );

  // Valid future planExpiry grants access
  assert.deepEqual(
    computeEffectiveSubscriptionState(
      {
        role: 'client',
        plan: 'growth',
        status: 'active',
        planExpiry: '2026-07-15T12:00:00.000Z',
      },
      now
    ),
    { isAdmin: false, effectiveStatus: 'active', isAccessActive: true }
  );
});

test('Firestore Rules: enforces verified admin email token, serverCreatedAt, positive update allowlist, and locked root collections', () => {
  const rules = readRepoFile('firestore.rules');

  // Default deny catch-all
  assert.match(rules, /match \/\{document=\*\*\}[\s\S]*allow read, write: if false;/);

  // Admin email bootstrap uses request.auth.token.email (never incoming().email)
  assert.match(rules, /request\.auth\.token\.email\.lower\(\) == 'espacocarreiro@gmail\.com'/);
  assert.doesNotMatch(rules, /incoming\(\)\.email\.lower\(\) == 'espacocarreiro@gmail\.com'/);

  // Client create locks role/plan/status/maxStores/serverCreatedAt
  assert.match(rules, /incoming\(\)\.role == 'client'/);
  assert.match(rules, /incoming\(\)\.plan == 'starter'/);
  assert.match(rules, /incoming\(\)\.status == 'trial'/);
  assert.match(rules, /incoming\(\)\.maxStores == 1/);
  assert.match(rules, /incoming\(\)\.serverCreatedAt == request\.time/);

  // Client update locks sensitive fields via unchangedOrAbsent and restricts keys via affectedKeys().hasOnly(...)
  for (const protectedField of [
    'role',
    'plan',
    'status',
    'trialStart',
    'trialEnd',
    'planExpiry',
    'maxStores',
    'serverCreatedAt',
    'paymentProvider',
    'lastPaymentId',
    'subscriptionId',
    'isSimulated',
  ]) {
    assert.ok(
      rules.includes(`unchangedOrAbsent('${protectedField}')`),
      `Missing unchangedOrAbsent('${protectedField}') in firestore.rules`
    );
  }
  assert.match(rules, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(/);

  // Root legacy collections cannot be created or updated by clients
  assert.match(rules, /match \/brendi_orders\/\{orderId\}[\s\S]*allow create, update: if false;/);
  assert.match(rules, /match \/sales_data\/\{saleId\}[\s\S]*allow create, update: if false;/);

  // Server-only collections deny all client access
  assert.match(rules, /match \/processed_webhooks\/\{eventId\}[\s\S]*allow read, write: if false;/);
  assert.match(rules, /match \/payment_sessions\/\{sessionId\}[\s\S]*allow read, write: if false;/);
});

// ============================================================================
// 2. CLIENT PAYMENT FLOWS (NO SIMULATION BYPASS OR FREE RENEWAL)
// ============================================================================
test('Client subscription flows: removes client-side activation bypasses and enforces verified server flow', () => {
  const appTsx = readRepoFile('App.tsx');
  const plansTsx = readRepoFile('pages/PlansPricing.tsx');
  const blockTsx = readRepoFile('components/SubscriptionBlockScreen.tsx');

  // Removed simulation bypasses
  assert.doesNotMatch(appTsx, /handleConfirmSimulatedPayment/);
  assert.doesNotMatch(appTsx, /showSimulatedModal/);
  assert.doesNotMatch(appTsx, /setShowSimulatedModal/);

  // ?payment_status=success must verify with /api/subscription-status + refreshProfile()
  assert.match(appTsx, /\/api\/subscription-status/);
  assert.match(appTsx, /refreshProfile/);

  // Expired renewal must redirect via /api/create-payment and never call updateProfile({ plan/status })
  assert.match(appTsx, /\/api\/create-payment/);
  assert.doesNotMatch(appTsx, /updateProfile\(\{\s*plan:/);

  // PlansPricing sends Firebase Bearer token and omits spoofable body userId/email
  assert.match(plansTsx, /Authorization.*Bearer/);
  assert.doesNotMatch(plansTsx, /body:\s*JSON\.stringify\(\{[\s\S]*userId:/);

  // Block screen does not fake local success state
  assert.doesNotMatch(blockTsx, /setSuccess\(true\)/);
});

// ============================================================================
// 3. MULTI-TENANT ISOLATION & SAFE LEGACY MIGRATION
// ============================================================================
test('Tenant isolation: salesDataService, AppContext, and BrendiRealtimeTab isolate queries by userId', () => {
  const salesService = readRepoFile('services/salesDataService.ts');
  const appContext = readRepoFile('context/AppContext.tsx');
  const brendiTab = readRepoFile('components/BrendiRealtimeTab.tsx');

  // salesDataService never writes to root sales_data
  assert.doesNotMatch(salesService, /doc\(db,\s*['"]sales_data['"]/);

  const brendiOrdersService = readRepoFile('services/brendiOrdersService.ts');

  // Legacy root fallbacks always include where('userId', '==', ...)
  assert.match(salesService, /where\('userId',\s*'==',\s*userId\)/);
  assert.match(brendiOrdersService, /where\('userId',\s*'==',\s*userId\)/);
  assert.match(brendiOrdersService, /String\(rawDoc\.data\.userId\)\s*!==\s*userId/);
  assert.doesNotMatch(appContext, /collection\(db,\s*['"]brendi_orders['"]\)/);
  assert.doesNotMatch(brendiTab, /collection\(db,\s*['"]brendi_orders['"]\)/);
});

test('Legacy migration utility: supports idempotent dryRun & apply without deleting source docs or guessing orphan tenants', async () => {
  const writes: Array<{ path: string; data: any; options: any }> = [];
  const rootCollections: Record<string, Array<{ id: string; data: Record<string, any> }>> = {
    brendi_orders: [
      { id: 'ord_1', data: { orderId: '1', total: 49.9, userId: 'user_abc123' } },
      { id: 'ord_orphan', data: { orderId: '2', total: 20.0 } },
    ],
    sales_data: [
      { id: 'sale_1', data: { month: '2026-09', totalAmount: 100, userId: 'user_abc123' } },
      { id: 'sale_bad_uid', data: { month: '2026-09', totalAmount: 50, userId: '../evil' } },
    ],
  };

  const existingUsers = new Set(['user_abc123']);
  const targetDocs = new Set<string>();

  const mockDb: MigrationFirestoreLike = {
    collection(name: string) {
      return {
        async get() {
          const list = rootCollections[name] || [];
          return {
            docs: list.map((item) => ({
              id: item.id,
              data: () => item.data,
            })),
          };
        },
        doc(userId: string) {
          return {
            async get() {
              return { exists: name === 'users' && existingUsers.has(userId) };
            },
            collection(subName: string) {
              return {
                doc(docId: string) {
                  const fullPath = `users/${userId}/${subName}/${docId}`;
                  return {
                    async get() {
                      return { exists: targetDocs.has(fullPath) };
                    },
                    async set(data: Record<string, any>, options?: { merge?: boolean }) {
                      targetDocs.add(fullPath);
                      writes.push({ path: fullPath, data, options });
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };

  // Dry run (default): zero writes, reports 2 valid and 2 orphaned
  const drySummary = await runLegacyTenantMigration(mockDb);
  assert.equal(drySummary.dryRun, true);
  assert.equal(writes.length, 0);
  assert.deepEqual(drySummary.migrated, { brendi_orders: 1, sales_data: 1 });
  assert.equal(drySummary.skippedOrphaned, 2);
  assert.equal(drySummary.orphanedRecords.length, 2);

  // Apply run: copies only valid records with merge:true, preserves source collections
  const applySummary = await runLegacyTenantMigration(mockDb, { dryRun: false });
  assert.equal(applySummary.dryRun, false);
  assert.equal(writes.length, 2);
  assert.equal(writes[0].path, 'users/user_abc123/brendi_orders/ord_1');
  assert.deepEqual(writes[0].options, { merge: true });
  assert.equal(writes[1].path, 'users/user_abc123/sales_data/sale_1');
  assert.equal(rootCollections.brendi_orders.length, 2);
  assert.equal(rootCollections.sales_data.length, 2);
});

// ============================================================================
// 4. BACKEND SECURITY, PAYMENTS, WEBHOOKS, SSRF, CORS & SECRET HYGIENE
// ============================================================================
test('Plan validation & pricing catalog: rejects unknown plans/cycles and matches UI catalog prices', () => {
  assert.equal(PLAN_CATALOG.starter.monthlyPriceCents, 4990);
  assert.equal(PLAN_CATALOG.growth.monthlyPriceCents, 7990);
  assert.equal(PLAN_CATALOG.pro.monthlyPriceCents, 12990);

  const valid = validatePlanAndCycle('growth', 'yearly');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.priceCents, 79900);
    assert.equal(valid.entry.maxStores, 5);
  }

  assert.equal(validatePlanAndCycle('enterprise', 'monthly').ok, false);
  assert.equal(validatePlanAndCycle('admin', 'monthly').ok, false);
  assert.equal(validatePlanAndCycle('starter', 'weekly').ok, false);
});

test('Stone webhook authentication: verifies HMAC-SHA256 / secret headers and Pagar.me V5 API cross-check', async () => {
  const secret = 'stone_wh_test_secret_123';
  const payload = JSON.stringify({ id: 'evt_1', type: 'subscription.paid', data: { id: 'sub_1' } });
  const validSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  assert.equal(
    verifyStoneSignatureOrSecret({
      headers: { 'x-pagarme-signature': `sha256=${validSig}` },
      rawBody: payload,
      webhookSecret: secret,
    }),
    true
  );

  // Tampered payload rejected
  assert.equal(
    verifyStoneSignatureOrSecret({
      headers: { 'x-pagarme-signature': `sha256=${validSig}` },
      rawBody: payload.replace('sub_1', 'sub_hacked'),
      webhookSecret: secret,
    }),
    false
  );

  // Remote Pagar.me API fallback verification
  const confirmed = await verifyStoneEventWithPagarmeApi({
    event: { id: 'evt_2', type: 'subscription.paid', data: { id: 'sub_abc' } },
    stoneSecretKey: 'sk_test_123',
    fetchImpl: (async () =>
      ({
        ok: true,
        json: async () => ({
          id: 'sub_abc',
          status: 'active',
          metadata: { userId: 'uid_1', plan: 'pro', billingCycle: 'monthly' },
        }),
      }) as any),
  });
  assert.equal(confirmed.ok, true);

  // Remote API returning unpaid status rejected
  const unpaid = await verifyStoneEventWithPagarmeApi({
    event: { id: 'evt_3', type: 'subscription.paid', data: { id: 'sub_unpaid' } },
    stoneSecretKey: 'sk_test_123',
    fetchImpl: (async () =>
      ({
        ok: true,
        json: async () => ({ id: 'sub_unpaid', status: 'pending' }),
      }) as any),
  });
  assert.equal(unpaid.ok, false);
});

test('Stone webhook idempotency: invoice.paid + subscription.paid for same charge and concurrent webhooks never double-extend', async () => {
  const db = createInMemoryTxDb({
    users: {
      user_123: {
        userId: 'user_123',
        email: 'loja@teste.com',
        role: 'client',
        plan: 'starter',
        status: 'trial',
      },
    },
    payment_sessions: {
      sub_999: {
        subscriptionId: 'sub_999',
        userId: 'user_123',
        plan: 'growth',
        billingCycle: 'monthly',
        amountCents: 7990,
        status: 'pending',
      },
    },
  });

  const fixedNow = new Date('2026-07-01T00:00:00.000Z');
  const invoicePaidEvent = {
    id: 'evt_invoice_paid_001',
    type: 'invoice.paid',
    data: {
      id: 'inv_001',
      paid_amount: 7990,
      charge: { id: 'ch_001', paid_amount: 7990 },
      subscription: { id: 'sub_999', metadata: { userId: 'user_123', plan: 'growth', billingCycle: 'monthly' } },
      cycle: { id: 'cyc_001', start_at: '2026-07-01T00:00:00.000Z' },
      metadata: { userId: 'user_123', plan: 'growth', billingCycle: 'monthly' },
    },
  };

  const subscriptionPaidEvent = {
    id: 'evt_subscription_paid_002',
    type: 'subscription.paid',
    data: {
      id: 'sub_999',
      paid_amount: 7990,
      latest_invoice: { id: 'inv_001', charge: { id: 'ch_001' } },
      current_cycle: { id: 'cyc_001', start_at: '2026-07-01T00:00:00.000Z' },
      metadata: { userId: 'user_123', plan: 'growth', billingCycle: 'monthly' },
    },
  };

  // 1) Simultaneous concurrent webhooks for the same charge (invoice.paid + subscription.paid)
  const [resA, resB] = await Promise.all([
    processVerifiedStoneWebhookEvent({
      db,
      event: invoicePaidEvent,
      authoritativeData: invoicePaidEvent.data,
      requireSessionMatch: true,
      now: fixedNow,
    }),
    processVerifiedStoneWebhookEvent({
      db,
      event: subscriptionPaidEvent,
      authoritativeData: subscriptionPaidEvent.data,
      requireSessionMatch: true,
      now: fixedNow,
    }),
  ]);

  const statuses = [resA.status, resB.status].sort();
  assert.deepEqual(statuses, ['activated', 'deduplicated']);
  assert.equal(db.store.get('users/user_123')?.planExpiry, '2026-07-31T00:00:00.000Z');
  assert.equal(db.store.get('users/user_123')?.status, 'active');

  // 2) Replay exact same webhook event -> deduplicated, expiry unchanged
  const replay = await processVerifiedStoneWebhookEvent({
    db,
    event: invoicePaidEvent,
    authoritativeData: invoicePaidEvent.data,
    requireSessionMatch: true,
    now: fixedNow,
  });
  assert.equal(replay.status, 'deduplicated');
  assert.equal(db.store.get('users/user_123')?.planExpiry, '2026-07-31T00:00:00.000Z');
});

test('Stone payment verification: rejects wrong amount, missing session, forged event.data.metadata, and pending events', async () => {
  const db = createInMemoryTxDb({
    users: {
      user_real: {
        userId: 'user_real',
        email: 'real@teste.com',
        role: 'client',
        plan: 'starter',
        status: 'trial',
      },
      user_attacker: {
        userId: 'user_attacker',
        email: 'attacker@teste.com',
        role: 'client',
        plan: 'starter',
        status: 'trial',
      },
    },
    payment_sessions: {
      sub_valid: {
        subscriptionId: 'sub_valid',
        userId: 'user_real',
        plan: 'pro',
        billingCycle: 'monthly',
        amountCents: 12990,
        status: 'pending',
      },
    },
  });

  const now = new Date('2026-07-01T00:00:00.000Z');

  // 1) Wrong paid amount (e.g. R$ 10,00 instead of R$ 129,90) must not activate plan
  await assert.rejects(
    () =>
      processVerifiedStoneWebhookEvent({
        db,
        event: { id: 'evt_bad_amt', type: 'invoice.paid', data: { id: 'inv_bad' } },
        authoritativeData: {
          id: 'inv_bad',
          status: 'paid',
          paid_amount: 1000,
          subscription: { id: 'sub_valid', metadata: { userId: 'user_real', plan: 'pro', billingCycle: 'monthly' } },
        },
        requireSessionMatch: true,
        now,
      }),
    /AMOUNT_MISMATCH/
  );
  assert.equal(db.store.get('users/user_real')?.status, 'trial');

  // 2) Missing payment_sessions entry must not activate in remote verification mode
  await assert.rejects(
    () =>
      processVerifiedStoneWebhookEvent({
        db,
        event: {
          id: 'evt_no_session',
          type: 'invoice.paid',
          data: { id: 'inv_no_sess', metadata: { userId: 'user_attacker', plan: 'pro', billingCycle: 'monthly' } },
        },
        authoritativeData: {
          id: 'inv_no_sess',
          status: 'paid',
          paid_amount: 12990,
          subscription: { id: 'sub_unknown', metadata: { userId: 'user_real', plan: 'pro', billingCycle: 'monthly' } },
        },
        requireSessionMatch: true,
        now,
      }),
    /PAYMENT_SESSION_NOT_FOUND/
  );

  // 3) Forged event.data.metadata cannot hijack activation when authoritativeData lacks metadata or mismatches session
  await assert.rejects(
    () =>
      processVerifiedStoneWebhookEvent({
        db,
        event: {
          id: 'evt_hijack',
          type: 'invoice.paid',
          data: {
            id: 'inv_hijack',
            metadata: { userId: 'user_attacker', plan: 'pro', billingCycle: 'monthly' },
          },
        },
        authoritativeData: {
          id: 'inv_hijack',
          status: 'paid',
          paid_amount: 12990,
          subscription: { id: 'sub_valid', metadata: { userId: 'user_attacker', plan: 'pro', billingCycle: 'monthly' } },
        },
        requireSessionMatch: true,
        now,
      }),
    /PAYMENT_SESSION_MISMATCH/
  );
  assert.equal(db.store.get('users/user_attacker')?.status, 'trial');

  // 4) Pending events or pending statuses must never activate
  const pendingByType = await processVerifiedStoneWebhookEvent({
    db,
    event: { id: 'evt_pend_1', type: 'charge.pending', data: { id: 'ch_p1', subscription: { id: 'sub_valid' } } },
    now,
  });
  assert.equal(pendingByType.status, 'ignored_pending');

  const pendingByStatus = await processVerifiedStoneWebhookEvent({
    db,
    event: { id: 'evt_pend_2', type: 'invoice.paid', data: { id: 'inv_p2', status: 'waiting_payment' } },
    authoritativeData: { id: 'inv_p2', status: 'waiting_payment', subscription: { id: 'sub_valid' } },
    requireSessionMatch: true,
    now,
  });
  assert.equal(pendingByStatus.status, 'ignored_pending');
  assert.equal(db.store.get('users/user_real')?.status, 'trial');
});

test('Stone subscription lifecycle: scheduled cancel preserves paid period, refund/chargeback revoke, payment_failed honors grace window, and legit renewal restores', async () => {
  const db = createInMemoryTxDb({
    users: {
      user_life: {
        userId: 'user_life',
        email: 'life@teste.com',
        role: 'client',
        plan: 'pro',
        status: 'active',
        planExpiry: '2026-07-31T00:00:00.000Z',
        maxStores: 999,
      },
    },
    payment_sessions: {
      sub_life: {
        subscriptionId: 'sub_life',
        userId: 'user_life',
        plan: 'pro',
        billingCycle: 'monthly',
        amountCents: 12990,
        status: 'paid',
      },
      sub_renewal: {
        subscriptionId: 'sub_renewal',
        userId: 'user_life',
        plan: 'pro',
        billingCycle: 'monthly',
        amountCents: 12990,
        status: 'pending',
      },
    },
  });

  // 1) Scheduled cancellation on 2026-07-10 preserves remaining paid period until 2026-07-31
  const cancelRes = await processVerifiedStoneWebhookEvent({
    db,
    event: { id: 'evt_cancel_1', type: 'subscription.canceled', data: { id: 'sub_life' } },
    authoritativeData: {
      id: 'sub_life',
      status: 'canceled',
      canceled_at: '2026-07-10T10:00:00.000Z',
      metadata: { userId: 'user_life' },
    },
    now: new Date('2026-07-10T10:00:00.000Z'),
  });
  assert.equal(cancelRes.status, 'canceled_scheduled');
  let userDoc = db.store.get('users/user_life')!;
  assert.equal(userDoc.status, 'active');
  assert.equal(userDoc.cancelAtPeriodEnd, true);
  assert.equal(computeEffectiveSubscriptionState(userDoc, Date.parse('2026-07-20T00:00:00.000Z')).isAccessActive, true);
  assert.equal(computeEffectiveSubscriptionState(userDoc, Date.parse('2026-08-01T00:00:00.000Z')).isAccessActive, false);

  // 2) Payment failure during paid period or within 3-day grace window does NOT prematurely suspend
  const failDuringPaid = await processVerifiedStoneWebhookEvent({
    db,
    event: { id: 'evt_fail_1', type: 'invoice.payment_failed', data: { id: 'inv_fail_1' } },
    authoritativeData: {
      id: 'inv_fail_1',
      status: 'failed',
      subscription: { id: 'sub_life', metadata: { userId: 'user_life' } },
    },
    graceDays: 3,
    now: new Date('2026-07-29T00:00:00.000Z'),
  });
  assert.equal(failDuringPaid.status, 'past_due');
  userDoc = db.store.get('users/user_life')!;
  assert.equal(userDoc.status, 'active');
  // Still accessible during grace window (Aug 2 <= Jul 31 + 3d)
  assert.equal(computeEffectiveSubscriptionState(userDoc, Date.parse('2026-08-02T00:00:00.000Z')).isAccessActive, true);
  // Blocked once grace window passes (Aug 4 > Jul 31 + 3d)
  assert.equal(computeEffectiveSubscriptionState(userDoc, Date.parse('2026-08-04T00:00:00.000Z')).isAccessActive, false);

  // Payment failure AFTER grace window expires status
  const failAfterGrace = await processVerifiedStoneWebhookEvent({
    db,
    event: { id: 'evt_fail_2', type: 'invoice.payment_failed', data: { id: 'inv_fail_2' } },
    authoritativeData: {
      id: 'inv_fail_2',
      status: 'failed',
      subscription: { id: 'sub_life', metadata: { userId: 'user_life' } },
    },
    graceDays: 3,
    now: new Date('2026-08-05T00:00:00.000Z'),
  });
  assert.equal(failAfterGrace.status, 'expired');
  assert.equal(db.store.get('users/user_life')?.status, 'expired');

  // 3) Confirmed refund immediately revokes access
  db.store.set('users/user_life', {
    ...db.store.get('users/user_life'),
    status: 'active',
    planExpiry: '2026-08-30T00:00:00.000Z',
  });
  const refundRes = await processVerifiedStoneWebhookEvent({
    db,
    event: { id: 'evt_refund_1', type: 'charge.refunded', data: { id: 'ch_ref_1' } },
    authoritativeData: {
      id: 'ch_ref_1',
      status: 'refunded',
      refunded_amount: 12990,
      metadata: { userId: 'user_life' },
    },
    now: new Date('2026-08-10T00:00:00.000Z'),
  });
  assert.equal(refundRes.status, 'suspended');
  assert.equal(refundRes.reason, 'refund');
  assert.equal(db.store.get('users/user_life')?.status, 'cancelled');
  assert.equal(computeEffectiveSubscriptionState(db.store.get('users/user_life')!, Date.parse('2026-08-10T01:00:00.000Z')).isAccessActive, false);

  // 4) Confirmed chargeback revokes access and legitimate new renewal restores subscription
  const chargebackRes = await processVerifiedStoneWebhookEvent({
    db,
    event: { id: 'evt_cb_1', type: 'charge.chargedback', data: { id: 'ch_cb_1' } },
    authoritativeData: {
      id: 'ch_cb_1',
      status: 'chargedback',
      metadata: { userId: 'user_life' },
    },
    now: new Date('2026-08-11T00:00:00.000Z'),
  });
  assert.equal(chargebackRes.status, 'suspended');
  assert.equal(chargebackRes.reason, 'chargeback');

  const renewalRes = await processVerifiedStoneWebhookEvent({
    db,
    event: { id: 'evt_renew_ok', type: 'invoice.paid', data: { id: 'inv_renew_1' } },
    authoritativeData: {
      id: 'inv_renew_1',
      status: 'paid',
      paid_amount: 12990,
      charge: { id: 'ch_renew_1', paid_amount: 12990 },
      subscription: { id: 'sub_renewal', metadata: { userId: 'user_life', plan: 'pro', billingCycle: 'monthly' } },
    },
    requireSessionMatch: true,
    now: new Date('2026-08-12T00:00:00.000Z'),
  });
  assert.equal(renewalRes.status, 'activated');
  userDoc = db.store.get('users/user_life')!;
  assert.equal(userDoc.status, 'active');
  assert.equal(userDoc.paymentStatus, 'paid');
  assert.equal(userDoc.suspendedReason, null);
  assert.equal(computeEffectiveSubscriptionState(userDoc, Date.parse('2026-08-13T00:00:00.000Z')).isAccessActive, true);
});

test('Brendi webhook & SSRF guard: fail-closed secret verification and HTTPS *.brendi.com.br allowlist', () => {
  assert.equal(verifyBrendiWebhookSecret('secret123', ''), false);
  assert.equal(verifyBrendiWebhookSecret('', 'secret123'), false);
  assert.equal(verifyBrendiWebhookSecret('secret123', 'wrong'), false);
  assert.equal(verifyBrendiWebhookSecret('secret123', 'secret123'), true);

  assert.equal(isValidBrendiOrderUrl('https://api.brendi.com.br/v1/orders/123'), true);
  assert.equal(isValidBrendiOrderUrl('https://orders.brendi.com.br/abc'), true);
  assert.equal(isValidBrendiOrderUrl('http://api.brendi.com.br/v1/orders/123'), false);
  assert.equal(isValidBrendiOrderUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isValidBrendiOrderUrl('https://evil.com/api.brendi.com.br'), false);
  assert.equal(isValidBrendiOrderUrl('https://user:pass@api.brendi.com.br/x'), false);
});

test('CORS, rate limiting, chat validation, and simulation environment guard', () => {
  // CORS
  assert.equal(
    isOriginAllowed('https://evil-attacker.com', 'app-cardapioblindado.vercel.app', { NODE_ENV: 'production' }),
    false
  );
  assert.equal(
    isOriginAllowed('https://app-cardapioblindado.vercel.app', 'app-cardapioblindado.vercel.app', {
      NODE_ENV: 'production',
    }),
    true
  );
  assert.equal(
    resolveSafeAppOrigin('https://evil.com', 'app-cardapioblindado.vercel.app', 'https', { NODE_ENV: 'production' }),
    'https://app-cardapioblindado.vercel.app'
  );

  // Rate limiter
  const limiter = new SlidingWindowRateLimiter(2, 10_000);
  assert.equal(limiter.consume('u1', 1000).allowed, true);
  assert.equal(limiter.consume('u1', 2000).allowed, true);
  const blocked = limiter.consume('u1', 3000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);

  // Chat validation
  assert.equal(validateChatInput({}).ok, false);
  assert.equal(validateChatInput({ fullPrompt: 'x'.repeat(30001) }).ok, false);
  assert.equal(validateChatInput({ fullPrompt: 'Oi Xande', systemInstruction: 123 }).ok, false);
  assert.equal(validateChatInput({ fullPrompt: 'Como melhorar meu CMV?' }).ok, true);

  // Simulation endpoint guard
  assert.equal(isSimulationEndpointAllowed({ NODE_ENV: 'production', ENABLE_PAYMENT_SIMULATION: 'true' }), false);
  assert.equal(isSimulationEndpointAllowed({ VERCEL_ENV: 'production', ENABLE_PAYMENT_SIMULATION: 'true' }), false);
  assert.equal(isSimulationEndpointAllowed({ NODE_ENV: 'development' }), false);
  assert.equal(isSimulationEndpointAllowed({ NODE_ENV: 'development', ENABLE_PAYMENT_SIMULATION: 'true' }), true);
});

test('Express HTTP routes: enforce 401 auth, 403 CORS/origin, and webhook fail-closed protections', async () => {
  process.env.VERCEL = '1'; // Avoid starting Vite/port 3000 during unit tests
  const { app } = await import('../api/index');

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // Health check works
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);

    // Untrusted Origin rejected on /api/*
    const corsRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://malicious.example.com' },
    });
    assert.equal(corsRes.status, 403);

    // Protected endpoints fail closed with 401 when unauthenticated
    for (const [method, endpoint, body] of [
      ['POST', '/api/chat', { fullPrompt: 'oi' }],
      ['POST', '/api/create-payment', { plan: 'starter', billingCycle: 'monthly' }],
      ['GET', '/api/subscription-status', undefined],
      ['POST', '/api/simulate-payment-success', { userId: 'u1', plan: 'pro' }],
    ] as const) {
      const r = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(r.status, 401, `${method} ${endpoint} should return 401 without Bearer token`);
    }

    // Stone webhook rejects unauthenticated calls
    const prevWebhookSecret = process.env.STONE_WEBHOOK_SECRET;
    process.env.STONE_WEBHOOK_SECRET = 'test_stone_secret';
    try {
      const whRes = await fetch(`${baseUrl}/api/stone-webhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 'evt_forged', type: 'subscription.paid' }),
      });
      assert.equal(whRes.status, 401);
    } finally {
      if (prevWebhookSecret === undefined) delete process.env.STONE_WEBHOOK_SECRET;
      else process.env.STONE_WEBHOOK_SECRET = prevWebhookSecret;
    }
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});

test('Secret hygiene, Vite define cleanup & authenticated Xande callers: zero client key exposure', () => {
  const apiIndex = readRepoFile('api/index.ts');
  const brendiWebhook = readRepoFile('api/brendi-webhook.ts');
  const integrations = readRepoFile('pages/Integrations.tsx');
  const viteConfig = readRepoFile('vite.config.ts');

  // Never log GEMINI_API_KEY prefixes
  assert.doesNotMatch(apiIndex, /apiKey\.substring/);
  assert.doesNotMatch(apiIndex, /GEMINI_API_KEY.*slice/);

  // Never expose GEMINI_API_KEY / API_KEY in Vite define
  assert.doesNotMatch(viteConfig, /GEMINI_API_KEY/);
  assert.doesNotMatch(viteConfig, /process\.env\.API_KEY/);

  // Never bundle default webhook secret or accept ?userId= override
  assert.doesNotMatch(brendiWebhook, /DEFAULT_WEBHOOK_SECRET/);
  assert.doesNotMatch(brendiWebhook, /brendi_lucrofacil_2026_secret/);
  assert.doesNotMatch(brendiWebhook, /req\.query\?\.userId/);
  assert.doesNotMatch(integrations, /ADMIN_DEFAULT_WEBHOOK_SECRET/);
  assert.doesNotMatch(integrations, /brendi_lucrofacil_2026_secret/);

  // All 4 Xande /api/chat callers send Authorization: Bearer and have zero direct @google/genai usage
  for (const callerPath of [
    'components/FloatingChat.tsx',
    'pages/SalesImport.tsx',
    'pages/SmartSimulator.tsx',
    'pages/ConsultingReport.tsx',
  ]) {
    const code = readRepoFile(callerPath);
    assert.match(code, /\/api\/chat/, `${callerPath} must call /api/chat`);
    assert.match(code, /Bearer \$\{idToken\}/, `${callerPath} must send Authorization: Bearer token`);
    assert.doesNotMatch(code, /@google\/genai/, `${callerPath} must not import @google/genai on client`);
  }
});


test('Brendi webhook auth decision: secret, verified orderURL, reject', () => {
  assert.equal(decideBrendiWebhookAuth('s3cret', 's3cret', false), 'secret');
  assert.equal(decideBrendiWebhookAuth('s3cret', 'wrong', true), 'reject');
  assert.equal(decideBrendiWebhookAuth('s3cret', '', true), 'verified_order_url');
  assert.equal(decideBrendiWebhookAuth('s3cret', '', false), 'reject');
  assert.equal(decideBrendiWebhookAuth('', '', false), 'reject');
});


test('Fetched order match: strict merchant and order id required', () => {
  assert.equal(isFetchedOrderMatch('loja-1', 'loja-1', 'ped-9', 'ped-9'), true);
  assert.equal(isFetchedOrderMatch('', 'loja-1', 'ped-9', 'ped-9'), false);
  assert.equal(isFetchedOrderMatch(null, 'loja-1', 'ped-9', 'ped-9'), false);
  assert.equal(isFetchedOrderMatch(undefined, 'loja-1', 'ped-9', 'ped-9'), false);
  assert.equal(isFetchedOrderMatch('outra-loja', 'loja-1', 'ped-9', 'ped-9'), false);
  assert.equal(isFetchedOrderMatch('loja-1', 'loja-1', '', 'ped-9'), false);
  assert.equal(isFetchedOrderMatch('loja-1', 'loja-1', null, 'ped-9'), false);
  assert.equal(isFetchedOrderMatch('loja-1', 'loja-1', undefined, 'ped-9'), false);
  assert.equal(isFetchedOrderMatch('loja-1', 'loja-1', 'ped-8', 'ped-9'), false);
});
