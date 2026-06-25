import { ReactNode } from 'react';

export const metadata = {
  title: 'Regdar — Automated Regulatory Compliance for Modern Teams',
  description:
    'Regdar monitors global regulations, auto-maps impact to your documents, and keeps your team aligned — all in one place.',
};

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
