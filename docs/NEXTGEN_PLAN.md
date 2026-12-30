# Next-generation plan

This plan is based on the current repository at `bc536b6`. The app already has a goals-first Monte Carlo engine, a 1040-style tax engine, Supabase auth with firm-scoped row-level security, a tool-grounded assistant, and a phone layout. The work below keeps those systems and extends them.

Everything stays on free tiers: Vercel Hobby, Supabase free, and the existing server-side `OPENROUTER_API_KEY`. No paid services. Demonstration households use synthetic figures only. This is a proof of concept, not a production advisory platform.

## What exists

- React and Vite client. Hash routes for clients, household, goals, plan, present, and report.
- `src/engine` and `src/tax` own the math. The UI does not calculate projections.
- Clients live in `localStorage`, and sync to Supabase when an advisor is signed in.
- Firms, advisors, memberships, clients, scenarios, memory, chat, and the AI audit log already have firm-scoped RLS.
- The assistant calls typed tools and must confirm writes.
- Desktop and phone layouts, Playwright, axe, and 90% engine and tax coverage gates.

## Gaps

- The clients screen is a list, not an advisor dashboard.
- Only the Hale and Voss demonstration households ship with the app.
- Strategies and planning-action rows can show a funded share that does not match the plan headline.
- Asset location lowers the tax-deferred return instead of holding the portfolio return constant.
- NUA assumes employer stock is worth five times basis when the account does not store a separate market value.
- Tax-loss harvesting never fires on the straight-line path, so the comparison can show a $0 benefit.
- There is no separate client portal, and membership roles are only `owner` and `advisor`.
- Security controls are incomplete for real client data. See Phase 5.

## Phase 1 — Product foundation

- Turn the clients screen into an advisor dashboard: household count, aggregate investable assets, readiness, households that need attention, upcoming meetings, and recently updated plans.
- Add three labeled synthetic households: a young couple with RSUs, a business owner with a pending liquidity event, and a widow with an inherited IRA.
- Keep Hale and Voss. Add a control that loads the full demonstration book.
- Tighten spacing and dashboard cards with the existing tokens. Do not change the phone layout's working behavior.

## Phase 2 — Planning experience and accuracy

- Make strategy and planning-action funded shares use the same Monte Carlo seed and a trial count that can match the headline, and label the trial count.
- Hold the overall portfolio return constant when asset location is on. The benefit should come from tax location, not a lower return.
- Use the account's employer-stock basis and value for NUA. Do not invent a 5x market value.
- Measure tax-loss harvesting on paths that include down years, not only the straight-line path.
- Add a regression test for each of those four items.
- Improve presentation comparison and the printable summary without replacing the engine.

## Phase 3 — AI copilot

- Keep the existing tool-only architecture and server-side key.
- Add tools for earlier retirement, a large purchase, a market decline, supported spending, and plan risks, all computed by the engine.
- Keep confirm-before-write and the advice disclaimer.

## Phase 4 — Client experience

- Add a client-facing overview with net worth, goals, readiness, and limited scenario exploration.
- Store advisor-controlled visibility and enforce it in RLS, not only in the UI.
- Write the schema as migration files. Do not apply them to the live project from this work.

## Phase 5 — Enterprise foundation

- Add firm admin, advisor, and client roles in a migration, still scoped by firm.
- Extend audit logging for sign-in, plan changes, and client visibility changes.
- Add firm theming hooks for name, colors, and logo URL, using the current tokens as the default.
- Write `docs/SECURITY_READINESS.md` with the gap analysis. Do not claim SOC 2, SEC compliance, or production readiness.

## Out of scope

Account aggregation, CRM, custody, paid model providers, and applying migrations to the live Supabase project.
