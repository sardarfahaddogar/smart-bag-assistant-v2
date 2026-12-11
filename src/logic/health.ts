import { BodyCheckin, DailyLogEntry, DailyLogState, DateKey, LogAnswer, LogQuestion, RoutineTask, TaskLogEntry, TaskStatus } from '../types';
import { addDays, compareKey, keysInMonth, monthEndKey, monthStartKey } from './dates';

// ---------------- numbers ----------------
export function parseNum(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!t || !/^-?\d*\.?\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
export const fmtNum = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(Math.round(n * 100) / 100));

// ---------------- body check-ins ----------------
export const sortedCheckins = (c: BodyCheckin[]) => [...c].sort((a, b) => compareKey(a.date, b.date));
export function isCheckinDue(c: BodyCheckin[], today: DateKey): boolean {
  const last = sortedCheckins(c).pop();
  return !last || compareKey(last.date, addDays(today, -6)) < 0;
}
export function weightSeries(c: BodyCheckin[]): Array<{ date: DateKey; value: number }> {
  return sortedCheckins(c).filter((x) => x.weightKg !== null).map((x) => ({ date: x.date, value: x.weightKg as number }));
}
export interface CheckinMonthSummary {
  count: number;
  rows: Array<{ label: string; first: number | null; last: number | null; change: number | null; unit: string }>;
}
export function checkinMonthSummary(c: BodyCheckin[], y: number, m0: number): CheckinMonthSummary {
  const s = monthStartKey(y, m0), e = monthEndKey(y, m0);
  const inM = sortedCheckins(c).filter((x) => compareKey(x.date, s) >= 0 && compareKey(x.date, e) <= 0);
  const metrics: Array<[string, keyof BodyCheckin, string]> = [['Weight', 'weightKg', 'kg'], ['Waist', 'waistCm', 'cm'], ['MUAC (arm)', 'muacCm', 'cm'], ['Chest', 'chestCm', 'cm']];
  const rows = metrics.map(([label, key, unit]) => {
    const vals = inM.map((x) => x[key] as number | null).filter((v): v is number => v !== null);
    const first = vals.length ? vals[0] : null, last = vals.length ? vals[vals.length - 1] : null;
    return { label, first, last, change: first !== null && last !== null ? Math.round((last - first) * 100) / 100 : null, unit };
  });
  return { count: inM.length, rows };
}

// ---------------- routine task log ----------------
export function taskStatusOn(log: TaskLogEntry[], date: DateKey, taskId: string): TaskStatus | null {
  return log.find((e) => e.date === date && e.taskId === taskId)?.status ?? null;
}
/** status=null clears the mark. */
export function setTaskStatus(log: TaskLogEntry[], date: DateKey, task: Pick<RoutineTask, 'id' | 'title'>, status: TaskStatus | null): TaskLogEntry[] {
  const rest = log.filter((e) => !(e.date === date && e.taskId === task.id));
  return status ? [...rest, { date, taskId: task.id, title: task.title, status }] : rest;
}
export function todayProgress(tasks: RoutineTask[], log: TaskLogEntry[], date: DateKey) {
  const active = tasks.filter((t) => t.enabled);
  let done = 0, skipped = 0;
  for (const t of active) { const s = taskStatusOn(log, date, t.id); if (s === 'done') done++; else if (s === 'skipped') skipped++; }
  return { total: active.length, done, skipped, pending: active.length - done - skipped };
}
export interface TaskMonthSummary {
  done: number; skipped: number; completionPct: number | null; daysWithMarks: number;
  perTask: Array<{ title: string; done: number; skipped: number }>;
}
export function taskMonthSummary(log: TaskLogEntry[], y: number, m0: number): TaskMonthSummary {
  const s = monthStartKey(y, m0), e = monthEndKey(y, m0);
  const inM = log.filter((x) => compareKey(x.date, s) >= 0 && compareKey(x.date, e) <= 0);
  const per = new Map<string, { title: string; done: number; skipped: number }>();
  for (const x of inM) {
    const cur = per.get(x.taskId) ?? { title: x.title, done: 0, skipped: 0 };
    cur.title = x.title;
    if (x.status === 'done') cur.done++; else cur.skipped++;
    per.set(x.taskId, cur);
  }
  const done = inM.filter((x) => x.status === 'done').length;
  const skipped = inM.length - done;
  return {
    done, skipped, completionPct: inM.length ? Math.round((done / inM.length) * 100) : null,
    daysWithMarks: new Set(inM.map((x) => x.date)).size,
    perTask: [...per.values()].sort((a, b) => b.done + b.skipped - (a.done + a.skipped)),
  };
}

// ---------------- daily log (diet form) ----------------
export const DEFAULT_QUESTIONS: LogQuestion[] = [
  { id: 'q_roti', label: 'Rotis / chapatis', type: 'number', unit: 'pcs' },
  { id: 'q_paratha', label: 'Parathas', type: 'number', unit: 'pcs' },
  { id: 'q_eggs', label: 'Eggs', type: 'number', unit: 'pcs' },
  { id: 'q_banana', label: 'Bananas', type: 'number', unit: 'pcs' },
  { id: 'q_chai', label: 'Tea / chai', type: 'number', unit: 'cups' },
  { id: 'q_water', label: 'Water', type: 'number', unit: 'glasses' },
  { id: 'q_junk', label: 'Junk food today?', type: 'yesno', detailLabel: 'What did you eat?' },
  { id: 'q_notes', label: 'Anything else about today’s diet', type: 'text' },
];
export function defaultDailyLog(): DailyLogState {
  return { questions: DEFAULT_QUESTIONS.map((q) => ({ ...q })), entries: [], notifyEnabled: true, notifyTime: '22:00' };
}
export const logEntryOn = (s: DailyLogState, date: DateKey) => s.entries.find((e) => e.date === date);
export function questionsFor(s: DailyLogState, date: DateKey): LogQuestion[] {
  return [...s.questions, ...(logEntryOn(s, date)?.extraQuestions ?? [])];
}
export function saveLogEntry(s: DailyLogState, date: DateKey, answers: Record<string, LogAnswer>, extra: LogQuestion[]): DailyLogState {
  const clean: Record<string, LogAnswer> = {};
  for (const [k, a] of Object.entries(answers)) if (a.value.trim() || (a.detail ?? '').trim()) clean[k] = { value: a.value.trim(), detail: a.detail?.trim() || undefined };
  const entry: DailyLogEntry = { date, answers: clean, extraQuestions: extra };
  return { ...s, entries: [...s.entries.filter((e) => e.date !== date), entry].sort((a, b) => compareKey(a.date, b.date)) };
}
export interface LogMonthSummary {
  daysLogged: number;
  numeric: Array<{ label: string; unit: string; total: number; perDay: number; max: number }>;
  yesno: Array<{ label: string; yes: number; details: Array<{ date: DateKey; detail: string }> }>;
}
export function logMonthSummary(s: DailyLogState, y: number, m0: number): LogMonthSummary {
  const keys = new Set(keysInMonth(y, m0));
  const entries = s.entries.filter((e) => keys.has(e.date));
  const qs = new Map<string, LogQuestion>();
  for (const q of s.questions) qs.set(q.id, q);
  for (const e of entries) for (const q of e.extraQuestions) qs.set(q.id, q);
  const numeric: LogMonthSummary['numeric'] = [], yesno: LogMonthSummary['yesno'] = [];
  for (const q of qs.values()) {
    if (q.type === 'number') {
      const vals = entries.map((e) => parseNum(e.answers[q.id]?.value ?? '')).filter((v): v is number => v !== null);
      if (vals.length) { const total = vals.reduce((a, b) => a + b, 0); numeric.push({ label: q.label, unit: q.unit ?? '', total: Math.round(total * 10) / 10, perDay: Math.round((total / vals.length) * 10) / 10, max: Math.max(...vals) }); }
    } else if (q.type === 'yesno') {
      const yes = entries.filter((e) => (e.answers[q.id]?.value ?? '').toLowerCase() === 'yes');
      yesno.push({ label: q.label, yes: yes.length, details: yes.filter((e) => e.answers[q.id]?.detail).map((e) => ({ date: e.date, detail: e.answers[q.id].detail as string })) });
    }
  }
  return { daysLogged: entries.length, numeric, yesno };
}
