## Goal
Remove the role toggle from the Sign In view. Keep role selection mandatory only on Sign Up. On subsequent logins, route users directly to their stored role's dashboard.

## Changes

### `src/routes/auth.tsx`
- Render the role selector (Student / Teacher cards) **only when `mode === "signup"`**. In sign-in mode, hide the "Continue as" block entirely.
- Update the "Continue with Google" flow:
  - In **signup mode**: keep current behavior — stash `flowstate.pendingRole = selectedRole` before OAuth so the new account gets the chosen role.
  - In **signin mode**: do NOT stash any pending role. The user's existing role in `user_roles` will be used; if none exists (edge case: pre-existing account with no role), fall back to `/onboarding`.
- Update email/password submit:
  - **Signup**: unchanged — require role, set `app_role` metadata, force-apply selected role.
  - **Signin**: remove the `selectedRole` fallback in `applyRoleAndGo`. Call `refreshRole()` and redirect to whatever role is stored. If no role is found, send to `/onboarding` (existing safety net) — do not silently create a role.
- Update the post-session `useEffect` redirect similarly: in signin mode, never auto-apply `selectedRole`; only honor a `pendingRole` from a prior signup attempt or user metadata.
- Adjust submit button label so signin no longer references a role ("Sign in" only).

### `src/routes/_authenticated.tsx` (AuthGate)
- No behavior change needed for returning users — it already reads role from `user_roles` and routes to `/teacher` or `/learn`. Just confirm: when a signed-in user with an existing role lands anywhere, they go to their dashboard (already true).

### No backend/migration changes
Role storage in `user_roles` already persists across sessions. `getMyRole` already returns the stored role on login.

## Verification
- Update `tests/signup-redirect.spec.ts` (or add a case) to also cover: sign up as student → sign out → sign in again with same credentials → lands on `/learn` without seeing the role toggle or `/onboarding`. Same for teacher → `/teacher`.
- Run the smoke test against the local preview and confirm:
  - Sign-in view shows no Student/Teacher cards.
  - Signup view still requires role choice.
  - Returning login routes straight to the correct dashboard.
