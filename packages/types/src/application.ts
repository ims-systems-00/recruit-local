import { VISIBILITY_ENUM } from './file-media';
import { QUERY_TYPE_ENUMS } from './job';
import { ProfileSkillResponseDto, ValueScoreResponseDto } from './job-profile';
import { VALUE_TYPE_ENUM, ValueResponseDto } from './value';

/** Public HTTP shape of a single answer to a job's additional query. */
export interface ApplicationAnswerResponseDto {
  queryId: string;
  answer: string | string[] | number | boolean;
  /**
   * Merged in from the job's matching additional query on single-application
   * reads. Absent when that query has since been removed from the job.
   */
  question?: string;
  type?: QUERY_TYPE_ENUMS;
  options?: string[];
  isRequired?: boolean;
  /** Employers only — stripped for candidates. */
  expectedAnswer?: string;
}

/** Populated job profile summary attached to an application response. */
export interface ApplicationJobProfileDto {
  _id: string;
  name?: string;
  email?: string;
  /** The candidate's skills, in profile order. Single-application reads only. */
  skills?: ProfileSkillResponseDto[];
  /** The candidate's values, as their profile shows them. Single-application reads only. */
  values?: ValueResponseDto[];
  /**
   * The candidate's value assessment scores, one per evaluated value, without
   * their answers or feedback. Single-application reads only.
   */
  valueScores?: Pick<
    ValueScoreResponseDto,
    'value' | 'score' | 'evaluatedAt'
  >[];
}

/** Populated status summary attached to an application response. */
export interface ApplicationStatusDto {
  _id: string;
  label?: string;
}

/** Populated file media (resume / case study) attached to an application response. */
export interface ApplicationFileDto {
  _id: string;
  src?: string | null;
  visibility?: VISIBILITY_ENUM;
  storageInformation?: {
    Name?: string;
    Bucket?: string;
    Key?: string;
  };
  thumbnail?: {
    Name?: string;
    Bucket?: string;
    Key?: string;
  };
}

/** What an application's `matchScore`, and each part's `score`, is out of. */
export const MATCH_SCORE_SCALE = 1000;

/**
 * The lowest `matchScore` in each band, on `MATCH_SCORE_SCALE`. Anything below
 * `good` is weak. The job overview counts applications by these, and the
 * applicant view labels one by them.
 */
export const MATCH_SCORE_BAND_FLOORS = { strong: 700, good: 400 } as const;

/**
 * The parts an application's `matchScore` is ranked on. The first four line up
 * with `JOB_MATCH_PART_ENUMS`, the candidate's own match against a job.
 */
export enum APPLICATION_MATCH_PART_ENUMS {
  VALUES = 'values',
  SKILLS = 'skills',
  ROLE = 'role',
  LOCATION = 'location',
  /** How the candidate answered the job's screening questions. */
  QUESTION = 'question',
  EXPERIENCE = 'experience',
}

/** Why an application has no AI assessment. Absent once it is assessed. */
export enum APPLICATION_ASSESSMENT_STATUS_ENUMS {
  /** The tenant had used its monthly AI assessments when the application came in. */
  LIMIT_REACHED = 'limit_reached',
}

/** One of the job's values, and whether the candidate matched it. */
export interface ApplicationValueMatchDto {
  /** The value's catalogue id. */
  value: string;
  /** The value's catalogue label when the application was ranked. */
  label: string;
  /**
   * True when the candidate earns any credit in the value: evaluated it with a
   * score above 0, or selected it without evaluating it.
   */
  matched: boolean;
}

/** The values part of an application's `matchScore`, for one value type. */
export interface ApplicationValueCategoryDto {
  type: VALUE_TYPE_ENUM;
  /** Out of 1000, like `matchScore`. `null` when the job lists no values of this type. */
  score: number | null;
  /**
   * The job's values of this type, in the job's order. Empty when the job lists
   * none of this type; absent on an application ranked before this was stored,
   * until it is re-ranked.
   */
  values?: ApplicationValueMatchDto[];
}

/** One part of an application's `matchScore`, as the application-ranking queue stored it. */
export interface ApplicationMatchPartDto {
  key: APPLICATION_MATCH_PART_ENUMS;
  /**
   * This part alone, out of 1000 like `matchScore`. `null` when the job gave it
   * nothing to compare (no skills, no values, no screening questions), so it
   * was left out of `matchScore` rather than counted as 0.
   */
  score: number | null;
  /** Share of `matchScore` this part carried, 0-1. 0 when `score` is null. */
  influence: number;
  /**
   * The `values` part only: its score split by value type, every type in
   * `VALUE_TYPE_ENUM` order. Weighted by how many of the job's values each type
   * holds, they average back to the part's `score`, give or take rounding and
   * any value since removed from the catalogue.
   */
  categories?: ApplicationValueCategoryDto[];
}

/**
 * Public HTTP shape of an Application.
 *
 * All fields are optional because application responses are CASL field-sanitized
 * — a caller only receives the fields it is permitted to read. Internal fields
 * (deleteMarker, __v) are intentionally omitted. ObjectIds are serialized to
 * strings and dates to ISO. Populated relations (status, jobProfile, resume,
 * caseStudies) are present only when the aggregation looked them up.
 */
export interface ApplicationResponseDto {
  _id?: string;
  id?: string;
  ID?: number;
  reference?: string | null;
  tenantId?: string | null;
  jobId?: string;
  jobProfileId?: string | null;
  statusId?: string | null;
  rank?: number;
  matchScore?: number;
  /**
   * The parts behind `matchScore`, in ranking order. Employers only, like
   * `matchScore`. Absent until the application is ranked, which is how an
   * unranked application's `matchScore` of 0 is told apart from a real 0.
   */
  matchBreakdown?: ApplicationMatchPartDto[];
  /** Why the application has no AI assessment. Absent once it is assessed. Employers only. */
  assessmentStatus?: APPLICATION_ASSESSMENT_STATUS_ENUMS;
  coverLetter?: string;
  resumeId?: string | null;
  caseStudyId?: string[];
  answers?: ApplicationAnswerResponseDto[];
  portfolioUrl?: string;
  currentSalary?: number;
  expectedSalary?: number;
  feedback?: string;
  appliedAt?: string; // ISO
  createdAt?: string; // ISO
  updatedAt?: string; // ISO

  // Populated relations (present only when looked up by the aggregation).
  status?: ApplicationStatusDto;
  jobProfile?: ApplicationJobProfileDto;
  resume?: ApplicationFileDto;
  caseStudies?: ApplicationFileDto[];
}

/** What `POST /applications/:id/assess` and `POST /applications/assess-waiting` queued. */
export interface AssessApplicationsResponseDto {
  /** Sent for assessment, oldest first. Scores arrive once the queue has run. */
  queued: number;
  /** The job's applications still not assessed after this. */
  stillWaiting: number;
  /** When the monthly allowance resets. Null without a paid plan. */
  resetsAt: string | null;
}

export type JobOverviewRange = 'week' | 'month';

/** One day of the overview trend: `new` applied that day, `total` is cumulative up to it. */
export interface JobOverviewDailyDto {
  date: string; // YYYY-MM-DD in the requested timezone
  total: number;
  new: number;
}

/** One board column of the job and how many applications currently sit in it. */
export interface JobOverviewStageDto {
  statusId: string;
  label: string;
  backgroundColor: string;
  count: number;
}

/** Applications bucketed by `matchScore`, at `MATCH_SCORE_BAND_FLOORS`. */
export interface JobOverviewMatchScoreDto {
  strong: number;
  good: number;
  weak: number;
}

/**
 * Public HTTP shape of `GET /applications/overview` — the recruiter's job
 * overview tab. `stages` / `matchScore` are null when the caller may not read
 * `statusId` / `matchScore`. A `*ChangePct` is null when the previous period is 0.
 */
export interface JobOverviewResponseDto {
  range: JobOverviewRange;
  periodStart: string; // ISO
  periodEnd: string; // ISO
  totals: {
    total: number;
    totalChangePct: number | null;
    newApplicants: number;
    newChangePct: number | null;
  };
  daily: JobOverviewDailyDto[];
  stages: JobOverviewStageDto[] | null;
  matchScore: JobOverviewMatchScoreDto | null;
  /** Applications with an `assessmentStatus`. Null when the caller may not read it. */
  notAssessed: number | null;
}
