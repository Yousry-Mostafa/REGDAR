import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { PlanGuardService } from './plan-guard.service';
import { BillingService } from './billing.service';
import { BillingController } from './billing.controller';
import { stripeProvider } from './stripe.provider';
import { StripeWebhookHandler } from './webhooks/stripe-webhook.handler';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [PrismaModule, AuthModule, AuditModule],
  controllers: [BillingController],
  providers: [PlanGuardService, BillingService, stripeProvider, StripeWebhookHandler],
  exports: [PlanGuardService, BillingService],
})
export class BillingModule {}

