import { Email } from "./core";

export interface BillingGraceEmailPayload {
  organisationName: string;
  planName: string;
  /** Already formatted for display, e.g. "9 December 2026". */
  graceEndsOn: string;
  daysLeft: number;
  link: string;
}

export class BillingPaymentFailedEmail extends Email {
  constructor(payload: BillingGraceEmailPayload) {
    super({
      template: "billing-payment-failed",
      subject: "[Action needed] Your Recruit Local payment didn't go through",
      payload,
    });
  }
}

export class BillingPlanPausedEmail extends Email {
  constructor(payload: BillingGraceEmailPayload) {
    super({
      template: "billing-plan-paused",
      subject: "Your Recruit Local plan's paid features are paused",
      payload,
    });
  }
}
