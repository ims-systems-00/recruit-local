import moment from "moment";
import mongoose, { ClientSession } from "mongoose";
import { BILLING_INTERVAL } from "@rl/types";

export const addMonths = (date: Date, months: number) => moment.utc(date).add(months, "months").toDate();

export const addDays = (date: Date, days: number) => moment.utc(date).add(days, "days").toDate();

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
