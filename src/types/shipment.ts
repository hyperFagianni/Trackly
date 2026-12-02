export type ShipmentStatus =
  | 'unknown'
  | 'info_received'
  | 'in_transit'
  | 'pickup_available'
  | 'out_for_delivery'
  | 'delivered'
  | 'exception'
  | 'expired';

export interface TrackingEvent {
  /** epoch milliseconds */
  timestamp: number;
  description: string;
  location?: string;
}

export interface Shipment {
  id: string;
  trackingNumber: string;
  carrierId: string;
  label?: string;
  /** epoch milliseconds */
  createdAt: number;
  notificationsEnabled: boolean;
  status: ShipmentStatus;
  statusDescription: string | null;
  /** epoch milliseconds of the most recent tracking event, if any */
  lastEventAt: number | null;
  /** epoch milliseconds of the last time we successfully queried the tracking API */
  lastCheckedAt: number | null;
  /** message from the most recent failed sync attempt, if any; cleared on the next successful sync */
  lastError: string | null;
  events: TrackingEvent[];
  /** epoch milliseconds when the user marked it as delivered; null while still on its way */
  deliveredAt: number | null;
  /** expected delivery day entered by the user, as a local 'YYYY-MM-DD' key (see src/utils/dates.ts) */
  expectedDeliveryDate: string | null;
  /** free-text notes entered by the user */
  notes: string | null;
  /** id of the scheduled local reminder notification for expectedDeliveryDate, if any */
  reminderId: string | null;
}

export interface NewShipmentInput {
  trackingNumber: string;
  carrierId: string;
  label?: string;
  expectedDeliveryDate?: string | null;
  notes?: string | null;
}
