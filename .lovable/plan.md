## Goal
Stop `/learn/review` from getting stuck on “Loading review pack…” after a session ends, on both Lovable and Vercel.

## Confirmed current state
- The review page currently uses the browser client (`getReviewPackFromClient`) rather than the old protected server function.
- The database has due review rows (`review_items`: 3 total, 2 currently due).
- Policies exist for `review_items`, `segments`, and `lessons`, but database grants for `anon`, `authenticated`, and `service_role` are currently missing for those tables. Without grants, RLS policies alone are not enough for browser reads/writes.

## Plan
1. **Fix database access for the exact review flow**
   - Add a migration granting the needed table privileges:
     - `review_items`: `SELECT, INSERT, UPDATE, DELETE` to authenticated users.
     - `segments`: `SELECT` to authenticated users.
     - `lessons`: `SELECT` to authenticated users.
     - `ALL` to service role for the same tables.
   - Do not make these tables publicly readable.

2. **Make review loading impossible to hang silently**
   - Update `src/routes/_authenticated/learn/review.tsx` so the timeout does not depend on stale React state.
   - Race the review fetch against a 10-second timeout and always resolve into either content, empty state, or a visible retry error.
   - Reset `idx`, `done`, and `hint` on retry/reload so the page cannot reuse stale session state.

3. **Surface partial database failures clearly**
   - Update `src/lib/client-review.ts` to check errors from the `segments` and `lessons` batch reads, not just `review_items`.
   - Preserve the same returned shape so the UI behavior stays unchanged.

4. **Verify**
   - Run the student review smoke path locally after changes.
   - Confirm `/learn/review` reaches one of: review card, all-caught-up state, or a visible retryable error within 10 seconds.
