import type { CognitiveState } from "./cognitive";

/** Stable topic ids that the recommendation tuner filters by. */
export type Topic =
  | "recursion"
  | "algorithms"
  | "data-structures"
  | "javascript"
  | "typescript"
  | "react"
  | "python"
  | "math"
  | "system-design"
  | "databases"
  | "ml"
  | "web"
  | "career"
  | "wellness";

export const TOPIC_META: Record<Topic, { label: string; emoji: string; description: string }> = {
  recursion: { label: "Recursion", emoji: "🔁", description: "Functions calling themselves, base cases, call stack." },
  algorithms: { label: "Algorithms", emoji: "🧮", description: "Sorting, searching, complexity, problem solving." },
  "data-structures": { label: "Data Structures", emoji: "🗂️", description: "Arrays, trees, graphs, hashmaps." },
  javascript: { label: "JavaScript", emoji: "🟨", description: "Language features, async, closures, the runtime." },
  typescript: { label: "TypeScript", emoji: "🔷", description: "Types, generics, narrowing, real-world TS." },
  react: { label: "React", emoji: "⚛️", description: "Components, hooks, state, modern React patterns." },
  python: { label: "Python", emoji: "🐍", description: "Syntax, idioms, standard library." },
  math: { label: "Math for CS", emoji: "📐", description: "Discrete math, induction, proofs, logic." },
  "system-design": { label: "System Design", emoji: "🏗️", description: "Architecture, scaling, trade-offs." },
  databases: { label: "Databases", emoji: "🗄️", description: "SQL, indexes, joins, transactions." },
  ml: { label: "Machine Learning", emoji: "🤖", description: "Models, training, neural nets, intuition." },
  web: { label: "Web Fundamentals", emoji: "🌐", description: "HTTP, browsers, the network, the platform." },
  career: { label: "Career & Mindset", emoji: "🎯", description: "Interviews, growth, study habits." },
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
    { title: "Recursion in 100 Seconds", channel: "Fireship", duration: "2:25", ...yt("rf60MejMz3E"),
      why: "Fastest possible mental model — perfect when something didn't click.", topics: ["recursion", "algorithms"] },
    { title: "What on Earth is Recursion?", channel: "Computerphile", duration: "9:40", ...yt("Mv9NEXX1VHc"),
      why: "Story-led explanation, no code panic.", topics: ["recursion"] },
    { title: "Recursion explained simply", channel: "freeCodeCamp", duration: "13:09", ...yt("KEEKn7Me-ms"),
      why: "Step-by-step with simple visuals.", topics: ["recursion"] },
    { title: "Recursion — Harvard CS50", channel: "CS50", duration: "8:43", ...yt("mz6tAJMVmfM"),
      why: "Classic professor-led intro from CS50.", topics: ["recursion", "algorithms"] },
    { title: "Big-O Notation in 100 Seconds", channel: "Fireship", duration: "2:39", ...yt("g2o22C3CRfU"),
      why: "Quick mental model for algorithm complexity.", topics: ["algorithms"] },
    { title: "JavaScript in 100 Seconds", channel: "Fireship", duration: "2:09", ...yt("DHjqpvDnNGE"),
      why: "Tiny refresher when JS feels overwhelming.", topics: ["javascript"] },
    { title: "Python in 100 Seconds", channel: "Fireship", duration: "2:26", ...yt("x7X9w_GIm1s"),
      why: "Snap-back overview when Python concepts blur.", topics: ["python"] },
    { title: "TypeScript in 100 Seconds", channel: "Fireship", duration: "2:28", ...yt("zQnBQ4tB3ZA"),
      why: "Quickest way to re-anchor on TS basics.", topics: ["typescript"] },
    { title: "React in 100 Seconds", channel: "Fireship", duration: "2:27", ...yt("Tn6-PIqc4UM"),
      why: "Refresh the React mental model fast.", topics: ["react"] },
    { title: "Hash Tables in 4 Minutes", channel: "Michael Sambol", duration: "4:05", ...yt("knV86FlSXJ8"),
      why: "Simple visual intro to a tricky data structure.", topics: ["data-structures"] },
    { title: "Promises in 10 Minutes", channel: "Web Dev Simplified", duration: "11:53", ...yt("DHvZLI7Db8E"),
      why: "Clear walkthrough when async feels confusing.", topics: ["javascript"] },
    { title: "useState in 5 Minutes", channel: "Web Dev Simplified", duration: "5:24", ...yt("O6P86uwfdR0"),
      why: "Cuts through React state confusion fast.", topics: ["react"] },
    { title: "SQL Joins explained", channel: "Socratica", duration: "5:50", ...yt("9yeOJ0ZMUYw"),
      why: "Visual, no-fluff explanation of joins.", topics: ["databases"] },
    { title: "HTTP in 5 minutes", channel: "Tom Scott", duration: "5:11", ...yt("iYM2zFP3Zn0"),
      why: "Story-style intro to how the web actually works.", topics: ["web"] },
  ],
  overloaded: [
    { title: "Recursion, the Simple Way", channel: "Reducible", duration: "11:50", ...yt("IJDJ0kBx2LM"),
      why: "One idea at a time, visual, calm pacing.", topics: ["recursion"] },
    { title: "Mathematical Induction — visual intro", channel: "3Blue1Brown", duration: "10:12", ...yt("KufsL2VgELo"),
      why: "Slow, visual reasoning — pairs nicely with recursion.", topics: ["math", "recursion"] },
    { title: "Async/Await — calmly explained", channel: "Web Dev Simplified", duration: "10:30", ...yt("V_Kr9OSfDeU"),
      why: "Steady pace through a topic that often overwhelms.", topics: ["javascript"] },
    { title: "But what is a neural network?", channel: "3Blue1Brown", duration: "19:13", ...yt("aircAruvnKk"),
      why: "Slow, visual, reduces ML overwhelm.", topics: ["ml", "math"] },
    { title: "How does the internet work?", channel: "Aaron Titus", duration: "9:18", ...yt("7_LPdttKXPc"),
      why: "Calm narrated walkthrough of foundational web concepts.", topics: ["web"] },
    { title: "Closures, plain and simple", channel: "Fireship", duration: "5:37", ...yt("vKJpN5FAeF4"),
      why: "Short, contained explanation when JS feels heavy.", topics: ["javascript"] },
    { title: "Indexes — how they actually work", channel: "Hussein Nasser", duration: "10:24", ...yt("YuRO9-rOgv4"),
      why: "Steady technical pacing without the firehose.", topics: ["databases"] },
  ],
  stressed: [
    { title: "Box Breathing — 4 minutes", channel: "Calm", duration: "4:00", ...yt("tEmt1Znux58"),
      why: "Reset arousal before returning to the lesson.", topics: ["wellness"] },
    { title: "60-second reset breath", channel: "Headspace", duration: "1:00", ...yt("inpok4MKVLM"),
      why: "Quick nervous-system reset.", topics: ["wellness"] },
    { title: "5-minute focus reset meditation", channel: "Goodful", duration: "5:00", ...yt("ssss7V1_eyA"),
      why: "Short reset for tense study sessions.", topics: ["wellness"] },
    { title: "How to deal with study burnout", channel: "Ali Abdaal", duration: "11:20", ...yt("32mn6Tedmvc"),
      why: "Honest take on pacing yourself through hard learning.", topics: ["career", "wellness"] },
    { title: "10-min study break stretch", channel: "Yoga With Adriene", duration: "10:30", ...yt("M-8FvC3GD8c"),
      why: "Gentle body reset between focus blocks.", topics: ["wellness"] },
  ],
  focused: [
    { title: "5 Steps for Solving Any Recursive Problem", channel: "Reducible", duration: "21:03", ...yt("ngCos392W4w"),
      why: "You're in flow — go deeper with a structured method.", topics: ["recursion", "algorithms"] },
    { title: "Recursion vs Iteration — when to use which", channel: "Computerphile", duration: "10:46", ...yt("HXNhEYqFo0o"),
      why: "Trade-offs only useful when your mind is sharp.", topics: ["recursion", "algorithms"] },
    { title: "System Design Primer (deep dive)", channel: "ByteByteGo", duration: "16:48", ...yt("i7twT3x5yEI"),
      why: "Use focused energy on big-picture architecture.", topics: ["system-design"] },
    { title: "Trees & Graphs explained", channel: "freeCodeCamp", duration: "20:00", ...yt("oSWTXtMglKE"),
      why: "Substantive walk through core data structures.", topics: ["data-structures", "algorithms"] },
    { title: "Dynamic Programming — full course", channel: "freeCodeCamp", duration: "5:10:00", ...yt("oBt53YbR9Kk"),
      why: "Long-form deep dive when the focus tank is full.", topics: ["algorithms", "recursion"] },
    { title: "What's the difference between JS and TS?", channel: "Theo - t3.gg", duration: "13:24", ...yt("ahCwqrYpIuM"),
      why: "Nuanced compare-and-contrast for an alert mind.", topics: ["typescript", "javascript"] },
    { title: "React Hooks — full crash course", channel: "Web Dev Simplified", duration: "1:08:51", ...yt("TNhaISOUy6Q"),
      why: "Fully exploit a focused stretch on real React patterns.", topics: ["react", "javascript"] },
    { title: "How databases store data on disk", channel: "Hussein Nasser", duration: "27:22", ...yt("DEn_VXl04tQ"),
      why: "Deep technical reading, perfect when alert.", topics: ["databases", "system-design"] },
    { title: "But what *is* a Convolutional Neural Network?", channel: "3Blue1Brown", duration: "21:35", ...yt("KuXjwB4LzSA"),
      why: "Concept-rich ML deep dive for an attentive mind.", topics: ["ml", "math"] },
    { title: "Designing Data-Intensive Applications — overview", channel: "ByteByteGo", duration: "11:18", ...yt("UEAMfLPZZhE"),
      why: "Architecture patterns at scale.", topics: ["system-design", "databases"] },
    { title: "How to land a software engineering job", channel: "Mayuko", duration: "14:02", ...yt("wMWAMr5gXnY"),
      why: "Career-strategy thinking is best done in flow.", topics: ["career"] },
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

/**
 * Naive keyword → topic mapping so the LearningCustomizer's free-text "topic"
 * field can auto-narrow recommendations even when the user doesn't explicitly
 * pick chips in the TopicTuner.
 */
export function inferTopicsFromText(text: string): Topic[] {
  const t = text.toLowerCase();
  const map: [Topic, RegExp][] = [
    ["recursion", /\brecurs/],
    ["algorithms", /\b(algorithm|big-o|complexity|sort|search|dp|dynamic programming|greedy)\b/],
    ["data-structures", /\b(data structure|array|linked list|tree|graph|hash|stack|queue|heap)\b/],
    ["javascript", /\b(javascript|js|node\.?js)\b/],
    ["typescript", /\btypescript|tsc?\b/],
    ["react", /\b(react|hooks?|jsx)\b/],
    ["python", /\b(python|pandas|numpy)\b/],
    ["math", /\b(math|linear algebra|calculus|probabilit|statistic|induction)\b/],
    ["system-design", /\b(system design|microservice|architecture|scal)/],
    ["databases", /\b(database|sql|postgres|mysql|index|join)\b/],
    ["ml", /\b(machine learning|ml|neural|deep learning|transformer|llm|ai)\b/],
    ["web", /\b(http|web|browser|css|html|network)\b/],
    ["career", /\b(interview|career|job|resume)\b/],
    ["wellness", /\b(stress|burnout|focus|breath|meditat|sleep)\b/],
  ];
  return map.filter(([, re]) => re.test(t)).map(([topic]) => topic);
}
