# Fix teacher "View progress" crash

## Problem

Clicking **View progress** on a student throws:

> Cannot read properties of undefined (reading 'focused')

The route `src/routes/_authenticated/teacher/students.$courseId.$studentId.tsx` calls the server function `getStudentProgress` (`src/lib/teacher.functions.ts:375`). On Vercel, server functions that require Supabase admin/env vars fail or return a shape without `stateDistribution` — so `data.stateDistribution.focused` crashes the render. This is the same class of Vercel-only failure already fixed for other teacher pages by moving reads to browser-side RLS helpers in `src/lib/client-classroom.ts`.

## Fix

1. **Add client-side reader** `getStudentProgressFromClient(courseId, studentId)` in `src/lib/client-classroom.ts` using the browser Supabase client. Port the aggregation logic from `getStudentProgress` (state counts, weakSegments, sessionReports, per-lesson progress, notes). RLS already allows the owning teacher to read `profiles`, `lessons`, `segments`, `lesson_progress`, `study_sessions`, `attention_samples`, and `student_notes` scoped to their course.
2. **Add client note mutators** `upsertStudentNoteFromClient` and `deleteStudentNoteFromClient` (direct inserts/deletes on `student_notes` — RLS restricts to `teacher_id = auth.uid()`).
3. **Update the drilldown route** `src/routes/_authenticated/teacher/students.$courseId.$studentId.tsx` to call the new client helpers instead of `getStudentProgress` / `upsertStudentNote` / `deleteStudentNote`.
4. **Harden the UI** with safe defaults: `data.stateDistribution ?? { focused:0, confused:0, overloaded:0, stressed:0 }` and default empty arrays for `weakSegments`, `sessionReports`, `lessons`, `progress`, `notes` so a partial payload can never crash the render.
5. **Verify** by running the Vercel student/teacher Playwright smoke suite and manually loading the drilldown page.

## Scope

Only the teacher student-drilldown page and one new set of client helpers. No schema changes, no changes to other teacher pages.
