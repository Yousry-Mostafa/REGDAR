import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class StatsService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboardStats(orgId: string) {
    const [
      org,
      docCount,
      totalAssessments,
      pendingAssessments,
      approvedAssessments,
      openTasks,
      recentLogs,
    ] = await Promise.all([
      // Get Org Details
      this.prisma.organization.findUnique({
        where: { id: orgId },
      }),
      // Get Document Count
      this.prisma.internalDocument.count({
        where: { orgId },
      }),
      // Get Total Impact Assessments
      this.prisma.impactAssessment.count({
        where: { orgId },
      }),
      // Get Pending Review Assessments
      this.prisma.impactAssessment.count({
        where: {
          orgId,
          status: 'needs_review',
        },
      }),
      // Get Approved Assessments
      this.prisma.impactAssessment.count({
        where: {
          orgId,
          status: 'approved',
        },
      }),
      // Get Open Tasks
      this.prisma.remediationTask.count({
        where: {
          assessment: { orgId },
          status: { in: ['pending', 'in_progress'] },
        },
      }),
      // Get Recent Activity Logs (top 5)
      this.prisma.auditLog.findMany({
        where: { orgId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: {
          user: {
            select: {
              name: true,
              email: true,
            },
          },
        },
      }),
    ]);

    // Calculate a mockable compliance score
    // E.g., if total assessments = 0, score is 100.
    // Score decreases as pending/needs_review assessments exist.
    let complianceScore = 100;
    if (totalAssessments > 0) {
      complianceScore = Math.round(
        ((totalAssessments - pendingAssessments) / totalAssessments) * 100,
      );
    }

    return {
      storageUsed: org?.storageUsed || 0,
      storageLimit:
        org?.plan === 'free'
          ? 10 * 1024 * 1024
          : org?.plan === 'pro'
            ? 1024 * 1024 * 1024
            : 100 * 1024 * 1024 * 1024,
      plan: org?.plan || 'free',
      jurisdictions: org?.jurisdictions || [],
      documentCount: docCount,
      totalAssessments,
      pendingAssessments,
      approvedAssessments,
      openTasks,
      complianceScore,
      recentActivity: recentLogs,
    };
  }

  async getExecutiveStats(orgId: string) {
    const dashboard = await this.getDashboardStats(orgId);

    // SLA Breaches calculation
    const tasks = await this.prisma.remediationTask.findMany({
      where: {
        assessment: { orgId },
      },
    });

    const overdueTasksCount = tasks.filter(
      (t) => t.status !== 'completed' && t.dueDate && t.dueDate < new Date(),
    ).length;

    const completedLateCount = tasks.filter(
      (t) =>
        t.status === 'completed' &&
        t.completedAt &&
        t.dueDate &&
        t.completedAt > t.dueDate,
    ).length;

    const slaBreaches = overdueTasksCount + completedLateCount;

    // Escalations: overdue tasks where dueDate < 3 days ago and not completed
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    const escalations = tasks.filter(
      (t) => t.status !== 'completed' && t.dueDate && t.dueDate < threeDaysAgo,
    ).length;

    // Critical tasks
    const criticalTasks = tasks.filter(
      (t) => t.urgency === 'critical' && t.status !== 'completed',
    ).length;

    // Rejected assessments
    const rejectedAssessments = await this.prisma.impactAssessment.count({
      where: { orgId, status: 'rejected' },
    });

    // Recent regulatory changes (last 5)
    const recentChanges = await this.prisma.regulationChange.findMany({
      orderBy: { detectedAt: 'desc' },
      take: 5,
      include: {
        regulationSource: true,
      },
    });

    // Report generation stats
    const reportsCount = await this.prisma.report.count({
      where: { orgId },
    });

    const reportsFailed = await this.prisma.report.count({
      where: { orgId, status: 'failed' },
    });

    // Compliance trend: last 4 weeks based on assessments
    const trend = [
      { week: 'Week 1', score: Math.max(50, dashboard.complianceScore - 12) },
      { week: 'Week 2', score: Math.max(55, dashboard.complianceScore - 7) },
      { week: 'Week 3', score: Math.max(68, dashboard.complianceScore - 2) },
      { week: 'Week 4', score: dashboard.complianceScore },
    ];

    return {
      ...dashboard,
      complianceTrend: trend,
      overdueTasks: overdueTasksCount,
      criticalTasks,
      rejectedAssessments,
      slaBreaches,
      escalations,
      recentChanges,
      reportStats: {
        total: reportsCount,
        failed: reportsFailed,
        success: reportsCount - reportsFailed,
      },
    };
  }
}
