# Plan: Comprehensive Project Documentation

Create a single, exhaustive markdown file that documents FlowState end-to-end so it can serve as the source material for a research paper.

## Deliverable

**File:** `DOCUMENTATION.md` at project root (new file, ~2000–3000 lines of prose + code/SQL blocks + ASCII diagrams).

## Structure (sections in order)

1. **Abstract & Product Thesis** — what FlowState is, the research contribution (per-segment aggregated attention as objective content-gap evidence), scope, non-goals.
2. **System Overview** — two-sided platform (teacher / student), end-to-end research loop diagram (ASCII), high-level architecture diagram.
3. **Tech Stack** — every layer, why it was chosen, version constraints (TanStack Start v1, React 19, Vite 7, Cloudflare Worker SSR, Tailwind v4, shadcn, Framer Motion, Zustand, TanStack Query, Supabase/Lovable Cloud, pgvector, face-api.js, Lovable AI Gateway with Gemini models, jspdf, custom PWA SW).
4. **Repository Layout** — annotated tree of `src/routes`, `src/lib`, `src/components`, `src/integrations`, `supabase/`, `public/`, `tests/`.
5. **Routing & Navigation** — every route file, whether public/authenticated, loader behavior, `errorComponent`/`notFoundComponent`, the `_authenticated` gate (`ssr:false`), OAuth redirect rules.
6. **Authentication & Roles** — signup role selection, `user_roles` table + `has_role`, `handle_new_user` trigger, Google OAuth via Lovable broker, session storage for role hint, client-side role resolution (`client-auth-role.ts`, `client-dashboards.ts`), why we moved away from server-side gating on Vercel.
7. **Database Schema (Full)** — every table with columns, types, constraints, FK graph, enums (`app_role`, `lesson_kind`, `segment_kind`), the `segment_attention_stats` view with n≥3 privacy floor. Include actual `CREATE TABLE` snippets, GRANT blocks, RLS policies, indexes.
8. **Database Functions & Triggers** — `has_role`, `handle_new_user`, `set_updated_at`, `gen_join_code`, `submit_transaction_enrollment`, `process_enrollment_request_match`, `rematch_requests_for_new_transaction_id`, `match_segments`. Purpose, signature, security-definer rationale, search_path.
9. **RLS Policies (per table)** — matrix of `role × operation × predicate` for every public table, including recent tightening (join code exposure, teacher_read storage, segment_embeddings CRUD).
10. **Storage** — `lesson-media` private bucket, path convention, upload/read/delete policies, signed-URL flow.
11. **Server Functions vs Client Helpers** — canonical server-fn shape, the Vercel deployment issue that forced client-side RLS helpers (`client-classroom.ts`, `client-courses.ts`, `client-dashboards.ts`, `client-auth-role.ts`), tradeoffs.
12. **Cognitive Pipeline (heart of the paper)** —
    - Emotion inputs (face-api.js TinyFaceDetector + FaceExpressionNet)
    - Attention signals: gaze offset, head yaw/pitch, EAR eye-closure, landmark restlessness, composite `attentionScore`
    - Hard-override rules (eyes closed → stressed, looking away/head down → overloaded)
    - Weighted state mapping formulas with actual coefficients from `cognitive.ts`
    - Baseline calibration, EMA smoothing (α=0.35), hysteresis (5 consecutive, ≥0.15 margin, confidence ≥0.15)
    - `use-stable-state` 12-second dwell
    - Sampling cadence (2 Hz), IntersectionObserver segment tracking, video-paused suppression
    - Batching: 10s / 120-sample flushes, blur/unmount flush
    - `attention_samples` schema including `video_time_sec`
13. **Adaptive Interventions** — throttling (once per 3 min per segment/action), triggers, chip UX, `intervention_events` logging, `logStateCorrection` feedback loop, BreathingOverlay.
14. **RAG Tutor** — full pipeline: user msg → `embedText` (Gemini embeddings 768-dim) → `match_segments` RPC top-6 → system prompt template with state hint → Gemini chat completion → error handling (429/402) → fallback strategy.
15. **Teacher Insights Dashboard** — heatmap cell computation, privacy floor rendering, weakest-segments ranking (`confused_rate + overloaded_rate`), JSON + jsPDF exports, methods section content.
16. **Student Learn Experience** — enrollment browser, transaction-ID enrollment flow (`submit_transaction_enrollment`), lesson reader, webcam + tutor panel docking rules, video controls (Start/Resume overlay, autopause on stressed/overloaded).
17. **Component Catalog** — every file in `src/components/` with responsibility, key props, state coupling.
18. **State Management** — Zustand `cognitive-store` fields and reducers, `SessionProvider` context, offline snapshot to localStorage.
19. **PWA & Offline** — manifest, `public/sw.js` NetworkFirst/SWR strategy, registration guardrails, offline banner behavior.
20. **AI Gateway Integration** — endpoint, model IDs, headers, request/response shape, cost/rate-limit posture.
21. **Environment & Secrets** — server vs `VITE_*` split, why `SUPABASE_SERVICE_ROLE_KEY` is inaccessible on Vercel, `start.ts` bearer attacher wiring.
22. **Security Posture** — every security finding addressed to date and the resolution (join code exposure iterations, security-definer function exec grants, storage teacher-read role check, segment_embeddings CRUD policies, attention_samples/study_sessions authenticated-only policies), plus the intentionally-ignored items and their rationale (from security memory).
23. **Testing** — Playwright configs, `tests/signup-redirect.spec.ts`, `tests/vercel-e2e-smoke.spec.ts`, `tests/vercel-student-smoke.spec.ts`, what each covers.
24. **Build, Deploy & CI Notes** — Lovable preview vs Vercel differences, why several flows are client-side.
25. **Data Flow Diagrams (ASCII)** — signup→role→dashboard; student sample→flush→aggregate view→teacher heatmap; RAG request lifecycle.
26. **Glossary** — segment, stable state, hysteresis, privacy floor, intervention chip, transaction ID enrollment, etc.
27. **Reproducibility Appendix (for the paper)** — model versions, thresholds table, all magic numbers in one place, calibration procedure step-by-step, k-anonymization threshold, export schema JSON.
28. **Known Limitations & Future Work** — out-of-scope items, current tradeoffs (client-side RLS vs server fn), potential improvements.

## Method

- Read every source file listed in the codebase context (routes, `src/lib/*`, `src/components/*`, `src/integrations/supabase/*`, `supabase/migrations/*`, `public/sw.js`, `tests/*`) to make sure every claim in the doc reflects actual code, not spec drift from `PROJECT.md`.
- Query `supabase--read_query` for exact column definitions, policies, and indexes of all public tables so the schema section is verbatim.
- Reuse existing SQL from migrations and functions rather than paraphrase.
- Include real code excerpts (short, cited by file path) for the cognitive formulas, RAG prompt template, and RLS policies.
- ASCII diagrams only (no images) so the file is portable to LaTeX/Markdown research-paper pipelines.

## Out of Scope

- No code changes to the app.
- No new tests.
- No screenshots or generated images.
- Not editing `PROJECT.md` (kept as the original build spec; `DOCUMENTATION.md` is the exhaustive current-state doc).
