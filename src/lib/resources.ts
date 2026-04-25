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

/**
 * Curated free YouTube resources for the current lesson (Recursion).
 * Selected by cognitive state — confused users get gentler intros, focused users get deep dives.
 */
export const LESSON_VIDEOS: Record<CognitiveState, VideoResource[]> = {
  confused: [
    {
      title: "Recursion in 100 Seconds",
      channel: "Fireship",
      duration: "2:25",
      embed: "https://www.youtube.com/embed/rf60MejMz3E",
      url: "https://www.youtube.com/watch?v=rf60MejMz3E",
      thumb: "https://i.ytimg.com/vi/rf60MejMz3E/hqdefault.jpg",
      why: "Fastest possible mental model — perfect when something didn't click.",
    },
    {
      title: "What on Earth is Recursion?",
      channel: "Computerphile",
      duration: "9:40",
      embed: "https://www.youtube.com/embed/Mv9NEXX1VHc",
      url: "https://www.youtube.com/watch?v=Mv9NEXX1VHc",
      thumb: "https://i.ytimg.com/vi/Mv9NEXX1VHc/hqdefault.jpg",
      why: "Story-led explanation, no code panic.",
    },
  ],
  overloaded: [
    {
      title: "Recursion, the Simple Way",
      channel: "Reducible",
      duration: "11:50",
      embed: "https://www.youtube.com/embed/IJDJ0kBx2LM",
      url: "https://www.youtube.com/watch?v=IJDJ0kBx2LM",
      thumb: "https://i.ytimg.com/vi/IJDJ0kBx2LM/hqdefault.jpg",
      why: "One idea at a time, visual, calm pacing.",
    },
  ],
  stressed: [
    {
      title: "Box Breathing — 4 minutes",
      channel: "Calm",
      duration: "4:00",
      embed: "https://www.youtube.com/embed/tEmt1Znux58",
      url: "https://www.youtube.com/watch?v=tEmt1Znux58",
      thumb: "https://i.ytimg.com/vi/tEmt1Znux58/hqdefault.jpg",
      why: "Reset arousal before returning to the lesson.",
    },
  ],
  focused: [
    {
      title: "5 Simple Steps for Solving Any Recursive Problem",
      channel: "Reducible",
      duration: "21:03",
      embed: "https://www.youtube.com/embed/ngCos392W4w",
      url: "https://www.youtube.com/watch?v=ngCos392W4w",
      thumb: "https://i.ytimg.com/vi/ngCos392W4w/hqdefault.jpg",
      why: "You're in flow — go deeper with a structured method.",
    },
  ],
};
