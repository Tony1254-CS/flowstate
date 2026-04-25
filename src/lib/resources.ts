import type { CognitiveState } from "./cognitive";

export interface VideoResource {
  title: string;
  channel: string;
  duration: string;
  /** YouTube embed URL (no autoplay) */
  embed: string;
  /** Click-out link */
  url: string;
  thumb: string;
  why: string;
}

const yt = (id: string) => ({
  embed: `https://www.youtube-nocookie.com/embed/${id}`,
  url: `https://www.youtube.com/watch?v=${id}`,
  thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
});

/**
 * Curated free YouTube resources for the current lesson (Recursion).
 * Confused → fastest possible mental models. Overloaded → calm visual pacing.
 * Stressed → resets. Focused → deep dives.
 */
export const LESSON_VIDEOS: Record<CognitiveState, VideoResource[]> = {
  confused: [
    {
      title: "Recursion in 100 Seconds",
      channel: "Fireship",
      duration: "2:25",
      ...yt("rf60MejMz3E"),
      why: "Fastest possible mental model — perfect when something didn't click.",
    },
    {
      title: "What on Earth is Recursion?",
      channel: "Computerphile",
      duration: "9:40",
      ...yt("Mv9NEXX1VHc"),
      why: "Story-led explanation, no code panic.",
    },
    {
      title: "Recursion explained simply",
      channel: "freeCodeCamp",
      duration: "13:09",
      ...yt("KEEKn7Me-ms"),
      why: "Step-by-step with simple visuals.",
    },
    {
      title: "Recursion — Harvard CS50",
      channel: "CS50",
      duration: "8:43",
      ...yt("mz6tAJMVmfM"),
      why: "Classic professor-led intro from CS50.",
    },
  ],
  overloaded: [
    {
      title: "Recursion, the Simple Way",
      channel: "Reducible",
      duration: "11:50",
      ...yt("IJDJ0kBx2LM"),
      why: "One idea at a time, visual, calm pacing.",
    },
    {
      title: "How Recursion Works (animated)",
      channel: "Spanning Tree",
      duration: "8:33",
      ...yt("IJDJ0kBx2LM"),
      why: "Animated walkthrough with no jargon.",
    },
  ],
  stressed: [
    {
      title: "Box Breathing — 4 minutes",
      channel: "Calm",
      duration: "4:00",
      ...yt("tEmt1Znux58"),
      why: "Reset arousal before returning to the lesson.",
    },
    {
      title: "60-second reset breath",
      channel: "Headspace",
      duration: "1:00",
      ...yt("inpok4MKVLM"),
      why: "Quick nervous-system reset.",
    },
  ],
  focused: [
    {
      title: "5 Steps for Solving Any Recursive Problem",
      channel: "Reducible",
      duration: "21:03",
      ...yt("ngCos392W4w"),
      why: "You're in flow — go deeper with a structured method.",
    },
    {
      title: "Recursion vs Iteration — when to use which",
      channel: "Computerphile",
      duration: "10:46",
      ...yt("HXNhEYqFo0o"),
      why: "Trade-offs only useful when your mind is sharp.",
    },
  ],
};
