import type { CognitiveState } from "./cognitive";

export type SuggestionAction =
  | "keep-going"
  | "open-explain"
  | "reduce-density"
  | "start-breathing"
  | "show-video";

export interface Suggestion {
  state: CognitiveState;
  headline: string;
  detail: string;
  primary: { label: string; action: SuggestionAction };
  secondary?: { label: string; action: SuggestionAction };
}

export const SUGGESTIONS: Record<CognitiveState, Suggestion> = {
  focused: {
    state: "focused",
    headline: "You're in flow.",
    detail: "Cognitive load is balanced. This is the moment to tackle the hard idea.",
    primary: { label: "Keep going", action: "keep-going" },
    secondary: { label: "Watch a deep dive", action: "show-video" },
  },
  confused: {
    state: "confused",
    headline: "Friction detected.",
    detail: "Your expression suggests the concept didn't land. Switching to Explain Mode and surfacing a 2-minute video.",
    primary: { label: "Open Explain Mode", action: "open-explain" },
    secondary: { label: "Play short video", action: "show-video" },
  },
  overloaded: {
    state: "overloaded",
    headline: "Too much at once.",
    detail: "Density is high. I'll chunk the lesson into single ideas and dim non-essential UI.",
    primary: { label: "Reduce density", action: "reduce-density" },
    secondary: { label: "Visual walkthrough", action: "show-video" },
  },
  stressed: {
    state: "stressed",
    headline: "Take a breath.",
    detail: "Arousal is elevated. A 30-second breathing reset will restore baseline before you continue.",
    primary: { label: "Start breathing", action: "start-breathing" },
    secondary: { label: "Guided 4-min reset", action: "show-video" },
  },
};
