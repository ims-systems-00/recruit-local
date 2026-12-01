import type { Metadata } from 'next';
import { UpgradePlanProvider } from './context/upgrade-plan-context';

export const metadata: Metadata = {
  title: 'Upgrade Plan',
};

export default function UpgradePlanLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <UpgradePlanProvider>{children}</UpgradePlanProvider>;
}
