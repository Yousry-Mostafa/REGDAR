// apps/api/src/billing/billing.service.spec.ts
import { BillingService } from './billing.service';
import { BadRequestException } from '@nestjs/common';

describe('BillingService', () => {
  let service: BillingService;
  let mockStripe: any;
  let mockPrisma: any;

  beforeEach(() => {
    mockStripe = {
      customers: { create: jest.fn().mockResolvedValue({ id: 'cus_123' }) },
      checkout: {
        sessions: {
          create: jest.fn().mockResolvedValue({ url: 'https://checkout.stripe.com/test', id: 'cs_123' }),
        },
      },
      billingPortal: {
        sessions: { create: jest.fn().mockResolvedValue({ url: 'https://billing.stripe.com/test' }) },
      },
      webhooks: {
        constructEvent: jest.fn().mockReturnValue({
          type: 'checkout.session.completed',
          data: { object: { metadata: { orgId: 'org-1', plan: 'growth' }, subscription: 'sub_123', id: 'cs_1' } },
        }),
      },
    };

    mockPrisma = {
      organization: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          id: 'org-1',
          name: 'Test Org',
          plan: 'starter',
          stripeCustomerId: null,
          stripeSubscriptionId: null,
          subscriptionStatus: 'free',
          currentPeriodEnd: null,
        }),
        update: jest.fn().mockResolvedValue({}),
        findFirst: jest.fn().mockResolvedValue({ id: 'org-1' }),
      },
    };

    service = new BillingService(mockStripe, mockPrisma as any);
  });

  it('createCheckoutSession returns a Stripe checkout URL', async () => {
    const result = await service.createCheckoutSession(
      'org-1', 'user-1', 'growth', 'https://app.regdar.io/settings'
    );
    expect(result.url).toContain('stripe.com');
    expect(mockStripe.checkout.sessions.create).toHaveBeenCalled();
  });

  it('createCheckoutSession creates Stripe customer if none exists', async () => {
    await service.createCheckoutSession('org-1', 'user-1', 'growth', 'https://app.regdar.io');
    expect(mockStripe.customers.create).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: expect.objectContaining({ orgId: 'org-1' }) })
    );
    expect(mockPrisma.organization.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ stripeCustomerId: 'cus_123' }) })
    );
  });

  it('createCheckoutSession throws if org already on requested plan', async () => {
    mockPrisma.organization.findUniqueOrThrow.mockResolvedValueOnce({
      plan: 'growth', stripeCustomerId: null, name: 'Org'
    });
    await expect(
      service.createCheckoutSession('org-1', 'user-1', 'growth', 'https://app.regdar.io')
    ).rejects.toThrow(BadRequestException);
  });

  it('createPortalSession returns a Stripe portal URL', async () => {
    mockPrisma.organization.findUniqueOrThrow.mockResolvedValueOnce({
      stripeCustomerId: 'cus_123',
    });
    const result = await service.createPortalSession('org-1', 'https://app.regdar.io/settings');
    expect(result.url).toContain('stripe.com');
  });

  it('getSubscription returns plan and status', async () => {
    mockPrisma.organization.findUniqueOrThrow.mockResolvedValueOnce({
      plan: 'growth',
      stripeCustomerId: 'cus_123',
      stripeSubscriptionId: 'sub_123',
      subscriptionStatus: 'active',
      currentPeriodEnd: new Date('2025-12-31'),
    });
    const result = await service.getSubscription('org-1');
    expect(result.plan).toBe('growth');
    expect(result.status).toBe('active');
    expect(result.hasPaymentMethod).toBe(true);
  });
});
