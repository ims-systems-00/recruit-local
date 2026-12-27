import { Job as BullJob } from "bullmq";
import { Types } from "mongoose";
import { ReusableQueue } from "./Queue";
import { rankApplication } from "../v1/modules/application/ranking/ranking.service";

export interface ApplicationRankingData {
  applicationId: string;
  /** Take it from the tenant's monthly AI assessments. Missing on jobs queued before the limit existed. */
  charge?: boolean;
  /** Missing on jobs queued before it existed, which were all new applications. */
  seedRank?: boolean;
}

/**
 * Ranks an application against its job off the request path. Applying is the
 * candidate's moment and should not wait on scoring, and a job's values can
 * change long after the application landed — both are reasons the score is
 * computed here rather than inline.
 *
 * A new application gets `rank` seeded from the score, so the board opens
 * best-match-first; a late assessment leaves it alone. The result, with the matchers' full
 * details, is the job's `returnvalue`, visible on the board at /admin/queues.
 */
export const applicationRankingQueue = new ReusableQueue<ApplicationRankingData>(
  "application-ranking-queue",
  (job: BullJob<ApplicationRankingData>) =>
    rankApplication(job.data.applicationId, {
      seedRank: job.data.seedRank ?? true,
      charge: job.data.charge ?? false,
    })
);

/** Fire-and-forget: score one application. Skips invalid ids and one already queued. */
export const enqueueApplicationRanking = (
  applicationId: unknown,
  { charge, seedRank = true }: { charge: boolean; seedRank?: boolean }
): Promise<unknown> => {
  const id = String(applicationId ?? "");
  if (!Types.ObjectId.isValid(id)) return Promise.resolve();
  return applicationRankingQueue.addJob(
    "application-ranking",
    { applicationId: id, charge, seedRank },
    { deduplication: { id: `application-ranking:${id}` } }
  );
};
