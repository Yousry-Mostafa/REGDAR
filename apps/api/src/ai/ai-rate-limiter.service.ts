import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class TooManyRequestsException extends HttpException {
  constructor(message: string) {
    super(
      {
        success: false,
        error: {
          code: 'TOO_MANY_REQUESTS',
          message,
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
        },
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

@Injectable()
export class AiRateLimiterService {
  private readonly logger = new Logger(AiRateLimiterService.name);
  private redis: Redis | null = null;
  private memoryCache = new Map<string, { count: number; expiresAt: number }>();

  constructor() {
    const redisUrl = process.env.REDIS_URL;
    const redisHost = process.env.REDIS_HOST || '127.0.0.1';
    const redisPort = parseInt(process.env.REDIS_PORT || '6379', 10);

    try {
      this.redis = redisUrl
        ? new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: null })
        : new Redis({
            host: redisHost,
            port: redisPort,
            lazyConnect: true,
            maxRetriesPerRequest: null,
          });

      this.redis.connect().catch((err) => {
        this.logger.warn(
          `Redis rate limiter connection failed: ${err.message}. Falling back to in-memory rate limiting.`,
        );
        this.redis = null;
      });
    } catch (err) {
      this.logger.warn(
        `Failed to init Redis for rate limiter: ${err.message}. Falling back to in-memory rate limiting.`,
      );
    }
  }

  async checkAndConsume(
    orgId: string,
    operation: 'embedding' | 'impact_map' | 'extraction',
  ): Promise<void> {
    const limits = {
      embedding: { max: 500, window: 3600 }, // 500/hour
      impact_map: { max: 100, window: 3600 }, // 100/hour
      extraction: { max: 50, window: 3600 }, // 50/hour
    };

    const { max, window } = limits[operation];
    const key = `ai_rate:${orgId}:${operation}`;

    if (this.redis) {
      try {
        const current = await this.redis.incr(key);
        if (current === 1) {
          await this.redis.expire(key, window);
        }
        if (current > max) {
          throw new TooManyRequestsException(
            `AI rate limit exceeded for ${operation}. Resets in ${window / 60} minutes.`,
          );
        }
        return;
      } catch (err) {
        if (err instanceof TooManyRequestsException) throw err;
        this.logger.warn(
          `Redis AI rate limit check failed: ${err.message}. Using in-memory fallback.`,
        );
      }
    }

    // In-memory fallback
    const now = Date.now();
    const cached = this.memoryCache.get(key);
    if (!cached || now > cached.expiresAt) {
      this.memoryCache.set(key, { count: 1, expiresAt: now + window * 1000 });
    } else {
      cached.count++;
      if (cached.count > max) {
        throw new TooManyRequestsException(
          `AI rate limit exceeded for ${operation}. Resets in ${window / 60} minutes.`,
        );
      }
    }
  }
}
