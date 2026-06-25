import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class EntitlementsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredEntitlements = this.reflector.getAllAndOverride<string[]>(
      'entitlements',
      [context.getHandler(), context.getClass()],
    );

    if (!requiredEntitlements || requiredEntitlements.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const orgId = request.orgId;

    if (!orgId) {
      throw new ForbiddenException('Organization context missing.');
    }

    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
    });

    if (!org) {
      throw new ForbiddenException('Organization not found.');
    }

    const plan = org.plan.toLowerCase();

    for (const entitlement of requiredEntitlements) {
      if (entitlement === 'ocr') {
        if (plan !== 'pro' && plan !== 'enterprise') {
          throw new ForbiddenException(
            'OCR scanning is only available on Pro or Enterprise plans. Upgrade to unlock.',
          );
        }
      }

      if (entitlement === 'audit_logs') {
        if (plan !== 'enterprise') {
          throw new ForbiddenException(
            'Security Audit Log is only available on Enterprise plans. Upgrade to unlock.',
          );
        }
      }

      if (entitlement === 'team_management') {
        if (plan !== 'pro' && plan !== 'enterprise') {
          throw new ForbiddenException(
            'Team management is only available on Pro or Enterprise plans. Upgrade to unlock.',
          );
        }
      }
    }

    return true;
  }
}
