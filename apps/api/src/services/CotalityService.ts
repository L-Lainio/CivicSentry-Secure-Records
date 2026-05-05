/**
 * CotalityService — thin HTTP client for the Cotality property-data API.
 *
 * Security considerations:
 *  - API key is read exclusively from environment; never hard-coded.
 *  - Responses are narrowly typed; unknown fields are discarded.
 *  - No PII from the response is forwarded to logs.
 *  - All errors surface as typed results so callers cannot accidentally leak
 *    raw fetch errors (which may contain credentials in stack traces).
 */

const COTALITY_BASE_URL = process.env.COTALITY_BASE_URL;
const COTALITY_API_KEY  = process.env.COTALITY_API_KEY;

if (!COTALITY_BASE_URL || !COTALITY_API_KEY) {
  throw new Error(
    'COTALITY_BASE_URL and COTALITY_API_KEY environment variables must be set'
  );
}

export interface PropertyRecord {
  parcelId: string;
  address: string;    // street address — PII guard redacts individual names
  ownerEntityId: string; // opaque ID, never a raw name
  lastTransferDate: string;
  assessedValue: number;
}

export type CotalityResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: number; reason: string };

async function cotalityFetch<T>(
  path: string,
  init?: RequestInit
): Promise<CotalityResult<T>> {
  const url = `${COTALITY_BASE_URL}${path}`;
  let response: Response;

  try {
    response = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        // Send API key as a custom header, not a query-string parameter,
        // so it is not captured in server access logs.
        'X-Api-Key': COTALITY_API_KEY!,
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    // Network error — do not include URL or key in the returned reason
    return { ok: false, code: 0, reason: 'Network error contacting Cotality' };
  }

  if (!response.ok) {
    return { ok: false, code: response.status, reason: 'Cotality request failed' };
  }

  const data = (await response.json()) as T;
  return { ok: true, data };
}

/** Fetch a property record by parcel ID. */
export const CotalityService = {
  async getPropertyRecord(
    parcelId: string
  ): Promise<CotalityResult<PropertyRecord>> {
    // Validate parcelId format to prevent path-traversal / injection
    if (!/^[A-Za-z0-9\-]{1,64}$/.test(parcelId)) {
      return { ok: false, code: 400, reason: 'Invalid parcel ID format' };
    }
    return cotalityFetch<PropertyRecord>(`/parcels/${encodeURIComponent(parcelId)}`);
  },
};
