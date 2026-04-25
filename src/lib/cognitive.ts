export type Emotion = "neutral" | "happy" | "sad" | "angry" | "fearful" | "disgusted" | "surprised";
export type CognitiveState = "focused" | "confused" | "overloaded" | "stressed";

export const STATE_META: Record<CognitiveState, {
  label: string;
  color: string;
  description: string;
  emoji: string;
}> = {
  focused: { label: "Focused", color: "var(--state-focused)", description: "Deep attention. Flow expanding.", emoji: "◉" },
  confused: { label: "Confused", color: "var(--state-confused)", description: "Cognitive friction detected.", emoji: "◐" },
  overloaded: { label: "Overloaded", color: "var(--state-overloaded)", description: "Too much information density.", emoji: "◍" },
  stressed: { label: "Stressed", color: "var(--state-stressed)", description: "Elevated arousal. Recover.", emoji: "◎" },
};

/**
 * Map raw emotion → cognitive state.
 *
 * Tuned to be SENSITIVE to non-neutral signals: face-api's neutral score is almost
 * always dominant, so we down-weight it and amplify task-relevant deviations.
 *
 * sensitivity ∈ [0.5, 2.5] — higher = more reactive to small expressions.
 * Returns the chosen state and a 0..1 confidence margin.
 */
export function emotionToState(
  scores: Record<Emotion, number>,
  sensitivity = 1.4,
): { state: CognitiveState; confidence: number; raw: Record<CognitiveState, number> } {
  const k = sensitivity;
  const stressed   = ((scores.fearful ?? 0) * 1.2 + (scores.angry ?? 0) * 0.9) * k;
  const overloaded = ((scores.sad ?? 0) * 1.0 + (scores.disgusted ?? 0) * 0.7) * k;
  const confused   = ((scores.surprised ?? 0) * 1.1 + (scores.disgusted ?? 0) * 0.4 + (scores.fearful ?? 0) * 0.3) * k;
  // Neutral is heavily down-weighted; happy still counts toward focused but mildly.
  const focused    = (scores.neutral ?? 0) * 0.55 + (scores.happy ?? 0) * 0.35;

  const raw: Record<CognitiveState, number> = { focused, confused, overloaded, stressed };
  const sorted = Object.entries(raw).sort((a, b) => b[1] - a[1]);
  const state = sorted[0][0] as CognitiveState;
  const top = sorted[0][1];
  const second = sorted[1]?.[1] ?? 0;
  const confidence = Math.max(0, Math.min(1, (top - second) / Math.max(0.001, top)));
  return { state, confidence, raw };
}

export function smoothStates(history: CognitiveState[]): CognitiveState {
  if (history.length === 0) return "focused";
  // Recent frames weighted more.
  const weights: Record<string, number> = {};
  history.forEach((s, i) => {
    const w = 1 + i * 0.4;
    weights[s] = (weights[s] ?? 0) + w;
  });
  return Object.entries(weights).sort((a, b) => b[1] - a[1])[0][0] as CognitiveState;
}

export function formatStreak(seconds: number): string {
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}
