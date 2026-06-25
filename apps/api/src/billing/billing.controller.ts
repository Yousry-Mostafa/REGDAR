// apps/api/src/billing/billing.controller.ts
import {
  Controller, Post, Get, Body, Headers,
  Req, UseGuards, HttpCode,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { BillingService } from './billing.service';
import { StripeWebhookHandler } from './webhooks/stripe-webhook.handler';
import { AuthGuard } from '../auth/auth.guard';
import { OrgId } from '../auth/org-id.decorator';
import { UserId } from '../auth/user-id.decorator';
import { CreateCheckoutDto } from './dto/create-checkout.dto';
import { CreatePortalDto } from './dto/create-portal.dto';

@Controller('api/v1/billing')
export class BillingController {
  constructor(
    private billingService: BillingService,
    private webhookHandler: StripeWebhookHandler,
  ) {}

  @Post('checkout')
  @UseGuards(AuthGuard)
  async createCheckout(
    @OrgId() orgId: string,
    @UserId() userId: string,
    @Body() body: CreateCheckoutDto,
  ) {
    const result = await this.billingService.createCheckoutSession(
      orgId, userId, body.plan, body.returnUrl
    );
    return { success: true, data: result };
  }

  @Post('portal')
  @UseGuards(AuthGuard)
  async createPortal(
    @OrgId() orgId: string,
    @Body() body: CreatePortalDto,
  ) {
    const result = await this.billingService.createPortalSession(orgId, body.returnUrl);
    return { success: true, data: result };
  }

  @Get('subscription')
  @UseGuards(AuthGuard)
  async getSubscription(@OrgId() orgId: string) {
    const result = await this.billingService.getSubscription(orgId);
    return { success: true, data: result };
  }

  // Raw body required for Stripe signature verification
  @Post('webhook')
  @HttpCode(200)
  async handleWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string,
  ) {
    await this.webhookHandler.handleWebhook(req.rawBody!, signature);
    return { received: true };
  }
}
