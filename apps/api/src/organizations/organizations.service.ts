import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { Plan } from '@prisma/client';
import { PlanGuardService } from '../billing/plan-guard.service';

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly planGuard: PlanGuardService,
  ) {}

  async syncOrganization(clerkOrgId: string, name: string) {
    const org = await this.prisma.organization.upsert({
      where: { clerkOrgId },
      update: { name },
      create: {
        clerkOrgId,
        name,
        plan: Plan.free,
        jurisdictions: [],
      },
    });

    await this.auditService.log({
      orgId: org.id,
      action: 'ORGANIZATION_SYNCED',
      entityType: 'Organization',
      entityId: org.id,
      metadata: { clerkOrgId, name },
    });

    return org;
  }

  async getOrgById(id: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id },
    });
    if (!org) {
      throw new NotFoundException('Organization not found');
    }
    return org;
  }

  /**
   * Returns all members of an organization (accessible to any authenticated member,
   * needed for task assignment dropdowns in the compliance UI).
   */
  async getOrgMembers(orgId: string) {
    const memberships = await this.prisma.membership.findMany({
      where: { orgId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    // If no memberships, fall back to users table (org might not use memberships yet)
    if (memberships.length === 0) {
      const users = await this.prisma.user.findMany({
        where: { orgId },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
      });
      return users.map((u) => ({
        user: u,
        role: u.role,
      }));
    }

    return memberships;
  }

  async updateJurisdictions(
    orgId: string,
    userId: string,
    jurisdictions: string[],
    ipAddress?: string,
  ) {
    const current = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { jurisdictions: true },
    });
    const existing = new Set(current?.jurisdictions || []);
    for (const jurisdiction of jurisdictions) {
      if (!existing.has(jurisdiction)) {
        await this.planGuard.assertCanAddJurisdiction(orgId, jurisdiction);
      }
    }

    const org = await this.prisma.organization.update({
      where: { id: orgId },
      data: { jurisdictions },
    });

    await this.auditService.log({
      orgId,
      userId,
      action: 'JURISDICTION_UPDATED',
      entityType: 'Organization',
      entityId: orgId,
      metadata: { jurisdictions },
      ipAddress,
    });

    return org;
  }

  async getUsage(orgId: string) {
    return this.planGuard.getUsage(orgId);
  }
}
