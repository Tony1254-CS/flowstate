import { useEffect } from "react";

/**
 * Registers the PWA service worker — but only in safe contexts.
 * Skips: dev, iframes, Lovable preview/sandbox hosts.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;

    const inIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    const host = window.location.hostname;
    const isPreview =
      host.includes("id-preview--") ||
      host.includes("lovableproject.com") ||
      host.includes("lovable.dev") ||
      host === "localhost" ||
      host === "127.0.0.1";

    if (inIframe || isPreview || import.meta.env.DEV) {
      // Make sure no stale SW lingers in preview contexts
      navigator.serviceWorker.getRegistrations?.().then((rs) => rs.forEach((r) => r.unregister()));
      return;
    }

    const onLoad = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* swallow — PWA is enhancement-only */
      });
    };
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad, { once: true });
  }, []);

  return null;
}
