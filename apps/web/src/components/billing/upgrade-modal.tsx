// apps/web/src/components/billing/upgrade-modal.tsx
'use client';

import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Zap, Shield, Building2, Loader2 } from 'lucide-react';

const PLANS = {
  starter: {
    name: 'Starter',
    price: '$299',
    icon: Zap,
    color: 'bg-blue-500',
    features: ['100 documents', '1 jurisdiction', '3 team members', 'Email support'],
  },
  growth: {
    name: 'Growth',
    price: '$799',
    icon: Shield,
    color: 'bg-purple-500',
    features: ['500 documents', '3 jurisdictions', '10 team members', 'Priority support', 'API access'],
  },
  pro: {
    name: 'Pro',
    price: '$1,999',
    icon: Building2,
    color: 'bg-amber-500',
    features: ['Unlimited documents', '5 jurisdictions', 'Unlimited members', 'Dedicated support', 'White-label reports', 'SLA guarantee'],
  },
} as const;

interface UpgradeModalProps {
  open: boolean;
  onClose: () => void;
  currentPlan: string;
  reason: 'documents' | 'jurisdictions' | 'members';
  returnUrl?: string;
}

export function UpgradeModal({ open, onClose, currentPlan, reason, returnUrl }: UpgradeModalProps) {
  const [loading, setLoading] = useState<string | null>(null);

  const reasonMessages = {
    documents: "You've reached your document limit.",
    jurisdictions: "You've reached your jurisdiction limit.",
    members: "You've reached your team member limit.",
  };

  const handleUpgrade = async (plan: 'starter' | 'growth' | 'pro') => {
    setLoading(plan);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan,
          returnUrl: returnUrl ?? window.location.href,
        }),
      });
      const data = await res.json();
      if (data.success && data.data.url) {
        window.location.href = data.data.url;
      }
    } catch (error) {
      console.error('Checkout error:', error);
    } finally {
      setLoading(null);
    }
  };

  const availablePlans = Object.entries(PLANS).filter(
    ([key]) => key !== currentPlan
  ) as [keyof typeof PLANS, typeof PLANS[keyof typeof PLANS]][];

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl bg-slate-900 border-slate-700">
        <DialogHeader>
          <DialogTitle className="text-white text-xl">Upgrade Your Plan</DialogTitle>
          <DialogDescription className="text-slate-400">
            {reasonMessages[reason]} Upgrade to continue growing with Regdar.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
          {availablePlans.map(([key, plan]) => {
            const Icon = plan.icon;
            const isLoading = loading === key;

            return (
              <div
                key={key}
                className="rounded-xl border border-slate-700 bg-slate-800 p-5 flex flex-col gap-4"
              >
                <div className="flex items-center gap-3">
                  <div className={`${plan.color} p-2 rounded-lg`}>
                    <Icon className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <p className="font-semibold text-white">{plan.name}</p>
                    <p className="text-slate-400 text-sm">{plan.price}/mo</p>
                  </div>
                </div>

                <ul className="flex flex-col gap-2">
                  {plan.features.map(f => (
                    <li key={f} className="text-slate-300 text-sm flex items-center gap-2">
                      <span className="text-blue-400">✓</span> {f}
                    </li>
                  ))}
                </ul>

                <Button
                  className="w-full mt-auto bg-blue-600 hover:bg-blue-500 text-white"
                  onClick={() => handleUpgrade(key)}
                  disabled={!!loading}
                >
                  {isLoading ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Processing...</>
                  ) : (
                    `Upgrade to ${plan.name}`
                  )}
                </Button>
              </div>
            );
          })}
        </div>

        <p className="text-slate-500 text-xs text-center mt-2">
          Secure payment via Stripe. Cancel anytime. No hidden fees.
        </p>
      </DialogContent>
    </Dialog>
  );
}
