import type { BrendiOrder } from '../types';

export const BRENDI_TIMEZONE = 'America/Sao_Paulo';

export interface SaoPauloDateParts {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
  dateKey: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
}

const MONTH_KEY_RE = /^(\d{4})-(\d{2})$/;
const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_NO_TZ_RE = /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/;
const BR_DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})(?:[,\s]+(\d{2}):(\d{2})(?::(\d{2}))?)?$/;

const saoPauloFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BRENDI_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export const isValidMonthKey = (monthKey: unknown): monthKey is string => {
  if (typeof monthKey !== 'string') return false;
  const match = MONTH_KEY_RE.exec(monthKey.trim());
  if (!match) return false;
  const month = Number(match[2]);
  return month >= 1 && month <= 12;
};

export const isValidDateKey = (dateKey: unknown): dateKey is string => {
  if (typeof dateKey !== 'string') return false;
  const match = DATE_KEY_RE.exec(dateKey.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
};

/**
 * Interpreta múltiplos formatos de timestamp (ISO com Z/offset, Timestamp Firestore,
 * epoch numérico, formatos legados DD/MM/YYYY e YYYY-MM-DD HH:mm sem fuso).
 * Nunca retorna "agora" como fallback quando o valor está ausente ou inválido.
 */
export const parseBrendiTimestamp = (value: unknown): Date | null => {
  if (value === null || value === undefined || value === '') return null;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null;
    // Epoch em segundos (< 1e12) vs milissegundos
    const ms = value < 1e12 ? value * 1000 : value;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  if (typeof value === 'object') {
    const obj = value as {
      toDate?: () => Date;
      seconds?: number;
      _seconds?: number;
      nanoseconds?: number;
      _nanoseconds?: number;
    };
    if (typeof obj.toDate === 'function') {
      try {
        const d = obj.toDate();
        return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
      } catch {
        return null;
      }
    }
    const seconds =
      typeof obj.seconds === 'number'
        ? obj.seconds
        : typeof obj._seconds === 'number'
        ? obj._seconds
        : null;
    if (seconds !== null && Number.isFinite(seconds)) {
      const nanos =
        typeof obj.nanoseconds === 'number'
          ? obj.nanoseconds
          : typeof obj._nanoseconds === 'number'
          ? obj._nanoseconds
          : 0;
      const d = new Date(seconds * 1000 + Math.floor(nanos / 1e6));
      return Number.isNaN(d.getTime()) ? null : d;
    }
    return null;
  }

  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  // Data pura YYYY-MM-DD: ancora ao meio-dia em America/Sao_Paulo para não trocar de dia
  if (DATE_KEY_RE.test(trimmed)) {
    if (!isValidDateKey(trimmed)) return null;
    const d = new Date(`${trimmed}T12:00:00-03:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // Formato legado brasileiro DD/MM/YYYY [HH:mm[:ss]] assumindo America/Sao_Paulo
  const brMatch = BR_DATE_RE.exec(trimmed);
  if (brMatch) {
    const [, dd, mm, yyyy, hh = '12', mi = '00', ss = '00'] = brMatch;
    const dateKey = `${yyyy}-${mm}-${dd}`;
    if (!isValidDateKey(dateKey)) return null;
    const d = new Date(`${dateKey}T${hh}:${mi}:${ss}-03:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // ISO/SQL sem timezone explícito: interpreta em America/Sao_Paulo (-03:00)
  const noTzMatch = ISO_NO_TZ_RE.exec(trimmed);
  if (noTzMatch && !/[Zz]|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
    const [, yyyy, mm, dd, hh, mi, ss = '00', ms = '000'] = noTzMatch;
    const dateKey = `${yyyy}-${mm}-${dd}`;
    if (!isValidDateKey(dateKey)) return null;
    const paddedMs = ms.padEnd(3, '0');
    const d = new Date(`${dateKey}T${hh}:${mi}:${ss}.${paddedMs}-03:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // ISO com Z ou offset explícito (ex: 2026-12-01T02:30:00.000Z ou -03:00)
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const toSaoPauloDateParts = (value: unknown): SaoPauloDateParts | null => {
  const date = parseBrendiTimestamp(value);
  if (!date) return null;

  const parts = saoPauloFormatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  const year = map.year;
  const month = map.month;
  const day = map.day;
  const hour = map.hour === '24' ? '00' : map.hour;
  const minute = map.minute;
  const second = map.second;

  if (!year || !month || !day) return null;

  return {
    year,
    month,
    day,
    hour: hour || '00',
    minute: minute || '00',
    second: second || '00',
    dateKey: `${year}-${month}-${day}`,
    monthKey: `${year}-${month}`,
  };
};

export const getSaoPauloDateKey = (value: unknown): string => {
  return toSaoPauloDateParts(value)?.dateKey ?? '';
};

export const getSaoPauloMonthKey = (value: unknown): string => {
  return toSaoPauloDateParts(value)?.monthKey ?? '';
};

export const getCurrentSaoPauloDateKey = (now: Date = new Date()): string => {
  return getSaoPauloDateKey(now);
};

export const getCurrentSaoPauloMonthKey = (now: Date = new Date()): string => {
  return getSaoPauloMonthKey(now);
};

export const formatSaoPauloDateTime = (value: unknown): string => {
  const parts = toSaoPauloDateParts(value);
  if (!parts) return 'Data não informada';
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
};

export const formatSaoPauloTimeAndShortDate = (value: unknown): string => {
  const parts = toSaoPauloDateParts(value);
  if (!parts) return 'Data não informada';
  return `${parts.hour}:${parts.minute} (${parts.day}/${parts.month})`;
};

export const formatSaoPauloMonthLabel = (monthKey: string): string => {
  if (!isValidMonthKey(monthKey)) return monthKey;
  const [year, month] = monthKey.trim().split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, 15, 12, 0, 0));
  return d.toLocaleDateString('pt-BR', {
    timeZone: BRENDI_TIMEZONE,
    month: 'long',
    year: 'numeric',
  });
};

export const shiftMonthKey = (monthKey: string, deltaMonths: number): string => {
  if (!isValidMonthKey(monthKey)) return monthKey;
  const [year, month] = monthKey.trim().split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1 + deltaMonths, 1));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

export const shiftDateKey = (dateKey: string, deltaDays: number): string => {
  if (!isValidDateKey(dateKey)) return dateKey;
  const [year, month, day] = dateKey.trim().split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day + deltaDays));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const da = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${da}`;
};

export const getMonthDateBounds = (
  monthKey: string
): { startDateKey: string; endDateKey: string } => {
  if (!isValidMonthKey(monthKey)) {
    throw new Error(`Mês inválido para consulta Brendi: "${monthKey}"`);
  }
  const [year, month] = monthKey.trim().split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const paddedMonth = String(month).padStart(2, '0');
  return {
    startDateKey: `${year}-${paddedMonth}-01`,
    endDateKey: `${year}-${paddedMonth}-${String(lastDay).padStart(2, '0')}`,
  };
};

/**
 * Gera janela ISO UTC com margem (padrão: ±1 dia) para consultas Firestore,
 * evitando perder pedidos próximos à meia-noite na virada de mês/ano em America/Sao_Paulo.
 * O refinamento exato ocorre depois em memória com isTimestampWithinSaoPauloDateRange().
 */
export const getFirestoreQueryRangeWithBuffer = (
  startDateKey: string,
  endDateKey: string,
  bufferDays: number = 1
): { queryStartIso: string; queryEndIso: string } => {
  if (!isValidDateKey(startDateKey) || !isValidDateKey(endDateKey)) {
    throw new Error(
      `Intervalo de datas inválido para consulta Brendi: "${startDateKey}" até "${endDateKey}"`
    );
  }
  const normalizedStart = startDateKey <= endDateKey ? startDateKey : endDateKey;
  const normalizedEnd = startDateKey <= endDateKey ? endDateKey : startDateKey;
  const safeBuffer = Math.max(0, Math.floor(bufferDays));

  const bufferedStart = shiftDateKey(normalizedStart, -safeBuffer);
  const bufferedEnd = shiftDateKey(normalizedEnd, safeBuffer);

  return {
    queryStartIso: `${bufferedStart}T00:00:00.000Z`,
    queryEndIso: `${bufferedEnd}T23:59:59.999Z`,
  };
};

export const isTimestampWithinSaoPauloDateRange = (
  value: unknown,
  startDateKey: string,
  endDateKey: string
): boolean => {
  if (!isValidDateKey(startDateKey) || !isValidDateKey(endDateKey)) return false;
  const orderDateKey = getSaoPauloDateKey(value);
  if (!orderDateKey) return false;
  const minKey = startDateKey <= endDateKey ? startDateKey : endDateKey;
  const maxKey = startDateKey <= endDateKey ? endDateKey : startDateKey;
  return orderDateKey >= minKey && orderDateKey <= maxKey;
};

/**
 * Usa EXCLUSIVAMENTE createdAt do pedido (nunca confunde com receivedAt ou lastEventAt).
 */
export const isOrderInSaoPauloMonth = (
  order: Pick<BrendiOrder, 'createdAt'>,
  monthKey: string
): boolean => {
  if (!isValidMonthKey(monthKey)) return false;
  return getSaoPauloMonthKey(order.createdAt) === monthKey.trim();
};

/**
 * Mantém explicitamente separados os três timestamps de um pedido Brendi.
 */
export const getOrderDateFieldSummary = (
  order: Partial<BrendiOrder>
): {
  orderCreatedAt: string | null;
  receivedAt: string | null;
  lastEventAt: string | null;
  saoPauloDateKey: string | null;
  saoPauloMonthKey: string | null;
} => {
  const parts = toSaoPauloDateParts(order.createdAt);
  return {
    orderCreatedAt: order.createdAt ? String(order.createdAt) : null,
    receivedAt: order.receivedAt ? String(order.receivedAt) : null,
    lastEventAt: order.lastEventAt ? String(order.lastEventAt) : null,
    saoPauloDateKey: parts?.dateKey ?? null,
    saoPauloMonthKey: parts?.monthKey ?? null,
  };
};

export const compareBrendiOrdersDesc = (
  a: Pick<BrendiOrder, 'id' | 'createdAt'>,
  b: Pick<BrendiOrder, 'id' | 'createdAt'>
): number => {
  const aMs = parseBrendiTimestamp(a.createdAt)?.getTime() ?? Number.NEGATIVE_INFINITY;
  const bMs = parseBrendiTimestamp(b.createdAt)?.getTime() ?? Number.NEGATIVE_INFINITY;
  if (aMs !== bMs) return bMs - aMs;
  return String(b.id || '').localeCompare(String(a.id || ''));
};
