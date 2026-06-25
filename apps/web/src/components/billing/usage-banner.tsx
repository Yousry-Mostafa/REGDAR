// apps/web/src/components/billing/usage-banner.tsx
'use client';

import { useState, useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { UpgradeModal } from './upgrade-modal';

interface UsageData {
  plan: string;
  usage: {
    documents: { current: number; limit: number | null; percentUsed: number };
    jurisdictions: { current: number; limit: number | null; percentUsed: number };
    members: { current: number; limit: number | null; percentUsed: number };
  };
}

export function UsageBanner() {
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<'documents' | 'jurisdictions' | 'members' | null>(null);

  useEffect(() => {
    fetch('/api/organizations/me/usage')
      .then(r => r.json())
      .then(d => setUsage(d.data))
      .catch(() => null);
  }, []);

  if (!usage || dismissed) return null;

  const warnings: { key: 'documents' | 'jurisdictions' | 'members'; label: string }[] = [];

  if (usage.usage.documents.percentUsed >= 80)
    warnings.push({ key: 'documents', label: `${usage.usage.documents.percentUsed}% of document limit used` });
  if (usage.usage.jurisdictions.percentUsed >= 100)
    warnings.push({ key: 'jurisdictions', label: 'Jurisdiction limit reached' });
  if (usage.usage.members.percentUsed >= 100)
    warnings.push({ key: 'members', label: 'Member limit reached' });

  if (warnings.length === 0) return null;

  return (
    <>
      <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg px-4 py-3 flex items-center justify-between gap-4 mx-6 mt-4">
        <div className="flex items-center gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {warnings.map(w => (
              <span key={w.key} className="text-amber-300 text-sm">
                {w.label}.{' '}
                <button
                  className="underline hover:text-amber-200"
                  onClick={() => setUpgradeReason(w.key)}
                >
                  Upgrade
                </button>
              </span>
            ))}
          </div>
        </div>
        <button onClick={() => setDismissed(true)} className="text-amber-400 hover:text-amber-300">
          <X className="w-4 h-4" />
        </button>
      </div>

      <UpgradeModal
        open={!!upgradeReason}
        onClose={() => setUpgradeReason(null)}
        currentPlan={usage.plan}
        reason={upgradeReason ?? 'documents'}
      />
    </>
  );
}
