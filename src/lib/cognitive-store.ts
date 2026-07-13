import { useEffect, useRef, useState, useCallback } from "react";
import type { CognitiveState, AttentionSignals } from "./cognitive";
import { smoothStates, emotionToState, type Emotion } from "./cognitive";

export interface TimelineEntry {
  t: number;
  state: CognitiveState;
  scores: Partial<Record<Emotion, number>>;
  confidence: number;
}

export interface CognitiveSession {
  startedAt: number;
  state: CognitiveState;         // smoothed (short window, ~1s)
  instantState: CognitiveState;  // raw latest frame
  confidence: number;
  sensitivity: number;
  streakSeconds: number;
  totalSeconds: number;
  timeline: TimelineEntry[];
  history: CognitiveState[];
  scoresEMA: Partial<Record<Emotion, number>>;
  attention: AttentionSignals | null;
  metrics: {
    focusedTime: number;
    confusedTime: number;
    overloadedTime: number;
    stressedTime: number;
    confusionSpikes: number;
    overloadEvents: number;
    stressEvents: number;
    longestFocus: number;
    framesIngested: number;
  };
}

const initial = (): CognitiveSession => ({
  startedAt: Date.now(),
  state: "focused",
  instantState: "focused",
  confidence: 0,
  sensitivity: 1.8,
  streakSeconds: 0,
  totalSeconds: 0,
  timeline: [],
  history: [],
  scoresEMA: {},
  attention: null,
  metrics: {
    focusedTime: 0,
    confusedTime: 0,
    overloadedTime: 0,
    stressedTime: 0,
    confusionSpikes: 0,
    overloadEvents: 0,
    stressEvents: 0,
    longestFocus: 0,
    framesIngested: 0,
  },
});

const EMA_ALPHA = 0.8; // very reactive

export function useCognitiveSession() {
  const [session, setSession] = useState<CognitiveSession>(initial);
  const [trackingActive, setTrackingActiveState] = useState(false);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const attentionRef = useRef<AttentionSignals | null>(null);
  const trackingActiveRef = useRef(false);

  useEffect(() => {
    const id = setInterval(() => {
      if (!trackingActiveRef.current) return;
      setSession((s) => {
        const next = { ...s, totalSeconds: s.totalSeconds + 1 };
        const m = { ...next.metrics };
        if (next.state === "focused") {
          m.focusedTime += 1;
          next.streakSeconds = s.streakSeconds + 1;
          m.longestFocus = Math.max(m.longestFocus, next.streakSeconds);
        } else {
          next.streakSeconds = 0;
        }
        if (next.state === "confused") m.confusedTime += 1;
        if (next.state === "overloaded") m.overloadedTime += 1;
        if (next.state === "stressed") m.stressedTime += 1;
        next.metrics = m;
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const setTrackingActive = useCallback((active: boolean) => {
    trackingActiveRef.current = active;
    setTrackingActiveState((prev) => (prev === active ? prev : active));
  }, []);

  const ingestAttention = useCallback((a: AttentionSignals | null) => {
    attentionRef.current = a;
    setSession((s) => ({ ...s, attention: a }));
  }, []);

  const ingestScores = useCallback((scores: Partial<Record<Emotion, number>>) => {
    setSession((s) => {
      const ema: Record<string, number> = { ...(s.scoresEMA as Record<string, number>) };
      const keys: Emotion[] = ["neutral", "happy", "sad", "angry", "fearful", "disgusted", "surprised"];
      for (const k of keys) {
        const cur = scores[k] ?? 0;
        ema[k] = (ema[k] ?? cur) * (1 - EMA_ALPHA) + cur * EMA_ALPHA;
      }
      const filled = ema as Record<Emotion, number>;
      const { state: raw, confidence } = emotionToState(filled, s.sensitivity, attentionRef.current);
      const history = [...s.history, raw].slice(-3);
      const smoothed = smoothStates(history);
      const transitioned = smoothed !== s.state;
      const metrics = { ...s.metrics, framesIngested: s.metrics.framesIngested + 1 };
      if (transitioned) {
        if (smoothed === "confused") metrics.confusionSpikes += 1;
        if (smoothed === "overloaded") metrics.overloadEvents += 1;
        if (smoothed === "stressed") metrics.stressEvents += 1;
      }
      const timeline = [
        ...s.timeline,
        { t: s.totalSeconds, state: smoothed, scores: { ...ema } as Partial<Record<Emotion, number>>, confidence },
      ].slice(-300);
      return { ...s, state: smoothed, instantState: raw, confidence, history, timeline, metrics, scoresEMA: ema };
    });
  }, []);

  const setStateDirect = useCallback((state: CognitiveState) => {
    setSession((s) => ({
      ...s,
      state,
      instantState: state,
      confidence: 1,
      history: [state, state, state],
      timeline: [...s.timeline, { t: s.totalSeconds, state, scores: {}, confidence: 1 }].slice(-300),
    }));
  }, []);

  const setSensitivity = useCallback((sensitivity: number) => {
    setSession((s) => ({ ...s, sensitivity: Math.max(0.5, Math.min(2.5, sensitivity)) }));
  }, []);

  const reset = useCallback(() => setSession(initial()), []);

  const wipeData = useCallback(() => {
    setSession((s) => {
      const fresh = initial();
      fresh.sensitivity = s.sensitivity;
      return fresh;
    });
  }, []);

  return { session, ingestScores, ingestAttention, setStateDirect, setSensitivity, reset, wipeData, trackingActive, setTrackingActive };
}
