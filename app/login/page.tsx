'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * Email + 6-digit code sign-in. A code (not a magic link) because a link
 * opens Safari, not the installed home-screen app, on iPhone.
 */
export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim() });
    setBusy(false);
    if (error) {
      setError(error.status === 429 ? 'יותר מדי ניסיונות. נסו שוב בעוד דקה.' : 'לא הצלחנו לשלוח קוד. בדקו את כתובת המייל.');
      return;
    }
    setStep('code');
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) setError('הקוד שגוי או שפג תוקפו.');
    // On success AuthGate notices the new session and opens the app.
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="max-w-sm w-full space-y-6">
        <div className="text-center space-y-1">
          <h1 className="text-2xl font-semibold text-center">רשימת קניות</h1>
          <p className="text-sm text-muted-foreground text-center">
            {step === 'email' ? 'התחברו עם המייל שלכם' : `שלחנו קוד בן 6 ספרות אל ${email}`}
          </p>
        </div>

        {step === 'email' ? (
          <form onSubmit={sendCode} className="space-y-3">
            <Input
              type="email"
              dir="ltr"
              autoComplete="email"
              required
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Button type="submit" className="w-full" disabled={busy || !email.trim()}>
              {busy ? 'שולח…' : 'שלחו לי קוד'}
            </Button>
          </form>
        ) : (
          <form onSubmit={verify} className="space-y-3">
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              dir="ltr"
              required
              maxLength={10}
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
            <Button type="submit" className="w-full" disabled={busy || code.length < 6}>
              {busy ? 'בודק…' : 'כניסה'}
            </Button>
            <Button type="button" variant="ghost" className="w-full" onClick={() => { setStep('email'); setCode(''); }}>
              החלפת מייל
            </Button>
          </form>
        )}

        {error && <p className="text-sm text-red-600 text-center">{error}</p>}
      </div>
    </main>
  );
}
