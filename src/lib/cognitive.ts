export type Emotion = "neutral" | "happy" | "sad" | "angry" | "fearful" | "disgusted" | "surprised";
export type CognitiveState = "focused" | "confused" | "overloaded" | "stressed";

export interface AttentionSignals {
  /** Nose horizontal offset from eye midpoint, normalized by eye distance (roughly -1..1). */
  gazeOffset: number;
  /** true when head yaw exceeds ~looking-away threshold. */
  lookingAway: boolean;
  /** true when head is tilted down noticeably. */
  headDown: boolean;
  /** true when both eyes appear closed (EAR below threshold). */
  eyesClosed: boolean;
  /** true when landmark centroid is jittery over recent frames. */
  restless: boolean;
  /** Composite 0..1 attention score (1 = fully on-screen, eyes open, still). */
  attentionScore: number;
}

export const STATE_META: Record<CognitiveState, {
  label: string;
  color: string;
  description: string;
  emoji: string;
}> = {
  focused: { label: "Focused", color: "var(--state-focused)", description: "Eyes on screen, expression steady.", emoji: "◉" },
  confused: { label: "Confused", color: "var(--state-confused)", description: "Cognitive friction detected.", emoji: "◐" },
  overloaded: { label: "Distracted / Overloaded", color: "var(--state-overloaded)", description: "Looking away or too much density.", emoji: "◍" },
  stressed: { label: "Stressed", color: "var(--state-stressed)", description: "Elevated arousal or drowsy.", emoji: "◎" },
};

/**
 * Fused classifier: emotion + facial-landmark attention signals.
 * Returns instantly-computed state — smoothing is applied elsewhere with a very
 * short window so the UI reacts within ~1 second.
 */
export function emotionToState(
  scores: Record<Emotion, number>,
  sensitivity = 1.4,
  attention?: AttentionSignals | null,
): { state: CognitiveState; confidence: number; raw: Record<CognitiveState, number> } {
  const k = sensitivity;

  const happy = scores.happy ?? 0;
  const sad = scores.sad ?? 0;
  const angry = scores.angry ?? 0;
  const fearful = scores.fearful ?? 0;
  const disgusted = scores.disgusted ?? 0;
  const surprised = scores.surprised ?? 0;
  const neutral = scores.neutral ?? 0;

  const maxOther = Math.max(happy, sad, angry, fearful, disgusted, surprised);
  const neutralWeight = Math.pow(Math.max(0, 1 - maxOther * 1.6), 2);

  let stressed   = (fearful * 1.4 + angry * 1.1 + sad * 0.2) * k;
  let overloaded = (sad * 1.3 + disgusted * 0.6 + angry * 0.3) * k;
  let confused   = (surprised * 1.4 + disgusted * 0.6 + fearful * 0.4) * k;
  let focused    = neutral * 0.6 * neutralWeight + happy * 0.55;

  // Attention overrides — these are strong, instant signals.
  if (attention) {
    if (attention.eyesClosed) {
      // Drowsy → stressed with high weight; kill focus.
      stressed += 1.2;
      focused *= 0.1;
    }
    if (attention.lookingAway || attention.headDown) {
      // Not looking at screen → distracted (mapped to overloaded).
      overloaded += 1.0;
      focused *= 0.15;
    }
    if (attention.restless) {
      stressed += 0.35;
      focused *= 0.6;
    }
    // Reward genuine attention.
    if (attention.attentionScore > 0.75 && !attention.lookingAway && !attention.eyesClosed) {
      focused += 0.35 * attention.attentionScore;
    }
  }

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
  const weights: Record<string, number> = {};
  history.forEach((s, i) => {
    const w = 1 + i * 1.2; // very reactive — latest frame dominates
    weights[s] = (weights[s] ?? 0) + w;
  });
  return Object.entries(weights).sort((a, b) => b[1] - a[1])[0][0] as CognitiveState;
}

export function formatStreak(seconds: number): string {
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}
