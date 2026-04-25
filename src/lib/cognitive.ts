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
 * face-api's `neutral` score saturates near 1.0 even on clearly non-neutral faces,
 * so we apply an aggressive *non-linear* attenuation: neutral is scaled by (1 - max(other))^2.
 * The slightest activation of any other emotion crushes neutral's vote, making the system
 * extremely responsive to micro-expressions.
 *
 * sensitivity ∈ [0.5, 2.5] — multiplies all non-neutral signals.
 * Returns the chosen state and a 0..1 confidence margin.
 */
export function emotionToState(
  scores: Record<Emotion, number>,
  sensitivity = 1.4,
): { state: CognitiveState; confidence: number; raw: Record<CognitiveState, number> } {
  const k = sensitivity;

  // Non-neutral activations
  const happy = scores.happy ?? 0;
  const sad = scores.sad ?? 0;
  const angry = scores.angry ?? 0;
  const fearful = scores.fearful ?? 0;
  const disgusted = scores.disgusted ?? 0;
  const surprised = scores.surprised ?? 0;
  const neutral = scores.neutral ?? 0;

  // Strongest non-neutral signal — used to attenuate neutral
  const maxOther = Math.max(happy, sad, angry, fearful, disgusted, surprised);
  // The more another emotion is active, the more neutral is suppressed.
  // At maxOther = 0.20, neutral keeps ~64% weight; at 0.40, ~36%; at 0.60, ~16%.
  const neutralWeight = Math.pow(Math.max(0, 1 - maxOther * 1.6), 2);

  const stressed   = (fearful * 1.4 + angry * 1.1 + sad * 0.2) * k;
  const overloaded = (sad * 1.3 + disgusted * 0.6 + angry * 0.3) * k;
  const confused   = (surprised * 1.4 + disgusted * 0.6 + fearful * 0.4) * k;
  const focused    = neutral * 0.6 * neutralWeight + happy * 0.55;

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
  // Recent frames weighted more heavily so transitions feel snappy.
  const weights: Record<string, number> = {};
  history.forEach((s, i) => {
    const w = 1 + i * 0.7;
    weights[s] = (weights[s] ?? 0) + w;
  });
  return Object.entries(weights).sort((a, b) => b[1] - a[1])[0][0] as CognitiveState;
}

export function formatStreak(seconds: number): string {
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}
