'use client';

import React from 'react';
import Link from 'next/link';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';

export interface UpgradeBreadcrumbSegment {
  label: string;
  href?: string;
}

export default function UpgradePlanBreadcrumb({
  segments,
  className,
}: {
  segments: UpgradeBreadcrumbSegment[];
  className?: string;
}) {
  return (
    <div
      className={`py-spacing-lg px-spacing-4xl border-b border-border-gray-secondary ${className || ''}`}
    >
      <Breadcrumb className="min-h-10 flex items-center">
        <BreadcrumbList>
          {segments.map((segment, index) => {
            const isLast = index === segments.length - 1;
            return (
              <React.Fragment key={segment.label}>
                {index > 0 && (
                  <BreadcrumbSeparator className="text-fg-gray-tertiary" />
                )}
                <BreadcrumbItem>
                  {isLast ? (
                    <BreadcrumbPage className="text-label-sm font-label-sm-strong! py-spacing-2xs px-spacing-md rounded-md bg-bg-brand-soft-primary text-text-brand-primary">
                      {segment.label}
                    </BreadcrumbPage>
                  ) : segment.href ? (
                    <Link
                      href={segment.href}
                      className="text-label-sm font-label-sm-strong! text-text-gray-quaternary hover:text-text-gray-primary transition-colors"
                    >
                      {segment.label}
                    </Link>
                  ) : (
                    <span className="text-label-sm font-label-sm-strong! text-text-gray-quaternary">
                      {segment.label}
                    </span>
                  )}
                </BreadcrumbItem>
              </React.Fragment>
            );
          })}
        </BreadcrumbList>
      </Breadcrumb>
    </div>
  );
}
