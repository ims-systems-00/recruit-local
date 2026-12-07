/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { Types, ClientSession } from "mongoose";
import { Job, Favourite } from "../../../models";
import { getOne as getTenant } from "../tenant/tenant.service";
import { NotFoundException } from "../../../common/helper";
import {
  matchQuery,
  excludeDeletedQuery,
  onlyDeletedQuery,
  cursorPageStages,
  toCursorPage,
} from "../../../common/query";
import { sanitizeQueryIds } from "../../../common/helper/sanitizeQueryIds";
import {
  alreadyAlliped,
  alreadysaved,
  applicantPreviewLookupQuery,
  hybridSearchStages,
  jobAttachmentsLookupQuery,
  jobProjectionQuery,
  jobSkillsLookupQuery,
  jobValuesLookupQuery,
} from "./job.query";
import * as FileMediaService from "../file-media/file-media.service";
import { modelNames } from "../../../models/constants";
import { JOBS_STATUS_ENUMS, VISIBILITY_ENUM } from "@rl/types";
import {
  IJobListParams,
  IJobGetParams,
  IJobUpdateParams,
  IJobCreateParams,
  IJobIncrementStatsParams,
} from "./job.interface";
import * as statusService from "../status/status.service";
import { enqueueJobKeywords } from "../../../queue/keywordUpdateQueue";
import { enqueueJobGeocode } from "../../../queue/geocodeQueue";

/**
 * Helper to fetch tenant data for job autofill
 */
const _autoFill = async (tenantId: string, session?: ClientSession) => {
  const tenant = await getTenant({ query: { _id: tenantId }, session });
  if (!tenant || !tenant.email || !tenant.phone || !tenant.description)
    throw new NotFoundException("Organization data not found for auto fill.");

  return {
    email: tenant.email,
    number: tenant.phone,
    aboutUs: tenant.description,
  };
};

const getMongoSession = (session?: ClientSession) => {
  return session && typeof (session as any).inTransaction === "function" ? session : undefined;
};

export const list = async ({
  query = {},
  options,
  session,
  tenantId,
  jobProfileId,
  matchKeywords,
  feedOrder,
  searchTerm,
  searchVector,
  searchPreFilter,
  offset,
  withApplicantPreview,
}: IJobListParams) => {
  const limit = options?.limit && options.limit > 0 ? options.limit : 10;

  const aggregate = Job.aggregate([
    // Atlas search has to be stage 0 — nothing may precede $search/$vectorSearch.
    // The $match below stays the security boundary; the pre-filter inside the
    // search stage is only there to keep recall up.
    ...(searchTerm ? hybridSearchStages(searchTerm, searchVector ?? [], searchPreFilter) : []),
    ...matchQuery(sanitizeQueryIds(query)),
    ...excludeDeletedQuery(),
    ...jobProjectionQuery(),
    ...(matchKeywords?.length
      ? [
          {
            $addFields: {
              matchScore: { $size: { $setIntersection: [{ $ifNull: ["$keywords", []] }, matchKeywords] } },
            },
          },
        ]
      : []),
    ...(feedOrder?.length
      ? [
          {
            $addFields: {
              feedRank: {
                $indexOfArray: [
                  feedOrder.filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id)),
                  "$_id",
                ],
              },
            },
          },
        ]
      : []),

    // In search mode $rankFusion already ordered the results, so `options.sort`
    // is unset and no $sort is emitted — any $sort here would throw that
    // ordering away. Otherwise this sorts on (field, _id) so the keyset cursor
    // has a total order to walk.
    ...cursorPageStages(options?.sort ? String(options.sort) : undefined, offset ?? 0, limit),

    // Per-viewer flags and skill names — moved past the $limit so they join the
    // page instead of every matching job.
    ...alreadyAlliped(jobProfileId),
    ...alreadysaved(tenantId, jobProfileId),
    ...jobSkillsLookupQuery(),
    ...jobValuesLookupQuery(),
    ...(withApplicantPreview ? applicantPreviewLookupQuery() : []),
  ]);

  const mongoSession = getMongoSession(session);
  if (mongoSession) aggregate.session(mongoSession);

  return toCursorPage(await aggregate, limit);
};

/**
 * How many jobs match, ignoring paging. `list` no longer returns a total — a
 * cursor page skips the `$count` branch on purpose — so the callers that report
 * one (the agent tools) ask for it explicitly.
 */
export const count = ({ query = {}, session }: IJobGetParams) =>
  Job.countDocuments(
    { $and: [sanitizeQueryIds(query), { "deleteMarker.status": { $ne: true } }] },
    { session: getMongoSession(session) }
  );

export const getOne = async ({ query = {}, session, tenantId, jobProfileId }: IJobGetParams) => {
  const aggregate = Job.aggregate([
    ...matchQuery(sanitizeQueryIds(query)),
    ...excludeDeletedQuery(),
    ...jobProjectionQuery(),
    ...jobAttachmentsLookupQuery(),
    ...jobSkillsLookupQuery(),
    ...jobValuesLookupQuery(),
    ...alreadyAlliped(jobProfileId),
    ...alreadysaved(tenantId, jobProfileId),
  ]);

  const mongoSession = getMongoSession(session);
  if (mongoSession) aggregate.session(mongoSession);

  const jobs = await aggregate;
  if (jobs.length === 0) throw new NotFoundException("Job not found.");
  return jobs[0];
};

export const listSoftDeleted = async ({ query = {}, options, session, offset = 0 }: IJobListParams) => {
  const limit = options?.limit && options.limit > 0 ? options.limit : 10;

  const aggregate = Job.aggregate([
    ...matchQuery(sanitizeQueryIds(query)),
    ...onlyDeletedQuery(),
    ...jobProjectionQuery(),
    ...cursorPageStages(options?.sort ? String(options.sort) : undefined, offset, limit),
    ...jobSkillsLookupQuery(),
    ...jobValuesLookupQuery(),
  ]);

  const mongoSession = getMongoSession(session);
  if (mongoSession) aggregate.session(mongoSession);

  return toCursorPage(await aggregate, limit);
};

export const getOneSoftDeleted = async ({ query = {}, session }: IJobGetParams) => {
  const aggregate = Job.aggregate([
    ...matchQuery(sanitizeQueryIds(query)),
    ...onlyDeletedQuery(),
    ...jobProjectionQuery(),
    ...jobAttachmentsLookupQuery(),
    ...jobSkillsLookupQuery(),
    ...jobValuesLookupQuery(),
  ]);

  const mongoSession = getMongoSession(session);
  if (mongoSession) aggregate.session(mongoSession);

  const jobs = await aggregate;
  if (jobs.length === 0) throw new NotFoundException("Job not found in trash.");
  return jobs[0];
};

export const create = async ({ payload, session }: IJobCreateParams) => {
  // 1. Generate Title if missing
  if (!payload.title) {
    const numberOfJobs = await Job.countDocuments({ tenantId: payload.tenantId }).session(session || null);
    payload.title = `Untitled Job ${numberOfJobs + 1}`;
  }

  // 2. Handle AutoFill
  if (payload.autoFill) {
    const autoFillData = await _autoFill(payload.tenantId!.toString(), session);
    payload = { ...payload, ...autoFillData };
  }

  // 3. Pre-generate ID for attachment relationship
  const jobId = new Types.ObjectId();
  let attachmentIds: Types.ObjectId[] = [];

  // 4. Handle Attachments
  if (payload.attachmentsStorage && payload.attachmentsStorage.length > 0) {
    const attachmentPromises = payload.attachmentsStorage.map((storage) =>
      FileMediaService.create({
        payload: {
          collectionName: modelNames.JOB,
          collectionDocument: jobId,
          storageInformation: storage,
          visibility: VISIBILITY_ENUM.PUBLIC,
        },
        // session,
      })
    );
    const createdAttachments = await Promise.all(attachmentPromises);
    attachmentIds = createdAttachments.map((file: any) => file._id);
  }

  const { attachmentsStorage, autoFill, ...cleanPayload } = payload;

  let job = new Job({
    ...cleanPayload,
    _id: jobId,
    attachmentIds,
  });

  job = await job.save({ session });

  // seed the default kanban pipeline for this job (New Applicants is the entry/default column)
  await statusService.createMany({
    payloads: [
      {
        collectionName: modelNames.JOB,
        collectionId: job._id as Types.ObjectId,
        tenantId: job.tenantId,
        label: "New Applicants",
        default: true,
        weight: 0,
      },
      {
        collectionName: modelNames.JOB,
        collectionId: job._id as Types.ObjectId,
        tenantId: job.tenantId,
        label: "Interview",
        default: false,
        weight: 1,
      },
      {
        collectionName: modelNames.JOB,
        collectionId: job._id as Types.ObjectId,
        tenantId: job.tenantId,
        label: "Hire",
        default: false,
        weight: 2,
      },
    ],
  });

  await enqueueJobKeywords(job.id);
  if (job.location) await enqueueJobGeocode(job.id);

  // Reads return each skill as `{ _id, name }` and each value as `{ _id, label,
  // type }` (jobSkillsLookupQuery / jobValuesLookupQuery); match that.
  if (job.skills?.length) await job.populate({ path: "skills.skill", select: "name" });
  if (job.values?.length) await job.populate({ path: "values.value", select: "label type" });

  return job;
};

export const update = async ({ query, payload, session }: IJobUpdateParams) => {
  const sanitizedQuery = sanitizeQueryIds(query);
  const job = await getOne({ query: sanitizedQuery, session });

  // 1. Handle AutoFill
  if (payload.autoFill) {
    const autoFillData = await _autoFill(job.tenantId!.toString(), session);
    payload = { ...payload, ...autoFillData };
  }

  let updatedAttachmentIds = job.attachmentIds || [];
  // Attachments this write drops. Deleted only once the job is saved: deleting a
  // FileMedia also deletes its file from storage.
  let removedAttachmentIds: Types.ObjectId[] = [];

  // 2. Handle Attachments. The form sends the job's full new set, so keep the
  // files the job already has (same key), add the new ones and drop the rest —
  // re-creating a kept file would delete it along with its old FileMedia.
  if (payload.attachmentsStorage) {
    const existing: { _id: Types.ObjectId; storageInformation?: { Key?: string } }[] = job.attachments ?? [];
    const existingByKey = new Map(existing.map((file) => [file.storageInformation?.Key, file._id]));
    const sentKeys = new Set(payload.attachmentsStorage.map((storage) => storage.Key));

    updatedAttachmentIds = await Promise.all(
      payload.attachmentsStorage.map(
        async (storage) =>
          existingByKey.get(storage.Key) ??
          (
            await FileMediaService.create({
              payload: {
                collectionName: modelNames.JOB,
                collectionDocument: job._id,
                storageInformation: storage,
                visibility: VISIBILITY_ENUM.PUBLIC,
              },
              // session,
            })
          )._id
      )
    );
    removedAttachmentIds = existing
      .filter((file) => !sentKeys.has(file.storageInformation?.Key as string))
      .map((file) => file._id);
  }

  const { attachmentsStorage, autoFill, ...cleanPayload } = payload;

  const updatedJob = await Job.findOneAndUpdate(
    { _id: job._id },
    {
      $set: {
        ...cleanPayload,
        attachmentIds: updatedAttachmentIds,
      },
    },
    { new: true, session }
  );

  if (!updatedJob) throw new NotFoundException("Job not found.");

  // The job no longer points at these, so a failed cleanup is logged rather than
  // failing a save that has already happened.
  await Promise.all(
    removedAttachmentIds.map((id) =>
      FileMediaService.hardDelete({ query: { _id: id.toString() } }).catch((error) =>
        console.error(`Failed to delete FileMedia ${id} for job ${job._id}`, error)
      )
    )
  );

  await enqueueJobKeywords((updatedJob as any)._id);
  // Only a sent location can have changed; the worker skips text it has already geocoded.
  if (cleanPayload.location !== undefined) await enqueueJobGeocode((updatedJob as any)._id);

  const jobResponse = await getOne({ query: { _id: (updatedJob as any)._id.toString() }, session });
  return jobResponse;
};

/** A status-only write with no side effects, so it's safe inside a retried transaction. */
export const setStatus = async ({
  query,
  status,
  session,
}: IJobGetParams & { status: JOBS_STATUS_ENUMS }) => {
  const sanitizedQuery = sanitizeQueryIds(query);
  const { matchedCount } = await Job.updateOne(sanitizedQuery, { $set: { status } }, { session });
  if (!matchedCount) throw new NotFoundException("Job not found.");
};

export const softDelete = async ({ query, session }: IJobGetParams) => {
  const sanitizedQuery = sanitizeQueryIds(query);
  const { deleted } = await Job.softDelete(sanitizedQuery, { session });

  if (!deleted) throw new NotFoundException("Job not found to delete.");
  return { deleted };
};

export const hardDelete = async ({ query, session }: IJobGetParams) => {
  const sanitizedQuery = sanitizeQueryIds(query);
  const job = await getOneSoftDeleted({ query: sanitizedQuery, session });

  // Cleanup Attachments
  if (job.attachmentIds && job.attachmentIds.length > 0) {
    await Promise.all(
      job.attachmentIds.map((id: Types.ObjectId) => FileMediaService.hardDelete({ query: { _id: id.toString() } }))
    );
  }

  const deletedJob = await Job.findOneAndDelete({ _id: job._id }, { session });
  if (!deletedJob) throw new NotFoundException("Job not found to delete.");
  return deletedJob;
};

export const restore = async ({ query, session }: IJobGetParams) => {
  const sanitizedQuery = sanitizeQueryIds(query);
  const { restored } = await Job.restore(sanitizedQuery, { session });

  if (!restored) throw new NotFoundException("Job not found in trash.");
  return { restored };
};

export const incrementStats = async ({ query, payload, session }: IJobIncrementStatsParams) => {
  const sanitizedQuery = sanitizeQueryIds(query);

  const updatedJob = await Job.findOneAndUpdate({ ...sanitizedQuery }, { $inc: payload }, { new: true, session });

  if (!updatedJob) throw new NotFoundException("Job not found.");
  return updatedJob;
};

// favourite job
const favouriteJob = async ({ query, session }: IJobGetParams) => {
  const sanitizedQuery = sanitizeQueryIds(query);
  const favourite = await Favourite.findOne({ ...sanitizedQuery }, null, { session });

  if (!favourite) throw new NotFoundException("Favourite not found.");
  return favourite;
};
