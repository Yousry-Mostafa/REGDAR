import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PlanGuardService } from '../billing/plan-guard.service';
import { NotFoundException } from '@nestjs/common';

describe('UsersService', () => {
  let service: UsersService;

  const mockOrgFindUnique = jest.fn();
  const mockOrgCreate = jest.fn();
  const mockUserFindUnique = jest.fn();
  const mockUserUpsert = jest.fn();
  const mockUserUpdate = jest.fn();
  const mockUserFindMany = jest.fn();

  const mockPrisma = {
    organization: {
      findUnique: mockOrgFindUnique,
      create: mockOrgCreate,
    },
    user: {
      findUnique: mockUserFindUnique,
      upsert: mockUserUpsert,
      update: mockUserUpdate,
      findMany: mockUserFindMany,
    },
  };

  const mockAuditLog = jest.fn();
  const mockAudit = {
    log: mockAuditLog,
  };

  const mockAssertCanAddMember = jest.fn();
  const mockPlanGuard = {
    assertCanAddMember: mockAssertCanAddMember,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAudit },
        { provide: PlanGuardService, useValue: mockPlanGuard },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('syncUser', () => {
    it('should find existing org and upsert user if no membership limit check required (already member)', async () => {
      mockOrgFindUnique.mockResolvedValue({ id: 'org-1' });
      mockUserFindUnique.mockResolvedValue({ id: 'user-1', orgId: 'org-1' });
      const mockResult = { id: 'user-1', clerkId: 'clerk-1', orgId: 'org-1' };
      mockUserUpsert.mockResolvedValue(mockResult);

      const result = await service.syncUser(
        'clerk-1',
        'email@test.com',
        'User',
        'clerk-org-1',
      );

      expect(result).toBe(mockResult);
      expect(mockOrgFindUnique).toHaveBeenCalledWith({
        where: { clerkOrgId: 'clerk-org-1' },
      });
      expect(mockUserFindUnique).toHaveBeenCalledWith({
        where: { clerkId: 'clerk-1' },
      });
      expect(mockAssertCanAddMember).not.toHaveBeenCalled();
      expect(mockUserUpsert).toHaveBeenCalled();
    });

    it('should create new org if not exists and enforce membership limits during creation', async () => {
      mockOrgFindUnique.mockResolvedValue(null);
      mockOrgCreate.mockResolvedValue({ id: 'new-org-1' });
      mockUserFindUnique.mockResolvedValue(null); // new user
      mockAssertCanAddMember.mockResolvedValue(null);
      const mockResult = {
        id: 'user-1',
        clerkId: 'clerk-1',
        orgId: 'new-org-1',
      };
      mockUserUpsert.mockResolvedValue(mockResult);

      const result = await service.syncUser(
        'clerk-1',
        'email@test.com',
        'User',
        'clerk-org-1',
      );

      expect(result).toBe(mockResult);
      expect(mockOrgCreate).toHaveBeenCalledWith({
        data: { clerkOrgId: 'clerk-org-1', name: 'Synced Organization' },
      });
      expect(mockAssertCanAddMember).toHaveBeenCalledWith('new-org-1');
    });

    it('should handle personal workspace defaults if clerkOrgId is not supplied', async () => {
      mockOrgFindUnique.mockResolvedValue(null);
      mockOrgCreate.mockResolvedValue({ id: 'personal-org' });
      mockUserFindUnique.mockResolvedValue(null);
      mockAssertCanAddMember.mockResolvedValue(null);
      mockUserUpsert.mockResolvedValue({ id: 'user-1' });

      await service.syncUser('clerk-1', 'email@test.com', 'User');

      expect(mockOrgFindUnique).toHaveBeenCalledWith({
        where: { clerkOrgId: 'personal-clerk-1' },
      });
      expect(mockOrgCreate).toHaveBeenCalledWith({
        data: { clerkOrgId: 'personal-clerk-1', name: "User's Workspace" },
      });
    });
  });

  describe('getUserById', () => {
    it('should return user if found', async () => {
      const mockUser = { id: 'user-1', name: 'User' };
      mockUserFindUnique.mockResolvedValue(mockUser);

      const result = await service.getUserById('user-1');

      expect(result).toBe(mockUser);
    });

    it('should throw NotFoundException if user not found', async () => {
      mockUserFindUnique.mockResolvedValue(null);

      await expect(service.getUserById('user-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('listOrgMembers', () => {
    it('should return org users list sorted by name', async () => {
      const mockUsers = [{ id: 'user-1' }];
      mockUserFindMany.mockResolvedValue(mockUsers);

      const result = await service.listOrgMembers('org-1');

      expect(result).toBe(mockUsers);
      expect(mockUserFindMany).toHaveBeenCalledWith({
        where: { orgId: 'org-1' },
        orderBy: { name: 'asc' },
      });
    });
  });

  describe('updateMemberRole', () => {
    it('should update user role and write audit logs if user is in org', async () => {
      const existingUser = { id: 'target-1', orgId: 'org-1', role: 'member' };
      const updatedUser = { id: 'target-1', orgId: 'org-1', role: 'admin' };

      mockUserFindUnique.mockResolvedValue(existingUser);
      mockUserUpdate.mockResolvedValue(updatedUser);

      const result = await service.updateMemberRole(
        'actor-1',
        'org-1',
        'target-1',
        'admin',
        '127.0.0.1',
      );

      expect(result).toBe(updatedUser);
      expect(mockUserUpdate).toHaveBeenCalledWith({
        where: { id: 'target-1' },
        data: { role: 'admin' },
      });
      expect(mockAuditLog).toHaveBeenCalledWith({
        orgId: 'org-1',
        userId: 'actor-1',
        action: 'MEMBER_ROLE_UPDATED',
        entityType: 'User',
        entityId: 'target-1',
        metadata: { previousRole: 'member', newRole: 'admin' },
        ipAddress: '127.0.0.1',
      });
    });

    it('should throw NotFoundException if user is not in the org', async () => {
      mockUserFindUnique.mockResolvedValue({
        id: 'target-1',
        orgId: 'other-org',
      });

      await expect(
        service.updateMemberRole('actor-1', 'org-1', 'target-1', 'admin'),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
