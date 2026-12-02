import { generateId } from '../utils/id';
import type { NewShipmentInput, Shipment, ShipmentStatus, TrackingEvent } from '../types/shipment';
import { getDatabase } from './database';

interface ShipmentRow {
  id: string;
  tracking_number: string;
  carrier_id: string;
  label: string | null;
  created_at: number;
  notifications_enabled: number;
  status: string;
  status_description: string | null;
  last_event_at: number | null;
  last_checked_at: number | null;
  last_error: string | null;
  events_json: string;
  delivered_at: number | null;
  expected_delivery_date: string | null;
  notes: string | null;
  reminder_id: string | null;
}

function rowToShipment(row: ShipmentRow): Shipment {
  let events: TrackingEvent[] = [];
  try {
    events = JSON.parse(row.events_json);
  } catch {
    events = [];
  }
  return {
    id: row.id,
    trackingNumber: row.tracking_number,
    carrierId: row.carrier_id,
    label: row.label ?? undefined,
    createdAt: row.created_at,
    notificationsEnabled: row.notifications_enabled === 1,
    status: row.status as ShipmentStatus,
    statusDescription: row.status_description,
    lastEventAt: row.last_event_at,
    lastCheckedAt: row.last_checked_at,
    lastError: row.last_error,
    events,
    deliveredAt: row.delivered_at ?? null,
    expectedDeliveryDate: row.expected_delivery_date ?? null,
    notes: row.notes ?? null,
    reminderId: row.reminder_id ?? null,
  };
}

export async function getAllShipments(): Promise<Shipment[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<ShipmentRow>('SELECT * FROM shipments ORDER BY created_at DESC');
  return rows.map(rowToShipment);
}

export async function getShipmentById(id: string): Promise<Shipment | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<ShipmentRow>('SELECT * FROM shipments WHERE id = ?', id);
  return row ? rowToShipment(row) : null;
}

/** Removes spaces/dashes people paste from emails and uppercases, so the same code always matches. */
export function normalizeTrackingNumber(raw: string): string {
  return raw.replace(/[\s-]+/g, '').toUpperCase();
}

export async function findShipmentByTracking(trackingNumber: string, carrierId: string): Promise<Shipment | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<ShipmentRow>(
    'SELECT * FROM shipments WHERE tracking_number = ? AND carrier_id = ?',
    normalizeTrackingNumber(trackingNumber),
    carrierId,
  );
  return row ? rowToShipment(row) : null;
}

export async function insertShipment(input: NewShipmentInput): Promise<Shipment> {
  const db = await getDatabase();
  const shipment: Shipment = {
    id: generateId(),
    trackingNumber: normalizeTrackingNumber(input.trackingNumber),
    carrierId: input.carrierId,
    label: input.label?.trim() || undefined,
    createdAt: Date.now(),
    notificationsEnabled: true,
    status: 'unknown',
    statusDescription: null,
    lastEventAt: null,
    lastCheckedAt: null,
    lastError: null,
    events: [],
    deliveredAt: null,
    expectedDeliveryDate: input.expectedDeliveryDate ?? null,
    notes: input.notes?.trim() || null,
    reminderId: null,
  };
  await db.runAsync(
    `INSERT INTO shipments
      (id, tracking_number, carrier_id, label, created_at, notifications_enabled, status, status_description, last_event_at, last_checked_at, last_error, events_json, delivered_at, expected_delivery_date, notes, reminder_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    shipment.id,
    shipment.trackingNumber,
    shipment.carrierId,
    shipment.label ?? null,
    shipment.createdAt,
    shipment.notificationsEnabled ? 1 : 0,
    shipment.status,
    shipment.statusDescription,
    shipment.lastEventAt,
    shipment.lastCheckedAt,
    shipment.lastError,
    JSON.stringify(shipment.events),
    shipment.deliveredAt,
    shipment.expectedDeliveryDate,
    shipment.notes,
    shipment.reminderId,
  );
  return shipment;
}

/** Saves the user-editable fields from the edit form. Changing number or carrier resets the live-tracking data, which belonged to the old shipment. */
export async function updateShipmentDetails(id: string, input: NewShipmentInput): Promise<void> {
  const db = await getDatabase();
  const trackingNumber = normalizeTrackingNumber(input.trackingNumber);
  const current = await getShipmentById(id);
  const identityChanged =
    current !== null && (current.trackingNumber !== trackingNumber || current.carrierId !== input.carrierId);
  await db.runAsync(
    `UPDATE shipments SET tracking_number = ?, carrier_id = ?, label = ?, expected_delivery_date = ?, notes = ? WHERE id = ?`,
    trackingNumber,
    input.carrierId,
    input.label?.trim() || null,
    input.expectedDeliveryDate ?? null,
    input.notes?.trim() || null,
    id,
  );
  if (identityChanged) {
    await db.runAsync(
      `UPDATE shipments SET status = 'unknown', status_description = NULL, last_event_at = NULL, last_checked_at = NULL, last_error = NULL, events_json = '[]' WHERE id = ?`,
      id,
    );
  }
}

export async function setDelivered(id: string, deliveredAt: number | null): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('UPDATE shipments SET delivered_at = ? WHERE id = ?', deliveredAt, id);
}

export async function setReminderId(id: string, reminderId: string | null): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('UPDATE shipments SET reminder_id = ? WHERE id = ?', reminderId, id);
}

export async function deleteShipment(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM shipments WHERE id = ?', id);
}

export async function setNotificationsEnabled(id: string, enabled: boolean): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('UPDATE shipments SET notifications_enabled = ? WHERE id = ?', enabled ? 1 : 0, id);
}

export async function updateTrackingResult(
  id: string,
  result: {
    status: ShipmentStatus;
    statusDescription: string | null;
    lastEventAt: number | null;
    events: TrackingEvent[];
  },
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE shipments
     SET status = ?, status_description = ?, last_event_at = ?, last_checked_at = ?, last_error = NULL, events_json = ?
     WHERE id = ?`,
    result.status,
    result.statusDescription,
    result.lastEventAt,
    Date.now(),
    JSON.stringify(result.events),
    id,
  );
}

/** Records why the most recent sync attempt for this shipment failed, so the UI can explain the missing data instead of showing a silent "In attesa di dati". */
export async function setShipmentError(id: string, message: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('UPDATE shipments SET last_error = ? WHERE id = ?', message, id);
}
