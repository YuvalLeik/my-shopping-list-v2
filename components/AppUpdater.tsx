'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';

/** While the app stays open, also look for a new version this often. */
const PERIODIC_CHECK_MS = 30 * 60 * 1000;
const TOAST_ID = 'app-update';

/**
 * Keeps the installed home-screen app (Android & iPhone) on the latest
 * version without losing work: checks for a new service worker whenever the
 * app returns to the foreground, and when one is waiting shows a toast. The
 * page reloads only after the user taps "עדכון" (it used to reload by itself,
 * which wiped a half-reviewed receipt when returning from another app).
 * A waiting version also takes over by itself the next time the app is
 * fully closed and reopened.
 * iOS doesn't reliably fire visibilitychange when a standalone app resumes,
 * so pageshow/focus and a periodic check cover it too.
 */
export function AppUpdater() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;

    const offerUpdate = (worker: ServiceWorker) => {
      toast('גרסה חדשה זמינה', {
        id: TOAST_ID,
        duration: Infinity,
        action: {
          label: 'עדכון',
          onClick: () => worker.postMessage({ type: 'SKIP_WAITING' }),
        },
      });
    };

    const watch = (reg: ServiceWorkerRegistration) => {
      // Only an update (there is already a controller), not the first install.
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        installing?.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(installing);
        });
      });
    };

    const onControllerChange = () => {
      // First install also fires this (clientsClaim); only reload when replacing an old version.
      if (!hadController || reloading) return;
      reloading = true;
      window.location.reload();
    };
    const checkForUpdate = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.serviceWorker.getRegistration().then((reg) => reg?.update()).catch(() => {});
    };

    navigator.serviceWorker.getRegistration().then((reg) => reg && watch(reg)).catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    document.addEventListener('visibilitychange', checkForUpdate);
    window.addEventListener('pageshow', checkForUpdate);
    window.addEventListener('focus', checkForUpdate);
    const interval = window.setInterval(checkForUpdate, PERIODIC_CHECK_MS);
    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      document.removeEventListener('visibilitychange', checkForUpdate);
      window.removeEventListener('pageshow', checkForUpdate);
      window.removeEventListener('focus', checkForUpdate);
      window.clearInterval(interval);
    };
  }, []);

  return null;
}
