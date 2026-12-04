import React from 'react';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from '@/components/ui/breadcrumb';
import Jobs from './sections/jobs';
import { PlanUsageCounter } from '@/components/billing/plan-usage-counter';

export default function JobLists() {
  return (
    <div>
      <div className=" py-spacing-lg px-spacing-4xl border-b border-border-gray-secondary">
        <Breadcrumb className=" min-h-10 flex items-center">
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbPage className="text-label-sm font-label-sm-strong! py-spacing-2xs px-spacing-md rounded-md bg-bg-brand-soft-primary text-text-brand-primary">
                Job Listing
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>
      <div className=" p-spacing-4xl">
        <Jobs
          title="My Jobs"
          description="Create and View all your Jobs"
          actions={<PlanUsageCounter limitKey="liveJobs" />}
        />
      </div>
    </div>
  );
}
