import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class AssessmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async listAssessments(params: {
    orgId: string;
    page: number;
    limit: number;
    status?: string;
  }) {
    const { orgId, page, limit, status } = params;
    const skip = (page - 1) * limit;

    const where: any = { orgId };
    if (status) {
      where.status = status;
    }

    const [total, items] = await Promise.all([
      this.prisma.impactAssessment.count({ where }),
      this.prisma.impactAssessment.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          document: {
            select: {
              id: true,
              name: true,
              type: true,
            },
          },
          regulation: {
            select: {
              id: true,
              title: true,
              jurisdiction: true,
            },
          },
          reviewedBy: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      }),
    ]);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      items,
    };
  }

  async getAssessment(orgId: string, id: string) {
    const assessment = await this.prisma.impactAssessment.findFirst({
      where: { id, orgId },
      include: {
        document: true,
        regulation: true,
        reviewedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    if (!assessment) {
      throw new NotFoundException(`Impact assessment with ID ${id} not found.`);
    }

    return assessment;
  }

  async approve(params: {
    orgId: string;
    userId: string;
    id: string;
    reviewNotes?: string;
    ipAddress?: string;
  }) {
    const { orgId, userId, id, reviewNotes, ipAddress } = params;

    const assessment = await this.getAssessment(orgId, id);

    const updated = await this.prisma.impactAssessment.update({
      where: { id },
      data: {
        status: 'approved',
        reviewedById: userId,
        reviewedAt: new Date(),
        reviewNotes: reviewNotes || null,
      },
    });

    await this.auditService.log({
      orgId,
      userId,
      action: 'IMPACT_ASSESSMENT_APPROVED',
      entityType: 'ImpactAssessment',
      entityId: id,
      metadata: {
        previousStatus: assessment.status,
        newStatus: 'approved',
        reviewNotes,
      },
      ipAddress,
    });

    const admins = await this.prisma.user.findMany({
      where: {
        orgId,
        role: { in: ['admin', 'compliance_officer'] },
      },
    });

    for (const admin of admins) {
      await this.notificationsService.createNotification({
        orgId,
        userId: admin.id,
        type: 'ASSESSMENT_APPROVED',
        title: `Assessment Approved`,
        body: `The impact assessment for regulation "${assessment.regulation.title}" on document "${assessment.document.name}" has been approved.`,
        metadata: { assessmentId: id },
      });
    }

    return updated;
  }

  async reject(params: {
    orgId: string;
    userId: string;
    id: string;
    reviewNotes?: string;
    ipAddress?: string;
  }) {
    const { orgId, userId, id, reviewNotes, ipAddress } = params;

    const assessment = await this.getAssessment(orgId, id);

    const updated = await this.prisma.impactAssessment.update({
      where: { id },
      data: {
        status: 'rejected',
        reviewedById: userId,
        reviewedAt: new Date(),
        reviewNotes: reviewNotes || null,
      },
    });

    await this.auditService.log({
      orgId,
      userId,
      action: 'IMPACT_ASSESSMENT_REJECTED',
      entityType: 'ImpactAssessment',
      entityId: id,
      metadata: {
        previousStatus: assessment.status,
        newStatus: 'rejected',
        reviewNotes,
      },
      ipAddress,
    });

    const admins = await this.prisma.user.findMany({
      where: {
        orgId,
        role: { in: ['admin', 'compliance_officer'] },
      },
    });

    for (const admin of admins) {
      await this.notificationsService.createNotification({
        orgId,
        userId: admin.id,
        type: 'ASSESSMENT_REJECTED',
        title: `Assessment Rejected`,
        body: `The impact assessment for regulation "${assessment.regulation.title}" on document "${assessment.document.name}" has been rejected.`,
        metadata: { assessmentId: id },
      });
    }

    return updated;
  }
}
