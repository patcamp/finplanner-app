# Goals-First Planning Canvas

A client-side planning tool. Change an input, assumption, goal, or scenario and the Monte Carlo range updates immediately. Nothing is sent to a server.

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
npm run preview
```

## What the app includes

- Plan Canvas with live inputs, editable assumptions, outcome range, fan chart, key drivers, and the assumption snapshot
- Sparse scenarios: spend more, spend less, retire later, and a behavioral “go to cash after a drop” case
- Behavioral comparison against the base range
- Meeting Mode for a screen-shared conversation
- Print summary
- Firm-default assumptions with a reset
- Multiple goals and visible asset buckets

## Modeling choices

- Portfolio values are shown in today's dollars.
- Each trial draws an annual real return from a normal distribution defined by the expected real return and volatility.
- Retirement spending and other goal withdrawals are inflation-adjusted, so they stay constant in today's dollars.
- Annual savings stay at the entered dollar amount, so higher inflation reduces their real value over time.
- Scenarios store only overrides. The same engine runs the base plan, what-ifs, and the behavioral case.
- The behavioral case applies a 20% decline, then one year of cash returns, then the plan assumptions resume.
- Account buckets are summed for the projection. Tax and withdrawal sequencing are extension points, not active calculations.
- The same seeded random sequence is reused for a given plan, so the chart moves when inputs change rather than on every redraw.

## Layout

- `src/engine` — simulation, scenario application, cash flow, and tax/withdrawal hooks
- `src/types` — Plan, Goal, Assumptions, Scenario, and ResultSummary shapes
- `src/components` — Plan Canvas, Meeting Mode, scenarios, and goal/bucket controls
- `src/data` — sample plan, firm defaults, and scenario definitions
