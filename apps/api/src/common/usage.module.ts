import { Module, Global } from '@nestjs/common';
import { UsageService } from './usage.service';
import { TelemetryService } from './telemetry.service';
import { PrismaModule } from '../prisma/prisma.module';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [UsageService, TelemetryService],
  exports: [UsageService, TelemetryService],
})
export class UsageModule {}
