'use client';

import React, { useEffect, useState } from 'react';
import { Controller, Resolver, useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { Clock, HelpCircle, Pointer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  CancelReasonFormValues,
  cancelReasonSchema,
} from '../upgrade-plan.schema';

const CANCELLATION_REASONS = [
  'Too expensive',
  'Missing features',
  'Not using enough',
  'Switching to another service',
  'Other',
] as const;

type CancelStep = 'scheduled' | 'reason' | 'cancelled';

export default function CancelSubscriptionDialog({
  open,
  onOpenChange,
  planName,
  validUntilDate,
  lostFeatures,
  isPending,
  onConfirmCancel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  planName: string;
  validUntilDate: string;
  lostFeatures: string[];
  isPending: boolean;
  onConfirmCancel: (reason: string | undefined, onSuccess: () => void) => void;
}) {
  const [step, setStep] = useState<CancelStep>('scheduled');

  const {
    control,
    register,
    watch,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CancelReasonFormValues>({
    resolver: yupResolver(
      cancelReasonSchema,
    ) as Resolver<CancelReasonFormValues>,
    defaultValues: {
      reason: 'Other',
      otherReason: '',
    },
    mode: 'onSubmit',
  });

  const selectedReason = watch('reason');

  useEffect(() => {
    if (!open) {
      setStep('scheduled');
      reset({ reason: 'Other', otherReason: '' });
    }
  }, [open, reset]);

  const showCancelled = () => setStep('cancelled');

  const handleSkipReason = () => {
    onConfirmCancel(undefined, showCancelled);
  };

  const onSubmitReason = handleSubmit((data) => {
    const finalReason =
      data.reason === 'Other' ? data.otherReason?.trim() : data.reason;
    onConfirmCancel(finalReason, showCancelled);
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] rounded-2xl bg-bg-white border border-border-brand-primary p-spacing-4xl gap-spacing-3xl shadow-lg">
        {step === 'scheduled' && (
          <>
            <div className="flex size-10 items-center justify-center rounded-xl border border-others-brand-light bg-others-brand-brand-zero text-text-brand-primary">
              <Clock className="size-5" />
            </div>

            <DialogHeader className="text-left space-y-spacing-sm">
              <DialogTitle className="text-label-xl font-label-xl-strong! text-text-gray-primary">
                Cancellation Scheduled
              </DialogTitle>
              <DialogDescription className="text-body-sm text-text-gray-tertiary leading-relaxed">
                Your subscription will remain active{' '}
                <span className="font-body-sm-strong! text-text-gray-primary">
                  until {validUntilDate}
                </span>
              </DialogDescription>
            </DialogHeader>

            {lostFeatures.length > 0 && (
              <div className="space-y-spacing-xs text-body-sm text-text-gray-tertiary">
                <p>After this date you lose:</p>
                <ul className="list-disc pl-5 space-y-spacing-3xs">
                  {lostFeatures.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-xl pt-spacing-xs">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep('reason')}
                className="h-10 rounded-lg border-border-gray-primary text-text-gray-primary text-label-sm font-label-sm-strong! cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => onOpenChange(false)}
                className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
              >
                Keep {planName}
              </Button>
            </div>
          </>
        )}

        {step === 'reason' && (
          <form
            onSubmit={onSubmitReason}
            noValidate
            className="space-y-spacing-3xl"
          >
            <div className="flex size-10 items-center justify-center rounded-xl border border-others-brand-light bg-others-brand-brand-zero text-text-brand-primary">
              <HelpCircle className="size-5" />
            </div>

            <DialogHeader className="text-left">
              <DialogTitle className="text-label-xl font-label-xl-strong! text-text-gray-primary">
                Why are you cancelling?
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-spacing-2xl">
              <Controller
                name="reason"
                control={control}
                render={({ field }) => (
                  <RadioGroup
                    value={field.value}
                    onValueChange={field.onChange}
                    className="gap-spacing-xl"
                  >
                    {CANCELLATION_REASONS.map((item) => {
                      const id = `cancel-reason-${item.toLowerCase().replace(/\s+/g, '-')}`;
                      return (
                        <div
                          key={item}
                          className="flex items-center gap-spacing-md"
                        >
                          <RadioGroupItem
                            id={id}
                            value={item}
                            className="cursor-pointer"
                          />
                          <Label
                            htmlFor={id}
                            className="text-label-sm text-text-gray-primary cursor-pointer"
                          >
                            {item}
                          </Label>
                        </div>
                      );
                    })}
                  </RadioGroup>
                )}
              />
              {errors.reason && (
                <p className="text-sm text-red-500">{errors.reason.message}</p>
              )}

              {selectedReason === 'Other' && (
                <div className="space-y-spacing-xs">
                  <Label
                    htmlFor="other-cancel-reason"
                    className="text-label-xs font-label-xs-strong! text-text-gray-primary"
                  >
                    Reason for cancel{' '}
                    <span className="text-text-brand-primary">*</span>
                  </Label>
                  <Input
                    id="other-cancel-reason"
                    placeholder="Enter your reason..."
                    aria-invalid={!!errors.otherReason}
                    {...register('otherReason')}
                    className="h-10 rounded-lg border-border-gray-primary text-label-sm text-text-gray-primary"
                  />
                  {errors.otherReason && (
                    <p className="text-sm text-red-500">
                      {errors.otherReason.message}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-xl pt-spacing-xs">
              <Button
                type="button"
                variant="outline"
                onClick={handleSkipReason}
                disabled={isPending}
                className="h-10 rounded-lg border-border-gray-primary text-text-gray-primary text-label-sm font-label-sm-strong! cursor-pointer"
              >
                Skip
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                className="h-10 rounded-lg bg-bg-brand-solid-primary text-text-white text-label-sm font-label-sm-strong! hover:bg-bg-brand-solid-primary/90 cursor-pointer"
              >
                Continue
              </Button>
            </div>
          </form>
        )}

        {step === 'cancelled' && (
          <>
            <div className="flex size-10 items-center justify-center rounded-xl border border-others-brand-light bg-others-brand-brand-zero text-text-brand-primary">
              <Pointer className="size-5" />
            </div>

            <DialogHeader className="text-left space-y-spacing-sm">
              <DialogTitle className="text-label-xl font-label-xl-strong! text-text-gray-primary">
                Subscription Cancelled
              </DialogTitle>
              <DialogDescription className="text-body-sm text-text-gray-tertiary leading-relaxed">
                Your {planName} plan will remain active{' '}
                <span className="font-body-sm-strong! text-text-gray-primary">
                  until {validUntilDate}
                </span>
                . You won&apos;t be charged again, and you can keep your plan any
                time before then.
              </DialogDescription>
            </DialogHeader>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
