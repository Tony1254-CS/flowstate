import { useEffect, useRef, useState, useCallback } from "react";
import type { CognitiveState } from "./cognitive";
import { smoothStates, emotionToState, type Emotion } from "./cognitive";

export interface TimelineEntry {
  t: number; // seconds since session start
  state: CognitiveState;
  scores: Partial<Record<Emotion, number>>;
}

export interface CognitiveSession {
  startedAt: number;
  state: CognitiveState;
  streakSeconds: number; // continuous focused time
  totalSeconds: number;
  timeline: TimelineEntry[];
  history: CognitiveState[];
  metrics: {
    focusedTime: number;
    confusedTime: number;
    overloadedTime: number;
    stressedTime: number;
    confusionSpikes: number;
    overloadEvents: number;
    stressEvents: number;
    longestFocus: number;
  };
}

const initial = (): CognitiveSession => ({
  startedAt: Date.now(),
  state: "focused",
  streakSeconds: 0,
  totalSeconds: 0,
  timeline: [],
  history: [],
  metrics: {
    focusedTime: 0,
    confusedTime: 0,
    overloadedTime: 0,
    stressedTime: 0,
    confusionSpikes: 0,
    overloadEvents: 0,
    stressEvents: 0,
    longestFocus: 0,
  },
});

export function useCognitiveSession() {
  const [session, setSession] = useState<CognitiveSession>(initial);
  const sessionRef = useRef(session);
  sessionRef.current = session;

  // tick every second
  useEffect(() => {
    const id = setInterval(() => {
      setSession((s) => {
        const next = { ...s, totalSeconds: s.totalSeconds + 1 };
        const m = { ...next.metrics };
        if (next.state === "focused") { m.focusedTime += 1; next.streakSeconds = s.streakSeconds + 1; m.longestFocus = Math.max(m.longestFocus, next.streakSeconds); }
        else { next.streakSeconds = 0; }
        if (next.state === "confused") m.confusedTime += 1;
        if (next.state === "overloaded") m.overloadedTime += 1;
        if (next.state === "stressed") m.stressedTime += 1;
        next.metrics = m;
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const ingestScores = useCallback((scores: Partial<Record<Emotion, number>>) => {
    setSession((s) => {
      const filled = { neutral: 0, happy: 0, sad: 0, angry: 0, fearful: 0, disgusted: 0, surprised: 0, ...scores } as Record<Emotion, number>;
      const raw = emotionToState(filled);
      const history = [...s.history, raw].slice(-5);
      const smoothed = smoothStates(history);
      const transitioned = smoothed !== s.state;
      const metrics = { ...s.metrics };
      if (transitioned) {
        if (smoothed === "confused") metrics.confusionSpikes += 1;
        if (smoothed === "overloaded") metrics.overloadEvents += 1;
        if (smoothed === "stressed") metrics.stressEvents += 1;
      }
      const timeline = [...s.timeline, { t: s.totalSeconds, state: smoothed, scores }].slice(-300);
      return { ...s, state: smoothed, history, timeline, metrics };
    });
  }, []);

  const setStateDirect = useCallback((state: CognitiveState) => {
    setSession((s) => ({ ...s, state, history: [state, state, state], timeline: [...s.timeline, { t: s.totalSeconds, state, scores: {} }].slice(-300) }));
  }, []);

  const reset = useCallback(() => setSession(initial()), []);

  return { session, ingestScores, setStateDirect, reset };
}
