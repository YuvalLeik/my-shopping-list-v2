import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

/**
 * Every API route starts with:
 *   const auth = await requireFamily(request);
 *   if (auth instanceof NextResponse) return auth;
 * The browser sends the signed-in user's Supabase access token (see lib/apiFetch.ts).
 * The token must be valid AND belong to a row in public.family_members.
 */
export async function requireFamily(request: Request): Promise<{ authUserId: string } | NextResponse> {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return NextResponse.json({ success: false, error: 'נדרשת התחברות' }, { status: 401 });

  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) {
    return NextResponse.json({ success: false, error: 'נדרשת התחברות' }, { status: 401 });
  }

  const { data: isFamily, error: rpcError } = await client.rpc('is_family');
  if (rpcError || isFamily !== true) {
    if (rpcError) console.error('requireFamily: is_family failed', rpcError.message);
    return NextResponse.json({ success: false, error: 'אין הרשאה' }, { status: 403 });
  }

  return { authUserId: data.user.id };
}

/**
 * Message safe to show the user: our own Hebrew messages pass through,
 * anything else (Postgres/Gemini/stack details) becomes the fallback.
 */
export function publicError(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : '';
  return /[֐-׿]/.test(msg) && msg.length < 300 ? msg : fallback;
}
