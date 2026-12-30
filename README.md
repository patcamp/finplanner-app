# Goals-First Planning

A planning tool for advisor meetings. Change an input and the Monte Carlo range updates in the browser. With no Supabase settings, households stay in `localStorage`. When an advisor signs in, Supabase stores that firm's households. See `docs/DEPLOYMENT.md`.

## Architecture

Planning math lives in `src/engine` and `src/tax`. The screens are in `src/components`. See `docs/ARCHITECTURE.md`, `docs/TAX_METHODOLOGY.md`, and `docs/ASSUMPTIONS.md`.

## Assistant

The assistant is optional. The plan works fully when no model key is set.

Local setup:

1. Copy `.env.example` to `.env`.
2. Set `OPENROUTER_API_KEY` to an OpenRouter key.
3. Restart `npm run dev`.

The Vite server proxies `/api/chat` and keeps the key off the client bundle. On Vercel, `api/chat.ts` uses `OPENROUTER_API_KEY` and checks the Supabase session before it spends the hosted key. Copy `.env.example` for the full list of variables.

The default model is `z-ai/glm-5.3:free`, a free OpenRouter model that supports tool calling. Settings can switch to Groq, Gemini, another OpenAI-compatible endpoint, local Ollama, or the practice assistant. A personal key can be stored in the browser, with a warning. Free hosted models may log prompts.

## Run

```bash
npm install
npm run dev
```

Then open the local URL Vite prints (usually `http://localhost:5173`).

Other commands:

```bash
npm test
npm run test:coverage
npm run test:perf
npm run build
npm run lint
npm run preview
```

## What the app includes

- Client list with create, open, duplicate, delete, and JSON import/export
- Household setup for people, a full balance sheet, income streams, taxes, and survivor spending
- Goals in the client’s own words, with Need / Want / Wish priority and a timeline
- Plan workspace with typed inputs, a goals-first headline, and Projection, Cash flow, Scenarios, and Behavior tabs
- Present mode for a 16:9 client conversation
- One-page printable report

## Modeling choices

- Portfolio values are shown in today’s dollars.
- Results default to **after tax**. Accounts keep their tax character, cost basis, and owner.
- Each trial draws an annual real return from a normal distribution around the illustrative real return.
- Return assumptions come from the household risk model and are illustrative, not a forecast.
- Supported spending is the highest retirement spending that keeps the plan funded in about 90% of 1,000 seeded paths. It is not capped at $400,000.
- Salary is shown in the cash-flow view. Portfolio savings are the annual savings amount.
- Social Security, pensions, and other income offset withdrawals after they start and stop at an optional end age or the owner’s longevity.
- After the first spouse’s death, household spending changes by the survivor percentage.
- Behavioral cases overlay a cash-after-drop path and a retirement-downturn path on the base range.
- Key drivers are ranked by their effect on funded share.

## Layout

- `src/engine` — simulation, cash flow, scenarios, and the optional web worker
- `src/types` — Plan, ClientBook, and ResultSummary shapes
- `src/components` — shell, clients, household, goals, workspace, present, and report
- `src/data` — sample couple, illustrative defaults, and scenario definitions
- `src/state` — plan updates and browser persistence
