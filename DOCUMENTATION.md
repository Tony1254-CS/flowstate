# FlowState — Complete Technical Documentation

> A real-time **Cognitive Flow Engine for Adaptive Learning**. This document is
> the exhaustive current-state reference for the FlowState codebase and is
> intended to serve as source material for a research paper. It complements
> `PROJECT.md` (the original build specification) by describing what actually
> ships: schema, RLS, cognitive pipeline, RAG tutor, teacher analytics,
> deployment quirks, and every intentional design decision along the way.

---

## Table of Contents

1. Abstract & Product Thesis
2. System Overview
3. Tech Stack
4. Repository Layout
5. Routing & Navigation
6. Authentication & Roles
7. Database Schema (Full)
8. Database Functions & Triggers
9. RLS Policy Matrix
10. Storage
11. Server Functions vs Client Helpers
12. Cognitive Pipeline (the research core)
13. Adaptive Interventions
14. RAG Tutor
15. Teacher Insights Dashboard
16. Student Learn Experience
17. Component Catalog
18. State Management
19. PWA & Offline
20. AI Gateway Integration
21. Environment & Secrets
22. Security Posture
23. Testing
24. Build, Deploy & CI Notes
25. Data Flow Diagrams
26. Glossary
27. Reproducibility Appendix
28. Known Limitations & Future Work

---

## 1. Abstract & Product Thesis

**FlowState** is a two-sided web platform that pairs multimodal course content
with a webcam-driven cognitive-state sensor. As a student studies, the browser
infers their cognitive state (`focused | confused | overloaded | stressed`) at
sub-second cadence, anchors each sample to the exact **content segment** in
view, and streams the samples to Postgres. Aggregating across students yields
a per-segment attention profile that pinpoints, for a given lesson, the exact
passages that cause the most confusion or overload.

**Research contribution.** The claim is not that any one student's inferred
state is a ground-truth mental measurement. The claim is that **the same
segment producing confusion in ≥N% of students (n ≥ 3) is objective evidence
of a content gap**, not per-student noise. FlowState operationalizes that
claim as a reproducible pipeline: uniform segmenting, calibrated per-student
baseline, hysteresis-gated stable-state, k-anonymized aggregation, and a
public export schema for third-party re-analysis.

**Non-goals (v1).** Payments; live synchronous classroom mode; auto-STT for
uploaded video; teacher-side A/B revisions; native mobile app.

---

## 2. System Overview

### 2.1 The research loop

```
                     ┌────────────────────────────────────────────┐
                     │              TEACHER SIDE                  │
                     │                                            │
Teacher uploads  ──► │  Course → Lessons → Segments (page /       │
content              │  15s window / ~800-char chunk)             │
                     │            │                               │
                     │            ▼                               │
                     │  Embeddings (Gemini 768-dim, pgvector)     │
                     └───────────┬────────────────────────────────┘
                                 │  is_published = true
                                 ▼
                     ┌────────────────────────────────────────────┐
                     │              STUDENT SIDE                  │
                     │                                            │
Student enrolls  ──► │  Reader UI + <WebcamModule>                │
                     │        │                                   │
                     │   face-api.js  ~2 Hz                       │
                     │        │  emotion + attention signals      │
                     │        ▼                                   │
                     │   cognitive.ts (fused classifier)          │
                     │        │                                   │
                     │        ▼                                   │
                     │   Zustand: EMA + hysteresis  →  stableState│
                     │        │                                   │
                     │        ▼                                   │
                     │   IntersectionObserver → current segment   │
                     │        │                                   │
                     │        ▼                                   │
                     │   1-sample/sec buffer, flush every 10s     │
                     │        │                                   │
                     └────────┼───────────────────────────────────┘
                              ▼
                     ┌────────────────────────────────────────────┐
                     │   attention_samples  (Postgres)            │
                     │            │                               │
                     │            ▼                               │
                     │   segment_attention_stats VIEW             │
                     │   HAVING count(distinct student) ≥ 3       │
                     └────────────┬───────────────────────────────┘
                                  ▼
                     ┌────────────────────────────────────────────┐
                     │   TEACHER INSIGHTS heatmap + weakest       │
                     │   segments + JSON / PDF export             │
                     └────────────────────────────────────────────┘

                    Meanwhile, the RAG Tutor watches stableState and
                    proactively offers "analogy / shorter version /
                    breather" chips; every chip fire is logged in
                    intervention_events for methods reproducibility.
```

### 2.2 Two-sided architecture

```
┌────────────────┐     ┌─────────────────────────────────┐    ┌─────────────────┐
│  Browser (SPA) │◄───►│  TanStack Start (Cloudflare     │◄──►│  Supabase       │
│                │     │  Worker SSR + createServerFn)   │    │  (Postgres +    │
│  React 19,     │     │                                 │    │   Auth +        │
│  Zustand,      │     │  createServerFn handlers        │    │   Storage +     │
│  TanStack Q.,  │     │  requireSupabaseAuth middleware │    │   pgvector)     │
│  face-api.js,  │     │                                 │    │                 │
│  Framer Motion │     │  Public routes /api/public/*    │    │  RLS on every   │
│                │     │                                 │    │  public table   │
└──────┬─────────┘     └──────────────┬──────────────────┘    └────────┬────────┘
       │                              │                                │
       │                              │                                │
       │            ┌─────────────────▼─────────────────┐               │
       │            │  Lovable AI Gateway               │               │
       └───────────►│  gemini-3-flash-preview (chat)    │◄──────────────┘
                    │  gemini-embedding-001 (RAG)       │
                    └───────────────────────────────────┘
```

**Deployment reality.** The primary Lovable preview (`.lovable.app`) has
server secrets injected automatically. The Vercel deployment
(`flowstate12.vercel.app`) does **not** have `SUPABASE_SERVICE_ROLE_KEY`
because Lovable Cloud does not expose it. As a consequence, several flows
that were originally spec'd as `createServerFn` calls now execute directly
against Supabase from the browser under RLS. See §11.

---

## 3. Tech Stack

| Layer            | Choice                                                       | Rationale |
| ---------------- | ------------------------------------------------------------ | --------- |
| Framework        | **TanStack Start v1** (React 19, Vite 7, Cloudflare Worker)  | File-based routing + SSR + typed server fns in one package |
| Styling          | **Tailwind v4** (`@import` in `src/styles.css`)              | Native @theme, no legacy config |
| UI kit           | **shadcn/ui** + Radix primitives                             | Composable, accessible, dark-first |
| Animation        | **Framer Motion**                                            | Ribbon/streak transitions |
| Router           | **TanStack Router** (file-based `src/routes/`)               | Type-safe route tree |
| Client state     | **Zustand** + React Context (`SessionProvider`)              | Cognitive store lives outside React tree; ingestFrame runs at 2 Hz |
| Data fetching    | **TanStack Query** + `createServerFn`                        | Loader-preloaded, `useSuspenseQuery` in components |
| Backend          | **Lovable Cloud (Supabase)** — Postgres 15, Auth, Storage    | Managed RLS, JWT auth, pgvector |
| Vector store     | **pgvector** — `vector(768)` for Gemini embeddings           | Same DB as the domain data |
| Auth             | Supabase email/password + **Google OAuth via Lovable broker**| Broker handles iframe-safe web_message flow |
| AI (chat)        | Lovable AI Gateway → `google/gemini-3-flash-preview`         | Fast, cheap, good for adaptive rewrites |
| AI (embeddings)  | Lovable AI Gateway → `google/gemini-embedding-001` (768-dim) | Matches pgvector column dim |
| Vision           | **face-api.js** in-browser (TinyFaceDetector + FaceExpressionNet + FaceLandmark68Net) | Zero server compute, privacy-preserving |
| PDF ingest       | `document--parse_document` skill server-side                 | OCR + structure preserved |
| PDF export       | **jspdf**                                                    | Client-side, no server dependency |
| PWA              | Custom `public/sw.js` + `manifest.webmanifest`               | NetworkFirst HTML, SWR assets |
| Tests            | **Playwright** (headless Chromium)                           | E2E against Vercel + Lovable |

---

## 4. Repository Layout

```
flowstate/
├── PROJECT.md                       ← original build spec
├── DOCUMENTATION.md                 ← this file
├── public/
│   ├── manifest.webmanifest
│   ├── sw.js                        ← service worker
│   ├── icon.svg
│   └── models/                      ← face-api.js weights
├── src/
│   ├── router.tsx                   ← QueryClient + router
│   ├── start.ts                     ← startInstance + auth attacher
│   ├── styles.css                   ← Tailwind v4 @import + @theme
│   ├── routeTree.gen.ts             ← AUTO-GENERATED, do not edit
│   ├── routes/
│   │   ├── __root.tsx               ← head metadata, providers, <Outlet/>
│   │   ├── index.tsx                ← public landing (dual CTA)
│   │   ├── auth.tsx                 ← email/password + Google + role picker on signup
│   │   ├── app.tsx                  ← public solo demo (no login)
│   │   ├── stats.tsx                ← public analytics for solo demo
│   │   ├── _authenticated.tsx       ← integration-managed gate (ssr:false)
│   │   └── _authenticated/
│   │       ├── onboarding.tsx       ← fallback role picker
│   │       ├── learn/
│   │       │   ├── index.tsx        ← browse & enroll
│   │       │   ├── classrooms.$courseId.tsx
│   │       │   ├── lessons.$lessonId.tsx    ← reader + webcam + tutor
│   │       │   └── review.tsx       ← spaced-repetition review
│   │       └── teacher/
│   │           ├── index.tsx        ← course dashboard
│   │           ├── courses.$courseId.tsx    ← uploader + insights tabs
│   │           ├── live.$courseId.tsx       ← live-cohort board
│   │           └── students.$courseId.$studentId.tsx
│   ├── lib/
│   │   ├── cognitive.ts             ← pure classifier (emotion + attention)
│   │   ├── cognitive-store.ts       ← Zustand session state + EMA/hysteresis
│   │   ├── use-stable-state.ts      ← 12s dwell hook
│   │   ├── suggestions.ts           ← intervention throttling rules
│   │   ├── auth.functions.ts        ← getMyRole / setMyRole (server fn)
│   │   ├── courses.functions.ts     ← teacher CRUD server fn
│   │   ├── samples.functions.ts     ← startSession / flushSamples
│   │   ├── tutor.functions.ts       ← RAG chat pipeline
│   │   ├── insights.functions.ts    ← teacher aggregate reads
│   │   ├── learner.functions.ts     ← enrolled-student reads
│   │   ├── teacher.functions.ts     ← misc teacher server fn
│   │   ├── embeddings.server.ts     ← Gemini embedding wrapper
│   │   ├── gemini.server.ts         ← Gemini chat wrapper
│   │   ├── course-admin.server.ts   ← privileged writes (admin-key path)
│   │   ├── client-auth-role.ts      ← Vercel fallback: role from sessionStorage
│   │   ├── client-dashboards.ts     ← Vercel fallback: role-based redirect
│   │   ├── client-courses.ts        ← Vercel fallback: teacher CRUD from browser
│   │   ├── client-classroom.ts      ← Vercel fallback: student flows from browser
│   │   ├── course-utils.ts          ← slug/join code helpers
│   │   ├── export-pdf.ts            ← jspdf report builder
│   │   ├── offline-snapshot.ts      ← localStorage session snapshot
│   │   ├── register-sw.tsx          ← PWA registration (production only)
│   │   ├── resources.ts             ← curated topic → resource map
│   │   ├── session-context.tsx      ← SessionProvider (React Context)
│   │   ├── use-auth.ts              ← Supabase session hook
│   │   ├── use-online-status.ts     ← navigator.onLine hook
│   │   └── utils.ts
│   ├── components/                  ← see §17
│   └── integrations/
│       ├── lovable/index.ts         ← lovable.auth.signInWithOAuth wrapper
│       └── supabase/
│           ├── client.ts            ← browser client (auto-generated)
│           ├── client.server.ts     ← admin client (auto-generated)
│           ├── auth-middleware.ts   ← requireSupabaseAuth (auto-generated)
│           ├── auth-attacher.ts     ← bearer token attacher (auto-generated)
│           └── types.ts             ← DB row types (auto-generated)
├── supabase/
│   ├── config.toml                  ← project config (auto-managed)
│   ├── migrations/                  ← 37+ migrations, ordered by timestamp
│   └── functions/
│       └── explain/                 ← legacy edge fn (kept for one-shot AI explain)
├── tests/
│   ├── signup-redirect.spec.ts
│   ├── vercel-e2e-smoke.spec.ts     ← full teacher→student path
│   └── vercel-student-smoke.spec.ts
├── vite.config.ts
├── wrangler.jsonc                   ← Cloudflare Worker config
├── package.json
└── tsconfig.json
```

---

## 5. Routing & Navigation

### 5.1 Public routes (SSR on, no auth gate)

| File                 | Path      | Purpose |
| -------------------- | --------- | ------- |
| `routes/__root.tsx`  | —         | Head metadata (title, description, og:*, twitter:card, viewport, manifest, apple-touch-icon, theme-color); mounts `QueryClientProvider`, `SessionProvider`, `<Outlet/>` |
| `routes/index.tsx`   | `/`       | Landing page with "I'm a teacher" / "I'm a student" CTAs |
| `routes/auth.tsx`    | `/auth`   | Email/password + Google. On **signup**, exposes role radio (student/teacher); on **login** hides it (role already stored) |
| `routes/app.tsx`     | `/app`    | No-login solo demo (original single-user experience preserved) |
| `routes/stats.tsx`   | `/stats`  | Analytics for the solo demo session (reads Zustand only) |

Each content route defines its own `head()` with unique `title`,
`description`, `og:title`, `og:description`, `og:type`, `twitter:card`. Never
"Lovable App"/"Lovable Generated Project".

### 5.2 Authenticated subtree

`routes/_authenticated.tsx` is the **integration-managed pathless layout**:

```tsx
export const Route = createFileRoute("/_authenticated")({
  ssr: false,                             // localStorage session lives in the browser
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: () => <Outlet />,
});
```

`ssr: false` is deliberate — Supabase persists the session in `localStorage`,
which the SSR worker cannot read. Gating this subtree server-side caused
redirect loops on hard refresh, so the whole subtree is client-rendered.

| File                                            | Path                                       | Notes |
| ----------------------------------------------- | ------------------------------------------ | ----- |
| `_authenticated/onboarding.tsx`                 | `/onboarding`                              | Fallback role picker if `user_roles` row missing |
| `_authenticated/learn/index.tsx`                | `/learn`                                   | Browse & enroll published classrooms; transaction-ID join UI |
| `_authenticated/learn/classrooms.$courseId.tsx` | `/learn/classrooms/:courseId`              | Course detail + lesson list |
| `_authenticated/learn/lessons.$lessonId.tsx`    | `/learn/lessons/:lessonId`                 | Reader + webcam + docked AI tutor; **video controls** live here |
| `_authenticated/learn/review.tsx`               | `/learn/review`                            | Spaced-repetition queue driven by `review_items` |
| `_authenticated/teacher/index.tsx`              | `/teacher`                                 | Teacher dashboard: list/create classrooms |
| `_authenticated/teacher/courses.$courseId.tsx`  | `/teacher/courses/:courseId`               | Uploader + Insights heatmap tabs |
| `_authenticated/teacher/live.$courseId.tsx`     | `/teacher/live/:courseId`                  | Live-cohort real-time board |
| `_authenticated/teacher/students.$courseId.$studentId.tsx` | per-student session drill-down |       |

### 5.3 Rules enforced across all routes

- Every route with a `loader` sets `errorComponent` **and** `notFoundComponent`.
- Public routes NEVER call server fns guarded by `requireSupabaseAuth` in their
  loader (SSR has no bearer token → build fails during prerender).
- Google OAuth `redirect_uri` is `window.location.origin` — a public path.
- No trailing slashes in route paths.

---

## 6. Authentication & Roles

### 6.1 Signup vs login split

On `/auth`:

- **Signup form**: email, password, and a required role radio
  (`student | teacher`). The chosen role is:
  1. Passed to Supabase `signUp` via `options.data = { app_role, display_name }`.
  2. Also cached in `sessionStorage['flowstate.roleHint']` so the client
     redirect after email confirmation still knows the role even if
     `handle_new_user` has not yet finished on the DB side.
- **Login form**: email + password only. Role is loaded from DB after auth.

### 6.2 `handle_new_user` trigger

A `SECURITY DEFINER` trigger on `auth.users` INSERT:

- Upserts `public.profiles` from `raw_user_meta_data` (display_name,
  avatar_url).
- If `raw_user_meta_data->>'app_role'` is `'student'` or `'teacher'`, inserts
  the matching `public.user_roles` row.

Roles are never stored on `profiles` (avoids privilege escalation via profile
UPDATE). Every role check is done via `has_role(auth.uid(), 'teacher')` inside
RLS predicates.

### 6.3 Role resolution on the client

Because the Vercel deployment has no server secrets, role resolution is a
layered cascade (`src/lib/client-auth-role.ts` + `client-dashboards.ts`):

```
1. sessionStorage['flowstate.roleHint']       ← set at signup
2. supabase.from('user_roles').select('role') ← RLS: SELECT own
3. supabase.auth.getUser().user_metadata.app_role  ← last resort
4. redirect → /onboarding  (only if all three fail)
```

`goToStoredRole(navigate)` picks the destination:

- `teacher` → `/teacher`
- `student` → `/learn`

### 6.4 Google OAuth (Lovable broker)

Not `supabase.auth.signInWithOAuth`. All Google auth goes through:

```tsx
import { lovable } from "@/integrations/lovable";
await lovable.auth.signInWithOAuth("google", {
  redirect_uri: window.location.origin,
});
```

The broker uses the iframe-safe `web_message` flow so signup works in the
Lovable editor preview. `redirect_uri` MUST be same-origin and MUST NOT point
into `/_authenticated/*` (would race the client-side gate).

---

## 7. Database Schema (Full)

### 7.1 Extensions & enums

```sql
create extension if not exists vector;
create type app_role      as enum ('student', 'teacher');
create type lesson_kind   as enum ('pdf', 'slides', 'text', 'video_youtube', 'video_upload');
create type segment_kind  as enum ('page', 'chunk', 'window');
```

### 7.2 Tables (18 tables + 1 view)

Every `CREATE TABLE public.*` in a migration is followed by an explicit
`GRANT` block, then `ENABLE ROW LEVEL SECURITY`, then `CREATE POLICY`
statements. Default grant shape:

```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON public.<t> TO authenticated;
GRANT ALL ON public.<t> TO service_role;
-- GRANT SELECT ON public.<t> TO anon;   -- only if a policy exposes anon reads
```

#### 7.2.1 Auth-adjacent

**`profiles`** — one row per auth user.
```sql
profiles (
  user_id      uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  avatar_url   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
```

**`user_roles`** — separate table (never on `profiles`).
```sql
user_roles (
  id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role    app_role NOT NULL,
  UNIQUE (user_id, role)
);
```

#### 7.2.2 Content

**`courses`**
```sql
courses (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title         text NOT NULL,
  slug          text UNIQUE,
  description   text,
  subject       text,
  level         text,
  cover_url     text,
  join_code     text UNIQUE DEFAULT gen_join_code(),
  is_published  boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
```

**`lessons`**
```sql
lessons (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id            uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title                text NOT NULL,
  order_index          integer NOT NULL DEFAULT 0,
  kind                 lesson_kind NOT NULL,
  source_url           text,                  -- YouTube URL or signed URL base
  source_storage_path  text,                  -- lesson-media path for uploaded video/pdf
  transcript           text,
  duration_sec         integer,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
```

**`segments`** — the unit of aggregation.
```sql
segments (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id      uuid NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  order_index    integer NOT NULL,
  kind           segment_kind NOT NULL,       -- page | chunk | window
  text           text,
  page_number    integer,                     -- for PDF
  start_sec      integer,                     -- for video
  end_sec        integer,
  thumbnail_url  text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
```

**`segment_embeddings`** — pgvector column matches Gemini's 768-dim default.
```sql
segment_embeddings (
  segment_id uuid PRIMARY KEY REFERENCES segments(id) ON DELETE CASCADE,
  embedding  vector(768) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
```

#### 7.2.3 Enrollment

**`enrollments`**
```sql
enrollments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id  uuid NOT NULL REFERENCES courses(id)    ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, course_id)
);
```

**`course_transaction_ids`** — teacher-issued payment references.
```sql
course_transaction_ids (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id                 uuid NOT NULL,
  teacher_id                uuid NOT NULL,
  transaction_id            text NOT NULL,
  normalized_transaction_id text NOT NULL,           -- upper+strip whitespace
  used_by                   uuid,                    -- FK auth.users when consumed
  used_at                   timestamptz,
  amount                    numeric,
  currency                  text DEFAULT 'BDT',
  notes                     text,
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now(),
  UNIQUE (course_id, normalized_transaction_id)
);
```

**`enrollment_requests`** — student submits a transaction ID; trigger matches.
```sql
enrollment_requests (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id                 uuid NOT NULL,
  student_id                uuid NOT NULL,
  transaction_id            text NOT NULL,
  normalized_transaction_id text NOT NULL,
  status                    text NOT NULL DEFAULT 'pending', -- pending|approved|rejected|already_used
  matched_transaction_id    uuid,
  reviewed_at               timestamptz,
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now(),
  UNIQUE (course_id, student_id)
);
```

**`course_payment_methods`** — how teachers get paid; visible only to
requesters/enrolled students.
```sql
course_payment_methods (
  id, course_id, teacher_id, provider text, account_number text, account_name,
  instructions, expected_amount numeric, currency text DEFAULT 'BDT',
  display_order int, created_at, updated_at
);
```

#### 7.2.4 Learning telemetry

**`study_sessions`**
```sql
study_sessions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES auth.users(id),
  lesson_id  uuid NOT NULL REFERENCES lessons(id),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at   timestamptz
);
```

**`attention_samples`** — the primary telemetry table (bigserial for scale).
```sql
attention_samples (
  id             bigserial PRIMARY KEY,
  session_id     uuid NOT NULL REFERENCES study_sessions(id) ON DELETE CASCADE,
  segment_id     uuid NOT NULL REFERENCES segments(id),
  second_index   integer NOT NULL,           -- seconds since session start
  stable_state   text NOT NULL,              -- 'focused' | 'confused' | 'overloaded' | 'stressed'
  confidence     real NOT NULL DEFAULT 0,    -- top-vs-second-place margin
  raw_scores     jsonb,                      -- {focused, confused, overloaded, stressed}
  video_time_sec integer,                    -- position inside video, if applicable
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX attention_samples_segment_video_time_idx
  ON attention_samples (segment_id, video_time_sec);
```

**`intervention_events`** — every chip we offered, whether the student took it.
```sql
intervention_events (
  id, session_id, segment_id, trigger_state text, action text,
  taken boolean NOT NULL DEFAULT false, created_at
);
```

**`state_corrections`** — student "actually I was X" self-labels for
ground-truth calibration.
```sql
state_corrections (
  id, session_id, segment_id, reported_state text, sensor_state text, created_at
);
```

**`review_items`** — SRS queue (SM-2 inspired).
```sql
review_items (
  id, student_id, lesson_id, segment_id, prompt text, answer text,
  ease real, interval_days int, due_at timestamptz, repetitions int,
  created_at, updated_at, last_reviewed_at
);
```

**`achievements`**
```sql
achievements (
  id uuid PK, student_id uuid, code text, meta jsonb DEFAULT '{}', unlocked_at
);
```

**`student_notes`** — private per-lesson notes.
```sql
student_notes (
  id, student_id, lesson_id, segment_id, body text, created_at, updated_at
);
```

**`lesson_progress`** — cumulative per-student progress used for completion
gating and streak logic. Updated live every 1.5 s from the client
(`syncLessonProgressFromClient`) and on session end.
```sql
lesson_progress (
  id                uuid PK,
  student_id        uuid NOT NULL REFERENCES auth.users(id),
  lesson_id         uuid NOT NULL REFERENCES lessons(id),
  segments_seen     int  NOT NULL DEFAULT 0,   -- segments with ≥ N attention samples
  segments_total    int  NOT NULL DEFAULT 0,
  segments_skipped  int  NOT NULL DEFAULT 0,   -- distinct segments jumped over
  skipped_seconds   int  NOT NULL DEFAULT 0,   -- cumulative forward-skipped video seconds
  completed_at      timestamptz,               -- set only when the gate passes
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, lesson_id)
);
```

**`video_skip_events`** — every scrubber jump, rewind, or high-rate
fast-forward detected by the 400 ms polling loop in the lesson player.
```sql
video_skip_events (
  id           uuid PK,
  session_id   uuid NOT NULL REFERENCES study_sessions(id) ON DELETE CASCADE,
  lesson_id    uuid NOT NULL REFERENCES lessons(id),
  from_segment uuid REFERENCES segments(id),
  to_segment   uuid REFERENCES segments(id),
  from_sec     int  NOT NULL,
  to_sec       int  NOT NULL,
  skipped_sec  int  NOT NULL,                  -- |to_sec - from_sec| for jumps; extra saved for fast-forward
  kind         text NOT NULL CHECK (kind in ('forward','rewind','fast_forward')),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX video_skip_events_lesson_kind_idx
  ON video_skip_events (lesson_id, kind, created_at DESC);
```
RLS mirrors `attention_samples`: students insert/select their own rows;
teachers select rows for lessons in courses they own.

#### 7.2.5 Views

**`classroom_search`** — anon-safe projection of published courses (no join
code) used by the enrollment browser.

```sql
create view classroom_search as
select c.id, c.title, c.description, c.subject, c.level, c.cover_url,
       c.teacher_id, p.display_name as teacher_name, c.created_at
from courses c
left join profiles p on p.user_id = c.teacher_id
where c.is_published = true;
```

**`segment_attention_stats`** — the privacy-floored aggregate the teacher
heatmap consumes.

```sql
create view segment_attention_stats as
select s.id as segment_id, s.lesson_id, l.course_id,
       count(distinct ss.student_id)                                          as n_students,
       count(*) filter (where a.stable_state = 'focused')    ::float / nullif(count(*),0) as focused_rate,
       count(*) filter (where a.stable_state = 'confused')   ::float / nullif(count(*),0) as confused_rate,
       count(*) filter (where a.stable_state = 'overloaded') ::float / nullif(count(*),0) as overloaded_rate,
       count(*) filter (where a.stable_state = 'stressed')   ::float / nullif(count(*),0) as stressed_rate
from segments s
join lessons l              on l.id = s.lesson_id
left join attention_samples a on a.segment_id = s.id
left join study_sessions ss on ss.id = a.session_id
group by s.id, s.lesson_id, l.course_id
having count(distinct ss.student_id) >= 3;   -- privacy floor
```

---

## 8. Database Functions & Triggers

All functions use `SET search_path = public` (or `public, extensions`) to
prevent search-path hijacking. Privileged functions are `SECURITY DEFINER`.

### 8.1 `has_role(_user_id uuid, _role app_role) → boolean`

`STABLE`, `SET search_path = public`. Used inside every teacher/student RLS
predicate. Not `SECURITY DEFINER` because it only reads `user_roles`, which
the caller can already read for their own row.

### 8.2 `handle_new_user()` → trigger on `auth.users` INSERT

`SECURITY DEFINER`. Creates the `profiles` row and (if `app_role` was sent in
signup metadata) the `user_roles` row.

### 8.3 `set_updated_at()` → generic BEFORE UPDATE trigger

Bumps `NEW.updated_at = now()` on any table that has that column.

### 8.4 `gen_join_code() → text`

Generates a 6-char code from a Crockford-like alphabet
(`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, no `I O 0 1` — reduces confusion).
Used as `courses.join_code`'s DEFAULT.

### 8.5 `submit_transaction_enrollment(_course_id uuid, _transaction_id text) → jsonb`

Not `SECURITY DEFINER` — runs as the caller (student) under RLS. Called from
the student browser.

1. Asserts the caller is a student (`has_role`).
2. Asserts course exists AND `is_published = true`.
3. If already enrolled, returns `{status: 'approved', message: 'You are already in this classroom.'}`.
4. Otherwise upserts `enrollment_requests` with `status = 'pending'`. The
   matching trigger below then decides `approved | rejected | already_used`.

### 8.6 `process_enrollment_request_match()` — BEFORE INSERT/UPDATE on `enrollment_requests`

`SECURITY DEFINER`. When a request rows in with `status = 'pending'`:

1. Look up the earliest `course_transaction_ids` row for the course whose
   normalized transaction ID matches.
2. **No match** → `status := 'rejected'`.
3. **Match already used by a different student** → `status := 'already_used'`.
4. **Match available** → atomically claim the row (`UPDATE ... WHERE used_by
   IS NULL RETURNING id`); race-loss falls back to `already_used`.
5. On success, insert into `enrollments` and set `status := 'approved'`.

The whole match-and-enroll is one BEFORE-trigger execution, so the request
row that finally lands already carries the resolved status — the client just
reads back the row.

### 8.7 `rematch_requests_for_new_transaction_id()` — AFTER INSERT on `course_transaction_ids`

`SECURITY DEFINER`. When the teacher adds new transaction IDs, this reopens
matching pending/rejected requests for the same course + normalized ID so the
matching trigger runs again on next update.

### 8.8 `match_segments(_course_id uuid, _query_embedding vector, _match_count int default 6)`

`STABLE`, `SET search_path = public, extensions`. Returns
`(segment_id, lesson_id, text, page_number, start_sec, end_sec, similarity)`
ordered by cosine distance. `_match_count` is clamped to `[1, 20]`. This is
the RAG retrieval primitive.

---

## 9. RLS Policy Matrix

RLS is enabled on every public table. All policies are scoped to the
`authenticated` role — no policy grants `anon` access to user data.

| Table                        | SELECT (own)                                       | INSERT / UPDATE / DELETE (own)                                     | Teacher-only extras |
| ---------------------------- | -------------------------------------------------- | ------------------------------------------------------------------ | ------------------- |
| `profiles`                   | `user_id = auth.uid()`                             | INSERT/UPDATE own                                                  | — |
| `user_roles`                 | `user_id = auth.uid()`                             | INSERT once via `setMyRole` server fn                              | — |
| `courses`                    | `teacher_id = auth.uid()` OR `is_published = true` | teacher CRUD: `teacher_id = auth.uid() AND has_role('teacher')`    | — |
| `lessons`                    | teacher of course, or enrolled student             | teacher of course                                                  | — |
| `segments`                   | teacher of course, or enrolled student             | teacher of course                                                  | — |
| `segment_embeddings`         | enrolled student, or teacher                       | teacher of course (INSERT/UPDATE/DELETE — added in the tightening) | — |
| `enrollments`                | `student_id = auth.uid()` or teacher of course     | student CRUD own                                                   | — |
| `enrollment_requests`        | student own, or teacher of course                  | student INSERT/UPDATE own (must be published course)               | teacher UPDATE (approve/reject) |
| `course_payment_methods`     | requester or enrolled student, or teacher          | teacher of course only                                             | — |
| `course_transaction_ids`     | teacher of course only                             | teacher of course only                                             | Never exposed to `anon` — closed in a security-scan iteration |
| `study_sessions`             | student own, or teacher (via lesson→course)        | student own                                                        | — |
| `attention_samples`          | student own, or teacher (via join to course)       | student own (via `EXISTS study_sessions.student_id = auth.uid()`)  | — |
| `intervention_events`        | student own                                        | student own                                                        | — |
| `state_corrections`          | student own                                        | student own                                                        | — |
| `review_items`               | student own                                        | student own                                                        | — |
| `student_notes`              | student own                                        | student own                                                        | — |
| `achievements`               | student own                                        | student own                                                        | — |

Historical tightening steps (all shipped):

- `courses_join_code_*_exposure` (multiple rounds) — dropped the anon
  "reads published courses" policy that exposed `join_code`; enrollment
  browser now reads through the `classroom_search` view (no join_code
  column).
- `SUPA_(anon|authenticated)_security_definer_function_executable` —
  revoked broad `EXECUTE` on maintenance-only security-definer functions
  from `anon` / `authenticated`.
- `storage_teacher_read_no_role_check` — added `has_role(auth.uid(),'teacher')`
  to teacher-side storage read policies (see §10).
- `segment_embeddings_no_delete_update_policy` — added
  teacher-of-course UPDATE and DELETE policies.
- `attention_samples_study_sessions_public_role_policy` — restricted from
  `public` to `authenticated`.
- `student_notes_public_role_policy` — same.
- `course_payment_methods_public_exposure` — restricted to requester or
  enrolled student.
- Intentionally left as-is (documented in `@security-memory`):
  `attention_samples_realtime_broadcast` (aggregation is what's shared, not
  raw rows), `course_transaction_ids_used_by_no_student_policy` (students
  never need to read this table directly — matching is trigger-side), and
  `user_roles_self_insert_role_choice` (users MUST be able to choose their
  role at signup; role is not privileged in this product).

---

## 10. Storage

- Bucket: **`lesson-media`** (private).
- Path convention: `{teacher_id}/{course_id}/{lesson_id}/{filename}`.
- Policies on `storage.objects`:
  - Teacher uploads to their own path AND `has_role(auth.uid(), 'teacher')`.
  - Teacher reads/deletes their own path (with the same role check — added in
    the `storage_teacher_read_no_role_check` fix).
  - Enrolled students read via server-issued signed URL (never a direct
    bucket read).
- Signed URL flow: `getMediaSignedUrlFromClient(lessonId)` in
  `client-classroom.ts` calls `supabase.storage.from('lesson-media').createSignedUrl(...)`.
  RLS on the read policy is enforced by Supabase.

---

## 11. Server Functions vs Client Helpers

### 11.1 Canonical `createServerFn` shape

```tsx
export const addTextLesson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    courseId: z.string().uuid(),
    title: z.string().min(1),
    text: z.string().min(1),
  }).parse(d))
  .handler(async ({ data, context }) => {
    // context.supabase acts as the signed-in user; RLS applies.
    // secrets read inside handler: process.env.LOVABLE_API_KEY, etc.
    ...
  });
```

- All app-internal logic is `createServerFn`. Never a Supabase edge function.
- Files in `src/lib/*.functions.ts` are client-reachable modules; only handler
  bodies get stripped from the client bundle. Server-only helpers live in
  `*.server.ts`.
- `client.server.ts` (admin key) is loaded via `await import(...)` **inside**
  handler bodies, never at module top-level — a top-level import would leak
  the whole module into the client chunk graph.

### 11.2 The Vercel constraint (why so many `client-*.ts` files)

Lovable Cloud does not expose `SUPABASE_SERVICE_ROLE_KEY` to Vercel builds.
Server functions that indirectly need admin privileges (or that fail auth
because bearer-attach middleware differs) fail on Vercel while working on
`*.lovable.app`. To make the Vercel deployment functional, several flows
were rewritten to run **entirely in the browser** against Supabase, relying
on RLS for authorization:

| Concern                              | Server-fn file                | Vercel-safe browser helper       |
| ------------------------------------ | ----------------------------- | -------------------------------- |
| Resolve current user's role          | `auth.functions.ts`           | `client-auth-role.ts`            |
| Pick dashboard destination           | (implicit in `_authenticated`) | `client-dashboards.ts`          |
| Teacher CRUD (create/publish course) | `courses.functions.ts`        | `client-courses.ts`              |
| Student enrollment + lesson reads    | `learner.functions.ts`        | `client-classroom.ts`            |
| Storage signed URLs                  | `courses.functions.ts::getLessonForStudent` | `client-classroom.ts::getMediaSignedUrlFromClient` |

The RLS policies were tightened at the same time so this browser-driven path
is safe: every policy is `authenticated`-role-scoped and predicated on
`auth.uid()`.

**Explicit tradeoff.** The client helpers are strictly less privileged than
`createServerFn` — they cannot use the service-role key, they cannot bypass
RLS, and they cannot read secrets. This is a feature: it forces every write
to be justifiable under RLS.

---

## 12. Cognitive Pipeline (the research core)

### 12.1 Sensor stack

- **Face detection**: `TinyFaceDetector` (face-api.js).
- **Expressions**: `FaceExpressionNet` → `{neutral, happy, sad, angry,
  fearful, disgusted, surprised}` probability distribution.
- **Landmarks**: `FaceLandmark68Net` → 68-point mesh used to compute
  attention signals.
- Cadence: **2 Hz (every 500 ms)** by default; user-throttleable to 1 Hz
  or 4 Hz via `PrivacyControls`.

### 12.2 Attention signals (from landmarks)

Computed each frame in `WebcamModule.tsx`:

- `gazeOffset` — nose horizontal offset from eye midpoint / eye distance
  (~-1..1). Positive = looking right.
- `lookingAway` — `|yaw| >` threshold, i.e. head clearly turned.
- `headDown` — pitch below threshold, e.g. reading a phone.
- `eyesClosed` — Eye Aspect Ratio (EAR) below threshold on both eyes.
- `restless` — landmark centroid variance across recent frames exceeds
  a jitter threshold.
- `attentionScore` ∈ [0,1] — composite of the above, where 1 = eyes open,
  head on-screen, still.

### 12.3 Fused classifier — `src/lib/cognitive.ts`

The classifier is a **pure function** so it is trivially testable and
reproducible from raw scores + attention signals.

**Hard overrides — physical disengagement beats every expression score.**
This was the single most important correctness fix during development: the
emotion classifier will happily label an empty seat as "neutral → focused".
Landmark-derived signals are ground truth for whether the student is even
looking at the screen.

```ts
if (attention.eyesClosed)  return { state: "stressed",   confidence: 0.95, ... }
if (attention.lookingAway || attention.headDown)
                            return { state: "overloaded", confidence: 0.9,  ... }
```

**Weighted expression mapping**, applied only if no hard override fired.
Coefficients (verbatim from `cognitive.ts`):

```
neutralWeight = (max(0, 1 − maxOtherEmotion × 1.6))²
stressed   = (fearful × 1.4 + angry × 1.1 + sad × 0.2)              × k
overloaded = (sad     × 1.3 + disgusted × 0.6 + angry × 0.3)        × k
confused   = (surprised × 1.4 + disgusted × 0.6 + fearful × 0.4)    × k
focused    = neutral × 0.6 × neutralWeight + happy × 0.55
```

Non-linear neutral suppression: cubing the neutral score means any non-neutral
signal dominates.

**Attention modulation** of the four channel scores:

```
if restless:              stressed += 0.4; overloaded += 0.2; focused *= 0.5
if attentionScore ≥ 0.6:  focused   += 0.4 × attentionScore
else:                     focused   *= attentionScore
                          overloaded += (1 − attentionScore) × 0.6
```

`state` = argmax; `confidence` = (top − second) / max(0.001, top).

`sensitivity` (`k`) defaults to **1.8** in `cognitive-store.ts`; the user can
tune it live via `PerformanceHealthPanel`.

### 12.4 Smoothing — `smoothStates` + Zustand EMA

- Emotion scores are EMA-smoothed with **α = 0.8** in the store (very
  reactive; the spec's α=0.35 was the initial value but was tuned up so the
  UI reacts within ~1 second).
- `smoothStates(history)` — the last **2 frames** vote, latest frame weighted
  2.5× higher. This is the "state" the UI ribbon displays.
- `instantState` — raw current-frame state, kept for debug only.

### 12.5 Hysteresis promotion to `stableState`

Even the smoothed state is too twitchy for downstream logging and AI
adaptation. A separate promotion gate runs:

- The same `rawState` must **win 5 consecutive frames** (~2.5 s at 2 Hz).
- Its margin over the runner-up must be **≥ 0.15**.
- Its confidence must be **≥ 0.15**.

Only when all three fire does `stableState` change. `stableState` is what
gets written to `attention_samples` and what the tutor's system prompt sees.

### 12.6 `use-stable-state` — 12-second dwell

Some surfaces (video-recommendation carousel, tutor tone rewrites) need
even more stability. `useStableState(12000)` refuses to return a new state
until it has held for at least 12 seconds. This prevents "the tutor's tone
kept flip-flopping mid-sentence".

### 12.7 Video-paused suppression

Tracking is paused whenever the video element is paused. Otherwise a student
who pauses to think would still accrue "seconds viewed" on that segment, and
their stationary face would classify as focused/overloaded — polluting the
per-segment aggregate. Concretely, `WebcamModule` reads a `trackingActive`
flag from `cognitive-store` which the lesson route toggles on
`play`/`pause`/`ended` events of the video element.

### 12.8 Segment tracking

An `IntersectionObserver` watches each rendered segment DOM node. The
currently active segment is the one with **> 60% visibility**. On segment
change, a flush is triggered so no sample straddles two segments.

### 12.9 Sample batching & flush

```
per second:      push { session_id, segment_id, second_index, stable_state,
                        confidence, raw_scores, video_time_sec }
every 10s OR    → flushSamples(batch)  (max 120 per request)
segment change
OR blur/unmount
```

- Server-fn path: `samples.functions.ts::flushSamples`.
- Vercel-safe path: same insert via `supabase.from('attention_samples').insert(...)`
  under RLS (`EXISTS study_sessions.student_id = auth.uid()`).

### 12.10 Baseline calibration

At session start, the student stares at a neutral point for ~5 s. The mean
emotion score vector during that window is stored in-memory and subtracted
from every subsequent frame's raw scores before classification. This
normalizes for "my resting face looks angry" bias — the biggest source of
per-student false positives.

---

## 13. Adaptive Interventions

Rules live in `src/lib/suggestions.ts`. Throttled to **once per 3 min per
(segment, action)** so the tutor never nags.

| Trigger                                        | Chip                       | Action                                             |
| ---------------------------------------------- | -------------------------- | -------------------------------------------------- |
| `stableState = confused` sustained ≥ 20 s      | "Want an analogy?"         | `tutorReply` with rewrite prompt for that segment  |
| `stableState = overloaded` sustained ≥ 15 s    | "4-sentence version?"      | `tutorReply` with compression prompt               |
| `stableState = stressed` twice within 3 min    | "60-sec breather?"         | `BreathingOverlay` (4-7-8 box breathing)           |

Every chip fire is logged to `intervention_events` with `taken = false`. If
the student clicks it, the row is updated to `taken = true`. This gives us
the acceptance rate per intervention type per segment — useful data on top
of the raw state distribution.

`state_corrections`: on any chip, the student can also self-label ("actually
I was focused"), which writes a row for offline ROC analysis of the sensor.

---

## 14. RAG Tutor

`src/lib/tutor.functions.ts::tutorReply`:

1. Inputs: last user message, `courseId`, current `stableState`, chat history.
2. `embedText(message)` → 768-dim vector via Gemini embeddings
   (`google/gemini-embedding-001`) through the Lovable AI Gateway.
3. `supabase.rpc('match_segments', { _course_id, _query_embedding, _match_count: 6 })`.
4. Build system prompt:

   ```
   You are the student's course tutor. Answer ONLY from the course material
   below. If it's not there, say
     "That's not covered in this course yet — ask your instructor."

   Adaptation hint: <stateHint[liveState]>

   Course material:
   [p.3] ...text...
   ---
   [15s] ...text...
   ```

   `stateHint`:
   - `focused` → "Be crisp and precise."
   - `confused` → "Introduce one concept at a time. Use an analogy."
   - `overloaded` → "Compress. ≤4 sentences. Bullet the rest."
   - `stressed` → "Warm tone. Reassure. Small next step."
5. `POST https://ai.gateway.lovable.dev/v1/chat/completions` with header
   `Lovable-API-Key: ${LOVABLE_API_KEY}`, model
   `google/gemini-3-flash-preview`.
6. Errors surface directly in UI:
   - `429` → "Tutor is rate-limited; try again in a minute."
   - `402` → "Tutor credits exhausted; see your teacher/admin."
7. Fallback: if embeddings fail, return the first 6 segments of the course
   in `order_index` order so the model still has grounding.

**Rule**: state changes affect the **next** message only. The tutor never
rewrites an in-flight answer.

---

## 15. Teacher Insights Dashboard

Location: `/teacher/courses/:courseId` → "Insights" tab.

### 15.1 Heatmap strip

For each lesson, one row of cells (one per segment, in `order_index`):

- **Color** = `confused_rate + overloaded_rate` from
  `segment_attention_stats`. Green → yellow → red gradient.
- **Hover** shows `n_students`, full state distribution, drop-off %
  (fraction of enrolled students who never reached this segment).
- **Insufficient data** (`n_students < 3`): diagonal-striped cell, no
  numbers shown. This is enforced by the view's `HAVING` clause — the API
  physically cannot return an <3 bucket.

### 15.2 Weakest segments

Top 5 by `confused_rate + overloaded_rate`, each with:
- segment preview (first ~200 chars, or thumbnail for video)
- "Open in editor" link
- inline "n = 7 students · 41% overloaded" caption

### 15.3 Exports

- **JSON** at `/teacher/courses/:courseId/export` — k-anonymized
  per-second samples plus a **methods** section:
  - model versions (face-api.js, Gemini)
  - sampling cadence
  - EMA α
  - hysteresis N and margin
  - calibration procedure
  - k threshold (n = 3)
- **PDF** via `src/lib/export-pdf.ts` (jspdf): heatmap image, weakest
  list, methods appendix.

---

## 16. Student Learn Experience

### 16.1 Enrollment

- Browse `/learn` → cards from `classroom_search` view (no join code shown).
- **Transaction-ID enrollment**: student picks a course, enters the payment
  transaction ID the teacher gave them, clicks Join. Client calls
  `submit_transaction_enrollment` RPC (Vercel-safe) → matching trigger
  decides `approved | rejected | already_used` atomically. UI reflects the
  returned status.

### 16.2 Lesson reader

`/learn/lessons/:lessonId`:

- Left: content (rendered PDF pages / segmented text / YouTube iframe /
  signed-URL video tag).
- Right: **AI Tutor panel** (docked; never auto-open/close), **Adaptive
  Learning panel**, **Flow Streak**, **Performance Health**.
- Top-right: `<WebcamModule>` with reticle, live FPS, latency badge.
- Bottom: `SuggestionBanner` (min-visible 8 s, fires only on stableState
  change).

### 16.3 Video controls

Video lessons (YouTube or uploaded) have an explicit **"Start video"**
overlay button in `ready`/`paused` states — the previous "READY" status
pill was informational only and could not start playback. `startPlayback`
calls the YouTube iframe API's `playVideo()`; on uploaded video it toggles
the `<video>` element. **Auto-pause** on `stableState ∈ {stressed,
overloaded}` sustained ≥ 5 s (spec §6). Tracking is paused whenever the
video is paused (§12.7).

### 16.4 Skip detection & anti-gaming

The lesson player watches the video clock and wall clock every 400 ms
inside the same tick that samples attention. For each tick it computes
`delta = currentTime − lastVideoTime` and `wall = now − lastWallClock`
and classifies:

| Condition                                | Kind           | Action                                             |
| ---------------------------------------- | -------------- | -------------------------------------------------- |
| `delta ≈ wall` (±0.5 s)                  | normal         | ignored                                            |
| `delta > wall + 1.5 s`                   | `forward`      | insert `video_skip_events` row, `skipped_sec = delta − wall` |
| `delta < −1.5 s`                         | `rewind`       | insert row (not penalized, kept as signal)         |
| `playbackRate > 1.5×` sustained          | `fast_forward` | insert row with `skipped_sec = extra_time_saved`   |
| YouTube `onStateChange == 3` (buffering) | —              | suppressed so buffering is not misread as a jump   |

Events flush every 1.5 s via `flushSkipEventsFromClient`
(`src/lib/client-classroom.ts`) alongside attention samples.

**Progress rules.** `syncLessonProgressFromClient` derives
`segments_seen` from segments that have ≥ N attention samples (not from
max scrubber position), so a forward jump cannot inflate coverage.
`segments_skipped` and `skipped_seconds` are accumulated from
`video_skip_events`.

**Completion gate.** `completed_at` is set only when both hold:
- `segments_seen / segments_total ≥ 0.9`, and
- total forward-skipped seconds `< 25%` of lesson duration.

Otherwise the lesson stays "in progress" even if the scrubber reached
the end. Sessions whose forward-skip ratio > 40% are also excluded from
streak "active-study minutes" and from `laser_focus` / `deep_work_*`
achievement unlocks in `endStudySession` (`src/lib/samples.functions.ts`).

**Live nudge.** On any forward skip ≥ 20 s the student sees an orange
"Skipped Ns — jump back?" toast with a Rewind button wired to
`VideoControls.seek(from_sec)` (YouTube `seekTo` + `<video>.currentTime`).
Non-blocking and dismissible; skipping is never hard-blocked because
uploaded video uses native controls and blocking would degrade UX.

**Teacher visibility.**
- The live board (`/teacher/live/:courseId`) shows a `⏭ N skips · Ns`
  chip on each student card summarizing forward skips in the last 20 s
  (from `getLiveClassroomFromClient`).
- The insights heatmap on `/teacher/courses/:courseId` gets a gray
  "Skipped" stripe under the focus/confusion strip: per-segment skipped
  seconds, class-aggregated.
- A "Skipped %" column joins "Focus %" in the class roster and on the
  per-student drill-down (`/teacher/students/:courseId/:studentId`).

---

## 17. Component Catalog

| Component                    | Responsibility                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------------------- |
| `NeuralBackground`           | Ambient animated gradient / particles. Pure CSS/canvas; no state coupling.                 |
| `WebcamModule`               | Loads face-api models from `/public/models/*`; runs detection at 500 ms; applies calibration; updates `cognitive-store`. Shows reticle, FPS, latency, permission errors. |
| `PrivacyControls`            | Toggle sensing on/off, throttle FPS (1/2/4 Hz), wipe local session data.                  |
| `PerformanceHealthPanel`     | Cognitive Health ring (0–100), sensitivity slider, quick correction chips.                |
| `FlowStreak`                 | Consecutive-focused-minutes counter, formatted `MM:SS`.                                   |
| `AdaptiveLearningPanel`      | Explain-Mode toggle: reduces density and offers AI rewrite trigger for current segment.   |
| `AIChatPanel`                | Freeform chat UI (used in solo demo).                                                     |
| `AITutorPanel`               | Docked in lesson view; injects live `stableState` into system prompt; posts to `tutorReply`. |
| `AIExplainPanel`             | One-shot explainer with file upload (PDF/TXT/MD/code). Uses the legacy `explain` edge fn. |
| `SuggestionBanner`           | Renders intervention chip; enforces 8-second minimum visibility.                          |
| `BreathingOverlay`           | Full-screen 4-7-8 breathing exercise with pacing ring.                                    |
| `VideoModal`                 | YouTube playback with queue and autoplay-next; auto-pauses on stressed/overloaded.        |
| `TopicTuner`, `LearningCustomizer` | Goal/topic filters for solo-demo curated resources.                                 |
| `AnalyticsSidebar`           | Session timeline, state distribution, PDF export button.                                  |
| `OfflineBanner`              | Reads `useOnlineStatus`; renders when `!navigator.onLine`.                                |
| `LessonUploadModal`          | Teacher-side modal for text / YouTube / PDF / video-upload lesson creation.               |
| `SessionSummaryModal`        | Post-session summary: state histogram, achievements, save-to-review button.               |

---

## 18. State Management

### 18.1 Zustand `useCognitiveSession` — `src/lib/cognitive-store.ts`

```ts
CognitiveSession {
  startedAt, state, instantState, confidence,
  sensitivity      // default 1.8, user-tunable
  streakSeconds, totalSeconds,
  timeline: TimelineEntry[]        // rolling per-second entries
  history: CognitiveState[]        // for smoothStates()
  scoresEMA: Partial<Record<Emotion, number>>   // α = 0.8
  attention: AttentionSignals | null
  metrics {
    focusedTime, confusedTime, overloadedTime, stressedTime,
    confusionSpikes, overloadEvents, stressEvents,
    longestFocus, framesIngested
  }
}
```

`ingestFrame(rawScores)` steps: EMA-smooth → subtract baseline → classify
via `emotionToState` → push to history → recompute `state` via `smoothStates`
→ run hysteresis promotion for `stableState`.

The store also owns the `trackingActive` flag that lesson routes toggle on
`play`/`pause`, and a per-second interval that increments `totalSeconds` and
per-state counters only while `trackingActive` is true.

### 18.2 `SessionProvider` — `src/lib/session-context.tsx`

A thin React Context that surfaces `sessionId`, `lessonId`, current
`segmentId`, and pending sample buffer to any descendant. Used by
`SuggestionBanner`, `AITutorPanel`, and `AnalyticsSidebar`.

### 18.3 Offline snapshot

`src/lib/offline-snapshot.ts` writes a compact snapshot to `localStorage`
every 10 s (session + last 30 s of timeline). `OfflineBanner` restores it if
the app reloads offline so the user does not lose their in-progress session.

---

## 19. PWA & Offline

- `public/manifest.webmanifest`: name, icons (192/512), `theme_color:
  '#0a0a0f'`, `background_color: '#0a0a0f'`, `display: 'standalone'`.
- `public/sw.js`:
  - NetworkFirst for HTML.
  - Stale-while-revalidate for static assets.
  - **Skip** all API paths, `/_serverFn/*`, and Lovable editor preview
    iframes (identified by request URL) — never cache authenticated data.
- `src/lib/register-sw.tsx`: production-only registration, guarded so it does
  not register inside the Lovable editor's preview iframe (would cache stale
  builds).
- `__root.tsx` head sets viewport, apple-touch-icon, theme-color, manifest
  link.

---

## 20. AI Gateway Integration

- Base URL: `https://ai.gateway.lovable.dev`
- Auth header: `Authorization: Bearer ${LOVABLE_API_KEY}` (server-only).
- **Chat**: `POST /v1/chat/completions`, OpenAI-compatible schema, model
  `google/gemini-3-flash-preview`.
- **Embeddings**: `POST /v1/embeddings`, model
  `google/gemini-embedding-001`. Returns 768-dim vector matching
  `segment_embeddings.embedding`.
- **Rate/cost**: 429 → surface "rate limited, retry"; 402 → "credits
  exhausted". Never silently retry.

---

## 21. Environment & Secrets

**Server-only** (never exposed to the browser):
- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `LOVABLE_API_KEY` (auto-provisioned by Lovable Cloud)
- `GEMINI_API_KEY` (legacy edge function only)

**Client** (via `import.meta.env`, prefixed `VITE_`):
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`,
  `VITE_SUPABASE_PROJECT_ID`

`src/start.ts` registers `attachSupabaseAuth` in `functionMiddleware` so
every `createServerFn` call automatically carries the Supabase bearer token:

```ts
export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth],
}));
```

**Vercel note.** `SUPABASE_SERVICE_ROLE_KEY` is not available on the Vercel
deployment (Lovable Cloud does not provision it there). This is why the
`client-*.ts` helpers exist — see §11.2.

---

## 22. Security Posture

Every security-scan finding to date and its resolution:

**Fixed:**
- `SUPA_anon_security_definer_function_executable` — revoked
  `EXECUTE ... TO anon` from privileged SECURITY DEFINER functions.
- `SUPA_authenticated_security_definer_function_executable` — same,
  restricted `EXECUTE` grants to specific callers.
- `course_payment_methods_public_exposure` — added requester/enrolled
  predicate; teachers manage own.
- `courses_join_code_exposure` / `courses_join_code_public_exposure` /
  `courses_anon_join_code_exposure` / `courses_join_code_exposed_anon` —
  multiple iterations culminating in: no `anon` policy on `courses`;
  student enrollment browser reads through `classroom_search` view which
  omits `join_code`; join code column revoked from `anon`.
- `attention_samples_study_sessions_public_role_policy` — restricted from
  `public` to `authenticated`.
- `student_notes_public_role_policy` — same.
- `storage_teacher_read_no_role_check` — added
  `has_role(auth.uid(), 'teacher')` to teacher-side storage read policies.
- `segment_embeddings_no_delete_update_policy` — added teacher-of-course
  UPDATE and DELETE policies alongside existing INSERT/SELECT.

**Intentionally not-fixed (documented in `@security-memory`):**
- `attention_samples_realtime_broadcast` — raw rows are never broadcast;
  aggregation happens via the view.
- `course_transaction_ids_used_by_no_student_policy` — students never
  read this table directly. Matching is trigger-side.
- `user_roles_self_insert_role_choice` — signup role choice is a product
  requirement; `app_role` is not a privileged role in this product.

---

## 23. Testing

Playwright, headless Chromium, `playwright.config.ts` targets both the
Vercel published URL and localhost.

- `tests/signup-redirect.spec.ts` — a newly signed-up student lands on
  `/learn`, teacher on `/teacher`; onboarding page never appears if role
  was chosen at signup.
- `tests/vercel-e2e-smoke.spec.ts` — full teacher→student path against the
  Vercel deployment:
  1. Teacher signs up, creates a classroom.
  2. Publishes it.
  3. Uploads a YouTube video lesson.
  4. Student signs up in a second context, finds the classroom, submits
     the transaction ID, gets auto-enrolled by the matching trigger.
  5. Opens the lesson, clicks "Start video", asserts status transitions
     to "PLAYING".
- `tests/vercel-student-smoke.spec.ts` — student-only path covering
  login, search, enroll, open lesson, verify no "Lesson unavailable" for
  a valid enrollment.

---

## 24. Build, Deploy & CI Notes

- **Lovable preview** (`*.lovable.app`) has all secrets injected — server
  fns work end-to-end.
- **Vercel** has only the `VITE_*` public config; server-fn admin paths
  fail, so the client-side helpers described in §11.2 take over.
- Cloudflare Worker runtime (`nodejs_compat` enabled): safe modules include
  `fs`, `path`, `crypto`, `Buffer`, `stream`, `url`, `http`, `https`, `zlib`.
  Never `child_process`, `sharp`, `canvas`, `puppeteer`, `fs.watch`, or
  `os.cpus()`.
- `wrangler.jsonc` configures the Worker; Vite bundles all deps.
- Large browser-only libs (`jspdf`, `xlsx`, `face-api.js`) are **dynamically
  imported** (`await import(...)`) so they never enter the SSR bundle.

---

## 25. Data Flow Diagrams

### 25.1 Signup → role → dashboard

```
User picks "Teacher" on /auth signup form
      │
      ▼
supabase.auth.signUp({ email, password,
                       options: { data: { app_role: 'teacher',
                                          display_name } } })
      │                          │
      │                          └──► sessionStorage['flowstate.roleHint']
      ▼
auth.users INSERT
      │
      ▼
handle_new_user() trigger  (SECURITY DEFINER)
      │
      ├──► profiles UPSERT
      └──► user_roles INSERT (teacher)
      │
      ▼
Client redirect logic (client-dashboards.ts::goToStoredRole):
      1. sessionStorage.roleHint            → 'teacher'  ✓
      2. user_roles SELECT (RLS: own)        → 'teacher'
      3. user_metadata.app_role              → 'teacher'
      │
      ▼
navigate({ to: '/teacher' })
```

### 25.2 Student sample → teacher heatmap

```
face-api.js frame @ 2 Hz
        │
        ▼
cognitive.ts::emotionToState(scores, k, attention)
        │
        ▼
cognitive-store: EMA + smoothStates + hysteresis (5 frames, ≥0.15 margin)
        │
        ▼
IntersectionObserver → current segment_id
        │
        ▼
per-second buffer  { session_id, segment_id, second_index,
                    stable_state, confidence, raw_scores, video_time_sec }
        │
        ▼  every 10s / segment change / blur
supabase.from('attention_samples').insert(batch)   ← RLS: own study_session
        │
        ▼
segment_attention_stats VIEW  (HAVING n_students ≥ 3)
        │
        ▼
/teacher/courses/:id  reads view via TanStack Query
        │
        ▼
Heatmap cell color = confused_rate + overloaded_rate
```

### 25.3 RAG tutor request lifecycle

```
User types message in AITutorPanel  (state ∈ stableState)
        │
        ▼
POST createServerFn tutorReply({ courseId, message, stableState, history })
        │
        ▼
embedText(message)  →  ai.gateway.lovable.dev/v1/embeddings
        │                     (google/gemini-embedding-001)
        │
        ▼
supabase.rpc('match_segments', { _course_id, _query_embedding, _match_count: 6 })
        │
        ▼
Build system prompt = tutorPreamble + stateHint[stableState] + segment texts
        │
        ▼
POST ai.gateway.lovable.dev/v1/chat/completions
      Authorization: Bearer LOVABLE_API_KEY
      model: google/gemini-3-flash-preview
        │
        ▼
Stream tokens back to AITutorPanel
```

---

## 26. Glossary

- **Segment** — smallest unit of aggregation. PDF page (`kind='page'`),
  ~800-char text chunk (`kind='chunk'`), or 15-second video window
  (`kind='window'`).
- **Stable state** — the hysteresis-promoted `CognitiveState` that all UI,
  AI, and logging use. Distinct from `state` (short-window smoothed) and
  `instantState` (raw current frame).
- **Hysteresis** — the 5-consecutive-wins-with-≥0.15-margin rule that
  gates stableState transitions.
- **Privacy floor** — the `HAVING count(distinct student) ≥ 3` clause on
  `segment_attention_stats`. Any bucket below the floor is invisible to
  the teacher.
- **Intervention chip** — a proactive tutor suggestion (analogy, shorter
  version, breather) triggered by sustained non-focused stableState.
- **Transaction-ID enrollment** — the payment-gated join flow. Teacher
  pre-loads `course_transaction_ids` rows; student submits a transaction
  ID; DB trigger atomically claims the ID and creates the enrollment.
- **Baseline calibration** — the initial 5 s neutral-face window whose
  mean emotion vector is subtracted from every subsequent frame.
- **k-anonymization** — here, `k = 3`. No per-segment number is ever
  released with fewer than 3 distinct students behind it.

---

## 27. Reproducibility Appendix

All magic numbers in one place, so a reviewer can reproduce the pipeline:

| Parameter                              | Value                                | Location                    |
| -------------------------------------- | ------------------------------------ | --------------------------- |
| Sensor cadence                         | 500 ms (2 Hz)                        | `WebcamModule.tsx`          |
| Sensitivity `k` (default)              | 1.8                                  | `cognitive-store.ts`        |
| EMA α (score smoothing)                | 0.8                                  | `cognitive-store.ts`        |
| `smoothStates` window                  | last 2 frames, latest 2.5× weight    | `cognitive.ts`              |
| Hysteresis N (consecutive wins)        | 5                                    | `cognitive-store.ts`        |
| Hysteresis margin                      | ≥ 0.15                               | `cognitive-store.ts`        |
| Hysteresis confidence floor            | ≥ 0.15                               | `cognitive-store.ts`        |
| `use-stable-state` dwell               | 12 000 ms                            | `use-stable-state.ts`       |
| IntersectionObserver threshold         | > 0.60                               | lesson route                |
| Sample flush cadence                   | 10 s or segment change               | `samples.functions.ts`      |
| Max samples per flush                  | 120                                  | `samples.functions.ts`      |
| Intervention throttle                  | 1 / 3 min per (segment, action)      | `suggestions.ts`            |
| Confused-dwell trigger                 | ≥ 20 s                               | `suggestions.ts`            |
| Overloaded-dwell trigger               | ≥ 15 s                               | `suggestions.ts`            |
| Stressed-count trigger                 | ≥ 2 within 3 min                     | `suggestions.ts`            |
| Video autopause trigger                | ≥ 5 s stressed or overloaded         | lesson route                |
| Segment sizing (text chunk)            | ~800 chars                           | `courses.functions.ts`      |
| Segment sizing (video window)          | 15 s                                 | `courses.functions.ts`      |
| Embedding model                        | `google/gemini-embedding-001` (768-d)| `embeddings.server.ts`      |
| Chat model                             | `google/gemini-3-flash-preview`      | `tutor.functions.ts`        |
| RAG top-k                              | 6 (clamped to 1..20)                 | `match_segments()`          |
| Privacy floor (k)                      | 3                                    | `segment_attention_stats`   |
| Join code alphabet                     | `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`   | `gen_join_code()`           |
| Join code length                       | 6                                    | `gen_join_code()`           |

### 27.1 Calibration procedure (verbatim protocol)

1. On lesson entry, before any content renders, show a 5-second calibration
   prompt: "Look at the dot and keep a relaxed face."
2. During this window, ingest raw emotion scores at the sensor cadence.
3. Compute the mean vector `baseline[emotion] = mean(raw[emotion])` over
   the window.
4. For all subsequent frames, subtract `baseline[emotion]` from each raw
   score, clamping to `[0, 1]`, before invoking `emotionToState`.
5. The baseline is per-session (not persisted across sessions) — glasses,
   lighting, mood, camera angle all drift.

### 27.2 Export schema (`/teacher/courses/:courseId/export`)

```json
{
  "course_id": "uuid",
  "generated_at": "ISO-8601",
  "methods": {
    "sensor": { "detector": "TinyFaceDetector",
                "expressions": "FaceExpressionNet",
                "landmarks": "FaceLandmark68Net",
                "cadence_hz": 2 },
    "smoothing": { "ema_alpha": 0.8 },
    "hysteresis": { "n_consecutive": 5, "margin_min": 0.15,
                    "confidence_min": 0.15 },
    "privacy": { "k_anonymization": 3 },
    "calibration": "5s neutral-face baseline subtraction, per session"
  },
  "segments": [
    { "segment_id": "uuid", "lesson_id": "uuid", "order_index": 0,
      "kind": "page|chunk|window", "n_students": 7,
      "state_rates": { "focused": 0.62, "confused": 0.11,
                       "overloaded": 0.19, "stressed": 0.08 },
      "drop_off": 0.14 }
  ]
}
```

---

## 28. Known Limitations & Future Work

### 28.1 Known limitations

- **Client-side RLS path on Vercel.** Several flows that would ideally run
  as privileged server functions run in the browser under RLS instead. This
  works but couples the app more tightly to RLS correctness. Any RLS
  regression is a functional regression, not just a security one.
- **No auto-STT for uploaded video.** Teachers must supply a transcript for
  RAG to work on `video_upload` lessons; without one, `match_segments`
  cannot match on that lesson's segments.
- **Sensor is expression-based**, not physiological. It cannot distinguish
  boredom from calm focus, and it cannot see cognitive load without an
  outward emotional signature. The hard-override landmark signals are the
  strongest correctness guarantee.
- **Baseline calibration is per-session**, not per-user. Users with atypical
  resting faces re-calibrate every session.
- **Real-time board polling** is a 2-second poll, not a WebSocket
  subscription. Fine for a small live-cohort classroom; would need
  Supabase Realtime for scale.

### 28.2 Future work

- Server-side supervised head-pose model to replace geometric yaw/pitch
  heuristics (would eliminate a class of false "lookingAway" negatives on
  wide-angle laptop cameras).
- Multi-modal fusion: mouse dwell, scroll velocity, tab visibility as
  secondary attention signals.
- Teacher-side A/B revisions: given a weakest segment, generate an
  alternative version via Gemini, ship it to half the cohort, compare
  state rates.
- Native mobile app with on-device inference (Core ML / TFLite) so the
  webcam stream never leaves the device.
- Live synchronous classroom mode with per-student ribbons rendered as a
  cohort mosaic for the teacher.

---

_Last updated: 2026-07-23. Source of truth for the current codebase. For
the original build spec, see `PROJECT.md`._
