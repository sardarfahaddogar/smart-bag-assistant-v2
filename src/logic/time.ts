export const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidHHMM(v: unknown): v is string {
  return typeof v === 'string' && HHMM_RE.test(v);
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toHHMM(h: number, m: number): string {
  return `${pad2(h)}:${pad2(m)}`;
}

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToHHMM(total: number): string {
  const t = ((total % 1440) + 1440) % 1440;
  return toHHMM(Math.floor(t / 60), t % 60);
}

/** "17:05" -> "5:05 PM" */
export function to12Hour(hhmm: string): string {
  if (!isValidHHMM(hhmm)) return hhmm;
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad2(m)} ${suffix}`;
}

/**
 * Strictly parses a time written by a person or by OCR.
 * Supports: 17:00, 09:15, 12:42, 5 PM, 5PM, 5:30 PM, 9 AM, 9.30 pm, 5 p.m., 17h30, 0930, noon, midnight.
 * Returns "HH:MM" or null. NEVER guesses a default.
 */
export function parseTimeText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let s = raw.trim().toLowerCase().replace(/\u00a0/g, ' ');
  if (!s) return null;
  s = s.replace(/\b([ap])\.\s?m\.?/g, '$1m');
  if (s === 'noon' || s === '12 noon') return '12:00';
  if (s === 'midnight') return '00:00';
  s = s.replace(/\s*(hrs?|hours?)$/, '');

  let m = /^(\d{1,2})(?:[:.h](\d{2}))?(?::\d{2})?\s*([ap])m$/.exec(s);
  if (m) {
    let h = Number(m[1]);
    const min = m[2] ? Number(m[2]) : 0;
    if (h < 1 || h > 12 || min > 59) return null;
    if (m[3] === 'a') h = h === 12 ? 0 : h;
    else h = h === 12 ? 12 : h + 12;
    return toHHMM(h, min);
  }
  m = /^(\d{1,2})[:.h](\d{2})(?::\d{2})?$/.exec(s);
  if (m) {
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h > 23 || min > 59) return null;
    return toHHMM(h, min);
  }
  m = /^(\d{2})(\d{2})$/.exec(s);
  if (m) {
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h > 23 || min > 59) return null;
    return toHHMM(h, min);
  }
  return null;
}

export interface FoundTime {
  time: string;
  index: number;
  length: number;
}

/** Finds the first clock time inside free text ("Study at 7pm", "Gym 18:00", "5:30 PM walk"). */
export function findTimeInText(text: string): FoundTime | null {
  const r12 = /(?:\bat\s+)?\b(\d{1,2})(?::([0-5]\d))?\s*([ap])\.?m\b\.?/i;
  const r24 = /(?:\bat\s+)?\b([01]?\d|2[0-3]):([0-5]\d)\b/i;
  const a = r12.exec(text);
  const b = r24.exec(text);
  const cand: FoundTime[] = [];
  if (a) {
    const t = parseTimeText(`${a[1]}${a[2] ? ':' + a[2] : ''} ${a[3]}m`);
    if (t) cand.push({ time: t, index: a.index, length: a[0].length });
  }
  if (b) {
    const t = parseTimeText(`${b[1]}:${b[2]}`);
    if (t) cand.push({ time: t, index: b.index, length: b[0].length });
  }
  if (!cand.length) return null;
  cand.sort((x, y) => x.index - y.index || y.length - x.length);
  return cand[0];
}
