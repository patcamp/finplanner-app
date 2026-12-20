# Goals-First Plan Canvas (Phase 1)

A client-side planning canvas. Change an input or assumption and the Monte Carlo range, fan chart, and key drivers update immediately. This phase covers the base plan only.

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

## What Phase 1 includes

- Pure simulation engine: seeded Monte Carlo trials, a deterministic real-return path, percentile bands, and a `ResultSummary`
- Plan Canvas inputs: age, retirement age, portfolio, annual savings, retirement spending
- Editable assumptions: real return, volatility, inflation, longevity
- Live outcome range, fan chart, key drivers, and the assumption snapshot used for the result

## Modeling choices

- Portfolio values are shown in today's dollars.
- Each trial draws an annual real return from a normal distribution defined by the expected real return and volatility.
- Retirement spending is inflation-adjusted, so it stays constant in today's dollars.
- Annual savings stay at the entered dollar amount, so higher inflation reduces their real value over time.
- The same seeded random sequence is reused for a given plan, so the chart moves when inputs change rather than on every redraw.
- Scenarios, the behavioral view, and Meeting Mode are later phases.

## Layout

- `src/engine` — pure calculation functions
- `src/types` — Plan, Assumptions, and ResultSummary shapes
- `src/components` — Plan Canvas UI
- `src/data` — sample plan and firm-default assumptions
