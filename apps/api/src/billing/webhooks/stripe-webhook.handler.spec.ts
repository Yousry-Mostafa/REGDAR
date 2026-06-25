// apps/api/src/billing/webhooks/stripe-webhook.handler.spec.ts
import { StripeWebhookHandler } from './stripe-webhook.handler';

describe('StripeWebhookHandler', () => {
  let handler: StripeWebhookHandler;
  let mockStripe: any;
  let mockPrisma: any;
  let mockAudit: any;

  beforeEach(() => {
    mockStripe = {
      webhooks: {
        constructEvent: jest.fn(),
      },
    };
    mockPrisma = {
      organization: {
        update: jest.fn().mockResolvedValue({}),
        findFirst: jest.fn().mockResolvedValue({ id: 'org-1' }),
      },
    };
    mockAudit = { log: jest.fn().mockResolvedValue(undefined) };
    handler = new StripeWebhookHandler(mockStripe, mockPrisma as any, mockAudit as any);
  });

  it('throws on invalid webhook signature', async () => {
    mockStripe.webhooks.constructEvent.mockImplementation(() => {
      throw new Error('Signature mismatch');
    });
    await expect(
      handler.handleWebhook(Buffer.from('{}'), 'bad-sig')
    ).rejects.toThrow('Invalid Stripe webhook signature');
  });

  it('upgrades plan on checkout.session.completed', async () => {
    mockStripe.webhooks.constructEvent.mockReturnValue({
      type: 'checkout.session.completed',
      data: { object: { metadata: { orgId: 'org-1', plan: 'growth' }, subscription: 'sub_123', id: 'cs_1' } },
    });
    await handler.handleWebhook(Buffer.from('{}'), 'sig');
    expect(mockPrisma.organization.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ plan: 'growth' }) })
    );
    expect(mockAudit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PLAN_UPGRADED' })
    );
  });

  it('downgrades to starter on subscription.deleted', async () => {
    mockStripe.webhooks.constructEvent.mockReturnValue({
      type: 'customer.subscription.deleted',
      data: { object: { metadata: { orgId: 'org-1' }, id: 'sub_123' } },
    });
    await handler.handleWebhook(Buffer.from('{}'), 'sig');
    expect(mockPrisma.organization.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ plan: 'starter' }) })
    );
  });

  it('sets subscriptionStatus to past_due on payment_failed', async () => {
    mockStripe.webhooks.constructEvent.mockReturnValue({
      type: 'invoice.payment_failed',
      data: { object: { customer: 'cus_123', id: 'in_123' } },
    });
    await handler.handleWebhook(Buffer.from('{}'), 'sig');
    expect(mockPrisma.organization.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { subscriptionStatus: 'past_due' } })
    );
  });

  it('ignores unhandled event types gracefully', async () => {
    mockStripe.webhooks.constructEvent.mockReturnValue({
      type: 'payment_intent.created',
      data: { object: {} },
    });
    await expect(handler.handleWebhook(Buffer.from('{}'), 'sig')).resolves.not.toThrow();
    expect(mockPrisma.organization.update).not.toHaveBeenCalled();
  });
});
