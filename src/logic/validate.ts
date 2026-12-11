import {
  AppSettings,
  CustomReminder,
  DEFAULT_SETTINGS,
  Lecture,
  RoutineCategory,
  RoutineTask,
} from '../types';
import { normalizeDayToken } from './days';
import {
  BodyCheckin, DailyLogEntry, DailyLogState, FitnessState, GymLogEntry, LogAnswer, LogQuestion, ManualPR,
  PlanDay, PlanExercise, Profile, SetPlan, TaskLogEntry, DAYS_OF_WEEK, PhotoEntry, ReportCacheEntry, AiAnalysis,
} from '../types';
import { isDateKey } from './dates';
import { defaultFitness } from './fitness';
import { DEFAULT_QUESTIONS, defaultDailyLog } from './health';


import { isValidHHMM, parseTimeText } from './time';

export function makeId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const optStr = (v: unknown): string | undefined => {
  const s = str(v).trim();
  return s ? s : undefined;
};

function uniqueId(raw: unknown, used: Set<string>): string {
  let id = typeof raw === 'string' && raw.trim() ? raw.trim() : makeId();
  while (used.has(id)) id = makeId();
  used.add(id);
  return id;
}

export function sanitizeLectures(raw: unknown): { items: Lecture[]; dropped: number } {
  if (!Array.isArray(raw)) return { items: [], dropped: 0 };
  const used = new Set<string>();
  const items: Lecture[] = [];
  let dropped = 0;
  for (const r of raw) {
    if (!r || typeof r !== 'object') { dropped++; continue; }
    const o = r as Record<string, unknown>;
    const day = normalizeDayToken(o.day);
    const start = parseTimeText(o.startTime);
    const end = parseTimeText(o.endTime);
    const subject = str(o.subject).trim();
    if (!day || !start || !end || !subject) { dropped++; continue; }
    items.push({
      id: uniqueId(o.id, used), day, subject, startTime: start, endTime: end,
      room: optStr(o.room), instructor: optStr(o.instructor), notes: optStr(o.notes),
    });
  }
  return { items, dropped };
}

const CATS: RoutineCategory[] = ['bag', 'study', 'health', 'personal'];

export function sanitizeRoutine(raw: unknown): { items: RoutineTask[]; dropped: number } {
  if (!Array.isArray(raw)) return { items: [], dropped: 0 };
  const used = new Set<string>();
  const items: RoutineTask[] = [];
  let dropped = 0;
  for (const r of raw) {
    if (!r || typeof r !== 'object') { dropped++; continue; }
    const o = r as Record<string, unknown>;
    const time = parseTimeText(o.time);
    const title = str(o.title).trim();
    if (!time || !title) { dropped++; continue; }
    items.push({
      id: uniqueId(o.id, used), title, time,
      enabled: typeof o.enabled === 'boolean' ? o.enabled : true,
      category: CATS.includes(o.category as RoutineCategory) ? (o.category as RoutineCategory) : undefined,
      notes: optStr(o.notes),
    });
  }
  return { items, dropped };
}

export function sanitizeReminders(raw: unknown): { items: CustomReminder[]; dropped: number } {
  if (!Array.isArray(raw)) return { items: [], dropped: 0 };
  const used = new Set<string>();
  const items: CustomReminder[] = [];
  let dropped = 0;
  for (const r of raw) {
    if (!r || typeof r !== 'object') { dropped++; continue; }
    const o = r as Record<string, unknown>;
    const title = str(o.title).trim();
    const t = new Date(str(o.dateISO)).getTime();
    if (!title || Number.isNaN(t)) { dropped++; continue; }
    items.push({
      id: uniqueId(o.id, used), title, dateISO: new Date(t).toISOString(),
      enabled: typeof o.enabled === 'boolean' ? o.enabled : true, notes: optStr(o.notes),
    });
  }
  return { items, dropped };
}

export function normalizeSettings(raw: unknown): { settings: AppSettings; legacyApiKey: string } {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_SETTINGS;
  const mins = typeof o.lectureReminderMinutesBefore === 'number' ? Math.round(o.lectureReminderMinutesBefore) : d.lectureReminderMinutesBefore;
  const settings: AppSettings = {
    theme: o.theme === 'light' || o.theme === 'dark' || o.theme === 'system' ? o.theme : d.theme,
    surfaceAppearance: o.surfaceAppearance === 'glass' || o.surfaceAppearance === 'solid' ? o.surfaceAppearance : d.surfaceAppearance,
    morningBagAlertEnabled: typeof o.morningBagAlertEnabled === 'boolean' ? o.morningBagAlertEnabled : d.morningBagAlertEnabled,
    morningBagTime: isValidHHMM(o.morningBagTime) ? o.morningBagTime : d.morningBagTime,
    eveningPrepEnabled: typeof o.eveningPrepEnabled === 'boolean' ? o.eveningPrepEnabled : d.eveningPrepEnabled,
    eveningPrepTime: isValidHHMM(o.eveningPrepTime) ? o.eveningPrepTime : d.eveningPrepTime,
    lectureReminderEnabled: typeof o.lectureReminderEnabled === 'boolean' ? o.lectureReminderEnabled : d.lectureReminderEnabled,
    lectureReminderMinutesBefore: Math.max(1, Math.min(180, mins)),
    geminiModel: str(o.geminiModel).trim().slice(0, 80),
  };
  return { settings, legacyApiKey: str(o.geminiApiKey).trim() };
}

// ======================= health data sanitizers =======================
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

function sanitizeExercises(raw: unknown): PlanExercise[] {
  const used = new Set<string>();
  const out: PlanExercise[] = [];
  for (const r of arr(raw)) {
    if (!r || typeof r !== 'object') continue;
    const o = rec(r);
    const sets: SetPlan[] = [];
    const su = new Set<string>();
    for (const s of arr(o.sets)) { if (!s || typeof s !== 'object') continue; const so = rec(s); sets.push({ id: uniqueId(so.id, su), weight: numOrNull(so.weight), reps: numOrNull(so.reps) }); }
    out.push({ id: uniqueId(o.id, used), name: str(o.name), sets, note: optStr(o.note) });
  }
  return out;
}

export function sanitizeFitness(raw: unknown): FitnessState {
  const base = defaultFitness();
  const o = rec(raw);
  const used = new Set<string>();
  const plan: PlanDay[] = arr(o.plan).filter((d) => d && typeof d === 'object').map((d) => { const x = rec(d); return { id: uniqueId(x.id, used), title: str(x.title) || 'Day', exercises: sanitizeExercises(x.exercises) }; });
  const s = rec(o.settings);
  const mins = typeof s.notifyLeadMinutes === 'number' ? Math.max(0, Math.min(180, Math.round(s.notifyLeadMinutes))) : base.settings.notifyLeadMinutes;
  const wd = normalizeDayToken(s.checkinWeekday) ?? base.settings.checkinWeekday;
  return {
    plan,
    nextDayIndex: typeof o.nextDayIndex === 'number' && o.nextDayIndex >= 0 ? Math.floor(o.nextDayIndex) : 0,
    planStartDate: isDateKey(o.planStartDate) ? o.planStartDate : null,
    settings: {
      enabled: typeof s.enabled === 'boolean' ? s.enabled : base.settings.enabled,
      gymStart: isValidHHMM(s.gymStart) ? s.gymStart : base.settings.gymStart,
      gymEnd: isValidHHMM(s.gymEnd) ? s.gymEnd : base.settings.gymEnd,
      notifyLeadMinutes: mins,
      checkinEnabled: typeof s.checkinEnabled === 'boolean' ? s.checkinEnabled : base.settings.checkinEnabled,
      checkinWeekday: DAYS_OF_WEEK.includes(wd) ? wd : base.settings.checkinWeekday,
      checkinTime: isValidHHMM(s.checkinTime) ? s.checkinTime : base.settings.checkinTime,
      reportDay: typeof s.reportDay === 'number' && s.reportDay >= 0 && s.reportDay <= 28 ? Math.floor(s.reportDay) : base.settings.reportDay,
      reportEnabled: typeof s.reportEnabled === 'boolean' ? s.reportEnabled : base.settings.reportEnabled,
    },
  };
}

export function sanitizeGymLog(raw: unknown): { items: GymLogEntry[]; dropped: number } {
  const items: GymLogEntry[] = []; let dropped = 0; const seen = new Set<string>();
  for (const r of arr(raw)) {
    const o = rec(r);
    if (!isDateKey(o.date) || seen.has(o.date as string) || !(o.status === 'ready' || o.status === 'done' || o.status === 'rest')) { dropped++; continue; }
    seen.add(o.date as string);
    items.push({ date: o.date as string, status: o.status, dayIndex: typeof o.dayIndex === 'number' ? Math.max(0, Math.floor(o.dayIndex)) : 0, dayTitle: str(o.dayTitle) || 'Day', exercises: sanitizeExercises(o.exercises), updatedAt: str(o.updatedAt) || new Date(0).toISOString() });
  }
  return { items: items.sort((a, b) => (a.date < b.date ? -1 : 1)), dropped };
}

export function sanitizeManualPRs(raw: unknown): ManualPR[] {
  const used = new Set<string>(); const out: ManualPR[] = [];
  for (const r of arr(raw)) { const o = rec(r); const w = numOrNull(o.weight), re = numOrNull(o.reps); if (!str(o.exercise).trim() || !w || !re || !isDateKey(o.date)) continue; out.push({ id: uniqueId(o.id, used), exercise: str(o.exercise).trim(), weight: w, reps: re, date: o.date as string }); }
  return out;
}

export function sanitizeCheckins(raw: unknown): BodyCheckin[] {
  const used = new Set<string>(); const out: BodyCheckin[] = [];
  for (const r of arr(raw)) { const o = rec(r); if (!isDateKey(o.date)) continue; out.push({ id: uniqueId(o.id, used), date: o.date as string, weightKg: numOrNull(o.weightKg), waistCm: numOrNull(o.waistCm), muacCm: numOrNull(o.muacCm), chestCm: numOrNull(o.chestCm), heightCm: numOrNull(o.heightCm), note: optStr(o.note) }); }
  return out;
}

export function sanitizeTaskLog(raw: unknown): TaskLogEntry[] {
  const seen = new Set<string>(); const out: TaskLogEntry[] = [];
  for (const r of arr(raw)) { const o = rec(r); const id = str(o.taskId); if (!isDateKey(o.date) || !id || !(o.status === 'done' || o.status === 'skipped')) continue; const k = `${o.date}|${id}`; if (seen.has(k)) continue; seen.add(k); out.push({ date: o.date as string, taskId: id, title: str(o.title) || 'Task', status: o.status }); }
  return out;
}

function sanitizeQuestions(raw: unknown): LogQuestion[] {
  const used = new Set<string>(); const out: LogQuestion[] = [];
  for (const r of arr(raw)) { const o = rec(r); const label = str(o.label).trim(); if (!label) continue; const type = o.type === 'number' || o.type === 'text' || o.type === 'yesno' ? o.type : 'text'; out.push({ id: uniqueId(o.id, used), label, type, unit: optStr(o.unit), detailLabel: optStr(o.detailLabel) }); }
  return out;
}

export function sanitizeDailyLog(raw: unknown): DailyLogState {
  const base = defaultDailyLog();
  if (!raw || typeof raw !== 'object') return base;
  const o = rec(raw);
  const questions = Array.isArray(o.questions) ? sanitizeQuestions(o.questions) : DEFAULT_QUESTIONS.map((q) => ({ ...q }));
  const entries: DailyLogEntry[] = [];
  const seen = new Set<string>();
  for (const r of arr(o.entries)) {
    const e = rec(r);
    if (!isDateKey(e.date) || seen.has(e.date as string)) continue;
    seen.add(e.date as string);
    const answers: Record<string, LogAnswer> = {};
    for (const [k, v] of Object.entries(rec(e.answers))) { const a = rec(v); answers[k] = { value: str(a.value), detail: optStr(a.detail) }; }
    entries.push({ date: e.date as string, answers, extraQuestions: sanitizeQuestions(e.extraQuestions) });
  }
  return { questions, entries: entries.sort((a, b) => (a.date < b.date ? -1 : 1)), notifyEnabled: typeof o.notifyEnabled === 'boolean' ? o.notifyEnabled : base.notifyEnabled, notifyTime: isValidHHMM(o.notifyTime) ? o.notifyTime : base.notifyTime };
}

export function sanitizeProfile(raw: unknown): Profile {
  const o = rec(raw);
  return { name: str(o.name).trim().slice(0, 60), age: numOrNull(o.age), heightCm: numOrNull(o.heightCm), goalWeightKg: numOrNull(o.goalWeightKg), notes: str(o.notes).slice(0, 500) };
}

export function sanitizePhotos(raw: unknown): PhotoEntry[] {
  const used = new Set<string>(); const out: PhotoEntry[] = [];
  for (const r of arr(raw)) { const o = rec(r); if (!isDateKey(o.date) || !str(o.pose).trim()) continue; out.push({ id: uniqueId(o.id, used), date: o.date as string, pose: str(o.pose).trim(), createdAt: str(o.createdAt) || new Date(0).toISOString() }); }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
const strList = (v: unknown): string[] => arr(v).filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.trim());
export function sanitizeAnalysis(raw: unknown): AiAnalysis | null {
  const o = rec(raw);
  if (typeof o.summary !== 'string') return null;
  return { summary: o.summary.trim(), wins: strList(o.wins), improvements: strList(o.improvements), photoNotes: strList(o.photoNotes), nextFocus: strList(o.nextFocus) };
}
export function sanitizeReports(raw: unknown): ReportCacheEntry[] {
  const out: ReportCacheEntry[] = [];
  for (const r of arr(raw)) { const o = rec(r); const a = sanitizeAnalysis(o.analysis); if (!/^\d{4}-\d{2}$/.test(str(o.monthKey)) || !a) continue; out.push({ monthKey: str(o.monthKey), generatedAt: str(o.generatedAt), analysis: a }); }
  return out;
}
