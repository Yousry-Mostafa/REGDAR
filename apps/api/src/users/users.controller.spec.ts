import { Test, TestingModule } from '@nestjs/testing';
import {
  UsersController,
  SyncUserDto,
  UpdateRoleDto,
} from './users.controller';
import { UsersService } from './users.service';
import { AuthGuard } from '../auth/auth.guard';
import { EntitlementsGuard } from '../auth/entitlements.guard';
import { ForbiddenException } from '@nestjs/common';

describe('UsersController', () => {
  let controller: UsersController;

  const mockSyncUser = jest.fn();
  const mockGetUserById = jest.fn();
  const mockListOrgMembers = jest.fn();
  const mockUpdateMemberRole = jest.fn();

  const mockUsersService = {
    syncUser: mockSyncUser,
    getUserById: mockGetUserById,
    listOrgMembers: mockListOrgMembers,
    updateMemberRole: mockUpdateMemberRole,
  };

  const mockAuthGuard = {
    canActivate: jest.fn(() => true),
  };

  const mockEntitlementsGuard = {
    canActivate: jest.fn(() => true),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: mockUsersService }],
    })
      .overrideGuard(AuthGuard)
      .useValue(mockAuthGuard)
      .overrideGuard(EntitlementsGuard)
      .useValue(mockEntitlementsGuard)
      .compile();

    controller = module.get<UsersController>(UsersController);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  const ip = '127.0.0.1';

  it('should call syncUser', async () => {
    const dto: SyncUserDto = {
      clerkId: 'clerk-1',
      email: 'test@test.com',
      name: 'User Name',
      clerkOrgId: 'org-1',
    };
    const expected = { id: 'user-1', name: 'User Name' };
    mockSyncUser.mockResolvedValue(expected);

    const result = await controller.sync(dto);

    expect(result).toBe(expected);
    expect(mockSyncUser).toHaveBeenCalledWith(
      'clerk-1',
      'test@test.com',
      'User Name',
      'org-1',
    );
  });

  it('should call getUserById for getMe', async () => {
    const req = { userId: 'user-1' };
    const expected = { id: 'user-1', email: 'test@test.com' };
    mockGetUserById.mockResolvedValue(expected);

    const result = await controller.getMe(req);

    expect(result).toBe(expected);
    expect(mockGetUserById).toHaveBeenCalledWith('user-1');
  });

  describe('listMembers', () => {
    it('should throw ForbiddenException if request user role is not admin', async () => {
      const req = { user: { role: 'member' } };
      await expect(controller.listMembers(req)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should call listOrgMembers if admin', async () => {
      const req = { user: { role: 'admin' }, orgId: 'org-1' };
      const expected = [{ id: 'user-1' }];
      mockListOrgMembers.mockResolvedValue(expected);

      const result = await controller.listMembers(req);

      expect(result).toBe(expected);
      expect(mockListOrgMembers).toHaveBeenCalledWith('org-1');
    });
  });

  describe('updateRole', () => {
    it('should throw ForbiddenException if requester is not admin', async () => {
      const req = {
        user: { role: 'member' },
        userId: 'user-1',
        orgId: 'org-1',
      };
      const dto: UpdateRoleDto = { role: 'reviewer' };
      await expect(
        controller.updateRole(req, 'target-1', dto, ip),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should update role if requester is admin', async () => {
      const req = {
        user: { role: 'admin' },
        userId: 'admin-1',
        orgId: 'org-1',
      };
      const dto: UpdateRoleDto = { role: 'compliance_officer' };
      const expected = { id: 'target-1', role: 'compliance_officer' };
      mockUpdateMemberRole.mockResolvedValue(expected);

      const result = await controller.updateRole(req, 'target-1', dto, ip);

      expect(result).toBe(expected);
      expect(mockUpdateMemberRole).toHaveBeenCalledWith(
        'admin-1',
        'org-1',
        'target-1',
        'compliance_officer',
        ip,
      );
    });
  });
});
