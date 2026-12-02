import { Platform } from 'react-native';
import { getCarrierById } from '../config/carriers';
import { setReminderId } from '../db/shipmentsRepository';
import {
  cancelScheduledNotification,
  requestNotificationPermission,
  scheduleNotificationAt,
} from '../notifications/notificationService';
import type { Shipment } from '../types/shipment';
import { parseDateKey } from '../utils/dates';

/** Local hour of the expected-delivery day when the reminder fires. */
const REMINDER_HOUR = 9;

async function cancelExisting(shipment: Shipment): Promise<void> {
  if (!shipment.reminderId || Platform.OS === 'web') return;
  await cancelScheduledNotification(shipment.reminderId).catch(() => {});
}

/**
 * Makes the scheduled reminder match the shipment's current state: one local
 * notification at 9:00 on the expected delivery day, none if there's no
 * date, the day has passed, or it's already been marked as delivered.
 * Generated entirely on the device — no server involved. Call after any
 * change to expectedDeliveryDate or deliveredAt.
 */
export async function refreshDeliveryReminder(shipment: Shipment): Promise<void> {
  if (Platform.OS === 'web') return; // no scheduled local notifications on web
  await cancelExisting(shipment);

  let nextId: string | null = null;
  const day = shipment.expectedDeliveryDate ? parseDateKey(shipment.expectedDeliveryDate) : null;
  if (day && shipment.deliveredAt === null) {
    const fireAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), REMINDER_HOUR, 0, 0);
    if (fireAt.getTime() > Date.now() + 60_000 && (await requestNotificationPermission())) {
      const carrierName = getCarrierById(shipment.carrierId)?.name ?? shipment.carrierId;
      nextId = await scheduleNotificationAt(
        {
          title: shipment.label ? `Oggi arriva: ${shipment.label}` : 'Oggi arriva una spedizione',
          body: `${carrierName} · ${shipment.trackingNumber}`,
        },
        fireAt,
        { shipmentId: shipment.id },
      );
    }
  }

  if (nextId !== shipment.reminderId) {
    await setReminderId(shipment.id, nextId);
  }
}

/** Cancels the reminder of a shipment that's about to be deleted. */
export async function cancelDeliveryReminder(shipment: Shipment): Promise<void> {
  await cancelExisting(shipment);
}
