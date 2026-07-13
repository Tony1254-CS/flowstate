# Why it works on Lovable but breaks on Vercel

On the Lovable domain (`flowstate12.lovable.app`), the app runs on Lovable's Cloudflare Worker runtime where `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `LOVABLE_API_KEY`, `APP_USER_CONNECTION_KEY_SECRET`, etc. are auto-provisioned into `process.env`.

On Vercel (`flowstate12.vercel.app/learn`), none of those are set. Every server function that runs through `requireSupabaseAuth` immediately throws:

```
Missing Supabase environment variables. Ensure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set.
```

That's exactly what breaks the flow:
1. New user signs up → `AuthGate` calls `getMyRole()` server fn.
2. Server fn 500s because `process.env.SUPABASE_URL` is undefined on Vercel.
3. `useAuth` catches → `role` stays `null` → AuthGate redirects to `/onboarding`, OR the root error boundary shows "Something went wrong" on `/learn`.

The client-side Supabase calls work on Vercel because those use `import.meta.env.VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`, which Vite inlines at build time. Only the server-side `process.env.*` reads fail.

Additionally, our privileged code paths (join-code fetch, tutor/insights functions, etc.) load `supabaseAdmin` from `client.server.ts` which needs `SUPABASE_SERVICE_ROLE_KEY`. Vercel doesn't have that either — and Lovable Cloud does not expose the service role key to users, so this cannot be replicated on Vercel at all.

# The plan

This is a **hosting configuration issue**, not a code bug. Two paths:

## Option A (recommended) — Use the Lovable-published URL

Publish from Lovable (already done: `flowstate12.lovable.app`). Point your custom domain at that instead of Vercel. Everything — auth, server functions, admin-key operations, AI Gateway — is provisioned automatically. Zero env-var setup.

## Option B — Keep Vercel, but self-host the backend

You must set these as Vercel Environment Variables (Project → Settings → Environment Variables, all three environments), then redeploy:

Required for auth server fns to work at all:
- `SUPABASE_URL` — your Supabase project URL
- `SUPABASE_PUBLISHABLE_KEY` — the publishable/anon key

Required for admin-key features (join codes, some teacher/tutor fns):
- `SUPABASE_SERVICE_ROLE_KEY` — **not accessible via Lovable Cloud.** You would have to migrate off Lovable-managed Supabase to your own Supabase project to obtain this.

Required for AI features:
- `LOVABLE_API_KEY` — not portable off Lovable's runtime. On Vercel you'd need to switch AI calls to a provider whose key you own (OpenAI, Gemini, etc.) and set that key in Vercel.

Optional if used:
- `APP_USER_CONNECTION_KEY_SECRET` — only if connector features are in use.

After adding them: redeploy on Vercel. The `/learn` error will disappear and new-signup → role-routing will behave exactly as on Lovable.

# Recommendation

Go with Option A. Lovable Cloud's service-role key and `LOVABLE_API_KEY` are intentionally not exposed, so Vercel will always be a degraded environment for this app. If you want a custom domain, connect it inside Lovable (Project settings → Domains) rather than deploying the codebase separately to Vercel.

No code changes needed for either option. Let me know which route you want and I'll take the next step (nothing to build unless you want me to strip Vercel-specific config or add a runtime env-var check with a clearer error message).
