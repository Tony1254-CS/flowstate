import type { CognitiveState } from "./cognitive";

export interface Suggestion {
  state: CognitiveState;
  headline: string;
  detail: string;
  action: string;
}

export const SUGGESTIONS: Record<CognitiveState, Suggestion> = {
  focused: {
    state: "focused",
    headline: "You're in flow.",
    detail: "Cognitive load is balanced. This is the moment to tackle the hard idea.",
    action: "Keep going",
  },
  confused: {
    state: "confused",
    headline: "Friction detected.",
    detail: "Your expression suggests the concept didn't land. I'll switch to Explain Mode and offer a simpler analogy.",
    action: "Open Explain Mode",
  },
  overloaded: {
    state: "overloaded",
    headline: "Too much at once.",
    detail: "Density is high. I'll chunk the lesson into single ideas and dim non-essential UI.",
    action: "Reduce density",
  },
  stressed: {
    state: "stressed",
    headline: "Take a breath.",
    detail: "Arousal is elevated. A 30-second breathing reset will restore baseline before you continue.",
    action: "Start breathing",
  },
};
