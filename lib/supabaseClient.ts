import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase environment variables. Please set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local'
  );
}

const isServer = typeof window === 'undefined';

// Server code (API routes, after requireFamily() has checked the caller, and the
// home-PC price script) uses the service-role key, which bypasses row-level
// security. It has no NEXT_PUBLIC_ prefix, so it is never put in the browser
// bundle; in the browser this is always undefined and the anon key + the
// signed-in user's session are used, which RLS restricts to family members.
const serviceRoleKey = isServer ? process.env.SUPABASE_SERVICE_ROLE_KEY : undefined;

if (
  isServer &&
  !serviceRoleKey &&
  process.env.NODE_ENV === 'production' &&
  process.env.NEXT_PHASE !== 'phase-production-build'
) {
  console.warn('SUPABASE_SERVICE_ROLE_KEY is not set: server-side database calls will be blocked by RLS.');
}

export const supabase = createClient(
  supabaseUrl,
  serviceRoleKey || supabaseAnonKey,
  isServer ? { auth: { persistSession: false, autoRefreshToken: false } } : undefined
);
