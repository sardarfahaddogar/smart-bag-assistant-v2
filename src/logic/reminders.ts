import { CustomReminder } from '../types';
import { parseTimeText, pad2 } from './time';

export interface DateParts {
  y: number;
  m: number;
  d: number;
}

/** Strict YYYY-MM-DD. "2027-02-31" and month 13 are rejected instead of rolling over. */
export function parseDateInput(text: string): DateParts | null {
  const m = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})\s*$/.exec(text);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 2000 || y > 2100) return null;
  const dt = new Date(y, mo - 1, d, 12, 0, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return { y, m: mo, d };
}

export function formatDateInput(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function buildReminderDate(dateText: string, timeText: string): Date | null {
  const p = parseDateInput(dateText);
  const t = parseTimeText(timeText);
  if (!p || !t) return null;
  const [h, min] = t.split(':').map(Number);
  const dt = new Date(p.y, p.m - 1, p.d, h, min, 0, 0);
  // a nonexistent local time (DST gap) would silently shift; reject it
  if (dt.getHours() !== h || dt.getMinutes() !== min) return null;
  return dt;
}

export function isExpired(r: CustomReminder, now: Date): boolean {
  const t = new Date(r.dateISO).getTime();
  return Number.isNaN(t) || t <= now.getTime();
}

/** Disables reminders whose time has passed (they stay in the list, marked expired). */
export function expireReminders(list: CustomReminder[], now: Date): { list: CustomReminder[]; changed: boolean } {
  let changed = false;
  const out = list.map((r) => {
    if (r.enabled && isExpired(r, now)) {
      changed = true;
      return { ...r, enabled: false };
    }
    return r;
  });
  return { list: changed ? out : list, changed };
}

export interface ReminderFormResult {
  error?: string;
  date?: Date;
  /** true when the saved reminder is in the past (only allowed when editing an existing one, saved as expired) */
  expired?: boolean;
}

export function validateReminderForm(
  form: { title: string; dateText: string; timeText: string },
  now: Date,
  opts: { editingExisting: boolean; originalISO?: string }
): ReminderFormResult {
  if (!form.title.trim()) return { error: 'Enter a title.' };
  if (!parseDateInput(form.dateText)) return { error: 'Enter a real date as YYYY-MM-DD (for example 2027-03-05).' };
  if (!parseTimeText(form.timeText)) return { error: 'Choose a valid time.' };
  const date = buildReminderDate(form.dateText, form.timeText);
  if (!date) return { error: 'That date/time does not exist. Pick another time.' };
  if (date.getTime() <= now.getTime()) {
    const unchanged =
      opts.editingExisting && opts.originalISO && new Date(opts.originalISO).getTime() === date.getTime();
    if (unchanged) return { date, expired: true };
    return { error: 'Choose a date and time in the future.' };
  }
  return { date, expired: false };
}
