'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';

type State = 'loading' | 'signed-out' | 'not-family' | 'ok';

/**
 * Only signed-in family members see the app. Everyone else is sent to /login.
 * The database enforces the same rule (RLS), this is just the friendly front door.
 */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [state, setState] = useState<State>('loading');
  const [session, setSession] = useState<Session | null>(null);
  const onLogin = pathname === '/login';

  useEffect(() => {
    let cancelled = false;
    // undefined = not checked yet; null = signed out.
    let checkedUserId: string | null | undefined;
    const check = async (s: Session | null) => {
      setSession(s);
      const uid = s?.user.id ?? null;
      // Token refreshes fire too; only re-check when the user changes.
      if (uid === checkedUserId) return;
      checkedUserId = uid;
      if (!s) {
        setState('signed-out');
        return;
      }
      const { data, error } = await supabase.rpc('is_family');
      if (cancelled || checkedUserId !== uid) return;
      setState(!error && data === true ? 'ok' : 'not-family');
    };
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      // Don't await Supabase calls inside this callback (it can deadlock the client).
      setTimeout(() => { if (!cancelled) check(s); }, 0);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (state === 'signed-out' && !onLogin) router.replace('/login');
    if (state === 'ok' && onLogin) router.replace('/');
  }, [state, onLogin, router]);

  if (onLogin) return <>{children}</>;
  if (state === 'ok') return <>{children}</>;

  if (state === 'not-family') {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-sm w-full space-y-4 text-center">
          <h1 className="text-xl font-semibold">החשבון עדיין לא מאושר</h1>
          <p className="text-sm text-muted-foreground">
            התחברת בתור {session?.user.email}. כדי לקבל גישה, בקשו ממנהל האפליקציה להוסיף את החשבון למשפחה.
          </p>
          <p className="text-xs text-muted-foreground break-all" dir="ltr">{session?.user.id}</p>
          <Button variant="outline" onClick={() => supabase.auth.signOut()}>התנתקות</Button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center">
      <div className="h-8 w-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" aria-label="טוען" />
    </main>
  );
}
