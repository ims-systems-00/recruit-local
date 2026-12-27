import { AddonItem, UsageAllowanceItem } from './types';

export const MONTHLY_ADDONS: AddonItem[] = [
  {
    id: 'extra-live-slot',
    name: 'Extra Live slot',
    description: 'Advertise more vacancies simultaneously.',
    priceLabel: '£39',
  },
  {
    id: 'extra-employer-user',
    name: 'Extra employer user',
    description: 'Give additional team members access',
    priceLabel: '£15',
  },
  {
    id: 'extra-location',
    name: 'Extra location',
    description: 'Manage recruitment across more business locations.',
    priceLabel: '£25',
  },
  {
    id: 'monthly-organic-social-promotion',
    name: 'Organic social promotion',
    description: 'Reach more candidates through social media.',
    priceLabel: '£79',
  },
];

export const ONE_OFF_ADDONS: AddonItem[] = [
  {
    id: 'featured-advert-30',
    name: 'Featured advert (30 days)',
    description: 'Increase your job advert visibility for 30 days.',
    priceLabel: '£79',
  },
  {
    id: 'upgrade-to-feature',
    name: 'Upgrade to feature',
    description: 'Boost the visibility of an existing job advert.',
    priceLabel: '£30',
  },
  {
    id: 'advert-renewal-30',
    name: 'Advert renewal (30 days)',
    description: 'Keep your job advert live for another 30 days.',
    priceLabel: '£39',
  },
  {
    id: 'extra-ai-assessments',
    name: 'Extra 100 / 500 AI Assessments',
    description: 'Assess more candidates once your monthly allowance runs out.',
    priceLabel: '£25/£99',
    buyable: true,
  },
  {
    id: 'oneoff-organic-social-promotion',
    name: 'Organic social promotion',
    description: 'Reach more candidates through social media.',
    priceLabel: '£29',
  },
  {
    id: 'professional-advert-writing',
    name: 'Professional Advert writing',
    description: 'Attract suitable candidates with professionally written adverts.',
    priceLabel: '£49',
  },
  {
    id: 'assisted-onboarding',
    name: 'Assisted onboarding',
    description: 'Get expert help setting up your account.',
    priceLabel: '£199',
  },
  {
    id: 'half-day-training',
    name: 'Half-day training',
    description: 'Help your team use recruitment tools effectively.',
    priceLabel: '£350',
  },
  {
    id: 'third-party-distribution',
    name: 'Third-party job board distribution',
    description: 'Reach a wider audience across external job boards.',
    priceLabel: 'Quote',
  },
];

export const MONTHLY_ALLOWANCES: UsageAllowanceItem[] = [
  {
    id: 'featured-adverts',
    title: 'Featured adverts',
    status: 'none_left',
    remaining: 0,
    remainingUnit: 'Left',
    used: 2,
    total: 2,
    usedLabel: '2 of 2 used',
    actionLabel: 'Feature vacancy',
    actionHref: '/recruiter/jobs',
  },
  {
    id: 'hr-advisory',
    title: 'HR Advisory',
    status: 'enough_left',
    remaining: 12,
    remainingUnit: 'minutes left',
    used: 18,
    total: 30,
    usedLabel: '18 of 30 min used',
    actionLabel: 'View Consultants',
    actionHref: '/recruiter/upgrade-plan/plan-limits',
  },
];

export const PLAN_LIMITS: UsageAllowanceItem[] = [
  {
    id: 'extra-live-slot',
    title: 'Extra Live slot',
    status: 'enough_left',
    remaining: 4,
    remainingUnit: 'Left',
    used: 6,
    total: 10,
    usedLabel: '6 of 10 used',
    actionLabel: 'Post Job',
    actionHref: '/recruiter/jobs',
  },
  {
    id: 'extra-employer-user',
    title: 'Extra employer user',
    status: 'none_left',
    remaining: 0,
    remainingUnit: 'Left',
    used: 2,
    total: 2,
    usedLabel: '2 of 2 used',
    actionLabel: 'Upgrade Plan',
    actionHref: '/recruiter/upgrade-plan/plans',
  },
  {
    id: 'extra-location',
    title: 'Extra location',
    status: 'enough_left',
    remaining: 1,
    remainingUnit: 'Left',
    used: 1,
    total: 2,
    usedLabel: '1 of 2 used',
    actionLabel: 'Add a location',
    actionHref: '/recruiter/profile',
  },
];

export const BOUGHT_CREDITS: UsageAllowanceItem[] = [
  {
    id: 'advert-credits',
    title: 'Advert credits',
    status: 'enough_left',
    remaining: 12,
    remainingUnit: 'Left',
    used: 8,
    total: 20,
    usedLabel: '8 of 20 used',
    actionLabel: 'View history',
    actionHref: '/recruiter/upgrade-plan/plan-limits',
  },
];

export const OTHER_PLAN_LIMITS_MONTHLY: UsageAllowanceItem[] = [];

export const OTHER_PLAN_LIMITS_ONE_OFF: UsageAllowanceItem[] = [
  {
    id: 'oneoff-extra-location',
    title: 'Extra location',
    status: 'enough_left',
    remaining: 1,
    remainingUnit: 'Left',
    used: 1,
    total: 2,
    usedLabel: '1 of 2 used',
    actionLabel: 'Add a location',
    actionHref: '/recruiter/profile',
  },
  {
    id: 'oneoff-extra-live-slot',
    title: 'Extra Live slot',
    status: 'enough_left',
    remaining: 4,
    remainingUnit: 'Left',
    used: 6,
    total: 10,
    usedLabel: '6 of 10 used',
    actionLabel: 'Post Job',
    actionHref: '/recruiter/jobs',
  },
  {
    id: 'oneoff-advert-renewal',
    title: 'Advert renewal',
    status: 'enough_left',
    remaining: 20,
    remainingUnit: 'Left',
    used: 80,
    total: 100,
    usedLabel: '80 of 100 used',
    actionLabel: 'Post Advert',
    actionHref: '/recruiter/jobs',
  },
  {
    id: 'oneoff-organic-social-promotion',
    title: 'Organic social promotion',
    status: 'enough_left',
    remaining: 8,
    remainingUnit: 'Left',
    used: 2,
    total: 10,
    usedLabel: '2 of 10 used',
    actionLabel: 'Feature a vacancy',
    actionHref: '/recruiter/jobs',
  },
  {
    id: 'oneoff-professional-advert-writing',
    title: 'Professional Advert writing',
    status: 'none_left',
    remaining: 0,
    remainingUnit: 'Left',
    used: 18,
    total: 18,
    usedLabel: '18 of 18 used',
    actionLabel: 'Request advert writing',
  },
  {
    id: 'oneoff-assisted-onboarding',
    title: 'Assisted onboarding',
    status: 'running_low',
    remaining: 2,
    remainingUnit: 'Left',
    used: 3,
    total: 5,
    usedLabel: '3 of 5 used',
    actionLabel: 'Request for Assistant',
  },
  {
    id: 'oneoff-extra-employer-user',
    title: 'Extra employer user',
    status: 'none_left',
    remaining: 0,
    remainingUnit: 'Left',
    used: 2,
    total: 2,
    usedLabel: '2 of 2 used',
    actionLabel: 'Add a user',
  },
];

export const ONE_OFF_AVAILABLE_EXTRAS: AddonItem[] = ONE_OFF_ADDONS.filter(
  (addon) =>
    addon.id === 'half-day-training' ||
    addon.id === 'third-party-distribution',
);
