# HUMAN_CONTEXT — my-saas-dashboard (filled-in example)

This is an example of a well-filled-in HUMAN_CONTEXT.md. The more specific you
are here, the better Fable's audit and plan will be — this file is the single
highest-leverage input in the whole workflow.

<!-- orchestrator:context
business_importance: 5
revenue_potential: 4
active: active
preferred_model: opus
-->

Legend: business_importance and revenue_potential are 0–5.
active is one of: active | inactive | unknown.
preferred_model is free text (opus, codex, claude-code, cursor, ...).

## Project purpose

Customer-facing analytics dashboard for my SaaS. Next.js 14 + Supabase.
Paying customers log in daily; this is the product they actually see.

## Business value

Directly revenue-bearing: ~40 paying seats at $49/mo. Churn correlates with
dashboard slowness complaints. Every improvement here is retention.

## Status

Active, deployed on Vercel, main branch auto-deploys. Last big feature was
the export module (March). Development slowed because I'm afraid of breaking
the billing page.

## Known issues

- Dashboard initial load is 4–6 s on large accounts (probably the unindexed
  events query in `lib/queries.ts`).
- Zero test coverage on the billing flow — this is why I'm afraid of it.
- `.env.local` has been copy-pasted between machines; not 100% sure it was
  never committed early in the repo history.

## Desired outcomes

1. Initial load under 1.5 s for the 95th percentile account.
2. Billing flow covered by integration tests so I can touch it again.
3. Confirm the git history is clean of secrets (or know what to rotate).

## Constraints

- Do NOT upgrade Next.js major version this round.
- Do NOT touch the Stripe webhook handler logic — tests around it are fine,
  changes to it need my written approval.
- Keep Supabase; do not propose a database migration.
- All work on a branch, never directly on main.
