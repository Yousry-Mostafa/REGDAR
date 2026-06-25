-- pending-migrations.sql
ALTER TABLE "Embedding" ADD COLUMN IF NOT EXISTS "provider" VARCHAR(50) NOT NULL DEFAULT 'openai';

-- Document versioning columns
ALTER TABLE "InternalDocument"
 ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1,
 ADD COLUMN IF NOT EXISTS "previousVersionId" UUID REFERENCES "InternalDocument"(id),
 ADD COLUMN IF NOT EXISTS "isLatestVersion" BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_document_latest
 ON "InternalDocument"("orgId", "isLatestVersion")
 WHERE "isLatestVersion" = true;

-- LIVE ENVIRONMENT VERIFICATION (run manually):
-- SET app.current_org_id = 'org-b-uuid';
-- SELECT * FROM "InternalDocument" WHERE id = '<org-a-doc-id>';
-- -- Expected: 0 rows returned (RLS blocks cross-tenant read)

-- Phase 3 Models: TaskComment, Notification, Report
CREATE TABLE IF NOT EXISTS "TaskComment" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "taskId" UUID NOT NULL,
    "orgId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TaskComment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TaskComment_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "RemediationTask"(id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TaskComment_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"(id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TaskComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"(id) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "Notification" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "orgId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "type" VARCHAR(255) NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "body" TEXT NOT NULL,
    "metadata" JSONB,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Notification_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"(id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "Report" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "orgId" UUID NOT NULL,
    "type" VARCHAR(255) NOT NULL,
    "status" VARCHAR(50) NOT NULL DEFAULT 'pending',
    "generatedBy" UUID,
    "fileUrl" VARCHAR(512),
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "error" TEXT,
    CONSTRAINT "Report_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Report_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"(id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_taskcomment_task" ON "TaskComment"("taskId");
CREATE INDEX IF NOT EXISTS "idx_taskcomment_org" ON "TaskComment"("orgId");
CREATE INDEX IF NOT EXISTS "idx_taskcomment_author" ON "TaskComment"("authorId");
CREATE INDEX IF NOT EXISTS "idx_notification_org" ON "Notification"("orgId");
CREATE INDEX IF NOT EXISTS "idx_notification_user" ON "Notification"("userId");
CREATE INDEX IF NOT EXISTS "idx_notification_created" ON "Notification"("createdAt");
CREATE INDEX IF NOT EXISTS "idx_report_org" ON "Report"("orgId");

-- Update Plan enum values in PostgreSQL (handled gracefully if already run)
ALTER TYPE "Plan" ADD VALUE IF NOT EXISTS 'starter';
ALTER TYPE "Plan" ADD VALUE IF NOT EXISTS 'growth';

-- Stripe billing columns
ALTER TABLE "Organization"
 ADD COLUMN IF NOT EXISTS "stripeCustomerId"    VARCHAR(255),
 ADD COLUMN IF NOT EXISTS "stripeSubscriptionId" VARCHAR(255),
 ADD COLUMN IF NOT EXISTS "subscriptionStatus"  VARCHAR(50) DEFAULT 'free',
 ADD COLUMN IF NOT EXISTS "currentPeriodEnd"    TIMESTAMP;

CREATE UNIQUE INDEX IF NOT EXISTS idx_org_stripe_customer
 ON "Organization"("stripeCustomerId")
 WHERE "stripeCustomerId" IS NOT NULL;



