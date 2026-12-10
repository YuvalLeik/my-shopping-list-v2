import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Short-lived, read-only links to one shopping list, for the "fill my
 * Shufersal cart" browser extension. Server-only.
 *
 * A token is `<payload>.<signature>` (both base64url); the payload holds the
 * list, the user and an expiry. Nothing is stored: a token simply stops
 * working when it expires, and it can only read that one list's items.
 *
 * Key: LIST_EXPORT_SECRET if set, otherwise derived from CRON_SECRET (already
 * configured in production) so the two uses never share a key directly.
 */

export const LIST_EXPORT_TTL_MS = 10 * 60_000;

interface Payload {
  l: string; // list id
  u: string; // user id
  e: number; // expiry, ms since epoch
}

function signingKey(): Buffer | null {
  if (process.env.LIST_EXPORT_SECRET) return Buffer.from(process.env.LIST_EXPORT_SECRET, 'utf8');
  if (process.env.CRON_SECRET) return createHmac('sha256', process.env.CRON_SECRET).update('list-export-v1').digest();
  return null;
}

export function listExportConfigured(): boolean {
  return signingKey() !== null;
}

const b64 = (buf: Buffer) => buf.toString('base64url');

export function createListExportToken(listId: string, userId: string, now = Date.now()): { token: string; expiresAt: number } {
  const key = signingKey();
  if (!key) throw new Error('List export is not configured');
  const payload: Payload = { l: listId, u: userId, e: now + LIST_EXPORT_TTL_MS };
  const body = b64(Buffer.from(JSON.stringify(payload), 'utf8'));
  const sig = b64(createHmac('sha256', key).update(body).digest());
  return { token: `${body}.${sig}`, expiresAt: payload.e };
}

/** The list and user a token grants, or null if it is forged, malformed or expired. */
export function verifyListExportToken(token: string, now = Date.now()): { listId: string; userId: string } | null {
  const key = signingKey();
  if (!key || typeof token !== 'string' || token.length > 1000) return null;
  const [body, sig, extra] = token.split('.');
  if (!body || !sig || extra !== undefined) return null;

  const expected = createHmac('sha256', key).update(body).digest();
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<Payload>;
    if (typeof p.l !== 'string' || typeof p.u !== 'string' || typeof p.e !== 'number') return null;
    if (p.e < now) return null;
    return { listId: p.l, userId: p.u };
  } catch {
    return null;
  }
}
