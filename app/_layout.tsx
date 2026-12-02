import 'react-native-gesture-handler';
import '../src/background/backgroundTask';

import * as Notifications from 'expo-notifications';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { LogBox, Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { registerBackgroundSyncAsync, unregisterBackgroundSyncAsync } from '../src/background/backgroundTask';
import { LIVE_TRACKING_AVAILABLE } from '../src/config/carriers';
import { getDatabase } from '../src/db/database';
import { ensureNotificationChannel } from '../src/notifications/notificationService';
import { colors } from '../src/theme/theme';

// expo-notifications checks for remote-push usage on import and logs this via
// console.error even though Trackly only ever calls local-notification APIs.
// It's expected/harmless noise on Expo Go (SDK 53+ removed remote push there,
// local notifications are unaffected) — see README "Notifiche e controllo in
// background". Silenced so it doesn't surface as a full-screen LogBox error.
LogBox.ignoreLogs(['expo-notifications: Android Push notifications']);

/**
 * Opens the shipment a notification refers to when the user taps it — both
 * while the app is running and when the tap is what launched the app.
 * Both status-change notifications and delivery reminders put `shipmentId`
 * in the notification's data.
 */
function useNotificationTapNavigation() {
  useEffect(() => {
    if (Platform.OS === 'web') return;

    // The launch tap can be reported both by getLastNotificationResponse and
    // by the listener — dedupe so the detail screen isn't pushed twice.
    let handledId: string | null = null;

    const openShipment = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const notificationId = response.notification.request.identifier;
      if (notificationId === handledId) return;
      handledId = notificationId;
      // Otherwise the same response is returned again on every later launch.
      Notifications.clearLastNotificationResponse();
      const shipmentId = response.notification.request.content.data?.shipmentId;
      if (typeof shipmentId === 'string' && shipmentId) {
        router.push(`/shipment/${shipmentId}`);
      }
    };

    openShipment(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(openShipment);
    return () => subscription.remove();
  }, []);
}

export default function RootLayout() {
  useNotificationTapNavigation();

  useEffect(() => {
    getDatabase().catch((error) => console.warn('Inizializzazione database fallita:', error));
    if (LIVE_TRACKING_AVAILABLE) {
      ensureNotificationChannel().catch((error) => console.warn('Configurazione canale notifiche fallita:', error));
      registerBackgroundSyncAsync().catch((error) => console.warn('Registrazione task in background fallita:', error));
    } else {
      // Devices updating from a version with live tracking still have the
      // periodic task registered — remove it, there's nothing to check.
      unregisterBackgroundSyncAsync().catch(() => {});
    }
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShadowVisible: false,
            headerStyle: { backgroundColor: colors.backgroundTop },
            headerTitleStyle: { color: colors.textPrimary },
            contentStyle: { backgroundColor: colors.backgroundTop },
          }}
        >
          <Stack.Screen name="index" options={{ title: 'Trackly' }} />
          <Stack.Screen
            name="add"
            options={{ title: 'Nuova spedizione', presentation: 'modal' }}
          />
          <Stack.Screen
            name="info"
            options={{ title: 'Come funziona Trackly', presentation: 'modal' }}
          />
          <Stack.Screen name="shipment/[id]" options={{ title: 'Dettaglio spedizione' }} />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
