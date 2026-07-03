## 1. Hide the "Solo demo" from signed-in users

Landing header (`src/routes/index.tsx`) currently shows a permanent `Solo demo` link. Change:
- Only render the `Solo demo` link when `!session`.
- When signed in, replace it with a subtle "Open workspace" chip (role-aware) and a small avatar/menu with Sign out.
- Keep the entire marketing landing accessible to signed-in users, but the pre-login "demo" affordances (the two big Student/Teacher CTA cards and the "Solo demo" nav) collapse into a single "Back to your workspace" banner at the top.

## 2. Teacher Dashboard v2 — the sellable surface

Turn `/teacher` and `/teacher/courses/$courseId` from a plain list into a control room a school would pay for.

### 2a. `/teacher` home — Command center
Replace the flat list with:

```text
┌─ Hero KPIs ────────────────────────────────────────────────┐
│  Active students (7d)  ·  Study minutes  ·  Avg focus %    │
│  Confusion hotspots    ·  Lessons published                │
└────────────────────────────────────────────────────────────┘
┌─ Live now ─────────────────────────────────────────────────┐
│  N students studying right now (last 60s of samples)       │
│  → click a student card → jump to their live state stream  │
└────────────────────────────────────────────────────────────┘
┌─ Needs your attention ─────────────────────────────────────┐
│  • 3 segments in "Photosynthesis" flagged as confusing     │
│  • 2 students haven't opened Lesson 4                      │
│  • 1 lesson still in Draft                                 │
└────────────────────────────────────────────────────────────┘
┌─ Your classrooms (existing card grid, upgraded) ───────────┐
│  Each card: cover, join code, student count, avg focus,    │
│  last activity, tiny 7d sparkline                          │
└────────────────────────────────────────────────────────────┘
```

### 2b. Classroom page — new/upgraded tabs

Existing tabs: Lessons · Students · Insights · Settings. Upgrades:

- **Overview (new default tab)**: KPIs for this classroom, top-3 confusing segments with one-click "Rewrite with AI" (uses `tutorReply`-style call to suggest a clearer rewrite), engagement heatmap (students × lessons grid colored by focus).
- **Lessons**: add per-lesson stats inline (views, avg focus %, completion %, "hotspot" badge if any segment > 35% trouble). Drag to reorder. Duplicate lesson.
- **Students**: add per-student row stats — last active, minutes this week, avg focus, completed lessons, review-queue size, and a `View progress` link opening a per-student drill-down (session history, state timeline, hardest segments). Add "Message student" (in-app note) — persists to a `student_notes` table.
- **Insights**: keep aggregate segment view, add:
  - Class-wide 7-day focus trend chart.
  - "Attention hotspot" report exportable as CSV/PDF.
  - Per-lesson state distribution donut (focused/confused/overloaded/stressed/away).
- **Settings**: add cover-image upload, visibility (public/unlisted/invite-only), allow-late-join toggle, delete classroom.

### 2c. Verifying the pipeline (upload → student → detection → teacher)
Run a checklist inside the plan step and fix any gap surfaced:
1. Teacher uploads lesson (PDF/image/video/text/YouTube) via `LessonUploadModal` → segments created.
2. Student joins by code → sees lesson in `/learn/classrooms/$courseId` → opens lesson.
3. On the study surface, webcam sampler emits `attention_samples` tagged with `lesson_id`, `segment_id`, `student_id`.
4. `endStudySession` writes `lesson_progress`, `review_items`, `achievements`.
5. Teacher's `getCourseInsights` and new `getTeacherDashboard` aggregate those rows into the KPIs above.

Any broken link (missing `segment_id` on samples, missing enrollment check, aggregation off) is fixed in the same pass.

## 3. New "wow" features (differentiators)

Prioritised for demo impact:

1. **AI Rewrite Assistant** — on any confusing segment, one click asks the tutor model to produce a clearer, shorter rewrite. Teacher accepts → updates `segments.text`.
2. **Live Classroom mode** — teacher opens a "Live" page during a lesson: real-time grid of student cognitive states (anonymised avatars, colored by state). Uses Supabase Realtime on `attention_samples`.
3. **AI Lesson Coach (weekly digest)** — server function summarises the week's insights per classroom into a short markdown briefing ("2 sections are consistently losing your class; try X"). Shown on Teacher home, emailable later.
4. **Auto-generated quiz per lesson** — from segments, generate 5 MCQs (via Lovable AI). Student answers feed into `review_items` difficulty.
5. **Share invite link + QR** — beside the join code, generate a QR image for classroom onboarding.
6. **Public classroom pages (SEO)** — a top-level `/c/$joinCode` public landing page (title, teacher name, description, cover) so teachers can share a real URL — huge growth loop.

Only 1, 2, 3, 5 land in this iteration. 4 and 6 stay in the plan as follow-ups.

## 4. Data + server work

Migration:
- `student_notes` (course_id, student_id, teacher_id, body, created_at) with RLS.
- `courses.cover_url text`, `courses.visibility text default 'invite'`.
- Add Realtime publication for `attention_samples`.

New/updated server functions in `src/lib/teacher.functions.ts`:
- `getTeacherDashboard()` → KPIs, live-now students, needs-attention items, per-classroom summaries.
- `getClassroomOverview(courseId)` → KPIs, top hotspots, engagement grid.
- `getLessonStats(courseId)`, `getStudentProgress(courseId, studentId)`.
- `rewriteSegmentWithAI(segmentId)` → returns suggested rewrite; `applySegmentRewrite`.
- `getWeeklyDigest(courseId)`.
- `upsertStudentNote`, `listStudentNotes`.

Reuse existing `endStudySession`, `getCourseInsights`, `tutorReply` where possible.

## 5. Build order

1. Migration (student_notes, cover_url, visibility, realtime publication).
2. `teacher.functions.ts` (dashboard, overview, lesson/student stats, AI rewrite, weekly digest, notes).
3. Rewrite `src/routes/index.tsx` header for auth-aware nav.
4. Rewrite `src/routes/_authenticated/teacher/index.tsx` into the command center.
5. Add Overview tab and upgrade Lessons/Students/Insights/Settings tabs in `courses.$courseId.tsx`.
6. New `/teacher/courses/$courseId/students/$studentId` drill-down route.
7. New `/teacher/courses/$courseId/live` Live Classroom route (Realtime).
8. Verify upload → detection → teacher-side sync end-to-end and patch any gap.

## Out of scope this pass
Auto-graded quizzes, public `/c/$joinCode` SEO pages, mobile app, email delivery of digests, payments/billing.
