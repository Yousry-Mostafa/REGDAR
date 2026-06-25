import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { ClerkStrategy } from './clerk.strategy';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly clerkStrategy: ClerkStrategy,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers['authorization'];

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException(
        'Missing or invalid Authorization header',
      );
    }

    const token = authHeader.split(' ')[1];

    try {
      let dbUser = request.user;

      if (!dbUser) {
        const verified = await this.clerkStrategy.validateToken(token);
        const clerkUserId = verified.sub;

        if (!clerkUserId) {
          throw new UnauthorizedException('Invalid subject claim in token');
        }

        dbUser = await this.prisma.user.findUnique({
          where: { clerkId: clerkUserId },
          include: { org: true },
        });

        if (!dbUser) {
          throw new UnauthorizedException(
            'User profile not synced in PostgreSQL',
          );
        }

        request.userId = dbUser.id;
        request.orgId = dbUser.orgId;
        request.user = dbUser;
      }

      await this.prisma.$executeRawUnsafe(
        `SELECT set_config('app.current_org_id', $1, false)`,
        dbUser.orgId,
      );

      return true;
    } catch (err) {
      throw new UnauthorizedException(
        err.message || 'Token verification failed',
      );
    }
  }
}
