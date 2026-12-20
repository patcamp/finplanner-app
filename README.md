# Goals-First Planning Canvas

A client-side planning tool. Change an input, assumption, goal, income stream, or scenario and the Monte Carlo range updates immediately. Nothing is sent to a server. The current plan is saved in the browser so it survives a reload.

## Run

```bash
cd finplanner-app
npm install
npm run dev
```

Then open the local URL Vite prints (usually `http://localhost:5173`).

Other commands:

```bash
npm test
npm run build
npm run lint
npm run preview
```

Use **Reset to sample plan** to restore the starting household.

## What the app includes

- Plan Canvas with live inputs, editable assumptions, a goals-first outcome, fan chart, key drivers, and the assumption snapshot
- Household of one or two members, with partner age, retirement age, and longevity
- Income streams for Social Security, a pension, or other income
- Editable client name, goal wording, and meeting date
- Sparse scenarios: spend more, spend less, retire later, save more, and a behavioral “go to cash after a drop” case
- Behavioral comparison against the base range
- Meeting Mode for a screen-shared conversation, with live spending and real-return sliders
- Print summary
- Firm-default assumptions with a reset
- Multiple goals with editable timing, plus visible asset buckets
- Local persistence in `localStorage`

## Modeling choices

- Portfolio values are shown in today's dollars.
- Results are **before tax**. Account buckets are summed for the projection. Tax and withdrawal sequencing are extension points, not active calculations.
- Each trial draws an annual real return from a normal distribution defined by the expected real return and volatility.
- The 6.5% real return is a planning assumption for a balanced portfolio after inflation. It is not a forecast.
- Retirement spending and other goal withdrawals are inflation-adjusted, so they stay constant in today's dollars.
- Annual savings stay at the entered dollar amount, so higher inflation reduces their real value over time.
- Income can be inflation-adjusted or held at the entered dollar amount. After it starts, it offsets portfolio withdrawals.
- The projection runs through the last household longevity, expressed on the primary client's age. Savings continue until the later retirement age.
- Additional goals use editable start and end ages. A new college goal starts six years from now and lasts four years.
- Scenarios store only overrides. The same engine runs the base plan, what-ifs, and the behavioral case.
- The behavioral case applies a 20% decline at the start of retirement, then one year of cash returns, then the plan assumptions resume.
- The headline outcome is the share of simulated paths that stayed funded, plus the retirement spending the straight-line path can support. The ending portfolio range is secondary.
- The same seeded random sequence is reused for a given plan, so the chart moves when inputs change rather than on every redraw.

## Layout

- `src/engine` — simulation, scenario application, cash flow, and tax/withdrawal hooks
- `src/types` — Plan, Goal, Assumptions, Scenario, and ResultSummary shapes
- `src/components` — Plan Canvas, Meeting Mode, scenarios, household, income, and goal/bucket controls
- `src/data` — sample plan, firm defaults, and scenario definitions
- `src/state` — plan updates and browser persistence
