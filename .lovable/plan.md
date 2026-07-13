## Plan

I’ll fix the actual failure path instead of only telling you to configure hosting.

### What is going wrong

On Vercel, the first signup/signin role check depends on authenticated server functions that read server runtime variables. When that call fails, the app cannot see the new user's role, so it falls back to onboarding or shows an error. The Lovable domain works because those runtime variables are automatically available there.

### Fix

1. **Add a browser-safe auth role path**
   - Update the auth hook so `getMyRole()` first reads the signed-in user's `user_roles` and `profiles` directly through the normal client session.
   - Keep the existing server function as a fallback for environments where it works.

2. **Make role creation work immediately after signup**
   - Update signup/onboarding role assignment to insert `user_roles` and upsert `profiles` directly with the user's session.
   - Keep server function fallback for the Lovable-hosted path.

3. **Prevent accidental onboarding bounce**
   - Adjust the auth redirect flow so a newly signed-up user with a pending selected role is not sent back to onboarding just because the server function failed.

4. **Keep security intact**
   - This uses the current row-level access rules: users can read their own role/profile and insert their own allowed role.
   - No service key is exposed, and no broad public access is added.

5. **Verify**
   - Test the signup/signin path locally with the client-session flow.
   - Confirm role detection routes students to `/learn` and teachers to `/teacher` without showing the onboarding page first.

### Files to change

- `src/lib/use-auth.ts`
- `src/routes/auth.tsx`
- `src/routes/_authenticated.tsx`
- `src/routes/_authenticated/onboarding.tsx`

No database changes are planned unless the existing row-level policy blocks direct self-insert, in which case I’ll add the smallest migration needed for only that self-role creation path.