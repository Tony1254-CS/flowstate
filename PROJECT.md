# FlowState — Complete Build Specification

A real-time **Cognitive Flow Engine for Adaptive Learning**. Two-sided platform: teachers publish multimodal content; students learn while a webcam sensor infers their cognitive state and an AI tutor adapts. Aggregated per-segment attention data tells teachers exactly where their content loses students.

This document contains everything needed to rebuild the project from scratch.

---

## 1. Product Overview

### Core research loop
```
Teacher uploads content
   → System splits into SEGMENTS (PDF page / 15s video window / ~800-char text chunk)
      → Student studies; webcam infers state ~1–4×/sec, smoothed into a STABLE state
         → For each segment we log: seconds_viewed, state distribution, confusion events
            → Teacher heatmap aggregates ACROSS students (privacy floor n≥3)
               → RAG tutor proactively intervenes when student sits in confused/overloaded
```

The scientific contribution: **the same segment causing confusion in ≥X% of students is objective evidence of a content gap**, not per-student quirk.

### Cognitive states
`focused | confused | overloaded | stressed` — mapped from face-api.js emotion scores with non-linear neutral suppression, baseline calibration, EMA smoothing (α=0.35), plus hysteresis (5 consecutive winning frames, ≥0.15 margin) before promoting to the *stable* state that drives all UI/AI/logging.

### Aesthetic
Dark, cinematic, glass-morphic. Charcoal + cyan. Apple HIG / Linear.app polish. No layout shifts on state change; only a thin ribbon color updates.

---

## 2. Tech Stack

| Layer | Choice |
|---|---|
| Framework | **TanStack Start v1** (React 19, Vite 7, Cloudflare Worker SSR) |
| Styling | Tailwind v4 (native `@import` in `src/styles.css`), shadcn/ui, Framer Motion |
| Routing | TanStack Router (file-based, `src/routes/`) |
| State (client) | Zustand (`cognitive-store`), React Context (`SessionProvider`) |
| Data fetching | TanStack Query + `createServerFn` |
| Backend | Lovable Cloud (Supabase: Postgres + Auth + Storage + pgvector) |
| Auth | Supabase email/password + Google OAuth (via Lovable broker) |
| AI | Lovable AI Gateway — `google/gemini-3-flash-preview` (chat), `google/gemini-embedding-001` (RAG) |
| Vision | `face-api.js` in-browser (TinyFaceDetector + FaceExpressionNet) |
| PDF ingest | `document--parse_document` skill on server |
| Export | `jspdf` for PDF reports |
| PWA | Custom `public/sw.js` (NetworkFirst HTML, SWR assets) + `manifest.webmanifest` |

**Server rules:** all app-internal logic uses `createServerFn` from `@tanstack/react-start`. Edge functions only for webhooks. `SUPABASE_SERVICE_ROLE_KEY` never leaves the server; use `requireSupabaseAuth` middleware for user-scoped queries.

---

## 3. Database Schema (Postgres / Supabase)

Every `CREATE TABLE public.*` must be followed by `GRANT` block, then `ENABLE RLS`, then policies.

### Enums & extensions
```sql
create extension if not exists vector;
create type app_role as enum ('student', 'teacher');
create type lesson_kind as enum ('pdf','slides','text','video_youtube','video_upload');
create type segment_kind as enum ('page','chunk','window');
```

### Tables
```sql
-- Auth-adjacent
profiles(user_id uuid PK → auth.users, display_name text, avatar_url text, created_at, updated_at)
user_roles(id uuid PK, user_id uuid → auth.users, role app_role, UNIQUE(user_id,role))

-- Content
courses(id, teacher_id → auth.users, title, slug UNIQUE, description, is_published bool, timestamps)
lessons(id, course_id → courses, title, order_index, kind lesson_kind,
        source_url text, source_storage_path text, transcript text, duration_sec int, timestamps)
segments(id, lesson_id → lessons, order_index, kind segment_kind, text,
         page_number int, start_sec int, end_sec int, thumbnail_url, timestamps)
segment_embeddings(segment_id PK → segments, embedding vector(768))  -- gemini-embedding-001 default dim

-- Learning
enrollments(id, student_id → auth.users, course_id → courses, UNIQUE(student_id,course_id))
study_sessions(id, student_id, lesson_id → lessons, started_at, ended_at)
attention_samples(id bigserial, session_id → study_sessions, segment_id → segments,
                  second_index int, stable_state text, confidence real, raw_scores jsonb, created_at)
intervention_events(id, session_id, segment_id, trigger_state text, action text, taken bool, created_at)
state_corrections(id, session_id, segment_id, reported_state text, sensor_state text, created_at)
```

### Aggregate view (privacy-floored)
```sql
create view segment_attention_stats as
select s.id as segment_id, s.lesson_id, l.course_id,
       count(distinct ss.student_id) as n_students,
       count(*) filter (where a.stable_state = 'focused')::float / nullif(count(*),0)     as focused_rate,
       count(*) filter (where a.stable_state = 'confused')::float / nullif(count(*),0)    as confused_rate,
       count(*) filter (where a.stable_state = 'overloaded')::float / nullif(count(*),0)  as overloaded_rate,
       count(*) filter (where a.stable_state = 'stressed')::float / nullif(count(*),0)    as stressed_rate
from segments s
join lessons l on l.id = s.lesson_id
left join attention_samples a on a.segment_id = s.id
left join study_sessions ss on ss.id = a.session_id
group by s.id, s.lesson_id, l.course_id
having count(distinct ss.student_id) >= 3;   -- privacy floor
```

### Security-definer functions
- `has_role(_user_id uuid, _role app_role) returns boolean` — used in every RLS policy for teacher/student checks. Never store role on `profiles`.
- `handle_new_user()` trigger on `auth.users` insert → creates `profiles` row from `raw_user_meta_data`.
- `match_segments(_course_id, _query_embedding, _match_count)` → RAG retrieval.
- `set_updated_at()` trigger for all `updated_at` columns.

### RLS summary
- `profiles`: user reads/updates own row.
- `user_roles`: user reads own row; insert once via `setMyRole` server fn.
- `courses`: teacher CRUD own (`teacher_id = auth.uid()` AND `has_role('teacher')`); `anon`+`authenticated` SELECT where `is_published = true`.
- `lessons` / `segments`: teacher CRUD own via course join; enrolled students SELECT via enrollment join; anon reads segments only for published courses.
- `enrollments`: student CRUD own.
- `study_sessions` / `attention_samples` / `intervention_events` / `state_corrections`: student writes own; teacher reads only through the aggregate view.
- `segment_embeddings`: teacher of course inserts/updates; enrolled students select.

### Storage
Private bucket `lesson-media`. Path convention: `{teacher_id}/{course_id}/{lesson_id}/{filename}`. RLS: teacher upload/read/delete own path; enrolled students read via signed URL from server fn.

---

## 4. Routes (file-based, `src/routes/`)

```
__root.tsx                 Head metadata, favicon, providers, <Outlet/>
index.tsx                  Public landing — dual CTA "I'm a teacher" / "I'm a student"
auth.tsx                   Public — email/password + Google (via lovable.auth.signInWithOAuth)
app.tsx                    Public solo demo (no login) — original single-user experience
stats.tsx                  Public — analytics for the solo demo session

_authenticated.tsx         Integration-managed layout (ssr:false, redirects to /auth)
_authenticated/onboarding.tsx                       Pick role: student/teacher
_authenticated/teacher/index.tsx                    Course dashboard (list/create)
_authenticated/teacher/courses.$courseId.tsx       Lesson uploader + Insights heatmap tabs
_authenticated/learn/index.tsx                     Browse & enroll in published courses
_authenticated/learn/lessons.$lessonId.tsx         Reading surface + webcam + AI tutor
```

Rules:
- **Every route with a loader** sets `errorComponent` and `notFoundComponent`.
- **Public routes** never call `requireSupabaseAuth`-guarded server fns from loaders (SSR has no bearer token). Public course previews use a server publishable client + narrow `anon` policies.
- **OAuth `redirect_uri`** = `window.location.origin` (public route). Never point at `/_authenticated/*`.

---

## 5. Server Functions (`src/lib/*.functions.ts`)

All use `createServerFn().middleware([requireSupabaseAuth]).inputValidator(zod).handler(...)`.

| File | Exports |
|---|---|
| `auth.functions.ts` | `getMyRole`, `setMyRole` |
| `courses.functions.ts` | `listMyCourses`, `createCourse`, `publishCourse`, `listPublishedCourses`, `enroll`, `getCourse`, `addTextLesson`, `addYouTubeLesson`, `addPdfLesson` (calls `document--parse_document` server-side), `getLessonForStudent` (enrollment-gated + signed URLs) |
| `samples.functions.ts` | `startStudySession`, `endStudySession`, `flushSamples` (batched every 10s, max 120/req), `logIntervention`, `logStateCorrection` |
| `tutor.functions.ts` | `tutorReply` (RAG: embed → match_segments top-6 → Gemini chat), `embedLesson` (backfill embeddings) |
| `insights.functions.ts` | `courseInsights` (teacher only, reads `segment_attention_stats`) |
| `embeddings.server.ts` | `embedText(text)` → calls Lovable AI Gateway `/v1/embeddings` with `google/gemini-embedding-001` |

Never import `client.server.ts` at module top-level of a `*.functions.ts` file — always `await import(...)` inside the handler.

---

## 6. Cognitive Pipeline

### `src/lib/cognitive.ts`
Pure function `emotionToState(raw, baseline?)`:
1. Subtract calibration baseline from each emotion score.
2. Non-linear neutral suppression: `neutral' = neutral^3` so any non-neutral signal dominates.
3. Weighted mapping →
   - `confused` ← surprised + fearful
   - `overloaded` ← sad + disgusted + high angry
   - `stressed` ← angry + fearful spike
   - `focused` ← default / happy / low-arousal neutral
4. Returns `{ state, scores{4}, confidence }`.

### `src/lib/cognitive-store.ts` (Zustand)
```
rawState, stableState, scores, confidence, baseline,
history[] (rolling second-by-second),
sensitivity, demoMode, sensingPaused, fpsThrottle
```
`ingestFrame(rawScores)`:
1. Apply EMA (α = 0.35) to smooth scores.
2. Compute `rawState` from smoothed scores.
3. Push to history.
4. **Hysteresis promotion**: if the same rawState wins **5 consecutive frames** with a **≥0.15 margin** over the runner-up AND `confidence ≥ 0.15`, promote to `stableState`. Otherwise keep previous stableState.
5. Fire subscribers only on `stableState` change.

### `src/lib/use-stable-state.ts`
React hook wrapping the store; adds a 12-second dwell before returning a new state for surfaces where even the hysteresis-gated state would still be too twitchy (video recommendations).

### Sampling loop (student learn view)
- `WebcamModule` runs face-api.js every 250–1000ms (throttleable via PrivacyControls).
- `IntersectionObserver` tracks which segment DOM element is currently in view (>60% visible).
- Every 1s: push `{ segment_id, second_index, stable_state, confidence, raw_scores }` into a client buffer.
- Every 10s (and on segment change / blur / unmount): `flushSamples`.

### Proactive interventions
Throttled to once per 3 min per (segment, action):
- `confused` ≥ 20s → chip "Want an analogy?" → `tutorReply` with a rewrite prompt.
- `overloaded` ≥ 15s → chip "4-sentence version?".
- `stressed` twice within 3 min → chip "60-sec breather?" → `BreathingOverlay`.

Every fired chip is logged via `logIntervention(taken=false)`; if clicked, updated to `taken=true`.

---

## 7. Key Components

| Component | Responsibility |
|---|---|
| `NeuralBackground` | Ambient animated gradient/particles. Pure CSS/canvas, no state coupling. |
| `WebcamModule` | Loads face-api models (`/models/*`), captures video, runs inference on interval, applies calibration, updates cognitive store. Shows reticle, FPS, latency. |
| `PrivacyControls` | Toggle sensing, throttle FPS (1/2/4Hz), wipe local session data. |
| `PerformanceHealthPanel` | Cognitive Health ring (0–100), sensitivity slider, correction chips. |
| `FlowStreak` | Consecutive-focused-minutes counter. |
| `AdaptiveLearningPanel` | Explain-Mode: reduced density + AI rewrite trigger. |
| `AIChatPanel` / `AITutorPanel` | Chat UI. In student learn view, always docked (never auto-open/close). Injects live `stableState` into system prompt. |
| `AIExplainPanel` | One-shot content explainer with file upload (PDF/TXT/MD/code). |
| `SuggestionBanner` | Min-visible 8s, only fires on stableState change. |
| `BreathingOverlay` | Full-screen 4-7-8 breathing exercise. |
| `VideoModal` | YouTube playback with queue, autoplay-next, auto-pause on stressed/overloaded. |
| `TopicTuner` / `LearningCustomizer` | User-defined goal/topic filter for solo demo resources. |
| `AnalyticsSidebar` | Session timeline, state distribution, PDF export. |
| `OfflineBanner` + `offline-snapshot.ts` | LocalStorage snapshot every 10s; banner when `!navigator.onLine`. |

---

## 8. Teacher Insights Dashboard

`/teacher/courses/$courseId` → **Insights** tab.

Per lesson, render a horizontal strip of cells (one per segment). Cell color = confusion+overloaded rate: green → yellow → red. Hover shows `n_students`, state distribution, drop-off. Cells with `n_students < 3` render as diagonal-striped "insufficient data" — no numbers.

Below the strip: **Weakest Segments** list — top 5 by `confused_rate + overloaded_rate`, each with segment preview and "Open in editor" link.

Export: `/teacher/courses/$courseId/export` → JSON of k-anonymized per-second samples + methods section (model, cadence, α, hysteresis N + margin, calibration procedure). PDF report via jsPDF: heatmap + weakest + methods.

---

## 9. RAG Tutor (`tutor.functions.ts`)

1. Take last user message + course_id + current `stableState`.
2. `embedText(message)` via Gemini embeddings.
3. `supabase.rpc('match_segments', { _course_id, _query_embedding, _match_count: 6 })`.
4. Build system prompt:
   ```
   You are the student's course tutor. Answer ONLY from the course material below.
   If it's not there, say "That's not covered in this course yet — ask your instructor."
   Adaptation hint: <stateHint[liveState]>
   Course material:
   [p.3] ...text...
   ---
   [15s] ...text...
   ```
5. POST to `https://ai.gateway.lovable.dev/v1/chat/completions` with `Lovable-API-Key` header, `google/gemini-3-flash-preview`.
6. Handle 429 (rate limit) and 402 (credits) with clear UI errors.

Fallback: if embeddings fail, return the first 6 segments of the course in order.

---

## 10. Environment & Secrets

Server-only: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `LOVABLE_API_KEY` (auto-provisioned).

Client (`import.meta.env`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`.

`src/start.ts` registers `attachSupabaseAuth` in `functionMiddleware` so protected server fns receive a bearer token automatically.

---

## 11. PWA

- `public/manifest.webmanifest` — name, icons (192/512), theme `#0a0a0f`, background `#0a0a0f`, display `standalone`.
- `public/icon.svg` + generated PNGs.
- `public/sw.js` — NetworkFirst for HTML, SWR for assets, skip API + `/_serverFn/*` + preview iframes.
- `src/lib/register-sw.tsx` — production-only registration, skipped inside Lovable editor preview iframe.
- `__root.tsx` head: viewport, apple-touch-icon, theme-color, manifest link.

---

## 12. Build Order

1. Scaffold TanStack Start; strip default template. Set head metadata.
2. Enable Lovable Cloud. Migration: enums, profiles, user_roles, `has_role`, `handle_new_user`, `set_updated_at`, GRANTs.
3. `/auth` + `/onboarding` + role-gated redirects. Configure Google provider.
4. Content migration: courses, lessons, segments, embeddings, enrollments. Storage bucket + policies.
5. Teacher CRUD: create course, add text lesson (auto-chunk 800 chars), add YouTube lesson (auto-15s windows).
6. Cognitive pipeline: `cognitive.ts` + Zustand store with hysteresis + baseline calibration. `WebcamModule`.
7. Student learn view: enrollment browser, lesson reader, IntersectionObserver segment tracking, sample batching.
8. Session tables + `flushSamples` + `segment_attention_stats` view.
9. Insights dashboard (heatmap, weakest, privacy floor).
10. Embeddings backfill + RAG `tutorReply` + `AITutorPanel` + proactive interventions + corrections.
11. PDF ingest via `document--parse_document`. Video upload with signed URLs.
12. Exports (JSON + PDF report). PWA. Offline snapshot.
13. Polish: layout stability audit (no shifts on state change), demo-mode gating behind `?debug=1`.

---

## 13. Success Criteria

- Teacher uploads a PDF; after ≥3 students study, heatmap pinpoints exact pages causing confused/overloaded.
- Student never sees the tutor's answer rewritten mid-read; state changes affect **next** message only.
- Weakest-segment ranking reproducible from exported JSON.
- Interventions never fire more than once per 3 min per segment.
- No aggregate bucket with `<3` students ever exposed to teacher.
- Lighthouse PWA pass on published `.lovable.app` URL.

---

## 14. Out of Scope (v1)

Payments, live "classroom" mode, auto-transcription of uploaded video, teacher-side A/B revisions, native mobile app.
