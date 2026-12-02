import type { ApiCarrier, ApiProvider } from '../config/carriers';
import { isProviderConfigured, trackingApiConfig } from '../config/env';
import { describeErrorBody } from './httpError';
import { fetchDhlTrackingRaw, parseDhlResponse } from './providers/dhl';
import { fetchFedexTrackingRaw, parseFedexResponse } from './providers/fedex';
import { fetchUpsTrackingRaw, parseUpsResponse } from './providers/ups';
import type { ParsedTrackResult } from './types';

export class TrackingApiNotConfiguredError extends Error {
  constructor(provider: ApiProvider) {
    super(
      `Nessuna configurazione per l'API ${provider.toUpperCase()}: imposta EXPO_PUBLIC_TRACKING_PROXY_URL ` +
        `oppure le credenziali dirette del corriere (vedi README).`,
    );
    this.name = 'TrackingApiNotConfiguredError';
  }
}

/**
 * Minimum spacing between calls to the same provider. DHL's free tier allows
 * at most 1 call every 5 seconds — firing several DHL shipments in parallel
 * (pull-to-refresh, background sync) would get all but the first rejected
 * with 429. Providers not listed here are called without throttling.
 */
const MIN_INTERVAL_MS: Partial<Record<ApiProvider, number>> = { dhl: 5_000 };
const providerQueues = new Map<ApiProvider, Promise<unknown>>();
const lastCallAt = new Map<ApiProvider, number>();

function runThrottled<T>(provider: ApiProvider, task: () => Promise<T>): Promise<T> {
  const interval = MIN_INTERVAL_MS[provider];
  if (!interval) return task();
  const previous = providerQueues.get(provider) ?? Promise.resolve();
  const run = previous
    .catch(() => undefined)
    .then(async () => {
      const wait = (lastCallAt.get(provider) ?? 0) + interval - Date.now();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      lastCallAt.set(provider, Date.now());
      return task();
    });
  providerQueues.set(provider, run);
  return run;
}

/** Fetches the raw upstream JSON via the proxy Worker — same shape as calling the carrier directly, so parsing is identical either way. */
async function fetchViaProxy(provider: ApiProvider, trackingNumber: string): Promise<unknown> {
  const response = await fetch(`${trackingApiConfig.proxyUrl!.replace(/\/$/, '')}/${provider}/track`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(trackingApiConfig.proxyKey ? { 'X-Trackly-Key': trackingApiConfig.proxyKey } : {}),
    },
    body: JSON.stringify({ trackingNumber }),
  });
  if (!response.ok) {
    throw new Error(`Richiesta tracking fallita (${response.status}): ${await describeErrorBody(response)}`);
  }
  return response.json();
}

/** Fetches and normalizes current tracking info for a single API-mode shipment (UPS/FedEx/DHL). Throws TrackingApiNotConfiguredError if neither the proxy nor that carrier's direct credentials are set. */
export async function fetchTrackingForShipment(
  carrier: ApiCarrier,
  trackingNumber: string,
): Promise<ParsedTrackResult> {
  if (!isProviderConfigured(carrier.apiProvider)) {
    throw new TrackingApiNotConfiguredError(carrier.apiProvider);
  }
  return runThrottled(carrier.apiProvider, () => fetchAndParse(carrier, trackingNumber));
}

async function fetchAndParse(carrier: ApiCarrier, trackingNumber: string): Promise<ParsedTrackResult> {
  const useProxy = Boolean(trackingApiConfig.proxyUrl);

  switch (carrier.apiProvider) {
    case 'ups': {
      const raw = useProxy
        ? await fetchViaProxy('ups', trackingNumber)
        : await fetchUpsTrackingRaw(trackingNumber, {
            clientId: trackingApiConfig.direct.ups.clientId!,
            clientSecret: trackingApiConfig.direct.ups.clientSecret!,
          });
      return parseUpsResponse(raw as Parameters<typeof parseUpsResponse>[0], trackingNumber);
    }
    case 'fedex': {
      const raw = useProxy
        ? await fetchViaProxy('fedex', trackingNumber)
        : await fetchFedexTrackingRaw(trackingNumber, {
            clientId: trackingApiConfig.direct.fedex.clientId!,
            clientSecret: trackingApiConfig.direct.fedex.clientSecret!,
          });
      return parseFedexResponse(raw as Parameters<typeof parseFedexResponse>[0], trackingNumber);
    }
    case 'dhl': {
      const raw = useProxy
        ? await fetchViaProxy('dhl', trackingNumber)
        : await fetchDhlTrackingRaw(trackingNumber, { apiKey: trackingApiConfig.direct.dhl.apiKey! });
      return parseDhlResponse(raw as Parameters<typeof parseDhlResponse>[0], trackingNumber);
    }
  }
}
