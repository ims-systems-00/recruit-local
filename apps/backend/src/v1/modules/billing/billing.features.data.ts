import { FEATURE_STATUS, PLAN_TIER } from "@rl/types";
import { IFeatureInput, IFeaturePlan } from "../../../models/feature.model";

const { PAYG, BRONZE, SILVER, GOLD, ENTERPRISE } = PLAN_TIER;
const { LIVE, COMING_SOON } = FEATURE_STATUS;

const PAID = { value: "Paid", included: false };

type Cell = boolean | string | typeof PAID;

// cells in pricing-table order: Single, Bronze, Silver, Gold; Enterprise gets Gold's
const cells = (single: Cell, bronze: Cell, silver: Cell, gold: Cell): IFeaturePlan[] =>
  (
    [
      [PAYG, single],
      [BRONZE, bronze],
      [SILVER, silver],
      [GOLD, gold],
      [ENTERPRISE, gold],
    ] as const
  ).flatMap(([tier, cell]): IFeaturePlan[] => {
    if (cell === false) return [];
    if (cell === true) return [{ tier, value: null }];
    if (typeof cell === "string") return [{ tier, value: cell }];
    return [{ tier, ...cell }];
  });

// the pricing page table, row for row; the seeder syncs everything here except status
export const FEATURE_SEED: IFeatureInput[] = [
  {
    key: "live_jobs",
    label: "Live vacancies",
    category: "Hiring",
    status: LIVE,
    limitKey: "liveJobs",
    plans: [{ tier: PAYG, value: "1/30 days" }],
    sortOrder: 10,
  },
  {
    key: "team_users",
    label: "Employer users",
    category: "Team",
    // invitations are switched off in api-routes.ts
    status: COMING_SOON,
    limitKey: "users",
    plans: [],
    sortOrder: 20,
  },
  {
    key: "core_hiring",
    label: "Dashboard, applications, messaging, basic ATS, employer profile",
    category: "Hiring",
    status: LIVE,
    plans: cells(true, true, true, true),
    sortOrder: 30,
  },
  {
    key: "culture_matching",
    label: "Values, mindset, working style and culture matching",
    category: "AI",
    status: LIVE,
    plans: cells(false, true, true, true),
    sortOrder: 40,
  },
  {
    key: "ai_screening",
    label: "AI ranking / advert writing / screening",
    category: "AI",
    status: LIVE,
    plans: cells(false, "Basic", "Advanced", "Advanced"),
    sortOrder: 50,
  },
  {
    key: "ai_assessments",
    label: "AI candidate assessments per month",
    category: "AI",
    status: COMING_SOON,
    limitKey: "aiAssessmentsPerMonth",
    plans: [],
    sortOrder: 60,
  },
  {
    key: "careers_page",
    label: "Branded careers page and embedding",
    category: "Branding",
    status: COMING_SOON,
    plans: cells(false, false, true, true),
    sortOrder: 70,
  },
  {
    key: "interview_scheduling",
    label: "Interview scheduling / talent pool",
    category: "Hiring",
    status: COMING_SOON,
    plans: cells(false, false, true, true),
    sortOrder: 80,
  },
  {
    key: "recruitment_analytics",
    label: "Recruitment analytics",
    category: "Insights",
    status: COMING_SOON,
    plans: cells("Basic", "Basic", "Advanced", "Advanced"),
    sortOrder: 90,
  },
  {
    key: "edi_reporting",
    label: "EDI and social-value reporting",
    category: "Insights",
    status: COMING_SOON,
    plans: cells(false, false, "Basic", "Advanced"),
    sortOrder: 100,
  },
  {
    key: "locations",
    label: "Business locations",
    category: "Team",
    status: COMING_SOON,
    limitKey: "locations",
    plans: [],
    sortOrder: 110,
  },
  {
    key: "approval_workflows",
    label: "Approval workflows",
    category: "Team",
    status: COMING_SOON,
    plans: cells(false, false, false, true),
    sortOrder: 120,
  },
  {
    key: "featured_credits",
    label: "Featured credits per month",
    category: "Hiring",
    status: COMING_SOON,
    limitKey: "featuredCreditsPerMonth",
    plans: [],
    sortOrder: 130,
  },
  {
    key: "support",
    label: "Support",
    category: "Support",
    status: LIVE,
    plans: cells("Email", "Email", "Email/Phone", "Priority"),
    sortOrder: 140,
  },
  {
    key: "hr_advice",
    label: "Professional HR advice per month",
    category: "HR",
    status: COMING_SOON,
    plans: cells(PAID, PAID, "30 min", "120 min"),
    sortOrder: 150,
  },
  {
    key: "hr_library",
    label: "HR document library",
    category: "HR",
    status: COMING_SOON,
    plans: cells(PAID, PAID, true, true),
    sortOrder: 160,
  },
  {
    key: "annual_hr_review",
    label: "Annual HR review",
    category: "HR",
    status: COMING_SOON,
    plans: cells(PAID, PAID, PAID, "Included"),
    sortOrder: 170,
  },
];
