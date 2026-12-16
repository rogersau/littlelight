import { useEffect, useRef } from 'react';

/**
 * Registers the generated offline service worker on web and applies updates
 * safely without interrupting an active bedside session, sound playback, or
 * settings edit.
 */
export function useServiceWorker(canReload: boolean) {
  const canReloadRef = useRef(canReload);
  const pendingReload = useRef(false);
  const reloading = useRef(false);

  useEffect(() => {
    canReloadRef.current = canReload;
    if (canReload && pendingReload.current && !reloading.current) {
      reloading.current = true;
      window.location.reload();
    }
  }, [canReload]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    if (__DEV__) return;

    let registration: ServiceWorkerRegistration | undefined;
    const hadController = Boolean(navigator.serviceWorker.controller);

    const onControllerChange = () => {
      if (!hadController || reloading.current) return;
      if (canReloadRef.current) {
        reloading.current = true;
        window.location.reload();
      } else {
        pendingReload.current = true;
      }
    };

    const checkForUpdate = () => {
      if (document.visibilityState === 'visible') {
        void registration?.update().catch(() => {});
      }
    };

    const register = () => {
      void navigator.serviceWorker
        .register('./sw.js', { scope: './', updateViaCache: 'none' })
        .then((reg) => {
          registration = reg;
          void reg.update().catch(() => {});
        })
        .catch(() => {});
    };

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    document.addEventListener('visibilitychange', checkForUpdate);

    if (document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register, { once: true });
    }

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      document.removeEventListener('visibilitychange', checkForUpdate);
      window.removeEventListener('load', register);
    };
  }, []);
}
