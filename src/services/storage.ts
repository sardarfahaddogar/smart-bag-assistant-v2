import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AppSettings, BodyCheckin, CustomReminder, DailyLogState, DEFAULT_SETTINGS, FitnessState, GymLogEntry, Lecture,
  ManualPR, PhotoEntry, Profile, ReportCacheEntry, RoutineTask, TaskLogEntry,
} from '../types';
import { defaultFitness } from '../logic/fitness';
import { defaultDailyLog } from '../logic/health';
import {
  normalizeSettings, sanitizeCheckins, sanitizeDailyLog, sanitizeFitness, sanitizeGymLog, sanitizeLectures, sanitizeManualPRs,
  sanitizePhotos, sanitizeProfile, sanitizeReminders, sanitizeReports, sanitizeRoutine, sanitizeTaskLog,
} from '../logic/validate';

// Keys are unchanged from earlier versions so existing saved data keeps loading (backward compatible).
export const STORAGE_KEYS = {
  LECTURES: '@bagassist_lectures_v1',
  ROUTINE: '@bagassist_routine_v1',
  REMINDERS: '@bagassist_reminders_v1',
  SETTINGS: '@bagassist_settings_v1',
} as const;

export interface LoadedAppData {
  lectures: Lecture[];
  routineTasks: RoutineTask[];
  reminders: CustomReminder[];
  settings: AppSettings;
  /** An API key found in old plaintext settings; the provider moves it into the secure keychain. */
  legacyApiKey: string;
  /** Human-readable notes about repaired / backed-up data. */
  problems: string[];
}

async function backupRaw(key: string, raw: string): Promise<void> {
  try {
    await AsyncStorage.setItem(`${key}.backup.${Date.now()}`, raw);
  } catch { /* best effort */ }
}

function parseJson(raw: string | null): { ok: true; value: unknown } | { ok: false } {
  if (raw === null || raw === undefined) return { ok: true, value: undefined };
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false };
  }
}

/**
 * Loads everything. THROWS if AsyncStorage itself cannot be read — the caller must then NOT write defaults
 * over the stored data. Corrupt values are copied to a ".backup.<time>" key before defaults are used.
 */
export async function loadAppData(): Promise<LoadedAppData> {
  const entries = await AsyncStorage.multiGet([
    STORAGE_KEYS.LECTURES,
    STORAGE_KEYS.ROUTINE,
    STORAGE_KEYS.REMINDERS,
    STORAGE_KEYS.SETTINGS,
  ]);
  const map = new Map<string, string | null>(entries.map(([k, v]) => [k, v]));
  const problems: string[] = [];

  const readList = async <T,>(
    key: string,
    label: string,
    sanitize: (raw: unknown) => { items: T[]; dropped: number }
  ): Promise<T[]> => {
    const raw = map.get(key) ?? null;
    const parsed = parseJson(raw);
    if (!parsed.ok) {
      await backupRaw(key, raw as string);
      problems.push(`${label} data was unreadable; a backup copy was kept.`);
      return [];
    }
    if (parsed.value === undefined) return [];
    const { items, dropped } = sanitize(parsed.value);
    if (dropped > 0) {
      await backupRaw(key, raw as string);
      problems.push(`${dropped} invalid ${label.toLowerCase()} entr${dropped === 1 ? 'y was' : 'ies were'} skipped; a backup copy was kept.`);
    }
    return items;
  };

  const lectures = await readList(STORAGE_KEYS.LECTURES, 'Timetable', sanitizeLectures);
  const routineTasks = await readList(STORAGE_KEYS.ROUTINE, 'Routine', sanitizeRoutine);
  const reminders = await readList(STORAGE_KEYS.REMINDERS, 'Reminder', sanitizeReminders);

  let settings: AppSettings = DEFAULT_SETTINGS;
  let legacyApiKey = '';
  const rawSettings = map.get(STORAGE_KEYS.SETTINGS) ?? null;
  const ps = parseJson(rawSettings);
  if (!ps.ok) {
    await backupRaw(STORAGE_KEYS.SETTINGS, rawSettings as string);
    problems.push('Settings were unreadable; defaults were used and a backup copy was kept.');
  } else if (ps.value !== undefined) {
    const n = normalizeSettings(ps.value);
    settings = n.settings;
    legacyApiKey = n.legacyApiKey;
  }
  return { lectures, routineTasks, reminders, settings, legacyApiKey, problems };
}

// ---- serialized writes (keeps order, never overlaps) ----
let chain: Promise<void> = Promise.resolve();
let onWriteError: ((e: unknown) => void) | null = null;

export function setWriteErrorHandler(fn: ((e: unknown) => void) | null): void {
  onWriteError = fn;
}

function write(key: string, value: unknown): Promise<void> {
  const json = JSON.stringify(value);
  chain = chain
    .then(() => AsyncStorage.setItem(key, json))
    .catch((e) => {
      if (onWriteError) onWriteError(e);
    });
  return chain;
}

export const saveLectures = (v: Lecture[]) => write(STORAGE_KEYS.LECTURES, v);
export const saveRoutine = (v: RoutineTask[]) => write(STORAGE_KEYS.ROUTINE, v);
export const saveReminders = (v: CustomReminder[]) => write(STORAGE_KEYS.REMINDERS, v);
export const saveSettings = (v: AppSettings) => write(STORAGE_KEYS.SETTINGS, v);

export async function clearAllAppData(): Promise<void> {
  await chain;
  const all = await AsyncStorage.getAllKeys();
  const photoKeys = all.filter((k) => k.startsWith(PHOTO_PREFIX));
  await AsyncStorage.multiRemove([...Object.values(STORAGE_KEYS), ...Object.values(HEALTH_KEYS), ...photoKeys]);
}

// ======================= health / fitness data =======================
export const HEALTH_KEYS = {
  FITNESS: '@bagassist_fitness_v1',
  GYMLOG: '@bagassist_gymlog_v1',
  PRS: '@bagassist_prs_v1',
  CHECKINS: '@bagassist_checkins_v1',
  TASKLOG: '@bagassist_tasklog_v1',
  DAILYLOG: '@bagassist_dailylog_v1',
  PROFILE: '@bagassist_profile_v1',
  PHOTOS: '@bagassist_photos_v1',
  REPORTS: '@bagassist_reports_v1',
} as const;
export const PHOTO_PREFIX = '@bagassist_photo_data_';

export interface LoadedHealthData {
  fitness: FitnessState; gymLog: GymLogEntry[]; manualPRs: ManualPR[]; checkins: BodyCheckin[]; taskLog: TaskLogEntry[];
  dailyLog: DailyLogState; profile: Profile; photos: PhotoEntry[]; reports: ReportCacheEntry[]; problems: string[];
}

/** Same safety rules as loadAppData: throws if storage can't be read; corrupt values are backed up first. */
export async function loadHealthData(): Promise<LoadedHealthData> {
  const keys = Object.values(HEALTH_KEYS);
  const map = new Map<string, string | null>((await AsyncStorage.multiGet(keys)).map(([k, v]) => [k, v]));
  const problems: string[] = [];
  const read = async <T,>(key: string, label: string, fallback: () => T, sanitize: (raw: unknown) => T): Promise<T> => {
    const raw = map.get(key) ?? null;
    const parsed = parseJson(raw);
    if (!parsed.ok) { await backupRaw(key, raw as string); problems.push(`${label} data was unreadable; a backup copy was kept.`); return fallback(); }
    return parsed.value === undefined ? fallback() : sanitize(parsed.value);
  };
  const gym = await read(HEALTH_KEYS.GYMLOG, 'Gym history', () => ({ items: [] as GymLogEntry[], dropped: 0 }), sanitizeGymLog);
  if (gym.dropped) { await backupRaw(HEALTH_KEYS.GYMLOG, map.get(HEALTH_KEYS.GYMLOG) as string); problems.push(`${gym.dropped} damaged gym history entr${gym.dropped === 1 ? 'y was' : 'ies were'} skipped; a backup copy was kept.`); }
  return {
    fitness: await read(HEALTH_KEYS.FITNESS, 'Fitness plan', defaultFitness, sanitizeFitness),
    gymLog: gym.items,
    manualPRs: await read(HEALTH_KEYS.PRS, 'Records', () => [], sanitizeManualPRs),
    checkins: await read(HEALTH_KEYS.CHECKINS, 'Check-in', () => [], sanitizeCheckins),
    taskLog: await read(HEALTH_KEYS.TASKLOG, 'Task log', () => [], sanitizeTaskLog),
    dailyLog: await read(HEALTH_KEYS.DAILYLOG, 'Daily log', defaultDailyLog, sanitizeDailyLog),
    profile: await read(HEALTH_KEYS.PROFILE, 'Profile', () => sanitizeProfile({}), sanitizeProfile),
    photos: await read(HEALTH_KEYS.PHOTOS, 'Photo list', () => [], sanitizePhotos),
    reports: await read(HEALTH_KEYS.REPORTS, 'Report', () => [], sanitizeReports),
    problems,
  };
}
export const saveFitness = (v: FitnessState) => write(HEALTH_KEYS.FITNESS, v);
export const saveGymLog = (v: GymLogEntry[]) => write(HEALTH_KEYS.GYMLOG, v);
export const saveManualPRs = (v: ManualPR[]) => write(HEALTH_KEYS.PRS, v);
export const saveCheckins = (v: BodyCheckin[]) => write(HEALTH_KEYS.CHECKINS, v);
export const saveTaskLog = (v: TaskLogEntry[]) => write(HEALTH_KEYS.TASKLOG, v);
export const saveDailyLog = (v: DailyLogState) => write(HEALTH_KEYS.DAILYLOG, v);
export const saveProfile = (v: Profile) => write(HEALTH_KEYS.PROFILE, v);
export const savePhotos = (v: PhotoEntry[]) => write(HEALTH_KEYS.PHOTOS, v);
export const saveReports = (v: ReportCacheEntry[]) => write(HEALTH_KEYS.REPORTS, v);
