
# FlowState v2 — Teacher/Student platform + Cognitive Feedback Loop

Turns FlowState from a solo demo into a two-sided learning platform: **teachers publish content, students learn with a webcam-adaptive tutor, and the system tells teachers exactly which paragraph or which minute of their video is losing students' attention.** This is the shape that supports a real research paper.

## 1. The core loop (research contribution)

```text
Teacher uploads content
        │
        ▼
Content is split into SEGMENTS (PDF page, slide, video 15s window)
        │
        ▼
Student studies → webcam samples cognitive state ~3×/sec → stable state per second
        │
        ▼
For each segment the student sees, we log:
   segment_id, student_id, seconds_viewed,
   state_distribution {focused, confused, overloaded, stressed},
   confusion_events (# times entered confused/overloaded)
        │
        ▼
Teacher dashboard aggregates across ALL students:
   heatmap of confusion/overload rate per segment
   ranked list of "weakest segments"
        │
        ▼
Student-side LLM tutor (RAG over teacher's own content)
   proactively intervenes when the student sits in confused/overloaded >N seconds
```

The signal that makes this a paper: *the same segment causing confusion in ≥X% of students is objective evidence of a content gap*, not a per-student quirk.

## 2. Roles, auth, profiles

- Email/password **and** Google sign-in. Role picked at signup: **student** or **teacher**.
- `profiles` table (display name, avatar, role stored via `user_roles` table — not on profile, per security rules).
- `user_roles` table + `has_role()` security-definer function for RLS.
- Two protected route trees under `_authenticated/`:
  - `/teacher/*` — gated by `has_role('teacher')`.
  - `/learn/*` — gated by `has_role('student')`.
- Public routes: `/` (landing explaining both sides), `/auth`, `/c/:courseSlug` (course preview — title, description, teacher name — no content until enrolled).

## 3. Teacher side

### 3.1 Upload

- Course → Lessons → Segments.
- Supported per lesson: **PDF, slides (PDF export), plain text/markdown, YouTube URL, uploaded video (mp4, ≤ 200 MB) via Cloud Storage bucket `lesson-media` (private, signed URLs)**.
- On upload:
  - PDF → parsed page by page (server function using `document--parse_document`). Each page becomes one **segment** with extracted text + a page-image thumbnail.
  - Video → segments generated at fixed 15-second windows. `start_sec`, `end_sec`. No transcription in v1; teacher can paste an optional transcript that gets sliced by timestamp.
  - Text/MD → chunked to ~800-char segments on paragraph boundaries.
- Segment text is embedded (`google/gemini-embedding-001`) into a `segment_embeddings` table (`vector(3072)`, HNSW index) for the student tutor's RAG.

### 3.2 Attention gap dashboard

- `/teacher/courses/:id/insights`.
- Per lesson:
  - **Heatmap strip** — one cell per segment, colored by *confusion rate* (share of student-seconds spent in confused OR overloaded). Green → yellow → red.
  - Per cell on hover: n_students, avg dwell, focused %, confused %, overloaded %, stressed %, drop-off rate (fraction who abandoned the lesson within this segment).
  - **Ranked "weakest segments"** list underneath: top 5 with a preview + one-click "open the segment" so the teacher can see exactly what they wrote / what's on that video frame.
  - Filters: min N students (hide segments with too little data), date range.
- Privacy: all aggregates require ≥ 3 distinct students in the window — under that we render "insufficient data" instead of a numeric rate. No per-student attribution ever surfaces on the teacher side.

## 4. Student side

### 4.1 Learn view (`/learn/lessons/:lessonId`)

- Full-height reading/viewing surface — the current segment is the primary content.
- Right rail: FlowStreak + webcam + calibration + privacy controls (kept from v1).
- Live cognitive state drives:
  - Subtle top ribbon color only (no flashing panels).
  - The **stable state** (hysteresis-gated — see §6) is what the tutor and logger use.

### 4.2 Tutor (`AITutorPanel`)

- Docked, resizable side panel. Always visible, never auto-opens/closes.
- **RAG**: on each user message, embed the query, retrieve top-k=6 segments from *this course only*, feed to `google/gemini-3-flash-preview` with a system prompt that includes the student's stable cognitive state and a strict "answer only from the provided course material; if it isn't there, say so".
- **Proactive interventions** (this is the "AI takes step based on facial expression" the user asked for):
  - If stable state = `confused` for ≥ 20 s on the same segment → tutor pushes an unread chip: *"Want me to explain this with an analogy?"* Click = one-shot explanation adapted to that segment.
  - If `overloaded` for ≥ 15 s → chip: *"Want the 4-sentence version?"*
  - If `stressed` twice within 3 min → chip: *"Take a 60-second breather?"* → opens BreathingOverlay.
  - Each intervention type is throttled to once per 3 min per segment so the tutor never nags.
- **Manual "actually I'm ___" chips** stay under the tutor input so students can correct the sensor; every correction nudges `sensitivity` and is logged as a training signal.

### 4.3 Session logging

- Sample every 1 s while a segment is visible: `{ session_id, segment_id, second_index, stable_state, confidence, raw_scores }` batched and flushed every 10 s.
- On segment change or blur, flush immediately.
- Server aggregates nightly (a simple SQL view is fine for v1 — no cron needed) into `segment_attention_stats`.

## 5. Data model

```text
profiles(user_id PK → auth.users, display_name, avatar_url)
user_roles(user_id, role enum{student,teacher})    -- + has_role()

courses(id, teacher_id, title, slug, description, is_published, created_at)
lessons(id, course_id, title, order_index, kind enum{pdf,slides,text,video_youtube,video_upload}, source_url, source_storage_path)
segments(id, lesson_id, order_index, kind, text, page_number, start_sec, end_sec, thumbnail_url)
segment_embeddings(segment_id PK, embedding vector(3072))

enrollments(id, student_id, course_id, created_at)

study_sessions(id, student_id, lesson_id, started_at, ended_at)
attention_samples(session_id, segment_id, second_index, stable_state, confidence, raw_scores jsonb)
intervention_events(session_id, segment_id, trigger_state, action, taken bool)
state_corrections(session_id, segment_id, reported_state, sensor_state)

-- aggregate view (no cron)
segment_attention_stats  -- from attention_samples, requires n_students ≥ 3
```

RLS summary:

- `courses`, `lessons`, `segments` — teacher can CRUD own; enrolled students can read published; anonymous can read `is_published` course metadata only.
- `enrollments`, `study_sessions`, `attention_samples`, `intervention_events`, `state_corrections` — student can read/write own; teacher can read only aggregates through the view.
- `segment_attention_stats` — teacher of the course only; enforces the ≥ 3 students privacy floor inside the view definition.

All tables get the mandatory `GRANT ... TO authenticated; GRANT ALL ... TO service_role;` block. `anon` gets `SELECT` only on `courses` where `is_published = true` (for the public preview route).

## 6. Detection stability (the previous audit, kept)

- `cognitive-store` gains `rawState` + `stableState`. `stableState` requires 5 consecutive winning frames (~1.6 s) and a ≥ 0.15 margin over the current state; drop `EMA_ALPHA` from 0.7 → 0.35.
- Baseline subtraction during calibration is actually applied to live scores.
- Confidence gate: below 0.15, don't transition stableState.
- Every UI surface reads `stableState`. Raw state stays only in the perf panel + logs.
- No layout-shifting motion in the reading surface; the tutor doesn't re-stream on state change — state influences the *next* message.

## 7. Server functions & endpoints

All app-internal logic is `createServerFn` (never edge functions):

- `uploadLesson` — signed upload URL for `lesson-media`.
- `ingestPdf(lessonId)` — parses PDF, writes segments, enqueues embedding.
- `ingestVideo(lessonId, kind, url|path, transcript?)` — creates 15-s window segments.
- `embedSegments(lessonId)` — calls Lovable AI embeddings, writes `segment_embeddings`.
- `getLessonForStudent(lessonId)` — enrolled-only; returns segments + signed video URL.
- `flushSamples(batch)` — student writes cognitive samples.
- `tutorReply(courseId, segmentId, message[], liveState)` — RAG + Gemini streaming.
- `courseInsights(courseId)` — teacher only; reads `segment_attention_stats`.

Public server route `/api/public/health` for uptime only. No webhooks in v1.

## 8. Layout & polish (kills the "content keeps changing" complaint)

- **Teacher shell**: sidebar (Courses / Insights / Uploads) + main.
- **Student learn view**: content 70% / tutor 30%, tutor collapsible. Nothing shifts when the cognitive state changes — only the thin state ribbon color updates.
- Suggestion banner: min-visible 8 s, and only on stableState changes.
- Force-state buttons: dev-only, hidden unless a `?debug=1` flag is present or the built-in Demo Mode is on.
- Landing page rewrite: two clear CTAs — *"I'm a teacher"* / *"I'm a student"*.
- All Lovable branding + favicon stay removed.

## 9. Research-grade instrumentation

- `/teacher/courses/:id/export` — downloads a JSON of the anonymized `attention_samples` for that course (per-second, k-anonymized to ≥ 3), plus a Methods section describing model, cadence, EMA α, hysteresis N + margin, calibration procedure, state-mapping formula. This is the artifact a paper reviewer will want.
- PDF report per lesson (jsPDF) with the heatmap + top weakest segments + methods.

## 10. Build order (small, checkable increments)

1. Auth + role picker + `user_roles` + protected route trees. Landing rewrite.
2. Data model migration (§5) + storage bucket + RLS + grants.
3. Teacher: course/lesson CRUD + PDF ingest + segments viewer. (No video yet.)
4. Student: enroll + read segments + existing webcam module + stability fixes (§6).
5. Attention sampling + batched flush + `segment_attention_stats` view.
6. Teacher insights dashboard: heatmap + weakest segments + privacy floor.
7. Embeddings + RAG tutor + proactive interventions + corrections.
8. Video ingest (YouTube first, then uploaded mp4 with signed URLs).
9. Exports (JSON + PDF).
10. Polish: layout stability, force-state gating, offline fallback (already exists), PWA icons.

## 11. Success criteria

- A teacher can upload a PDF and, after ≥ 3 students study it, see a heatmap that pinpoints the exact page(s) where students confused/overloaded.
- A student never sees the tutor's answer rewritten mid-read due to a state flip.
- Weakest-segment ranking is reproducible from the exported JSON.
- Interventions never fire more than once per 3 min per segment.
- No PII leaks: teacher-side aggregates hide any bucket with < 3 students.

## 12. Explicitly out of scope for v1

- No payments / paid courses.
- No live "classroom" mode — study is asynchronous.
- No auto-transcription of uploaded video (teacher pastes transcript if they want RAG over video).
- No teacher-side A/B revisions (deferred; hooks in the schema so we can add later).
- No mobile-native app; PWA install only.

