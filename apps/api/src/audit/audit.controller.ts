import {
  Controller,
  Get,
  Query,
  UseGuards,
  Req,
  ForbiddenException,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import { EntitlementsGuard } from '../auth/entitlements.guard';
import { Entitlements } from '../auth/entitlements.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from './audit.service';

@Controller('audit')
@UseGuards(AuthGuard, EntitlementsGuard)
export class AuditController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Get()
  @Entitlements('audit_logs')
  async getAuditLogs(
    @Req() req: any,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    if (req.user.role !== 'admin') {
      throw new ForbiddenException(
        'Only administrators can access audit logs.',
      );
    }

    const p = Math.max(1, parseInt(page, 10));
    const l = Math.max(1, parseInt(limit, 10));
    const skip = (p - 1) * l;

    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: { orgId: req.user.orgId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: l,
        include: {
          user: {
            select: {
              name: true,
              email: true,
            },
          },
        },
      }),
      this.prisma.auditLog.count({
        where: { orgId: req.user.orgId },
      }),
    ]);

    return {
      data: logs,
      meta: {
        page: p,
        limit: l,
        total,
        totalPages: Math.ceil(total / l),
      },
    };
  }

  @Get('verify')
  @Entitlements('audit_logs')
  async verifyChain(@Req() req: any) {
    if (req.user.role !== 'admin') {
      throw new ForbiddenException(
        'Only administrators can verify the audit log chain.',
      );
    }

    // Scoped to the active organization for tenant isolation
    return this.auditService.verifyChain(req.user.orgId);
  }

  @Get('export')
  @Entitlements('audit_logs')
  async exportAuditLogs(@Req() req: any, @Res() res: Response) {
    if (req.user.role !== 'admin') {
      throw new ForbiddenException(
        'Only administrators can export audit logs.',
      );
    }

    const logs = await this.prisma.auditLog.findMany({
      where: { orgId: req.user.orgId },
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            name: true,
            email: true,
          },
        },
      },
    });

    const escapeCsv = (value: unknown) => {
      if (value === null || value === undefined) return '';
      const text =
        typeof value === 'object'
          ? JSON.stringify(value)
          : String(value as any);
      return `"${text.replace(/"/g, '""')}"`;
    };

    const rows = [
      [
        'createdAt',
        'action',
        'entityType',
        'entityId',
        'userName',
        'userEmail',
        'ipAddress',
        'metadata',
        'hash',
      ],
      ...logs.map((log) => [
        log.createdAt.toISOString(),
        log.action,
        log.entityType,
        log.entityId || '',
        log.user?.name || '',
        log.user?.email || '',
        log.ipAddress || '',
        log.metadata || '',
        log.hash || '',
      ]),
    ];

    const csv = rows.map((row) => row.map(escapeCsv).join(',')).join('\n');
    const filename = `regdar-audit-${new Date().toISOString().slice(0, 10)}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(csv);
  }
}
