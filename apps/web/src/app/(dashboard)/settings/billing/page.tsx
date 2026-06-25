// apps/web/src/app/(dashboard)/settings/billing/page.tsx
'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { UpgradeModal } from '@/components/billing/upgrade-modal';
import { CreditCard, ExternalLink } from 'lucide-react';

export default function BillingSettingsPage() {
  const [usage, setUsage] = useState<any>(null);
  const [subscription, setSubscription] = useState<any>(null);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch('/api/organizations/me/usage').then(r => r.json()),
      fetch('/api/billing/subscription').then(r => r.json()),
    ]).then(([u, s]) => {
      setUsage(u.data);
      setSubscription(s.data);
    });
  }, []);

  const openPortal = async () => {
    setPortalLoading(true);
    const res = await fetch('/api/billing/portal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ returnUrl: window.location.href }),
    });
    const data = await res.json();
    if (data.data?.url) window.location.href = data.data.url;
    setPortalLoading(false);
  };

  if (!usage || !subscription) {
    return <div className="animate-pulse h-64 bg-slate-800 rounded-xl" />;
  }

  const planLabels: Record<string, string> = {
    free: 'Free Trial',
    starter: 'Starter — $299/mo',
    growth: 'Growth — $799/mo',
    pro: 'Pro — $1,999/mo',
  };

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Current Plan */}
      <div className="rounded-xl border border-slate-700 bg-slate-800 p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-slate-400 text-sm">Current Plan</p>
            <p className="text-white text-xl font-semibold mt-1">
              {planLabels[subscription.plan] ?? subscription.plan}
            </p>
            <p className="text-slate-400 text-sm mt-1 capitalize">
              Status: {subscription.status}
              {subscription.currentPeriodEnd && (
                <> · Renews {new Date(subscription.currentPeriodEnd).toLocaleDateString()}</>
              )}
            </p>
          </div>
          <div className="flex gap-3">
            {subscription.hasPaymentMethod && (
              <Button variant="outline" onClick={openPortal} disabled={portalLoading}
                className="border-slate-600 text-slate-300 hover:bg-slate-700">
                <CreditCard className="w-4 h-4 mr-2" />
                {portalLoading ? 'Opening...' : 'Manage Billing'}
                <ExternalLink className="w-3 h-3 ml-2" />
              </Button>
            )}
            {subscription.plan !== 'pro' && (
              <Button onClick={() => setUpgradeOpen(true)}
                className="bg-blue-600 hover:bg-blue-500 text-white">
                Upgrade Plan
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Usage Meters */}
      <div className="rounded-xl border border-slate-700 bg-slate-800 p-6 space-y-5">
        <p className="text-white font-semibold">Usage This Period</p>

        {[
          { label: 'Documents', key: 'documents' },
          { label: 'Jurisdictions', key: 'jurisdictions' },
          { label: 'Team Members', key: 'members' },
        ].map(({ label, key }) => {
          const u = usage.usage[key];
          const pct = u.percentUsed;
          const limitStr = u.limit === null ? 'Unlimited' : u.limit;
          return (
            <div key={key}>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-slate-300">{label}</span>
                <span className={pct >= 90 ? 'text-red-400' : pct >= 75 ? 'text-amber-400' : 'text-slate-400'}>
                  {u.current} / {limitStr}
                </span>
              </div>
              <Progress
                value={u.limit === null ? 0 : pct}
                className={`h-2 ${pct >= 90 ? '[&>div]:bg-red-500' : pct >= 75 ? '[&>div]:bg-amber-500' : '[&>div]:bg-blue-500'}`}
              />
            </div>
          );
        })}
      </div>

      <UpgradeModal
        open={upgradeOpen}
        onClose={() => setUpgradeOpen(false)}
        currentPlan={subscription.plan}
        reason="documents"
        returnUrl={`${window.location.origin}/dashboard/settings/billing`}
      />
    </div>
  );
}
