
# FlowState → real classroom platform

You're right — right now "course + share link" is too thin. Below is a senior-engineer plan: what to build **now** (P0) to make the product actually work end-to-end (classroom, uploads, video, join flow, adaptive engine surfacing), then P1/P2 features that move it toward a defensible, monetizable product.

---

## P0 — Ship a real classroom loop (this iteration)

### 1. Classrooms (rename "courses" → "classrooms" in UX; keep table)
- **Teacher dashboard** (`/teacher`) gets a "Create classroom" card with: title, subject, grade/level, cover image, description, **auto-generated 6-char join code** (e.g. `X7K9QP`) + shareable link.
- Each classroom has tabs: **Lessons · Students · Insights · Settings**.
- **Students tab**: list of enrolled students (name, join date, last active, avg focus %, "remove" action).
- **Settings tab**: rename, regenerate join code, archive, publish/unpublish, privacy defaults (webcam required? off by default).

### 2. Student join flow
- `/learn` gets a prominent **"Join a classroom"** input for the 6-char code (in addition to browsing published ones).
- Joining by code works even for unpublished/private classrooms (code = capability).
- After joining, student sees the classroom page with the lesson list, teacher name, and progress bar.

### 3. Rich lesson uploads (teacher side)
Replace the current "text or YouTube URL only" form with a unified **"Add lesson"** modal supporting five kinds:

| Kind | Ingest | Segmentation |
|---|---|---|
| **PDF** | upload to `lesson-media` bucket → server parses with `document--parse_document` | one segment per page + page thumbnail |
| **Slides (PPTX)** | upload → parse | one segment per slide |
| **Images** (single or gallery) | upload N images | one segment per image, teacher adds caption/notes per image |
| **Video — teacher recording** | record in-browser via `MediaRecorder` (webcam+mic or screen+mic) OR upload mp4/webm ≤500MB → store in bucket → transcribe with `document--parse_document` (audio) | 15-sec attention windows aligned to transcript |
| **Video — YouTube** | paste URL (existing) | 15-sec windows |
| **Text / notes** | paste (existing) | ~800-char chunks |

All uploads go to the existing `lesson-media` storage bucket with `teacher_id/lesson_id/…` path and RLS.

### 4. In-browser video recorder
- New `<LessonRecorder />` component using `navigator.mediaDevices.getUserMedia` + `MediaRecorder` (`video/webm; codecs=vp9,opus`).
- Live preview, pause/resume, max 60 min, shows recording duration, one-click "Save & upload" → chunked upload to storage → server-side transcription → segmentation → embedding.
- Fallback: file picker if browser blocks recording.

### 5. Student lesson viewer — unified
The current text/YouTube viewer becomes a **polymorphic renderer**:
- **PDF/slides/images** → paginated view with thumbnails sidebar, current page highlighted.
- **Video (upload or YouTube)** → native `<video>` or iframe; segment tracker driven by `timeupdate` events (not IntersectionObserver) so we know which 15-sec window is active.
- **Text** → current scroll-based tracker.
- Attention samples logged the same way regardless of kind.

### 6. Make the engagement engine visible & useful
Right now the sensor runs but the value is buried. Add:
- **Live focus ring** around the content pane (color = current stable state, subtle).
- **Session summary modal** on lesson exit: "You spent 12 min focused, 3 min confused. Sections that lost you: …" with jump-back links.
- **Teacher insights**: heatmap already exists — add a **"replay a session"** view showing a single student's state timeline against the lesson (privacy: only with student's consent, opt-in per classroom).
- **Auto-generated "review pack"** after each lesson: the 3 segments where THIS student was most confused, plus tutor-generated micro-explanations.

### Files touched (P0)
- DB migration: add `join_code text unique`, `cover_url`, `subject`, `level` to `courses`; add `lesson_kind` values `pdf`, `slides`, `images`, `video_upload`; storage RLS review.
- `src/lib/courses.functions.ts` — add `joinByCode`, `listClassroomStudents`, `regenerateJoinCode`, `addPdfLesson`, `addImageLesson`, `addUploadedVideoLesson`, generic `finalizeLessonUpload`.
- `src/lib/uploads.functions.ts` (new) — signed upload URLs, PDF/audio parsing pipeline, thumbnail generation.
- `src/routes/_authenticated/teacher/index.tsx` — richer create form, code + share.
- `src/routes/_authenticated/teacher/courses.$courseId.tsx` — 4 tabs (Lessons / Students / Insights / Settings), new upload modal.
- `src/routes/_authenticated/learn/index.tsx` — "Join by code" input.
- `src/routes/_authenticated/learn/lessons.$lessonId.tsx` — polymorphic renderer + session summary.
- New components: `LessonRecorder`, `LessonUploadModal`, `PdfLessonView`, `VideoLessonView`, `ImageLessonView`, `SessionSummary`, `FocusRing`.

---

## P1 — Retention & "aha" features (next 2–3 iterations)

1. **Live class mode** — teacher starts a live session, students join, teacher sees **real-time aggregate attention** (anonymized, n≥3) as they present. Killer for classrooms/corporate training. WebSocket via Supabase Realtime channel.
2. **Auto-generated quizzes** — after each lesson, Gemini generates 5 MCQs from segments the student was confused on. Spaced repetition (SM-2) schedules review.
3. **Assignments & submissions** — teacher posts assignment, student submits text/file, AI pre-grades against rubric, teacher approves.
4. **Discussion threads per segment** — students click a segment → ask a public question → other students + teacher answer. Tutor auto-suggests answers from course material.
5. **Progress & streaks** (`FlowStreak` component already exists — wire it in): daily study streak, XP per focused minute, badges for "finished a lesson without confusion spikes".
6. **Notifications** — email + in-app: "3 new students joined", "New lesson posted", "You have a review pack".
7. **Mobile-first study mode** — the current UI is desktop-heavy; add a tighter mobile layout, tap-to-scroll, camera off by default on mobile.
8. **Accessibility** — captions on videos (from transcript), dyslexia-friendly font toggle, high-contrast state indicators for colorblind users.

---

## P2 — Defensibility & monetization (path to real revenue)

### Business model
- **Free tier**: 1 classroom, 20 students, 2GB storage, basic insights.
- **Teacher Pro** ($15/mo): unlimited classrooms/students, video recording ≤2h, full insights, session replay, custom branding.
- **School / Institution** ($4/student/mo, min 100): SSO (SAML), admin dashboard aggregating across teachers, LTI 1.3 integration with Canvas/Moodle/Google Classroom, data-residency options, DPA/SOC2.
- **Corporate training** ($20/learner/mo): compliance training with proof-of-attention certificates (the webcam data is uniquely valuable here — regulators love "was the learner actually watching").

### The real moat (why this is a company, not a feature)
- **Attention dataset**: aggregated segment×state data is a defensible dataset nobody else has. Sell "Content Quality Score" to publishers and courseware companies.
- **Content-improvement suggestions**: Gemini + heatmap → auto-suggested rewrites of confusing segments. "Your paragraph on gradient descent confused 47% of students; here's a rewritten version." Teacher clicks "Apply". This is the killer B2B loop.
- **Marketplace**: teachers publish public classrooms; take 15% of paid enrollments.
- **API for LMS vendors**: embed FlowState's attention engine into any player.

### Trust & safety (must-haves before shipping to schools)
- Webcam data **never leaves the browser** (already true — face-api runs client-side). Make this legible in the UI and in a public "How we use your camera" page.
- Explicit consent per classroom; teacher-visible session replay is **student-opt-in only**.
- GDPR/COPPA: age gate, guardian consent flow, right-to-delete, EU data region option, DPA template.
- Rate-limit AI tutor per student; abuse detection on uploaded content (moderation on PDFs/videos).
- Full audit log of teacher actions on student data.

### Infra & scale
- Move heavy transcription off the Worker to a queue (Supabase Edge Function + queue table) — Workers time out.
- CDN in front of `lesson-media` (signed URLs) so 500MB videos stream cheaply.
- Move `attention_samples` writes to a background insert queue; currently every 5s per student is fine but won't survive 10k concurrent learners.
- Add pg indexes: `attention_samples(segment_id, stable_state)`, `study_sessions(student_id, lesson_id)`.
- Observability: Sentry + OpenTelemetry on server functions; product analytics (PostHog) with strict PII scrubbing.

### Differentiators to lean on in marketing
- "The only LMS that measures **whether learning is happening**, not just whether the tab was open."
- "Rewrite your worst-performing paragraph in one click."
- "Live focus telemetry for teachers — no more 'is anyone still with me?'."

---

## Recommended order

1. **This turn (build mode):** P0 items 1–5 (classrooms, join codes, PDF/image/video upload, in-browser recorder, polymorphic viewer, session summary). This is one big-but-focused change; it makes the product actually usable in a classroom.
2. Next: P1 quizzes + live mode (the two features that drive weekly retention).
3. Then: pricing + institution tier + LTI (revenue).

Tell me to proceed and I'll start with P0. If you want to trim scope for a first push, the smallest slice that still gives you the classroom loop is: **join codes + PDF upload + teacher video upload (skip in-browser recording) + polymorphic viewer**. Say the word.
