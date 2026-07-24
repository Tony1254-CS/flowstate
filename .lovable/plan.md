## Problem

After a lesson session ends, the student is sent to `/learn/review`, which hangs on “Loading review pack…”. Same Vercel-only symptom we've fixed elsewhere: the page calls `getReviewPack` / `markReviewed` server functions (`requireSupabaseAuth`) which don't work on the Vercel deployment (no bearer/env), so the promise never resolves with data — no error is shown either because `.catch` isn't reliably triggered by the middleware's 401 JSON response.

## Fix

Mirror the pattern already used in `src/lib/client-classroom.ts`: do the reads/writes directly from the browser via the Supabase client under RLS. `review_items`, `segments`, and `lessons` are already readable by the owning student under existing RLS policies.

### Changes

1. **New `src/lib/client-review.ts`**
   - `getReviewPackFromClient(limit = 8)` — replicates the server handler using the browser `supabase` client: select due `review_items` for `auth.uid()`, then batch-fetch matching `segments` and `lessons`, return the same `{ items: [...] }` shape.
   - `markReviewedFromClient(reviewItemId, gotIt)` — same SM-2-lite update logic (interval/streak/archived/due_at) done via `supabase.from('review_items').update(...).eq('id', ...).eq('student_id', uid)`.

2. **`src/routes/_authenticated/learn/review.tsx`**
   - Swap the two server-function imports for the new client helpers.
   - Add a proper error surface + a "Back to dashboard" fallback so it can never sit on the loading text silently.
   - Add a safety timeout (e.g. 10s) that flips to an error state with a retry button if the fetch never resolves.

3. **No DB / schema / RLS changes.** Existing student-scoped policies on `review_items`, `segments`, `lessons` already permit these reads/writes.

### Verification

- Load `/learn/review` on Vercel as a signed-in student → content or the "all caught up" empty state renders (no infinite loading).
- "Got it" / "Still fuzzy" buttons update `review_items` and advance.
- Add a smoke assertion in `tests/vercel-student-smoke.spec.ts` that `/learn/review` reaches a non-loading state within a few seconds.
