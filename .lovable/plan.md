## Plan

1. **Stop the full-app crash on Vercel**
   - Disable the production service worker registration for now so Vercel cannot keep serving stale HTML/chunk references after deployments.
   - Add a one-time cleanup path that unregisters existing service workers and clears old FlowState caches on the next load.

2. **Make dynamic chunk failures recover automatically**
   - Update the default app error boundary so `Failed to fetch dynamically imported module` triggers a hard page reload once, instead of leaving the app stuck on the error screen.
   - Keep the manual “Try again” and “Go home” recovery buttons as fallback.

3. **Verify the deployed failure path**
   - Confirm Vercel routes still return valid HTML and current asset URLs.
   - Run a smoke check for `/`, `/auth`, `/learn`, and the teacher/student protected route shells after the patch.

## Technical details

The screenshot error is a browser-side chunk loading failure, not a database error. The deployed assets currently exist when requested directly, which points to a stale cached app shell or service worker serving older module references after a new Vercel deployment. The existing service worker caches HTML and static assets under fixed cache names (`v1`), so users can get stuck with outdated route chunks after deployment.