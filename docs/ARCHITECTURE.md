# Architecture

The app is a browser-only React and Vite client. Planning math lives in `src/engine` and `src/tax`. Those modules do not import React. A web worker runs the Monte Carlo projection so the meeting screen stays usable.

- `src/tax` — versioned tax tables and the annual computation
- `src/engine` — cash flow, withdrawals, estate, scenarios, and the worker
- `src/state` — saved households and JSON import
- `src/components` — advisor screens

A later backend can reuse `src/tax` and `src/engine` without the UI.
