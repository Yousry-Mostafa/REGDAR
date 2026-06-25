import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { ClerkStrategy } from '../../auth/clerk.strategy';

@Injectable()
export class RlsMiddleware implements NestMiddleware {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clerkStrategy: ClerkStrategy,
  ) {}

  async use(req: any, res: Response, next: NextFunction) {
    let orgId = req.orgId;

    if (!orgId) {
      const authHeader = req.headers['authorization'];
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split(' ')[1];
        try {
          const verified = await this.clerkStrategy.validateToken(token);
          const clerkUserId = verified.sub;
          if (clerkUserId) {
            const dbUser = await this.prisma.user.findUnique({
              where: { clerkId: clerkUserId },
            });
            if (dbUser) {
              orgId = dbUser.orgId;
              req.orgId = orgId;
              req.userId = dbUser.id;
              req.user = dbUser;
            }
          }
        } catch {
          // Token verification failed; let AuthGuard reject it
        }
      }
    }

    // Set app.current_org_id for the database session used by this query.
    // Passing false keeps it beyond this statement; true would be transaction-local
    // and vanish immediately because the request is not wrapped in one transaction.
    const safeOrgId = orgId && orgId.trim() !== '' ? orgId : '';
    await this.prisma.$executeRawUnsafe(
      `SELECT set_config('app.current_org_id', $1, false)`,
      safeOrgId,
    );
    next();
  }
}
