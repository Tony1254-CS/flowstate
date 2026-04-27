import type { CognitiveState } from "./cognitive";

/** Stable topic ids that the recommendation tuner filters by. */
export type Topic =
  | "recursion"
  | "algorithms"
  | "data-structures"
  | "javascript"
  | "python"
  | "math"
  | "system-design"
  | "wellness";

export const TOPIC_META: Record<Topic, { label: string; emoji: string; description: string }> = {
  recursion: { label: "Recursion", emoji: "🔁", description: "Functions calling themselves, base cases, call stack." },
  algorithms: { label: "Algorithms", emoji: "🧮", description: "Sorting, searching, complexity, problem solving." },
  "data-structures": { label: "Data Structures", emoji: "🗂️", description: "Arrays, trees, graphs, hashmaps." },
  javascript: { label: "JavaScript", emoji: "🟨", description: "Language features, async, closures, the runtime." },
  python: { label: "Python", emoji: "🐍", description: "Syntax, idioms, standard library." },
  math: { label: "Math for CS", emoji: "📐", description: "Discrete math, induction, proofs, logic." },
  "system-design": { label: "System Design", emoji: "🏗️", description: "Architecture, scaling, trade-offs." },
  wellness: { label: "Wellness", emoji: "🌿", description: "Breathing, focus resets, micro-breaks." },
};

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
  /** Topic tags — used by the "Tune my recommendations" filter. */
  topics: Topic[];
}

const yt = (id: string) => ({
  embed: `https://www.youtube-nocookie.com/embed/${id}`,
  url: `https://www.youtube.com/watch?v=${id}`,
  thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
});

/**
 * Curated free YouTube resources, tagged by topic so the user can tune them.
 * Confused → fastest possible mental models. Overloaded → calm visual pacing.
 * Stressed → wellness resets. Focused → deep dives.
 */
export const LESSON_VIDEOS: Record<CognitiveState, VideoResource[]> = {
  confused: [
    {
      title: "Recursion in 100 Seconds",
      channel: "Fireship",
      duration: "2:25",
      ...yt("rf60MejMz3E"),
      why: "Fastest possible mental model — perfect when something didn't click.",
      topics: ["recursion", "algorithms"],
    },
    {
      title: "What on Earth is Recursion?",
      channel: "Computerphile",
      duration: "9:40",
      ...yt("Mv9NEXX1VHc"),
      why: "Story-led explanation, no code panic.",
      topics: ["recursion"],
    },
    {
      title: "Recursion explained simply",
      channel: "freeCodeCamp",
      duration: "13:09",
      ...yt("KEEKn7Me-ms"),
      why: "Step-by-step with simple visuals.",
      topics: ["recursion"],
    },
    {
      title: "Recursion — Harvard CS50",
      channel: "CS50",
      duration: "8:43",
      ...yt("mz6tAJMVmfM"),
      why: "Classic professor-led intro from CS50.",
      topics: ["recursion", "algorithms"],
    },
    {
      title: "Big-O Notation in 100 Seconds",
      channel: "Fireship",
      duration: "2:39",
      ...yt("g2o22C3CRfU"),
      why: "Quick mental model for algorithm complexity.",
      topics: ["algorithms"],
    },
    {
      title: "JavaScript in 100 Seconds",
      channel: "Fireship",
      duration: "2:09",
      ...yt("DHjqpvDnNGE"),
      why: "Tiny refresher when JS feels overwhelming.",
      topics: ["javascript"],
    },
    {
      title: "Python in 100 Seconds",
      channel: "Fireship",
      duration: "2:26",
      ...yt("x7X9w_GIm1s"),
      why: "Snap-back overview when Python concepts blur.",
      topics: ["python"],
    },
    {
      title: "Hash Tables in 4 Minutes",
      channel: "Michael Sambol",
      duration: "4:05",
      ...yt("knV86FlSXJ8"),
      why: "Simple visual intro to a tricky data structure.",
      topics: ["data-structures"],
    },
  ],
  overloaded: [
    {
      title: "Recursion, the Simple Way",
      channel: "Reducible",
      duration: "11:50",
      ...yt("IJDJ0kBx2LM"),
      why: "One idea at a time, visual, calm pacing.",
      topics: ["recursion"],
    },
    {
      title: "How Recursion Works (animated)",
      channel: "Spanning Tree",
      duration: "8:33",
      ...yt("IJDJ0kBx2LM"),
      why: "Animated walkthrough with no jargon.",
      topics: ["recursion"],
    },
    {
      title: "Mathematical Induction — visual intro",
      channel: "3Blue1Brown",
      duration: "10:12",
      ...yt("KufsL2VgELo"),
      why: "Slow, visual reasoning — pairs nicely with recursion.",
      topics: ["math", "recursion"],
    },
    {
      title: "Async/Await — calmly explained",
      channel: "Web Dev Simplified",
      duration: "10:30",
      ...yt("V_Kr9OSfDeU"),
      why: "Steady pace through a topic that often overwhelms.",
      topics: ["javascript"],
    },
  ],
  stressed: [
    {
      title: "Box Breathing — 4 minutes",
      channel: "Calm",
      duration: "4:00",
      ...yt("tEmt1Znux58"),
      why: "Reset arousal before returning to the lesson.",
      topics: ["wellness"],
    },
    {
      title: "60-second reset breath",
      channel: "Headspace",
      duration: "1:00",
      ...yt("inpok4MKVLM"),
      why: "Quick nervous-system reset.",
      topics: ["wellness"],
    },
    {
      title: "5-minute focus reset meditation",
      channel: "Goodful",
      duration: "5:00",
      ...yt("ssss7V1_eyA"),
      why: "Short reset for tense study sessions.",
      topics: ["wellness"],
    },
  ],
  focused: [
    {
      title: "5 Steps for Solving Any Recursive Problem",
      channel: "Reducible",
      duration: "21:03",
      ...yt("ngCos392W4w"),
      why: "You're in flow — go deeper with a structured method.",
      topics: ["recursion", "algorithms"],
    },
    {
      title: "Recursion vs Iteration — when to use which",
      channel: "Computerphile",
      duration: "10:46",
      ...yt("HXNhEYqFo0o"),
      why: "Trade-offs only useful when your mind is sharp.",
      topics: ["recursion", "algorithms"],
    },
    {
      title: "System Design Primer (deep dive)",
      channel: "ByteByteGo",
      duration: "16:48",
      ...yt("i7twT3x5yEI"),
      why: "Use focused energy on big-picture architecture.",
      topics: ["system-design"],
    },
    {
      title: "Trees & Graphs explained",
      channel: "freeCodeCamp",
      duration: "20:00",
      ...yt("oSWTXtMglKE"),
      why: "Substantive walk through core data structures.",
      topics: ["data-structures", "algorithms"],
    },
  ],
};

/**
 * Filter the per-state video list down to ones that match any of the selected
 * topics. Empty selection means "no filter" (return everything).
 * If a strict filter would empty the list, we relax to the unfiltered list so
 * the user is never stranded with zero suggestions.
 */
export function filterVideosByTopics(
  videos: VideoResource[],
  selected: Topic[],
): VideoResource[] {
  if (selected.length === 0) return videos;
  const set = new Set(selected);
  const filtered = videos.filter((v) => v.topics.some((t) => set.has(t)));
  return filtered.length > 0 ? filtered : videos;
}
