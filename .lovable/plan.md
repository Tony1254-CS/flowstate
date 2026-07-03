## Goal
Pick role (Student / Teacher) directly on the auth page so every new user lands on the correct workspace immediately — no separate onboarding hop, no shared landing page.

## Changes

### 1. `src/routes/auth.tsx` — role selector built into the form
- Add a **role toggle** at the top of the form (two big pill buttons: "I'm a Student" / "I'm a Teacher"). Required for **Create account**; optional but remembered for **Sign in** (used only as a fallback if the account has no role yet).
- Show the selected role visually (cyan highlight) so it's obvious which workspace you're about to enter.
- **On sign up:** after `supabase.auth.signUp` succeeds, immediately call `setMyRole({ role, displayName })` before navigating. Then `nav()` straight to `/teacher` or `/learn` based on the chosen role. No detour through `/onboarding`.
- **On sign in:** call `refreshRole()`. 
  - If the account already has a role → go to that role's workspace (ignore the toggle — the DB is the source of truth).
  - If it has no role yet (edge case) → set it to the toggle's value, then navigate.
- **Google OAuth:** stash the selected role in `sessionStorage` under `flowstate.pendingRole` before redirect, so we can apply it when the user returns.

### 2. `src/routes/_authenticated.tsx` — apply pending role after OAuth
- On mount, if `session && !role` and `sessionStorage.flowstate.pendingRole` exists, call `setMyRole` with it, clear the key, refresh role, then continue. Removes the OAuth → onboarding detour.
- Keep the existing fallback: if still no role after that, redirect to `/onboarding` (safety net only).

### 3. `src/routes/_authenticated/onboarding.tsx` — keep as safety net
- No behavior change. Reached only if someone signs up via a channel that skipped the role toggle (shouldn't happen in normal flow).

## Not changing
- No DB migrations. `user_roles`, `has_role`, RLS policies stay as-is.
- No changes to `/teacher`, `/learn`, or lesson pages.
- No changes to `useAuth` / server functions — `setMyRole` and `refreshRole` already do what we need.

## Files touched
- `src/routes/auth.tsx` (add role toggle + apply role on signup/signin)
- `src/routes/_authenticated.tsx` (consume `pendingRole` from sessionStorage after OAuth)
