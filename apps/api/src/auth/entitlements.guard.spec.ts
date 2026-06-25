import { Test, TestingModule } from '@nestjs/testing';
import { EntitlementsGuard } from './entitlements.guard';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';

describe('EntitlementsGuard', () => {
  let guard: EntitlementsGuard;

  const mockGetAllAndOverride = jest.fn();
  const mockReflector = {
    getAllAndOverride: mockGetAllAndOverride,
  };

  const mockOrgFindUnique = jest.fn();
  const mockPrisma = {
    organization: {
      findUnique: mockOrgFindUnique,
    },
  };

  const getRequestSpy = jest.fn();
  const mockContext = {
    getHandler: jest.fn(),
    getClass: jest.fn(),
    switchToHttp: () => ({
      getRequest: getRequestSpy,
    }),
  } as unknown as ExecutionContext;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EntitlementsGuard,
        { provide: Reflector, useValue: mockReflector },
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    guard = module.get<EntitlementsGuard>(EntitlementsGuard);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should allow activation if no entitlements are required', async () => {
    mockGetAllAndOverride.mockReturnValue(null);

    const result = await guard.canActivate(mockContext);

    expect(result).toBe(true);
  });

  it('should allow activation if required entitlements list is empty', async () => {
    mockGetAllAndOverride.mockReturnValue([]);

    const result = await guard.canActivate(mockContext);

    expect(result).toBe(true);
  });

  it('should throw ForbiddenException if organization context is missing from request', async () => {
    mockGetAllAndOverride.mockReturnValue(['ocr']);
    getRequestSpy.mockReturnValue({}); // no orgId

    await expect(guard.canActivate(mockContext)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should throw ForbiddenException if organization not found in DB', async () => {
    mockGetAllAndOverride.mockReturnValue(['ocr']);
    getRequestSpy.mockReturnValue({ orgId: 'org-id' });
    mockOrgFindUnique.mockResolvedValue(null);

    await expect(guard.canActivate(mockContext)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should allow activation if organization has eligible plan for ocr (pro/enterprise)', async () => {
    mockGetAllAndOverride.mockReturnValue(['ocr']);
    getRequestSpy.mockReturnValue({ orgId: 'org-id' });
    mockOrgFindUnique.mockResolvedValue({ id: 'org-id', plan: 'pro' });

    const result = await guard.canActivate(mockContext);

    expect(result).toBe(true);
  });

  it('should throw ForbiddenException if organization does not have eligible plan for ocr', async () => {
    mockGetAllAndOverride.mockReturnValue(['ocr']);
    getRequestSpy.mockReturnValue({ orgId: 'org-id' });
    mockOrgFindUnique.mockResolvedValue({ id: 'org-id', plan: 'free' });

    await expect(guard.canActivate(mockContext)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should allow activation for audit_logs if plan is enterprise', async () => {
    mockGetAllAndOverride.mockReturnValue(['audit_logs']);
    getRequestSpy.mockReturnValue({ orgId: 'org-id' });
    mockOrgFindUnique.mockResolvedValue({ id: 'org-id', plan: 'enterprise' });

    const result = await guard.canActivate(mockContext);

    expect(result).toBe(true);
  });

  it('should throw ForbiddenException for audit_logs if plan is not enterprise', async () => {
    mockGetAllAndOverride.mockReturnValue(['audit_logs']);
    getRequestSpy.mockReturnValue({ orgId: 'org-id' });
    mockOrgFindUnique.mockResolvedValue({ id: 'org-id', plan: 'pro' });

    await expect(guard.canActivate(mockContext)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should allow activation for team_management on pro/enterprise', async () => {
    mockGetAllAndOverride.mockReturnValue(['team_management']);
    getRequestSpy.mockReturnValue({ orgId: 'org-id' });
    mockOrgFindUnique.mockResolvedValue({ id: 'org-id', plan: 'enterprise' });

    const result = await guard.canActivate(mockContext);

    expect(result).toBe(true);
  });

  it('should throw ForbiddenException for team_management if not pro/enterprise', async () => {
    mockGetAllAndOverride.mockReturnValue(['team_management']);
    getRequestSpy.mockReturnValue({ orgId: 'org-id' });
    mockOrgFindUnique.mockResolvedValue({ id: 'org-id', plan: 'free' });

    await expect(guard.canActivate(mockContext)).rejects.toThrow(
      ForbiddenException,
    );
  });
});
