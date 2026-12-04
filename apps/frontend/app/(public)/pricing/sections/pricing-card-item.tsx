'use client';
import { cn } from '@/lib/utils';
import { Flame } from 'lucide-react';
import Link from 'next/link';
import React from 'react';

const buttonClass =
  'text-label-sm rounded-lg font-label-sm-strong! flex items-center h-10 justify-center gap-spacing-xs py-spacing-xl px-spacing-3xl bg-bg-brand-solid-primary text-text-white w-full';

export default function PricingCardItem({
  title,
  subtitle,
  price,
  priceUnit,
  note,
  isPopular = false,
  buttonText,
  href,
  contactSales = false,
}: {
  title: string;
  subtitle: string | null;
  price: string | null;
  priceUnit: string;
  note: string | null;
  isPopular?: boolean;
  buttonText: string;
  /** No link shows the button disabled. */
  href: string | null;
  contactSales?: boolean;
}) {
  return (
    <div
      className={cn(
        'bg-bg-gray-soft-primary h-full rounded-2xl p-spacing-4xl border border-border-gray-secondary space-y-spacing-4xl shadow-xs',
        isPopular && ' border-border-brand-primary',
      )}
    >
      <div className="space-y-spacing-4xl">
        <div className="space-y-spacing-2xs">
          <div className=" flex items-center justify-between gap-spacing-xl">
            <p className="text-label-md font-label-md-strong! text-text-gray-primary">
              {title}
            </p>
            {isPopular && (
              <span className="text-label-xs font-label-xs-strong!  h-5 whitespace-nowrap inline-flex items-center gap-spacing-2xs px-spacing-sm py-spacing-3xs rounded-md border border-others-brand-light bg-others-brand-brand-zero">
                <Flame className="text-others-brand-default size-3" />
                <span className="text-others-brand-dark">Most Popular</span>
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-label-sm text-text-gray-tertiary">{subtitle}</p>
          )}
        </div>

        <div className="flex items-end gap-spacing-2xs">
          <h3 className=" text-heading-lg font-heading-lg-strong! text-text-gray-secondary">
            {price ?? 'Custom'}
          </h3>
          {price && (
            <span className="text-label-sm text-text-gray-quaternary">
              {priceUnit}
            </span>
          )}
        </div>
      </div>

      <div className="space-y-spacing-xl">
        {href ? (
          <Link href={href} className={buttonClass}>
            {buttonText}
          </Link>
        ) : (
          <button
            type="button"
            disabled
            className={cn(buttonClass, 'opacity-50 cursor-not-allowed')}
          >
            {buttonText}
          </button>
        )}

        {contactSales && (
          <p className="text-center text-label-xs text-text-gray-tertiary">
            or,{' '}
            <Link
              href="/contact"
              className="font-label-xs-strong! text-text-gray-primary hover:text-text-brand-primary underline-offset-2 hover:underline"
            >
              Contact Sales
            </Link>
          </p>
        )}

        {note && (
          <p className="text-center text-label-xs text-text-gray-quaternary leading-relaxed">
            {note}
          </p>
        )}
      </div>
    </div>
  );
}
