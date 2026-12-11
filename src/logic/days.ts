import { DAYS_OF_WEEK, DayOfWeek } from '../types';

const MAP: Record<string, DayOfWeek> = {
  m: 'Monday', mo: 'Monday', mon: 'Monday', monday: 'Monday',
  tu: 'Tuesday', tue: 'Tuesday', tues: 'Tuesday', tuesday: 'Tuesday',
  w: 'Wednesday', we: 'Wednesday', wed: 'Wednesday', weds: 'Wednesday', wednesday: 'Wednesday',
  th: 'Thursday', thu: 'Thursday', thur: 'Thursday', thurs: 'Thursday', thursday: 'Thursday',
  f: 'Friday', fr: 'Friday', fri: 'Friday', friday: 'Friday',
  sa: 'Saturday', sat: 'Saturday', saturday: 'Saturday',
  su: 'Sunday', sun: 'Sunday', sunday: 'Sunday',
};

/** One weekday token -> DayOfWeek, or null if unknown/ambiguous ("T" and "S" are ambiguous). */
export function normalizeDayToken(raw: unknown): DayOfWeek | null {
  if (typeof raw !== 'string') return null;
  const k = raw.trim().toLowerCase().replace(/[.\s]/g, '');
  return MAP[k] ?? null;
}

export interface ExpandedDays {
  days: DayOfWeek[];
  ok: boolean;
}

/** "Thursday", "Th", "Mon-Wed", "Mon/Wed/Fri", "Tue & Thu" -> list of days. ok=false if anything is unrecognised. */
export function expandDays(raw: unknown): ExpandedDays {
  if (typeof raw !== 'string' || !raw.trim()) return { days: [], ok: false };
  const text = raw
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/\b(to|through|thru)\b/g, '-')
    .replace(/\./g, '');

  const range = /^\s*([a-z]+)\s*-\s*([a-z]+)\s*$/.exec(text);
  if (range) {
    const a = normalizeDayToken(range[1]);
    const b = normalizeDayToken(range[2]);
    if (a && b) {
      const ia = DAYS_OF_WEEK.indexOf(a);
      const ib = DAYS_OF_WEEK.indexOf(b);
      const out: DayOfWeek[] = [];
      for (let i = ia; ; i = (i + 1) % 7) {
        out.push(DAYS_OF_WEEK[i]);
        if (i === ib) break;
      }
      return { days: out, ok: true };
    }
    return { days: [], ok: false };
  }

  const tokens = text.split(/[\s,/&+;]+|\band\b/).map((t) => t.trim()).filter(Boolean);
  if (!tokens.length) return { days: [], ok: false };
  const out: DayOfWeek[] = [];
  for (const t of tokens) {
    const d = normalizeDayToken(t);
    if (!d) return { days: [], ok: false };
    if (!out.includes(d)) out.push(d);
  }
  return { days: out, ok: true };
}

/** Index in the week, Monday = 0. */
export function dayIndex(d: DayOfWeek): number {
  return DAYS_OF_WEEK.indexOf(d);
}

export function dayFromDate(date: Date): DayOfWeek {
  return DAYS_OF_WEEK[(date.getDay() + 6) % 7];
}

export function nextDay(d: DayOfWeek): DayOfWeek {
  return DAYS_OF_WEEK[(dayIndex(d) + 1) % 7];
}

/** expo-notifications weekday numbering: 1 = Sunday ... 7 = Saturday */
export function expoWeekday(d: DayOfWeek): number {
  return ((dayIndex(d) + 1) % 7) + 1;
}
