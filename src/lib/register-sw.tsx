import { useEffect } from "react";

/**
 * Removes the old app-shell service worker.
 *
 * The app does not need offline app-shell caching, and the previous worker
 * could keep serving stale Vercel HTML that referenced deleted route chunks.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;

    void navigator.serviceWorker
      .getRegistrations?.()
      .then((registrations) => Promise.allSettled(registrations.map((registration) => registration.unregister())))
      .catch(() => null);

    if (!("caches" in window)) return;
    void window.caches
      .keys()
      .then((cacheNames) =>
        Promise.allSettled(
          cacheNames
            .filter((name) => /^flowstate-(static|html)-/.test(name))
            .map((name) => window.caches.delete(name)),
        ),
      )
      .catch(() => null);
  }, []);

  return null;
}
