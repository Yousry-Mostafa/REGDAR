# Phase 3 Gap Completion Notes

This note records the missing items found in the pasted Phase 3 implementation plan and the completion work applied in this workspace.

## Gaps Completed

- Added `POST /api/v1/regulations/manual` for manual regulation submission with deduplication, obligation extraction, optional embedding generation, and audit logging.
- Added `PATCH /api/v1/regulations/:id/dismiss` to match the endpoint contract while retaining the existing POST route.
- Added `GET /api/v1/audit/export` CSV export for admin audit logs.
- Aligned `/health/db` response keys with the plan (`latency_ms`) and status values (`ok` / `degraded`).
- Aligned `/health/ai` with Phase 3 providers by checking OpenAI and Anthropic instead of OpenAI and Gemini.
- Fixed RLS request setup so `app.current_org_id` is not set as a statement-local value that disappears before subsequent Prisma queries.

## Important Remaining Operational Items

- Run the Prisma migration/deploy workflow against the real PostgreSQL database, then run `apps/api/prisma/apply-rls.js`.
- Verify RLS using a real database session with two organizations. The app still has application-layer scoping, but database-level proof requires the target database.
- Configure the S3 lifecycle/orphan cleanup rule in AWS for `orgs/*/documents/*/`.
- Verify Resend delivery in an environment with real `RESEND_API_KEY`, recipient allowlists, and cron execution.
- Run dashboard drag-and-drop and browser checks against a running local or staging Next.js app.

## Verification Run

- `corepack pnpm --filter api build`
- `corepack pnpm --filter api test`
