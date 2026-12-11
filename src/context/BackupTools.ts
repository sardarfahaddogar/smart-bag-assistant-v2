import { useCallback } from 'react';
import { BackupData, buildBackup, ParsedBackup, parseBackup } from '../logic/backup';
import { useApp } from './AppContext';
import { useHealth } from './HealthContext';

/** Combines the core + health data for export / import / full reset. */
export function useBackupTools() {
  const app = useApp();
  const h = useHealth();
  const snapshot = useCallback((): BackupData => ({
    lectures: app.lectures, routineTasks: app.routineTasks, reminders: app.reminders, settings: app.settings,
    fitness: h.fitness, gymLog: h.gymLog, manualPRs: h.manualPRs, checkins: h.checkins, taskLog: h.taskLog,
    dailyLog: h.dailyLog, profile: h.profile, photos: h.photos, reports: h.reports,
  }), [app.lectures, app.routineTasks, app.reminders, app.settings, h.fitness, h.gymLog, h.manualPRs, h.checkins, h.taskLog, h.dailyLog, h.profile, h.photos, h.reports]);

  const buildJson = useCallback(() => buildBackup(snapshot()), [snapshot]);
  const restoreJson = useCallback((text: string): ParsedBackup => {
    const r = parseBackup(text);
    if (r.ok) { app.restoreCore(r.data); h.restoreHealth(r.data); }
    return r;
  }, [app, h]);
  const resetEverything = useCallback(async () => { await app.resetAllData(); await h.resetHealth(); }, [app, h]);
  return { snapshot, buildJson, restoreJson, resetEverything };
}
