import {
  AppSettings, BodyCheckin, CustomReminder, DailyLogState, FitnessState, GymLogEntry, Lecture, ManualPR,
  Profile, RoutineTask, TaskLogEntry, PhotoEntry, ReportCacheEntry,
} from '../types';
import {
  normalizeSettings, sanitizeCheckins, sanitizeDailyLog, sanitizeFitness, sanitizeGymLog, sanitizeLectures,
  sanitizeManualPRs, sanitizeProfile, sanitizeReminders, sanitizeRoutine, sanitizeTaskLog, sanitizePhotos, sanitizeReports,
} from './validate';

export const BACKUP_APP = 'smart-bag-assistant';
export const BACKUP_VERSION = 2;

export interface BackupData {
  lectures: Lecture[];
  routineTasks: RoutineTask[];
  reminders: CustomReminder[];
  settings: AppSettings;
  fitness: FitnessState;
  gymLog: GymLogEntry[];
  manualPRs: ManualPR[];
  checkins: BodyCheckin[];
  taskLog: TaskLogEntry[];
  dailyLog: DailyLogState;
  profile: Profile;
  photos: PhotoEntry[];
  reports: ReportCacheEntry[];
}

export function buildBackup(data: BackupData, now: Date = new Date()): string {
  return JSON.stringify({ app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now.toISOString(), data }, null, 1);
}

export type ParsedBackup = { ok: true; data: BackupData; warnings: string[]; exportedAt: string } | { ok: false; error: string };

/** Validates and sanitizes a pasted/imported backup. Never trusts the input shape. */
export function parseBackup(text: string): ParsedBackup {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, error: 'This is not valid JSON. Paste the full backup text.' }; }
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'The backup is empty or in the wrong format.' };
  const o = raw as Record<string, unknown>;
  if (o.app !== BACKUP_APP) return { ok: false, error: 'This does not look like a Smart Bag Assistant backup.' };
  if (typeof o.version !== 'number' || o.version > BACKUP_VERSION) return { ok: false, error: 'This backup was made by a newer version of the app.' };
  const d = (o.data && typeof o.data === 'object' ? o.data : {}) as Record<string, unknown>;
  const warnings: string[] = [];
  const lec = sanitizeLectures(d.lectures); const rt = sanitizeRoutine(d.routineTasks); const rem = sanitizeReminders(d.reminders); const gl = sanitizeGymLog(d.gymLog);
  const dropped = lec.dropped + rt.dropped + rem.dropped + gl.dropped;
  if (dropped) warnings.push(`${dropped} damaged entr${dropped === 1 ? 'y was' : 'ies were'} skipped.`);
  return {
    ok: true, warnings, exportedAt: typeof o.exportedAt === 'string' ? o.exportedAt : '',
    data: {
      lectures: lec.items, routineTasks: rt.items, reminders: rem.items, settings: normalizeSettings(d.settings).settings,
      fitness: sanitizeFitness(d.fitness), gymLog: gl.items, manualPRs: sanitizeManualPRs(d.manualPRs), checkins: sanitizeCheckins(d.checkins),
      taskLog: sanitizeTaskLog(d.taskLog), dailyLog: sanitizeDailyLog(d.dailyLog), profile: sanitizeProfile(d.profile), photos: sanitizePhotos(d.photos), reports: sanitizeReports(d.reports),
    },
  };
}
