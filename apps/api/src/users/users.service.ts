import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PlanGuardService } from '../billing/plan-guard.service';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly planGuard: PlanGuardService,
  ) {}

  async syncUser(
    clerkId: string,
    email: string,
    name: string,
    clerkOrgId?: string,
  ) {
    let orgId: string;

    if (clerkOrgId) {
      const org = await this.prisma.organization.findUnique({
        where: { clerkOrgId },
      });
      if (org) {
        orgId = org.id;
      } else {
        const newOrg = await this.prisma.organization.create({
          data: {
            clerkOrgId,
            name: 'Synced Organization',
          },
        });
        orgId = newOrg.id;
      }
    } else {
      const defaultClerkOrgId = `personal-${clerkId}`;
      let org = await this.prisma.organization.findUnique({
        where: { clerkOrgId: defaultClerkOrgId },
      });
      if (!org) {
        org = await this.prisma.organization.create({
          data: {
            clerkOrgId: defaultClerkOrgId,
            name: `${name}'s Workspace`,
          },
        });
      }
      orgId = org.id;
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { clerkId },
    });
    if (!existingUser || existingUser.orgId !== orgId) {
      await this.planGuard.assertCanAddMember(orgId);
    }

    return this.prisma.user.upsert({
      where: { clerkId },
      update: { email, name },
      create: {
        clerkId,
        email,
        name,
        role: 'member',
        orgId,
      },
    });
  }

  async getUserById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { org: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async listOrgMembers(orgId: string) {
    return this.prisma.user.findMany({
      where: { orgId },
      orderBy: { name: 'asc' },
    });
  }

  async updateMemberRole(
    actorUserId: string,
    orgId: string,
    targetUserId: string,
    role: string,
    ipAddress?: string,
  ) {
    const targetUser = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });

    if (!targetUser || targetUser.orgId !== orgId) {
      throw new NotFoundException('User not found in this organization');
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { role },
    });

    await this.auditService.log({
      orgId,
      userId: actorUserId,
      action: 'MEMBER_ROLE_UPDATED',
      entityType: 'User',
      entityId: targetUserId,
      metadata: { previousRole: targetUser.role, newRole: role },
      ipAddress,
    });

    return updatedUser;
  }
}
