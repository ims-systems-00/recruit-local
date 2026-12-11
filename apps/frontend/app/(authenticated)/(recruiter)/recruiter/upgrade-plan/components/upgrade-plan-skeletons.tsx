import React from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

export function PlanCardsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-spacing-3xl items-stretch md:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => {
        const isHighlighted = i === 1;
        return (
          <div
            key={i}
            className={cn(
              'bg-bg-white rounded-2xl border border-border-gray-secondary p-spacing-4xl shadow-xs flex flex-col justify-between',
              isHighlighted
                ? 'border-border-brand-primary/40 py-spacing-6xl md:-my-spacing-2xl min-h-[300px]'
                : 'min-h-[268px]',
            )}
          >
            <div className="space-y-spacing-4xl">
              <div className="space-y-spacing-2xs">
                <div className="flex items-center justify-between gap-spacing-sm">
                  <Skeleton className="h-5 w-20" />
                  {isHighlighted && (
                    <Skeleton className="h-5 w-24 rounded-md" />
                  )}
                </div>
                <Skeleton className="h-3.5 w-36" />
              </div>

              <div className="flex items-baseline gap-spacing-xs">
                <Skeleton className="h-8 w-24" />
                <Skeleton className="h-3.5 w-16" />
              </div>
            </div>

            <div className="mt-spacing-4xl space-y-spacing-xl">
              <Skeleton className="h-10 w-full rounded-lg" />
              <Skeleton className="h-3.5 w-44 mx-auto" />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function CurrentPlanRowSkeleton() {
  return (
    <div className="rounded-2xl border border-border-gray-secondary bg-bg-white px-spacing-4xl py-spacing-3xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-spacing-2xl">
      <div className="space-y-spacing-2xs">
        <div className="flex items-center gap-spacing-sm">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-5 w-16 rounded-md" />
        </div>
        <Skeleton className="h-3.5 w-72 max-w-full" />
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-spacing-3xl shrink-0">
        <div className="flex items-baseline gap-spacing-xs">
          <Skeleton className="h-7 w-16" />
          <Skeleton className="h-3.5 w-16" />
        </div>
        <Skeleton className="h-10 w-28 rounded-lg" />
      </div>
    </div>
  );
}

export function ComparisonTableSkeleton({
  columns = 4,
  rows = 6,
}: {
  columns?: number;
  rows?: number;
}) {
  return (
    <div className="rounded-xl border border-border-gray-secondary bg-bg-white overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="bg-bg-gray-soft-secondary border-b border-border-gray-secondary hover:bg-bg-gray-soft-secondary">
            <TableHead className="w-[38%] min-w-[260px] py-spacing-2xl px-spacing-3xl">
              <Skeleton className="h-4 w-20" />
            </TableHead>
            {Array.from({ length: columns }).map((_, i) => (
              <TableHead key={i} className="py-spacing-2xl px-spacing-2xl">
                <span className="inline-flex items-center border-l border-border-gray-primary pl-spacing-xl">
                  <Skeleton className="h-4 w-16" />
                </span>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: rows }).map((_, rowIndex) => (
            <TableRow
              key={rowIndex}
              className="border-b border-border-gray-secondary last:border-b-0"
            >
              <TableCell className="py-spacing-2xl px-spacing-3xl">
                <Skeleton className="h-4 w-44" />
              </TableCell>
              {Array.from({ length: columns }).map((_, colIndex) => (
                <TableCell
                  key={colIndex}
                  className="py-spacing-2xl px-spacing-2xl"
                >
                  <div className="pl-spacing-xl">
                    <Skeleton
                      className={
                        rowIndex < 2 ? 'h-4 w-12' : 'size-6 rounded-full'
                      }
                    />
                  </div>
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function UpgradePlanOverviewSkeleton() {
  return (
    <div>
      <div className="py-spacing-lg px-spacing-4xl border-b border-border-gray-secondary">
        <div className="min-h-10 flex items-center">
          <Skeleton className="h-7 w-28 rounded-md" />
        </div>
      </div>

      <div className="p-spacing-4xl max-w-[1360px] mx-auto space-y-spacing-4xl">
        <div className="space-y-spacing-2xs">
          <Skeleton className="h-7 w-44" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>

        <PlanCardsSkeleton />
        <ComparisonTableSkeleton />
      </div>
    </div>
  );
}

export function PaymentDueCardSkeleton({
  showSecondary = false,
}: {
  showSecondary?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs space-y-spacing-3xl">
      <div className="space-y-spacing-lg">
        <Skeleton className="h-3.5 w-24" />
        <div className="flex items-baseline gap-spacing-xs">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-3.5 w-16" />
        </div>
        <Skeleton className="h-3.5 w-52 max-w-full" />
      </div>

      <div className="border-t border-border-gray-secondary pt-spacing-2xl space-y-spacing-xs">
        <div className="flex items-center justify-between gap-spacing-md">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3.5 w-20" />
        </div>
        <Skeleton className="h-3.5 w-44" />
      </div>

      <div className="space-y-spacing-lg pt-spacing-xs">
        <Skeleton className="h-10 w-full rounded-lg" />
        {showSecondary && <Skeleton className="h-10 w-full rounded-lg" />}
      </div>
    </div>
  );
}

export function ReviewSummaryCardsSkeleton() {
  return (
    <div className="space-y-spacing-3xl">
      <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs space-y-spacing-xl">
        <div className="flex items-center justify-between gap-spacing-xl">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-24" />
        </div>
        <div className="flex items-baseline gap-spacing-xs">
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-3.5 w-32" />
        </div>
        <Skeleton className="h-3.5 w-80 max-w-full" />
      </div>

      <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs space-y-spacing-xs">
        <div className="flex items-center justify-between gap-spacing-xl">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-5 w-20" />
        </div>
        <Skeleton className="h-3.5 w-72 max-w-full" />
      </div>

      <div className="rounded-2xl border border-border-gray-secondary bg-bg-white p-spacing-3xl shadow-xs">
        <div className="flex items-center gap-spacing-lg">
          <Skeleton className="size-4 rounded" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
      </div>
    </div>
  );
}

export function CheckoutBodySkeleton() {
  return (
    <>
      <div className="space-y-spacing-xl">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-2xl">
          {Array.from({ length: 2 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center gap-spacing-xl rounded-xl border border-border-gray-secondary bg-bg-white p-spacing-2xl"
            >
              <Skeleton className="size-10 rounded-lg shrink-0" />
              <Skeleton className="h-4 w-28" />
            </div>
          ))}
        </div>
        <Skeleton className="h-3.5 w-80 max-w-full" />
      </div>

      <div className="divide-y divide-border-gray-secondary border-t border-border-gray-secondary">
        <div className="flex items-center justify-between py-spacing-xl">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-4 w-20" />
        </div>
        <div className="flex items-center justify-between py-spacing-xl">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-16" />
        </div>
        <div className="flex items-center justify-between py-spacing-xl">
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-5 w-24" />
        </div>
      </div>

      <div className="flex items-center justify-end gap-spacing-xl border-t border-border-gray-secondary pt-spacing-3xl">
        <Skeleton className="h-10 w-24 rounded-lg" />
        <Skeleton className="h-10 w-36 rounded-lg" />
      </div>
    </>
  );
}

export function InvoicesTableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="rounded-xl border border-border-gray-secondary bg-bg-white overflow-hidden shadow-xs">
      <Table>
        <TableHeader>
          <TableRow className="bg-bg-gray-soft-secondary border-b border-border-gray-secondary hover:bg-bg-gray-soft-secondary">
            <TableHead className="w-[62%] py-spacing-xl px-spacing-3xl">
              <Skeleton className="h-4 w-16" />
            </TableHead>
            <TableHead className="py-spacing-xl px-spacing-2xl">
              <span className="inline-flex items-center border-l border-border-gray-primary pl-spacing-xl">
                <Skeleton className="h-4 w-14" />
              </span>
            </TableHead>
            <TableHead className="py-spacing-xl px-spacing-2xl">
              <span className="inline-flex items-center border-l border-border-gray-primary pl-spacing-xl">
                <Skeleton className="h-4 w-12" />
              </span>
            </TableHead>
            <TableHead className="w-12 py-spacing-xl px-spacing-2xl" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: rows }).map((_, i) => (
            <TableRow
              key={i}
              className="border-b border-border-gray-secondary last:border-b-0"
            >
              <TableCell className="py-spacing-2xl px-spacing-3xl">
                <div className="flex items-center gap-spacing-md">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-3.5 w-20" />
                </div>
              </TableCell>
              <TableCell className="py-spacing-2xl px-spacing-2xl">
                <div className="pl-spacing-xl">
                  <Skeleton className="h-5 w-16 rounded-md" />
                </div>
              </TableCell>
              <TableCell className="py-spacing-2xl px-spacing-2xl">
                <div className="pl-spacing-xl">
                  <Skeleton className="h-4 w-20" />
                </div>
              </TableCell>
              <TableCell className="py-spacing-2xl px-spacing-2xl text-right">
                <Skeleton className="size-7 rounded-md ml-auto" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <div className="flex items-center justify-between border-t border-border-gray-secondary px-spacing-3xl py-spacing-2xl">
        <Skeleton className="h-9 w-24 rounded-lg" />
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-9 w-20 rounded-lg" />
      </div>
    </div>
  );
}

export function PlanChangePreviewSkeleton() {
  return (
    <div className="space-y-spacing-2xl">
      <div className="space-y-spacing-xl">
        <div className="space-y-spacing-xs">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
        <div className="divide-y divide-border-gray-secondary border-y border-border-gray-secondary">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center justify-between py-spacing-lg"
            >
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-spacing-lg">
        <Skeleton className="size-4 rounded" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
    </div>
  );
}

export function InvoiceDetailSkeleton() {
  return (
    <div className="space-y-spacing-3xl">
      <div className="rounded-xl border border-border-gray-secondary p-spacing-2xl flex items-center justify-between gap-spacing-xl">
        <div className="flex items-center gap-spacing-xl">
          <Skeleton className="size-10 rounded-lg shrink-0" />
          <div className="space-y-spacing-xs">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-3.5 w-28" />
          </div>
        </div>
        <Skeleton className="h-4 w-24 shrink-0" />
      </div>

      <div className="rounded-xl border border-border-gray-secondary p-spacing-3xl space-y-spacing-2xl">
        <Skeleton className="h-5 w-32" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-spacing-xl">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="space-y-spacing-xs">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-4 w-28" />
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-border-gray-secondary p-spacing-3xl space-y-spacing-2xl">
        <Skeleton className="h-5 w-36" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-spacing-xl">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="space-y-spacing-xs">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-3.5 w-40" />
              <Skeleton className="h-3.5 w-32" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
