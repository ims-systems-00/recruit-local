'use client';

import React, { useState } from 'react';
import { SUBSCRIPTION_STATUS, type SubscriptionDto } from '@rl/types';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/lib/utils';
import {
  addOnsLabel,
  useCanManageBilling,
  useSetAddOnRenewal,
} from '@/services/billing';
import { slotCount, SLOT_PRICE_CODE } from '../usage-cards';
import RemoveSlotsDialog from './remove-slots-dialog';

const actionClass =
  'h-9 rounded-lg border-border-gray-primary text-text-gray-primary text-label-xs font-label-xs-strong! px-spacing-xl cursor-pointer';

/** The Extra Live slots they have, and what happens to them at renewal. */
export default function OwnedSlotsCard({
  subscription,
}: {
  subscription: SubscriptionDto;
}) {
  const canManage = useCanManageBilling();
  const { setAddOnRenewal, isPending } = useSetAddOnRenewal();
  const [removeOpen, setRemoveOpen] = useState(false);

  const total = slotCount(subscription.addOns);
  const ending = slotCount(subscription.pendingAddOnRemoval?.addOns);
  if (!total) return null;

  const canChange =
    canManage &&
    subscription.status === SUBSCRIPTION_STATUS.ACTIVE &&
    !subscription.cancelAtPeriodEnd;

  const describe = () => {
    if (subscription.cancelAtPeriodEnd) {
      return `End with your plan on ${formatDate(subscription.endsAt ?? undefined)}.`;
    }
    if (!ending) {
      return `Renew with your plan on ${formatDate(subscription.renewsAt ?? undefined)}.`;
    }
    const date = formatDate(subscription.pendingAddOnRemoval!.effectiveAt);
    return ending === total
      ? `All of them end on ${date}. You can use them until then.`
      : `${ending} of ${total} end on ${date}. You can use them all until then.`;
  };

  return (
    <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-spacing-xl">
      <div className="space-y-spacing-2xs">
        <h3 className="text-label-md font-label-md-strong! text-text-gray-primary">
          {addOnsLabel(
            subscription.addOns.filter(
              ({ priceCode }) => priceCode === SLOT_PRICE_CODE,
            ),
          )}
        </h3>
        <p className="text-body-xs text-text-gray-tertiary">{describe()}</p>
      </div>

      {canChange && (
        <div className="flex items-center gap-spacing-lg shrink-0">
          {ending > 0 && (
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() =>
                setAddOnRenewal({
                  input: { priceCode: SLOT_PRICE_CODE, quantity: total },
                })
              }
              className={actionClass}
            >
              Keep all
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => setRemoveOpen(true)}
            className={actionClass}
          >
            {ending > 0 ? 'Change removal' : 'Remove slots'}
          </Button>
        </div>
      )}

      <RemoveSlotsDialog
        open={removeOpen}
        onOpenChange={setRemoveOpen}
        total={total}
        ending={ending}
        endsAt={
          subscription.pendingAddOnRemoval?.effectiveAt ?? subscription.renewsAt
        }
      />
    </div>
  );
}
