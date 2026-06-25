import {
  Controller,
  Post,
  Req,
  Headers,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { Webhook } from 'svix';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { SkipThrottle } from '@nestjs/throttler';
import { Plan } from '@prisma/client';

@SkipThrottle()
@Controller('webhooks')
export class WebhooksController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Post('clerk')
  @HttpCode(HttpStatus.OK)
  async handleClerkWebhook(
    @Req() req: any,
    @Headers('svix-id') svixId: string,
    @Headers('svix-timestamp') svixTimestamp: string,
    @Headers('svix-signature') svixSignature: string,
  ) {
    const secret = process.env.CLERK_WEBHOOK_SECRET;
    if (!secret) {
      throw new BadRequestException('Webhook secret is not configured');
    }

    if (!svixId || !svixTimestamp || !svixSignature) {
      throw new BadRequestException('Missing svix headers');
    }

    const payload = req.rawBody
      ? req.rawBody.toString('utf8')
      : JSON.stringify(req.body);

    const wh = new Webhook(secret);
    let evt: any;

    try {
      evt = wh.verify(payload, {
        'svix-id': svixId,
        'svix-timestamp': svixTimestamp,
        'svix-signature': svixSignature,
      });
    } catch {
      throw new BadRequestException('Invalid webhook signature');
    }

    const { type, data } = evt;

    // Check if already processed
    const existing = await this.prisma.webhookEvent.findUnique({
      where: { id: svixId },
    });
    if (existing) return { status: 'already_processed' } as any;

    switch (type) {
      case 'organization.created': {
        const org = await this.prisma.organization.upsert({
          where: { clerkOrgId: data.id },
          update: { name: data.name },
          create: {
            clerkOrgId: data.id,
            name: data.name,
            plan: Plan.free,
            jurisdictions: [],
          },
        });

        await this.prisma.subscription.upsert({
          where: { orgId: org.id },
          update: { plan: Plan.free },
          create: {
            orgId: org.id,
            plan: Plan.free,
            status: 'active',
            currentPeriodStart: new Date(),
            currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          },
        });

        await this.auditService.log({
          orgId: org.id,
          action: 'ORGANIZATION_SYNCED',
          entityType: 'Organization',
          entityId: org.id,
          metadata: { clerkOrgId: data.id, name: data.name },
        });
        break;
      }

      case 'user.created': {
        const email = data.email_addresses?.[0]?.email_address || '';
        const name =
          `${data.first_name || ''} ${data.last_name || ''}`.trim() || 'User';

        let org = await this.prisma.organization.findUnique({
          where: { clerkOrgId: `personal-${data.id}` },
        });

        if (!org) {
          org = await this.prisma.organization.create({
            data: {
              clerkOrgId: `personal-${data.id}`,
              name: `${name}'s Workspace`,
              plan: Plan.free,
            },
          });

          await this.prisma.subscription.create({
            data: {
              orgId: org.id,
              plan: Plan.free,
              status: 'active',
              currentPeriodStart: new Date(),
              currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
            },
          });
        }

        const dbUser = await this.prisma.user.upsert({
          where: { clerkId: data.id },
          update: { email, name },
          create: {
            clerkId: data.id,
            email,
            name,
            role: 'member',
            orgId: org.id,
          },
        });

        await this.prisma.membership.upsert({
          where: {
            orgId_userId: {
              orgId: org.id,
              userId: dbUser.id,
            },
          },
          update: { role: 'member' },
          create: {
            orgId: org.id,
            userId: dbUser.id,
            role: 'member',
          },
        });
        break;
      }

      case 'user.updated': {
        const email = data.email_addresses?.[0]?.email_address || '';
        const name =
          `${data.first_name || ''} ${data.last_name || ''}`.trim() || 'User';

        await this.prisma.user.updateMany({
          where: { clerkId: data.id },
          data: { email, name },
        });
        break;
      }

      case 'organizationMembership.created': {
        const clerkOrgId = data.organization.id;
        const clerkUserId = data.public_user_data.user_id;
        const rawRole = data.role;

        let org = await this.prisma.organization.findUnique({
          where: { clerkOrgId },
        });

        if (!org) {
          org = await this.prisma.organization.create({
            data: {
              clerkOrgId,
              name: data.organization.name || 'New Organization',
              plan: Plan.free,
            },
          });

          await this.prisma.subscription.create({
            data: {
              orgId: org.id,
              plan: Plan.free,
              status: 'active',
              currentPeriodStart: new Date(),
              currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
            },
          });
        }

        const role = rawRole === 'org:admin' ? 'admin' : 'member';

        const user = await this.prisma.user.upsert({
          where: { clerkId: clerkUserId },
          update: { orgId: org.id, role },
          create: {
            clerkId: clerkUserId,
            email: data.public_user_data.identifier || '',
            name:
              `${data.public_user_data.first_name || ''} ${data.public_user_data.last_name || ''}`.trim() ||
              'User',
            role,
            orgId: org.id,
          },
        });

        await this.prisma.membership.upsert({
          where: {
            orgId_userId: {
              orgId: org.id,
              userId: user.id,
            },
          },
          update: { role },
          create: {
            orgId: org.id,
            userId: user.id,
            role,
          },
        });

        await this.auditService.log({
          orgId: org.id,
          userId: user.id,
          action: 'MEMBER_ROLE_UPDATED',
          entityType: 'User',
          entityId: user.id,
          metadata: { clerkUserId, role },
        });
        break;
      }
    }

    // Mark as processed
    await this.prisma.webhookEvent.create({
      data: { id: svixId, type },
    });

    return { received: true };
  }
}
