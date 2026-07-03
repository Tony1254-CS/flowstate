
# Student Dashboard v2 — the sellable learner surface

Right now `/learn` is a bare list. This plan turns it into a **real learner home** with progress, streaks, insights, and a polished study→review loop. Everything is data-driven from tables we already have (`enrollments`, `study_sessions`, `attention_samples`, `intervention_events`, `segments`, `lessons`) plus 3 small additions.

---

## What the student sees (5 surfaces)

### 1. `/learn` — Home dashboard (replaces current list)

```
────────────────────────────────────────────────────────────
 Welcome back, {name}                        🔥 7-day streak
────────────────────────────────────────────────────────────
 ┌─ CONTINUE LEARNING ───────────────┐ ┌─ THIS WEEK ──────┐
 │  Lesson thumbnail                 │ │  Focus     72% ▲ │
 │  "Chapter 3 · Neural Nets"        │ │  Time      2h 14 │
 │  ▓▓▓▓▓▓▓░░░ 62% · 12 min left     │ │  Sessions  5     │
 │  [Resume →]                       │ │  ▁▃▅▂▇▄▆ 7d      │
 └───────────────────────────────────┘ └──────────────────┘

 ┌─ YOUR CLASSROOMS ──────────────────────────────────────┐
 │ Card · progress bar · next lesson · teacher · focus %  │
 │ Card · progress bar · next lesson · teacher · focus %  │
 └────────────────────────────────────────────────────────┘

 ┌─ REVIEW QUEUE (spaced repetition) ─────────────────────┐
 │ 3 segments you struggled with · [Start 5-min review]   │
 └────────────────────────────────────────────────────────┘

 ┌─ ACHIEVEMENTS ────────────┐ ┌─ JOIN A CLASSROOM ──────┐
 │ 🎯 First Focus (5 in row) │ │ [ X 7 K 9 Q P ]  [Join] │
 │ 🏆 Deep Work (60 min)     │ └─────────────────────────┘
 │ 🔥 Streak x 7             │
 └───────────────────────────┘
```

**Widgets:**
- **Continue learning** — most recent unfinished lesson with % complete + minutes-left estimate.
- **This week** — focus %, total study time, session count, 7-day sparkline.
- **Streak** — consecutive days with ≥5 min study.
- **Classroom cards** — cover, subject/level, teacher, progress bar (lessons completed / total), avg focus badge.
- **Review queue** — top 3 segments where the student sat in confused/overloaded (spaced repetition seed).
- **Achievements** — client-computed badges from session data.
- **Join by code** — kept, but compact.

### 2. `/learn/classrooms/$courseId` — Classroom home

- Hero: cover + teacher + join code (for sharing back).
- Lesson list with per-lesson status: not started / in progress (%) / completed / mastered (≥80% focused).
- Personal analytics for this classroom: focus trend, hardest segments, time invested.
- Announcements from teacher (P1).

### 3. `/learn/lessons/$lessonId` — Study surface (upgraded)

Existing view + these upgrades:
- **Live focus ring** around the reading pane (already partly there) — cleaner, animated ribbon showing rolling 30-sec focus %.
- **Progress bar at the top** — % of segments seen for this lesson.
- **Pomodoro-style timer** ("You've studied 23 min · take a 3-min break?").
- **Mini state timeline strip** — last 60 sec of stable state as coloured dots — makes the sensor feel real to the user.
- **"I already know this" / "This is hard"** buttons per segment → calibrates review queue + logs state corrections.

### 4. Session Summary modal (fires on `endStudySession`)

```
Great session — 18 min
Focus 74%   ▓▓▓▓▓▓▓░░░
Segments covered: 8 of 12
You got stuck on: “Backpropagation intuition” · [Review now]
Streak +1 · Badge unlocked: Deep Work
[Save & close]  [Start review pack →]
```

### 5. `/learn/review` — Review pack (auto-generated)

- Pulls top-N segments from `attention_samples` where the student's `confused_rate + overloaded_rate` was highest.
- For each: original content + AI-generated 1-question check (via existing `tutor.functions.ts`) + "Got it" / "Still fuzzy" buttons.
- Marking "Got it" removes from queue; "Still fuzzy" re-queues for tomorrow.

---

## Data & server functions

**One small migration** — nothing structurally new:

```sql
-- Track lesson completion + review scheduling
CREATE TABLE public.lesson_progress (
  id uuid PK, student_id uuid, lesson_id uuid,
  segments_seen int, segments_total int,
  focus_rate real, completed_at timestamptz,
  UNIQUE(student_id, lesson_id)
);
CREATE TABLE public.review_items (
  id uuid PK, student_id uuid, segment_id uuid,
  difficulty real,           -- confused_rate + overloaded_rate
  due_at timestamptz,        -- SM-2-lite spacing
  last_reviewed_at timestamptz
);
CREATE TABLE public.achievements (
  id uuid PK, student_id uuid, code text, unlocked_at timestamptz,
  UNIQUE(student_id, code)
);
-- + GRANTs, RLS (student owns own rows), updated_at triggers.
```

**New server functions** (`src/lib/learner.functions.ts`):
- `getStudentDashboard()` — one call returns: streak, weekly stats + sparkline, continue-learning lesson, classroom cards with progress, top review items, achievements.
- `getClassroomDetail(courseId)` — lessons + per-lesson personal progress + trend.
- `upsertLessonProgress(lessonId, segments_seen, focus_rate)` — called by study surface on flush + on session end.
- `getReviewPack(limit)` / `markReviewed(reviewItemId, gotIt)` — SM-2-lite scheduler.
- `getSessionSummary(sessionId)` — focus %, coverage, hardest segment, unlocked badges.

Achievements are pure-derived; no cron needed (computed on session end).

**Extend existing:**
- `endStudySession` → also compute focus %, upsert `lesson_progress`, seed `review_items` for hard segments, and evaluate achievements.
- `flushSamples` unchanged.

---

## Components (new)

- `<StreakBadge />`, `<FocusSparkline />`, `<ContinueCard />`, `<ClassroomCard />`, `<ReviewQueueCard />`, `<AchievementList />`
- `<SessionSummaryModal />` (fires on unmount / end)
- `<LessonProgressBar />`, `<StateTimelineStrip />`, `<PomodoroNudge />`
- `<ReviewPackRunner />` (the `/learn/review` screen)

---

## Why this makes it sellable

| Buyer signal | What we add |
|---|---|
| Students *want to come back* | Streak + achievements + review queue = daily habit loop |
| Parents / L&D can *see value* | Weekly focus %, hours, coverage, hardest topic — screenshottable |
| Teachers can *prove ROI* | Per-student mastery + focus already in their heatmap |
| Product feels *research-grade* | Live state ribbon + spaced-repetition backed by attention data — nobody else has this |
| Sales demo has a *wow moment* | Session Summary modal + auto-generated review pack from real sensor data |

---

## Build order (single iteration, ~1 pass)

1. Migration: `lesson_progress`, `review_items`, `achievements` (+ GRANTs, RLS, triggers).
2. `learner.functions.ts` with the 5 server fns above.
3. Extend `endStudySession` for progress + review + achievement side-effects.
4. Replace `/learn` with dashboard layout + widget components.
5. Add `/learn/classrooms/$courseId` route.
6. Upgrade lesson surface: progress bar, state-timeline strip, pomodoro nudge, per-segment "hard/easy" buttons.
7. `<SessionSummaryModal />` on end.
8. `/learn/review` page + `<ReviewPackRunner />`.
9. Empty states + skeletons + micro-animations (framer-motion already in stack).

**Out of scope (P1, if you want next):** live class mode, quizzes with auto-grading, discussion threads per segment, mobile app, notifications, leaderboards across classroom.

Approve and I'll ship the whole thing in one build.
