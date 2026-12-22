import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  canLoadTenantStores,
  evaluateSubscriptionStateDetailed,
  formatSubscriptionDatePtBr,
  parseFlexibleSubscriptionDateMs,
  resolveEffectiveTrialEndMs,
  TRIAL_DURATION_MS,
} from '../utils/subscriptionDates';
import { computeEffectiveSubscriptionState } from '../api/security';
import {
  runLegacyTenantMigration,
  type MigrationFirestoreLike,
} from '../scripts/migrateLegacyTenantData';

const ROOT = process.cwd();
const readRepoFile = (relPath: string): string =>
  fs.readFileSync(path.join(ROOT, relPath), 'utf8');

// ============================================================================
// §2. DATE NORMALIZATION & CLIENT/BACKEND PARITY
// ============================================================================
test('Subscription dates: parses valid ISO, Firestore Timestamp, unambiguous numeric epochs, and DD/MM/YYYY identically', () => {
  // 1. ISO-8601 strings
  const expectedIsoMs = Date.parse('2026-07-15T12:00:00.000Z');
  assert.equal(parseFlexibleSubscriptionDateMs('2026-07-15T12:00:00.000Z'), expectedIsoMs);
  assert.equal(parseFlexibleSubscriptionDateMs('2026-07-15'), Date.UTC(2026, 6, 15, 0, 0, 0));
  assert.equal(
    parseFlexibleSubscriptionDateMs('2026-07-15T09:00:00-03:00'),
    Date.parse('2026-07-15T12:00:00.000Z')
  );

  // 2. Firestore Timestamp instances (.toMillis() / .toDate() / plain serialized)
  assert.equal(
    parseFlexibleSubscriptionDateMs({ toMillis: () => expectedIsoMs }),
    expectedIsoMs
  );
  assert.equal(
    parseFlexibleSubscriptionDateMs({ toDate: () => new Date(expectedIsoMs) }),
    expectedIsoMs
  );
  const sec = Math.floor(expectedIsoMs / 1000);
  assert.equal(
    parseFlexibleSubscriptionDateMs({ seconds: sec, nanoseconds: 0 }),
    sec * 1000
  );
  assert.equal(
    parseFlexibleSubscriptionDateMs({ _seconds: sec, _nanoseconds: 500_000_000 }),
    sec * 1000 + 500
  );

  // 3. Unambiguous numeric timestamps (10-digit seconds vs 13-digit ms)
  assert.equal(parseFlexibleSubscriptionDateMs(sec), sec * 1000);
  assert.equal(parseFlexibleSubscriptionDateMs(expectedIsoMs), expectedIsoMs);
  assert.equal(parseFlexibleSubscriptionDateMs(String(sec)), sec * 1000);
  assert.equal(parseFlexibleSubscriptionDateMs(String(expectedIsoMs)), expectedIsoMs);

  // 4. Unambiguous Brazilian DD/MM/YYYY
  assert.equal(
    parseFlexibleSubscriptionDateMs('15/07/2026'),
    Date.UTC(2026, 6, 15, 0, 0, 0)
  );
  assert.equal(
    parseFlexibleSubscriptionDateMs('15/07/2026 12:00:00'),
    Date.UTC(2026, 6, 15, 12, 0, 0)
  );

  // 5. Formatting helper
  assert.equal(formatSubscriptionDatePtBr('15/07/2026'), '15/07/2026');
  assert.equal(formatSubscriptionDatePtBr({ seconds: sec, nanoseconds: 0 }), '15/07/2026');
  assert.equal(formatSubscriptionDatePtBr('invalid-date', 'Data inválida'), 'Data inválida');
});

test('Subscription dates: rejects invalid calendar dates, ambiguous numbers, and malformed strings (never extends access)', () => {
  const invalidInputs: unknown[] = [
    '',
    '   ',
    null,
    undefined,
    false,
    [],
    {},
    'invalid-date',
    '31/02/2026', // Feb 31 does not exist
    '29/02/2025', // 2025 is not a leap year
    '15/13/2026', // month 13
    '99/99/9999',
    '2026-02-30', // ISO rollover attack
    '2026-13-01',
    0,
    -1000,
    12345, // ambiguous tiny number
    500_000_000_000, // ambiguous 12-digit number (neither valid 2001+ s nor 2001+ ms)
    '500000000000',
    NaN,
    Infinity,
    { seconds: 10, nanoseconds: 0 }, // implausible epoch 1970
  ];

  for (const input of invalidInputs) {
    assert.ok(
      Number.isNaN(parseFlexibleSubscriptionDateMs(input)),
      `Expected NaN for invalid/ambiguous input: ${JSON.stringify(input)}`
    );
  }
});

test('Client and backend subscription evaluators produce identical decisions across legacy and modern formats', async () => {
  const { computeEffectiveProfileState } = await import('../context/AuthContext');
  const nowMs = Date.parse('2026-06-15T12:00:00.000Z');

  const cases = [
    // Valid ISO active
    { role: 'client', plan: 'pro', status: 'active', planExpiry: '2026-07-01T00:00:00.000Z' },
    // Valid DD/MM/YYYY active
    { role: 'client', plan: 'starter', status: 'active', planExpiry: '30/06/2026' },
    // Expired DD/MM/YYYY active
    { role: 'client', plan: 'starter', status: 'active', planExpiry: '14/06/2026' },
    // Valid Firestore serialized Timestamp active
    {
      role: 'client',
      plan: 'growth',
      status: 'active',
      planExpiry: { _seconds: Math.floor(Date.parse('2026-07-10T00:00:00.000Z') / 1000), _nanoseconds: 0 },
    },
    // Active without planExpiry (must fail closed)
    { role: 'client', plan: 'pro', status: 'active', planExpiry: '' },
    // Active with invalid DD/MM/YYYY (31/02/2026 must fail closed)
    { role: 'client', plan: 'pro', status: 'active', planExpiry: '31/02/2026' },
    // Trial with valid DD/MM/YYYY trialEnd
    { role: 'client', plan: 'starter', status: 'trial', trialEnd: '25/06/2026' },
    // Trial missing both trialEnd and serverCreatedAt (must fail closed!)
    { role: 'client', plan: 'starter', status: 'trial', trialEnd: '' },
    // Trial with invalid trialEnd and no serverCreatedAt (must fail closed!)
    { role: 'client', plan: 'starter', status: 'trial', trialEnd: '31/02/2026' },
    // Trial with valid serverCreatedAt (within 14d) overrides missing trialEnd
    {
      role: 'client',
      plan: 'starter',
      status: 'trial',
      trialEnd: '',
      serverCreatedAt: { toMillis: () => Date.parse('2026-06-10T00:00:00.000Z') },
    },
    // Admin bootstrap
    { email: 'espacocarreiro@gmail.com', role: 'client', status: 'expired' },
  ];

  for (const c of cases) {
    const clientState = computeEffectiveProfileState(c as any, nowMs);
    const serverState = computeEffectiveSubscriptionState(c as any, nowMs);
    assert.deepEqual(
      clientState,
      serverState,
      `Client/backend mismatch for fixture: ${JSON.stringify(c)}`
    );
  }
});

// ============================================================================
// §3. AUTH FALLBACK HARDENING (FAIL-CLOSED + ERROR DISTINCTION + ADMIN SAFE)
// ============================================================================
test('Auth fallback: trial without valid dates fails closed and read errors do not unlock trial', async () => {
  const { resolveProfileAfterReadFailure, computeEffectiveProfileState } = await import('../context/AuthContext');
  const nowMs = Date.parse('2026-06-15T12:00:00.000Z');

  // 1. Trial without dates fails closed with explicit reason
  const missingTrialDetail = evaluateSubscriptionStateDetailed(
    { role: 'client', plan: 'starter', status: 'trial', trialEnd: '' },
    nowMs
  );
  assert.equal(missingTrialDetail.isAccessActive, false);
  assert.equal(missingTrialDetail.effectiveStatus, 'expired');
  assert.equal(missingTrialDetail.reason, 'trial_missing_or_invalid_date');
  assert.equal(
    computeEffectiveProfileState({ role: 'client', plan: 'starter', status: 'trial', trialEnd: '' }, nowMs)
      .isAccessActive,
    false
  );

  // 2. Network/read failure for regular client does NOT fabricate active trial
  const clientReadErr = resolveProfileAfterReadFailure({
    uid: 'user_999',
    email: 'restaurante@exemplo.com',
  });
  assert.equal(clientReadErr.profile, null);
  assert.equal(clientReadErr.profileStatus, 'error');
  assert.ok(clientReadErr.profileError && clientReadErr.profileError.length > 0);

  // 3. Bootstrapped admin remains protected on transient read failure
  const adminReadErr = resolveProfileAfterReadFailure({
    uid: 'admin_1',
    email: 'espacocarreiro@gmail.com',
  });
  assert.equal(adminReadErr.profileStatus, 'loaded');
  assert.equal(adminReadErr.profile?.role, 'admin');
  assert.equal(adminReadErr.profile?.status, 'active');

  // 4. App.tsx renders retry UI on profileStatus error/missing instead of "assinatura venceu"
  const appTsx = readRepoFile('App.tsx');
  assert.match(appTsx, /profileStatus === 'error' \|\| profileStatus === 'missing'/);
  assert.match(appTsx, /retryProfileLoad/);
  assert.match(appTsx, /Tentar Novamente/);

  // 5. AuthContext.tsx catch block never falls back to synthetic active trial
  const authTsx = readRepoFile('context/AuthContext.tsx');
  assert.match(authTsx, /catch\s*\(err\)\s*\{[\s\S]*resolveProfileAfterReadFailure/);
  assert.doesNotMatch(authTsx, /falling back to safe expired\/default state/);
});

// ============================================================================
// §4. LEGACY /users/{uid} MISSING INTERNAL userId COMPATIBILITY
// ============================================================================
test('Firestore rules & client backfill: legacy /users/{uid} without userId allows safe owner backfill without privilege escalation', async () => {
  const rules = readRepoFile('firestore.rules');
  const authTsx = readRepoFile('context/AuthContext.tsx');
  const integrationsTsx = readRepoFile('pages/Integrations.tsx');

  // Rules helper validates both normal docs (existing userId immutable) and legacy docs (missing, "", or null userId may backfill ONLY == userId)
  assert.match(rules, /function hasMissingOrEmptyUserId\(\)/);
  assert.match(rules, /existing\(\)\.userId == null/);
  assert.match(rules, /existing\(\)\.userId == ''/);
  assert.match(rules, /function preservesOrBackfillsOwnerUserId\(userId\)/);
  assert.match(rules, /!\('userId' in existing\(\)\)/);
  assert.match(rules, /isValidId\(incoming\(\)\.userId\) && incoming\(\)\.userId == userId/);
  assert.match(rules, /isSafeOwnerUserUpdate\(userId\)/);

  // Protected billing/privilege fields remain locked via unchangedOrAbsent
  for (const field of [
    'email',
    'role',
    'plan',
    'status',
    'trialStart',
    'trialEnd',
    'planExpiry',
    'maxStores',
    'serverCreatedAt',
    'paymentStatus',
    'graceUntil',
    'cancelAtPeriodEnd',
  ]) {
    assert.ok(rules.includes(`unchangedOrAbsent('${field}')`), `Expected unchangedOrAbsent('${field}')`);
  }

  // Client filterSafeProfileUpdates continues to reject arbitrary caller mutation of userId
  const { filterSafeProfileUpdates, isLegacyMissingOrEmptyUserId } = await import('../context/AuthContext');
  assert.throws(() => filterSafeProfileUpdates({ userId: 'attacker_uid' }), /Alteração não permitida/);

  // Empty, null, and undefined userId are all treated identically across AuthContext and Integrations
  assert.equal(isLegacyMissingOrEmptyUserId(undefined), true);
  assert.equal(isLegacyMissingOrEmptyUserId(null), true);
  assert.equal(isLegacyMissingOrEmptyUserId(''), true);
  assert.equal(isLegacyMissingOrEmptyUserId('uid_valido_123'), false);

  // AuthContext & Integrations track missing/empty/null userId and backfill only when appropriate
  assert.match(authTsx, /legacyMissingUserIdUidRef/);
  assert.match(authTsx, /isLegacyMissingOrEmptyUserId/);
  assert.match(integrationsTsx, /missingUserIdOnDoc/);
  assert.match(integrationsTsx, /data\.userId === undefined \|\| data\.userId === null || data\.userId === ''/);
});

// ============================================================================
// §5. NO FAKE/STATIC REFERENCE ORDERS OR MOCK FINANCIAL DATA AS REAL
// ============================================================================
test('Mock data cleanup: AppContext, ConsultingReport, MyPlan, and BrendiRealtimeTab do not inject static fake financial data', () => {
  const appContext = readRepoFile('context/AppContext.tsx');
  const consultingReport = readRepoFile('pages/ConsultingReport.tsx');
  const myPlan = readRepoFile('pages/MyPlan.tsx');
  const brendiTab = readRepoFile('components/BrendiRealtimeTab.tsx');

  // AppContext never imports or seeds BRENDI_SEPTEMBER_REALTIME_ORDERS or INITIAL_STATE fallback
  assert.doesNotMatch(appContext, /BRENDI_SEPTEMBER_REALTIME_ORDERS/);
  assert.doesNotMatch(appContext, /storeId === '1' \? INITIAL_STATE/);
  assert.doesNotMatch(appContext, /syncRealtimeRevenueAndOrders\s*\(/);

  // ConsultingReport does not fabricate 4 mock months when monthlyRevenue is empty
  assert.doesNotMatch(consultingReport, /generate last 4 mock logical months/);
  assert.doesNotMatch(consultingReport, /\['2026-01',\s*'2026-02',\s*'2026-03',\s*'2026-04'\]/);

  // MyPlan does not generate fictional tx-001/002/003 paid charges
  assert.doesNotMatch(myPlan, /tx-003/);
  assert.doesNotMatch(myPlan, /tx-001/);

  // BrendiRealtimeTab restricts test order simulation strictly to DEV and marks isTestOrder: true
  assert.match(brendiTab, /import\.meta\.env\.DEV/);
  assert.match(brendiTab, /isTestOrder:\s*true/);
});

// ============================================================================
// §6. LEGACY MIGRATION SCRIPT (ALL 7 SAFETY & RESILIENCE SCENARIOS)
// ============================================================================
test('Legacy migration: covers existing user, nonexistent user, invalid userId, orphan, idempotency, duplicate target, and mid-run resume', async () => {
  const existingUsers = new Set(['user_valid_1', 'user_valid_2']);
  const targetStore = new Map<string, Record<string, any>>();
  targetStore.set('users/user_valid_1/brendi_orders/ord_already_there', {
    id: 'ord_already_there',
    total: 99.9,
    source: 'webhook_realtime',
    userId: 'user_valid_1',
  });

  const rootCollections: Record<'brendi_orders' | 'sales_data', Array<{ id: string; data: Record<string, any> }>> = {
    brendi_orders: [
      // 1. Existing user
      { id: 'ord_valid', data: { total: 55.0, userId: 'user_valid_1', merchantId: 'm_1' } },
      // 2. Nonexistent user in /users (even with merchantId — must NOT infer owner!)
      { id: 'ord_missing_user', data: { total: 40.0, userId: 'user_deleted_999', merchantId: 'af48a2e0-7850-4d49-b2f2-c254c9b5880e' } },
      // 3. Invalid userId
      { id: 'ord_bad_uid', data: { total: 20.0, userId: '../evil' } },
      // 4. Orphan (missing userId, even with merchantId)
      { id: 'ord_orphan', data: { total: 15.0, merchantId: 'af48a2e0-7850-4d49-b2f2-c254c9b5880e' } },
      // 5. Duplicate doc already present in target subcollection
      { id: 'ord_already_there', data: { total: 10.0, userId: 'user_valid_1' } },
    ],
    sales_data: [
      // 6. Existing second user
      { id: 'sale_valid_2', data: { totalAmount: 120.0, userId: 'user_valid_2' } },
    ],
  };

  let writesCount = 0;
  let failOnWriteNumber: number | null = null;
  const logs: string[] = [];

  const mockDb: MigrationFirestoreLike = {
    collection(name: string) {
      return {
        async get() {
          const list = (rootCollections as Record<string, Array<{ id: string; data: Record<string, any> }>>)[name] || [];
          return {
            docs: list.map((item) => ({ id: item.id, data: () => item.data })),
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
                      return { exists: targetStore.has(fullPath) };
                    },
                    async set(data: Record<string, any>) {
                      writesCount++;
                      if (failOnWriteNumber !== null && writesCount === failOnWriteNumber) {
                        throw new Error('SIMULATED_NETWORK_INTERRUPTION');
                      }
                      targetStore.set(fullPath, data);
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

  // A. Default dryRun: zero writes, detects valid, duplicate, and all 3 orphan types
  const drySummary = await runLegacyTenantMigration(mockDb, {
    onLog: (m) => logs.push(m),
  });
  assert.equal(drySummary.dryRun, true);
  assert.equal(writesCount, 0);
  assert.deepEqual(drySummary.migrated, { brendi_orders: 1, sales_data: 1 });
  assert.deepEqual(drySummary.alreadyInTarget, { brendi_orders: 1, sales_data: 0 });
  assert.equal(drySummary.skippedOrphaned, 3);
  assert.equal(drySummary.orphanedRecords.find((r) => r.docId === 'ord_missing_user')?.reason, 'usuário inexistente em /users');
  assert.equal(drySummary.orphanedRecords.find((r) => r.docId === 'ord_bad_uid')?.reason, 'userId inválido');
  assert.equal(drySummary.orphanedRecords.find((r) => r.docId === 'ord_orphan')?.reason, 'userId ausente');
  assert.ok(logs.some((l) => l.includes('ord_missing_user')));

  // Duplicate in target must remain untouched (not overwritten)
  assert.equal(targetStore.get('users/user_valid_1/brendi_orders/ord_already_there')?.source, 'webhook_realtime');

  // B. Simulated mid-process interruption on 2nd write (after 1st write succeeds)
  failOnWriteNumber = 2;
  await assert.rejects(
    () => runLegacyTenantMigration(mockDb, { dryRun: false, onLog: () => {} }),
    /SIMULATED_NETWORK_INTERRUPTION/
  );
  // First write persisted, second failed before writing
  assert.equal(targetStore.has('users/user_valid_1/brendi_orders/ord_valid'), true);
  assert.equal(targetStore.has('users/user_valid_2/sales_data/sale_valid_2'), false);

  // C. Resume after interruption: skips already-written ord_valid & ord_already_there, completes sale_valid_2
  failOnWriteNumber = null;
  writesCount = 0;
  const resumeSummary = await runLegacyTenantMigration(mockDb, { dryRun: false, onLog: () => {} });
  assert.equal(writesCount, 1);
  assert.deepEqual(resumeSummary.migrated, { brendi_orders: 0, sales_data: 1 });
  assert.deepEqual(resumeSummary.alreadyInTarget, { brendi_orders: 2, sales_data: 0 });
  assert.equal(targetStore.has('users/user_valid_2/sales_data/sale_valid_2'), true);

  // D. Re-running migration again (full idempotency): 0 writes, 0 duplicates, root intact
  writesCount = 0;
  const rerunSummary = await runLegacyTenantMigration(mockDb, { dryRun: false, onLog: () => {} });
  assert.equal(writesCount, 0);
  assert.deepEqual(rerunSummary.migrated, { brendi_orders: 0, sales_data: 0 });
  assert.deepEqual(rerunSummary.alreadyInTarget, { brendi_orders: 2, sales_data: 1 });
  assert.equal(targetStore.get('users/user_valid_1/brendi_orders/ord_already_there')?.source, 'webhook_realtime');
  assert.equal(rootCollections.brendi_orders.length, 5);
  assert.equal(rootCollections.sales_data.length, 1);
});

// ============================================================================
// §7. AUDIT 09 RESIDUAL RISKS (R1 RULES LOGIC, R2 STORE GATE, R3 PROFILE, R5/R6 UI)
// ============================================================================
test('R1: Firestore backfill semantics distinguish absent, empty string, null, valid immutable, and cross-UID hijack', () => {
  // Pure model mirroring firestore.rules `hasMissingOrEmptyUserId` + `preservesOrBackfillsOwnerUserId` + allowlist
  const isValidId = (id: unknown): id is string =>
    typeof id === 'string' && id.length > 0 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);

  const simulateOwnerUserUpdate = (
    authUid: string,
    pathUserId: string,
    existing: Record<string, unknown>,
    incoming: Record<string, unknown>
  ): boolean => {
    if (authUid !== pathUserId) return false;

    const hasMissingOrEmpty =
      !('userId' in existing) || existing.userId === null || existing.userId === '';

    const preservesOrBackfills =
      (!hasMissingOrEmpty && 'userId' in incoming && incoming.userId === existing.userId) ||
      (hasMissingOrEmpty &&
        (!('userId' in incoming) ||
          ('userId' in existing && incoming.userId === existing.userId) ||
          (isValidId(incoming.userId) && incoming.userId === pathUserId)));

    if (!preservesOrBackfills) return false;

    const allowedKeys = new Set(
      hasMissingOrEmpty
        ? ['defaultStoreName', 'onboardingComplete', 'integrations', 'updatedAt', 'userId']
        : ['defaultStoreName', 'onboardingComplete', 'integrations', 'updatedAt']
    );

    const changedKeys = new Set<string>();
    for (const key of new Set([...Object.keys(existing), ...Object.keys(incoming)])) {
      if (existing[key] !== incoming[key] || (key in existing) !== (key in incoming)) {
        changedKeys.add(key);
      }
    }

    for (const k of changedKeys) {
      if (!allowedKeys.has(k)) return false;
    }

    return (
      !('userId' in incoming) ||
      ('userId' in existing && incoming.userId === existing.userId) ||
      (isValidId(incoming.userId) && incoming.userId === pathUserId)
    );
  };

  const uid = 'owner_uid_123';
  const baseValidDoc = { email: 'loja@teste.com', role: 'client', plan: 'starter', status: 'active' };

  // 1. Absent userId: allows backfill to own UID and unrelated safe update
  assert.equal(simulateOwnerUserUpdate(uid, uid, { ...baseValidDoc }, { ...baseValidDoc, userId: uid, defaultStoreName: 'Burger' }), true);
  assert.equal(simulateOwnerUserUpdate(uid, uid, { ...baseValidDoc }, { ...baseValidDoc, defaultStoreName: 'Burger' }), true);

  // 2. Empty string userId: allows backfill to own UID and allows safe update preserving ''
  assert.equal(simulateOwnerUserUpdate(uid, uid, { ...baseValidDoc, userId: '' }, { ...baseValidDoc, userId: uid, onboardingComplete: true }), true);
  assert.equal(simulateOwnerUserUpdate(uid, uid, { ...baseValidDoc, userId: '' }, { ...baseValidDoc, userId: '', defaultStoreName: 'Burger' }), true);
  // Blocks flipping '' -> null
  assert.equal(simulateOwnerUserUpdate(uid, uid, { ...baseValidDoc, userId: '' }, { ...baseValidDoc, userId: null }), false);

  // 3. Null userId: allows backfill to own UID and allows safe update preserving null
  assert.equal(simulateOwnerUserUpdate(uid, uid, { ...baseValidDoc, userId: null }, { ...baseValidDoc, userId: uid }), true);
  assert.equal(simulateOwnerUserUpdate(uid, uid, { ...baseValidDoc, userId: null }, { ...baseValidDoc, userId: null, onboardingComplete: true }), true);
  // Blocks flipping null -> ''
  assert.equal(simulateOwnerUserUpdate(uid, uid, { ...baseValidDoc, userId: null }, { ...baseValidDoc, userId: '' }), false);

  // 4. Blocks setting userId to another UID even when missing/empty/null
  assert.equal(simulateOwnerUserUpdate(uid, uid, { ...baseValidDoc }, { ...baseValidDoc, userId: 'other_uid' }), false);
  assert.equal(simulateOwnerUserUpdate(uid, uid, { ...baseValidDoc, userId: '' }, { ...baseValidDoc, userId: 'other_uid' }), false);
  assert.equal(simulateOwnerUserUpdate(uid, uid, { ...baseValidDoc, userId: null }, { ...baseValidDoc, userId: 'other_uid' }), false);

  // 5. Already valid userId remains strictly immutable and cannot be changed or escalated
  assert.equal(simulateOwnerUserUpdate(uid, uid, { ...baseValidDoc, userId: uid }, { ...baseValidDoc, userId: 'other_uid' }), false);
  assert.equal(simulateOwnerUserUpdate(uid, uid, { ...baseValidDoc, userId: uid }, { ...baseValidDoc, userId: '' }), false);
  assert.equal(simulateOwnerUserUpdate(uid, uid, { ...baseValidDoc, userId: uid }, { ...baseValidDoc, userId: uid, role: 'admin' }), false);
  assert.equal(simulateOwnerUserUpdate(uid, uid, { ...baseValidDoc, userId: uid }, { ...baseValidDoc, userId: uid, defaultStoreName: 'OK' }), true);
});

test('R2: App.tsx gates store loading until profile is loaded with active access and avoids duplicate loads', () => {
  const nowMs = Date.parse('2026-06-15T12:00:00.000Z');
  const activeProfile = {
    role: 'client',
    plan: 'starter',
    status: 'active',
    planExpiry: '2026-07-01T00:00:00.000Z',
  };
  const validTrialProfile = {
    role: 'client',
    plan: 'starter',
    status: 'trial',
    trialEnd: '2026-06-25T00:00:00.000Z',
  };
  const expiredProfile = {
    role: 'client',
    plan: 'starter',
    status: 'expired',
    planExpiry: '2026-06-01T00:00:00.000Z',
  };

  // Blocks while authLoading, unauthenticated, profile loading, error, missing, or expired
  assert.equal(canLoadTenantStores({ authLoading: true, hasUser: true, activeUserId: 'u1', profileStatus: 'loaded', profile: activeProfile, nowMs }), false);
  assert.equal(canLoadTenantStores({ authLoading: false, hasUser: false, activeUserId: 'u1', profileStatus: 'loaded', profile: activeProfile, nowMs }), false);
  assert.equal(canLoadTenantStores({ authLoading: false, hasUser: true, activeUserId: null, profileStatus: 'loaded', profile: activeProfile, nowMs }), false);
  assert.equal(canLoadTenantStores({ authLoading: false, hasUser: true, activeUserId: 'u1', profileStatus: 'loading', profile: null, nowMs }), false);
  assert.equal(canLoadTenantStores({ authLoading: false, hasUser: true, activeUserId: 'u1', profileStatus: 'error', profile: null, nowMs }), false);
  assert.equal(canLoadTenantStores({ authLoading: false, hasUser: true, activeUserId: 'u1', profileStatus: 'missing', profile: null, nowMs }), false);
  assert.equal(canLoadTenantStores({ authLoading: false, hasUser: true, activeUserId: 'u1', profileStatus: 'loaded', profile: expiredProfile, nowMs }), false);

  // Allows for loaded active/trial clients, emulated tenant when admin is authenticated, and bootstrapped admin
  assert.equal(canLoadTenantStores({ authLoading: false, hasUser: true, activeUserId: 'u1', profileStatus: 'loaded', profile: activeProfile, nowMs }), true);
  assert.equal(canLoadTenantStores({ authLoading: false, hasUser: true, activeUserId: 'u1', profileStatus: 'loaded', profile: validTrialProfile, nowMs }), true);
  assert.equal(canLoadTenantStores({ authLoading: false, hasUser: true, activeUserId: 'emulated_u2', userEmail: 'espacocarreiro@gmail.com', profileStatus: 'loaded', profile: { role: 'admin', status: 'active' }, nowMs }), true);
  assert.equal(canLoadTenantStores({ authLoading: false, hasUser: true, activeUserId: 'admin_1', userEmail: 'espacocarreiro@gmail.com', profileStatus: 'error', profile: null, nowMs }), true);

  // App.tsx effect uses canLoadStores, loadedStoresKeyRef, and resets stores on error/missing
  const appTsx = readRepoFile('App.tsx');
  assert.match(appTsx, /canLoadTenantStores\(/);
  assert.match(appTsx, /loadedStoresKeyRef/);
  assert.match(appTsx, /if \(!canLoadStores\)/);
  assert.match(appTsx, /\[activeUserId,\s*canLoadStores,\s*profileStatus\]/);
});

test('R3: Missing /users/{uid} does NOT auto-create trial on login/retry and signUp races are guarded', async () => {
  const { resolveProfileWhenMissing } = await import('../context/AuthContext');
  const authTsx = readRepoFile('context/AuthContext.tsx');

  // 1. Regular user with missing profile gets 'missing' and zero trial fabrication
  const missingClient = resolveProfileWhenMissing({
    uid: 'orphan_auth_uid',
    email: 'semperfil@exemplo.com',
  });
  assert.equal(missingClient.profile, null);
  assert.equal(missingClient.profileStatus, 'missing');
  assert.match(missingClient.profileError || '', /não foi encontrado/i);

  // 2. Bootstrapped admin remains protected even if doc is temporarily missing
  const missingAdmin = resolveProfileWhenMissing({
    uid: 'admin_uid',
    email: 'espacocarreiro@gmail.com',
  });
  assert.equal(missingAdmin.profileStatus, 'loaded');
  assert.equal(missingAdmin.profile?.role, 'admin');
  assert.equal(missingAdmin.profile?.status, 'active');

  // 3. loadUserProfile never calls setDoc; initial doc creation exists ONLY inside signUp with race guard
  const loadProfileStart = authTsx.indexOf('const loadUserProfile =');
  const refreshProfileStart = authTsx.indexOf('const refreshProfile =');
  assert.ok(loadProfileStart > 0 && refreshProfileStart > loadProfileStart);
  const loadProfileBody = authTsx.slice(loadProfileStart, refreshProfileStart);
  assert.doesNotMatch(loadProfileBody, /setDoc\s*\(/);
  assert.match(loadProfileBody, /resolveProfileWhenMissing/);
  assert.match(authTsx, /signUpInFlightRef/);
});

test('R5 & R6: Sidebar and TrialBlindagemWidget use official trial date resolver and hide widget for all paid/starter active accounts', () => {
  const nowMs = Date.parse('2026-06-15T12:00:00.000Z');
  const sidebarTsx = readRepoFile('components/Sidebar.tsx');
  const widgetTsx = readRepoFile('components/TrialBlindagemWidget.tsx');

  // R5: Sidebar no longer calls raw new Date(profile.trialEnd)
  assert.doesNotMatch(sidebarTsx, /new Date\(profile\.trialEnd\)/);
  assert.match(sidebarTsx, /resolveEffectiveTrialEndMs\(profile\)/);

  // Effective trial date helper handles DD/MM/YYYY and enforces serverCreatedAt + 14d cap
  const legacyEndMs = resolveEffectiveTrialEndMs({
    status: 'trial',
    trialEnd: '25/06/2026',
  });
  assert.equal(legacyEndMs, Date.UTC(2026, 5, 25, 0, 0, 0));

  const serverCreatedMs = nowMs - 2 * 24 * 60 * 60 * 1000;
  const tamperedCappedEndMs = resolveEffectiveTrialEndMs({
    status: 'trial',
    trialEnd: '2026-12-31T00:00:00.000Z',
    serverCreatedAt: { toMillis: () => serverCreatedMs },
  });
  assert.equal(tamperedCappedEndMs, serverCreatedMs + TRIAL_DURATION_MS);

  // R6: TrialBlindagemWidget hides for all active subscribers (including starter) and uses resolveEffectiveTrialEndMs
  assert.doesNotMatch(widgetTsx, /profile\?\.plan !== 'starter'/);
  assert.match(widgetTsx, /profile\.status === 'active'/);
  assert.match(widgetTsx, /profile\.status !== 'trial'/);
  assert.match(widgetTsx, /resolveEffectiveTrialEndMs\(profile\)/);
});
