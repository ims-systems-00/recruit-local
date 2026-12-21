import { Types } from "mongoose";
import {
  APPLICATION_ASSESSMENT_STATUS_ENUMS,
  AssessApplicationsResponseDto,
  JOBS_STATUS_ENUMS,
  PlanLimitKey,
} from "@rl/types";
import { Application, Job } from "../../../../models";
import { BadRequestException, ConflictException, NotFoundException } from "../../../../common/helper/errors/api-error";
import { enqueueApplicationRanking } from "../../../../queue/applicationRankingQueue";
import { assertWithinLimit, getRemaining } from "../../billing/limits.service";

const AI_ASSESSMENTS: PlanLimitKey = "aiAssessmentsPerMonth";

type Id = string | Types.ObjectId;

export interface AssessableJob {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  status?: JOBS_STATUS_ENUMS;
}

export interface WaitingApplication {
  _id: Id;
  jobId?: Id | null;
  assessmentStatus?: APPLICATION_ASSESSMENT_STATUS_ENUMS;
}

const waitingQuery = (jobId: Id) => ({
  jobId: new Types.ObjectId(String(jobId)),
  assessmentStatus: APPLICATION_ASSESSMENT_STATUS_ENUMS.LIMIT_REACHED,
  "deleteMarker.status": { $ne: true },
});

/** The job with just what the assess checks need, or null when it's missing or deleted. */
export const findJobForAssessment = (jobId: Id) =>
  Job.findOne({ _id: jobId, "deleteMarker.status": { $ne: true } })
    .select("_id tenantId status")
    .lean<AssessableJob>();

const assertOpen = (job: AssessableJob) => {
  if (job.status !== JOBS_STATUS_ENUMS.OPEN) {
    throw new BadRequestException("Only applications to an open job can be assessed.");
  }
};

/** Queues one application that was skipped for the monthly limit. Throws PlanLimitException when nothing is left. */
export const assessApplication = async (application: WaitingApplication): Promise<AssessApplicationsResponseDto> => {
  if (application.assessmentStatus !== APPLICATION_ASSESSMENT_STATUS_ENUMS.LIMIT_REACHED) {
    throw new ConflictException("This application has already been assessed.");
  }
  const job = application.jobId ? await findJobForAssessment(application.jobId) : null;
  if (!job) throw new NotFoundException("The job for this application was not found.");
  assertOpen(job);

  const { remaining, entitlements } = await getRemaining(job.tenantId, AI_ASSESSMENTS);
  if (remaining === 0) await assertWithinLimit(job.tenantId, AI_ASSESSMENTS);

  await enqueueApplicationRanking(application._id, { charge: true, seedRank: false });
  const waiting = await Application.countDocuments(waitingQuery(job._id));

  return { queued: 1, stillWaiting: Math.max(0, waiting - 1), resetsAt: entitlements.usagePeriodEnd };
};

/** Queues the job's waiting applications, oldest first, as many as the allowance has left. */
export const assessWaitingApplications = async (job: AssessableJob): Promise<AssessApplicationsResponseDto> => {
  assertOpen(job);

  const [waiting, { remaining, entitlements }] = await Promise.all([
    Application.countDocuments(waitingQuery(job._id)),
    getRemaining(job.tenantId, AI_ASSESSMENTS),
  ]);
  const resetsAt = entitlements.usagePeriodEnd;
  if (!waiting) return { queued: 0, stillWaiting: 0, resetsAt };
  if (remaining === 0) await assertWithinLimit(job.tenantId, AI_ASSESSMENTS);

  const take = remaining === null ? waiting : Math.min(remaining, waiting);
  const oldest = await Application.find(waitingQuery(job._id))
    .sort({ createdAt: 1, _id: 1 })
    .limit(take)
    .select("_id")
    .lean();

  // the worker charges each one, so a race with new applications can't go over the limit
  await Promise.all(oldest.map(({ _id }) => enqueueApplicationRanking(_id, { charge: true, seedRank: false })));

  return { queued: oldest.length, stillWaiting: waiting - oldest.length, resetsAt };
};
