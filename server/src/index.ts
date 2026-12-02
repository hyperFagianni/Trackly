/**
 * Trackly tracking proxy — a thin Cloudflare Worker between the app and
 * UPS/FedEx/DHL so their real API credentials never ship inside the app
 * bundle.
 *
 * Routes mirror the app's providers (src/api/providers/*.ts): the app POSTs
 * `{ trackingNumber }` to /ups/track, /fedex/track or /dhl/track, and this
 * worker attaches the right auth (OAuth2 for UPS/FedEx, an API key header
 * for DHL) and returns the carrier's raw JSON unchanged — parsing happens
 * app-side, in one place, so it's identical whether you're using this proxy
 * or calling a carrier directly.
 *
 * STATELESS BY DESIGN: no database, no KV, no cache, and tracking numbers
 * are never logged. Each request is forwarded and forgotten — the only copy
 * of a user's shipments lives on their own phone.
 *
 * Abuse protection (the carriers' free-tier quotas are shared by every app
 * user, e.g. DHL: 250 calls/day):
 * - APP_KEY (optional secret): when set, requests must carry the same value
 *   in the `X-Trackly-Key` header (EXPO_PUBLIC_TRACKING_PROXY_KEY in the
 *   app). It ships inside the app so it isn't a real secret, but it stops
 *   anyone who simply finds the URL from using it as a free tracking API.
 * - Tracking numbers are validated before any upstream call, so garbage
 *   requests never touch the quota.
 */

export interface Env {
  UPS_CLIENT_ID: string;
  UPS_CLIENT_SECRET: string;
  FEDEX_CLIENT_ID: string;
  FEDEX_CLIENT_SECRET: string;
  DHL_API_KEY: string;
  /** Optional shared key — see header comment. */
  APP_KEY?: string;
}

interface CachedToken {
  accessToken: string;
  expiresAt: number;
}

const UPSTREAM_TIMEOUT_MS = 15_000;
const TRACKING_NUMBER_PATTERN = /^[A-Z0-9]{5,40}$/;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Trackly-Key',
  'Access-Control-Max-Age': '86400',
};

// Module-scope: carrier OAuth tokens only (never user data). Lives as long
// as the warm isolate and avoids re-authenticating on every request.
let cachedUpsToken: CachedToken | null = null;
let cachedFedexToken: CachedToken | null = null;

class BadRequestError extends Error {}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}

function upstreamFetch(url: string, init: RequestInit = {}): Promise<Response> {
  return fetch(url, { ...init, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) });
}

async function readTrackingNumber(request: Request): Promise<string> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new BadRequestError('Corpo della richiesta non valido.');
  }
  const raw = (body as { trackingNumber?: unknown })?.trackingNumber;
  const trackingNumber = typeof raw === 'string' ? raw.replace(/[\s-]+/g, '').toUpperCase() : '';
  if (!TRACKING_NUMBER_PATTERN.test(trackingNumber)) {
    throw new BadRequestError('Numero di tracking non valido.');
  }
  return trackingNumber;
}

async function getUpsToken(env: Env): Promise<string> {
  if (cachedUpsToken && cachedUpsToken.expiresAt > Date.now() + 30_000) {
    return cachedUpsToken.accessToken;
  }
  const basicAuth = btoa(`${env.UPS_CLIENT_ID}:${env.UPS_CLIENT_SECRET}`);
  const response = await upstreamFetch('https://onlinetools.ups.com/security/v1/oauth/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${basicAuth}`,
    },
    body: 'grant_type=client_credentials',
  });
  if (!response.ok) throw new Error(`UPS auth failed (${response.status})`);
  const json = (await response.json()) as { access_token: string; expires_in: string | number };
  const expiresInMs = Number(json.expires_in) * 1000;
  cachedUpsToken = { accessToken: json.access_token, expiresAt: Date.now() + expiresInMs };
  return json.access_token;
}

async function getFedexToken(env: Env): Promise<string> {
  if (cachedFedexToken && cachedFedexToken.expiresAt > Date.now() + 30_000) {
    return cachedFedexToken.accessToken;
  }
  const response = await upstreamFetch('https://apis.fedex.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=client_credentials&client_id=${encodeURIComponent(env.FEDEX_CLIENT_ID)}&client_secret=${encodeURIComponent(env.FEDEX_CLIENT_SECRET)}`,
  });
  if (!response.ok) throw new Error(`FedEx auth failed (${response.status})`);
  const json = (await response.json()) as { access_token: string; expires_in: number };
  cachedFedexToken = { accessToken: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
  return json.access_token;
}

async function handleUps(trackingNumber: string, env: Env): Promise<Response> {
  const token = await getUpsToken(env);
  const upstream = await upstreamFetch(
    `https://onlinetools.ups.com/api/track/v1/details/${encodeURIComponent(trackingNumber)}?locale=it_IT&returnSignature=false`,
    { headers: { Authorization: `Bearer ${token}`, transId: crypto.randomUUID(), transactionSrc: 'trackly' } },
  );
  return relay(upstream);
}

async function handleFedex(trackingNumber: string, env: Env): Promise<Response> {
  const token = await getFedexToken(env);
  const upstream = await upstreamFetch('https://apis.fedex.com/track/v1/trackingnumbers', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'X-locale': 'it_IT',
    },
    body: JSON.stringify({
      trackingInfo: [{ trackingNumberInfo: { trackingNumber } }],
      includeDetailedScans: true,
    }),
  });
  return relay(upstream);
}

async function handleDhl(trackingNumber: string, env: Env): Promise<Response> {
  const upstream = await upstreamFetch(
    `https://api-eu.dhl.com/track/shipments?trackingNumber=${encodeURIComponent(trackingNumber)}`,
    { headers: { 'DHL-API-Key': env.DHL_API_KEY } },
  );
  return relay(upstream);
}

async function relay(upstream: Response): Promise<Response> {
  const body = await upstream.text();
  return new Response(body, {
    status: upstream.status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS },
  });
}

const ROUTES: Record<string, (trackingNumber: string, env: Env) => Promise<Response>> = {
  '/ups/track': handleUps,
  '/fedex/track': handleFedex,
  '/dhl/track': handleDhl,
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // CORS preflight from the web build (Vercel): the browser sends this
    // before any POST with a JSON body or custom header.
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const handler = ROUTES[new URL(request.url).pathname];
    if (request.method !== 'POST' || !handler) {
      return jsonResponse({ error: 'Not found' }, 404);
    }

    if (env.APP_KEY && request.headers.get('X-Trackly-Key') !== env.APP_KEY) {
      return jsonResponse({ error: 'Non autorizzato.' }, 401);
    }

    try {
      const trackingNumber = await readTrackingNumber(request);
      return await handler(trackingNumber, env);
    } catch (error) {
      if (error instanceof BadRequestError) {
        return jsonResponse({ error: error.message }, 400);
      }
      const message =
        error instanceof Error && error.name === 'TimeoutError'
          ? 'Il corriere non ha risposto in tempo.'
          : error instanceof Error
            ? error.message
            : 'Errore sconosciuto.';
      return jsonResponse({ error: message }, 502);
    }
  },
};
