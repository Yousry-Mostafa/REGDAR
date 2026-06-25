// apps/api/src/billing/webhooks/stripe-webhook.handler.ts
import { Injectable, Inject } from '@nestjs/common';
import Stripe from 'stripe';
import { STRIPE_CLIENT } from '../stripe.provider';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';

@Injectable()
export class StripeWebhookHandler {
  constructor(
    @Inject(STRIPE_CLIENT) private stripe: Stripe,
    private prisma: PrismaService,
    private auditService: AuditService,
  ) {}

  async handleWebhook(rawBody: Buffer, signature: string): Promise<void> {
    let event: Stripe.Event;

    try {
      event = this.stripe.webhooks.constructEvent(
        rawBody,
        signature,
        process.env.STRIPE_WEBHOOK_SECRET!,
      );
    } catch {
      throw new Error('Invalid Stripe webhook signature');
    }

    switch (event.type) {
      case 'checkout.session.completed':
        await this.handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
        break;
      case 'customer.subscription.updated':
        await this.handleSubscriptionUpdated(event.data.object as Stripe.Subscription);
        break;
      case 'customer.subscription.deleted':
        await this.handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
        break;
      case 'invoice.payment_failed':
        await this.handlePaymentFailed(event.data.object as Stripe.Invoice);
        break;
    }
  }

  private async handleCheckoutCompleted(session: Stripe.Checkout.Session) {
    const { orgId, plan } = session.metadata!;
    if (!orgId || !plan) return;

    await this.prisma.organization.update({
      where: { id: orgId },
      data: {
        plan: plan as any,
        stripeSubscriptionId: session.subscription as string,
        subscriptionStatus: 'active',
      },
    });

    await this.auditService.log({
      orgId,
      action: 'PLAN_UPGRADED',
      entityType: 'Organization',
      entityId: orgId,
      metadata: { plan, sessionId: session.id },
    });
  }

  private async handleSubscriptionUpdated(subscription: Stripe.Subscription) {
    const orgId = subscription.metadata?.orgId;
    if (!orgId) return;

    const plan = subscription.metadata?.plan ?? 'starter';
    const currentPeriodEnd = new Date(((subscription as any).current_period_end ?? 0) * 1000);

    await this.prisma.organization.update({
      where: { id: orgId },
      data: {
        plan: plan as any,
        subscriptionStatus: subscription.status,
        currentPeriodEnd,
        stripeSubscriptionId: subscription.id,
      },
    });
  }

  private async handleSubscriptionDeleted(subscription: Stripe.Subscription) {
    const orgId = subscription.metadata?.orgId;
    if (!orgId) return;

    await this.prisma.organization.update({
      where: { id: orgId },
      data: {
        plan: 'starter' as any,
        subscriptionStatus: 'cancelled',
        stripeSubscriptionId: null,
        currentPeriodEnd: null,
      },
    });

    await this.auditService.log({
      orgId,
      action: 'PLAN_CANCELLED',
      entityType: 'Organization',
      entityId: orgId,
      metadata: { subscriptionId: subscription.id },
    });
  }

  private async handlePaymentFailed(invoice: Stripe.Invoice) {
    const customerId = invoice.customer as string;
    const org = await this.prisma.organization.findFirst({
      where: { stripeCustomerId: customerId },
      select: { id: true },
    });
    if (!org) return;

    await this.prisma.organization.update({
      where: { id: org.id },
      data: { subscriptionStatus: 'past_due' },
    });

    await this.auditService.log({
      orgId: org.id,
      action: 'PAYMENT_FAILED',
      entityType: 'Organization',
      entityId: org.id,
      metadata: { invoiceId: invoice.id },
    });
  }
}
