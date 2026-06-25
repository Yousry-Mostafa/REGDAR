import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { createHash } from 'crypto';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(params: {
    orgId: string;
    userId?: string;
    action: string;
    entityType: string;
    entityId?: string;
    metadata?: Record<string, any>;
    ipAddress?: string;
  }): Promise<void> {
    try {
      const lastLog = await this.prisma.auditLog.findFirst({
        orderBy: { createdAt: 'desc' },
      });

      const previousHash = lastLog ? lastLog.hash || 'GENESIS' : 'GENESIS';
      const metadataObj = params.metadata || {};
      const payload = JSON.stringify(metadataObj);

      const createdAt = new Date();
      const timestamp = createdAt.toISOString();

      const hashData =
        previousHash +
        timestamp +
        params.action +
        (params.entityId || '') +
        payload;

      const hash = createHash('sha256').update(hashData).digest('hex');

      await this.prisma.auditLog.create({
        data: {
          orgId: params.orgId,
          userId: params.userId || null,
          action: params.action,
          entityType: params.entityType,
          entityId: params.entityId || null,
          metadata: metadataObj,
          ipAddress: params.ipAddress || null,
          previousHash,
          hash,
          createdAt,
        },
      });
    } catch (error) {
      console.error('Failed to write audit log:', error);
    }
  }

  async verifyChain(orgId?: string): Promise<{
    isHealthy: boolean;
    totalVerified: number;
    tamperedLogs: { id: string; action: string; reason: string }[];
  }> {
    const where = orgId ? { orgId } : {};
    const logs = await this.prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'asc' },
    });

    const tamperedLogs: any[] = [];
    let expectedPrevHash = 'GENESIS';

    for (const log of logs) {
      const timestamp = log.createdAt.toISOString();
      const payload = JSON.stringify(log.metadata || {});

      const hashData =
        expectedPrevHash +
        timestamp +
        log.action +
        (log.entityId || '') +
        payload;

      const computedHash = createHash('sha256').update(hashData).digest('hex');

      if (log.previousHash !== expectedPrevHash) {
        tamperedLogs.push({
          id: log.id,
          action: log.action,
          reason: `previousHash mismatch: expected "${expectedPrevHash}", got "${log.previousHash}"`,
        });
      } else if (log.hash !== computedHash) {
        tamperedLogs.push({
          id: log.id,
          action: log.action,
          reason: `hash mismatch: expected "${computedHash}", got "${log.hash}"`,
        });
      }

      expectedPrevHash = log.hash || computedHash;
    }

    return {
      isHealthy: tamperedLogs.length === 0,
      totalVerified: logs.length,
      tamperedLogs,
    };
  }
}
