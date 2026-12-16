/**
 * Utilitário compartilhado entre frontend e backend para normalização estrita
 * de datas de assinatura e período de teste (trial), evitando divergências de
 * timezone, rollovers inválidos e falsos positivos em `Date.parse()`.
 */

export type SubscriptionEffectiveStatus = 'active' | 'trial' | 'expired' | 'cancelled';

export type SubscriptionEvaluationReason =
  | 'admin'
  | 'status_cancelled'
  | 'status_expired'
  | 'trial_valid'
  | 'trial_expired'
  | 'trial_missing_or_invalid_date'
  | 'active_valid'
  | 'active_grace'
  | 'active_expired'
  | 'active_missing_expiry'
  | 'active_invalid_expiry'
  | 'unknown_status';

export interface SubscriptionEvaluationInput {
  role?: unknown;
  plan?: unknown;
  status?: unknown;
  trialEnd?: unknown;
  planExpiry?: unknown;
  paymentStatus?: unknown;
  graceUntil?: unknown;
  email?: unknown;
  serverCreatedAt?: unknown;
}

export interface DetailedSubscriptionState {
  isAdmin: boolean;
  effectiveStatus: SubscriptionEffectiveStatus;
  isAccessActive: boolean;
  reason: SubscriptionEvaluationReason;
}

export const DEFAULT_SUBSCRIPTION_ADMIN_EMAIL = 'espacocarreiro@gmail.com';
export const TRIAL_DURATION_MS = 14 * 24 * 60 * 60 * 1000;
export const MAX_GRACE_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

// Janela plausível para timestamps numéricos (2001-09-09 a 2286-11-20 em segundos; 2001-09-09 a 5138-11-16 em ms)
// Qualquer valor intermediário (ex.: 11-12 dígitos) ou muito pequeno é rejeitado por ambiguidade.
const MIN_EPOCH_SECONDS = 1_000_000_000;
const MAX_EPOCH_SECONDS = 9_999_999_999;
const MIN_EPOCH_MS = 1_000_000_000_000;
const MAX_EPOCH_MS = 99_999_999_999_999;

// Faixa plausível para objetos Timestamp serializados { seconds, nanoseconds } (2000-01-01 a 2100-01-01)
const MIN_FIRESTORE_SECONDS = 946_684_800;
const MAX_FIRESTORE_SECONDS = 4_102_444_800;

function parseUnambiguousNumericEpochMs(num: number): number {
  if (!Number.isFinite(num) || num <= 0) return NaN;
  if (num >= MIN_EPOCH_SECONDS && num <= MAX_EPOCH_SECONDS) {
    return Math.floor(num * 1000);
  }
  if (num >= MIN_EPOCH_MS && num <= MAX_EPOCH_MS) {
    return Math.floor(num);
  }
  return NaN;
}

function isValidUtcCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

/**
 * Converte valores heterogêneos de data de assinatura para timestamp UTC em milissegundos.
 * Formatos aceitos:
 * - ISO-8601 válido (com ou sem hora/offset, validando existência real no calendário)
 * - Objeto Firestore Timestamp (`.toMillis()`, `.toDate()`, ou `{ seconds, nanoseconds }` / `{ _seconds, _nanoseconds }`)
 * - Número (ou string numérica pura) apenas quando a unidade (segundos vs ms) é inequívoca
 * - Data histórica inequívoca no formato brasileiro `DD/MM/YYYY` (opcionalmente `HH:mm` ou `HH:mm:ss`)
 *
 * Retorna `NaN` para qualquer valor ausente, malformado, calendário inválido (ex.: 31/02) ou ambíguo.
 */
export function parseFlexibleSubscriptionDateMs(value: unknown): number {
  if (value === null || value === undefined || typeof value === 'boolean' || Array.isArray(value)) {
    return NaN;
  }

  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : NaN;
  }

  if (typeof value === 'number') {
    return parseUnambiguousNumericEpochMs(value);
  }

  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (typeof obj.toMillis === 'function') {
      try {
        const ms = (obj as { toMillis: () => unknown }).toMillis();
        return typeof ms === 'number' && Number.isFinite(ms) ? ms : NaN;
      } catch {
        return NaN;
      }
    }
    if (typeof obj.toDate === 'function') {
      try {
        const d = (obj as { toDate: () => unknown }).toDate();
        return d instanceof Date && Number.isFinite(d.getTime()) ? d.getTime() : NaN;
      } catch {
        return NaN;
      }
    }

    const hasSecondsKey = 'seconds' in obj || '_seconds' in obj;
    if (hasSecondsKey) {
      const rawSec = 'seconds' in obj ? obj.seconds : obj._seconds;
      const rawNs = 'nanoseconds' in obj ? obj.nanoseconds : ('_nanoseconds' in obj ? obj._nanoseconds : 0);
      if (
        typeof rawSec === 'number' &&
        Number.isFinite(rawSec) &&
        rawSec >= MIN_FIRESTORE_SECONDS &&
        rawSec <= MAX_FIRESTORE_SECONDS &&
        typeof rawNs === 'number' &&
        Number.isFinite(rawNs) &&
        rawNs >= 0 &&
        rawNs < 1_000_000_000
      ) {
        return Math.floor(rawSec * 1000 + rawNs / 1_000_000);
      }
    }
    return NaN;
  }

  if (typeof value !== 'string') {
    return NaN;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return NaN;
  }

  // 1. String numérica pura: somente comprimentos inequívocos (10 dígitos = s, 13-14 dígitos = ms)
  if (/^\d+$/.test(trimmed)) {
    if (trimmed.length === 10 || trimmed.length === 13 || trimmed.length === 14) {
      return parseUnambiguousNumericEpochMs(Number(trimmed));
    }
    return NaN;
  }

  // 2. Formato histórico brasileiro inequívoco DD/MM/YYYY [HH:mm[:ss]]
  // Interpretação conservadora em UTC (00:00:00Z quando sem hora) para nunca prolongar expiração indevidamente.
  const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(trimmed);
  if (brMatch) {
    const day = Number(brMatch[1]);
    const month = Number(brMatch[2]);
    const year = Number(brMatch[3]);
    const hour = brMatch[4] !== undefined ? Number(brMatch[4]) : 0;
    const minute = brMatch[5] !== undefined ? Number(brMatch[5]) : 0;
    const second = brMatch[6] !== undefined ? Number(brMatch[6]) : 0;

    if (year < 2000 || year > 2100) return NaN;
    if (!isValidUtcCalendarDate(year, month, day)) return NaN;
    if (hour > 23 || minute > 59 || second > 59) return NaN;

    return Date.UTC(year, month - 1, day, hour, minute, second);
  }

  // 3. ISO-8601 estrito: YYYY-MM-DD[THH:mm[:ss[.sss]][Z|±HH:MM]]
  const isoMatch =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?)?$/i.exec(
      trimmed
    );
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidUtcCalendarDate(year, month, day)) return NaN;

    if (isoMatch[4] === undefined) {
      return Date.UTC(year, month - 1, day, 0, 0, 0);
    }

    const hour = Number(isoMatch[4]);
    const minute = Number(isoMatch[5]);
    const second = isoMatch[6] !== undefined ? Number(isoMatch[6]) : 0;
    if (hour > 23 || minute > 59 || second > 59) return NaN;

    let tz = isoMatch[8] ? isoMatch[8].toUpperCase() : 'Z';
    if (/^[+-]\d{4}$/.test(tz)) {
      tz = `${tz.slice(0, 3)}:${tz.slice(3)}`;
    }
    if (tz !== 'Z') {
      const tzParts = /^([+-])(\d{2}):(\d{2})$/.exec(tz);
      if (!tzParts) return NaN;
      const tzHour = Number(tzParts[2]);
      const tzMin = Number(tzParts[3]);
      if (tzHour > 23 || tzMin > 59) return NaN;
    }

    const frac = isoMatch[7] ? `.${isoMatch[7].slice(0, 3).padEnd(3, '0')}` : '';
    const normalizedIso = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}T${isoMatch[4]}:${isoMatch[5]}:${String(second).padStart(2, '0')}${frac}${tz}`;
    const parsed = Date.parse(normalizedIso);
    return Number.isFinite(parsed) ? parsed : NaN;
  }

  return NaN;
}

export function formatSubscriptionDatePtBr(value: unknown, fallback = 'Não Definida'): string {
  const ms = parseFlexibleSubscriptionDateMs(value);
  if (Number.isNaN(ms)) return fallback;
  return new Date(ms).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function resolveEffectiveTrialEndMs(raw: SubscriptionEvaluationInput): number {
  let effectiveTrialEndMs = parseFlexibleSubscriptionDateMs(raw.trialEnd);
  const serverCreatedMs = parseFlexibleSubscriptionDateMs(raw.serverCreatedAt);

  if (!Number.isNaN(serverCreatedMs)) {
    const cappedTrialEndMs = serverCreatedMs + TRIAL_DURATION_MS;
    effectiveTrialEndMs = Number.isNaN(effectiveTrialEndMs)
      ? cappedTrialEndMs
      : Math.min(effectiveTrialEndMs, cappedTrialEndMs);
  }

  return effectiveTrialEndMs;
}

export function canLoadTenantStores(params: {
  authLoading: boolean;
  hasUser: boolean;
  activeUserId: string | null;
  userEmail?: string | null;
  profileStatus: 'loading' | 'loaded' | 'missing' | 'error';
  profile: SubscriptionEvaluationInput | null;
  nowMs?: number;
}): boolean {
  if (params.authLoading || !params.hasUser || !params.activeUserId) {
    return false;
  }
  const normalizedEmail = typeof params.userEmail === 'string' ? params.userEmail.toLowerCase().trim() : '';
  if (normalizedEmail === DEFAULT_SUBSCRIPTION_ADMIN_EMAIL) {
    return true;
  }
  if (params.profileStatus !== 'loaded' || !params.profile) {
    return false;
  }
  return evaluateSubscriptionStateDetailed(params.profile, params.nowMs).isAccessActive;
}

export function evaluateSubscriptionStateDetailed(
  raw: SubscriptionEvaluationInput,
  nowMs: number = Date.now()
): DetailedSubscriptionState {
  const normalizedEmail = typeof raw.email === 'string' ? raw.email.toLowerCase().trim() : '';
  const isAdmin =
    normalizedEmail === DEFAULT_SUBSCRIPTION_ADMIN_EMAIL ||
    raw.plan === 'admin' ||
    raw.role === 'admin';

  if (isAdmin) {
    return { isAdmin: true, effectiveStatus: 'active', isAccessActive: true, reason: 'admin' };
  }

  const rawStatus =
    typeof raw.status === 'string' && raw.status.trim() ? raw.status.trim().toLowerCase() : 'trial';

  if (rawStatus === 'cancelled') {
    return {
      isAdmin: false,
      effectiveStatus: 'cancelled',
      isAccessActive: false,
      reason: 'status_cancelled',
    };
  }

  if (rawStatus === 'expired') {
    return {
      isAdmin: false,
      effectiveStatus: 'expired',
      isAccessActive: false,
      reason: 'status_expired',
    };
  }

  if (rawStatus === 'trial') {
    const effectiveTrialEndMs = resolveEffectiveTrialEndMs(raw);

    // Fail-closed: trial sem nenhuma data válida de expiração/criação no servidor não libera acesso infinito.
    if (Number.isNaN(effectiveTrialEndMs)) {
      return {
        isAdmin: false,
        effectiveStatus: 'expired',
        isAccessActive: false,
        reason: 'trial_missing_or_invalid_date',
      };
    }

    if (nowMs > effectiveTrialEndMs) {
      return {
        isAdmin: false,
        effectiveStatus: 'expired',
        isAccessActive: false,
        reason: 'trial_expired',
      };
    }

    return {
      isAdmin: false,
      effectiveStatus: 'trial',
      isAccessActive: true,
      reason: 'trial_valid',
    };
  }

  if (rawStatus === 'active') {
    const expiryMs = parseFlexibleSubscriptionDateMs(raw.planExpiry);
    if (Number.isNaN(expiryMs)) {
      const hasRawExpiry =
        raw.planExpiry !== undefined &&
        raw.planExpiry !== null &&
        String(raw.planExpiry).trim() !== '';
      return {
        isAdmin: false,
        effectiveStatus: 'expired',
        isAccessActive: false,
        reason: hasRawExpiry ? 'active_invalid_expiry' : 'active_missing_expiry',
      };
    }

    if (nowMs <= expiryMs) {
      return {
        isAdmin: false,
        effectiveStatus: 'active',
        isAccessActive: true,
        reason: 'active_valid',
      };
    }

    if (raw.paymentStatus === 'past_due' && raw.graceUntil !== undefined && raw.graceUntil !== null) {
      const graceMs = parseFlexibleSubscriptionDateMs(raw.graceUntil);
      const maxGraceMs = expiryMs + MAX_GRACE_DURATION_MS;
      if (!Number.isNaN(graceMs) && nowMs <= Math.min(graceMs, maxGraceMs)) {
        return {
          isAdmin: false,
          effectiveStatus: 'active',
          isAccessActive: true,
          reason: 'active_grace',
        };
      }
    }

    return {
      isAdmin: false,
      effectiveStatus: 'expired',
      isAccessActive: false,
      reason: 'active_expired',
    };
  }

  return {
    isAdmin: false,
    effectiveStatus: 'expired',
    isAccessActive: false,
    reason: 'unknown_status',
  };
}
