'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Resolver, useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import {
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileText,
  Landmark,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import UpgradePlanBreadcrumb from '../components/upgrade-plan-breadcrumb';
import {
  formatCurrencyFixed,
  useUpgradePlan,
} from '../context/upgrade-plan-context';
import { CardBrand, InvoiceRecord, PaymentMethodType } from '../types';
import {
  BuyerInfoFormValues,
  buyerInfoSchema,
  PaymentMethodFormValues,
  paymentMethodSchema,
} from '../upgrade-plan.schema';

const MONTHS = [
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
  '11',
  '12',
];

function CardBrandLogo({ brand }: { brand: CardBrand }) {
  if (brand === 'visa') {
    return (
      <span className="font-bold tracking-tight text-xs text-[#1A1F71]">
        VISA
      </span>
    );
  }
  if (brand === 'paypal') {
    return (
      <span className="font-bold italic text-xs text-[#003087]">PayPal</span>
    );
  }
  return (
    <span className="inline-flex items-center">
      <span className="size-3.5 rounded-full bg-[#EB001B] inline-block" />
      <span className="size-3.5 rounded-full bg-[#F79E1B] -ml-1.5 inline-block opacity-90" />
    </span>
  );
}

function formatCardNumberInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  const groups = digits.match(/.{1,4}/g);
  return groups ? groups.join('-') : '';
}

function maskCardNumber(cardNumber: string): string {
  const digits = cardNumber.replace(/\D/g, '');
  if (digits.length < 8) return cardNumber || '5555-****-****-9010';
  const first4 = digits.slice(0, 4);
  const last4 = digits.slice(-4);
  return `${first4}-****-****-${last4}`;
}

export default function CheckoutPage() {
  const router = useRouter();
  const {
    selectedPlan,
    billingCycle,
    subtotalBeforeVat,
    vatAmount,
    totalPayableToday,
    checkoutForm,
    updateCheckoutForm,
    completePurchase,
  } = useUpgradePlan();

  const [step, setStep] = useState<'payment' | 'confirm'>('payment');
  const [expiryPopoverOpen, setExpiryPopoverOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState<number>(
    new Date().getFullYear() + 1,
  );
  const [activatedInvoice, setActivatedInvoice] =
    useState<InvoiceRecord | null>(null);

  // Step 1 Form: Payment Method
  const paymentForm = useForm<PaymentMethodFormValues>({
    resolver: yupResolver(
      paymentMethodSchema,
    ) as Resolver<PaymentMethodFormValues>,
    defaultValues: {
      paymentMethod: checkoutForm.paymentMethod,
      cardBrand: checkoutForm.cardBrand,
      cardHolderName: checkoutForm.cardHolderName,
      cardNumber: checkoutForm.cardNumber,
      expiryDate: checkoutForm.expiryDate,
      cvv: checkoutForm.cvv,
      bankAccountName: checkoutForm.bankAccountName,
      bankName: checkoutForm.bankName,
      sortCode: checkoutForm.sortCode,
      accountNumber: checkoutForm.accountNumber,
    },
    mode: 'onSubmit',
  });

  // Step 2 Form: Buyer Information Confirmation
  const buyerForm = useForm<BuyerInfoFormValues>({
    resolver: yupResolver(buyerInfoSchema) as Resolver<BuyerInfoFormValues>,
    defaultValues: {
      organizationName: checkoutForm.organizationName,
      email: checkoutForm.email,
    },
    mode: 'onSubmit',
  });

  // Sync context hydration/session prefill into forms if fields are still untouched
  useEffect(() => {
    if (
      !paymentForm.formState.isDirty &&
      (checkoutForm.cardHolderName ||
        checkoutForm.cardNumber ||
        checkoutForm.bankAccountName)
    ) {
      paymentForm.reset({
        paymentMethod: checkoutForm.paymentMethod,
        cardBrand: checkoutForm.cardBrand,
        cardHolderName: checkoutForm.cardHolderName,
        cardNumber: checkoutForm.cardNumber,
        expiryDate: checkoutForm.expiryDate,
        cvv: checkoutForm.cvv,
        bankAccountName: checkoutForm.bankAccountName,
        bankName: checkoutForm.bankName,
        sortCode: checkoutForm.sortCode,
        accountNumber: checkoutForm.accountNumber,
      });
    }
  }, [checkoutForm, paymentForm]);

  useEffect(() => {
    if (
      !buyerForm.formState.isDirty &&
      (checkoutForm.organizationName || checkoutForm.email)
    ) {
      buyerForm.reset({
        organizationName: checkoutForm.organizationName,
        email: checkoutForm.email,
      });
    }
  }, [checkoutForm.organizationName, checkoutForm.email, buyerForm]);

  const paymentMethod = paymentForm.watch('paymentMethod');
  const cardBrand = paymentForm.watch('cardBrand');
  const expiryDate = paymentForm.watch('expiryDate');
  const paymentErrors = paymentForm.formState.errors;
  const buyerErrors = buyerForm.formState.errors;

  const handleMethodSwitch = (method: PaymentMethodType) => {
    paymentForm.setValue('paymentMethod', method, { shouldDirty: true });
    paymentForm.clearErrors();
    updateCheckoutForm({ paymentMethod: method });
  };

  const onSubmitPayment = paymentForm.handleSubmit((data) => {
    updateCheckoutForm({
      paymentMethod: data.paymentMethod,
      cardBrand: data.cardBrand,
      cardHolderName: data.cardHolderName || '',
      cardNumber: data.cardNumber || '',
      expiryDate: data.expiryDate || '',
      cvv: data.cvv || '',
      bankAccountName: data.bankAccountName || '',
      bankName: data.bankName || '',
      sortCode: data.sortCode || '',
      accountNumber: data.accountNumber || '',
    });
    setStep('confirm');
  });

  const onSubmitBuyer = buyerForm.handleSubmit((data) => {
    updateCheckoutForm({
      organizationName: data.organizationName,
      email: data.email,
    });
    const record = completePurchase();
    setActivatedInvoice(record);
  });

  return (
    <div>
      <UpgradePlanBreadcrumb
        segments={[
          { label: 'Upgrade Plan', href: '/recruiter/upgrade-plan' },
          { label: 'Explore more plans', href: '/recruiter/upgrade-plan/plans' },
          {
            label: 'Customise Your Plan',
            href: '/recruiter/upgrade-plan/customise',
          },
          {
            label: 'Review order Summary',
            href: '/recruiter/upgrade-plan/review',
          },
          { label: 'Checkout' },
        ]}
      />

      <div className="p-spacing-4xl max-w-[1360px] mx-auto">
        {step === 'payment' ? (
          <form
            onSubmit={onSubmitPayment}
            noValidate
            className="max-w-[780px] mx-auto rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-4xl shadow-xs space-y-spacing-4xl"
          >
            <h2 className="text-label-lg font-label-lg-strong! text-text-gray-primary">
              Choose a payment method
            </h2>

            {/* Method Selection */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-2xl">
              <button
                type="button"
                onClick={() => handleMethodSwitch('bank')}
                className={cn(
                  'flex items-center gap-spacing-xl rounded-xl border p-spacing-2xl text-left transition-all cursor-pointer',
                  paymentMethod === 'bank'
                    ? 'border-border-brand-primary bg-bg-white shadow-xs'
                    : 'border-border-gray-secondary bg-bg-white hover:border-border-gray-primary',
                )}
              >
                <span className="flex size-10 items-center justify-center rounded-lg bg-bg-gray-soft-secondary text-text-gray-secondary shrink-0">
                  <Landmark className="size-5" />
                </span>
                <span className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                  Bank Transfer
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleMethodSwitch('card')}
                className={cn(
                  'flex items-center gap-spacing-xl rounded-xl border p-spacing-2xl text-left transition-all cursor-pointer',
                  paymentMethod === 'card'
                    ? 'border-border-brand-primary bg-bg-white shadow-xs'
                    : 'border-border-gray-secondary bg-bg-white hover:border-border-gray-primary',
                )}
              >
                <span className="flex size-10 items-center justify-center rounded-lg bg-bg-gray-soft-secondary text-text-gray-secondary shrink-0">
                  <CreditCard className="size-5" />
                </span>
                <span className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                  Card Transfer
                </span>
              </button>
            </div>

            {paymentMethod === 'card' ? (
              <div className="space-y-spacing-3xl">
                {/* Choose Your Card */}
                <div className="space-y-spacing-sm">
                  <Label className="text-label-xs font-label-xs-strong! text-text-gray-secondary">
                    Choose your card{' '}
                    <span className="text-text-brand-primary">*</span>
                  </Label>
                  <div className="flex items-center gap-spacing-xl">
                    {(['visa', 'paypal', 'mastercard'] as CardBrand[]).map(
                      (brand) => (
                        <button
                          key={brand}
                          type="button"
                          onClick={() => {
                            paymentForm.setValue('cardBrand', brand, {
                              shouldDirty: true,
                              shouldValidate: true,
                            });
                            updateCheckoutForm({ cardBrand: brand });
                          }}
                          aria-label={`Select ${brand}`}
                          className={cn(
                            'flex h-10 w-16 items-center justify-center rounded-md border bg-bg-white transition-all cursor-pointer',
                            cardBrand === brand
                              ? 'border-border-brand-primary ring-2 ring-bg-brand-soft-primary'
                              : 'border-border-gray-secondary hover:border-border-gray-primary',
                          )}
                        >
                          <CardBrandLogo brand={brand} />
                        </button>
                      ),
                    )}
                  </div>
                  {paymentErrors.cardBrand && (
                    <p className="text-sm text-red-500">
                      {paymentErrors.cardBrand.message}
                    </p>
                  )}
                </div>

                {/* Card Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-2xl">
                  <div className="space-y-spacing-xs">
                    <Label
                      htmlFor="card-holder-name"
                      className="text-label-xs font-label-xs-strong! text-text-gray-secondary"
                    >
                      Card Holder Name{' '}
                      <span className="text-text-brand-primary">*</span>
                    </Label>
                    <Input
                      id="card-holder-name"
                      placeholder="Alifun Nahar"
                      aria-invalid={!!paymentErrors.cardHolderName}
                      {...paymentForm.register('cardHolderName', {
                        onChange: (e) =>
                          updateCheckoutForm({
                            cardHolderName: e.target.value,
                          }),
                      })}
                      className="h-10 rounded-lg border-border-gray-primary text-label-sm text-text-gray-primary"
                    />
                    {paymentErrors.cardHolderName && (
                      <p className="text-sm text-red-500">
                        {paymentErrors.cardHolderName.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-spacing-xs">
                    <Label
                      htmlFor="card-number"
                      className="text-label-xs font-label-xs-strong! text-text-gray-secondary"
                    >
                      Card Number{' '}
                      <span className="text-text-brand-primary">*</span>
                    </Label>
                    <InputGroup className="h-10 rounded-lg border-border-gray-primary">
                      <InputGroupAddon>
                        <CardBrandLogo brand={cardBrand} />
                      </InputGroupAddon>
                      <InputGroupInput
                        id="card-number"
                        inputMode="numeric"
                        placeholder="5555-1234-5678-9010"
                        aria-invalid={!!paymentErrors.cardNumber}
                        value={paymentForm.watch('cardNumber') || ''}
                        onChange={(e) => {
                          const formatted = formatCardNumberInput(
                            e.target.value,
                          );
                          paymentForm.setValue('cardNumber', formatted, {
                            shouldDirty: true,
                            shouldValidate: !!paymentErrors.cardNumber,
                          });
                          updateCheckoutForm({ cardNumber: formatted });
                        }}
                        className="text-label-sm text-text-gray-primary"
                      />
                    </InputGroup>
                    {paymentErrors.cardNumber && (
                      <p className="text-sm text-red-500">
                        {paymentErrors.cardNumber.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-spacing-xs">
                    <Label className="text-label-xs font-label-xs-strong! text-text-gray-secondary">
                      Expire date{' '}
                      <span className="text-text-brand-primary">*</span>
                    </Label>
                    <Popover
                      open={expiryPopoverOpen}
                      onOpenChange={setExpiryPopoverOpen}
                    >
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          aria-invalid={!!paymentErrors.expiryDate}
                          className={cn(
                            'flex h-10 w-full items-center justify-between rounded-lg border bg-bg-white px-spacing-xl text-label-sm shadow-xs cursor-pointer hover:border-border-gray-tertiary',
                            paymentErrors.expiryDate
                              ? 'border-destructive ring-destructive/20 ring-[3px]'
                              : 'border-border-gray-primary',
                          )}
                        >
                          <span className="flex items-center gap-spacing-md">
                            <CalendarIcon className="size-4 text-fg-gray-tertiary" />
                            <span
                              className={
                                expiryDate
                                  ? 'text-text-gray-primary'
                                  : 'text-text-gray-quaternary'
                              }
                            >
                              {expiryDate || 'Select date'}
                            </span>
                          </span>
                          <ChevronDown className="size-4 text-fg-gray-tertiary" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        align="start"
                        className="w-64 bg-bg-white border-border-gray-secondary p-spacing-2xl"
                      >
                        <div className="flex items-center justify-between mb-spacing-xl">
                          <button
                            type="button"
                            onClick={() => setPickerYear((y) => y - 1)}
                            className="p-1 rounded hover:bg-bg-gray-soft-secondary cursor-pointer"
                            aria-label="Previous year"
                          >
                            <ChevronLeft className="size-4 text-text-gray-secondary" />
                          </button>
                          <span className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                            {pickerYear}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPickerYear((y) => y + 1)}
                            className="p-1 rounded hover:bg-bg-gray-soft-secondary cursor-pointer"
                            aria-label="Next year"
                          >
                            <ChevronRight className="size-4 text-text-gray-secondary" />
                          </button>
                        </div>
                        <div className="grid grid-cols-4 gap-spacing-xs">
                          {MONTHS.map((m) => {
                            const formatted = `${m}/${String(pickerYear).slice(-2)}`;
                            const active = expiryDate === formatted;
                            return (
                              <button
                                key={m}
                                type="button"
                                onClick={() => {
                                  paymentForm.setValue(
                                    'expiryDate',
                                    formatted,
                                    {
                                      shouldDirty: true,
                                      shouldValidate: true,
                                    },
                                  );
                                  updateCheckoutForm({ expiryDate: formatted });
                                  setExpiryPopoverOpen(false);
                                }}
                                className={cn(
                                  'h-8 rounded-md text-label-xs font-label-xs-strong! transition-colors cursor-pointer',
                                  active
                                    ? 'bg-bg-brand-solid-primary text-text-white'
                                    : 'hover:bg-bg-gray-soft-secondary text-text-gray-secondary',
                                )}
                              >
                                {m}
                              </button>
                            );
                          })}
                        </div>
                      </PopoverContent>
                    </Popover>
                    {paymentErrors.expiryDate && (
                      <p className="text-sm text-red-500">
                        {paymentErrors.expiryDate.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-spacing-xs">
                    <Label
                      htmlFor="card-cvv"
                      className="text-label-xs font-label-xs-strong! text-text-gray-secondary"
                    >
                      CVV <span className="text-text-brand-primary">*</span>
                    </Label>
                    <Input
                      id="card-cvv"
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="334"
                      aria-invalid={!!paymentErrors.cvv}
                      value={paymentForm.watch('cvv') || ''}
                      onChange={(e) => {
                        const sanitized = e.target.value
                          .replace(/\D/g, '')
                          .slice(0, 4);
                        paymentForm.setValue('cvv', sanitized, {
                          shouldDirty: true,
                          shouldValidate: !!paymentErrors.cvv,
                        });
                        updateCheckoutForm({ cvv: sanitized });
                      }}
                      className="h-10 rounded-lg border-border-gray-primary text-label-sm text-text-gray-primary"
                    />
                    {paymentErrors.cvv && (
                      <p className="text-sm text-red-500">
                        {paymentErrors.cvv.message}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-spacing-3xl">
                <div className="rounded-lg border border-border-gray-secondary bg-bg-gray-soft-secondary p-spacing-2xl space-y-spacing-xs">
                  <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                    Recruit Local Bank Details
                  </p>
                  <p className="text-body-xs text-text-gray-tertiary">
                    Sort Code: 20-45-19 &bull; Account No: 48291034 &bull;
                    Beneficiary: Recruit Local Ltd
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-2xl">
                  <div className="space-y-spacing-xs">
                    <Label
                      htmlFor="bank-account-name"
                      className="text-label-xs font-label-xs-strong! text-text-gray-secondary"
                    >
                      Account Holder Name{' '}
                      <span className="text-text-brand-primary">*</span>
                    </Label>
                    <Input
                      id="bank-account-name"
                      placeholder="Alifun Nahar"
                      aria-invalid={!!paymentErrors.bankAccountName}
                      {...paymentForm.register('bankAccountName', {
                        onChange: (e) =>
                          updateCheckoutForm({
                            bankAccountName: e.target.value,
                          }),
                      })}
                      className="h-10 rounded-lg border-border-gray-primary text-label-sm text-text-gray-primary"
                    />
                    {paymentErrors.bankAccountName && (
                      <p className="text-sm text-red-500">
                        {paymentErrors.bankAccountName.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-spacing-xs">
                    <Label
                      htmlFor="bank-name"
                      className="text-label-xs font-label-xs-strong! text-text-gray-secondary"
                    >
                      Bank Name{' '}
                      <span className="text-text-brand-primary">*</span>
                    </Label>
                    <Input
                      id="bank-name"
                      placeholder="Barclays UK"
                      aria-invalid={!!paymentErrors.bankName}
                      {...paymentForm.register('bankName', {
                        onChange: (e) =>
                          updateCheckoutForm({ bankName: e.target.value }),
                      })}
                      className="h-10 rounded-lg border-border-gray-primary text-label-sm text-text-gray-primary"
                    />
                    {paymentErrors.bankName && (
                      <p className="text-sm text-red-500">
                        {paymentErrors.bankName.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-spacing-xs">
                    <Label
                      htmlFor="sort-code"
                      className="text-label-xs font-label-xs-strong! text-text-gray-secondary"
                    >
                      Sort Code
                    </Label>
                    <Input
                      id="sort-code"
                      placeholder="20-00-00"
                      {...paymentForm.register('sortCode', {
                        onChange: (e) =>
                          updateCheckoutForm({ sortCode: e.target.value }),
                      })}
                      className="h-10 rounded-lg border-border-gray-primary text-label-sm text-text-gray-primary"
                    />
                  </div>

                  <div className="space-y-spacing-xs">
                    <Label
                      htmlFor="account-number"
                      className="text-label-xs font-label-xs-strong! text-text-gray-secondary"
                    >
                      Account Number{' '}
                      <span className="text-text-brand-primary">*</span>
                    </Label>
                    <Input
                      id="account-number"
                      inputMode="numeric"
                      placeholder="12345678"
                      aria-invalid={!!paymentErrors.accountNumber}
                      value={paymentForm.watch('accountNumber') || ''}
                      onChange={(e) => {
                        const sanitized = e.target.value.replace(/\D/g, '');
                        paymentForm.setValue('accountNumber', sanitized, {
                          shouldDirty: true,
                          shouldValidate: !!paymentErrors.accountNumber,
                        });
                        updateCheckoutForm({ accountNumber: sanitized });
                      }}
                      className="h-10 rounded-lg border-border-gray-primary text-label-sm text-text-gray-primary"
                    />
                    {paymentErrors.accountNumber && (
                      <p className="text-sm text-red-500">
                        {paymentErrors.accountNumber.message}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Footer Actions */}
            <div className="flex items-center justify-end gap-spacing-xl border-t border-border-gray-secondary pt-spacing-3xl">
              <Button
                type="button"
                variant="outline"
                onClick={() => router.push('/recruiter/upgrade-plan/review')}
                className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! px-spacing-2xl cursor-pointer"
              >
                Previous
              </Button>
              <Button
                type="submit"
                className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! px-spacing-3xl hover:bg-bg-brand-solid-primary/90 cursor-pointer"
              >
                Continue
              </Button>
            </div>
          </form>
        ) : (
          /* Step 2: Plan Purchase Confirmation */
          <form
            onSubmit={onSubmitBuyer}
            noValidate
            className="max-w-[960px] mx-auto rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-4xl shadow-xs space-y-spacing-4xl"
          >
            <h2 className="text-label-lg font-label-lg-strong! text-text-gray-primary">
              {selectedPlan.name} Plan Purchase
            </h2>

            {/* Buyer Information */}
            <div className="space-y-spacing-xl">
              <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                Buyer Information
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-2xl items-start">
                <div className="space-y-spacing-xs">
                  <div
                    className={cn(
                      'rounded-xl border p-spacing-2xl space-y-spacing-xs',
                      buyerErrors.organizationName
                        ? 'border-destructive'
                        : 'border-border-gray-secondary',
                    )}
                  >
                    <Label
                      htmlFor="buyer-org-name"
                      className="text-label-xs font-label-xs-strong! text-text-gray-primary"
                    >
                      Organization Name
                    </Label>
                    <Input
                      id="buyer-org-name"
                      placeholder="RootTech"
                      aria-invalid={!!buyerErrors.organizationName}
                      {...buyerForm.register('organizationName', {
                        onChange: (e) =>
                          updateCheckoutForm({
                            organizationName: e.target.value,
                          }),
                      })}
                      className="h-8 border-0 p-0 shadow-none focus-visible:ring-0 text-label-sm text-text-gray-tertiary"
                    />
                  </div>
                  {buyerErrors.organizationName && (
                    <p className="text-sm text-red-500">
                      {buyerErrors.organizationName.message}
                    </p>
                  )}
                </div>

                <div className="space-y-spacing-xs">
                  <div
                    className={cn(
                      'rounded-xl border p-spacing-2xl space-y-spacing-xs',
                      buyerErrors.email
                        ? 'border-destructive'
                        : 'border-border-gray-secondary',
                    )}
                  >
                    <Label
                      htmlFor="buyer-email"
                      className="text-label-xs font-label-xs-strong! text-text-gray-primary"
                    >
                      Email Address
                    </Label>
                    <Input
                      id="buyer-email"
                      type="email"
                      placeholder="root@example.com"
                      aria-invalid={!!buyerErrors.email}
                      {...buyerForm.register('email', {
                        onChange: (e) =>
                          updateCheckoutForm({ email: e.target.value }),
                      })}
                      className="h-8 border-0 p-0 shadow-none focus-visible:ring-0 text-label-sm text-text-gray-tertiary"
                    />
                  </div>
                  {buyerErrors.email && (
                    <p className="text-sm text-red-500">
                      {buyerErrors.email.message}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Payment Summary */}
            <div className="space-y-spacing-xl">
              <p className="text-label-sm font-label-sm-strong! text-text-gray-primary">
                Payment
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-spacing-2xl">
                <div className="rounded-xl border border-border-gray-secondary p-spacing-2xl space-y-spacing-xs">
                  <p className="text-label-xs font-label-xs-strong! text-text-gray-primary">
                    {checkoutForm.paymentMethod === 'card'
                      ? 'Card Holder Name'
                      : 'Account Holder'}
                  </p>
                  <p className="text-label-sm text-text-gray-tertiary truncate">
                    {checkoutForm.paymentMethod === 'card'
                      ? checkoutForm.cardHolderName || 'Alifun Nahar'
                      : checkoutForm.bankAccountName || 'Alifun Nahar'}
                  </p>
                </div>

                <div className="rounded-xl border border-border-gray-secondary p-spacing-2xl space-y-spacing-xs">
                  <p className="text-label-xs font-label-xs-strong! text-text-gray-primary">
                    {checkoutForm.paymentMethod === 'card'
                      ? 'Card Number'
                      : 'Account Number'}
                  </p>
                  <p className="text-label-sm text-text-gray-tertiary truncate">
                    {checkoutForm.paymentMethod === 'card'
                      ? maskCardNumber(checkoutForm.cardNumber)
                      : checkoutForm.accountNumber || '****5678'}
                  </p>
                </div>

                <div className="rounded-xl border border-border-gray-secondary p-spacing-2xl space-y-spacing-xs">
                  <p className="text-label-xs font-label-xs-strong! text-text-gray-primary">
                    {checkoutForm.paymentMethod === 'card'
                      ? 'CVV'
                      : 'Bank Name'}
                  </p>
                  <p className="text-label-sm text-text-gray-tertiary truncate">
                    {checkoutForm.paymentMethod === 'card'
                      ? checkoutForm.cvv || '***'
                      : checkoutForm.bankName || 'Barclays UK'}
                  </p>
                </div>

                <div className="rounded-xl border border-border-gray-secondary p-spacing-2xl space-y-spacing-xs">
                  <p className="text-label-xs font-label-xs-strong! text-text-gray-primary">
                    Plan Type
                  </p>
                  <p className="text-label-sm text-text-gray-tertiary capitalize">
                    {selectedPlan.isOneTime ? 'One-time' : billingCycle}
                  </p>
                </div>
              </div>
            </div>

            {/* Pricing Lines */}
            <div className="divide-y divide-border-gray-secondary border-t border-border-gray-secondary">
              <div className="flex items-center justify-between py-spacing-xl text-label-sm">
                <span className="text-text-gray-tertiary">
                  {selectedPlan.name} Plan &amp; Add-ons
                </span>
                <span className="font-label-sm-strong! text-text-gray-primary">
                  {formatCurrencyFixed(subtotalBeforeVat)}
                </span>
              </div>
              <div className="flex items-center justify-between py-spacing-xl text-label-sm">
                <span className="text-text-gray-tertiary">VAT (20%)</span>
                <span className="font-label-sm-strong! text-text-gray-primary">
                  {formatCurrencyFixed(vatAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between py-spacing-xl text-label-md">
                <span className="font-label-md-strong! text-text-gray-primary">
                  Total
                </span>
                <span className="font-label-md-strong! text-text-gray-primary">
                  {formatCurrencyFixed(totalPayableToday)}
                </span>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-end gap-spacing-xl border-t border-border-gray-secondary pt-spacing-3xl">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep('payment')}
                className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! px-spacing-2xl cursor-pointer"
              >
                Back
              </Button>
              <Button
                type="submit"
                className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! px-spacing-3xl hover:bg-bg-brand-solid-primary/90 cursor-pointer"
              >
                Continue
              </Button>
            </div>
          </form>
        )}
      </div>

      {/* Plan Activated Confirmation Dialog */}
      <Dialog
        open={!!activatedInvoice}
        onOpenChange={(open) => {
          if (!open) setActivatedInvoice(null);
        }}
      >
        <DialogContent className="sm:max-w-[500px] rounded-2xl bg-bg-white border-border-gray-secondary p-spacing-4xl gap-spacing-3xl">
          <DialogHeader className="text-left space-y-spacing-md">
            <DialogTitle className="text-label-xl font-label-xl-strong! text-text-gray-primary">
              {activatedInvoice?.planName} Plan Activated
            </DialogTitle>
            <DialogDescription className="text-body-sm text-text-gray-tertiary leading-relaxed">
              Your {activatedInvoice?.planName} plan is successfully activated
              and valid{' '}
              <span className="font-body-sm-strong! text-text-gray-primary">
                until {activatedInvoice?.validUntil}.
              </span>{' '}
              The invoice has been sent to{' '}
              <span className="underline text-text-gray-primary">
                {activatedInvoice?.billedToEmail}
              </span>
              . You can download the PDF from your email or from here as well.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-xl pt-spacing-xs">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setActivatedInvoice(null);
                router.push('/recruiter/upgrade-plan');
              }}
              className="h-10 rounded-lg border-border-gray-primary text-text-gray-secondary text-label-sm font-label-sm-strong! cursor-pointer"
            >
              Back to Recruit Local
            </Button>
            <Button
              type="button"
              onClick={() => {
                setActivatedInvoice(null);
                router.push('/recruiter/upgrade-plan/invoice');
              }}
              className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
            >
              <span>Download Invoice</span>
              <FileText className="size-4" />
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
