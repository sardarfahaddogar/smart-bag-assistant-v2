import {
  AppSettings, CustomReminder, DAYS_OF_WEEK, DayOfWeek, FitnessState, GymLogEntry, Lecture,
  NotificationSummaryPayload, RoutineTask,
} from '../types';
import { dayIndex, expoWeekday, nextDay } from './days';
import { dateKey, daysInMonth, parseDateKey, shiftMonth, todayKey } from './dates';
import { entryOn } from './fitness';
import { minutesToHHMM, timeToMinutes, to12Hour } from './time';

/** iOS keeps at most 64 pending local notifications. Stay below it. */
export const MAX_NOTIFICATIONS = 60;

export type PlannedTrigger =
  | { type: 'weekly'; weekday: number; hour: number; minute: number }
  | { type: 'daily'; hour: number; minute: number }
  | { type: 'date'; epochMs: number };

export type PlanGroup = 'reminder' | 'fitness' | 'summary' | 'routine' | 'lecture';
const GROUPS: PlanGroup[] = ['reminder', 'fitness', 'summary', 'routine', 'lecture'];

export interface PlannedNotification {
  id: string;
  group: PlanGroup;
  title: string;
  body: string;
  data: NotificationSummaryPayload;
  trigger: PlannedTrigger;
  sortKey: number;
}

export interface PlanInput {
  lectures: Lecture[];
  routineTasks: RoutineTask[];
  reminders: CustomReminder[];
  settings: AppSettings;
  fitness?: FitnessState;
  gymLog?: GymLogEntry[];
  dailyLog?: { notifyEnabled: boolean; notifyTime: string };
}

export interface PlanResult {
  planned: PlannedNotification[];
  dropped: Record<PlanGroup, number>;
  droppedTotal: number;
  totalWanted: number;
}

const byStart = (a: Lecture, b: Lecture) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
const lectureLine = (l: Lecture) => `${to12Hour(l.startTime)} — ${l.subject}${l.room ? ` (${l.room})` : ''}`;
function nameList(ls: Lecture[]): string {
  const names = ls.map((l) => l.subject);
  return names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} +${names.length - 3} more`;
}
function minutesUntilNext(weekdayMonday0: number, minuteOfDay: number, now: Date): number {
  const nowDay = (now.getDay() + 6) % 7;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let diff = (weekdayMonday0 - nowDay) * 1440 + (minuteOfDay - nowMin);
  if (diff <= 0) diff += 7 * 1440;
  return diff;
}
const hm = (t: string): [number, number] => { const [h, m] = t.split(':').map(Number); return [h, m]; };

export function planNotifications(input: PlanInput, now: Date): PlanResult {
  const { lectures, routineTasks, reminders, settings } = input;
  const all: PlannedNotification[] = [];

  // --- one-time reminders ---
  for (const r of reminders) {
    if (!r.enabled) continue;
    const t = new Date(r.dateISO).getTime();
    if (Number.isNaN(t) || t <= now.getTime() + 5000) continue;
    all.push({
      id: `reminder-${r.id}`, group: 'reminder', title: r.title, body: r.notes?.trim() || 'Reminder',
      data: { kind: 'custom', title: r.title, subtitle: new Date(t).toLocaleString(), items: [r.notes?.trim() || r.title], targetTab: 'focus' },
      trigger: { type: 'date', epochMs: t }, sortKey: t,
    });
  }

  // --- fitness ---
  const fit = input.fitness;
  if (fit) {
    const fs = fit.settings;
    if (fs.enabled && fit.plan.length > 0) {
      const startMin = (((timeToMinutes(fs.gymStart) - fs.notifyLeadMinutes) % 1440) + 1440) % 1440;
      const [h, m] = hm(minutesToHHMM(startMin));
      all.push({
        id: 'gym-start', group: 'fitness', title: 'Gym time',
        body: `Gym starts at ${to12Hour(fs.gymStart)} — tap to get ready`,
        data: { kind: 'gym_start', title: 'Gym time', subtitle: `Starts ${to12Hour(fs.gymStart)}`, items: [], targetTab: 'fitness' },
        trigger: { type: 'daily', hour: h, minute: m }, sortKey: startMin,
      });
      // end-of-gym question exists ONLY for a day that was answered "Ready" (Rest => no alert)
      const today = todayKey(now);
      const e = entryOn(input.gymLog ?? [], today);
      if (e && e.status === 'ready') {
        const base = parseDateKey(today) as Date;
        const [eh, em] = hm(fs.gymEnd);
        const end = new Date(base.getFullYear(), base.getMonth(), base.getDate(), eh, em, 0, 0);
        if (timeToMinutes(fs.gymEnd) <= timeToMinutes(fs.gymStart)) end.setDate(end.getDate() + 1);
        if (end.getTime() > now.getTime() + 5000) {
          all.push({
            id: `gym-end-${today}`, group: 'fitness', title: 'Workout finished?',
            body: `Did you finish today’s ${e.dayTitle} session? Tap to answer.`,
            data: { kind: 'gym_end', title: 'Workout finished?', subtitle: e.dayTitle, items: [], targetTab: 'fitness', refId: today },
            trigger: { type: 'date', epochMs: end.getTime() }, sortKey: end.getTime() - now.getTime(),
          });
        }
      }
    }
    if (fs.checkinEnabled) {
      const [h, m] = hm(fs.checkinTime);
      all.push({
        id: 'checkin-weekly', group: 'fitness', title: 'Weekly check-in',
        body: 'Weight, waist, MUAC, chest, height and progress photos.',
        data: { kind: 'weekly_checkin', title: 'Weekly check-in', subtitle: 'Time to measure', items: [], targetTab: 'fitness' },
        trigger: { type: 'weekly', weekday: expoWeekday(fs.checkinWeekday), hour: h, minute: m },
        sortKey: minutesUntilNext(dayIndex(fs.checkinWeekday), h * 60 + m, now),
      });
    }
    if (fs.reportEnabled) {
      let added = 0;
      for (let i = 0; i < 3 && added < 2; i++) {
        const { y, m0 } = shiftMonth(now.getFullYear(), now.getMonth(), i);
        const dim = daysInMonth(y, m0);
        const day = fs.reportDay === 0 ? dim : Math.min(fs.reportDay, dim);
        const at = new Date(y, m0, day, 20, 0, 0, 0);
        if (at.getTime() <= now.getTime() + 5000) continue;
        added++;
        const mk = `${y}-${String(m0 + 1).padStart(2, '0')}`;
        all.push({
          id: `report-${mk}`, group: 'fitness', title: 'Monthly report ready',
          body: 'Your month in numbers — tap to open the report.',
          data: { kind: 'monthly_report', title: 'Monthly report', subtitle: mk, items: [], targetTab: 'fitness', refId: mk },
          trigger: { type: 'date', epochMs: at.getTime() }, sortKey: at.getTime() - now.getTime(),
        });
      }
    }
  }
  if (input.dailyLog?.notifyEnabled) {
    const [h, m] = hm(input.dailyLog.notifyTime);
    all.push({
      id: 'daily-log', group: 'fitness', title: 'Daily log',
      body: 'How was today? Fill in your diet log (rotis, eggs, chai, junk…).',
      data: { kind: 'daily_log', title: 'Daily log', subtitle: 'Tonight’s questions', items: [], targetTab: 'focus' },
      trigger: { type: 'daily', hour: h, minute: m }, sortKey: h * 60 + m,
    });
  }

  // --- class summaries: one WEEKLY trigger per weekday so every day has its own text ---
  const classesOn = (d: DayOfWeek) => lectures.filter((l) => l.day === d).sort(byStart);
  const [mh, mm] = hm(settings.morningBagTime);
  const [eh, em] = hm(settings.eveningPrepTime);
  for (const day of DAYS_OF_WEEK) {
    if (settings.morningBagAlertEnabled) {
      const ls = classesOn(day);
      if (ls.length) all.push({
        id: `morning-${day}`, group: 'summary', title: 'Morning bag check',
        body: `Pack for ${ls.length} class${ls.length === 1 ? '' : 'es'}: ${nameList(ls)}`,
        data: { kind: 'morning_bag', title: 'Morning bag check', subtitle: `${day}'s classes`, items: ls.map(lectureLine), targetTab: 'college' },
        trigger: { type: 'weekly', weekday: expoWeekday(day), hour: mh, minute: mm }, sortKey: minutesUntilNext(dayIndex(day), mh * 60 + mm, now),
      });
    }
    if (settings.eveningPrepEnabled) {
      const tomorrow = nextDay(day);
      const ls = classesOn(tomorrow);
      if (ls.length) all.push({
        id: `evening-${day}`, group: 'summary', title: 'Evening prep',
        body: `Prepare for ${tomorrow}: ${nameList(ls)}`,
        data: { kind: 'evening_prep', title: 'Evening prep', subtitle: `${tomorrow}'s classes`, items: ls.map(lectureLine), targetTab: 'college' },
        trigger: { type: 'weekly', weekday: expoWeekday(day), hour: eh, minute: em }, sortKey: minutesUntilNext(dayIndex(day), eh * 60 + em, now),
      });
    }
  }

  // --- routine tasks (DAILY) ---
  for (const t of routineTasks) {
    if (!t.enabled) continue;
    const [h, m] = hm(t.time);
    all.push({
      id: `routine-${t.id}`, group: 'routine', title: t.title, body: t.notes?.trim() || `Time for: ${t.title}`,
      data: { kind: 'routine', title: t.title, subtitle: `Daily at ${to12Hour(t.time)}`, items: [t.notes?.trim() || t.title], targetTab: 'focus', refId: t.id },
      trigger: { type: 'daily', hour: h, minute: m }, sortKey: h * 60 + m,
    });
  }

  // --- class reminders (WEEKLY) ---
  if (settings.lectureReminderEnabled) {
    const before = Math.max(1, Math.min(180, settings.lectureReminderMinutesBefore));
    for (const l of lectures) {
      let total = timeToMinutes(l.startTime) - before;
      let idx = dayIndex(l.day);
      if (total < 0) { total += 1440; idx = (idx + 6) % 7; }
      const [h, m] = hm(minutesToHHMM(total));
      all.push({
        id: `lecture-${l.id}`, group: 'lecture', title: `${l.subject} in ${before} min`,
        body: `${l.subject} starts at ${to12Hour(l.startTime)}${l.room ? ` in ${l.room}` : ''}`,
        data: { kind: 'lecture', title: l.subject, subtitle: `${l.day} · ${to12Hour(l.startTime)}–${to12Hour(l.endTime)}`, items: [lectureLine(l)], targetTab: 'college' },
        trigger: { type: 'weekly', weekday: expoWeekday(DAYS_OF_WEEK[idx]), hour: h, minute: m }, sortKey: minutesUntilNext(idx, total, now),
      });
    }
  }

  const planned: PlannedNotification[] = [];
  const dropped = { reminder: 0, fitness: 0, summary: 0, routine: 0, lecture: 0 } as Record<PlanGroup, number>;
  for (const g of GROUPS) {
    for (const n of all.filter((x) => x.group === g).sort((a, b) => a.sortKey - b.sortKey)) {
      if (planned.length < MAX_NOTIFICATIONS) planned.push(n); else dropped[g] += 1;
    }
  }
  const droppedTotal = GROUPS.reduce((a, g) => a + dropped[g], 0);
  return { planned, dropped, droppedTotal, totalWanted: all.length };
}
export { dateKey };
