'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { StepIndicator } from './step-indicator';
import { StepWelcome } from './steps/step-welcome';
import { StepJurisdictions } from './steps/step-jurisdictions';
import { StepUpload } from './steps/step-upload';
import { StepInvite } from './steps/step-invite';

const STEP_LABELS = ['Welcome', 'Jurisdictions', 'Documents', 'Team'];

interface WizardData {
  jurisdictions: string[];
  files: string[];
  invites: string[];
}

export function OnboardingWizard() {
  const router = useRouter();
  const { getToken } = useAuth();
  const [step, setStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [data, setData] = useState<WizardData>({
    jurisdictions: [],
    files: [],
    invites: [],
  });

  function next() {
    setStep((s) => Math.min(s + 1, STEP_LABELS.length - 1));
  }
  function back() {
    setStep((s) => Math.max(s - 1, 0));
  }

  async function finish(inviteData: { invites: string[] }) {
    const finalData = { ...data, invites: inviteData.invites };
    setIsSubmitting(true);
    try {
      const token = await getToken();

      // 1. Save selected jurisdictions
      if (finalData.jurisdictions.length > 0) {
        await fetch('/api/onboarding/jurisdictions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ jurisdictions: finalData.jurisdictions }),
        });
      }

      // 2. Send team invites
      if (finalData.invites.length > 0) {
        await fetch('/api/onboarding/invite', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ emails: finalData.invites }),
        });
      }

      // 3. Mark onboarding complete
      await fetch('/api/onboarding/complete', {
        method: 'POST',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      router.push('/dashboard');
    } catch (err) {
      console.error('Onboarding completion error:', err);
      // Navigate anyway — do not block the user
      router.push('/dashboard');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl space-y-8">
        {/* Brand */}
        <div className="text-center">
          <span className="text-2xl font-bold text-white tracking-tight">
            reg<span className="text-blue-400">dar</span>
          </span>
        </div>

        {/* Step indicator */}
        <StepIndicator steps={STEP_LABELS} current={step} />

        {/* Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl">
          {step === 0 && <StepWelcome onNext={next} />}

          {step === 1 && (
            <StepJurisdictions
              onNext={(d) => {
                setData((prev) => ({ ...prev, jurisdictions: d.jurisdictions }));
                next();
              }}
              onBack={back}
            />
          )}

          {step === 2 && (
            <StepUpload
              onNext={(d) => {
                setData((prev) => ({ ...prev, files: d.files }));
                next();
              }}
              onBack={back}
            />
          )}

          {step === 3 && (
            <StepInvite
              onNext={finish}
              onBack={back}
              isSubmitting={isSubmitting}
            />
          )}
        </div>

        {/* Progress label */}
        <p className="text-center text-xs text-slate-600">
          Step {step + 1} of {STEP_LABELS.length}
        </p>
      </div>
    </div>
  );
}
