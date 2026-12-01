/** Local-time date helpers. All dates are ISO `YYYY-MM-DD` strings in the user's time zone. */
import type { HM, ISODate, Weekday } from './types';

export const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');

export function iso(d: Date = new Date()): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const today = (): ISODate => iso(new Date());

export function parse(s: ISODate): Date {
  const [y = 1970, m = 1, d = 1] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(s: ISODate, n: number): ISODate {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
}
/** Whole days from `b` to `a` (a − b). */
export const diffDays = (a: ISODate, b: ISODate): number => Math.round((parse(a).getTime() - parse(b).getTime()) / DAY_MS);
export const dow = (s: ISODate): Weekday => parse(s).getDay() as Weekday;
/** Monday of the week containing `s`. */
export function monday(s: ISODate): ISODate {
  const d = dow(s);
  return addDays(s, d === 0 ? -6 : 1 - d);
}
export function monthGrid(year: number, month: number): ISODate[] {
  const start = monday(iso(new Date(year, month, 1)));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export const mins = (hm: HM | '' | undefined): number => {
  if (!hm) return 0;
  const [h = 0, m = 0] = hm.split(':').map(Number);
  return h * 60 + m;
};
export const hm = (m: number): HM => {
  const r = Math.round(m);
  return `${pad(Math.floor(r / 60))}:${pad(r % 60)}`;
};
export const nowMins = (): number => {
  const n = new Date();
  return n.getHours() * 60 + n.getMinutes();
};

export interface FormatOptions { locale?: string; clock24?: boolean }

export function fmt(s: ISODate | '', opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }, locale = 'en-US'): string {
  return s ? parse(s).toLocaleDateString(locale, opts) : '';
}
export const longDate = (s: ISODate, locale?: string) => fmt(s, { weekday: 'long', month: 'long', day: 'numeric' }, locale);
export const weekdayName = (s: ISODate, style: 'short' | 'long' | 'narrow' = 'short', locale?: string) => fmt(s, { weekday: style }, locale);

/** `9am`, `2:30pm`, or `14:30` with a 24-hour clock. */
export function time12(t: HM | '', clock24 = false): string {
  if (!t) return '';
  const m = mins(t);
  if (clock24) return hm(m);
  const h = Math.floor(m / 60), mm = m % 60;
  return `${((h + 11) % 12) + 1}${mm ? ':' + pad(mm) : ''}${h < 12 ? 'am' : 'pm'}`;
}

/** Human relative date: Today, Tomorrow, Yesterday, a weekday within a week, else `Mar 3`. */
export function relative(s: ISODate | '', ref: ISODate = today(), locale?: string): string {
  if (!s) return '';
  const n = diffDays(s, ref);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n > 1 && n < 7) return weekdayName(s, 'long', locale);
  if (n < 0) return `${-n}d ago`;
  return fmt(s, undefined, locale);
}

/** `45m`, `1h`, `2h 15m` */
export function duration(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60), r = m % 60;
  return `${h}h${r ? ` ${r}m` : ''}`;
}

/** `just now`, `5m ago`, `3h ago`, `2d ago` for a millisecond timestamp. */
export function ago(ts: number, now = Date.now()): string {
  const m = Math.max(0, Math.round((now - ts) / 60_000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}
