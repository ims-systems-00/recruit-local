'use client';

import React, { useMemo } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Logo from '@/public/images/logo.svg';
import UpgradePlanBreadcrumb from '../components/upgrade-plan-breadcrumb';
import {
  formatCurrencyFixed,
  useUpgradePlan,
} from '../context/upgrade-plan-context';
import { InvoiceRecord } from '../types';

export default function InvoicePage() {
  const router = useRouter();
  const {
    invoiceRecord,
    selectedPlan,
    billingCycle,
    planPayableToday,
    selectedMonthlyAddons,
    selectedOneOffAddons,
    subtotalBeforeVat,
    vatAmount,
    totalPayableToday,
    checkoutForm,
  } = useUpgradePlan();

  const invoice: InvoiceRecord = useMemo(() => {
    if (invoiceRecord) return invoiceRecord;

    const now = new Date();
    const nextMonth = new Date(now);
    if (billingCycle === 'yearly' && !selectedPlan.isOneTime) {
      nextMonth.setFullYear(nextMonth.getFullYear() + 1);
    } else {
      nextMonth.setMonth(nextMonth.getMonth() + 1);
    }

    const fmtShort = (d: Date) =>
      d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    const fmtLong = (d: Date) =>
      d.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });

    const startShort = fmtShort(now);
    const endShort = fmtShort(nextMonth);

    return {
      invoiceNo: '131552ZDF',
      transactionId: 'TXN-83920182',
      paymentStatus: 'Paid',
      paymentVia: 'Visa •••• 1234',
      paymentDate: startShort,
      issuedDate: startShort,
      validFrom: fmtLong(now),
      validUntil: fmtLong(nextMonth),
      planName: selectedPlan.name,
      billingCycle,
      billedToName: checkoutForm.cardHolderName || 'Recruiter Account',
      billedToOrg: checkoutForm.organizationName || 'Organization',
      billedToEmail: checkoutForm.email || 'recruiter@example.com',
      items: [
        {
          id: selectedPlan.id,
          description: `${selectedPlan.name} Package Subscription`,
          servicePeriod: `Service Period : ${startShort} - ${endShort}`,
          qty: 1,
          unitPrice: planPayableToday,
          tax: Number((planPayableToday * 0.2).toFixed(2)),
          total: Number((planPayableToday * 1.2).toFixed(2)),
        },
        ...[...selectedMonthlyAddons, ...selectedOneOffAddons].map((entry) => {
          const tax = Number((entry.lineTotal * 0.2).toFixed(2));
          return {
            id: entry.addon.id,
            description: entry.addon.name,
            servicePeriod:
              entry.addon.category === 'monthly'
                ? `Monthly Add-on : ${startShort} - ${endShort}`
                : 'One-off Add-on',
            qty: entry.qty,
            unitPrice: entry.unitPrice,
            tax,
            total: Number((entry.lineTotal + tax).toFixed(2)),
            isQuote: entry.addon.isQuote,
          };
        }),
      ],
      subtotal: subtotalBeforeVat,
      vat: vatAmount,
      totalPaid: totalPayableToday,
    };
  }, [
    invoiceRecord,
    selectedPlan,
    billingCycle,
    planPayableToday,
    selectedMonthlyAddons,
    selectedOneOffAddons,
    subtotalBeforeVat,
    vatAmount,
    totalPayableToday,
    checkoutForm,
  ]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div>
      <style>{`
        @media print {
          [data-slot='sidebar'],
          [data-slot='sidebar-gap'],
          header,
          .no-print {
            display: none !important;
          }
          body {
            background: #ffffff !important;
          }
        }
      `}</style>

      <div className="no-print">
        <UpgradePlanBreadcrumb
          segments={[
            { label: 'Upgrade Plan', href: '/recruiter/upgrade-plan' },
            { label: 'Explore more plans', href: '/recruiter/upgrade-plan/plans' },
            { label: 'Checkout', href: '/recruiter/upgrade-plan/checkout' },
            { label: 'Invoice' },
          ]}
        />
      </div>

      <div className="p-spacing-4xl max-w-[900px] mx-auto space-y-spacing-3xl">
        {/* Top Action Bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-spacing-xl">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push('/recruiter/upgrade-plan')}
            className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! cursor-pointer"
          >
            <ArrowLeft className="size-4" />
            <span>Back to Recruit Local</span>
          </Button>
          <div className="flex items-center gap-spacing-xl">
            <Button
              type="button"
              variant="outline"
              onClick={handlePrint}
              className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! cursor-pointer"
            >
              <Printer className="size-4" />
              <span>Print</span>
            </Button>
            <Button
              type="button"
              onClick={handlePrint}
              className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
            >
              <Download className="size-4" />
              <span>Download PDF</span>
            </Button>
          </div>
        </div>

        {/* Exact Invoice Paper Layout */}
        <div className="bg-bg-white border border-border-gray-secondary shadow-xs px-spacing-6xl py-spacing-6xl min-h-[860px] flex flex-col justify-between print:border-0 print:shadow-none print:p-0 print:min-h-0">
          <div className="space-y-spacing-5xl">
            {/* Top Header: Title + Stacked Logo */}
            <div className="flex items-start justify-between gap-spacing-2xl">
              <h1 className="text-[32px]! leading-[40px]! font-semibold! text-text-gray-primary tracking-tight">
                Invoice
              </h1>
              <Image
                src={Logo}
                alt="Recruit Local"
                width={96}
                height={52}
                className="h-[52px] w-auto object-contain"
                priority
              />
            </div>

            {/* Metadata Grid (both columns left-aligned) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-4xl text-body-xs leading-relaxed">
              <div className="space-y-spacing-2xs text-text-gray-secondary">
                <p>Invoice No : {invoice.invoiceNo}</p>
                <p>
                  Payment Status :{' '}
                  <span className="font-body-xs-strong! text-text-brand-primary">
                    {invoice.paymentStatus}
                  </span>
                </p>
                <p>Payment Via : {invoice.paymentVia}</p>
                <p>Transaction ID : {invoice.transactionId}</p>
              </div>

              <div className="space-y-spacing-2xs text-text-gray-secondary">
                <p>Payment Date : {invoice.paymentDate}</p>
                <p>Issued date : {invoice.issuedDate}</p>
              </div>
            </div>

            {/* From / Billed To Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-4xl text-body-xs">
              <div className="space-y-spacing-2xs">
                <p className="text-text-gray-tertiary mb-spacing-xs">From</p>
                <p className="text-label-md font-label-md-strong! text-text-gray-primary">
                  Recruit Local
                </p>
                <p className="text-text-gray-secondary">
                  Oldham, Great Manchester UK
                </p>
                <p className="text-text-gray-secondary italic underline">
                  Recruitlocal@support.com
                </p>
                <p className="text-text-gray-secondary underline">
                  www.Recruitlocal.com
                </p>
              </div>

              <div className="space-y-spacing-2xs">
                <p className="text-text-gray-tertiary mb-spacing-xs">
                  Billed To:
                </p>
                <p className="text-label-md font-label-md-strong! text-text-gray-primary">
                  {invoice.billedToName}
                </p>
                <p className="text-text-gray-secondary underline">
                  {invoice.billedToEmail}
                </p>
                <p className="text-text-gray-secondary">
                  {invoice.billedToOrg}
                </p>
              </div>
            </div>

            {/* Line Items Table + Summary */}
            <div className="pt-spacing-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border-gray-secondary">
                      <th className="py-spacing-lg pr-spacing-xl text-label-sm font-label-sm-strong! text-text-gray-primary">
                        Description
                      </th>
                      <th className="py-spacing-lg px-spacing-xl text-center text-label-xs font-label-xs-base! text-text-gray-secondary">
                        Qty.
                      </th>
                      <th className="py-spacing-lg px-spacing-xl text-right text-label-xs font-label-xs-base! text-text-gray-secondary">
                        Unit Price
                      </th>
                      <th className="py-spacing-lg px-spacing-xl text-right text-label-xs font-label-xs-base! text-text-gray-secondary">
                        Tax
                      </th>
                      <th className="py-spacing-lg pl-spacing-xl text-right text-label-xs font-label-xs-base! text-text-gray-secondary">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-gray-secondary border-b border-border-gray-secondary">
                    {invoice.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-spacing-2xl pr-spacing-xl">
                          <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                            {item.description}
                          </p>
                          {item.servicePeriod && (
                            <p className="text-body-xs text-text-gray-secondary mt-spacing-xs">
                              {item.servicePeriod}
                            </p>
                          )}
                        </td>
                        <td className="py-spacing-2xl px-spacing-xl text-center text-body-xs text-text-gray-secondary align-middle">
                          {item.qty}
                        </td>
                        <td className="py-spacing-2xl px-spacing-xl text-right text-body-xs text-text-gray-secondary align-middle">
                          {item.isQuote
                            ? 'Quote'
                            : formatCurrencyFixed(item.unitPrice)}
                        </td>
                        <td className="py-spacing-2xl px-spacing-xl text-right text-body-xs text-text-gray-secondary align-middle">
                          {item.isQuote
                            ? '-'
                            : formatCurrencyFixed(item.tax)}
                        </td>
                        <td className="py-spacing-2xl pl-spacing-xl text-right text-body-xs text-text-gray-secondary align-middle">
                          {item.isQuote
                            ? 'Quote'
                            : formatCurrencyFixed(item.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Summary */}
              <div className="pt-spacing-2xl space-y-spacing-lg">
                <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                  Summary
                </p>
                <div className="space-y-spacing-md text-body-xs">
                  <div className="flex items-center justify-between text-text-gray-secondary">
                    <span>Sub total</span>
                    <span>{formatCurrencyFixed(invoice.subtotal)}</span>
                  </div>
                  <div className="flex items-center justify-between text-text-gray-secondary">
                    <span>Sales Tax</span>
                    <span>{formatCurrencyFixed(invoice.vat)}</span>
                  </div>
                  <div className="flex items-center justify-between text-text-gray-secondary">
                    <span>Amount Paid</span>
                    <span className="font-body-xs-strong! text-text-gray-primary">
                      {formatCurrencyFixed(invoice.totalPaid)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Activation Footer */}
          <div className="mt-spacing-8xl grid grid-cols-1 sm:grid-cols-2 gap-spacing-4xl border-t border-border-gray-secondary pt-spacing-2xl text-body-xs">
            <div className="space-y-spacing-2xs">
              <p className="font-body-xs-strong! text-text-gray-primary">
                Your {invoice.planName.toLowerCase()} package is successfully
                activated
              </p>
              <p className="text-text-gray-secondary">
                Access is valid from {invoice.validFrom} to{' '}
                {invoice.validUntil}
              </p>
            </div>
            <div className="space-y-spacing-2xs text-text-gray-secondary">
              <p>Thank you for your purchase</p>
              <p>
                This invoice is automatically generated and does not require a
                signature
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
