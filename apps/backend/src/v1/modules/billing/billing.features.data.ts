import { FEATURE_STATUS, PLAN_TIER } from "@rl/types";
import { IFeatureInput } from "../../../models/feature.model";

const { BRONZE, SILVER, GOLD, ENTERPRISE } = PLAN_TIER;
const ALL_PLANS = [BRONZE, SILVER, GOLD, ENTERPRISE].map((tier) => ({ tier, value: null }));

/**
 * Initial feature registry. The seeder only inserts missing keys, so a status an admin
 * has switched in the database is never overwritten.
 *
 * Live only when the feature exists in this repo; everything else is coming soon.
 */
export const FEATURE_SEED: IFeatureInput[] = [
  {
    key: "live_jobs",
    label: "Live jobs",
    category: "Hiring",
    status: FEATURE_STATUS.LIVE,
    limitKey: "liveJobs",
    plans: [],
    sortOrder: 10,
  },
  {
    key: "team_users",
    label: "Users",
    category: "Team",
    // invitations are switched off in api-routes.ts
    status: FEATURE_STATUS.COMING_SOON,
    limitKey: "users",
    plans: [],
    sortOrder: 20,
  },
  {
    key: "ai_assessments",
    label: "AI assessments per month",
    category: "AI",
    status: FEATURE_STATUS.COMING_SOON,
    limitKey: "aiAssessmentsPerMonth",
    plans: [],
    sortOrder: 30,
  },
  {
    key: "careers_page",
    label: "Careers page",
    category: "Branding",
    status: FEATURE_STATUS.COMING_SOON,
    plans: [SILVER, GOLD, ENTERPRISE].map((tier) => ({ tier, value: null })),
    sortOrder: 40,
  },
  {
    key: "hr_advice",
    label: "HR advice",
    category: "Support",
    status: FEATURE_STATUS.COMING_SOON,
    plans: [
      { tier: BRONZE, value: "Pay per use" },
      { tier: SILVER, value: "30 min/month" },
      { tier: GOLD, value: "2 hrs/month" },
      { tier: ENTERPRISE, value: "Agreed" },
    ],
    sortOrder: 50,
  },
  {
    key: "locations",
    label: "Locations",
    category: "Team",
    status: FEATURE_STATUS.COMING_SOON,
    limitKey: "locations",
    plans: [],
    sortOrder: 60,
  },
  {
    key: "featured_credits",
    label: "Featured job credits per month",
    category: "Hiring",
    status: FEATURE_STATUS.COMING_SOON,
    limitKey: "featuredCreditsPerMonth",
    plans: [],
    sortOrder: 70,
  },
  {
    key: "ai_matching",
    label: "AI skills and values matching",
    category: "AI",
    status: FEATURE_STATUS.LIVE,
    plans: ALL_PLANS,
    sortOrder: 100,
  },
  {
    key: "ai_assistant",
    label: "AI hiring assistant",
    category: "AI",
    status: FEATURE_STATUS.LIVE,
    plans: ALL_PLANS,
    sortOrder: 110,
  },
  {
    key: "screening_questions",
    label: "Screening and knockout questions",
    category: "Hiring",
    status: FEATURE_STATUS.LIVE,
    plans: ALL_PLANS,
    sortOrder: 120,
  },
  {
    key: "application_forms",
    label: "Custom application forms",
    category: "Hiring",
    status: FEATURE_STATUS.LIVE,
    plans: ALL_PLANS,
    sortOrder: 130,
  },
];
