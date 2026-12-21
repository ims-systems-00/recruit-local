import moment from "moment";
import mongoose, { ClientSession } from "mongoose";
import { BILLING_INTERVAL } from "@rl/types";

export const addMonths = (date: Date, months: number) => moment.utc(date).add(months, "months").toDate();

export const addDays = (date: Date, days: number) => moment.utc(date).add(days, "days").toDate();

/** Start of the monthly allowance that holds now, on the anchor's day each month (31st falls back to month end). */
export const monthlyPeriodStart = (anchor: Date, now: Date) => {
  if (now <= anchor) return anchor;
  const from = moment.utc(anchor);
  const to = moment.utc(now);
  const months = (to.year() - from.year()) * 12 + (to.month() - from.month());
  const start = addMonths(anchor, months);
  return start > now ? addMonths(anchor, months - 1) : start;
};

/** Start of the next monthly allowance, counted from the anchor so a 31st stays a 31st. */
export const monthlyPeriodEnd = (anchor: Date, now: Date) => {
  const start = moment.utc(monthlyPeriodStart(anchor, now));
  const from = moment.utc(anchor);
  const months = (start.year() - from.year()) * 12 + (start.month() - from.month());
  return addMonths(anchor, months + 1);
};

/** Months in one billing period; 0 for one-off prices. */
export const periodMonths = (interval: BILLING_INTERVAL) => (interval === BILLING_INTERVAL.YEAR ? 12 : 0);

export const unix = (date: Date) => Math.floor(date.getTime() / 1000);

export const fromUnix = (seconds?: number | null) => (seconds ? new Date(seconds * 1000) : null);

/** Stripe fields hold either an id or the expanded object. */
export const idOf = (value: string | { id: string } | null | undefined) =>
  typeof value === "string" ? value : value?.id;

/** Like withTransaction, but retries MongoDB's transient errors (e.g. two webhooks writing at once). */
export const runInTransaction = <T>(work: (session: ClientSession) => Promise<T>) =>
  mongoose.connection.transaction(work);
