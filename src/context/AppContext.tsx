import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useColorScheme } from 'react-native';
import { getThemePalette, ThemePalette } from '../theme';
import { AppSettings, CustomReminder, DEFAULT_SETTINGS, Lecture, RoutineTask } from '../types';
import { expireReminders } from '../logic/reminders';
import { lectureKey, LectureInput } from '../logic/timetable';
import { makeId } from '../logic/validate';
import {
  clearAllAppData, loadAppData, saveLectures, saveReminders, saveRoutine, saveSettings, setWriteErrorHandler,
} from '../services/storage';
import { clearApiKey, getApiKey, KeySource, saveApiKey } from '../services/secureKey';

export type AppStatus = 'loading' | 'ready' | 'error';

export interface CoreData { lectures: Lecture[]; routineTasks: RoutineTask[]; reminders: CustomReminder[]; settings: AppSettings }

export interface AppContextValue {
  status: AppStatus;
  loadError: string | null;
  problems: string[];
  retryLoad: () => void;
  persistError: string | null;
  clearPersistError: () => void;

  lectures: Lecture[];
  routineTasks: RoutineTask[];
  reminders: CustomReminder[];
  settings: AppSettings;

  addLecture: (l: LectureInput) => void;
  addLectures: (items: LectureInput[]) => number;
  updateLecture: (l: Lecture) => void;
  deleteLecture: (id: string) => void;

  addRoutineTask: (t: Omit<RoutineTask, 'id'>) => void;
  addRoutineBatch: (items: Array<Omit<RoutineTask, 'id'>>) => number;
  updateRoutineTask: (t: RoutineTask) => void;
  deleteRoutineTask: (id: string) => void;
  toggleRoutineTask: (id: string) => void;

  addReminder: (r: Omit<CustomReminder, 'id'>) => void;
  updateReminder: (r: CustomReminder) => void;
  deleteReminder: (id: string) => void;
  toggleReminder: (id: string) => boolean;

  updateSettings: (patch: Partial<AppSettings>) => void;
  resetAllData: () => Promise<void>;
  restoreCore: (d: CoreData) => void;

  keyStatus: KeySource;
  saveGeminiKey: (key: string) => Promise<void>;
  removeGeminiKey: () => Promise<void>;
}

const AppCtx = createContext<AppContextValue | null>(null);
const ThemeCtx = createContext<ThemePalette>(getThemePalette('dark', 'glass'));

export function useApp(): AppContextValue {
  const v = useContext(AppCtx);
  if (!v) throw new Error('useApp must be used inside <AppProvider>');
  return v;
}
export const useTheme = (): ThemePalette => useContext(ThemeCtx);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemScheme = useColorScheme();
  const [status, setStatus] = useState<AppStatus>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [persistError, setPersistError] = useState<string | null>(null);

  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [routineTasks, setRoutineTasks] = useState<RoutineTask[]>([]);
  const [reminders, setReminders] = useState<CustomReminder[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [keyStatus, setKeyStatus] = useState<KeySource>('none');
  const [loadTick, setLoadTick] = useState(0);

  const writesEnabled = useRef(false);
  const settingsBlocked = useRef(false);
  const lecturesRef = useRef(lectures);
  const routineRef = useRef(routineTasks);
  const remindersRef = useRef(reminders);
  lecturesRef.current = lectures;
  routineRef.current = routineTasks;
  remindersRef.current = reminders;

  const palette = useMemo(() => getThemePalette(settings.theme, settings.surfaceAppearance, systemScheme), [settings.theme, settings.surfaceAppearance, systemScheme]);

  // ---------- hydration (never overwrites stored data when loading fails) ----------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setStatus('loading');
      setLoadError(null);
      writesEnabled.current = false;
      try {
        const data = await loadAppData();
        if (cancelled) return;
        const notes = [...data.problems];
        settingsBlocked.current = false;
        if (data.legacyApiKey) {
          try { await saveApiKey(data.legacyApiKey); }
          catch { settingsBlocked.current = true; notes.push('Your saved API key could not be moved to secure storage. Please re-enter it in Settings.'); }
        }
        setLectures(data.lectures);
        setRoutineTasks(data.routineTasks);
        setReminders(expireReminders(data.reminders, new Date()).list);
        setSettings(data.settings);
        setProblems(notes);
        try { setKeyStatus((await getApiKey()).source); } catch { /* keep default */ }
        writesEnabled.current = true;
        setStatus('ready');
      } catch {
        if (cancelled) return;
        writesEnabled.current = false;
        setLoadError('Your saved data could not be read from this device. Nothing has been changed or deleted.');
        setStatus('error');
      }
    })();
    return () => { cancelled = true; };
  }, [loadTick]);
  const retryLoad = useCallback(() => setLoadTick((t) => t + 1), []);

  useEffect(() => {
    setWriteErrorHandler(() => setPersistError('Your latest changes could not be saved to this device.'));
    return () => setWriteErrorHandler(null);
  }, []);

  useEffect(() => { if (status === 'ready' && writesEnabled.current) void saveLectures(lectures); }, [lectures, status]);
  useEffect(() => { if (status === 'ready' && writesEnabled.current) void saveRoutine(routineTasks); }, [routineTasks, status]);
  useEffect(() => { if (status === 'ready' && writesEnabled.current) void saveReminders(reminders); }, [reminders, status]);
  useEffect(() => { if (status === 'ready' && writesEnabled.current && !settingsBlocked.current) void saveSettings(settings); }, [settings, status]);

  // expire one-time reminders while the app is open
  useEffect(() => {
    if (status !== 'ready') return;
    const sweep = () => setReminders((prev) => { const r = expireReminders(prev, new Date()); return r.changed ? r.list : prev; });
    const timer = setInterval(sweep, 30_000);
    return () => clearInterval(timer);
  }, [status]);

  // ---------- actions (pure updaters) ----------
  const addLecture = useCallback((l: LectureInput) => setLectures((p) => [...p, { ...l, id: makeId() }]), []);
  const addLectures = useCallback((items: LectureInput[]) => {
    const seen = new Set(lecturesRef.current.map((l) => lectureKey(l.day, l.startTime, l.subject)));
    const fresh: Lecture[] = [];
    for (const it of items) { const k = lectureKey(it.day, it.startTime, it.subject); if (seen.has(k)) continue; seen.add(k); fresh.push({ ...it, id: makeId() }); }
    if (fresh.length) setLectures((p) => [...p, ...fresh]);
    return fresh.length;
  }, []);
  const updateLecture = useCallback((l: Lecture) => setLectures((p) => p.map((x) => (x.id === l.id ? l : x))), []);
  const deleteLecture = useCallback((id: string) => setLectures((p) => p.filter((x) => x.id !== id)), []);

  const addRoutineTask = useCallback((t: Omit<RoutineTask, 'id'>) => setRoutineTasks((p) => [...p, { ...t, id: makeId() }]), []);
  const addRoutineBatch = useCallback((items: Array<Omit<RoutineTask, 'id'>>) => {
    const seen = new Set(routineRef.current.map((t) => `${t.title.toLowerCase()}|${t.time}`));
    const fresh: RoutineTask[] = [];
    for (const it of items) { const k = `${it.title.toLowerCase()}|${it.time}`; if (seen.has(k)) continue; seen.add(k); fresh.push({ ...it, id: makeId() }); }
    if (fresh.length) setRoutineTasks((p) => [...p, ...fresh]);
    return fresh.length;
  }, []);
  const updateRoutineTask = useCallback((t: RoutineTask) => setRoutineTasks((p) => p.map((x) => (x.id === t.id ? t : x))), []);
  const deleteRoutineTask = useCallback((id: string) => setRoutineTasks((p) => p.filter((x) => x.id !== id)), []);
  const toggleRoutineTask = useCallback((id: string) => setRoutineTasks((p) => p.map((x) => (x.id === id ? { ...x, enabled: !x.enabled } : x))), []);

  const addReminder = useCallback((r: Omit<CustomReminder, 'id'>) => setReminders((p) => [...p, { ...r, id: makeId() }]), []);
  const updateReminder = useCallback((r: CustomReminder) => setReminders((p) => p.map((x) => (x.id === r.id ? r : x))), []);
  const deleteReminder = useCallback((id: string) => setReminders((p) => p.filter((x) => x.id !== id)), []);
  const toggleReminder = useCallback((id: string): boolean => {
    const r = remindersRef.current.find((x) => x.id === id);
    if (!r) return true;
    if (!r.enabled && new Date(r.dateISO).getTime() <= Date.now()) return false;
    setReminders((p) => p.map((x) => (x.id === id ? { ...x, enabled: !x.enabled } : x)));
    return true;
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => { settingsBlocked.current = false; setSettings((p) => ({ ...p, ...patch })); }, []);
  const resetAllData = useCallback(async () => {
    await clearAllAppData();
    setLectures([]); setRoutineTasks([]); setReminders([]); setSettings(DEFAULT_SETTINGS);
    settingsBlocked.current = false;
  }, []);
  const restoreCore = useCallback((d: CoreData) => {
    settingsBlocked.current = false;
    setLectures(d.lectures); setRoutineTasks(d.routineTasks); setReminders(expireReminders(d.reminders, new Date()).list); setSettings(d.settings);
  }, []);

  const saveGeminiKey = useCallback(async (key: string) => {
    try { await saveApiKey(key); } finally { try { setKeyStatus((await getApiKey()).source); } catch { /* ignore */ } }
  }, []);
  const removeGeminiKey = useCallback(async () => {
    await clearApiKey();
    try { setKeyStatus((await getApiKey()).source); } catch { setKeyStatus('none'); }
  }, []);
  const clearPersistError = useCallback(() => setPersistError(null), []);

  const value = useMemo<AppContextValue>(() => ({
    status, loadError, problems, retryLoad, persistError, clearPersistError,
    lectures, routineTasks, reminders, settings,
    addLecture, addLectures, updateLecture, deleteLecture,
    addRoutineTask, addRoutineBatch, updateRoutineTask, deleteRoutineTask, toggleRoutineTask,
    addReminder, updateReminder, deleteReminder, toggleReminder,
    updateSettings, resetAllData, restoreCore, keyStatus, saveGeminiKey, removeGeminiKey,
  }), [
    status, loadError, problems, retryLoad, persistError, clearPersistError, lectures, routineTasks, reminders, settings,
    addLecture, addLectures, updateLecture, deleteLecture, addRoutineTask, addRoutineBatch, updateRoutineTask, deleteRoutineTask, toggleRoutineTask,
    addReminder, updateReminder, deleteReminder, toggleReminder, updateSettings, resetAllData, restoreCore, keyStatus, saveGeminiKey, removeGeminiKey,
  ]);

  return (
    <ThemeCtx.Provider value={palette}>
      <AppCtx.Provider value={value}>{children}</AppCtx.Provider>
    </ThemeCtx.Provider>
  );
};
