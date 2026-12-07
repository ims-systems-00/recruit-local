import { StatusCodes } from "http-status-codes";
import {
  ApiResponse,
  ControllerParams,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from "../../../common/helper";
import * as jobService from "./job.service";
import { getProfileKeywords } from "./keyword.service";
import { JobAbilityBuilder, JobAuthZEntity, ALL_JOB_FIELDS } from "@rl/authz";
import { AbilityAction, JOBS_STATUS_ENUMS } from "@rl/types";
import { jobListQuerySpec, jobRoleScopedSecurityQuery, jobSearchPreFilter } from "./job.query";
import { runCursorList } from "../../../common/query";
import { getQueryEmbedding } from "../../../common/helper/embedding";
import { toJobResponse, toJobResponseList } from "./job.dto";
import { sanitizeDocument, sanitizeDocuments, validateUpdatePayload } from "../../../common/helper/authz";
import { agenda } from "../../../agenda/config";
import { JOB_NAME } from "../../../agenda/constants";
import { salaryUpdateQueue } from "../../../queue/salaryUpdateQueue";
import { enqueueProfileFeedRebuild } from "../../../queue/profileFeedRebuildQueue";
import { enqueueJobCleanup } from "../../../queue/jobCleanupQueue";
import { readFeedIds } from "./feed.service";
import { assertJobSkills, assertJobValues } from "./job.assertions";
import { computeJobMatch, computeJobMatchBreakdown } from "./match/job-match";
import { loadMatchProfile } from "./match/profile.service";
import { buildJobCopy } from "./job.duplicate";
import type { IJobInput } from "../../../models/job.model";
import type { IJobUpdateParams } from "./job.interface";
import type { Types } from "mongoose";
import { enforceLimit } from "../billing/limits.service";
import { enqueueJobKeywords } from "../../../queue/keywordUpdateQueue";
import pick from "lodash/pick";

const PUBLIC_JOB_FIELDS = [
  "_id",
  "title",
  "description",
  "employmentType",
  "workplace",
  "period",
  "salary",
  "location",
  "locationAdditionalInfo",
  "workingDays",
  "weekends",
  "workingHours",
  "yearOfExperience",
  "vacancy",
  "endDate",
  "keywords",
  "category",
  "tenantId",
  "totalApplications",
  "createdAt",
  "updatedAt",
];

const PUBLIC_JOB_DETAIL_FIELDS = [
  ...PUBLIC_JOB_FIELDS,
  "aboutUs",
  "responsibility",
  "requiredDocuments",
  "attachments",
  "email",
  "number",
  "skills",
  "values",
];

/**
 * A value's `priority` (and the `weight` derived from it) is the employer's own
 * ranking — CASL keeps it from candidates, so the public page drops it too.
 * `pick` cannot reach into array rows, hence this.
 */
const withoutValuePriorities = <T extends { values?: unknown }>(job: T): T =>
  Array.isArray(job.values) ? { ...job, values: job.values.map(({ value }: { value: unknown }) => ({ value })) } : job;

const caslFieldOptions = {
  fieldsFrom: (rule: { fields?: string[] }) => rule.fields || ALL_JOB_FIELDS,
};

/**
 * Internal helper to keep the controller clean.
 * Sanitizes a single job document based on 'Read' permissions.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const getSanitizedJobResponse = (doc: any, ability: any) => {
  return sanitizeDocument<JobAuthZEntity>(doc, ability, AbilityAction.Read, JobAuthZEntity, caslFieldOptions);
};

export const list = async ({ req }: ControllerParams) => {
  const abilityBuilder = new JobAbilityBuilder(req.session);
  const ability = abilityBuilder.getAbility();

  if (!ability.can(AbilityAction.Read, JobAuthZEntity)) {
    throw new UnauthorizedException(`User ${req.session.user?._id} is not authorized to read jobs.`);
  }

  // `matched` and `semantic` switch modes rather than filter, so they are read
  // here; the builder only ever sees the keys jobListQuerySpec declares.
  const { matched, semantic } = req.query;

  let searchTerm: string | undefined;
  let searchVector: number[] | undefined;
  let matchKeywords: string[] | undefined;
  let feedOrder: string[] | undefined;

  const listing = runCursorList({
    query: req.query,
    spec: jobListQuerySpec,
    securityQuery: jobRoleScopedSecurityQuery(ability),

    prepare: async ({ options, search }) => {
      searchTerm = search;
      searchVector = searchTerm && semantic !== false ? await getQueryEmbedding(searchTerm) : undefined;

      let feedIds: string[] = [];

      if (matched && req.session.jobProfileId) {
        matchKeywords = await getProfileKeywords(req.session.jobProfileId);
        if (matchKeywords.length && !searchTerm) {
          // Ranking is the point of matched mode — sort best-match first. A search
          // term outranks it: $rankFusion already ordered those results, and any
          // trailing $sort would throw that ordering away.
          //
          // Narrow to the precomputed feed so Mongo sorts only the already
          // matched candidates instead of the whole collection. Skipped when there
          // is a search term: the feed is capped at 300 profile-matched ids, so
          // searching inside it hides every job outside the candidate's keywords.
          feedIds = await readFeedIds(req.session.jobProfileId);
          if (feedIds.length) {
            // The feed is kept best match first by match percentage — the number
            // on each card — so the list follows the feed's own order.
            feedOrder = feedIds;
            options.sort = "feedRank";
          } else {
            // Cold/evicted feed → build it in the background; this request ranks
            // the full collection by keyword overlap instead (correct, coarser).
            options.sort = "-matchScore -createdAt";
            await enqueueProfileFeedRebuild(req.session.jobProfileId);
          }
        }
      }

      // A $sort would undo the fused ranking, so relevance is the order in search mode.
      if (searchTerm) delete options.sort;

      return {
        // Stale/closed jobs in the feed fall out via the pipeline's soft-delete
        // and security filters, so no per-mutation feed invalidation is needed.
        extraConditions: feedIds.length ? [{ _id: { $in: feedIds } }] : [],
        guardExtras: { semantic: semantic !== false, matched: Boolean(matchKeywords?.length) },
        // Keyset paging needs a stored field to key on. Search is ordered by
        // $rankFusion relevance and matched mode by a computed matchScore —
        // neither has one, so both page by an offset carried inside the token.
        useKeyset: !searchTerm && !matchKeywords?.length,
      };
    },

    fetch: ({ query, options, offset }) =>
      jobService.list({
        query,
        options,
        tenantId: req.session.tenantId,
        jobProfileId: req.session.jobProfileId,
        // A warm feed's order replaces keyword overlap, so matchScore is not computed.
        matchKeywords: feedOrder ? undefined : matchKeywords,
        feedOrder,
        searchTerm,
        searchVector,
        searchPreFilter: jobSearchPreFilter(req.session),
        offset,
        // Asked of the same rules that sanitize the response, so a viewer who may
        // not read who applied (a candidate) never has it joined in the first place.
        withApplicantPreview: ability.can(AbilityAction.Read, JobAuthZEntity, "applicantPreview"),
      }),

    // Legacy `?page=` only. In search mode this counts everything matching the
    // filters, not the fused hits — the totals are approximate until the
    // frontend is off offset paging.
  });

  // The profile is read alongside the page, not after it. Both promises are
  // awaited in the same tick they are created, so neither can reject unobserved.
  const [{ docs, pagination }, matchProfile] = await Promise.all([listing, loadMatchProfile(req.session.jobProfileId)]);

  // Only a viewer with a job profile has anything to be matched against; for
  // everyone else the field is left off rather than sent as null. Scored before
  // sanitizing, which keeps the field (it is in ALL_JOB_FIELDS) and strips the
  // value priorities the matcher never reads anyway.
  const scoredDocs = matchProfile
    ? docs.map((doc) => ({ ...doc, matchPercentage: computeJobMatch(matchProfile, doc) }))
    : docs;

  const sanitizedDocs = sanitizeDocuments<JobAuthZEntity>(
    scoredDocs,
    ability,
    AbilityAction.Read,
    JobAuthZEntity,
    caslFieldOptions
  );

  return new ApiResponse({
    message: "Jobs retrieved",
    statusCode: StatusCodes.OK,
    data: toJobResponseList(sanitizedDocs),
    fieldName: "jobs",
    pagination,
  });
};

export const get = async ({ req }: ControllerParams) => {
  const abilityBuilder = new JobAbilityBuilder(req.session);
  const ability = abilityBuilder.getAbility();

  // Read alongside the job, as on the list.
  const [job, matchProfile] = await Promise.all([
    jobService.getOne({
      query: { _id: req.params.id },
      tenantId: req.session.tenantId,
      jobProfileId: req.session.jobProfileId,
    }),
    loadMatchProfile(req.session.jobProfileId),
  ]);

  // Always authorize against the instance if it exists
  if (!job || !ability.can(AbilityAction.Read, new JobAuthZEntity(job))) {
    throw new UnauthorizedException("You do not have permission to view this job.");
  }

  // As on the list: only a viewer with a job profile is matched, and the fields
  // are left off for everyone else. Scored before sanitizing.
  const match = matchProfile ? computeJobMatchBreakdown(matchProfile, job) : null;
  const scoredJob = matchProfile
    ? { ...job, matchPercentage: match?.percentage ?? null, matchBreakdown: match?.parts ?? null }
    : job;

  const sanitized = getSanitizedJobResponse(scoredJob, ability);

  return new ApiResponse({
    message: "Job retrieved.",
    statusCode: StatusCodes.OK,
    data: toJobResponse(sanitized),
    fieldName: "job",
  });
};

export const create = async ({ req }: ControllerParams) => {
  const abilityBuilder = new JobAbilityBuilder(req.session);
  const ability = abilityBuilder.getAbility();

  // General Create check
  if (!ability.can(AbilityAction.Create, JobAuthZEntity)) {
    throw new UnauthorizedException("You are not authorized to create jobs.");
  }

  // Field-level check for creation payload
  validateUpdatePayload(req.body, ability, AbilityAction.Create, new JobAuthZEntity(req.body));

  // A new job is always a draft (`status` is not accepted on create), so these
  // only check the skills and values it was sent.
  await assertJobSkills({ skills: req.body.skills, publishing: false });
  await assertJobValues({ values: req.body.values, publishing: false });

  const job = await jobService.create({
    payload: {
      ...req.body,
      tenantId: req.session.tenantId,
    },
  });

  if (job.endDate && job.status === JOBS_STATUS_ENUMS.OPEN) {
    await agenda.schedule(new Date(job.endDate), JOB_NAME.EXPIRE_JOB_POST, { jobId: job.id.toString() });
  }

  if (job.title && job.salary) {
    await salaryUpdateQueue.addJob("salary-update", {
      jobId: job.id.toString(),
      title: job.title,
      salary: job.salary,
      location: job.location,
      yearOfExperience: job.yearOfExperience,
    });
  }

  return new ApiResponse({
    message: "Job created successfully.",
    statusCode: StatusCodes.CREATED,
    data: toJobResponse(getSanitizedJobResponse(job, ability)),
    fieldName: "job",
  });
};

/**
 * Copies a job into the caller's organisation as a new draft: one of their own
 * jobs, or another organisation's open job. What is copied is decided by
 * `buildJobCopy`, never by the request, which has no body.
 */
export const duplicate = async ({ req }: ControllerParams) => {
  const ability = new JobAbilityBuilder(req.session).getAbility();

  // A platform admin's `manage` covers Duplicate, but a copy needs an
  // organisation to belong to.
  const tenantId = req.session.tenantId;
  if (!tenantId) {
    throw new ForbiddenException("You need an organisation to copy a job into.");
  }

  const source = await jobService.getOne({ query: { _id: req.params.id } });

  // The same "not found" getOne gives, so another organisation's draft or closed
  // job cannot be told apart from one that does not exist.
  if (!ability.can(AbilityAction.Duplicate, new JobAuthZEntity(source))) {
    throw new NotFoundException("Job not found.");
  }

  const copy = await buildJobCopy({ source, ability, tenantId });

  // buildJobCopy keeps only active skills and values, which is all the skill
  // check tests on a draft. The value check also caps values per type.
  await assertJobValues({ values: copy.values, publishing: false });

  // A draft with no end date, so there is no expiry to schedule. Nor is it sent
  // to the salary queue, which would count the original's salary a second time.
  //
  // TenantInput types `tenantId` as a schema type rather than an id. Mongoose
  // casts the string on save, as it does for `create`'s untyped request body.
  const job = await jobService.create({
    payload: { ...copy, tenantId: tenantId as unknown as IJobInput["tenantId"] },
  });

  return new ApiResponse({
    message: "Job copied to your organisation as a draft.",
    statusCode: StatusCodes.CREATED,
    data: toJobResponse(getSanitizedJobResponse(job, ability)),
    fieldName: "job",
  });
};

// edits are saved first so a refused publish keeps them
const publishJob = async (
  jobId: string,
  tenantId: Types.ObjectId | string,
  { status, ...edits }: IJobUpdateParams["payload"]
) => {
  const query = { _id: jobId };
  if (Object.keys(edits).length) await jobService.update({ query, payload: edits });

  await enforceLimit(tenantId, "liveJobs", (session) =>
    jobService.setStatus({ query, status: JOBS_STATUS_ENUMS.OPEN, session })
  );

  // the keyword job is what puts a newly live job into candidates' feeds
  await enqueueJobKeywords(jobId);
  return jobService.getOne({ query });
};

export const update = async ({ req }: ControllerParams) => {
  const abilityBuilder = new JobAbilityBuilder(req.session);
  const ability = abilityBuilder.getAbility();

  // Fetch the data as it exists now
  const existingJob = await jobService.getOne({ query: { _id: req.params.id } });
  if (!existingJob) throw new NotFoundException("Job not found");

  const authZEntity = new JobAuthZEntity(existingJob);

  // Row-Level Check
  if (!ability.can(AbilityAction.Update, authZEntity)) {
    throw new UnauthorizedException(`User is not authorized to update this job.`);
  }

  // Field-Level Check
  validateUpdatePayload(req.body, ability, AbilityAction.Update, authZEntity);

  // Publishing is the move to `open`, not a repeat of it — re-sending `open` for
  // a job that already is (an older one, say, listed before skills existed)
  // must not start failing.
  const publishing = req.body.status === JOBS_STATUS_ENUMS.OPEN && existingJob.status !== JOBS_STATUS_ENUMS.OPEN;
  await assertJobSkills({
    skills: req.body.skills ?? (publishing ? existingJob.skills : undefined),
    publishing,
  });
  await assertJobValues({
    values: req.body.values ?? (publishing ? existingJob.values : undefined),
    publishing,
  });

  const job = publishing
    ? await publishJob(req.params.id, existingJob.tenantId, req.body)
    : await jobService.update({
        query: { _id: req.params.id },
        payload: req.body,
      });

  // Cancel any previously scheduled expiration for this job to avoid duplicate
  // tasks (e.g. an old endDate firing prematurely after the date is changed).
  await agenda.cancel({ name: JOB_NAME.EXPIRE_JOB_POST, "data.jobId": job._id.toString() });

  if (job.endDate && job.status === JOBS_STATUS_ENUMS.OPEN) {
    await agenda.schedule(new Date(job.endDate), JOB_NAME.EXPIRE_JOB_POST, { jobId: job._id.toString() });
  }

  return new ApiResponse({
    message: "Job updated.",
    statusCode: StatusCodes.OK,
    data: toJobResponse(getSanitizedJobResponse(job, ability)),
    fieldName: "job",
  });
};

export const softRemove = async ({ req }: ControllerParams) => {
  const abilityBuilder = new JobAbilityBuilder(req.session);
  const ability = abilityBuilder.getAbility();

  const existingJob = await jobService.getOne({ query: { _id: req.params.id } });

  if (!existingJob || !ability.can(AbilityAction.SoftDelete, new JobAuthZEntity(existingJob))) {
    throw new UnauthorizedException("You do not have permission to delete this job.");
  }

  const job = await jobService.softDelete({
    query: { _id: req.params.id },
  });

  await enqueueJobCleanup(existingJob._id, "soft");

  return new ApiResponse({
    message: "Job moved to trash.",
    statusCode: StatusCodes.OK,
    data: toJobResponse(getSanitizedJobResponse(job, ability)),
    fieldName: "job",
  });
};

export const restore = async ({ req }: ControllerParams) => {
  const abilityBuilder = new JobAbilityBuilder(req.session);
  const ability = abilityBuilder.getAbility();

  const existingJob = await jobService.getOneSoftDeleted({ query: { _id: req.params.id } });

  if (!existingJob || !ability.can(AbilityAction.Update, new JobAuthZEntity(existingJob))) {
    throw new UnauthorizedException("You do not have permission to restore this job.");
  }

  const query = { _id: req.params.id };
  // a restored live job counts against the plan again
  const job =
    existingJob.status === JOBS_STATUS_ENUMS.OPEN
      ? await enforceLimit(existingJob.tenantId!, "liveJobs", (session) => jobService.restore({ query, session }))
      : await jobService.restore({ query });

  return new ApiResponse({
    message: "Job restored successfully.",
    statusCode: StatusCodes.OK,
    data: toJobResponse(getSanitizedJobResponse(job, ability)),
    fieldName: "job",
  });
};

export const hardRemove = async ({ req }: ControllerParams) => {
  const abilityBuilder = new JobAbilityBuilder(req.session);
  const ability = abilityBuilder.getAbility();

  const existingJob = await jobService.getOneSoftDeleted({ query: { _id: req.params.id } });

  if (!existingJob || !ability.can(AbilityAction.HardDelete, new JobAuthZEntity(existingJob))) {
    throw new UnauthorizedException("You do not have permission to permanently delete this job.");
  }

  const job = await jobService.hardDelete({
    query: { _id: req.params.id },
  });

  await enqueueJobCleanup(existingJob._id, "hard");

  return new ApiResponse({
    message: "Job permanently deleted.",
    statusCode: StatusCodes.OK,
    data: toJobResponse(getSanitizedJobResponse(job, ability)),
    fieldName: "job",
  });
};

export const publicList = async ({ req }: ControllerParams) => {
  const { semantic } = req.query;

  let searchTerm: string | undefined;
  let searchVector: number[] | undefined;

  const { docs, pagination } = await runCursorList({
    query: req.query,
    spec: jobListQuerySpec,
    // No ability here — the public list is open jobs only.
    extraConditions: [{ status: JOBS_STATUS_ENUMS.OPEN }],

    prepare: async ({ options, search }) => {
      searchTerm = search;
      searchVector = searchTerm && semantic !== false ? await getQueryEmbedding(searchTerm) : undefined;

      if (searchTerm) delete options.sort;

      return {
        guardExtras: { semantic: semantic !== false, public: true },
        useKeyset: !searchTerm,
      };
    },

    fetch: ({ query, options, offset }) =>
      jobService.list({ query, options, searchTerm, searchVector, searchPreFilter: jobSearchPreFilter(), offset }),
  });

  // `pick` can drop the keyset field, so this runs after the cursor is built.
  const sanitizedDocs = docs.map((doc) => pick(doc, PUBLIC_JOB_FIELDS));

  return new ApiResponse({
    message: "Jobs retrieved",
    statusCode: StatusCodes.OK,
    data: toJobResponseList(sanitizedDocs),
    fieldName: "jobs",
    pagination,
  });
};

export const publicGet = async ({ req }: ControllerParams) => {
  const job = await jobService.getOne({
    query: { _id: req.params.id },
  });

  if (!job || job.status !== JOBS_STATUS_ENUMS.OPEN) {
    throw new NotFoundException("Job not found.");
  }

  return new ApiResponse({
    message: "Job retrieved.",
    statusCode: StatusCodes.OK,
    data: toJobResponse(withoutValuePriorities(pick(job, PUBLIC_JOB_DETAIL_FIELDS))),
    fieldName: "job",
  });
};
