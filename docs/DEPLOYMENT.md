# Deployment

This app can run with no backend. For a free hosted copy, use Vercel Hobby and the existing Supabase free project.

## Vercel

- Framework preset: Vite
- Build command: `npm run build`
- Output directory: `dist`
- Install command: `npm ci`

Environment variables:

| Name | Where | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Build and browser | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Build and browser | Public publishable key |
| `SUPABASE_URL` | Server function | Same URL, used to check the advisor session |
| `SUPABASE_PUBLISHABLE_KEY` | Server function | Same public key, used to check the advisor session |
| `OPENROUTER_API_KEY` | Server function only | Free hosted model key |
| `OPENROUTER_MODEL` | Optional | Defaults to `z-ai/glm-5.3:free` |
| `GROQ_API_KEY` | Optional server key | Used only if Settings points at Groq and no personal key is sent |
| `GEMINI_API_KEY` | Optional server key | Used only if Settings points at Gemini and no personal key is sent |

`vercel.json` rewrites non-API paths to `index.html` and sets CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy`.

`npm run build` bundles `/api/chat` into one file so the Vercel Node runtime can load it. The function checks the Supabase session before it uses the hosted key. An unauthenticated POST returns 401 JSON. It also keeps the request size cap and rate limit. Hobby functions do not share memory across instances, so the rate limit is per instance.

Hobby is for non-commercial use. Stay inside the free function, bandwidth, and build limits.

## Supabase

Apply these files in order. Do not skip ahead.

1. `supabase/migrations/20261230000100_firms_and_advisors.sql`
2. `supabase/migrations/20261230000200_clients_and_scenarios.sql`
3. `supabase/migrations/20261230000300_assistant_records.sql`

Enable Email auth, including magic link and email/password.

After the Vercel domain exists, set:

- Site URL: `https://YOUR-VERCEL-DOMAIN`
- Redirect URLs: `https://YOUR-VERCEL-DOMAIN`, `https://YOUR-VERCEL-DOMAIN/**`, and `http://localhost:5173/**` for local sign-in

The first sign-up creates a firm. Row-level security keeps each firm's households, scenarios, memory, chat, and audit log inside that firm.

When signed in, Supabase is the source of truth. The browser keeps a local cache. If the same household was edited in two places, the later `updated_at` wins. After the first sign-in, the app asks once whether to import households and memory already stored in the browser.

Supabase free projects pause after a week of inactivity. Open the project or the app to wake it.

## Local checks for row-level security

`supabase/tests/rls_checks.sql` lists the manual checks. On a scratch database, advisor A should see firm A households, advisor B should see none of them, and the anonymous role should be denied.
