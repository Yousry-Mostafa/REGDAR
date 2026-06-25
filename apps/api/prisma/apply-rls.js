const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:5432/regdar?schema=public"
    }
  }
});

async function main() {
  console.log('Applying Row-Level Security (RLS) policies...');

  const sqls = [
    // Enable RLS on all tenant-scoped tables
    `ALTER TABLE "InternalDocument" ENABLE ROW LEVEL SECURITY;`,
    `ALTER TABLE "ImpactAssessment" ENABLE ROW LEVEL SECURITY;`,
    `ALTER TABLE "RemediationTask" ENABLE ROW LEVEL SECURITY;`,
    `ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;`,
    `ALTER TABLE "Embedding" ENABLE ROW LEVEL SECURITY;`,

    // FORCE RLS so even the superuser (postgres role used by Prisma) is subject to policies.
    // Without FORCE, RLS is bypassed for superusers, making all policies ineffective.
    `ALTER TABLE "InternalDocument" FORCE ROW LEVEL SECURITY;`,
    `ALTER TABLE "ImpactAssessment" FORCE ROW LEVEL SECURITY;`,
    `ALTER TABLE "RemediationTask" FORCE ROW LEVEL SECURITY;`,
    `ALTER TABLE "AuditLog" FORCE ROW LEVEL SECURITY;`,
    `ALTER TABLE "Embedding" FORCE ROW LEVEL SECURITY;`,

    // Drop existing policies if any to prevent errors on duplicate run
    `DROP POLICY IF EXISTS org_isolation_documents ON "InternalDocument";`,
    `DROP POLICY IF EXISTS org_isolation_assessments ON "ImpactAssessment";`,
    `DROP POLICY IF EXISTS org_isolation_tasks ON "RemediationTask";`,
    `DROP POLICY IF EXISTS org_isolation_audit ON "AuditLog";`,
    `DROP POLICY IF EXISTS org_isolation_embeddings ON "Embedding";`,

    // Create policies using app.current_org_id session variable
    `CREATE POLICY org_isolation_documents ON "InternalDocument"
      USING ("orgId" = current_setting('app.current_org_id', true));`,

    `CREATE POLICY org_isolation_assessments ON "ImpactAssessment"
      USING ("orgId" = current_setting('app.current_org_id', true));`,

    `CREATE POLICY org_isolation_tasks ON "RemediationTask"
      USING (
        "assessmentId" IN (
          SELECT id FROM "ImpactAssessment"
          WHERE "orgId" = current_setting('app.current_org_id', true)
        )
      );`,

    `CREATE POLICY org_isolation_audit ON "AuditLog"
      USING ("orgId" = current_setting('app.current_org_id', true));`,

    `CREATE POLICY org_isolation_embeddings ON "Embedding"
      USING (
        "entityType" = 'Obligation' OR "entityType" = 'RegulationSection' OR
        ("entityType" = 'Document' AND "entityId" IN (
          SELECT id FROM "InternalDocument"
          WHERE "orgId" = current_setting('app.current_org_id', true)
        ))
      );`
  ];

  for (const sql of sqls) {
    try {
      console.log(`Executing: ${sql.trim().split('\n')[0]}...`);
      await prisma.$executeRawUnsafe(sql);
    } catch (err) {
      console.error(`Failed to execute statement: ${err.message}`);
    }
  }

  console.log('RLS policies applied successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
