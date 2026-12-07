'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { AddonItem } from '../types';

export default function AddonsComingSoonCard({
  title,
  addons,
  defaultOpen = true,
}: {
  title: string;
  addons: AddonItem[];
  defaultOpen?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <Collapsible
      open={isOpen}
      onOpenChange={setIsOpen}
      className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs"
    >
      <CollapsibleTrigger className="flex w-full items-center justify-between gap-spacing-xl text-left cursor-pointer">
        <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
          {title}
        </h3>
        <span className="text-fg-gray-tertiary hover:text-text-gray-primary transition-colors">
          {isOpen ? (
            <ChevronUp className="size-4" />
          ) : (
            <ChevronDown className="size-4" />
          )}
        </span>
      </CollapsibleTrigger>

      <CollapsibleContent className="mt-spacing-3xl">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-spacing-xl">
          {addons.map((addon, idx) => (
            <div
              key={addon.id}
              className="rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-2xl flex items-start justify-between gap-spacing-lg"
            >
              <div className="flex items-start gap-spacing-xl min-w-0">
                <span className="text-label-sm font-label-sm-strong! text-text-brand-primary tabular-nums pt-0.5">
                  {idx + 1}
                </span>
                <div className="space-y-spacing-3xs min-w-0">
                  <div className="flex items-center gap-spacing-sm flex-wrap">
                    <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                      {addon.name}
                    </p>
                    <span className="inline-flex items-center rounded-md border border-border-gray-secondary bg-bg-gray-soft-secondary px-spacing-sm py-spacing-3xs text-label-xs font-label-xs-strong! text-text-gray-tertiary">
                      Coming soon
                    </span>
                  </div>
                  <p className="text-body-xs text-text-gray-tertiary">
                    {addon.description}
                  </p>
                </div>
              </div>

              <span className="text-label-sm font-label-sm-strong! text-text-gray-secondary shrink-0">
                {addon.priceLabel}
              </span>
            </div>
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
