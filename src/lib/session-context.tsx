import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useCognitiveSession } from "./cognitive-store";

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
  fpsCap: 1 | 2 | 4;
  setFpsCap: (v: 1 | 2 | 4) => void;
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
  const [fpsCap, setFpsCap] = useState<1 | 2 | 4>(4);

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
    }),
    [cog, feedback, perf, cameraOn, demoMode, sensingPaused, fpsCap],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionAPI {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used within SessionProvider");
  return ctx;
}
