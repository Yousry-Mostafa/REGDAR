import { Test, TestingModule } from '@nestjs/testing';
import { StatsService } from './stats.service';
import { PrismaService } from '../prisma/prisma.service';

describe('StatsService', () => {
  let service: StatsService;

  const mockOrg = {
    id: 'org-1',
    name: 'Test Org',
    plan: 'pro',
    storageUsed: 1024,
    jurisdictions: ['US', 'EU'],
  };

  const mockPrisma = {
    organization: {
      findUnique: jest.fn().mockResolvedValue(mockOrg),
    },
    internalDocument: {
      count: jest.fn().mockResolvedValue(10),
    },
    impactAssessment: {
      count: jest.fn(),
    },
    remediationTask: {
      count: jest.fn().mockResolvedValue(5),
      findMany: jest.fn().mockResolvedValue([]),
    },
    auditLog: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    regulationChange: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    report: {
      count: jest.fn().mockResolvedValue(0),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StatsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<StatsService>(StatsService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('getDashboardStats', () => {
    it('should return dashboard stats with computed compliance score', async () => {
      // totalAssessments=20, pendingAssessments=4, approvedAssessments=16
      mockPrisma.impactAssessment.count
        .mockResolvedValueOnce(20)
        .mockResolvedValueOnce(4)
        .mockResolvedValueOnce(16);

      const result = await service.getDashboardStats('org-1');

      expect(result.storageUsed).toBe(1024);
      expect(result.documentCount).toBe(10);
      expect(result.totalAssessments).toBe(20);
      expect(result.pendingAssessments).toBe(4);
      expect(result.approvedAssessments).toBe(16);
      expect(result.openTasks).toBe(5);
      // complianceScore = ((20 - 4) / 20) * 100 = 80
      expect(result.complianceScore).toBe(80);
      expect(result.plan).toBe('pro');
      expect(result.jurisdictions).toEqual(['US', 'EU']);
    });

    it('should return 100% compliance score when no assessments exist', async () => {
      mockPrisma.impactAssessment.count
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0);

      const result = await service.getDashboardStats('org-1');
      expect(result.complianceScore).toBe(100);
    });

    it('should handle null org gracefully with defaults', async () => {
      mockPrisma.organization.findUnique.mockResolvedValueOnce(null);
      mockPrisma.impactAssessment.count
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0);

      const result = await service.getDashboardStats('org-1');
      expect(result.plan).toBe('free');
      expect(result.storageUsed).toBe(0);
      expect(result.jurisdictions).toEqual([]);
    });
  });

  describe('getExecutiveStats', () => {
    beforeEach(() => {
      // Set up counts for getDashboardStats within getExecutiveStats
      mockPrisma.impactAssessment.count
        .mockResolvedValueOnce(10) // totalAssessments
        .mockResolvedValueOnce(2) // pendingAssessments
        .mockResolvedValueOnce(8) // approvedAssessments (in dashboard)
        .mockResolvedValueOnce(1); // rejectedAssessments (in executive)
      mockPrisma.report.count
        .mockResolvedValueOnce(5) // total reports
        .mockResolvedValueOnce(1); // failed reports
    });

    it('should return executive stats with SLA breaches and escalations', async () => {
      const now = new Date();
      const threeDaysAgo = new Date(
        now.getTime() - 3 * 24 * 60 * 60 * 1000 - 1000,
      );
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      mockPrisma.remediationTask.findMany.mockResolvedValue([
        // Overdue task (not completed, past due)
        {
          id: 't1',
          status: 'pending',
          urgency: 'critical',
          dueDate: yesterday,
          completedAt: null,
        },
        // Escalation (not completed, past due > 3 days ago)
        {
          id: 't2',
          status: 'in_progress',
          urgency: 'high',
          dueDate: threeDaysAgo,
          completedAt: null,
        },
        // Completed late
        {
          id: 't3',
          status: 'completed',
          urgency: 'medium',
          dueDate: yesterday,
          completedAt: now,
        },
        // Normal open task
        {
          id: 't4',
          status: 'pending',
          urgency: 'low',
          dueDate: tomorrow,
          completedAt: null,
        },
      ]);

      const result = await service.getExecutiveStats('org-1');

      // t1 and t2 are overdue → slaBreaches includes t2(overdue) + t3(completed late)
      expect(result.slaBreaches).toBeGreaterThanOrEqual(1);
      // t2 is escalated (past due by > 3 days)
      expect(result.escalations).toBeGreaterThanOrEqual(1);
      // t1 is critical and not completed
      expect(result.criticalTasks).toBeGreaterThanOrEqual(1);
      expect(result.overdueTasks).toBeGreaterThanOrEqual(1);
      expect(result.complianceTrend).toHaveLength(4);
      expect(result.complianceTrend[3].week).toBe('Week 4');
      expect(result.reportStats.total).toBe(5);
      expect(result.reportStats.failed).toBe(1);
      expect(result.reportStats.success).toBe(4);
    });

    it('should compute zero SLA breaches when no tasks are overdue', async () => {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);

      mockPrisma.remediationTask.findMany.mockResolvedValue([
        {
          id: 't1',
          status: 'pending',
          urgency: 'low',
          dueDate: tomorrow,
          completedAt: null,
        },
      ]);

      const result = await service.getExecutiveStats('org-1');
      expect(result.slaBreaches).toBe(0);
      expect(result.escalations).toBe(0);
    });

    it('should compute criticalTasks count for open critical urgency tasks', async () => {
      mockPrisma.remediationTask.findMany.mockResolvedValue([
        {
          id: 't1',
          status: 'pending',
          urgency: 'critical',
          dueDate: null,
          completedAt: null,
        },
        {
          id: 't2',
          status: 'completed',
          urgency: 'critical',
          dueDate: null,
          completedAt: new Date(),
        },
        {
          id: 't3',
          status: 'in_progress',
          urgency: 'critical',
          dueDate: null,
          completedAt: null,
        },
      ]);

      const result = await service.getExecutiveStats('org-1');
      // Only t1 and t3 are critical and open
      expect(result.criticalTasks).toBe(2);
    });
  });
});
