import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Alert, Linking, Platform } from 'react-native';
import type { NotificationContent } from './statusDiff';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const CHANNEL_ID = 'shipment-updates';
let channelConfigured = false;

/** Sets up the Android notification channel. Safe/cheap to call multiple times. */
export async function ensureNotificationChannel(): Promise<void> {
  if (channelConfigured || Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Spedizioni',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#0A84FF',
  });
  channelConfigured = true;
}

/** Requests OS notification permission if not already granted. Returns whether we're allowed to notify. */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!Device.isDevice) {
    // Most emulators still deliver local notifications fine; this is informational only.
    console.warn('Le notifiche locali sono più affidabili su un dispositivo fisico.');
  }
  await ensureNotificationChannel();
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  if (existingStatus === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

/**
 * Like requestNotificationPermission, but for an explicit user action (e.g.
 * flipping a notifications toggle): if permission is denied, explains why
 * nothing happened and offers a shortcut to the system settings. Needed
 * because iOS only ever shows the system prompt once — after a "Non
 * consentire" every later request returns denied silently.
 */
export async function requestNotificationPermissionInteractive(): Promise<boolean> {
  const granted = await requestNotificationPermission();
  if (!granted && Platform.OS !== 'web') {
    Alert.alert(
      'Notifiche disattivate',
      'Per ricevere gli aggiornamenti delle spedizioni, consenti le notifiche per Trackly nelle Impostazioni del dispositivo.',
      [
        { text: 'Annulla', style: 'cancel' },
        { text: 'Apri Impostazioni', onPress: () => Linking.openSettings().catch(() => {}) },
      ],
    );
  }
  return granted;
}

/** Schedules a local notification at a given moment; returns its id (needed to cancel it). */
export async function scheduleNotificationAt(
  content: NotificationContent,
  date: Date,
  data?: Record<string, unknown>,
): Promise<string> {
  await ensureNotificationChannel();
  return Notifications.scheduleNotificationAsync({
    content: { title: content.title, body: content.body, data },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL_ID },
  });
}

export async function cancelScheduledNotification(id: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(id);
}

/** Fires a local notification immediately. */
export async function sendShipmentNotification(
  content: NotificationContent,
  data?: Record<string, unknown>,
): Promise<void> {
  await ensureNotificationChannel();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: content.title,
      body: content.body,
      data,
    },
    trigger: null,
  });
}
