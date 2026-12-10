'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiFetch } from '@/lib/apiFetch';

interface Props {
  userId: string;
  listId: string;
  /** Items still to buy; the panel hides when there are none. */
  pendingCount: number;
}

const SHUFERSAL_HOME = 'https://www.shufersal.co.il/online/he/';

/**
 * "Order online instead": opens Shufersal Online in a new tab with a
 * 10-minute, read-only link to this list in the URL fragment. The
 * "רשימת קניות ← שופרסל" Chrome extension picks it up there and, when the
 * user clicks, fills their cart in that tab, in their own signed-in session.
 * The fragment never reaches Shufersal's servers, and the app never holds a
 * Shufersal password or session.
 */
export function OnlineCartPanel({ userId, listId, pendingCount }: Props) {
  const [opening, setOpening] = useState(false);
  const busy = useRef(false);

  const open = async () => {
    if (busy.current) return;
    busy.current = true;
    setOpening(true);
    // Open the tab inside the click so pop-up blockers allow it, then point
    // it at Shufersal once the link is ready.
    const tab = window.open('about:blank', '_blank');
    try {
      const res = await apiFetch('/api/list-export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, listId }),
      });
      if (!res.ok) throw new Error(`list-export ${res.status}`);
      const { token } = (await res.json()) as { token: string };
      const url = `${SHUFERSAL_HOME}#shoplist=${encodeURIComponent(token)}&src=${encodeURIComponent(window.location.origin)}`;
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        window.location.href = url;
      }
    } catch (err) {
      tab?.close();
      console.warn('Opening Shufersal failed', err);
      toast.error('לא הצלחנו לפתוח את שופרסל. נסו שוב.');
    } finally {
      busy.current = false;
      setOpening(false);
    }
  };

  if (pendingCount === 0) return null;

  return (
    <div
      className="flex items-center justify-between gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/20 p-3 text-sm"
      dir="rtl"
    >
      <span className="text-slate-700 dark:text-slate-200">
        מעדיפים משלוח? נמלא לכם את הסל בשופרסל אונליין.
        <Link href="/shufersal-setup" className="block text-xs text-slate-500 dark:text-slate-400 underline">
          הגדרה חד-פעמית לטלפון ולמחשב
        </Link>
      </span>
      <button
        type="button"
        onClick={open}
        disabled={opening}
        className="inline-flex flex-shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-medium px-3 py-1.5"
      >
        {opening ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
        לשופרסל
      </button>
    </div>
  );
}
