import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { ClerkStrategy } from '../src/auth/clerk.strategy';
import { PrismaService } from '../src/prisma/prisma.service';
import { QueueService } from '../src/queue/queue.service';

describe('Security Controls (e2e)', () => {
  let app: INestApplication;

  // Mock data representing database state
  const mockUsers = {
    'clerk-user-a': {
      id: 'user-a-id',
      clerkId: 'clerk-user-a',
      orgId: 'org-a-id',
      role: 'member',
    },
    'clerk-user-b': {
      id: 'user-b-id',
      clerkId: 'clerk-user-b',
      orgId: 'org-b-id',
      role: 'member',
    },
    'clerk-admin-a': {
      id: 'user-admin-a-id',
      clerkId: 'clerk-admin-a',
      orgId: 'org-a-id',
      role: 'admin',
    },
    'clerk-pro-a': {
      id: 'user-pro-a-id',
      clerkId: 'clerk-pro-a',
      orgId: 'org-a-pro-id',
      role: 'member',
    },
    'clerk-admin-pro-a': {
      id: 'user-admin-pro-a-id',
      clerkId: 'clerk-admin-pro-a',
      orgId: 'org-a-pro-id',
      role: 'admin',
    },
  };

  const mockOrgs = {
    'org-a-id': { id: 'org-a-id', name: 'Org A Free', plan: 'free' },
    'org-b-id': { id: 'org-b-id', name: 'Org B Free', plan: 'free' },
    'org-a-pro-id': { id: 'org-a-pro-id', name: 'Org A Pro', plan: 'pro' },
  };

  // Mock Clerk strategy
  const mockClerkStrategy = {
    validateToken: jest.fn().mockImplementation((token: string) => {
      if (token === 'token-user-a')
        return Promise.resolve({ sub: 'clerk-user-a' });
      if (token === 'token-user-b')
        return Promise.resolve({ sub: 'clerk-user-b' });
      if (token === 'token-admin-a')
        return Promise.resolve({ sub: 'clerk-admin-a' });
      if (token === 'token-pro-a')
        return Promise.resolve({ sub: 'clerk-pro-a' });
      if (token === 'token-admin-pro-a')
        return Promise.resolve({ sub: 'clerk-admin-pro-a' });
      return Promise.reject(new Error('Invalid token'));
    }),
  };

  // Mock Prisma Service
  const mockPrismaService = {
    user: {
      findUnique: jest.fn().mockImplementation((args) => {
        const clerkId = args.where.clerkId;
        const user = mockUsers[clerkId];
        if (!user) return Promise.resolve(null);

        if (args.include?.org) {
          return Promise.resolve({ ...user, org: mockOrgs[user.orgId] });
        }
        return Promise.resolve(user);
      }),
      findFirst: jest.fn().mockImplementation((args) => {
        const id = args.where?.id;
        if (id) {
          const user = Object.values(mockUsers).find((u) => u.id === id);
          return Promise.resolve(user || null);
        }
        return Promise.resolve(Object.values(mockUsers)[0] || null);
      }),
      findMany: jest.fn().mockImplementation((args) => {
        const orgId = args?.where?.orgId;
        if (orgId) {
          return Promise.resolve(
            Object.values(mockUsers).filter((u) => u.orgId === orgId),
          );
        }
        return Promise.resolve(Object.values(mockUsers));
      }),
    },
    organization: {
      findUnique: jest.fn().mockImplementation((args) => {
        const id = args.where.id;
        return Promise.resolve(mockOrgs[id] || null);
      }),
      findUniqueOrThrow: jest.fn().mockImplementation((args) => {
        const id = args.where.id;
        const org = mockOrgs[id];
        if (!org) return Promise.reject(new Error('Organization not found'));
        return Promise.resolve(org);
      }),
    },
    remediationTask: {
      findFirst: jest.fn().mockImplementation((args) => {
        const id = args.where.id;
        const orgId = args.where.assessment?.orgId;

        // Let's assume task-a-id belongs to org-a-id
        if (id === 'task-a-id' && orgId === 'org-a-id') {
          return Promise.resolve({
            id: 'task-a-id',
            title: 'Task A',
            description: 'Remediate Org A findings',
            assessmentId: 'assess-a-id',
            assignedToId: null,
            status: 'pending',
            assessment: { orgId: 'org-a-id' },
          });
        }
        return Promise.resolve(null);
      }),
      findMany: jest.fn().mockReturnValue([]),
    },
    auditLog: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockReturnValue([]),
      count: jest.fn().mockReturnValue(0),
    },
    usageMetric: {
      create: jest.fn().mockResolvedValue({}),
      upsert: jest.fn().mockResolvedValue({}),
    },
    $executeRawUnsafe: jest.fn().mockResolvedValue([]),
  };

  const mockQueueService = {
    getRedisConnectionOptions: () => null,
    registerHandler: jest.fn(),
    getDlqJobs: jest.fn().mockResolvedValue([]),
    replayJob: jest.fn().mockResolvedValue({ success: true }),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ClerkStrategy)
      .useValue(mockClerkStrategy)
      .overrideProvider(PrismaService)
      .useValue(mockPrismaService)
      .overrideProvider(QueueService)
      .useValue(mockQueueService)
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Tenant Isolation', () => {
    it('should allow Org A user to retrieve task belonging to Org A', async () => {
      const response = await request(app.getHttpServer())
        .get('/tasks/task-a-id')
        .set('Authorization', 'Bearer token-user-a');

      expect(response.status).toBe(200);
      expect(response.body.data.id).toBe('task-a-id');
    });

    it('should NOT allow Org B user to retrieve task belonging to Org A (returns 404)', async () => {
      const response = await request(app.getHttpServer())
        .get('/tasks/task-a-id')
        .set('Authorization', 'Bearer token-user-b');

      expect(response.status).toBe(404);
    });
  });

  describe('RBAC Enforcement', () => {
    it('should block non-admin users from accessing DLQ endpoint', async () => {
      const response = await request(app.getHttpServer())
        .get('/queue/dlq')
        .set('Authorization', 'Bearer token-user-a');

      expect(response.status).toBe(403);
      expect(response.body.message).toContain(
        'Only administrators can access the queue DLQ',
      );
    });

    it('should allow admin users to access DLQ endpoint', async () => {
      // Mock dlq jobs response
      const queueService = app.get(
        require('../src/queue/queue.service').QueueService,
      );
      jest.spyOn(queueService, 'getDlqJobs').mockResolvedValue([]);

      const response = await request(app.getHttpServer())
        .get('/queue/dlq')
        .set('Authorization', 'Bearer token-admin-a');

      expect(response.status).toBe(200);
    });
  });

  describe('Plan/Authorization Scoping', () => {
    it('should block Free plan organizations from accessing audit logs even if admin (requires Enterprise)', async () => {
      const response = await request(app.getHttpServer())
        .get('/audit')
        .set('Authorization', 'Bearer token-admin-a'); // org-a-id is Free

      expect(response.status).toBe(403);
      expect(response.body.message).toContain(
        'Security Audit Log is only available on Enterprise plans',
      );
    });

    it('should block Pro plan organizations from accessing audit logs even if admin (requires Enterprise)', async () => {
      const response = await request(app.getHttpServer())
        .get('/audit')
        .set('Authorization', 'Bearer token-admin-pro-a'); // org-a-pro-id is Pro

      expect(response.status).toBe(403);
      expect(response.body.message).toContain(
        'Security Audit Log is only available on Enterprise plans',
      );
    });

    it('should allow Enterprise plan administrators to access audit logs', async () => {
      // Elevate org-a-id to enterprise
      mockOrgs['org-a-id'].plan = 'enterprise';

      const response = await request(app.getHttpServer())
        .get('/audit')
        .set('Authorization', 'Bearer token-admin-a');

      expect(response.status).toBe(200);

      // Reset plan
      mockOrgs['org-a-id'].plan = 'free';
    });
  });
});
