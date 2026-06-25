import { Test, TestingModule } from '@nestjs/testing';
import { OrganizationsService } from './organizations.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PlanGuardService } from '../billing/plan-guard.service';
import { NotFoundException } from '@nestjs/common';
import { Plan } from '@prisma/client';

describe('OrganizationsService', () => {
  let service: OrganizationsService;

  const mockUpsert = jest.fn();
  const mockFindUnique = jest.fn();
  const mockUpdate = jest.fn();
  const mockMembershipFindMany = jest.fn();
  const mockUserFindMany = jest.fn();

  const mockPrisma = {
    organization: {
      upsert: mockUpsert,
      findUnique: mockFindUnique,
      update: mockUpdate,
    },
    membership: {
      findMany: mockMembershipFindMany,
    },
    user: {
      findMany: mockUserFindMany,
    },
  };

  const mockAuditLog = jest.fn();
  const mockAudit = {
    log: mockAuditLog,
  };

  const mockAssertCanAddJurisdiction = jest.fn();
  const mockGetUsage = jest.fn();
  const mockPlanGuard = {
    assertCanAddJurisdiction: mockAssertCanAddJurisdiction,
    getUsage: mockGetUsage,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAudit },
        { provide: PlanGuardService, useValue: mockPlanGuard },
      ],
    }).compile();

    service = module.get<OrganizationsService>(OrganizationsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('syncOrganization', () => {
    it('should upsert organization and log sync audit trail', async () => {
      const mockOrg = {
        id: 'org-1',
        clerkOrgId: 'clerk-1',
        name: 'Org Name',
        plan: Plan.free,
        jurisdictions: [],
      };
      mockUpsert.mockResolvedValue(mockOrg);

      const result = await service.syncOrganization('clerk-1', 'Org Name');

      expect(result).toBe(mockOrg);
      expect(mockUpsert).toHaveBeenCalledWith({
        where: { clerkOrgId: 'clerk-1' },
        update: { name: 'Org Name' },
        create: {
          clerkOrgId: 'clerk-1',
          name: 'Org Name',
          plan: Plan.free,
          jurisdictions: [],
        },
      });
      expect(mockAuditLog).toHaveBeenCalledWith({
        orgId: 'org-1',
        action: 'ORGANIZATION_SYNCED',
        entityType: 'Organization',
        entityId: 'org-1',
        metadata: { clerkOrgId: 'clerk-1', name: 'Org Name' },
      });
    });
  });

  describe('getOrgById', () => {
    it('should return org if found', async () => {
      const mockOrg = { id: 'org-1', name: 'Org' };
      mockFindUnique.mockResolvedValue(mockOrg);

      const result = await service.getOrgById('org-1');

      expect(result).toBe(mockOrg);
    });

    it('should throw NotFoundException if org not found', async () => {
      mockFindUnique.mockResolvedValue(null);

      await expect(service.getOrgById('org-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getOrgMembers', () => {
    it('should return memberships if memberships exist', async () => {
      const mockMemberships = [{ user: { id: 'user-1' }, role: 'member' }];
      mockMembershipFindMany.mockResolvedValue(mockMemberships);

      const result = await service.getOrgMembers('org-1');

      expect(result).toBe(mockMemberships);
      expect(mockMembershipFindMany).toHaveBeenCalled();
    });

    it('should fall back to users table if no memberships exist', async () => {
      mockMembershipFindMany.mockResolvedValue([]);
      const mockUsers = [
        { id: 'user-1', name: 'User', role: 'member', createdAt: new Date() },
      ];
      mockUserFindMany.mockResolvedValue(mockUsers);

      const result = await service.getOrgMembers('org-1');

      expect(result).toEqual([{ user: mockUsers[0], role: 'member' }]);
      expect(mockUserFindMany).toHaveBeenCalled();
    });
  });

  describe('updateJurisdictions', () => {
    it('should assert limits and update jurisdictions', async () => {
      mockFindUnique.mockResolvedValue({ jurisdictions: ['US'] });
      mockAssertCanAddJurisdiction.mockResolvedValue(null);
      const mockOrg = { id: 'org-1', jurisdictions: ['US', 'EU'] };
      mockUpdate.mockResolvedValue(mockOrg);

      const result = await service.updateJurisdictions(
        'org-1',
        'user-1',
        ['US', 'EU'],
        '127.0.0.1',
      );

      expect(result).toBe(mockOrg);
      expect(mockAssertCanAddJurisdiction).toHaveBeenCalledWith('org-1', 'EU');
      expect(mockAssertCanAddJurisdiction).not.toHaveBeenCalledWith(
        'org-1',
        'US',
      );
      expect(mockUpdate).toHaveBeenCalledWith({
        where: { id: 'org-1' },
        data: { jurisdictions: ['US', 'EU'] },
      });
      expect(mockAuditLog).toHaveBeenCalledWith({
        orgId: 'org-1',
        userId: 'user-1',
        action: 'JURISDICTION_UPDATED',
        entityType: 'Organization',
        entityId: 'org-1',
        metadata: { jurisdictions: ['US', 'EU'] },
        ipAddress: '127.0.0.1',
      });
    });
  });

  describe('getUsage', () => {
    it('should delegate usage check to planGuard', async () => {
      const mockUsage = { docsCount: 2 };
      mockGetUsage.mockResolvedValue(mockUsage);

      const result = await service.getUsage('org-1');

      expect(result).toBe(mockUsage);
      expect(mockGetUsage).toHaveBeenCalledWith('org-1');
    });
  });
});
