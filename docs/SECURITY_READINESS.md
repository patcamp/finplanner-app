# Security readiness

This note is a gap analysis for the current planning app. It is not a SOC 2 report, an SEC compliance opinion, or a statement that the app is ready for production client data.

## What is in place

- Planning math runs in the browser. The hosted model key stays on the server.
- Cloud tables, when the earlier migrations are applied, use row level security scoped to a firm.
- The assistant asks for confirmation before it saves a scenario or a memory item.
- Assistant answers are marked as AI drafts and are not investment, tax, or legal advice.

## Gaps

- Migrations in `supabase/migrations` are files only. They are not applied by this repository's deploy. Until an operator applies them, cloud isolation depends on the live project matching those files.
- The client portal in the browser stores visibility in local storage. Database enforcement starts only after `20261230000400_client_portal.sql` is applied and the app publishes snapshots instead of reading the full plan.
- Firm roles, audit events, and theme columns are defined in `20261230000500_enterprise_foundation.sql` and are not live until that file is applied.
- The local audit list is a practice record in the browser. It is not a tamper-resistant log.
- Free hosted models may log prompts. The hide-names setting reduces identifiers. It does not make a prompt private.
- There is no independent penetration test, key rotation procedure, or documented incident response in this repository.
- Sign-in uses the configured Supabase project. Session handling, MFA, and advisor offboarding have not been reviewed here.

## What this document does not claim

The app is not represented as SOC 2 certified, SEC compliant, or production-ready for regulated client records.
