import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PLAN_LIMITS, normalizePlan } from './plan.config';

/* istanbul ignore next */
@Injectable()
export class PlanGuardService {
  /* istanbul ignore next */
  constructor(private readonly prisma: PrismaService) {}

  async assertCanUploadDocument(orgId: string): Promise<void> {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: orgId },
      select: {
        plan: true,
        _count: {
          select: {
            documents: {
              where: { isLatestVersion: true },
            },
          },
        },
      },
    });

    const plan = normalizePlan(org.plan);
    const limit = PLAN_LIMITS[plan].maxDocuments;
    const current = org._count.documents;

    if (current >= limit) {
      throw new ForbiddenException(
        `Document limit reached. Your ${plan} plan allows ${limit} documents. Please upgrade to add more.`,
      );
    }
  }

  async assertCanAddJurisdiction(
    orgId: string,
    newJurisdiction: string,
  ): Promise<void> {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: orgId },
      select: { plan: true, jurisdictions: true },
    });

    if (org.jurisdictions.includes(newJurisdiction)) return;

    const plan = normalizePlan(org.plan);
    const limit = PLAN_LIMITS[plan].maxJurisdictions;
    const current = org.jurisdictions.length;

    if (current >= limit) {
      throw new ForbiddenException(
        `Jurisdiction limit reached. Your ${plan} plan allows ${limit} jurisdiction(s). Please upgrade to monitor more regions.`,
      );
    }
  }

  async assertCanAddMember(orgId: string): Promise<void> {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: orgId },
      select: {
        plan: true,
        _count: {
          select: { users: true },
        },
      },
    });

    const plan = normalizePlan(org.plan);
    const limit = PLAN_LIMITS[plan].maxMembers;
    const current = org._count.users;

    if (current >= limit) {
      throw new ForbiddenException(
        `Member limit reached. Your ${plan} plan allows ${limit} members. Please upgrade to add more team members.`,
      );
    }
  }

  async getUsage(orgId: string) {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: orgId },
      select: {
        plan: true,
        jurisdictions: true,
        _count: {
          select: {
            users: true,
            documents: {
              where: { isLatestVersion: true },
            },
          },
        },
      },
    });

    const plan = normalizePlan(org.plan);
    const limits = PLAN_LIMITS[plan];
    const percent = (current: number, limit: number) =>
      Number.isFinite(limit)
        ? Math.min(100, Math.round((current / limit) * 100))
        : 0;
    const formatLimit = (limit: number) =>
      Number.isFinite(limit) ? limit : null;

    return {
      plan,
      usage: {
        documents: {
          current: org._count.documents,
          limit: formatLimit(limits.maxDocuments),
          percentUsed: percent(org._count.documents, limits.maxDocuments),
        },
        jurisdictions: {
          current: org.jurisdictions.length,
          limit: formatLimit(limits.maxJurisdictions),
          percentUsed: percent(
            org.jurisdictions.length,
            limits.maxJurisdictions,
          ),
        },
        members: {
          current: org._count.users,
          limit: formatLimit(limits.maxMembers),
          percentUsed: percent(org._count.users, limits.maxMembers),
        },
      },
    };
  }
}
