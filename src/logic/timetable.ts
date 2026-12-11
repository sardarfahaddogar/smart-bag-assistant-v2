import { DayOfWeek, Lecture } from '../types';
import { expandDays } from './days';
import { parseTimeText, timeToMinutes } from './time';

export interface ScanDraft {
  id: string;
  selected: boolean;
  subject: string;
  day: DayOfWeek | null;
  dayText: string;
  startText: string;
  endText: string;
  room: string;
  instructor: string;
  duplicate: boolean;
}

export type LectureInput = Omit<Lecture, 'id'>;

const clean = (v: unknown): string =>
  typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : typeof v === 'number' ? String(v) : '';

export function lectureKey(day: DayOfWeek, startHHMM: string, subject: string): string {
  return `${day}|${startHHMM}|${subject.toLowerCase().replace(/\s+/g, ' ').trim()}`;
}

export function draftProblems(d: ScanDraft): string[] {
  const out: string[] = [];
  if (!d.subject.trim()) out.push('Subject is missing');
  if (!d.day) out.push('Choose the day');
  const s = parseTimeText(d.startText);
  const e = parseTimeText(d.endText);
  if (!s) out.push('Start time not recognised (try 09:00 or 9 AM)');
  if (!e) out.push('End time not recognised (try 10:30 or 10:30 AM)');
  if (s && e && timeToMinutes(e) <= timeToMinutes(s)) out.push('End time must be after start time');
  return out;
}

/** Recomputes duplicate flags against saved lectures and earlier rows of the same scan. */
export function refreshDuplicates(drafts: ScanDraft[], existing: Lecture[]): ScanDraft[] {
  const seen = new Set(existing.map((l) => lectureKey(l.day, l.startTime, l.subject)));
  return drafts.map((d) => {
    const start = parseTimeText(d.startText);
    if (!d.day || !start || !d.subject.trim()) return { ...d, duplicate: false };
    const key = lectureKey(d.day, start, d.subject);
    if (seen.has(key)) return { ...d, duplicate: true };
    seen.add(key);
    return { ...d, duplicate: false };
  });
}

/**
 * Turns raw OCR rows into editable drafts. Nothing is defaulted: values that cannot be understood stay
 * visible as typed so the user can correct them in the preview.
 */
export function buildDrafts(rows: unknown, existing: Lecture[]): ScanDraft[] {
  if (!Array.isArray(rows)) return [];
  const drafts: ScanDraft[] = [];
  rows.forEach((row, i) => {
    if (!row || typeof row !== 'object') return;
    const r = row as Record<string, unknown>;
    const subject = clean(r.subject ?? r.title ?? r.course);
    if (!subject) return;
    const dayRaw = clean(r.day);
    const startRaw = clean(r.startTime ?? r.start);
    const endRaw = clean(r.endTime ?? r.end);
    const startText = parseTimeText(startRaw) ?? startRaw;
    const endText = parseTimeText(endRaw) ?? endRaw;
    const expanded = expandDays(dayRaw);
    const base = {
      subject,
      startText,
      endText,
      room: clean(r.room),
      instructor: clean(r.instructor),
      duplicate: false,
      selected: true,
    };
    if (expanded.ok && expanded.days.length) {
      expanded.days.forEach((day, j) => drafts.push({ ...base, id: `d${i}_${j}`, day, dayText: dayRaw }));
    } else {
      drafts.push({ ...base, id: `d${i}_x`, day: null, dayText: dayRaw });
    }
  });
  const marked = refreshDuplicates(drafts, existing);
  return marked.map((d) => ({ ...d, selected: !d.duplicate }));
}

export function draftsToLectures(drafts: ScanDraft[]): { lectures: LectureInput[]; blocked: number } {
  const lectures: LectureInput[] = [];
  let blocked = 0;
  for (const d of drafts) {
    if (!d.selected || d.duplicate) continue;
    if (draftProblems(d).length) {
      blocked += 1;
      continue;
    }
    lectures.push({
      day: d.day as DayOfWeek,
      subject: d.subject.trim(),
      startTime: parseTimeText(d.startText) as string,
      endTime: parseTimeText(d.endText) as string,
      room: d.room.trim() || undefined,
      instructor: d.instructor.trim() || undefined,
    });
  }
  return { lectures, blocked };
}
