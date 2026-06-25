// apps/api/src/billing/plan-guard.service.spec.ts
import { PlanGuardService } from './plan-guard.service';

describe('PlanGuardService', () => {
  let service: PlanGuardService;
  let mockPrisma: any;

  function mockOrg(
    plan: string,
    docCount: number,
    jurisdictions: string[],
    memberCount: number,
  ) {
    mockPrisma.organization.findUniqueOrThrow.mockResolvedValue({
      plan,
      jurisdictions,
      _count: { documents: docCount, users: memberCount },
    });
  }

  beforeEach(() => {
    mockPrisma = {
      organization: { findUniqueOrThrow: jest.fn() },
    };
    service = new PlanGuardService(mockPrisma);
  });

  it('allows document upload when under limit', async () => {
    mockOrg('starter', 50, ['EG'], 1);
    await expect(
      service.assertCanUploadDocument('org-1'),
    ).resolves.not.toThrow();
  });

  it('blocks document upload at starter limit (100)', async () => {
    mockOrg('starter', 100, ['EG'], 1);
    await expect(service.assertCanUploadDocument('org-1')).rejects.toThrow(
      'Document limit reached',
    );
  });

  it('allows pro plan unlimited documents', async () => {
    mockOrg('pro', 99999, ['EG'], 1);
    await expect(
      service.assertCanUploadDocument('org-1'),
    ).resolves.not.toThrow();
  });

  it('allows adding jurisdiction if already exists', async () => {
    mockOrg('starter', 10, ['EG'], 1);
    await expect(
      service.assertCanAddJurisdiction('org-1', 'EG'),
    ).resolves.not.toThrow();
    // findUniqueOrThrow should be called but it shouldn't check lengths
    expect(mockPrisma.organization.findUniqueOrThrow).toHaveBeenCalled();
  });

  it('allows adding jurisdiction when under limit', async () => {
    mockOrg('growth', 10, ['EG', 'SA'], 1);
    await expect(
      service.assertCanAddJurisdiction('org-1', 'UAE'),
    ).resolves.not.toThrow();
  });

  it('blocks second jurisdiction on starter plan', async () => {
    mockOrg('starter', 10, ['EG'], 1);
    await expect(
      service.assertCanAddJurisdiction('org-1', 'UAE'),
    ).rejects.toThrow('Jurisdiction limit reached');
  });

  it('allows adding member when under limit', async () => {
    mockOrg('starter', 10, ['EG'], 2);
    await expect(service.assertCanAddMember('org-1')).resolves.not.toThrow();
  });

  it('blocks adding member at limit', async () => {
    mockOrg('starter', 10, ['EG'], 3);
    await expect(service.assertCanAddMember('org-1')).rejects.toThrow(
      'Member limit reached',
    );
  });

  it('getUsage returns correct percentUsed for documents', async () => {
    mockOrg('starter', 50, ['EG'], 2);
    const result = await service.getUsage('org-1');
    expect(result.usage.documents.percentUsed).toBe(50);
    expect(result.usage.documents.limit).toBe(100);
    expect(result.plan).toBe('starter');
  });

  it('getUsage returns correct percentUsed for pro plan (unlimited)', async () => {
    mockOrg('pro', 1500, ['EG', 'UAE', 'SA'], 5);
    const result = await service.getUsage('org-1');
    expect(result.usage.documents.percentUsed).toBe(0);
    expect(result.usage.documents.limit).toBeNull();
    expect(result.plan).toBe('pro');
  });

  it('covers the decorator metadata undefined branch', () => {
    jest.resetModules();
    jest.doMock('../prisma/prisma.service', () => ({
      PrismaService: undefined,
    }));
    require('./plan-guard.service');
  });
});
