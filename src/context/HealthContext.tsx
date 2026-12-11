import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  AiAnalysis, BodyCheckin, DailyLogState, DateKey, FitnessSettings, FitnessState, GymLogEntry, LogAnswer, LogQuestion, ManualPR,
  PhotoEntry, PlanDay, PlanExercise, Profile, ReportCacheEntry, RoutineTask, TaskLogEntry, TaskStatus,
} from '../types';
import { defaultFitness, gymClear, gymDone, gymReady, gymRest, gymSetPast } from '../logic/fitness';
import { defaultDailyLog, saveLogEntry, setTaskStatus } from '../logic/health';
import { todayKey } from '../logic/dates';
import { makeId, sanitizeProfile } from '../logic/validate';
import {
  clearAllAppData, loadHealthData, saveCheckins, saveDailyLog, saveFitness, saveGymLog, saveManualPRs, savePhotos, saveProfile,
  saveReports, saveTaskLog,
} from '../services/storage';
import { deletePhotoData, savePhotoData } from '../services/photos';
import type { BackupData } from '../logic/backup';

export type HealthStatus = 'loading' | 'ready' | 'error';
export type HealthData = Pick<BackupData, 'fitness' | 'gymLog' | 'manualPRs' | 'checkins' | 'taskLog' | 'dailyLog' | 'profile' | 'photos' | 'reports'>;

export interface HealthContextValue extends HealthData {
  status: HealthStatus;
  loadError: string | null;
  problems: string[];
  retry: () => void;

  setPlan: (plan: PlanDay[]) => void;
  updateFitnessSettings: (patch: Partial<FitnessSettings>) => void;
  gymReady: (date?: DateKey) => void;
  gymRest: (date?: DateKey) => void;
  gymDone: (date?: DateKey, performed?: PlanExercise[]) => void;
  gymSetPast: (date: DateKey, status: 'done' | 'rest', planDayId?: string) => void;
  gymClear: (date: DateKey) => void;

  addManualPR: (p: Omit<ManualPR, 'id'>) => void;
  deleteManualPR: (id: string) => void;

  saveCheckin: (c: Omit<BodyCheckin, 'id'>) => void;
  deleteCheckin: (id: string) => void;

  markTask: (date: DateKey, task: Pick<RoutineTask, 'id' | 'title'>, status: TaskStatus | null) => void;

  saveDailyEntry: (date: DateKey, answers: Record<string, LogAnswer>, extra: LogQuestion[]) => void;
  addPermanentQuestion: (q: Omit<LogQuestion, 'id'>) => void;
  removeQuestion: (id: string) => void;
  updateDailyLogSettings: (patch: Partial<Pick<DailyLogState, 'notifyEnabled' | 'notifyTime'>>) => void;

  updateProfile: (patch: Partial<Profile>) => void;

  addPhoto: (date: DateKey, pose: string, base64: string) => Promise<PhotoEntry>;
  deletePhoto: (id: string) => Promise<void>;
  importPhoto: (entry: PhotoEntry, base64: string) => Promise<void>;

  saveAnalysis: (monthKey: string, analysis: AiAnalysis) => void;

  restoreHealth: (d: HealthData) => void;
  resetHealth: () => Promise<void>;
}

const Ctx = createContext<HealthContextValue | null>(null);
export function useHealth(): HealthContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useHealth must be used inside <HealthProvider>');
  return v;
}

export const HealthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<HealthStatus>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [tick, setTick] = useState(0);

  const [fitness, setFitness] = useState<FitnessState>(defaultFitness());
  const [gymLog, setGymLog] = useState<GymLogEntry[]>([]);
  const [manualPRs, setManualPRs] = useState<ManualPR[]>([]);
  const [checkins, setCheckins] = useState<BodyCheckin[]>([]);
  const [taskLog, setTaskLog] = useState<TaskLogEntry[]>([]);
  const [dailyLog, setDailyLog] = useState<DailyLogState>(defaultDailyLog());
  const [profile, setProfile] = useState<Profile>(sanitizeProfile({}));
  const [photos, setPhotos] = useState<PhotoEntry[]>([]);
  const [reports, setReports] = useState<ReportCacheEntry[]>([]);
  const writes = useRef(false);
  const fitRef = useRef(fitness); const logRef = useRef(gymLog); const photosRef = useRef(photos);
  fitRef.current = fitness; logRef.current = gymLog; photosRef.current = photos;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setStatus('loading'); setLoadError(null); writes.current = false;
      try {
        const d = await loadHealthData();
        if (cancelled) return;
        setFitness(d.fitness); setGymLog(d.gymLog); setManualPRs(d.manualPRs); setCheckins(d.checkins); setTaskLog(d.taskLog);
        setDailyLog(d.dailyLog); setProfile(d.profile); setPhotos(d.photos); setReports(d.reports); setProblems(d.problems);
        writes.current = true; setStatus('ready');
      } catch {
        if (cancelled) return;
        writes.current = false; setLoadError('Your fitness data could not be read from this device. Nothing has been changed or deleted.'); setStatus('error');
      }
    })();
    return () => { cancelled = true; };
  }, [tick]);

  const ok = status === 'ready';
  useEffect(() => { if (ok && writes.current) void saveFitness(fitness); }, [fitness, ok]);
  useEffect(() => { if (ok && writes.current) void saveGymLog(gymLog); }, [gymLog, ok]);
  useEffect(() => { if (ok && writes.current) void saveManualPRs(manualPRs); }, [manualPRs, ok]);
  useEffect(() => { if (ok && writes.current) void saveCheckins(checkins); }, [checkins, ok]);
  useEffect(() => { if (ok && writes.current) void saveTaskLog(taskLog); }, [taskLog, ok]);
  useEffect(() => { if (ok && writes.current) void saveDailyLog(dailyLog); }, [dailyLog, ok]);
  useEffect(() => { if (ok && writes.current) void saveProfile(profile); }, [profile, ok]);
  useEffect(() => { if (ok && writes.current) void savePhotos(photos); }, [photos, ok]);
  useEffect(() => { if (ok && writes.current) void saveReports(reports); }, [reports, ok]);

  const retry = useCallback(() => setTick((t) => t + 1), []);

  const apply = useCallback((r: { fitness: FitnessState; log: GymLogEntry[] }) => { setFitness(r.fitness); setGymLog(r.log); }, []);
  const setPlan = useCallback((plan: PlanDay[]) => setFitness((f) => ({ ...f, plan, planStartDate: f.planStartDate ?? (plan.length ? todayKey() : null) })), []);
  const updateFitnessSettings = useCallback((patch: Partial<FitnessSettings>) => setFitness((f) => ({ ...f, settings: { ...f.settings, ...patch } })), []);
  const doReady = useCallback((date?: DateKey) => apply(gymReady(fitRef.current, logRef.current, date ?? todayKey(), new Date())), [apply]);
  const doRest = useCallback((date?: DateKey) => apply(gymRest(fitRef.current, logRef.current, date ?? todayKey(), new Date())), [apply]);
  const doDone = useCallback((date?: DateKey, performed?: PlanExercise[]) => apply(gymDone(fitRef.current, logRef.current, date ?? todayKey(), new Date(), performed)), [apply]);
  const doPast = useCallback((date: DateKey, st: 'done' | 'rest', planDayId?: string) => setGymLog(gymSetPast(fitRef.current, logRef.current, date, st, new Date(), planDayId)), []);
  const doClear = useCallback((date: DateKey) => setGymLog((l) => gymClear(l, date)), []);

  const addManualPR = useCallback((p: Omit<ManualPR, 'id'>) => setManualPRs((l) => [...l, { ...p, id: makeId() }]), []);
  const deleteManualPR = useCallback((id: string) => setManualPRs((l) => l.filter((x) => x.id !== id)), []);
  const saveCheckin = useCallback((c: Omit<BodyCheckin, 'id'>) => setCheckins((l) => { const ex = l.find((x) => x.date === c.date); return [...l.filter((x) => x.date !== c.date), { ...c, id: ex?.id ?? makeId() }]; }), []);
  const deleteCheckin = useCallback((id: string) => setCheckins((l) => l.filter((x) => x.id !== id)), []);
  const markTask = useCallback((date: DateKey, task: Pick<RoutineTask, 'id' | 'title'>, st: TaskStatus | null) => setTaskLog((l) => setTaskStatus(l, date, task, st)), []);
  const saveDailyEntry = useCallback((date: DateKey, answers: Record<string, LogAnswer>, extra: LogQuestion[]) => setDailyLog((s) => saveLogEntry(s, date, answers, extra)), []);
  const addPermanentQuestion = useCallback((q: Omit<LogQuestion, 'id'>) => setDailyLog((s) => ({ ...s, questions: [...s.questions, { ...q, id: makeId() }] })), []);
  const removeQuestion = useCallback((id: string) => setDailyLog((s) => ({ ...s, questions: s.questions.filter((q) => q.id !== id) })), []);
  const updateDailyLogSettings = useCallback((patch: Partial<Pick<DailyLogState, 'notifyEnabled' | 'notifyTime'>>) => setDailyLog((s) => ({ ...s, ...patch })), []);
  const updateProfile = useCallback((patch: Partial<Profile>) => setProfile((p) => ({ ...p, ...patch })), []);

  const addPhoto = useCallback(async (date: DateKey, pose: string, base64: string) => {
    const entry: PhotoEntry = { id: makeId(), date, pose, createdAt: new Date().toISOString() };
    await savePhotoData(entry.id, base64);
    setPhotos((l) => [...l, entry]);
    return entry;
  }, []);
  const deletePhoto = useCallback(async (id: string) => { setPhotos((l) => l.filter((p) => p.id !== id)); await deletePhotoData(id); }, []);
  const importPhoto = useCallback(async (entry: PhotoEntry, base64: string) => {
    await savePhotoData(entry.id, base64);
    setPhotos((l) => (l.some((p) => p.id === entry.id) ? l : [...l, entry]));
  }, []);
  const saveAnalysis = useCallback((monthKey: string, analysis: AiAnalysis) => setReports((l) => [...l.filter((r) => r.monthKey !== monthKey), { monthKey, analysis, generatedAt: new Date().toISOString() }]), []);

  const restoreHealth = useCallback((d: HealthData) => {
    setFitness(d.fitness); setGymLog(d.gymLog); setManualPRs(d.manualPRs); setCheckins(d.checkins); setTaskLog(d.taskLog);
    setDailyLog(d.dailyLog); setProfile(d.profile); setPhotos(d.photos); setReports(d.reports);
  }, []);
  const resetHealth = useCallback(async () => {
    await clearAllAppData();
    setFitness(defaultFitness()); setGymLog([]); setManualPRs([]); setCheckins([]); setTaskLog([]); setDailyLog(defaultDailyLog());
    setProfile(sanitizeProfile({})); setPhotos([]); setReports([]);
  }, []);

  const value = useMemo<HealthContextValue>(() => ({
    status, loadError, problems, retry, fitness, gymLog, manualPRs, checkins, taskLog, dailyLog, profile, photos, reports,
    setPlan, updateFitnessSettings, gymReady: doReady, gymRest: doRest, gymDone: doDone, gymSetPast: doPast, gymClear: doClear,
    addManualPR, deleteManualPR, saveCheckin, deleteCheckin, markTask, saveDailyEntry, addPermanentQuestion, removeQuestion, updateDailyLogSettings,
    updateProfile, addPhoto, deletePhoto, importPhoto, saveAnalysis, restoreHealth, resetHealth,
  }), [
    status, loadError, problems, retry, fitness, gymLog, manualPRs, checkins, taskLog, dailyLog, profile, photos, reports,
    setPlan, updateFitnessSettings, doReady, doRest, doDone, doPast, doClear, addManualPR, deleteManualPR, saveCheckin, deleteCheckin, markTask,
    saveDailyEntry, addPermanentQuestion, removeQuestion, updateDailyLogSettings, updateProfile, addPhoto, deletePhoto, importPhoto, saveAnalysis, restoreHealth, resetHealth,
  ]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};
