'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { useOrganization } from '@/hooks/use-organization';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import LoadingSpinner from '@/components/shared/loading-spinner';
import { JURISDICTIONS } from '@/lib/constants';
import { CheckCircle2, Shield } from 'lucide-react';

export default function SettingsPage() {
  const { organization, isLoading, updateJurisdictions, isUpdating } = useOrganization();
  const [selectedJurisdictions, setSelectedJurisdictions] = useState<string[]>([]);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const searchParams = useSearchParams();

  useEffect(() => {
    if (searchParams.get('checkout') === 'success') {
      const plan = searchParams.get('plan');
      toast.success(`Successfully upgraded to ${plan} plan! Your new limits are now active.`);
      // Clean URL
      window.history.replaceState({}, '', '/settings');
    }
    if (searchParams.get('checkout') === 'cancelled') {
      toast.info('Checkout cancelled. Your plan was not changed.');
      window.history.replaceState({}, '', '/settings');
    }
  }, [searchParams]);

  useEffect(() => {
    if (organization?.jurisdictions) {
      setSelectedJurisdictions(organization.jurisdictions);
    }
  }, [organization]);

  const handleCheckboxChange = (code: string) => {
    setSelectedJurisdictions((prev) =>
      prev.includes(code)
        ? prev.filter((item) => item !== code)
        : [...prev, code],
    );
  };

  const handleSave = async () => {
    try {
      await updateJurisdictions(selectedJurisdictions);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      console.error(err);
    }
  };

  if (isLoading) {
    return <LoadingSpinner size="lg" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          Organization Settings
        </h1>
        <p className="text-muted mt-1">
          Monitored regions and organization properties.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-2 bg-card border border-border">
          <CardHeader>
            <CardTitle>Monitored Jurisdictions</CardTitle>
            <CardDescription>
              Select the compliance regions you want to actively monitor for
              regulatory updates.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              {JURISDICTIONS.map((j) => {
                const isChecked = selectedJurisdictions.includes(j.code);

                return (
                  <div
                    key={j.code}
                    onClick={() => handleCheckboxChange(j.code)}
                    className={`flex items-center justify-between p-4 rounded-lg border cursor-pointer select-none transition ${
                      isChecked
                        ? 'border-accent bg-accent/5'
                        : 'border-border bg-slate-950/20 hover:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center space-x-3">
                      <span className="text-2xl">{j.flag}</span>
                      <div>
                        <p className="font-semibold text-sm text-foreground">
                          {j.name}
                        </p>
                        <p className="text-xs text-muted font-mono">
                          {j.code}
                        </p>
                      </div>
                    </div>
                    <div
                      className={`w-5 h-5 rounded border flex items-center justify-center transition ${
                        isChecked
                          ? 'border-accent bg-accent text-white'
                          : 'border-slate-700 bg-transparent'
                      }`}
                    >
                      {isChecked && (
                        <div className="w-2 h-2 bg-white rounded-full" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-border">
              {saveSuccess ? (
                <span className="flex items-center text-xs text-success font-semibold">
                  <CheckCircle2 className="w-4 h-4 mr-1.5" /> Settings saved
                  successfully!
                </span>
              ) : (
                <span />
              )}
              <Button
                variant="primary"
                onClick={handleSave}
                disabled={isUpdating}
              >
                {isUpdating ? 'Saving...' : 'Save Settings'}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border border-border h-fit">
          <CardHeader>
            <CardTitle>Subscription Plan</CardTitle>
            <CardDescription>Your current billing tier and limits</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center space-x-3 p-4 bg-slate-950/25 border border-border rounded-lg">
              <Shield className="w-10 h-10 text-accent" />
              <div>
                <p className="font-bold text-base capitalize text-foreground">
                  {organization?.plan || 'free'} Plan
                </p>
                <p className="text-xs text-muted">Active Subscription</p>
              </div>
            </div>

            <div className="border-t border-border pt-4 space-y-3">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-muted">Organization ID</span>
                <span
                  className="text-foreground font-mono truncate max-w-[120px]"
                  title={organization?.id}
                >
                  {organization?.id || '-'}
                </span>
              </div>
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-muted">Clerk Org ID</span>
                <span
                  className="text-foreground font-mono truncate max-w-[120px]"
                  title={organization?.clerkOrgId}
                >
                  {organization?.clerkOrgId || '-'}
                </span>
              </div>
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-muted">Name</span>
                <span className="text-foreground font-semibold truncate max-w-[120px]">
                  {organization?.name || '-'}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
