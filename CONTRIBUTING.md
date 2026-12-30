# Contributing

1. Install with `npm ci`.
2. Run `npx tsc --noEmit -p tsconfig.app.json`, `npm run lint`, `npm test`, and `npm run build`.
3. Keep tax rules in `src/tax` and document any new simplification in `docs/TAX_METHODOLOGY.md`.
4. Do not put secrets in the repository. The app stores plans only in the browser.
