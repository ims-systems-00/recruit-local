import Joi from "joi";
import { APPLICATION_ASSESSMENT_STATUS_ENUMS } from "@rl/types";
import { objectIdValidation } from "../../../common/helper/validate";

const awsStorageSchema = Joi.object({
  Name: Joi.string().required().label("Name"),
  Bucket: Joi.string().required().label("Bucket"),
  Key: Joi.string().required().label("Key"),
}).label("AWS Storage");

// Validates the IApplicationAnswer interface
const applicationAnswerSchema = Joi.object({
  queryId: Joi.string().custom(objectIdValidation).required().label("Query ID"),
  answer: Joi.alternatives()
    .try(Joi.string().allow(""), Joi.array().items(Joi.string()), Joi.number(), Joi.boolean())
    .required()
    .label("Answer"),
}).label("Application Answer");

export const createBodySchema = Joi.object({
  jobId: Joi.string().custom(objectIdValidation).required().label("Job ID"),
  jobProfileId: Joi.string().custom(objectIdValidation).required().label("Job Profile ID"),
  coverLetter: Joi.string().optional().allow("").label("Cover Letter"),

  // Storage payloads
  resumeStorage: awsStorageSchema.optional().label("Resume File Data"),
  caseStudyStorage: Joi.array().items(awsStorageSchema).optional().label("Case Study File Data"),

  // New primitive fields
  answers: Joi.array().items(applicationAnswerSchema).optional().label("Answers"),
  portfolioUrl: Joi.string().uri().optional().allow("").label("Portfolio URL"),
  currentSalary: Joi.number().optional().label("Current Salary"),
  expectedSalary: Joi.number().optional().label("Expected Salary"),

  // Admin/Internal fields (optional on create)
  feedback: Joi.string().optional().allow("").label("Feedback"),
  appliedAt: Joi.date().optional().label("Applied Date"),
});

export const updateBodySchema = Joi.object({
  statusId: Joi.string().custom(objectIdValidation).required().label("Status"),
  coverLetter: Joi.string().optional().allow("").label("Cover Letter"),

  // Storage payloads
  resumeStorage: awsStorageSchema.optional().label("Resume File Data"),
  caseStudyStorage: Joi.array().items(awsStorageSchema).optional().label("Case Study File Data"),

  // New primitive fields
  answers: Joi.array().items(applicationAnswerSchema).optional().label("Answers"),
  portfolioUrl: Joi.string().uri().optional().allow("").label("Portfolio URL"),
  currentSalary: Joi.number().optional().label("Current Salary"),
  expectedSalary: Joi.number().optional().label("Expected Salary"),

  // Admin/Internal fields
  feedback: Joi.string().optional().allow("").label("Feedback"),
  appliedAt: Joi.date().optional().label("Applied Date"),
});

export const statusUpdateBodySchema = Joi.object({
  statusId: Joi.string().custom(objectIdValidation).required().label("Status"),
});

/**
 * The drag-and-drop move. `targetIndex` is the position within the target
 * column, counted from the top, so 0 is the card the recruiter sees first.
 */
export const moveBoardItemBodySchema = Joi.object({
  targetStatusId: Joi.string().custom(objectIdValidation).required().label("Target Status"),
  targetIndex: Joi.number().integer().min(0).required().label("Target Index"),
});

export const assessWaitingBodySchema = Joi.object({
  jobId: Joi.string().custom(objectIdValidation).required().label("Job ID"),
});

export const idParamsSchema = Joi.object({
  id: Joi.string().custom(objectIdValidation).required().label("Application ID"),
});

/**
 * The contract for `GET /applications`.
 *
 * Joi objects reject unknown keys, which is the point: before this a typo'd param
 * became a `$match` clause and the endpoint quietly returned nothing.
 */
export const listQuerySchema = Joi.object({
  cursor: Joi.string().trim().max(512),
  // Removed: paging is by cursor. Accepted and dropped rather than 400'ing a
  // caller that still sends it.
  page: Joi.any().strip(),
  limit: Joi.number().integer().min(1).max(100).default(10),
  // A board column (`statusId` given) is read in board order: `rank`, highest
  // first, as drag-and-drop writes it — except the default stage, which the
  // list controller reads best match first (`boardColumnSort`). Everything else
  // stays newest first.
  sort: Joi.string()
    .valid("-createdAt", "createdAt", "-matchScore", "matchScore", "-updatedAt", "updatedAt", "-rank", "rank")
    .when("statusId", {
      is: Joi.exist(),
      then: Joi.string().default("-rank"),
      otherwise: Joi.string().default("-createdAt"),
    }),

  clientSearch: Joi.string().trim().max(200).allow(""),

  jobId: Joi.string().custom(objectIdValidation),
  tenantId: Joi.string().custom(objectIdValidation),
  jobProfileId: Joi.string().custom(objectIdValidation),
  statusId: Joi.string().custom(objectIdValidation),
  reference: Joi.string().trim().max(200),
  matchScore: Joi.object({ gte: Joi.number(), lte: Joi.number() }),
  // a bare value or ?assessmentStatus[in][]=..., the shape oneOf reads
  assessmentStatus: Joi.alternatives().try(
    Joi.string().valid(...Object.values(APPLICATION_ASSESSMENT_STATUS_ENUMS)),
    Joi.object({
      in: Joi.array()
        .items(Joi.string().valid(...Object.values(APPLICATION_ASSESSMENT_STATUS_ENUMS)))
        .single(),
    })
  ),
});

const isValidTimeZone = (value: string, helpers: Joi.CustomHelpers) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return helpers.error("any.invalid");
  }
};

/**
 * The contract for `GET /applications/overview`. `tz` is the viewer's IANA
 * timezone, so "today" and the daily buckets match the recruiter's calendar.
 */
export const overviewQuerySchema = Joi.object({
  jobId: Joi.string().custom(objectIdValidation).required().label("Job ID"),
  range: Joi.string().valid("week", "month").default("week").label("Range"),
  tz: Joi.string().trim().max(64).custom(isValidTimeZone).default("UTC").label("Timezone"),
});
