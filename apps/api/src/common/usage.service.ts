import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsageService {
  private readonly logger = new Logger(UsageService.name);

  constructor(private readonly prisma: PrismaService) {}

  async recordMetric(
    orgId: string,
    type:
      | 'DOCUMENTS_UPLOADED'
      | 'STORAGE_CONSUMED'
      | 'AI_REQUESTS'
      | 'API_REQUESTS',
    value: number,
  ) {
    try {
      await this.prisma.usageMetric.create({
        data: {
          orgId,
          type,
          value,
        },
      });

      this.logger.log(
        `Usage metric recorded for Org ${orgId}: ${type} = ${value}`,
      );
    } catch (error) {
      this.logger.error(`Failed to record usage metric: ${error.message}`);
    }
  }

  async getUsage(orgId: string, type: string): Promise<number> {
    const sum = await this.prisma.usageMetric.aggregate({
      where: { orgId, type },
      _sum: { value: true },
    });
    return sum._sum.value || 0;
  }
}
