import { DateKey, FitnessState, GymLogEntry, GymStatus, ManualPR, PlanDay, PlanExercise } from '../types';
import { addDays, compareKey, keysInMonth, monthEndKey, monthStartKey } from './dates';

export const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export function defaultFitness(): FitnessState {
  return {
    plan: [],
    settings: { enabled: true, gymStart: '18:00', gymEnd: '19:30', notifyLeadMinutes: 15, checkinEnabled: true, checkinWeekday: 'Sunday', checkinTime: '09:00', reportDay: 0, reportEnabled: true },
    nextDayIndex: 0,
    planStartDate: null,
  };
}

export function planIndex(f: FitnessState): number {
  const n = f.plan.length;
  return n ? ((f.nextDayIndex % n) + n) % n : 0;
}
export function planDayAt(f: FitnessState): PlanDay | null {
  return f.plan.length ? f.plan[planIndex(f)] : null;
}

function upsert(log: GymLogEntry[], e: GymLogEntry): GymLogEntry[] {
  const out = log.filter((x) => x.date !== e.date);
  out.push(e);
  return out.sort((a, b) => compareKey(a.date, b.date));
}
export const entryOn = (log: GymLogEntry[], date: DateKey) => log.find((e) => e.date === date);

interface Result { fitness: FitnessState; log: GymLogEntry[] }

/** Start-of-gym answer "Ready": snapshots TODAY's plan day into the log (history is a copy, not a reference). */
export function gymReady(f: FitnessState, log: GymLogEntry[], date: DateKey, now: Date): Result {
  const existing = entryOn(log, date);
  if (existing && existing.status === 'ready') return { fitness: f, log };
  let fit = f;
  if (existing && existing.status === 'done') fit = { ...f, nextDayIndex: existing.dayIndex }; // undo the advance
  const day = planDayAt(fit);
  if (!day) return { fitness: f, log };
  const entry: GymLogEntry = { date, status: 'ready', dayIndex: planIndex(fit), dayTitle: day.title, exercises: clone(day.exercises), updatedAt: now.toISOString() };
  return { fitness: fit, log: upsert(log, entry) };
}

/** "Rest": no end-of-gym alert, the exercise list is cleared, the plan pointer does NOT move. */
export function gymRest(f: FitnessState, log: GymLogEntry[], date: DateKey, now: Date): Result {
  const existing = entryOn(log, date);
  let fit = f;
  if (existing && existing.status === 'done') fit = { ...f, nextDayIndex: existing.dayIndex };
  const day = planDayAt(fit);
  const entry: GymLogEntry = { date, status: 'rest', dayIndex: planIndex(fit), dayTitle: day ? day.title : 'Rest', exercises: [], updatedAt: now.toISOString() };
  return { fitness: fit, log: upsert(log, entry) };
}

/** "Done": history keeps the (optionally edited) performed sets and the plan moves to the next day. */
export function gymDone(f: FitnessState, log: GymLogEntry[], date: DateKey, now: Date, performed?: PlanExercise[]): Result {
  const existing = entryOn(log, date);
  if (existing && existing.status === 'done') {
    if (!performed) return { fitness: f, log };
    return { fitness: f, log: upsert(log, { ...existing, exercises: clone(performed), updatedAt: now.toISOString() }) };
  }
  let base = existing && existing.status === 'ready' ? existing : null;
  let dayIndex: number, title: string, exercises: PlanExercise[];
  if (base) { dayIndex = base.dayIndex; title = base.dayTitle; exercises = base.exercises; }
  else {
    const day = planDayAt(f);
    if (!day) return { fitness: f, log };
    dayIndex = planIndex(f); title = day.title; exercises = clone(day.exercises);
  }
  const n = f.plan.length || 1;
  const entry: GymLogEntry = { date, status: 'done', dayIndex, dayTitle: title, exercises: clone(performed ?? exercises), updatedAt: now.toISOString() };
  return { fitness: { ...f, nextDayIndex: (dayIndex + 1) % n }, log: upsert(log, entry) };
}

/** Back-fill a past day from the calendar. Does not move the plan pointer. */
export function gymSetPast(f: FitnessState, log: GymLogEntry[], date: DateKey, status: 'done' | 'rest', now: Date, planDayId?: string): GymLogEntry[] {
  if (status === 'rest') return upsert(log, { date, status: 'rest', dayIndex: 0, dayTitle: 'Rest', exercises: [], updatedAt: now.toISOString() });
  const idx = Math.max(0, f.plan.findIndex((d) => d.id === planDayId));
  const day = f.plan[idx];
  if (!day) return log;
  return upsert(log, { date, status: 'done', dayIndex: idx, dayTitle: day.title, exercises: clone(day.exercises), updatedAt: now.toISOString() });
}
export const gymClear = (log: GymLogEntry[], date: DateKey) => log.filter((e) => e.date !== date);

export type DayStatus = GymStatus | 'missed' | 'pending' | 'upcoming' | 'none';
export function gymStatusFor(date: DateKey, today: DateKey, log: GymLogEntry[], planStart: DateKey | null): DayStatus {
  const e = entryOn(log, date);
  if (e) return e.status === 'ready' && compareKey(date, today) < 0 ? 'missed' : e.status;
  if (compareKey(date, today) > 0) return 'upcoming';
  if (date === today) return 'pending';
  return planStart && compareKey(date, planStart) >= 0 ? 'missed' : 'none';
}

// ---------------- records ----------------
export const exKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
export interface PRRecord { exercise: string; weight: number; reps: number; date: DateKey; e1rm: number; source: 'logged' | 'manual' }
const e1rm = (w: number, r: number) => Math.round(w * (1 + r / 30) * 10) / 10;
const better = (a: { weight: number; reps: number }, b: { weight: number; reps: number } | undefined) =>
  !b || a.weight > b.weight || (a.weight === b.weight && a.reps > b.reps);

export function computePRs(log: GymLogEntry[], manual: ManualPR[], upTo?: DateKey): PRRecord[] {
  const best = new Map<string, PRRecord>();
  const consider = (name: string, weight: number, reps: number, date: DateKey, source: PRRecord['source']) => {
    if (!name.trim() || !(weight > 0) || !(reps > 0)) return;
    if (upTo && compareKey(date, upTo) > 0) return;
    const k = exKey(name);
    const cur = best.get(k);
    if (better({ weight, reps }, cur)) best.set(k, { exercise: name.trim(), weight, reps, date, e1rm: e1rm(weight, reps), source });
  };
  for (const e of log) if (e.status === 'done') for (const ex of e.exercises) for (const s of ex.sets) consider(ex.name, s.weight ?? 0, s.reps ?? 0, e.date, 'logged');
  for (const m of manual) consider(m.exercise, m.weight, m.reps, m.date, 'manual');
  return [...best.values()].sort((a, b) => a.exercise.localeCompare(b.exercise));
}

export interface ExercisePoint { date: DateKey; weight: number; reps: number; volume: number }
export function exerciseHistory(log: GymLogEntry[], name: string): ExercisePoint[] {
  const k = exKey(name);
  const out: ExercisePoint[] = [];
  for (const e of log) {
    if (e.status !== 'done') continue;
    for (const ex of e.exercises) {
      if (exKey(ex.name) !== k) continue;
      let top: { weight: number; reps: number } | undefined; let volume = 0;
      for (const s of ex.sets) { const w = s.weight ?? 0, r = s.reps ?? 0; volume += w * r; if (w > 0 && r > 0 && better({ weight: w, reps: r }, top)) top = { weight: w, reps: r }; }
      if (top) out.push({ date: e.date, weight: top.weight, reps: top.reps, volume });
    }
  }
  return out;
}

export interface FitnessMonthSummary {
  done: number; rest: number; missed: number; pending: number; trackedDays: number;
  attendancePct: number | null; totalSets: number; volumeKg: number;
  byTitle: Array<{ title: string; count: number }>; newPRs: PRRecord[];
}
export function fitnessMonthSummary(log: GymLogEntry[], manual: ManualPR[], y: number, m0: number, today: DateKey, planStart: DateKey | null): FitnessMonthSummary {
  let done = 0, rest = 0, missed = 0, pending = 0, trackedDays = 0, totalSets = 0, volumeKg = 0;
  const titles = new Map<string, number>();
  for (const k of keysInMonth(y, m0)) {
    const st = gymStatusFor(k, today, log, planStart);
    if (st === 'upcoming' || st === 'none') continue;
    trackedDays++;
    if (st === 'done') {
      done++;
      const e = entryOn(log, k) as GymLogEntry;
      titles.set(e.dayTitle, (titles.get(e.dayTitle) ?? 0) + 1);
      for (const ex of e.exercises) for (const s of ex.sets) { totalSets++; volumeKg += (s.weight ?? 0) * (s.reps ?? 0); }
    } else if (st === 'rest') rest++;
    else if (st === 'missed') missed++;
    else pending++;
  }
  const start = monthStartKey(y, m0), end = monthEndKey(y, m0);
  const before = new Map(computePRs(log, manual, addDays(start, -1)).map((r) => [exKey(r.exercise), r]));
  const newPRs = computePRs(log, manual, end).filter((r) => compareKey(r.date, start) >= 0 && better(r, before.get(exKey(r.exercise))));
  return {
    done, rest, missed, pending, trackedDays,
    attendancePct: done + missed > 0 ? Math.round((done / (done + missed)) * 100) : null,
    totalSets, volumeKg: Math.round(volumeKg),
    byTitle: [...titles.entries()].map(([title, count]) => ({ title, count })).sort((a, b) => b.count - a.count),
    newPRs,
  };
}
