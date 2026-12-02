/**
 * Expected delivery dates are calendar days, not instants: stored as local
 * 'YYYY-MM-DD' keys so "venerdì 5" stays venerdì 5 regardless of timezone
 * or daylight-saving changes between when it's entered and when it's shown.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Local calendar day of `date` as 'YYYY-MM-DD'. */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Local midnight of a 'YYYY-MM-DD' key, or null if malformed. */
export function parseDateKey(key: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

/** Whole calendar days from `now`'s day to the key's day (negative = in the past). */
export function daysUntil(key: string, now: Date = new Date()): number | null {
  const target = parseDateKey(key);
  if (!target) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / DAY_MS);
}

/** e.g. "ven 5 dic" */
export function formatShortDay(key: string): string {
  const date = parseDateKey(key);
  if (!date) return key;
  return date.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
}

/** e.g. "venerdì 5 dicembre" */
export function formatLongDay(key: string): string {
  const date = parseDateKey(key);
  if (!date) return key;
  return date.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
}

export type ExpectedDeliveryTone = 'overdue' | 'today' | 'soon' | 'later';

/** Short human label for an expected delivery day relative to today, plus a tone for colouring it. */
export function describeExpectedDelivery(
  key: string,
  now: Date = new Date(),
): { text: string; tone: ExpectedDeliveryTone } | null {
  const days = daysUntil(key, now);
  if (days === null) return null;
  if (days < -1) return { text: `Prevista ${formatShortDay(key)} · in ritardo`, tone: 'overdue' };
  if (days === -1) return { text: 'Prevista ieri · in ritardo', tone: 'overdue' };
  if (days === 0) return { text: 'Arriva oggi', tone: 'today' };
  if (days === 1) return { text: 'Arriva domani', tone: 'soon' };
  return { text: `Arriva ${formatShortDay(key)}`, tone: days <= 3 ? 'soon' : 'later' };
}
