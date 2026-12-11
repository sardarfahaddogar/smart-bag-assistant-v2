import { DateKey, DayOfWeek } from '../types';
import { dayFromDate } from './days';

const p2 = (n: number) => (n < 10 ? `0${n}` : String(n));

export function dateKey(d: Date): DateKey {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}
export const todayKey = (now: Date = new Date()): DateKey => dateKey(now);

export function parseDateKey(k: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  const dt = new Date(y, mo - 1, d, 12, 0, 0);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? dt : null;
}
export const isDateKey = (k: unknown): k is DateKey => typeof k === 'string' && parseDateKey(k) !== null;

export function addDays(k: DateKey, n: number): DateKey {
  const d = parseDateKey(k) as Date;
  d.setDate(d.getDate() + n);
  return dateKey(d);
}
export function diffDays(a: DateKey, b: DateKey): number {
  return Math.round(((parseDateKey(a) as Date).getTime() - (parseDateKey(b) as Date).getTime()) / 86400000);
}
export const compareKey = (a: DateKey, b: DateKey) => (a < b ? -1 : a > b ? 1 : 0);
export const daysInMonth = (y: number, m0: number) => new Date(y, m0 + 1, 0).getDate();
export const monthStartKey = (y: number, m0: number): DateKey => `${y}-${p2(m0 + 1)}-01`;
export const monthEndKey = (y: number, m0: number): DateKey => `${y}-${p2(m0 + 1)}-${p2(daysInMonth(y, m0))}`;
export const weekdayOfKey = (k: DateKey): DayOfWeek => dayFromDate(parseDateKey(k) as Date);

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
export const monthLabel = (y: number, m0: number) => `${MONTHS[m0]} ${y}`;
export function shiftMonth(y: number, m0: number, delta: number): { y: number; m0: number } {
  const t = y * 12 + m0 + delta;
  return { y: Math.floor(t / 12), m0: ((t % 12) + 12) % 12 };
}
export function keysInMonth(y: number, m0: number): DateKey[] {
  return Array.from({ length: daysInMonth(y, m0) }, (_, i) => `${y}-${p2(m0 + 1)}-${p2(i + 1)}`);
}

/** Weeks (Monday first) of date keys; cells outside the month are null. */
export function monthGrid(y: number, m0: number): Array<Array<DateKey | null>> {
  const first = (new Date(y, m0, 1).getDay() + 6) % 7;
  const cells: Array<DateKey | null> = Array(first).fill(null).concat(keysInMonth(y, m0));
  while (cells.length % 7) cells.push(null);
  const weeks: Array<Array<DateKey | null>> = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
export function friendlyDate(k: DateKey): string {
  const d = parseDateKey(k);
  return d ? `${weekdayOfKey(k)}, ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}` : k;
}
