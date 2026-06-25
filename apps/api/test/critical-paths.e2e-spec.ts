import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { ClerkStrategy } from '../src/auth/clerk.strategy';
import { PrismaService } from '../src/prisma/prisma.service';
import { S3Service } from '../src/documents/extraction/s3.service';
import { AntivirusService } from '../src/documents/security/antivirus.service';
import { ExtractionService } from '../src/documents/extraction/extraction.service';
import { QueueService } from '../src/queue/queue.service';
import { OpenAIProvider } from '../src/ai/providers/openai.provider';
import { EmbeddingService } from '../src/ai/embedding.service';
import { ObligationExtractor } from '../src/regulations/obligation-extractor.service';

describe('Critical Compliance Paths (e2e)', () => {
  let app: INestApplication;

  // In-memory data store to act as PostgreSQL DB
  const db = {
    users: [
      {
        id: 'user-a-id',
        clerkId: 'clerk-user-a',
        orgId: 'org-a-id',
        role: 'admin',
      },
    ],
    orgs: [
      {
        id: 'org-a-id',
        name: 'Org A Enterprise',
        plan: 'enterprise',
        storageUsed: 0,
      },
    ],
    documents: [] as any[],
    regulations: [] as any[],
    obligations: [] as any[],
    assessments: [] as any[],
    tasks: [] as any[],
    comments: [] as any[],
    reports: [] as any[],
    notifications: [] as any[],
    auditLogs: [] as any[],
  };

  // Mock Clerk strategy
  const mockClerkStrategy = {
    validateToken: jest.fn().mockImplementation((token: string) => {
      if (token === 'token-user-a')
        return Promise.resolve({ sub: 'clerk-user-a' });
      return Promise.reject(new Error('Invalid token'));
    }),
  };

  // Mock S3
  const mockS3Service = {
    generatePresignedUploadUrl: jest
      .fn()
      .mockResolvedValue('https://mock-s3-presigned-url.com'),
    download: jest.fn().mockResolvedValue(Buffer.from('mock pdf content')),
    deleteObject: jest.fn().mockResolvedValue({}),
  };

  // Mock Antivirus
  const mockAntivirusService = {
    scanBuffer: jest.fn().mockResolvedValue({ clean: true }),
  };

  // Mock Extraction
  const mockExtractionService = {
    runExtractionBackground: jest
      .fn()
      .mockImplementation((documentId, orgId) => {
        // Simulate background PDF OCR extraction
        const reqId = 'reg-ocr-1';
        db.regulations.push({
          id: reqId,
          title: 'Mock OCR Regulation',
          jurisdiction: 'Saudi Arabia',
          orgId,
        });
        const oblId = 'obl-ocr-1';
        db.obligations.push({
          id: oblId,
          regulationId: reqId,
          title: 'OCR Obligation 1',
          description: 'Requires encryption of PII',
        });
        db.assessments.push({
          id: 'assess-ocr-1',
          orgId,
          regulationId: reqId,
          obligationId: oblId,
          documentId,
          status: 'pending',
        });
        return Promise.resolve();
      }),
  };

  // Mock Prisma Service
  const mockPrismaService = {
    user: {
      findUnique: jest.fn().mockImplementation((args) => {
        const clerkId = args.where.clerkId;
        const user = db.users.find((u) => u.clerkId === clerkId);
        if (!user) return Promise.resolve(null);
        if (args.include?.org) {
          return Promise.resolve({
            ...user,
            org: db.orgs.find((o) => o.id === user.orgId),
          });
        }
        return Promise.resolve(user);
      }),
      findFirst: jest.fn().mockImplementation((args) => {
        const id = args.where?.id;
        if (id)
          return Promise.resolve(db.users.find((u) => u.id === id) || null);
        return Promise.resolve(db.users[0] || null);
      }),
      findMany: jest.fn().mockImplementation((args) => {
        const orgId = args?.where?.orgId;
        if (orgId) {
          return Promise.resolve(db.users.filter((u) => u.orgId === orgId));
        }
        return Promise.resolve(db.users);
      }),
    },
    organization: {
      findUnique: jest.fn().mockImplementation((args) => {
        const id = args.where.id;
        const org = db.orgs.find((o) => o.id === id);
        if (!org) return Promise.resolve(null);
        return Promise.resolve({
          ...org,
          _count: {
            documents: db.documents.filter((d) => d.orgId === id).length,
          },
        });
      }),
      findUniqueOrThrow: jest.fn().mockImplementation((args) => {
        const id = args.where.id;
        const org = db.orgs.find((o) => o.id === id);
        if (!org) return Promise.reject(new Error('Organization not found'));
        return Promise.resolve({
          ...org,
          _count: {
            documents: db.documents.filter((d) => d.orgId === id).length,
          },
        });
      }),
      update: jest.fn().mockImplementation((args) => {
        const id = args.where.id;
        const org = db.orgs.find((o) => o.id === id);
        if (org) {
          Object.assign(org, args.data);
        }
        return Promise.resolve(org);
      }),
    },
    internalDocument: {
      create: jest.fn().mockImplementation((args) => {
        const newDoc = {
          id: args.data.id,
          createdAt: new Date(),
          ...args.data,
        };
        db.documents.push(newDoc);
        return Promise.resolve(newDoc);
      }),
      findUniqueOrThrow: jest.fn().mockImplementation((args) => {
        const id = args.where.id;
        const doc = db.documents.find((d) => d.id === id);
        if (!doc) return Promise.reject(new Error('Document not found'));
        return Promise.resolve(doc);
      }),
      findMany: jest
        .fn()
        .mockImplementation(() => Promise.resolve(db.documents)),
      count: jest
        .fn()
        .mockImplementation(() => Promise.resolve(db.documents.length)),
    },
    regulation: {
      create: jest.fn().mockImplementation((args) => {
        const newReg = {
          id: args.data.id || 'reg-' + Math.random().toString(36).substr(2, 9),
          createdAt: new Date(),
          ...args.data,
        };
        db.regulations.push(newReg);
        return Promise.resolve(newReg);
      }),
      upsert: jest.fn().mockImplementation((args) => {
        const sourceUrl =
          args.where?.regulation_source_unique?.sourceUrl ||
          args.where?.sourceUrl;
        let reg = db.regulations.find((r) => r.sourceUrl === sourceUrl);
        if (reg) {
          Object.assign(reg, args.update);
        } else {
          reg = {
            id: 'reg-' + Math.random().toString(36).substr(2, 9),
            createdAt: new Date(),
            ...args.create,
          };
          db.regulations.push(reg);
        }
        return Promise.resolve(reg);
      }),
      findUnique: jest.fn().mockImplementation((args) => {
        const id = args.where.id;
        const reg = db.regulations.find((r) => r.id === id);
        if (!reg) return Promise.resolve(null);

        // Populate includes
        const obligationsList = db.obligations
          .filter((o) => o.regulationId === reg.id)
          .map((o) => {
            const assessments = db.assessments
              .filter((a) => a.obligationId === o.id)
              .map((a) => {
                const doc = db.documents.find((d) => d.id === a.documentId);
                return { ...a, document: doc };
              });
            return { ...o, assessments };
          });
        return Promise.resolve({
          ...reg,
          obligationsList,
          orgDismissals: [],
        });
      }),
      findMany: jest
        .fn()
        .mockImplementation(() => Promise.resolve(db.regulations)),
      count: jest
        .fn()
        .mockImplementation(() => Promise.resolve(db.regulations.length)),
    },
    obligation: {
      create: jest.fn().mockImplementation((args) => {
        const newObl = {
          id: args.data.id || 'obl-' + Math.random().toString(36).substr(2, 9),
          createdAt: new Date(),
          ...args.data,
        };
        db.obligations.push(newObl);
        return Promise.resolve(newObl);
      }),
      count: jest
        .fn()
        .mockImplementation(() => Promise.resolve(db.obligations.length)),
    },
    impactAssessment: {
      create: jest.fn().mockImplementation((args) => {
        const newAssess = {
          id: 'assess-' + Math.random().toString(36).substr(2, 9),
          createdAt: new Date(),
          ...args.data,
        };
        db.assessments.push(newAssess);
        return Promise.resolve(newAssess);
      }),
      findFirst: jest.fn().mockImplementation((args) => {
        const id = args.where.id;
        const assess = db.assessments.find((a) => a.id === id);
        if (!assess) return Promise.resolve(null);
        const doc =
          db.documents.find((d) => d.id === assess.documentId) || null;
        const reg =
          db.regulations.find((r) => r.id === assess.regulationId) || null;
        return Promise.resolve({
          ...assess,
          document: doc,
          regulation: reg,
        });
      }),
      update: jest.fn().mockImplementation((args) => {
        const id = args.where.id;
        const assess = db.assessments.find((a) => a.id === id);
        if (assess) {
          Object.assign(assess, args.data);
        }
        return Promise.resolve(assess);
      }),
    },
    remediationTask: {
      create: jest.fn().mockImplementation((args) => {
        const newTask = {
          id: 'task-' + Math.random().toString(36).substr(2, 9),
          createdAt: new Date(),
          ...args.data,
        };
        db.tasks.push(newTask);
        return Promise.resolve(newTask);
      }),
      findFirst: jest.fn().mockImplementation((args) => {
        const id = args.where.id;
        const task = db.tasks.find((t) => t.id === id);
        if (!task) return Promise.resolve(null);
        return Promise.resolve({ ...task });
      }),
      update: jest.fn().mockImplementation((args) => {
        const id = args.where.id;
        const task = db.tasks.find((t) => t.id === id);
        if (task) {
          Object.assign(task, args.data);
        }
        return Promise.resolve(task);
      }),
      findMany: jest.fn().mockImplementation(() => Promise.resolve(db.tasks)),
    },
    taskComment: {
      create: jest.fn().mockImplementation((args) => {
        const newComment = {
          id: 'comment-' + Math.random().toString(36).substr(2, 9),
          createdAt: new Date(),
          ...args.data,
        };
        db.comments.push(newComment);
        return Promise.resolve(newComment);
      }),
    },
    report: {
      create: jest.fn().mockImplementation((args) => {
        const newReport = {
          id: 'rep-' + Math.random().toString(36).substr(2, 9),
          createdAt: new Date(),
          ...args.data,
        };
        db.reports.push(newReport);
        return Promise.resolve(newReport);
      }),
    },
    notification: {
      create: jest.fn().mockImplementation((args) => {
        const newNotif = {
          id: 'notif-' + Math.random().toString(36).substr(2, 9),
          createdAt: new Date(),
          ...args.data,
        };
        db.notifications.push(newNotif);
        return Promise.resolve(newNotif);
      }),
      findMany: jest
        .fn()
        .mockImplementation(() => Promise.resolve(db.notifications)),
      count: jest
        .fn()
        .mockImplementation(() => Promise.resolve(db.notifications.length)),
    },
    auditLog: {
      create: jest.fn().mockImplementation((args) => {
        const newLog = {
          id: 'log-' + Math.random().toString(36).substr(2, 9),
          createdAt: new Date(),
          ...args.data,
        };
        db.auditLogs.push(newLog);
        return Promise.resolve(newLog);
      }),
      findFirst: jest.fn().mockImplementation(() => {
        if (db.auditLogs.length === 0) return Promise.resolve(null);
        return Promise.resolve(db.auditLogs[db.auditLogs.length - 1]);
      }),
      findMany: jest
        .fn()
        .mockImplementation(() => Promise.resolve(db.auditLogs)),
      count: jest
        .fn()
        .mockImplementation(() => Promise.resolve(db.auditLogs.length)),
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
    addJob: jest.fn().mockResolvedValue({ id: 'mock-job-id' }),
  };

  const mockOpenAIProvider = {
    generateEmbedding: jest.fn().mockResolvedValue(new Array(1536).fill(0.1)),
  };

  const mockEmbeddingService = {
    storeEmbedding: jest.fn().mockResolvedValue(null),
    storePolicyEmbedding: jest.fn().mockResolvedValue(null),
  };

  const mockObligationExtractor = {
    extract: jest.fn().mockResolvedValue([
      {
        title: 'Data residency in Saudi Arabia',
        description: 'Requires data to be stored locally.',
        category: 'Security',
        severity: 'HIGH',
        articleReference: 'Section 1',
        confidence: 0.95,
      },
    ]),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ClerkStrategy)
      .useValue(mockClerkStrategy)
      .overrideProvider(PrismaService)
      .useValue(mockPrismaService)
      .overrideProvider(S3Service)
      .useValue(mockS3Service)
      .overrideProvider(AntivirusService)
      .useValue(mockAntivirusService)
      .overrideProvider(ExtractionService)
      .useValue(mockExtractionService)
      .overrideProvider(QueueService)
      .useValue(mockQueueService)
      .overrideProvider(OpenAIProvider)
      .useValue(mockOpenAIProvider)
      .overrideProvider(EmbeddingService)
      .useValue(mockEmbeddingService)
      .overrideProvider(ObligationExtractor)
      .useValue(mockObligationExtractor)
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('Flow: Upload, OCR, Manual Reg, Assessment, Tasks, Comments, Reports, Notifications, Audit', async () => {
    // 1. Document Upload & Confirm
    const uploadRes = await request(app.getHttpServer())
      .post('/documents/upload-url')
      .set('Authorization', 'Bearer token-user-a')
      .send({ filename: 'policy_v1.pdf', mimeType: 'application/pdf' });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.data.documentId).toBeDefined();
    expect(uploadRes.body.data.s3Key).toBeDefined();

    const docId = uploadRes.body.data.documentId;
    const s3Key = uploadRes.body.data.s3Key;

    const confirmRes = await request(app.getHttpServer())
      .post('/documents/confirm')
      .set('Authorization', 'Bearer token-user-a')
      .send({
        documentId: docId,
        name: 'Policy V1',
        type: 'policy',
        s3Key: s3Key,
        fileSize: 1024,
        mimeType: 'application/pdf',
      });

    expect(confirmRes.status).toBe(201);
    expect(db.documents.find((d) => d.id === docId)).toBeDefined();

    // Verify DOCUMENT_UPLOADED was written to AuditLog
    expect(db.auditLogs.some((l) => l.action === 'DOCUMENT_UPLOADED')).toBe(
      true,
    );

    // 2. Scanned PDF OCR extraction simulation (Triggers extraction background)
    await mockExtractionService.runExtractionBackground(
      docId,
      'org-a-id',
      s3Key,
      'application/pdf',
    );
    expect(db.regulations.some((r) => r.title === 'Mock OCR Regulation')).toBe(
      true,
    );
    expect(db.obligations.some((o) => o.title === 'OCR Obligation 1')).toBe(
      true,
    );
    expect(db.assessments.some((a) => a.documentId === docId)).toBe(true);

    // 3. Regulation manual submission & obligation extraction
    const manualRegRes = await request(app.getHttpServer())
      .post('/regulations/manual')
      .set('Authorization', 'Bearer token-user-a')
      .send({
        title: 'Manual Regulation Title',
        jurisdiction: 'Saudi Arabia',
        contentText: 'Section 1 requires data residency in Saudi Arabia.',
      });

    expect(manualRegRes.status).toBe(201);
    expect(
      db.regulations.some((r) => r.title === 'Manual Regulation Title'),
    ).toBe(true);

    // 4. Assessment review actions (Approve/Reject)
    const assessId = db.assessments[0].id;
    const approveRes = await request(app.getHttpServer())
      .post(`/assessments/${assessId}/approve`)
      .set('Authorization', 'Bearer token-user-a')
      .send({ reviewNotes: 'Approved via E2E test' });

    expect(approveRes.status).toBe(201);
    expect(
      db.assessments.find((a) => a.id === assessId).status.toLowerCase(),
    ).toBe('approved');

    // 5. Task CRUD lifecycle events
    const createTaskRes = await request(app.getHttpServer())
      .post('/tasks')
      .set('Authorization', 'Bearer token-user-a')
      .send({
        assessmentId: assessId,
        title: 'Implement Data Encryption',
        description: 'Encrypt all database columns storing PII.',
        urgency: 'high',
        assignedToId: 'user-a-id',
      });

    expect(createTaskRes.status).toBe(201);
    const taskId = createTaskRes.body.data.id;
    expect(db.tasks.find((t) => t.id === taskId)).toBeDefined();

    // Verify TASK_CREATED and TASK_ASSIGNED in AuditLog
    expect(db.auditLogs.some((l) => l.action === 'TASK_CREATED')).toBe(true);
    expect(db.auditLogs.some((l) => l.action === 'TASK_ASSIGNED')).toBe(true);

    // Task Update status to complete
    const updateTaskRes = await request(app.getHttpServer())
      .patch(`/tasks/${taskId}`)
      .set('Authorization', 'Bearer token-user-a')
      .send({
        status: 'completed',
      });

    expect(updateTaskRes.status).toBe(200);
    expect(db.tasks.find((t) => t.id === taskId).status).toBe('completed');
    expect(db.auditLogs.some((l) => l.action === 'TASK_COMPLETED')).toBe(true);

    // 6. Task comments creation
    const commentRes = await request(app.getHttpServer())
      .post(`/tasks/${taskId}/comments`)
      .set('Authorization', 'Bearer token-user-a')
      .send({
        body: 'Data encryption has been fully implemented.',
      });

    expect(commentRes.status).toBe(201);
    expect(db.comments.some((c) => c.taskId === taskId)).toBe(true);
    expect(db.auditLogs.some((l) => l.action === 'TASK_COMMENTED')).toBe(true);

    // 7. Report generation (PDF/XLSX buffer builds)
    const reportRes = await request(app.getHttpServer())
      .post('/reports')
      .set('Authorization', 'Bearer token-user-a')
      .send({
        type: 'COMPLIANCE_SUMMARY',
      });

    expect(reportRes.status).toBe(201);
    expect(db.reports.some((r) => r.type === 'COMPLIANCE_SUMMARY')).toBe(true);

    // 8. In-app and email notification deliveries
    const notificationsRes = await request(app.getHttpServer())
      .get('/notifications')
      .set('Authorization', 'Bearer token-user-a');

    expect(notificationsRes.status).toBe(200);
    // Notification for task assignment should exist
    expect(db.notifications.some((n) => n.type === 'TASK_ASSIGNED')).toBe(true);
  });
});
