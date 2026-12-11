import React from 'react';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';

export interface DashboardTab {
  value: string;
  label: string;
}

export default function DashboardTabsList({ tabs }: { tabs: DashboardTab[] }) {
  return (
    <TabsList className="bg-bg-gray-soft-secondary border border-border-gray-secondary h-11 p-1 rounded-xl w-fit justify-start">
      {tabs.map(({ value, label }) => (
        <TabsTrigger
          key={value}
          value={value}
          className="px-spacing-2xl text-label-sm font-label-sm-strong! flex-0 rounded-lg data-[state=active]:shadow-xs data-[state=active]:bg-bg-white data-[state=active]:text-text-gray-primary text-text-gray-quaternary cursor-pointer"
        >
          {label}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}
