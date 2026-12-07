'use server';
import { axiosServer } from '@/lib/http/axios.server';
import { handleServerError } from '@/lib/http/handleServerError';
import {
  JobData,
  JobListBackendResponse,
  JobListFilters,
  JobListResponse,
} from './job.type';
import { jobIdParamsSchema, JobItemBackendResponse } from './job.validation';
import { MultiStepJobFormValues } from '@/app/(authenticated)/(recruiter)/recruiter/job/[uid]/edit/job.schema';
import qs from 'qs';

type SuccessResponse<T = any> = {
  success: true;
  message: string;
  data: T;
};

type ErrorResponse = {
  success: false;
  message: string;
  code?: string;
  data?: unknown;
};

export type ApiResponse<T = any> = SuccessResponse<T> | ErrorResponse;

const API_ENDPOINT = '/jobs';
const PUBLIC_API_ENDPOINT = '/public/jobs';

export async function createJob(data: { title: string }): Promise<ApiResponse> {
  try {
    const res = await axiosServer.post(API_ENDPOINT, data);

    return {
      success: true,
      data: res.data.job,
      message: res.data.message,
    };
  } catch (error) {
    return handleServerError(error, 'Failed');
  }
}

/**
 * Copies a job into the caller's organisation as a new draft. There is no
 * body: the server decides what is copied.
 */
export async function duplicateJob(id: string): Promise<ApiResponse<JobData>> {
  try {
    await jobIdParamsSchema.validate({ id });

    const res = await axiosServer.post<JobItemBackendResponse>(
      `${API_ENDPOINT}/${id}/duplicate`,
    );

    return {
      success: true,
      data: res.data.job,
      message: res.data.message || 'Job copied',
    };
  } catch (error) {
    return handleServerError(error, 'Failed to copy job');
  }
}

export async function getJobs(
  params?: JobListFilters,
): Promise<ApiResponse<JobListResponse>> {
  try {
    const res = await axiosServer.get<JobListBackendResponse>(API_ENDPOINT, {
      params: {
        cursor: params?.cursor,
        limit: params?.limit || 10,
        clientSearch: params?.clientSearch,
        status: params?.status,
        employmentType: params?.employmentType,
        workplace: params?.workplace,
        salaryMode: params?.salaryMode,
        period: params?.period,
        matched: params?.matched,
      },
      paramsSerializer: (params) =>
        qs.stringify(params, { arrayFormat: 'brackets' }),
    });
    // const backendResponse = await postListResponseSchema.validate(res.data, {
    //   stripUnknown: true,
    // });

    return {
      success: true,
      data: {
        docs: res.data.jobs || [],
        pagination: res.data.pagination,
      },
      message: res.data.message || 'Successful',
    };
  } catch (error) {
    return handleServerError(error, 'Failed to fetch posts');
  }
}

export async function getJobById(id: string): Promise<ApiResponse<JobData>> {
  try {
    await jobIdParamsSchema.validate({ id });

    const res = await axiosServer.get<JobItemBackendResponse>(
      `${API_ENDPOINT}/${id}`,
    );

    // const backendResponse = await postItemResponseSchema.validate(res.data, {
    //   stripUnknown: true,
    // });

    return {
      success: true,
      data: res.data.job,
      message: res.data.message || 'Successful',
    };
  } catch (error) {
    return handleServerError(error, 'Failed to fetch post');
  }
}

export async function updateJob({
  id,
  data,
}: {
  id: string;
  data: Partial<MultiStepJobFormValues>;
}): Promise<ApiResponse> {
  try {
    const res = await axiosServer.put(`${API_ENDPOINT}/${id}`, data);

    return {
      success: true,
      data: res.data.job,
      message: res.data.message,
    };
  } catch (error) {
    return handleServerError(error, 'Failed');
  }
}

//for public user

export async function getPublicJobs(
  params?: JobListFilters,
): Promise<ApiResponse<JobListResponse>> {
  try {
    const res = await axiosServer.get<JobListBackendResponse>(
      PUBLIC_API_ENDPOINT,
      {
        params: {
          cursor: params?.cursor,
          limit: params?.limit || 10,
          clientSearch: params?.clientSearch,
          status: params?.status,
          employmentType: params?.employmentType,
          workplace: params?.workplace,
          salaryMode: params?.salaryMode,
          period: params?.period,
        },
        paramsSerializer: (params) =>
          qs.stringify(params, { arrayFormat: 'brackets' }),
      },
    );
    // const backendResponse = await postListResponseSchema.validate(res.data, {
    //   stripUnknown: true,
    // });

    return {
      success: true,
      data: {
        docs: res.data.jobs || [],
        pagination: res.data.pagination,
      },
      message: res.data.message || 'Successful',
    };
  } catch (error) {
    return handleServerError(error, 'Failed to fetch posts');
  }
}

export async function getPublicJobById(
  id: string,
): Promise<ApiResponse<JobData>> {
  try {
    await jobIdParamsSchema.validate({ id });

    const res = await axiosServer.get<JobItemBackendResponse>(
      `${PUBLIC_API_ENDPOINT}/${id}`,
    );

    // const backendResponse = await postItemResponseSchema.validate(res.data, {
    //   stripUnknown: true,
    // });

    return {
      success: true,
      data: res.data.job,
      message: res.data.message || 'Successful',
    };
  } catch (error) {
    return handleServerError(error, 'Failed to fetch post');
  }
}
