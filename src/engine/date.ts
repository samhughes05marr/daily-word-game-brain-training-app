/** Calendar helpers. All day arithmetic is done in UTC on Y-M-D so DST can never shift a day. */

export const EPOCH = '2026-01-01'; // Lexathlon #1

const MS_DAY = 86400000;

export function isoFromDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayISO(now: Date = new Date()): string {
  return isoFromDate(now);
}

function utcMs(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function dayIndex(iso: string): number {
  return Math.round((utcMs(iso) - utcMs(EPOCH)) / MS_DAY);
}

export function puzzleNumber(iso: string): number {
  return dayIndex(iso) + 1;
}

export function isoFromIndex(index: number): string {
  const d = new Date(utcMs(EPOCH) + index * MS_DAY);
  return d.toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number): string {
  return isoFromIndex(dayIndex(iso) + n);
}

/** 0 = Sunday ... 6 = Saturday */
export function weekday(iso: string): number {
  return new Date(utcMs(iso)).getUTCDay();
}

export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function prettyDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${WEEKDAY_NAMES[weekday(iso)]} ${d} ${MONTHS[m - 1]} ${y}`;
}

export function monthName(m: number): string {
  return MONTHS[m];
}

export function isValidISO(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
