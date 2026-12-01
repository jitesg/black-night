/**
 * rawangiAlertService.ts — phone alerts for "रवानगी जारी — वापसी नहीं हुई" (rules: rawangiAlert.ts).
 *  • While a रवानगी GD is open: one STICKY notification (swipe does not clear it), tap → GD list.
 *  • Reminders every 8 hours (क्षेत्र / जनपद न्यायालय) or 24 hours (बाहर) from the रवानगी time, with sound.
 *  • A वापसी GD (or deleting / re-typing the रवानगी) → sticky dismissed and reminders cancelled.
 * Synced after every GD change (gdRepo) and on app start / foreground (syncAppNotifications).
 * Privacy: the GD heading only (no body text).
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { scheduleLocalNotification, ensureAndroidChannels, ALERTS_CHANNEL } from '@/lib/reminderNotifications';
import { cancelScheduledOfKind, refreshAppBadge } from '@/lib/appBadge';
import { getOpenRawangis } from '@/lib/db/gdRepo';
import { everyHours, hhmm, reminderText, reminderTimes } from '@/lib/rawangiAlert';

export const RAWANGI_KIND = 'rawangi';
export const RAWANGI_STICKY_KIND = 'rawangi_open';
export const RAWANGI_ROUTE = '/(app)/gd';
const STICKY_ID = 'investsuite-rawangi-open';

let running: Promise<void> | null = null;

export function syncRawangiAlerts(): Promise<void> {
  const next = (running ?? Promise.resolve()).then(doSync, doSync);
  running = next.finally(() => { if (running === next) running = null; });
  return next;
}

async function dismissSticky(): Promise<void> {
  await Notifications.dismissNotificationAsync(STICKY_ID).catch(() => {});
}

async function doSync(): Promise<void> {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return;
    await cancelScheduledOfKind(RAWANGI_KIND);
    const open = await getOpenRawangis();
    const cur = open[0];
    if (!cur) { await dismissSticky(); return; }

    // sticky alert — shown once per रवानगी (not again on every sync, so no repeated sound)
    const presented = await Notifications.getPresentedNotificationsAsync().catch(() => []);
    const shown = presented.find((n) => n.request.identifier === STICKY_ID);
    if ((shown?.request.content.data as Record<string, unknown> | undefined)?.gdId !== cur.id) {
      if (shown) await dismissSticky();
      try { await ensureAndroidChannels(); } catch { /* default channel */ }
      await Notifications.scheduleNotificationAsync({
        identifier: STICKY_ID,
        content: {
          title: '🚓 रवानगी जारी — वापसी नहीं हुई',
          body: `${cur.heading ? `${cur.heading} · ` : ''}रवानगी ${hhmm(cur.at)} बजे · वापसी GD लिखते ही यह हट जाएगा`,
          data: { kind: RAWANGI_STICKY_KIND, route: RAWANGI_ROUTE, gdId: cur.id },
          sticky: true,
          autoDismiss: false,
        },
        trigger: Platform.OS === 'android' ? { channelId: ALERTS_CHANNEL.id } : null,
      });
    }

    // याद: every 8 / 24 hours (owner) — the next 12 are kept scheduled, refreshed on every sync
    for (const at of reminderTimes(cur, new Date(), everyHours(cur) === 24 ? 7 : 12)) {
      const { title, body } = reminderText(cur, at);
      await scheduleLocalNotification(title, body, at, { kind: RAWANGI_KIND, route: RAWANGI_ROUTE, gdId: cur.id });
    }
  } catch (e) {
    if (__DEV__) console.warn('[syncRawangiAlerts]', e);
  }
}

/** Fire-and-forget resync after a GD is saved / changed / deleted. */
export function resyncRawangiAlertSoon(): void {
  setTimeout(() => {
    syncRawangiAlerts().catch(() => {}).finally(() => { refreshAppBadge().catch(() => {}); });
  }, 300);
}
