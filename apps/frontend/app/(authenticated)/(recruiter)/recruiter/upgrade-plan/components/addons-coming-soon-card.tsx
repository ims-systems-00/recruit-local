'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Button } from '@/components/ui/button';
import { AddonItem } from '../types';

/** onBuy is left out for people who can't buy, who see cannotBuyNote instead. */
export default function AddonsComingSoonCard({
  title,
  addons,
  defaultOpen = true,
  onBuy,
  cannotBuyNote = 'Ask your admin',
}: {
  title: string;
  addons: AddonItem[];
  defaultOpen?: boolean;
  onBuy?: (addon: AddonItem) => void;
  cannotBuyNote?: string;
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
                    {!addon.buyable && (
                      <span className="inline-flex items-center rounded-md border border-border-gray-secondary bg-bg-gray-soft-secondary px-spacing-sm py-spacing-3xs text-label-xs font-label-xs-strong! text-text-gray-tertiary">
                        Coming soon
                      </span>
                    )}
                  </div>
                  <p className="text-body-xs text-text-gray-tertiary">
                    {addon.description}
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-end gap-spacing-md shrink-0">
                <div className="flex flex-col items-end">
                  <span className="text-label-sm font-label-sm-strong! text-text-gray-secondary">
                    {addon.priceLabel}
                  </span>
                  {addon.priceNote && (
                    <span className="text-body-xs text-text-gray-tertiary">
                      {addon.priceNote}
                    </span>
                  )}
                </div>
                {addon.buyable &&
                  (onBuy ? (
                    <Button
                      type="button"
                      onClick={() => onBuy(addon)}
                      className="h-8 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! px-spacing-xl hover:bg-bg-brand-solid-primary/90 cursor-pointer"
                    >
                      Buy
                    </Button>
                  ) : (
                    <span className="text-body-xs text-text-gray-tertiary">
                      {cannotBuyNote}
                    </span>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
