'use client';

import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Copy } from 'lucide-react';
import { toast } from 'sonner';

/**
 * One-time setup for filling the Shufersal Online cart from the list:
 * a bookmark ("מלא סל") on phones, the Chrome extension on computers.
 */
function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex-shrink-0 h-6 w-6 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center">{n}</span>
      <span className="pt-0.5">{children}</span>
    </li>
  );
}

const noSubscribe = () => () => {};

export default function ShufersalSetupPage() {
  // The bookmark must load the script from wherever this app is served.
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => '');
  const [copied, setCopied] = useState(false);

  const bookmarklet = origin
    ? `javascript:(function(){var s=document.createElement('script');s.src='${origin}/shufersal-fill.js?v='+Date.now();document.body.appendChild(s)})()`
    : '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(bookmarklet);
      setCopied(true);
      toast.success('הקוד הועתק');
      setTimeout(() => setCopied(false), 3000);
    } catch {
      toast.error('ההעתקה נכשלה — סמנו את הקוד והעתיקו ידנית');
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      <div className="max-w-xl mx-auto p-4 space-y-5 pb-16">
        <Link href="/" className="inline-flex items-center gap-1 text-sm text-slate-500">
          <ArrowRight className="h-4 w-4" /> חזרה לרשימות
        </Link>

        <header className="space-y-1">
          <h1 className="text-2xl font-bold">מילוי הסל בשופרסל אונליין</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            הגדרה חד-פעמית לכל מכשיר. אחריה: ״לשופרסל״ באפליקציה ← לחיצה אחת בשופרסל ← הפריטים בסל.
            משלוח ותשלום בוחרים כרגיל, גם באפליקציה של שופרסל.
          </p>
          <p className="text-xs text-slate-500">לא נשמרת שום סיסמה. הכל קורה בחשבון השופרסל שכבר מחובר אצלכם בדפדפן.</p>
        </header>

        <section className="rounded-xl border bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="font-semibold">1. הקוד של הסימנייה (לטלפונים)</h2>
          <code dir="ltr" className="block text-[11px] break-all rounded-lg bg-slate-100 dark:bg-slate-800 p-2 select-all">
            {bookmarklet || '…'}
          </code>
          <button
            type="button"
            onClick={copy}
            disabled={!bookmarklet}
            className="inline-flex items-center gap-1.5 rounded-full bg-red-600 text-white text-sm font-medium px-4 py-2 disabled:opacity-60"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            העתקת הקוד
          </button>
        </section>

        <section className="rounded-xl border bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="font-semibold">📱 אייפון (Safari)</h2>
          <ol className="space-y-2 text-sm">
            <Step n={1}>פתחו את העמוד הזה ב-Safari ולחצו ״העתקת הקוד״ למעלה.</Step>
            <Step n={2}>לחצו על כפתור השיתוף (ריבוע עם חץ) ← ״הוסף סימנייה״ ← שם: <b>מלא סל</b> ← ״שמור״.</Step>
            <Step n={3}>לחצו על סמל הסימניות (ספר פתוח) ← ״ערוך״ ← לחצו על ״מלא סל״.</Step>
            <Step n={4}>מחקו את הכתובת שמופיעה מתחת לשם, הדביקו במקומה את הקוד, ולחצו ״סיום״.</Step>
          </ol>
        </section>

        <section className="rounded-xl border bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="font-semibold">📱 אנדרואיד (Chrome)</h2>
          <ol className="space-y-2 text-sm">
            <Step n={1}>פתחו את העמוד הזה ב-Chrome ולחצו ״העתקת הקוד״ למעלה.</Step>
            <Step n={2}>לחצו על ⋮ (למעלה) ← על הכוכב ☆. מופיעה הודעה ״נוסף לסימניות״ — לחצו בה ״עריכה״.</Step>
            <Step n={3}>בשם כתבו <b>מלא סל</b>. בכתובת (URL) מחקו הכל והדביקו את הקוד. חזרו אחורה לשמירה.</Step>
          </ol>
        </section>

        <section className="rounded-xl border bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="font-semibold">🛒 איך משתמשים (בטלפון)</h2>
          <ol className="space-y-2 text-sm">
            <Step n={1}>ברשימה, במצב קנייה, לחצו <b>לשופרסל</b>. נפתח אתר שופרסל אונליין בדפדפן.</Step>
            <Step n={2}>לחצו על שורת הכתובת, כתבו <b>מלא סל</b> ובחרו את הסימנייה מההצעות (באייפון אפשר גם מתפריט הסימניות).</Step>
            <Step n={3}>אם צריך — התחברו לשופרסל, ואז הפעילו שוב את הסימנייה.</Step>
            <Step n={4}>לחצו <b>הוסיפו לסל</b> וחכו כחצי דקה בלי לסגור. אחר כך משלוח ותשלום — באתר או באפליקציה של שופרסל.</Step>
          </ol>
          <p className="text-xs text-slate-500">
            הקישור מהאפליקציה תקף 10 דקות ולשימוש אחד. אם נפתחת אפליקציית שופרסל במקום האתר — פתחו את הקישור בדפדפן.
          </p>
        </section>

        <section className="rounded-xl border bg-white dark:bg-slate-900 p-4 space-y-2">
          <h2 className="font-semibold">💻 מחשב (Chrome)</h2>
          <p className="text-sm">במחשב משתמשים בתוסף ״רשימת קניות ← שופרסל״ (התקנה חד-פעמית מהתיקייה extension/shufersal-cart). עם התוסף לא צריך סימנייה — החלון מופיע לבד.</p>
        </section>
      </div>
    </div>
  );
}
