# Changelog

## 2.6.0

- Added an advisor dashboard and three labeled synthetic demonstration households.

## 2.5.1

- Tightened the phone plan, tax, and Present screens so supported spending never shows as zero before it is calculated.

## 2.5.0

- Added a phone layout with a bottom tab bar, stacked tables, a full-screen assistant, and swipeable Present mode.

## 2.4.1

- Bundled the Vercel chat function so production can load it, and added a CI check that an unauthenticated request returns 401.

## 2.4.0

- Added advisor sign-in, firm-scoped Supabase storage, and a Vercel deployment setup that stays on free tiers.

## 2.3.0

- Added an optional planning assistant with tool-backed figures, client memory, redaction, and an audit log.

## 2.2.0

- Sped up the meeting run with a trial worker pool and a later driver pass.
- Raised engine and tax line-coverage gates to 90%.
- Added tax-loss harvesting, asset location, NUA, Roth five-year holdbacks, and charitable carryforwards.

## 2.1.0

- Corrected AMT so tentative minimum tax keeps preferential rates on gains and qualified dividends, and AMT owed is only the excess over regular tax.

## 2.0.0

- Replaced the flat-rate tax sketch with a 2026 annual computation, state brackets, IRMAA lookback, and a Tax view.
- Added CI, tax methodology docs, and report stamps for the seed and table version.
