# Security Summary

This document summarizes the targeted security hardening applied to **Cardápio Blindado (Lucro Fácil)** across Firestore rules, backend APIs, payment/webhook flows, and multi-tenant data isolation—while preserving all official pricing calculations, existing stores, and historical user records.

## 1. Account, Role, and Subscription Protection
- **Firestore User Profile Hardening (`firestore.rules`)**:
  - Added a default-deny catch-all rule (`match /{document=**}`).
  - Replaced email field checks on user creation with verified Firebase Auth token claims (`request.auth.token.email`), blocking self-assignment of administrator roles.
  - Restricted client account creation to `role: 'client'`, `plan: 'starter'`, `status: 'trial'`, `maxStores: 1`, and server-enforced creation time (`serverCreatedAt == request.time`).
  - Locked all privilege, trial, subscription, and payment-control fields on client updates (`unchangedOrAbsent(...)`) and enforced a positive field allowlist (`affectedKeys().hasOnly(['defaultStoreName', 'onboardingComplete', 'integrations', 'updatedAt'])`).
  - Locked internal server collections (`processed_webhooks` and `payment_sessions`) against any client read or write.
- **Client Profile & Expiration Checks (`context/AuthContext.tsx`)**:
  - Restricted `updateProfile` to `defaultStoreName` and `onboardingComplete`, rejecting any attempt to mutate subscription or role fields from client code.
  - Added server-timestamped creation tracking (`serverCreatedAt`), server-authoritative profile refresh (`getDocFromServer`), and effective expiration checks for both trial periods (capped by `serverCreatedAt + 14 days`) and paid subscriptions (`planExpiry`).

## 2. Removal of Client-Side Payment & Renewal Bypasses
- **No Unverified Checkout Activation (`App.tsx`, `components/SubscriptionBlockScreen.tsx`, `pages/PlansPricing.tsx`)**:
  - Removed the client-side simulated checkout modal and confirmation handler (`handleConfirmSimulatedPayment`) and ignored legacy `?simulated_checkout=true` query parameters.
  - Replaced free client-side renewal (`handleRenew` calling `updateProfile`) with authenticated checkout creation via `POST /api/create-payment`.
  - Updated `?payment_status=success` handling so the client verifies real activation through `GET /api/subscription-status` and `refreshProfile()` before unlocking or displaying activation confirmation.
  - Updated checkout requests in `pages/PlansPricing.tsx` to send a Firebase ID token (`Authorization: Bearer ...`) without trusting client-supplied `userId` or `email` fields.

## 3. Multi-Tenant Isolation & Safe Legacy Migration
- **Tenant-Scoped Subcollections (`firestore.rules`, `services/salesDataService.ts`, `context/AppContext.tsx`, `components/BrendiRealtimeTab.tsx`)**:
  - Stopped writing new sales or order records into global root `/sales_data` or `/brendi_orders` collections; all new writes go strictly to `/users/{userId}/sales_data` and `/users/{userId}/brendi_orders`.
  - Scoped all legacy root read/delete fallbacks with `where('userId', '==', ...)` and locked root `/brendi_orders` and `/sales_data` rules against client creation or updates (`allow create, update: if false`).
  - Added rules for `/users/{userId}/brendi_reports/{reportId}` so report imports remain isolated per tenant.
- **Dry-Run Legacy Migration Utility (`scripts/migrateLegacyTenantData.ts`)**:
  - Added an idempotent migration script defaulting to `dryRun: true` that inspects root `/brendi_orders` and `/sales_data`, copies valid tenant-owned documents into `/users/{userId}/...` only when explicitly run with `--apply`, preserves all source documents, and reports orphaned documents lacking a valid `userId` for manual review.

## 4. Backend Auth, Payments, Webhooks, CORS, Rate Limiting & Secret Hygiene
- **Firebase Admin Authentication & Server-Side Access (`api/firebaseAdmin.ts`, `api/index.ts`, `api/security.ts`)**:
  - Verified Firebase ID tokens server-side across `/api/chat`, `/api/create-payment`, `/api/subscription-status`, and `/api/simulate-payment-success`.
  - Derived `userId` and `email` exclusively from verified tokens rather than request bodies.
  - Attached `Authorization: Bearer <idToken>` headers to all client `/api/chat` callers (`components/FloatingChat.tsx`, `pages/SalesImport.tsx`, `pages/SmartSimulator.tsx`, `pages/ConsultingReport.tsx`).
- **Stone / Pagar.me Checkout & Webhook Verification (`api/index.ts`, `api/security.ts`)**:
  - Enforced strict plan and billing cycle allowlist validation (`starter`, `growth`, `pro`; `monthly`, `yearly`) aligned with the UI catalog prices (`R$ 49,90`, `R$ 79,90`, `R$ 129,90`), rejecting unknown values instead of silently falling back.
  - Failed closed when `STONE_SECRET_KEY` is missing and verified Stone webhooks via HMAC-SHA256 / shared secret (`STONE_WEBHOOK_SECRET`) or remote Pagar.me V5 API cross-check before applying updates.
  - Processed paid events inside a Firestore transaction with `processed_webhooks/{eventId}` deduplication so replayed webhooks never double-extend `planExpiry`.
  - Restricted `/api/simulate-payment-success` to authenticated administrators in non-production environments with explicit `ENABLE_PAYMENT_SIMULATION=true`.
- **Brendi Webhook & Secret Hygiene (`api/brendi-webhook.ts`, `pages/Integrations.tsx`, `api/index.ts`)**:
  - Removed hardcoded default webhook secrets from both backend and frontend bundles and removed the `?userId=` query override.
  - Fixed fail-closed secret verification so omitting the webhook secret header is always rejected.
  - Added an HTTPS `*.brendi.com.br` allowlist check on `orderURL` fetches to prevent unauthorized outbound requests.
  - Enforced an origin allowlist for CORS (removing wildcard `*`), sliding-window rate limits, request payload bounds, and sanitized logs/error messages (removing the `GEMINI_API_KEY` prefix log).

---

## PoC Verification

All automated regression and security checks were executed and verified after the final code changes:

- **Command**: `npx tsx --test components/pricing/ifoodHits.test.ts components/pricing/contextualHelp.test.ts tests/security.test.ts`
  - **Result**: **30 passed, 0 failed** (17 existing iFood Hits & Contextual Help regression tests + 13 security tests).
- **Command / Tool**: `compile_applet` (`vite build`)
  - **Result**: Build succeeded.
- **Command / Tool**: `lint_applet` (`tsc --noEmit`)
  - **Result**: Completed with 0 TypeScript errors.

### Verified Security Behaviors in `tests/security.test.ts`
1. **Profile Self-Escalation Blocked**: `filterSafeProfileUpdates` accepts safe profile settings and throws on attempts to modify `plan`, `status`, `role`, `trialEnd`, `planExpiry`, `maxStores`, or `serverCreatedAt`.
2. **Expiration Enforcement**: `computeEffectiveSubscriptionState` blocks expired trials, caps forged future `trialEnd` dates at `serverCreatedAt + 14 days`, and blocks `active` plans missing a valid future `planExpiry`.
3. **Firestore Rules Integrity**: Verified default-deny catch-all, verified-token admin check, locked client creation fields with `request.time`, `unchangedOrAbsent` protection, positive update key allowlist, read/delete-only legacy root collections, and client-locked `processed_webhooks` / `payment_sessions`.
4. **Client Payment Flow Integrity**: Confirmed removal of simulated checkout activation and free client renewals, server verification on `?payment_status=success`, and Bearer authentication on checkout calls.
5. **Tenant Isolation & Migration Safety**: Confirmed tenant-scoped queries/writes across `salesDataService.ts`, `AppContext.tsx`, and `BrendiRealtimeTab.tsx`, plus idempotent dry-run/apply behavior of `runLegacyTenantMigration` without deleting source data or guessing orphaned tenants.
6. **HTTP Auth, CORS, Webhooks & Idempotency**: Exercised the Express server (`api/index.ts`) over HTTP to verify `403` on untrusted `Origin`, `401` on unauthenticated calls to protected routes (`/api/chat`, `/api/create-payment`, `/api/subscription-status`, `/api/simulate-payment-success`), `401` on unauthenticated Stone webhooks, HMAC-SHA256 & remote Pagar.me API confirmation, transactional replay deduplication, fail-closed Brendi webhook auth, HTTPS `*.brendi.com.br` URL allowlisting, rate limiting, and secret hygiene.
