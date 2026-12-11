import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useApp } from './AppContext';
import { useHealth } from './HealthContext';
import { useNav } from './NavContext';
import {
  ensureAndroidChannel, getPermissionState, openOsSettings, parsePayload, PermissionState, requestPermission, responseKey,
  sendTestNotification, syncAllNotifications,
} from '../services/notifications';

export interface NotifInfo { scheduled: number; wanted: number; dropped: number; failed: number }
interface NotifValue {
  permission: PermissionState;
  requestAccess: () => Promise<void>;
  info: NotifInfo | null;
  sendTest: () => Promise<void>;
}
const Ctx = createContext<NotifValue | null>(null);
export function useNotif(): NotifValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useNotif must be used inside <NotificationCoordinator>');
  return v;
}

/** Owns notification permission, (re)scheduling for ALL features, and what happens when a notification is tapped. */
export const NotificationCoordinator: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const app = useApp();
  const health = useHealth();
  const { navigate, setCard } = useNav();
  const ready = app.status === 'ready' && health.status === 'ready';

  const [permission, setPermission] = useState<PermissionState>('undetermined');
  const [info, setInfo] = useState<NotifInfo | null>(null);
  const [tick, setTick] = useState(0);
  const handled = useRef<Set<string>>(new Set());

  // permission prompt never blocks startup
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    (async () => {
      await ensureAndroidChannel();
      let s = await getPermissionState();
      if (s === 'undetermined') s = await requestPermission();
      if (!cancelled) setPermission(s);
    })();
    return () => { cancelled = true; };
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      void getPermissionState().then(setPermission);
      setTick((t) => t + 1);
    });
    return () => sub.remove();
  }, [ready]);

  const planKey = useMemo(() => JSON.stringify({
    l: app.lectures, r: app.routineTasks, c: app.reminders.filter((x) => x.enabled),
    s: [app.settings.morningBagAlertEnabled, app.settings.morningBagTime, app.settings.eveningPrepEnabled, app.settings.eveningPrepTime, app.settings.lectureReminderEnabled, app.settings.lectureReminderMinutesBefore],
    f: health.fitness.plan.length > 0, fs: health.fitness.settings, g: health.gymLog.slice(-3),
    d: [health.dailyLog.notifyEnabled, health.dailyLog.notifyTime],
  }), [app.lectures, app.routineTasks, app.reminders, app.settings, health.fitness, health.gymLog, health.dailyLog.notifyEnabled, health.dailyLog.notifyTime]);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      syncAllNotifications({
        lectures: app.lectures, routineTasks: app.routineTasks, reminders: app.reminders, settings: app.settings,
        fitness: health.fitness, gymLog: health.gymLog, dailyLog: { notifyEnabled: health.dailyLog.notifyEnabled, notifyTime: health.dailyLog.notifyTime },
      }, permission).then((res) => {
        if (res.skipped === 'superseded') return;
        setInfo(res.plan ? { scheduled: res.scheduled, wanted: res.plan.totalWanted, dropped: res.plan.droppedTotal, failed: res.failed } : null);
      }).catch(() => setInfo(null));
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, permission, planKey, tick]);

  // taps
  useEffect(() => {
    if (!ready) return;
    const handle = (r: Notifications.NotificationResponse) => {
      const key = responseKey(r);
      if (handled.current.has(key)) return;
      handled.current.add(key);
      const payload = parsePayload(r.notification.request.content.data);
      if (!payload) return;
      if (payload.kind === 'weekly_checkin') { navigate('fitness', 'checkin'); return; }
      if (payload.kind === 'monthly_report') { navigate('fitness', null); setCard(payload); return; }
      if (payload.kind === 'daily_log') { navigate('focus', 'log'); return; }
      navigate(payload.targetTab);
      setCard(payload);
    };
    try {
      const last = Notifications.getLastNotificationResponse();
      if (last) { handle(last); Notifications.clearLastNotificationResponse(); }
    } catch { /* unavailable */ }
    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    return () => sub.remove();
  }, [ready, navigate, setCard]);

  const requestAccess = useCallback(async () => {
    if ((await getPermissionState()) === 'denied') { await openOsSettings(); return; }
    setPermission(await requestPermission());
  }, []);
  const sendTest = useCallback(() => sendTestNotification(), []);

  const value = useMemo(() => ({ permission, requestAccess, info, sendTest }), [permission, requestAccess, info, sendTest]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};
