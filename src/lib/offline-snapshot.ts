import type { CognitiveSession } from "./cognitive-store";

/**
 * Lightweight, browser-local snapshot of the last meaningful session.
 *
 * We don't persist *every* second — that would thrash localStorage. Instead the
 * caller throttles writes (see SessionProvider). On app boot, if we're offline
 * (or just loading slow), this is what we restore so the user still sees their
 * last cognitive fingerprint instead of an empty shell.
 */
const KEY = "flowstate.lastSession.v1";

export interface OfflineSnapshot {
  savedAt: number;
  session: CognitiveSession;
}

export function saveSnapshot(session: CognitiveSession): void {
  if (typeof window === "undefined") return;
  // Don't store noise — must be at least a few seconds in.
  if (session.totalSeconds < 5) return;
  try {
    const payload: OfflineSnapshot = { savedAt: Date.now(), session };
    window.localStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    /* quota exceeded or storage disabled — silently ignore */
  }
}

export function loadSnapshot(): OfflineSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineSnapshot;
    if (!parsed?.session) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSnapshot(): void {
  if (typeof window === "undefined") return;
  try { window.localStorage.removeItem(KEY); } catch { /* ignore */ }
}

export function formatRelative(ts: number): string {
  const diff = Math.max(0, Date.now() - ts);
  const min = Math.floor(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const d = Math.floor(hr / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}
