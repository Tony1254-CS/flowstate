## Goal
Make `/auth` behave like a real production signup — any real email works, no confirmation wall, no "demo" framing — while keeping Google OAuth for real users.

## Changes

### 1. Supabase Auth config
- Keep `auto_confirm_email: true` so a fresh signup lands straight in the app (no "check your inbox" wall). This is the smooth-signup switch — it applies to every real user, not just testing.
- Keep Google enabled, email enabled, anonymous disabled, HIBP off (so test passwords aren't rejected).

### 2. `/auth` page rewrite (`src/routes/auth.tsx`)
- Remove all "Demo student / Demo teacher" buttons, the `demoLogin()` helper, and the "One-click demo accounts" copy. The product is not a demo.
- Single clean form:
  - Tabs: **Sign in** / **Create account**
  - Fields: email, password (min 6), plus display name on Create account
  - Primary CTA button
  - "Continue with Google" above the form
- On successful sign-up or sign-in:
  - If profile has no role → `nav({ to: "/onboarding" })`
  - If role exists → `nav({ to: role === "teacher" ? "/teacher" : "/learn" })`
- Friendly inline errors ("That email is already registered — sign in instead?", "Wrong password", etc.) mapped from Supabase error codes.
- Auto-switch to Sign-in mode and prefill email when signup returns `user_already_exists`.

### 3. Role-based auto-redirect (fix the race)
- In `useAuth`, make `refreshRole()` return the fresh `{ role, displayName }` instead of only writing to state.
- After sign-in/sign-up, `auth.tsx` awaits `refreshRole()` and navigates from the returned value directly — no dependence on the effect firing on the next render.

### 4. Not doing
- No "Remember me" checkbox (Supabase already persists sessions across browser restarts by default via localStorage — that's already the smooth behavior the user wants).
- No demo seed accounts, no `demo-*@flowstate.app`, no auto-role-assignment shortcuts.
- No changes to onboarding, teacher, learn, or any server functions.

## Files touched
- `src/routes/auth.tsx` — remove demo UI, tidy form, deterministic post-auth redirect, friendlier errors.
- `src/lib/use-auth.ts` — `refreshRole()` returns the fetched role.
- Supabase auth settings — ensure `auto_confirm_email: true` (via `configure_auth`).
