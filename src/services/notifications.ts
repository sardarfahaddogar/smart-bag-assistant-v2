import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import { MAX_NOTIFICATIONS, PlanInput, planNotifications, PlannedNotification, PlanResult } from '../logic/notificationPlan';
import { NotificationSummaryPayload } from '../types';

export type PermissionState = 'granted' | 'denied' | 'undetermined';
const CHANNEL_ID = 'default';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Android needs a channel (and on Android 13+ one must exist before the permission prompt). */
export async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Smart Bag Assistant',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 120, 200],
      lightColor: '#38BDF8',
    });
  } catch { /* non-fatal */ }
}

function toState(p: Notifications.NotificationPermissionsStatus): PermissionState {
  if (p.granted || p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) return 'granted';
  return p.status === 'undetermined' ? 'undetermined' : 'denied';
}

export async function getPermissionState(): Promise<PermissionState> {
  try {
    return toState(await Notifications.getPermissionsAsync());
  } catch {
    return 'undetermined';
  }
}

export async function requestPermission(): Promise<PermissionState> {
  await ensureAndroidChannel();
  try {
    const current = await Notifications.getPermissionsAsync();
    if (toState(current) === 'granted') return 'granted';
    if (current.canAskAgain === false) return 'denied';
    return toState(await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } }));
  } catch {
    return 'undetermined';
  }
}

export function openOsSettings(): Promise<void> {
  return Linking.openSettings().catch(() => undefined);
}

function toRequest(n: PlannedNotification): Notifications.NotificationRequestInput {
  const t = n.trigger;
  const channel = Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {};
  const trigger: Notifications.NotificationTriggerInput =
    t.type === 'weekly'
      ? { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: t.weekday, hour: t.hour, minute: t.minute, ...channel }
      : t.type === 'daily'
        ? { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: t.hour, minute: t.minute, ...channel }
        : { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(t.epochMs), ...channel };
  return {
    identifier: n.id,
    content: { title: n.title, body: n.body, sound: true, data: { ...n.data } },
    trigger,
  };
}

let queue: Promise<unknown> = Promise.resolve();
let generation = 0;

export interface SyncResult {
  scheduled: number;
  plan: PlanResult | null;
  failed: number;
  skipped: 'no_permission' | 'superseded' | null;
}

/**
 * Cancels everything and schedules the plan. Calls are serialized and a newer call supersedes an older one,
 * so quick consecutive edits can never leave duplicates behind.
 */
export function syncAllNotifications(input: PlanInput, permission: PermissionState, now: Date = new Date()): Promise<SyncResult> {
  const myGen = ++generation;
  const run = async (): Promise<SyncResult> => {
    if (myGen !== generation) return { scheduled: 0, plan: null, failed: 0, skipped: 'superseded' };
    if (permission !== 'granted') {
      try { await Notifications.cancelAllScheduledNotificationsAsync(); } catch { /* ignore */ }
      return { scheduled: 0, plan: null, failed: 0, skipped: 'no_permission' };
    }
    await ensureAndroidChannel();
    await Notifications.cancelAllScheduledNotificationsAsync();
    const plan = planNotifications(input, now);
    let scheduled = 0;
    let failed = 0;
    for (const n of plan.planned) {
      if (myGen !== generation) return { scheduled, plan, failed, skipped: 'superseded' };
      try {
        await Notifications.scheduleNotificationAsync(toRequest(n));
        scheduled += 1;
      } catch {
        failed += 1;
      }
    }
    return { scheduled, plan, failed, skipped: null };
  };
  const p = queue.then(run, run);
  queue = p.catch(() => undefined);
  return p;
}

export async function sendTestNotification(): Promise<void> {
  await ensureAndroidChannel();
  const channel = Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {};
  const data: NotificationSummaryPayload = {
    kind: 'custom',
    title: 'Test notification',
    subtitle: 'Notifications are working',
    items: ['This is how your alerts will look.'],
    targetTab: 'focus',
  };
  await Notifications.scheduleNotificationAsync({
    identifier: 'test-notification',
    content: { title: 'Smart Bag Assistant', body: 'Test notification — alerts are working.', sound: true, data: { ...data } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 2, ...channel },
  });
}

/** Stable key for "have I handled this tap already": repeating notifications share an identifier, so the delivery time is included. */
export function responseKey(r: Notifications.NotificationResponse): string {
  return `${r.notification.request.identifier}|${r.notification.date}|${r.actionIdentifier}`;
}

export function parsePayload(data: unknown): NotificationSummaryPayload | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (typeof d.title !== 'string' || !Array.isArray(d.items)) return null;
  const kinds = ['morning_bag', 'evening_prep', 'lecture', 'routine', 'custom', 'gym_start', 'gym_end', 'weekly_checkin', 'daily_log', 'monthly_report'];
  return {
    kind: (kinds.includes(String(d.kind)) ? d.kind : 'custom') as NotificationSummaryPayload['kind'],
    title: d.title,
    subtitle: typeof d.subtitle === 'string' ? d.subtitle : '',
    items: d.items.filter((x): x is string => typeof x === 'string'),
    targetTab: d.targetTab === 'college' ? 'college' : d.targetTab === 'fitness' ? 'fitness' : 'focus',
    refId: typeof d.refId === 'string' ? d.refId : undefined,
  };
}

export { MAX_NOTIFICATIONS };
