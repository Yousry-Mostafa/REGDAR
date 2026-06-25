import { Test, TestingModule } from '@nestjs/testing';
import { AuthGuard } from './auth.guard';
import { ClerkStrategy } from './clerk.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';

describe('AuthGuard', () => {
  let guard: AuthGuard;

  const mockValidateToken = jest.fn();
  const mockClerkStrategy = {
    validateToken: mockValidateToken,
  };

  const mockFindUnique = jest.fn();
  const mockExecuteRawUnsafe = jest.fn();
  const mockPrisma = {
    user: {
      findUnique: mockFindUnique,
    },
    $executeRawUnsafe: mockExecuteRawUnsafe,
  };

  const getRequestSpy = jest.fn();
  const mockContext = {
    switchToHttp: () => ({
      getRequest: getRequestSpy,
    }),
  } as unknown as ExecutionContext;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthGuard,
        { provide: ClerkStrategy, useValue: mockClerkStrategy },
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    guard = module.get<AuthGuard>(AuthGuard);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should throw UnauthorizedException if authorization header is missing', async () => {
    getRequestSpy.mockReturnValue({ headers: {} });

    await expect(guard.canActivate(mockContext)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should throw UnauthorizedException if authorization header does not start with Bearer', async () => {
    getRequestSpy.mockReturnValue({
      headers: { authorization: 'Basic xyz' },
    });

    await expect(guard.canActivate(mockContext)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should validate token, load user from DB, and execute RLS set_config', async () => {
    const mockRequest: any = {
      headers: { authorization: 'Bearer some-token' },
    };
    getRequestSpy.mockReturnValue(mockRequest);

    mockValidateToken.mockResolvedValue({ sub: 'clerk-user-id' });
    const dbUser = { id: 'db-user-id', orgId: 'org-id', name: 'Test' };
    mockFindUnique.mockResolvedValue(dbUser);
    mockExecuteRawUnsafe.mockResolvedValue(null);

    const result = await guard.canActivate(mockContext);

    expect(result).toBe(true);
    expect(mockValidateToken).toHaveBeenCalledWith('some-token');
    expect(mockFindUnique).toHaveBeenCalledWith({
      where: { clerkId: 'clerk-user-id' },
      include: { org: true },
    });
    expect(mockRequest.userId).toBe('db-user-id');
    expect(mockRequest.orgId).toBe('org-id');
    expect(mockRequest.user).toBe(dbUser);
    expect(mockExecuteRawUnsafe).toHaveBeenCalledWith(
      `SELECT set_config('app.current_org_id', $1, false)`,
      'org-id',
    );
  });

  it('should bypass token validation if user is already attached to request', async () => {
    const dbUser = { id: 'db-user-id', orgId: 'org-id', name: 'Test' };
    const mockRequest: any = {
      headers: { authorization: 'Bearer some-token' },
      user: dbUser,
    };
    getRequestSpy.mockReturnValue(mockRequest);
    mockExecuteRawUnsafe.mockResolvedValue(null);

    const result = await guard.canActivate(mockContext);

    expect(result).toBe(true);
    expect(mockValidateToken).not.toHaveBeenCalled();
    expect(mockFindUnique).not.toHaveBeenCalled();
    expect(mockExecuteRawUnsafe).toHaveBeenCalledWith(
      `SELECT set_config('app.current_org_id', $1, false)`,
      'org-id',
    );
  });

  it('should throw UnauthorizedException if clerk subject claim is missing', async () => {
    const mockRequest: any = {
      headers: { authorization: 'Bearer some-token' },
    };
    getRequestSpy.mockReturnValue(mockRequest);
    mockValidateToken.mockResolvedValue({});

    await expect(guard.canActivate(mockContext)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should throw UnauthorizedException if user not found in DB', async () => {
    const mockRequest: any = {
      headers: { authorization: 'Bearer some-token' },
    };
    getRequestSpy.mockReturnValue(mockRequest);
    mockValidateToken.mockResolvedValue({ sub: 'clerk-user-id' });
    mockFindUnique.mockResolvedValue(null);

    await expect(guard.canActivate(mockContext)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
