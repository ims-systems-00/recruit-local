import * as yup from 'yup';
import type {
  APPLICATION_ASSESSMENT_STATUS_ENUMS,
  JobOverviewRange as JobOverviewRangeValue,
} from '@rl/types';
import type { CursorPaginatedResponse, ApiResponse } from '@/types/api';
import {
  createApplicationSchema,
  updateApplicationSchema,
  applicationSchema,
  moveApplicationToColumnSchema,
} from './application.validation';

// --- INFERRED TYPES FROM SCHEMAS ---
export type ApplicationCreateInput = yup.InferType<
  typeof createApplicationSchema
>;
export type ApplicationUpdateInput = yup.InferType<
  typeof updateApplicationSchema
>;
export type Application = yup.InferType<typeof applicationSchema>;

export type MoveApplicationToColumnInput = yup.InferType<
  typeof moveApplicationToColumnSchema
>;

// --- QUERY FILTERS ---
export type ApplicationListFilters = {
  jobId?: string;
  cursor?: string;
  limit?: number;
  clientSearch?: string;
  statusId?: string;
  /** Unset: newest first, or board order for a column (`statusId`). */
  sort?: '-matchScore' | '-createdAt' | 'createdAt' | '-rank';
  assessmentStatus?: { in: APPLICATION_ASSESSMENT_STATUS_ENUMS[] };
};

// --- FRONTEND RESPONSE TYPES ---
export type ApplicationListResponse = CursorPaginatedResponse<Application>;
export type ApplicationApiResponse<T> = ApiResponse<T>;

/** A short-lived link that downloads one of the application's files by its name. */
export type ApplicationFileLink = {
  _id: string;
  name: string;
  url: string;
};

/** Download links for an application's CV and case studies. */
export type ApplicationFiles = {
  resume: ApplicationFileLink | null;
  caseStudies: ApplicationFileLink[];
};

export type { AssessApplicationsResponseDto as AssessApplicationsResult } from '@rl/types';

// --- JOB OVERVIEW ---
export type {
  JobOverviewRange,
  JobOverviewDailyDto as JobOverviewDaily,
  JobOverviewStageDto as JobOverviewStage,
  JobOverviewMatchScoreDto as JobOverviewMatchScore,
  JobOverviewResponseDto as JobOverview,
} from '@rl/types';

export type JobOverviewFilters = {
  jobId: string;
  range: JobOverviewRangeValue;
  tz?: string;
};
