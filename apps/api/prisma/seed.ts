import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // Create organization
  const org = await prisma.organization.upsert({
    where: { clerkOrgId: 'org_mock_123' },
    update: {},
    create: {
      clerkOrgId: 'org_mock_123',
      name: 'Acme Compliance Corp',
      plan: 'pro',
      jurisdictions: ['EG', 'UAE', 'SA', 'EU'],
    },
  });
  console.log(`Created organization: ${org.name}`);

  // Create admin user
  const admin = await prisma.user.upsert({
    where: { clerkId: 'user_mock_admin' },
    update: {},
    create: {
      clerkId: 'user_mock_admin',
      email: 'admin@acme.com',
      name: 'Alice Compliance Admin',
      role: 'admin',
      orgId: org.id,
    },
  });
  console.log(`Created admin user: ${admin.name}`);

  // Create member user
  const member = await prisma.user.upsert({
    where: { clerkId: 'user_mock_member' },
    update: {},
    create: {
      clerkId: 'user_mock_member',
      email: 'member@acme.com',
      name: 'Bob Reviewer',
      role: 'reviewer',
      orgId: org.id,
    },
  });
  console.log(`Created member user: ${member.name}`);

  // Create a mock regulation
  const regulation = await prisma.regulation.create({
    data: {
      jurisdiction: 'EG',
      title: 'New Data Protection Law 2026',
      sourceUrl: 'https://government.eg/laws/dp-2026',
      contentText: 'This regulation mandates that B2B SaaS companies store all citizen data within local borders and perform audits annually.',
      obligations: {
        auditFrequency: 'annual',
        localizationRequired: true,
      },
      publishedAt: new Date(),
    },
  });
  console.log(`Created mock regulation: ${regulation.title}`);

  // Create some initial documents
  const policy = await prisma.internalDocument.create({
    data: {
      orgId: org.id,
      name: 'Acme Privacy Policy 2025.pdf',
      type: 'policy',
      s3Key: `orgs/${org.id}/documents/mock-policy-id/privacy_policy.pdf`,
      s3Url: `https://mock-bucket.s3.amazonaws.com/orgs/${org.id}/documents/mock-policy-id/privacy_policy.pdf`,
      extractionStatus: 'completed',
      contentText: 'This is the mock text of Acme privacy policy. We store user data in public cloud servers in USA.',
      fileSize: 1024 * 100, // 100 KB
      mimeType: 'application/pdf',
    },
  });
  console.log(`Created mock document: ${policy.name}`);

  console.log('Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
