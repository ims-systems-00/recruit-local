import { StatusCodes } from "http-status-codes";
import {
  ApiResponse,
  ControllerParams,
  logger,
  NotFoundException,
  UnauthorizedException,
} from "../../../common/helper";
import {
  ApplicationAbilityBuilder,
  ApplicationAuthZEntity,
  ALL_APPLICATION_FIELDS,
  StatusAbilityBuilder,
  StatusAuthZEntity,
} from "@rl/authz";
import { AbilityAction, JobOverviewRange } from "@rl/types";
import * as applicationService from "./application.service";
import * as jobService from "../job/job.service";
import { withTransaction } from "../../../common/helper/database-transaction";
import { sanitizeDocument, sanitizeDocuments, validateUpdatePayload } from "../../../common/helper/authz";
import { applicationListQuerySpec, applicationRoleScopedSecurityQuery } from "./application.query";
import { statusRoleScopedSecurityQuery } from "../status/status.query";
import { runCursorList } from "../../../common/query";
import { toApplicationResponse, toApplicationResponseList } from "./application.dto";
import { enqueueApplicationRanking } from "../../../queue/applicationRankingQueue";
import * as assessService from "./ranking/assess.service";

const caslFieldOptions = {
  fieldsFrom: (rule: { fields?: string[] }) => rule.fields || ALL_APPLICATION_FIELDS,
};

/**
 * Internal helper to keep the controller clean.
 * Sanitizes a single application document based on 'Read' permissions.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const getSanitizedAppResponse = (doc: any, ability: any) => {
  return sanitizeDocument<ApplicationAuthZEntity>(
    doc,
    ability,
    AbilityAction.Read,
    ApplicationAuthZEntity,
    caslFieldOptions
  );
};

export const list = async ({ req }: ControllerParams) => {
  const abilityBuilder = new ApplicationAbilityBuilder(req.session);
  const ability = abilityBuilder.getAbility();

  if (!ability.can(AbilityAction.Read, ApplicationAuthZEntity)) {
    throw new UnauthorizedException(`User ${req.session.user?._id} is not authorized to read applications.`);
  }

  const { docs, pagination } = await runCursorList({
    query: req.query,
    spec: applicationListQuerySpec,
    securityQuery: applicationRoleScopedSecurityQuery(ability),
    // A column read in board order: the default stage is read best match first.
    // Runs before the cursor guard is taken, so a page cursor keys on the sort
    // actually used.
    prepare: async ({ filter, options }) => {
      if (options.sort === applicationService.BOARD_ORDER_SORT) {
        options.sort = await applicationService.boardColumnSort(filter.statusId);
      }
      return {};
    },
    fetch: ({ query, options, offset }) => applicationService.list({ query, options, offset }),
  });

  // After the cursor is built: field stripping can drop the field it keys on.
  const sanitizedDocs = sanitizeDocuments<ApplicationAuthZEntity>(
    docs,
    ability,
    AbilityAction.Read,
    ApplicationAuthZEntity,
    caslFieldOptions
  );

  return new ApiResponse({
    message: "Applications retrieved",
    statusCode: StatusCodes.OK,
    data: toApplicationResponseList(sanitizedDocs),
    fieldName: "applications",
    pagination,
  });
};

export const get = async ({ req }: ControllerParams) => {
  const abilityBuilder = new ApplicationAbilityBuilder(req.session);
  const ability = abilityBuilder.getAbility();

  const application = await applicationService.getOne({
    query: { _id: req.params.id },
  });

  if (!application || !ability.can(AbilityAction.Read, new ApplicationAuthZEntity(application))) {
    throw new UnauthorizedException("You do not have permission to view this application.");
  }

  return new ApiResponse({
    message: "Application retrieved.",
    statusCode: StatusCodes.OK,
    data: toApplicationResponse(getSanitizedAppResponse(application, ability)),
    fieldName: "application",
  });
};

/**
 * Download links for the application's CV and case studies. Gated like `get`
 * — the employer that owns the job, or the candidate who applied — and per
 * field, so a file is only signed for someone who may read that field.
 */
export const files = async ({ req }: ControllerParams) => {
  const abilityBuilder = new ApplicationAbilityBuilder(req.session);
  const ability = abilityBuilder.getAbility();

  const application = await applicationService.getOne({
    query: { _id: req.params.id },
  });
  const authZEntity = application && new ApplicationAuthZEntity(application);

  if (!authZEntity || !ability.can(AbilityAction.Read, authZEntity)) {
    throw new UnauthorizedException("You do not have permission to view this application.");
  }

  return new ApiResponse({
    message: "Application files signed.",
    statusCode: StatusCodes.OK,
    data: await applicationService.signApplicationFiles(application, {
      resume: ability.can(AbilityAction.Read, authZEntity, "resume"),
      caseStudies: ability.can(AbilityAction.Read, authZEntity, "caseStudies"),
    }),
    fieldName: "files",
  });
};

export const update = async ({ req }: ControllerParams) => {
  const abilityBuilder = new ApplicationAbilityBuilder(req.session);
  const ability = abilityBuilder.getAbility();

  const existingApplication = await applicationService.getOne({ query: { _id: req.params.id } });
  if (!existingApplication) throw new NotFoundException("Application not found");

  const authZEntity = new ApplicationAuthZEntity(existingApplication);

  // Row-Level Check
  if (!ability.can(AbilityAction.Update, authZEntity)) {
    throw new UnauthorizedException(`User is not authorized to update this application.`);
  }

  // Field-Level Check
  validateUpdatePayload(req.body, ability, AbilityAction.Update, authZEntity);

  const application = await applicationService.update({
    query: { _id: req.params.id },
    payload: req.body,
  });

  return new ApiResponse({
    message: "Application updated.",
    statusCode: StatusCodes.OK,
    data: toApplicationResponse(getSanitizedAppResponse(application, ability)),
    fieldName: "application",
  });
};

export const create = async ({ req }: ControllerParams) => {
  const abilityBuilder = new ApplicationAbilityBuilder(req.session);
  const ability = abilityBuilder.getAbility();

  // General Create check
  if (!ability.can(AbilityAction.Create, ApplicationAuthZEntity)) {
    throw new UnauthorizedException("You are not authorized to create applications.");
  }

  // Field-level check for creation payload
  validateUpdatePayload(req.body, ability, AbilityAction.Create, new ApplicationAuthZEntity(req.body));

  let applicationId: unknown;

  const response = await withTransaction(async (session) => {
    const application = await applicationService.create({
      payload: {
        ...req.body,
        tenantId: req.session.tenantId,
      },
      session,
    });

    applicationId = application._id;

    await jobService.incrementStats({
      query: { _id: application.jobId!.toString() } as any,
      payload: { totalApplications: 1 },
      session,
    });

    return new ApiResponse({
      message: "Application created.",
      statusCode: StatusCodes.CREATED,
      data: toApplicationResponse(getSanitizedAppResponse(application, ability)),
      fieldName: "application",
    });
  });

  // Enqueued only once the transaction has committed: the worker reads the
  // application back by id, and inside the transaction it would find nothing.
  // Never fails the request — the application is already saved, and an
  // unscored one is merely unranked.
  await enqueueApplicationRanking(applicationId, { charge: true }).catch((err: unknown) =>
    logger.error(`Failed to enqueue ranking for application ${String(applicationId)}: ${String(err)}`)
  );

  return response;
};

export const softRemove = async ({ req }: ControllerParams) => {
  const abilityBuilder = new ApplicationAbilityBuilder(req.session);
  const ability = abilityBuilder.getAbility();

  const existingApplication = await applicationService.getOne({ query: { _id: req.params.id } });

  if (!existingApplication || !ability.can(AbilityAction.Delete, new ApplicationAuthZEntity(existingApplication))) {
    throw new UnauthorizedException("You do not have permission to delete this application.");
  }

  return withTransaction(async (session) => {
    const { application, deleted } = await applicationService.softDelete({
      query: { _id: req.params.id },
      session,
    });

    await jobService.incrementStats({
      query: { _id: application.jobId!.toString() } as any,
      payload: { totalApplications: -1 },
      session,
    });

    return new ApiResponse({
      message: "Application deleted.",
      statusCode: StatusCodes.OK,
      data: {
        application: toApplicationResponse(getSanitizedAppResponse(application, ability)),
        deleted,
      },
      fieldName: "application",
    });
  });
};

export const restore = async ({ req }: ControllerParams) => {
  const abilityBuilder = new ApplicationAbilityBuilder(req.session);
  const ability = abilityBuilder.getAbility();

  const existingApplication = await applicationService.getOneSoftDeleted({ query: { _id: req.params.id } });

  if (!existingApplication || !ability.can(AbilityAction.Update, new ApplicationAuthZEntity(existingApplication))) {
    throw new UnauthorizedException("You do not have permission to restore this application.");
  }

  const { application, restored } = await applicationService.restore({
    query: { _id: req.params.id },
  });

  return new ApiResponse({
    message: "Application restored.",
    statusCode: StatusCodes.OK,
    data: {
      application: toApplicationResponse(getSanitizedAppResponse(application, ability)),
      restored,
    },
    fieldName: "application",
  });
};

export const hardRemove = async ({ req }: ControllerParams) => {
  const abilityBuilder = new ApplicationAbilityBuilder(req.session);
  const ability = abilityBuilder.getAbility();

  const existingApplication = await applicationService.getOneSoftDeleted({ query: { _id: req.params.id } });

  if (!existingApplication || !ability.can(AbilityAction.Delete, new ApplicationAuthZEntity(existingApplication))) {
    throw new UnauthorizedException("You do not have permission to permanently delete this application.");
  }

  const application = await applicationService.hardDelete({
    query: { _id: req.params.id },
  });

  return new ApiResponse({
    message: "Application permanently deleted.",
    statusCode: StatusCodes.OK,
    data: toApplicationResponse(getSanitizedAppResponse(application, ability)),
    fieldName: "application",
  });
};

export const statusUpdate = async ({ req }: ControllerParams) => {
  const abilityBuilder = new ApplicationAbilityBuilder(req.session);
  const ability = abilityBuilder.getAbility();

  const existingApplication = await applicationService.getOne({ query: { _id: req.params.id } });
  if (!existingApplication) throw new NotFoundException("Application not found");

  const authZEntity = new ApplicationAuthZEntity(existingApplication);

  if (!ability.can(AbilityAction.Update, authZEntity)) {
    throw new UnauthorizedException("User is not authorized to update this application's status.");
  }

  // Validate the status field specifically. `statusId` is what the route
  // validates and what CASL grants an employer — `status` is the populated
  // column on the response, and asking to update it was always a 403.
  validateUpdatePayload({ statusId: req.body.statusId }, ability, AbilityAction.Update, authZEntity);

  const application = await applicationService.statusUpdate({
    query: { _id: req.params.id },
    statusId: req.body.statusId,
  });

  return new ApiResponse({
    message: "Application status updated.",
    statusCode: StatusCodes.OK,
    data: toApplicationResponse(getSanitizedAppResponse(application, ability)),
    fieldName: "application",
  });
};

export const moveItemOnBoard = async ({ req }: ControllerParams) => {
  const abilityBuilder = new ApplicationAbilityBuilder(req.session);
  const ability = abilityBuilder.getAbility();

  const existingApplication = await applicationService.getOne({ query: { _id: req.params.id } });
  if (!existingApplication) throw new NotFoundException("Application not found");

  const authZEntity = new ApplicationAuthZEntity(existingApplication);

  if (!ability.can(AbilityAction.Update, authZEntity)) {
    throw new UnauthorizedException("User is not authorized to move this application on the board.");
  }

  // A move writes `statusId` and `rank`, so it is gated on those fields like any
  // other update rather than on the row alone.
  validateUpdatePayload({ statusId: req.body.targetStatusId }, ability, AbilityAction.Update, authZEntity);

  const application = await applicationService.moveItemOnBoard({
    itemId: req.params.id,
    targetStatusId: req.body.targetStatusId,
    targetIndex: req.body.targetIndex,
  });

  return new ApiResponse({
    message: "Application moved on board.",
    statusCode: StatusCodes.OK,
    data: toApplicationResponse(getSanitizedAppResponse(application, ability)),
    fieldName: "application",
  });
};

/** Sends one application that was skipped for the monthly limit for assessment. */
export const assess = async ({ req }: ControllerParams) => {
  const ability = new ApplicationAbilityBuilder(req.session).getAbility();

  const application = await applicationService.getOne({ query: { _id: req.params.id } });

  if (!application || !ability.can(AbilityAction.Update, new ApplicationAuthZEntity(application))) {
    throw new UnauthorizedException("You do not have permission to assess this application.");
  }

  return new ApiResponse({
    message: "Application queued for assessment.",
    statusCode: StatusCodes.ACCEPTED,
    data: await assessService.assessApplication(application),
    fieldName: "assessment",
  });
};

/** Sends a job's applications that were skipped for the monthly limit for assessment, as many as the allowance has left. */
export const assessWaiting = async ({ req }: ControllerParams) => {
  const ability = new ApplicationAbilityBuilder(req.session).getAbility();

  const job = await assessService.findJobForAssessment(req.body.jobId);

  if (!job || !ability.can(AbilityAction.Update, new ApplicationAuthZEntity({ tenantId: String(job.tenantId) }))) {
    throw new UnauthorizedException("You do not have permission to assess this job's applications.");
  }

  return new ApiResponse({
    message: "Applications queued for assessment.",
    statusCode: StatusCodes.ACCEPTED,
    data: await assessService.assessWaitingApplications(job),
    fieldName: "assessment",
  });
};

/**
 * Aggregates for the recruiter's job overview tab. Counts are taken over the
 * applications this caller may read, so a job they don't own reads as empty.
 * Board columns and match-score bands are each left out (null) when the caller
 * can't read the field they are built from.
 */
export const overview = async ({ req }: ControllerParams) => {
  const ability = new ApplicationAbilityBuilder(req.session).getAbility();

  if (!ability.can(AbilityAction.Read, ApplicationAuthZEntity)) {
    throw new UnauthorizedException(`User ${req.session.user?._id} is not authorized to read applications.`);
  }

  const { jobId, range, tz } = req.query as { jobId: string; range: JobOverviewRange; tz: string };

  const statusAbility = new StatusAbilityBuilder(req.session).getAbility();
  const canReadStages =
    ability.can(AbilityAction.Read, ApplicationAuthZEntity, "statusId") &&
    statusAbility.can(AbilityAction.Read, StatusAuthZEntity);

  const data = await applicationService.getOverview({
    query: { $and: [{ jobId }, applicationRoleScopedSecurityQuery(ability)] },
    jobId,
    range,
    tz,
    statusQuery: canReadStages ? statusRoleScopedSecurityQuery(statusAbility) : null,
    includeMatchScore: ability.can(AbilityAction.Read, ApplicationAuthZEntity, "matchScore"),
    includeNotAssessed: ability.can(AbilityAction.Read, ApplicationAuthZEntity, "assessmentStatus"),
  });

  return new ApiResponse({
    message: "Job overview retrieved",
    statusCode: StatusCodes.OK,
    data,
    fieldName: "overview",
  });
};
