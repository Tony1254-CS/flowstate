// FlowState service-worker kill switch.
// The app no longer uses app-shell/offline caching because stale cached HTML can
// reference deleted Vercel chunks after deploys. This same-path replacement lets
// returning browsers evict the previous worker and its own caches safely.
function isFlowStateAppCache(name) {
  return /^flowstate-(static|html)-/.test(name);
}

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cacheNames = await caches.keys();
        await Promise.allSettled(cacheNames.filter(isFlowStateAppCache).map((name) => caches.delete(name)));
        await self.clients.claim();
        const clients = await self.clients.matchAll({ type: "window" });
        await Promise.allSettled(clients.map((client) => client.navigate(client.url)));
      } finally {
        await self.registration.unregister();
      }
    })(),
  );
});
