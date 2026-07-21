import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useCognitiveSession } from "./cognitive-store";
import { loadSnapshot, saveSnapshot, clearSnapshot } from "./offline-snapshot";

/** App-wide UI state we want to persist across routes (so /stats and /app share it). */
interface UIState {
  feedback: { up: number; down: number };
  setFeedback: (f: { up: number; down: number }) => void;
  perf: { fps: number; latency: number; faceFound: boolean };
  setPerf: (p: { fps: number; latency: number; faceFound: boolean }) => void;
  cameraOn: boolean;
  setCameraOn: (v: boolean) => void;
  demoMode: boolean;
  setDemoMode: (v: boolean) => void;
  sensingPaused: boolean;
  setSensingPaused: (v: boolean) => void;
  fpsCap: 1 | 2 | 4 | 6;
  setFpsCap: (v: 1 | 2 | 4 | 6) => void;
  /** True when the live session is currently empty but we have a cached snapshot to fall back to. */
  hasCachedSnapshot: boolean;
  cachedSnapshotAt: number | null;
  /** Drop the cached snapshot (e.g. after the user wipes data). */
  clearCachedSnapshot: () => void;
}

type SessionAPI = ReturnType<typeof useCognitiveSession> & UIState;

const SessionContext = createContext<SessionAPI | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const cog = useCognitiveSession();
  const [feedback, setFeedback] = useState({ up: 0, down: 0 });
  const [perf, setPerf] = useState({ fps: 0, latency: 0, faceFound: false });
  const [cameraOn, setCameraOn] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [sensingPaused, setSensingPaused] = useState(false);
  const [fpsCap, setFpsCap] = useState<1 | 2 | 4 | 6>(6);
  const [cachedSnapshotAt, setCachedSnapshotAt] = useState<number | null>(null);

  // On mount, surface any prior session snapshot so the shell doesn't look empty
  // when the user is offline / cold-loading on a poor connection.
  useEffect(() => {
    const snap = loadSnapshot();
    if (snap) setCachedSnapshotAt(snap.savedAt);
  }, []);

  // Throttled persist of the live session — every ~10s of session time, plus a
  // final save on unload. Keeps localStorage cool while still fresh.
  const lastSaveRef = useRef(0);
  useEffect(() => {
    const total = cog.session.totalSeconds;
    if (total >= lastSaveRef.current + 10) {
      lastSaveRef.current = total;
      saveSnapshot(cog.session);
      setCachedSnapshotAt(Date.now());
    }
  }, [cog.session]);

  useEffect(() => {
    const onUnload = () => saveSnapshot(cog.session);
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [cog.session]);

  const hasCachedSnapshot = cog.session.totalSeconds < 5 && cachedSnapshotAt !== null;

  const clearCachedSnapshot = () => {
    clearSnapshot();
    setCachedSnapshotAt(null);
  };

  const value = useMemo<SessionAPI>(
    () => ({
      ...cog,
      feedback,
      setFeedback,
      perf,
      setPerf,
      cameraOn,
      setCameraOn,
      demoMode,
      setDemoMode,
      sensingPaused,
      setSensingPaused,
      fpsCap,
      setFpsCap,
      hasCachedSnapshot,
      cachedSnapshotAt,
      clearCachedSnapshot,
    }),
    [cog, feedback, perf, cameraOn, demoMode, sensingPaused, fpsCap, hasCachedSnapshot, cachedSnapshotAt],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionAPI {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used within SessionProvider");
  return ctx;
}
