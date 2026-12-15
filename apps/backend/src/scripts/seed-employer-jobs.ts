import mongoose, { Types } from "mongoose";
import dotenv from "dotenv";
dotenv.config();
import {
  EMPLOYMENT_TYPE,
  JOBS_STATUS_ENUMS,
  JOB_SKILL_REQUIREMENT_ENUMS,
  PERIOD_ENUMS,
  QUERY_TYPE_ENUMS,
  REQUIRED_DOCUMENTS_ENUMS,
  WORKING_DAYS_ENUMS,
  WORKPLACE_ENUMS,
} from "@rl/types";
import { connectDB } from "../.config/database";
import { Job, Tenant, User } from "../models";
import * as jobService from "../v1/modules/job/job.service";
import { createBodySchema } from "../v1/modules/job/job.validation";
import { assertJobSkills, assertJobValues } from "../v1/modules/job/job.assertions";
import { enforceLimit, getUsage } from "../v1/modules/billing/limits.service";
import { getEntitlements } from "../v1/modules/billing/entitlement.service";
import { TIER_DISPLAY_NAMES } from "../v1/modules/billing/billing.config";
import { enqueueJobKeywords } from "../queue/keywordUpdateQueue";
import { salaryUpdateQueue } from "../queue/salaryUpdateQueue";
import { agenda } from "../agenda/config";
import { JOB_NAME } from "../agenda/constants";
import { logger } from "../common/helper/logger";
import {
  Family,
  Seniority,
  buildJobSkills,
  buildJobValues,
  loadCatalogues,
  profileFor,
  seniorityOf,
} from "./job-seed-profiles";

/**
 * Dev-only: fill an employer's account with live jobs, as many as their plan has
 * free live-vacancy slots for (up to the 100 titles below, if the plan has no
 * cap). Every job has the full set of details the job form collects, catalogue
 * skills and values that fit the title, and screening questions.
 *
 * Jobs go through the same steps as the job form: validated against the create
 * schema, created as a draft, then published inside the plan's live-jobs limit,
 * with keywords, geocoding, expiry and salary data queued as the API does.
 * Titles the employer already has are skipped, so re-running only fills slots
 * that have since freed up. Every payload is built and checked before anything
 * is written. Run with:
 *   pnpm --filter @rl/backend seed:jobs:dev <employer email>
 */

/** In order of use, mixed across families so a small plan still gets a varied set. */
const TITLES = [
  "Senior Frontend Developer",
  "Registered Nurse",
  "Data Analyst",
  "Head Chef",
  "Digital Marketing Executive",
  "HR Business Partner",
  "Electrician",
  "Product Manager",
  "Management Accountant",
  "Warehouse Operative",
  "Customer Success Manager",
  "Graphic Designer",
  "Backend Developer",
  "Store Manager",
  "Paralegal",
  "Customer Support Advisor",
  "Social Worker",
  "Fundraising Manager",
  "Laboratory Technician",
  "Office Manager",
  "Junior Data Scientist",
  "Barista",
  "Account Executive",
  "Care Assistant",
  "Full Stack Developer",
  "Social Media Manager",
  "Payroll Officer",
  "HGV Class 1 Driver",
  "Product Designer",
  "Recruitment Consultant",
  "DevOps Engineer",
  "Retail Sales Assistant",
  "Legal Counsel",
  "Plumbing and Heating Engineer",
  "Data Engineer",
  "Executive Assistant",
  "Policy Officer",
  "Volunteer Coordinator",
  "Research Scientist",
  "Technical Support Engineer",
  "SEO Specialist",
  "Financial Analyst",
  "Delivery Driver",
  "UX Researcher",
  "Physiotherapist",
  "Restaurant Manager",
  "Mobile Developer",
  "Sales Development Representative",
  "Talent Acquisition Specialist",
  "Data Entry Clerk",
  "Senior Backend Engineer",
  "Pharmacist",
  "Copywriter",
  "Bookkeeper",
  "Forklift Operator",
  "Motion Designer",
  "Product Owner",
  "Partnerships Manager",
  "Environmental Consultant",
  "Support Team Lead",
  "QA Engineer",
  "Hotel Receptionist",
  "Machine Learning Engineer",
  "Data Protection Officer",
  "Learning & Development Manager",
  "Project Coordinator",
  "Warehouse Supervisor",
  "Healthcare Assistant",
  "Site Labourer",
  "Sustainability Manager",
  "Performance Marketing Manager",
  "Finance Director",
  "Cyber Security Engineer",
  "Video Editor",
  "Business Intelligence Developer",
  "Junior Frontend Developer",
  "Operations Manager",
  "HR Administrator",
  "Accounts Payable Clerk",
  "Email Marketing Executive",
  "Chef de Partie",
  "Analytics Engineer",
  "Architectural Technician",
  "Senior Data Scientist",
  "Content Marketing Manager",
  "UI Designer",
  "Lead Full Stack Engineer",
  "Prompt Engineer",
  "Marketing Intern",
  "Senior Accountant",
  "Photographer",
  "Supply Chain Analyst",
  "Senior Product Manager",
  "Lifecycle Marketing Manager",
  "Senior DevOps Engineer",
  "Head of Marketing",
  "Graduate Data Analyst",
  "Technical Program Manager",
  "Senior Mobile Developer",
  "Senior Staff Nurse",
];

const { MONDAY, TUESDAY, SATURDAY, SUNDAY } = WORKING_DAYS_ENUMS;
const { REMOTE, HYBRID, ONSITE } = WORKPLACE_ENUMS;

interface FamilyDetails {
  category: string;
  team: string;
  pitch: string;
  responsibilities: string[];
  /** Yearly, for a mid-level role. */
  salary: number;
  /** Set for families where non-senior roles are paid by the hour. */
  hourly?: number;
  workplaces: WORKPLACE_ENUMS[];
  hours: { startTime: string; endTime: string };
  daysOff: WORKING_DAYS_ENUMS[];
  documents: REQUIRED_DOCUMENTS_ENUMS[];
}

const OFFICE_HOURS = { startTime: "09:00", endTime: "17:30" };
const WEEKEND = [SATURDAY, SUNDAY];

const FAMILY_DETAILS: Record<Family, FamilyDetails> = {
  engineering: {
    category: "Software Engineering",
    team: "engineering",
    pitch: "You'll work in a small product team shipping features our customers use every day, with code review, CI and a sensible on-call rota.",
    responsibilities: [
      "Design, build and ship features end to end",
      "Write clean, tested code and review your teammates' pull requests",
      "Work with product and design to shape what we build next",
      "Keep our services fast, reliable and secure",
      "Share what you learn through pairing, docs and tech talks",
    ],
    salary: 55000,
    workplaces: [HYBRID, REMOTE],
    hours: OFFICE_HOURS,
    daysOff: WEEKEND,
    documents: [],
  },
  data: {
    category: "Data & Analytics",
    team: "data",
    pitch: "You'll turn messy data into decisions, working closely with product, operations and leadership.",
    responsibilities: [
      "Build and maintain reliable data pipelines and models",
      "Answer business questions with clear analysis and dashboards",
      "Agree with stakeholders the metrics that matter",
      "Keep data quality, documentation and governance high",
      "Present findings in plain language to non-technical colleagues",
    ],
    salary: 52000,
    workplaces: [HYBRID, REMOTE],
    hours: OFFICE_HOURS,
    daysOff: WEEKEND,
    documents: [],
  },
  design: {
    category: "Design",
    team: "design",
    pitch: "You'll shape how our brand and products look and feel, from first sketch to final handoff.",
    responsibilities: [
      "Take briefs from first concepts to polished final work",
      "Run feedback sessions and iterate quickly",
      "Keep our design system and brand guidelines consistent",
      "Work closely with marketing, product and engineering",
      "Present your work and the thinking behind it",
    ],
    salary: 42000,
    workplaces: [HYBRID, REMOTE],
    hours: OFFICE_HOURS,
    daysOff: WEEKEND,
    documents: [REQUIRED_DOCUMENTS_ENUMS.PORTFOLIO],
  },
  product: {
    category: "Product Management",
    team: "product",
    pitch: "You'll own a product area end to end, deciding what we build and why.",
    responsibilities: [
      "Own the roadmap for your product area",
      "Talk to customers regularly and turn what you learn into clear requirements",
      "Prioritise with engineering and design",
      "Define success metrics and track outcomes after launch",
      "Keep stakeholders informed and aligned",
    ],
    salary: 62000,
    workplaces: [HYBRID],
    hours: OFFICE_HOURS,
    daysOff: WEEKEND,
    documents: [],
  },
  marketing: {
    category: "Marketing",
    team: "marketing",
    pitch: "You'll help more of the right people find us, across channels we measure carefully.",
    responsibilities: [
      "Plan and run campaigns across our key channels",
      "Track performance and report on what's working",
      "Create and brief compelling content",
      "Work with sales to generate qualified leads",
      "Test new ideas and scale the ones that work",
    ],
    salary: 38000,
    workplaces: [HYBRID, REMOTE],
    hours: OFFICE_HOURS,
    daysOff: WEEKEND,
    documents: [],
  },
  sales: {
    category: "Sales & Business Development",
    team: "commercial",
    pitch: "You'll build relationships with new and existing customers and help them get real value from working with us.",
    responsibilities: [
      "Build and manage a healthy pipeline of opportunities",
      "Run discovery calls, demos and negotiations",
      "Keep the CRM accurate and up to date",
      "Work with customer success to grow existing accounts",
      "Hit and exceed your quarterly targets",
    ],
    salary: 36000,
    workplaces: [HYBRID, ONSITE],
    hours: OFFICE_HOURS,
    daysOff: WEEKEND,
    documents: [],
  },
  support: {
    category: "Customer Support",
    team: "customer support",
    pitch: "You'll be the friendly, knowledgeable voice our customers rely on when they need help.",
    responsibilities: [
      "Resolve customer queries by phone, email and live chat",
      "Troubleshoot issues and escalate where needed",
      "Log and track cases accurately",
      "Spot recurring problems and feed them back to the product team",
      "Help keep our help centre articles up to date",
    ],
    salary: 28000,
    workplaces: [HYBRID, ONSITE],
    hours: OFFICE_HOURS,
    daysOff: WEEKEND,
    documents: [],
  },
  finance: {
    category: "Finance & Accounting",
    team: "finance",
    pitch: "You'll keep our numbers accurate and help the business make confident financial decisions.",
    responsibilities: [
      "Prepare accurate month-end and year-end accounts",
      "Reconcile ledgers and investigate variances",
      "Support budgeting, forecasting and audits",
      "Make sure we stay compliant with HMRC requirements",
      "Improve our finance processes and controls",
    ],
    salary: 45000,
    workplaces: [HYBRID, ONSITE],
    hours: OFFICE_HOURS,
    daysOff: WEEKEND,
    documents: [REQUIRED_DOCUMENTS_ENUMS.CERTIFICATES],
  },
  legal: {
    category: "Legal & Compliance",
    team: "legal",
    pitch: "You'll help the business move quickly while staying on the right side of the law.",
    responsibilities: [
      "Draft and review contracts and policies",
      "Advise colleagues on legal and regulatory risk",
      "Manage case files and legal records",
      "Track regulatory changes that affect us",
      "Work with external counsel when needed",
    ],
    salary: 48000,
    workplaces: [HYBRID],
    hours: OFFICE_HOURS,
    daysOff: WEEKEND,
    documents: [REQUIRED_DOCUMENTS_ENUMS.CERTIFICATES],
  },
  people: {
    category: "Human Resources",
    team: "people",
    pitch: "You'll help us hire, grow and look after a team people love working in.",
    responsibilities: [
      "Advise managers on employee relations and policy",
      "Run recruitment campaigns from brief to offer",
      "Manage onboarding, contracts and HR records",
      "Support performance, learning and wellbeing programmes",
      "Keep us compliant with UK employment law",
    ],
    salary: 40000,
    workplaces: [HYBRID, ONSITE],
    hours: OFFICE_HOURS,
    daysOff: WEEKEND,
    documents: [],
  },
  admin: {
    category: "Administration",
    team: "operations",
    pitch: "You'll keep the office and the team running smoothly day to day.",
    responsibilities: [
      "Manage diaries, meetings and travel",
      "Keep records, files and systems organised and accurate",
      "Be the first point of contact for visitors and calls",
      "Coordinate suppliers, facilities and office supplies",
      "Support projects across the business",
    ],
    salary: 28000,
    workplaces: [ONSITE, HYBRID],
    hours: OFFICE_HOURS,
    daysOff: WEEKEND,
    documents: [],
  },
  logistics: {
    category: "Logistics & Warehousing",
    team: "operations",
    pitch: "You'll keep goods moving safely and on time across our sites.",
    responsibilities: [
      "Pick, pack and dispatch orders accurately",
      "Follow health and safety procedures at all times",
      "Load and unload deliveries safely",
      "Keep stock levels and records accurate",
      "Support the team to hit daily targets",
    ],
    salary: 32000,
    hourly: 13.25,
    workplaces: [ONSITE],
    hours: { startTime: "07:00", endTime: "15:30" },
    daysOff: WEEKEND,
    documents: [REQUIRED_DOCUMENTS_ENUMS.CERTIFICATES],
  },
  hospitality: {
    category: "Hospitality",
    team: "front of house and kitchen",
    pitch: "You'll help create the warm, welcoming experience our guests come back for.",
    responsibilities: [
      "Deliver friendly, efficient service to every guest",
      "Prepare food and drinks to our standards",
      "Keep work areas clean and follow food safety rules",
      "Handle payments and bookings accurately",
      "Work as part of a busy, supportive team",
    ],
    salary: 30000,
    hourly: 12.9,
    workplaces: [ONSITE],
    hours: { startTime: "10:00", endTime: "18:00" },
    daysOff: [MONDAY, TUESDAY],
    documents: [],
  },
  retail: {
    category: "Retail",
    team: "store",
    pitch: "You'll help customers find what they need and keep our store looking its best.",
    responsibilities: [
      "Serve customers and help them find the right products",
      "Run the till and handle payments accurately",
      "Replenish stock and keep displays tidy",
      "Help with deliveries and stock counts",
      "Support store targets and promotions",
    ],
    salary: 32000,
    hourly: 12.85,
    workplaces: [ONSITE],
    hours: OFFICE_HOURS,
    daysOff: [SUNDAY, MONDAY],
    documents: [],
  },
  healthcare: {
    category: "Healthcare",
    team: "care",
    pitch: "You'll deliver safe, compassionate care to the people who rely on us.",
    responsibilities: [
      "Provide person-centred care in line with care plans",
      "Monitor and record patient wellbeing accurately",
      "Give medication and treatments where trained",
      "Work closely with families and the wider care team",
      "Follow safeguarding and infection control procedures",
    ],
    salary: 36000,
    workplaces: [ONSITE],
    hours: { startTime: "08:00", endTime: "20:00" },
    daysOff: [MONDAY, TUESDAY],
    documents: [REQUIRED_DOCUMENTS_ENUMS.CERTIFICATES],
  },
  publicSector: {
    category: "Public Sector",
    team: "community services",
    pitch: "You'll make a real difference to people and communities across the region.",
    responsibilities: [
      "Manage a caseload and build trusting relationships",
      "Assess needs and put the right support in place",
      "Write clear reports and keep accurate records",
      "Work with partner agencies and local services",
      "Contribute to policy and service improvements",
    ],
    salary: 38000,
    workplaces: [HYBRID, ONSITE],
    hours: OFFICE_HOURS,
    daysOff: WEEKEND,
    documents: [REQUIRED_DOCUMENTS_ENUMS.CERTIFICATES],
  },
  charity: {
    category: "Charity & Non-profit",
    team: "fundraising and community",
    pitch: "You'll help raise the money and support that keep our mission going.",
    responsibilities: [
      "Build relationships with supporters, volunteers and partners",
      "Plan and deliver fundraising campaigns and events",
      "Track income and report on impact",
      "Recruit, train and support volunteers",
      "Tell compelling stories about the difference we make",
    ],
    salary: 32000,
    workplaces: [HYBRID],
    hours: OFFICE_HOURS,
    daysOff: WEEKEND,
    documents: [],
  },
  science: {
    category: "Science & Research",
    team: "research",
    pitch: "You'll carry out careful, well-documented work that our clients and partners depend on.",
    responsibilities: [
      "Plan and carry out experiments, tests or surveys",
      "Record results accurately and analyse data",
      "Follow lab safety and quality procedures",
      "Write clear technical reports",
      "Keep equipment calibrated and well maintained",
    ],
    salary: 38000,
    workplaces: [ONSITE],
    hours: { startTime: "08:30", endTime: "17:00" },
    daysOff: WEEKEND,
    documents: [REQUIRED_DOCUMENTS_ENUMS.CERTIFICATES],
  },
  trades: {
    category: "Construction & Trades",
    team: "site",
    pitch: "You'll work on varied projects across homes and commercial sites in the area.",
    responsibilities: [
      "Carry out installations, repairs and maintenance to a high standard",
      "Read drawings and follow specifications",
      "Work safely and follow site health and safety rules",
      "Keep tools, vans and sites tidy",
      "Communicate clearly with clients and site managers",
    ],
    salary: 38000,
    workplaces: [ONSITE],
    hours: { startTime: "07:30", endTime: "16:30" },
    daysOff: WEEKEND,
    documents: [REQUIRED_DOCUMENTS_ENUMS.CERTIFICATES],
  },
};

const CITIES = [
  "Reading",
  "London",
  "Manchester",
  "Birmingham",
  "Leeds",
  "Bristol",
  "Oxford",
  "Cambridge",
  "Edinburgh",
  "Glasgow",
  "Cardiff",
  "Newcastle upon Tyne",
  "Nottingham",
  "Southampton",
  "Brighton",
  "Sheffield",
];

const LOCATION_NOTES = [
  "Five minutes' walk from the train station",
  "Free on-site parking",
  "City centre office, close to bus routes",
  "Bike storage and showers on site",
  "Step-free access throughout the building",
];

const BENEFITS = [
  "25 days' holiday plus bank holidays",
  "Workplace pension with a 5% employer contribution",
  "Private medical insurance",
  "Cycle to work scheme",
  "£1,000 a year learning budget",
  "Enhanced parental leave",
  "Employee assistance programme",
];

const SALARY_FACTOR: Record<Seniority, number> = { junior: 0.72, mid: 1, senior: 1.45 };
const YEARS: Record<Seniority, number> = { junior: 0, mid: 3, senior: 6 };
const EXPECTED_EXPERIENCE: Record<Seniority, string> = {
  junior: "Less than 1 year",
  mid: "1 to 3 years",
  senior: "More than 5 years",
};

// a page of the job form's rich text editor: "- " makes a bullet, "## " a bold heading
const toDraft = (lines: string[]) =>
  JSON.stringify({
    blocks: lines.map((line, index) => {
      const bullet = line.startsWith("- ");
      const heading = line.startsWith("## ");
      const text = bullet ? line.slice(2) : heading ? line.slice(3) : line;
      return {
        key: `b${index}`,
        text,
        type: bullet ? "unordered-list-item" : "unstyled",
        depth: 0,
        inlineStyleRanges: heading ? [{ offset: 0, length: text.length, style: "BOLD" }] : [],
        entityRanges: [],
        data: {},
      };
    }),
    entityMap: {},
  });

const roundTo = (amount: number, step: number) => Math.round(amount / step) * step;

const pick = <T>(items: T[], index: number): T => items[index % items.length];

const buildPayload = (
  title: string,
  index: number,
  { companyName, email, phone }: { companyName: string; email: string; phone: string },
  catalogues: Awaited<ReturnType<typeof loadCatalogues>>
) => {
  const profile = profileFor(title);
  if (!profile) throw new Error(`No skills profile matches "${title}"`);

  const seniority = seniorityOf(title);
  const details = FAMILY_DETAILS[profile.family];
  const skills = buildJobSkills(profile, seniority, catalogues.skillId);
  const values = buildJobValues(profile, seniority, catalogues.value);

  const city = pick(CITIES, index);
  const workplace = pick(details.workplaces, index);
  const hourly = details.hourly !== undefined && seniority !== "senior";
  const intern = /\bintern\b/i.test(title);
  const employmentType = intern
    ? EMPLOYMENT_TYPE.INTERN
    : hourly && index % 2 === 1
      ? EMPLOYMENT_TYPE.PART_TIME
      : !hourly && index % 9 === 4
        ? EMPLOYMENT_TYPE.CONTRACT
        : EMPLOYMENT_TYPE.FULL_TIME;
  const years = intern ? 0 : YEARS[seniority];

  const namesBy = (requirement: JOB_SKILL_REQUIREMENT_ENUMS) =>
    skills.filter((row) => row.requirement === requirement).map(({ name }) => name);
  const required = namesBy(JOB_SKILL_REQUIREMENT_ENUMS.REQUIRED);
  const preferred = namesBy(JOB_SKILL_REQUIREMENT_ENUMS.PREFERRED);

  const description = toDraft([
    `${companyName} is hiring a ${title} to join our ${details.team} team in ${city}. ${details.pitch}`,
    "",
    "## What you'll bring",
    years ? `- ${years}+ years' experience in a similar role` : "- No previous experience needed, full training provided",
    ...required.map((name) => `- Confidence with ${name}`),
    ...(preferred.length ? [`- Nice to have: ${preferred.join(", ")}`] : []),
    "",
    "## What we offer",
    ...[0, 1, 2].map((offset) => `- ${pick(BENEFITS, index + offset * 2)}`),
  ]);

  const endDate = new Date();
  endDate.setDate(endDate.getDate() + 30 + (index % 4) * 7);

  return {
    title,
    category: details.category,
    description,
    responsibility: toDraft(details.responsibilities.map((line) => `- ${line}`)),
    aboutUs: `${companyName} is a UK employer that hires for values as well as skills. We're a friendly, growing team and we invest in the people who join us.`,
    email,
    number: phone,
    vacancy: seniority === "senior" ? 1 : 1 + (index % 3),
    location: `${city}, United Kingdom`,
    locationAdditionalInfo:
      workplace === REMOTE ? "Fully remote within the UK, with occasional team days" : pick(LOCATION_NOTES, index),
    workplace,
    employmentType,
    workingDays: employmentType === EMPLOYMENT_TYPE.PART_TIME ? 3 : 7 - details.daysOff.length,
    weekends: details.daysOff,
    workingHours: details.hours,
    salary: hourly
      ? Math.max(12.75, Number(((details.hourly ?? 0) * (seniority === "junior" ? 0.96 : 1)).toFixed(2)))
      : roundTo(details.salary * SALARY_FACTOR[seniority] * (intern ? 0.8 : 1), 500),
    period: hourly ? PERIOD_ENUMS.HOURLY : PERIOD_ENUMS.YEARLY,
    yearOfExperience: years,
    endDate: endDate.toISOString(),
    requiredDocuments: [
      REQUIRED_DOCUMENTS_ENUMS.RESUME,
      ...(index % 3 === 0 ? [REQUIRED_DOCUMENTS_ENUMS.COVER_LETTER] : []),
      ...details.documents,
    ],
    additionalQueries: [
      {
        question: "Do you have the right to work in the UK?",
        type: QUERY_TYPE_ENUMS.SINGLE_CHOICE,
        options: ["Yes", "No"],
        isRequired: true,
        expectedAnswer: "Yes",
        isKnockout: true,
      },
      {
        question: `How much experience do you have with ${required[0] ?? skills[0].name}?`,
        type: QUERY_TYPE_ENUMS.SINGLE_CHOICE,
        options: ["None yet", "Less than 1 year", "1 to 3 years", "3 to 5 years", "More than 5 years"],
        isRequired: true,
        expectedAnswer: intern ? "None yet" : EXPECTED_EXPERIENCE[seniority],
      },
      {
        question: `Our team values "${values[0].label}". Tell us about a time you showed it at work.`,
        type: QUERY_TYPE_ENUMS.PARAGRAPH,
        isRequired: true,
      },
      {
        question: "What is your notice period?",
        type: QUERY_TYPE_ENUMS.SINGLE_CHOICE,
        options: ["Available now", "1 week", "2 weeks", "1 month", "More than 1 month"],
        isRequired: false,
      },
    ],
    skills: skills.map(({ skill, level, requirement }) => ({ skill: String(skill), level, requirement })),
    values: values.map(({ value, priority }) => ({ value: String(value), priority })),
  };
};

const seedEmployerJobs = async () => {
  const [email] = process.argv.slice(2).filter((arg) => arg !== "--");
  if (!email) throw new Error("Usage: seed-employer-jobs <employer email>");

  try {
    await connectDB();
    logger.info(`Connected to ${process.env.NODE_ENV} database`);

    const user = await User.findOne({ email: email.toLowerCase() }).select("email tenantId").lean();
    if (!user) throw new Error(`No user with email ${email}`);
    if (!user.tenantId) throw new Error(`${email} has no organisation, so it can't post jobs`);
    const tenantId = new Types.ObjectId(String(user.tenantId));

    const tenant = await Tenant.findById(tenantId).select("name phone").lean();
    if (!tenant) throw new Error(`Organisation ${tenantId} not found`);

    const [usage, entitlements] = await Promise.all([getUsage(tenantId), getEntitlements(tenantId)]);
    const { used, limit } = usage.liveJobs ?? { used: 0, limit: 0 };
    const free = limit === null ? TITLES.length : Math.max(0, limit - used);
    const planName = TIER_DISPLAY_NAMES[entitlements.tier] ?? entitlements.tier;
    logger.info(`${tenant.name} is on ${planName}: ${used} live of ${limit ?? "unlimited"}, ${free} free`);
    if (!free) {
      logger.warn("No free live-vacancy slots, so nothing to create.");
      return;
    }

    const existing = new Set(
      await Job.distinct("title", { tenantId, "deleteMarker.status": { $ne: true } })
    );
    const titles = TITLES.filter((title) => !existing.has(title)).slice(0, free);
    if (!titles.length) {
      logger.warn("This employer already has every seed title.");
      return;
    }

    const catalogues = await loadCatalogues();
    const company = { companyName: tenant.name, email: user.email, phone: tenant.phone || "0118 496 0123" };

    // build and check every job first, so a bad one fails the run before any write
    const payloads = [];
    for (const [index, title] of titles.entries()) {
      const { value, error } = createBodySchema.validate(buildPayload(title, index, company, catalogues), {
        abortEarly: false,
      });
      if (error) throw new Error(`"${title}" is not a valid job: ${error.message}`);
      await assertJobSkills({ skills: value.skills, publishing: true });
      await assertJobValues({ values: value.values, publishing: true });
      payloads.push(value);
    }

    await agenda._ready;

    let created = 0;
    for (const payload of payloads) {
      const job = await jobService.create({ payload: { ...payload, tenantId } });
      await enforceLimit(tenantId, "liveJobs", (session) =>
        jobService.setStatus({ query: { _id: job.id }, status: JOBS_STATUS_ENUMS.OPEN, session })
      );

      // the same follow-ups the API runs when a job is published
      await enqueueJobKeywords(job.id);
      await agenda.schedule(new Date(payload.endDate), JOB_NAME.EXPIRE_JOB_POST, { jobId: job.id });
      await salaryUpdateQueue.addJob("salary-update", {
        jobId: job.id,
        title: payload.title,
        salary: payload.salary,
        location: payload.location,
        yearOfExperience: payload.yearOfExperience,
      });

      created += 1;
      logger.info(`${created}/${payloads.length} ${payload.title} (${payload.location})`);
    }

    logger.info(`Created and published ${created} jobs for ${tenant.name}.`);
  } catch (error) {
    logger.error("Seeding employer jobs failed", error);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
    process.exit();
  }
};

seedEmployerJobs();
