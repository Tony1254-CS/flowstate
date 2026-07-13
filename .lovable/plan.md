## Plan to fix the signup/onboarding problem

1. **Make signup store the selected role immediately and reliably**
   - Use the role selected on the signup form (`student` or `teacher`) as the source of truth right after account creation.
   - After signup/signin completes, call the role-save flow with the selected role directly instead of checking the old auth hook state first.
   - This avoids stale `session` / `role` state sending the user to onboarding.

2. **Fix the auth page redirect logic**
   - If a signed-in user has a role, send them directly to `/learn` or `/teacher`.
   - If they do not have a role but their account metadata or pending signup selection contains one, apply that role first, then send them to the correct dashboard.
   - Only show onboarding if there is truly no selected role anywhere.

3. **Fix the protected route gate**
   - When `/learn` or `/teacher` loads with a signed-in user but role is still being fetched/applied, keep showing loading instead of redirecting to onboarding.
   - If metadata says `app_role=student/teacher`, apply it automatically and never show onboarding.

4. **Make role saving fail visibly instead of silently**
   - Update the client role helper so if direct database insert fails and the server fallback also fails, it throws the real error.
   - This prevents the app from hiding the actual reason and falling back to the wrong page.

5. **Database safety check**
   - Add a small migration only if needed to ensure new-account role creation works for both `student` and `teacher` through the authenticated session.
   - Do not change unrelated policies or security findings.

6. **Verify the flow**
   - Test signup logic locally with both selected roles as far as possible from the preview.
   - Confirm the code path no longer routes a selected-role signup to onboarding unless no role was selected/stored.