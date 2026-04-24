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

// Map raw emotion → cognitive state (heuristic, research-inspired)
export function emotionToState(scores: Record<Emotion, number>): CognitiveState {
  const stressed = (scores.fearful ?? 0) + (scores.angry ?? 0) * 0.7;
  const overloaded = (scores.sad ?? 0) * 0.7 + (scores.disgusted ?? 0) * 0.5;
  const confused = (scores.surprised ?? 0) + (scores.disgusted ?? 0) * 0.4;
  const focused = (scores.neutral ?? 0) + (scores.happy ?? 0) * 0.6;

  const map: Record<CognitiveState, number> = { focused, confused, overloaded, stressed };
  return (Object.entries(map).sort((a, b) => b[1] - a[1])[0][0] as CognitiveState);
}

export function smoothStates(history: CognitiveState[]): CognitiveState {
  if (history.length === 0) return "focused";
  const counts: Record<string, number> = {};
  for (const s of history) counts[s] = (counts[s] ?? 0) + 1;
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] as CognitiveState;
}

export function formatStreak(seconds: number): string {
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}
