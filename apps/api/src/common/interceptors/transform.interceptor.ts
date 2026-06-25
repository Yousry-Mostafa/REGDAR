import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { UsageService } from '../usage.service';
import { TelemetryService } from '../telemetry.service';

export interface ResponseFormat<T> {
  success: boolean;
  data: T;
  meta?: any;
}

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<
  T,
  ResponseFormat<T>
> {
  constructor(
    private readonly usageService: UsageService,
    private readonly telemetryService: TelemetryService,
  ) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<ResponseFormat<T>> {
    const request = context.switchToHttp().getRequest();
    const orgId = request.orgId;
    const path = request.route?.path || request.url;
    const start = Date.now();

    if (orgId) {
      this.usageService.recordMetric(orgId, 'API_REQUESTS', 1).catch(() => {});
    }

    return next.handle().pipe(
      map((value) => {
        const duration = Date.now() - start;
        this.telemetryService.recordApiLatency(path, duration);

        // If the value is already styled, bypass
        if (
          value &&
          typeof value === 'object' &&
          'success' in value &&
          'data' in value
        ) {
          return value;
        }

        // If the return value contains data and meta fields (e.g. for paginated endpoints)
        if (
          value &&
          typeof value === 'object' &&
          'data' in value &&
          'meta' in value
        ) {
          return {
            success: true,
            data: value.data,
            meta: value.meta,
          };
        }

        return {
          success: true,
          data: value === undefined ? null : value,
        };
      }),
    );
  }
}
