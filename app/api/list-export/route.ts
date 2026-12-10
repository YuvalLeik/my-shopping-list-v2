import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { createListExportToken, listExportConfigured, verifyListExportToken } from '@/lib/listExportToken';
import { requireFamily } from '@/lib/serverAuth';
import { allowRequest } from '@/lib/rateLimit';

/**
 * Read-only hand-off of a shopping list to the "fill my Shufersal cart"
 * browser extension.
 *
 *   POST { userId, listId }  -> { token, expiresAt }   (the app; signed-in family only)
 *   GET  ?t=<token>          -> { title, items }       (extension / phone bookmark; the token is the only key)
 *
 * The token expires after 10 minutes and only reads names, quantities and
 * saved barcodes of what is still to buy on that one list.
 *
 * The extension fetches from its background worker (no CORS needed). The
 * phone bookmark (public/shufersal-fill.js) fetches from the Shufersal Online
 * page, so GET answers are readable by that one origin and no other.
 */

export const dynamic = 'force-dynamic';

const MAX_ITEMS = 120;
const noStore = { 'Cache-Control': 'no-store' };
const SHUFERSAL_ORIGIN = 'https://www.shufersal.co.il';
const normalize = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

export async function POST(request: NextRequest) {
  const auth = await requireFamily(request);
  if (auth instanceof NextResponse) return auth;
  if (!allowRequest(`list-export:${auth.authUserId}`, 60)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: noStore });
  }
  if (!listExportConfigured()) {
    return NextResponse.json({ error: 'Not configured' }, { status: 503, headers: noStore });
  }
  let userId: unknown;
  let listId: unknown;
  try {
    ({ userId, listId } = await request.json());
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400, headers: noStore });
  }
  if (typeof userId !== 'string' || typeof listId !== 'string') {
    return NextResponse.json({ error: 'userId and listId are required' }, { status: 400, headers: noStore });
  }

  const { data: list } = await supabase
    .from('grocery_lists')
    .select('id')
    .eq('id', listId)
    .eq('local_user_id', userId)
    .maybeSingle();
  if (!list) return NextResponse.json({ error: 'List not found' }, { status: 404, headers: noStore });

  return NextResponse.json(createListExportToken(listId, userId), { headers: noStore });
}

export async function GET(request: NextRequest) {
  const headers: Record<string, string> = { ...noStore, Vary: 'Origin' };
  if (request.headers.get('origin') === SHUFERSAL_ORIGIN) headers['Access-Control-Allow-Origin'] = SHUFERSAL_ORIGIN;

  const grant = verifyListExportToken(request.nextUrl.searchParams.get('t') ?? '');
  if (!grant) return NextResponse.json({ error: 'Link expired or invalid' }, { status: 401, headers });

  const { data: list } = await supabase
    .from('grocery_lists')
    .select('id, title')
    .eq('id', grant.listId)
    .eq('local_user_id', grant.userId)
    .maybeSingle();
  if (!list) return NextResponse.json({ error: 'List not found' }, { status: 404, headers });

  const [{ data: items, error }, { data: barcodes }] = await Promise.all([
    supabase.from('grocery_items').select('name, quantity, purchased, unavailable').eq('list_id', grant.listId),
    supabase.from('user_item_barcodes').select('item_name_normalized, barcode').eq('local_user_id', grant.userId),
  ]);
  if (error) return NextResponse.json({ error: 'Could not read list' }, { status: 500, headers });

  const byName = new Map((barcodes ?? []).map((b) => [b.item_name_normalized as string, b.barcode as string]));
  const toBuy = (items ?? [])
    .filter((i) => !i.purchased && !i.unavailable)
    .slice(0, MAX_ITEMS)
    .map((i) => ({
      name: i.name as string,
      quantity: Number(i.quantity) || 1,
      barcode: byName.get(normalize(i.name as string)) ?? null,
    }));

  return NextResponse.json({ title: list.title ?? '', items: toBuy }, { headers });
}
