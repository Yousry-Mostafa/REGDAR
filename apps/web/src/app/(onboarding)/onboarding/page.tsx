import { OnboardingWizard } from '@/components/onboarding/onboarding-wizard';

export const metadata = {
  title: 'Get Started — Regdar',
  description: 'Set up your compliance workspace with Regdar in a few quick steps.',
};

export default function OnboardingPage() {
  return <OnboardingWizard />;
}
