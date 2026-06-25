// apps/api/src/billing/billing.service.ts
import { Injectable, Inject, BadRequestException } from '@nestjs/common';
import Stripe from 'stripe';
import { STRIPE_CLIENT } from './stripe.provider';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BillingService {
  constructor(
    @Inject(STRIPE_CLIENT) private stripe: Stripe,
    private prisma: PrismaService,
  ) {}

  // Create Stripe checkout session for plan upgrade
  async createCheckoutSession(
    orgId: string,
    userId: string,
    plan: 'starter' | 'growth' | 'pro',
    returnUrl: string,
  ): Promise<{ url: string }> {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: orgId },
      select: { stripeCustomerId: true, name: true, plan: true },
    });

    if (org.plan === plan) {
      throw new BadRequestException(`Organization is already on the ${plan} plan.`);
    }

    const priceId = this.getPriceId(plan);

    // Create Stripe customer if not exists
    let customerId = org.stripeCustomerId;
    if (!customerId) {
      const customer = await this.stripe.customers.create({
        name: org.name,
        metadata: { orgId, userId },
      });
      customerId = customer.id;
      await this.prisma.organization.update({
        where: { id: orgId },
        data: { stripeCustomerId: customerId },
      });
    }

    const session = await this.stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      mode: 'subscription',
      success_url: `${returnUrl}?checkout=success&plan=${plan}`,
      cancel_url: `${returnUrl}?checkout=cancelled`,
      metadata: { orgId, userId, plan },
      subscription_data: {
        metadata: { orgId, plan },
      },
    });

    return { url: session.url! };
  }

  // Create Stripe customer portal session
  async createPortalSession(
    orgId: string,
    returnUrl: string,
  ): Promise<{ url: string }> {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: orgId },
      select: { stripeCustomerId: true },
    });

    if (!org.stripeCustomerId) {
      throw new BadRequestException(
        'No billing account found. Please subscribe to a plan first.'
      );
    }

    const session = await this.stripe.billingPortal.sessions.create({
      customer: org.stripeCustomerId,
      return_url: returnUrl,
    });

    return { url: session.url };
  }

  // Get current subscription info
  async getSubscription(orgId: string) {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: orgId },
      select: {
        plan: true,
        stripeCustomerId: true,
        stripeSubscriptionId: true,
        subscriptionStatus: true,
        currentPeriodEnd: true,
      },
    });

    return {
      plan: org.plan,
      status: org.subscriptionStatus ?? 'free',
      currentPeriodEnd: org.currentPeriodEnd,
      hasPaymentMethod: !!org.stripeCustomerId,
    };
  }

  private getPriceId(plan: string): string {
    const prices: Record<string, string> = {
      starter: process.env.STRIPE_PRICE_STARTER!,
      growth: process.env.STRIPE_PRICE_GROWTH!,
      pro: process.env.STRIPE_PRICE_PRO!,
    };
    const priceId = prices[plan];
    if (!priceId) throw new BadRequestException(`Invalid plan: ${plan}`);
    return priceId;
  }
}
