import { Test, TestingModule } from '@nestjs/testing';
import { WebhooksController } from './webhooks.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { BadRequestException } from '@nestjs/common';

let mockVerifyError: any = null;

jest.mock('svix', () => {
  return {
    Webhook: jest.fn().mockImplementation(() => {
      return {
        verify: (payload: string) => {
          if (mockVerifyError) {
            throw mockVerifyError;
          }
          return JSON.parse(payload);
        },
      };
    }),
  };
});

describe('WebhooksController', () => {
  let controller: WebhooksController;

  const mockWebhookFindUnique = jest.fn();
  const mockWebhookCreate = jest.fn();
  const mockOrgUpsert = jest.fn();
  const mockOrgFindUnique = jest.fn();
  const mockOrgCreate = jest.fn();
  const mockSubUpsert = jest.fn();
  const mockSubCreate = jest.fn();
  const mockUserUpsert = jest.fn();
  const mockUserUpdateMany = jest.fn();
  const mockMembershipUpsert = jest.fn();

  const mockPrisma = {
    webhookEvent: {
      findUnique: mockWebhookFindUnique,
      create: mockWebhookCreate,
    },
    organization: {
      upsert: mockOrgUpsert,
      findUnique: mockOrgFindUnique,
      create: mockOrgCreate,
    },
    subscription: {
      upsert: mockSubUpsert,
      create: mockSubCreate,
    },
    user: {
      upsert: mockUserUpsert,
      updateMany: mockUserUpdateMany,
    },
    membership: {
      upsert: mockMembershipUpsert,
    },
  };

  const mockAuditLog = jest.fn();
  const mockAudit = {
    log: mockAuditLog,
  };

  beforeEach(async () => {
    process.env.CLERK_WEBHOOK_SECRET = 'test-secret';
    const module: TestingModule = await Test.createTestingModule({
      controllers: [WebhooksController],
      providers: [
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAudit },
      ],
    }).compile();

    controller = module.get<WebhooksController>(WebhooksController);
  });

  afterEach(() => {
    jest.clearAllMocks();
    mockVerifyError = null;
  });

  it('should throw BadRequestException if secret is not configured', async () => {
    delete process.env.CLERK_WEBHOOK_SECRET;
    const req = { body: {} };
    await expect(
      controller.handleClerkWebhook(req, 'id', 'ts', 'sig'),
    ).rejects.toThrow(BadRequestException);
  });

  it('should throw BadRequestException if headers are missing', async () => {
    const req = { body: {} };
    await expect(
      controller.handleClerkWebhook(req, '', '', ''),
    ).rejects.toThrow(BadRequestException);
  });

  it('should throw BadRequestException if verification fails', async () => {
    const req = { body: {} };
    mockVerifyError = new Error('invalid signature');

    await expect(
      controller.handleClerkWebhook(req, 'id', 'ts', 'sig'),
    ).rejects.toThrow(BadRequestException);
  });

  it('should return already_processed if webhook id was handled previously', async () => {
    const payload = {
      type: 'organization.created',
      data: { id: 'org_id', name: 'Org' },
    };
    const req = { body: payload };
    mockWebhookFindUnique.mockResolvedValue({ id: 'id-1' });

    const result = await controller.handleClerkWebhook(
      req,
      'id-1',
      'ts',
      'sig',
    );

    expect(result).toEqual({ status: 'already_processed' });
    expect(mockWebhookFindUnique).toHaveBeenCalledWith({
      where: { id: 'id-1' },
    });
  });

  it('should handle organization.created event', async () => {
    const payload = {
      type: 'organization.created',
      data: { id: 'org_id', name: 'Org Name' },
    };
    const req = { body: payload };
    mockWebhookFindUnique.mockResolvedValue(null);
    mockOrgUpsert.mockResolvedValue({ id: 'db-org-1' });
    mockSubUpsert.mockResolvedValue({});
    mockWebhookCreate.mockResolvedValue({});

    const result = await controller.handleClerkWebhook(
      req,
      'id-1',
      'ts',
      'sig',
    );

    expect(result).toEqual({ received: true });
    expect(mockOrgUpsert).toHaveBeenCalledWith({
      where: { clerkOrgId: 'org_id' },
      update: { name: 'Org Name' },
      create: {
        clerkOrgId: 'org_id',
        name: 'Org Name',
        plan: 'free',
        jurisdictions: [],
      },
    });
    expect(mockSubUpsert).toHaveBeenCalled();
    expect(mockAuditLog).toHaveBeenCalledWith({
      orgId: 'db-org-1',
      action: 'ORGANIZATION_SYNCED',
      entityType: 'Organization',
      entityId: 'db-org-1',
      metadata: { clerkOrgId: 'org_id', name: 'Org Name' },
    });
  });

  it('should handle user.created event and create personal workspace', async () => {
    const payload = {
      type: 'user.created',
      data: {
        id: 'clerk-user-1',
        first_name: 'John',
        last_name: 'Doe',
        email_addresses: [{ email_address: 'john@test.com' }],
      },
    };
    const req = { body: payload };
    mockWebhookFindUnique.mockResolvedValue(null);
    mockOrgFindUnique.mockResolvedValue(null);
    mockOrgCreate.mockResolvedValue({ id: 'personal-org-1' });
    mockSubCreate.mockResolvedValue({});
    mockUserUpsert.mockResolvedValue({ id: 'db-user-1' });
    mockMembershipUpsert.mockResolvedValue({});

    const result = await controller.handleClerkWebhook(
      req,
      'id-1',
      'ts',
      'sig',
    );

    expect(result).toEqual({ received: true });
    expect(mockOrgFindUnique).toHaveBeenCalledWith({
      where: { clerkOrgId: 'personal-clerk-user-1' },
    });
    expect(mockOrgCreate).toHaveBeenCalledWith({
      data: {
        clerkOrgId: 'personal-clerk-user-1',
        name: "John Doe's Workspace",
        plan: 'free',
      },
    });
    expect(mockUserUpsert).toHaveBeenCalledWith({
      where: { clerkId: 'clerk-user-1' },
      update: { email: 'john@test.com', name: 'John Doe' },
      create: {
        clerkId: 'clerk-user-1',
        email: 'john@test.com',
        name: 'John Doe',
        role: 'member',
        orgId: 'personal-org-1',
      },
    });
  });

  it('should handle user.updated event', async () => {
    const payload = {
      type: 'user.updated',
      data: {
        id: 'clerk-user-1',
        first_name: 'Jane',
        last_name: 'Doe',
        email_addresses: [{ email_address: 'jane@test.com' }],
      },
    };
    const req = { body: payload };
    mockWebhookFindUnique.mockResolvedValue(null);
    mockUserUpdateMany.mockResolvedValue({});

    const result = await controller.handleClerkWebhook(
      req,
      'id-1',
      'ts',
      'sig',
    );

    expect(result).toEqual({ received: true });
    expect(mockUserUpdateMany).toHaveBeenCalledWith({
      where: { clerkId: 'clerk-user-1' },
      data: { email: 'jane@test.com', name: 'Jane Doe' },
    });
  });

  it('should handle organizationMembership.created event', async () => {
    const payload = {
      type: 'organizationMembership.created',
      data: {
        organization: { id: 'clerk-org-1', name: 'Shared Org' },
        public_user_data: {
          user_id: 'clerk-user-1',
          identifier: 'user@shared.com',
          first_name: 'Alex',
          last_name: 'Smith',
        },
        role: 'org:admin',
      },
    };
    const req = { body: payload };
    mockWebhookFindUnique.mockResolvedValue(null);
    mockOrgFindUnique.mockResolvedValue(null);
    mockOrgCreate.mockResolvedValue({ id: 'db-org-1' });
    mockSubCreate.mockResolvedValue({});
    mockUserUpsert.mockResolvedValue({ id: 'db-user-1' });
    mockMembershipUpsert.mockResolvedValue({});

    const result = await controller.handleClerkWebhook(
      req,
      'id-1',
      'ts',
      'sig',
    );

    expect(result).toEqual({ received: true });
    expect(mockUserUpsert).toHaveBeenCalledWith({
      where: { clerkId: 'clerk-user-1' },
      update: { orgId: 'db-org-1', role: 'admin' },
      create: {
        clerkId: 'clerk-user-1',
        email: 'user@shared.com',
        name: 'Alex Smith',
        role: 'admin',
        orgId: 'db-org-1',
      },
    });
    expect(mockAuditLog).toHaveBeenCalledWith({
      orgId: 'db-org-1',
      userId: 'db-user-1',
      action: 'MEMBER_ROLE_UPDATED',
      entityType: 'User',
      entityId: 'db-user-1',
      metadata: { clerkUserId: 'clerk-user-1', role: 'admin' },
    });
  });
});
