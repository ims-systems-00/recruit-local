import { Schema, model, Model, PaginateModel, AggregatePaginateModel, Types } from "mongoose";
import mongoosePaginate from "mongoose-paginate-v2";
import aggregatePaginate from "mongoose-aggregate-paginate-v2";
import { softDeletePlugin, ISoftDeleteDoc, ISoftDeleteModel } from "./plugins/soft-delete.plugin";
import { modelNames } from "./constants";
import { IBaseDoc } from "./interfaces/base.interface";
import { jobProfilePlugin, JobProfileInput } from "./plugins/jobProfile.plugin";
import { boardablePlugin, IBoardableInput, IBoardableModel } from "./plugins/boardable.plugin";
import { tenantDataPlugin, TenantInput, ITenantDoc, ITenantModel } from "./plugins/tenant-data.plugin";
import { automaticReferencePlugin, IAutomaticReferenceDoc } from "./plugins/automatic-reference.plugin";
import { APPLICATION_ASSESSMENT_STATUS_ENUMS, APPLICATION_MATCH_PART_ENUMS, VALUE_TYPE_ENUM } from "@rl/types";

export interface IApplicationAnswer {
  queryId: Types.ObjectId;
  answer: string | string[] | number | boolean;
}

/** One of the job's values, and whether the candidate matched it when the application was ranked. */
export interface IApplicationValueMatch {
  value: Types.ObjectId;
  /** The value's catalogue label at ranking time. */
  label: string;
  /** True when the candidate earned any credit in the value — evaluated above 0, or selected. */
  matched: boolean;
}

/** The values part of `matchScore` for one value type. */
export interface IApplicationValueCategory {
  type: VALUE_TYPE_ENUM;
  /** Out of `RANKING_SCALE`; null when the job lists no values of this type. */
  score: number | null;
  /** The job's values of this type, in the job's order. Absent on rankings older than pipeline version 8. */
  values?: IApplicationValueMatch[];
}

// must-haves the candidate missed, already applied to the match score
export interface IApplicationMustHaves {
  // required skills missing or 2+ levels short
  missingSkills: Types.ObjectId[];
  // knockout questions answered wrong or left blank
  failedKnockouts: Types.ObjectId[];
  // 0.5 per miss, 1 for none
  factor: number;
}

/** One part of `matchScore`. */
export interface IApplicationMatchPart {
  key: APPLICATION_MATCH_PART_ENUMS;
  /** Out of `RANKING_SCALE`, like `matchScore`; null when the job gave this part nothing to compare. */
  score: number | null;
  /** Share of `matchScore` this part carried, 0-1. */
  influence: number;
  /** The values part only: its score split by value type. */
  categories?: IApplicationValueCategory[];
}

export interface ApplicationInput extends JobProfileInput, IBoardableInput, TenantInput {
  jobId: Types.ObjectId;
  coverLetter?: string;
  caseStudyId?: [Types.ObjectId];
  resumeId?: Types.ObjectId;
  feedback?: string;
  appliedAt?: Date;
  answers?: IApplicationAnswer[];
  portfolioUrl?: string;
  currentSalary?: number;
  expectedSalary?: number;
  /**
   * Composite match score out of `RANKING_SCALE`, written by the
   * application-ranking queue. `rank` is seeded to the same number so a board
   * opens best-match-first, but `rank` is the kanban ordering field and the
   * board rewrites it on every move and rebalance — this is the copy that lasts.
   */
  matchScore?: number;
  /**
   * The parts behind `matchScore`, written with it. Absent until the
   * application is ranked, so an unranked 0 can be told apart from a real one.
   */
  matchBreakdown?: IApplicationMatchPart[];
  // server-only for now, not in the client field list
  mustHaves?: IApplicationMustHaves;
  /**
   * The `RANKING_PIPELINE_VERSION` that wrote `matchScore` and `matchBreakdown`. Anything older is
   * stale and can be found and re-ranked with one query. Never returned to
   * clients — not in `ALL_APPLICATION_FIELDS`.
   */
  rankingVersion?: number;
  // set when ranking was skipped, server-only for now
  assessmentStatus?: APPLICATION_ASSESSMENT_STATUS_ENUMS;
}

export interface IApplicationDoc
  extends ApplicationInput, ISoftDeleteDoc, IBaseDoc, ITenantDoc, IAutomaticReferenceDoc {}

interface IApplicationModel
  extends
    Model<IApplicationDoc>,
    ISoftDeleteModel<IApplicationDoc>,
    PaginateModel<IApplicationDoc>,
    AggregatePaginateModel<IApplicationDoc>,
    IBoardableModel<IApplicationDoc>,
    ITenantModel<IApplicationDoc> {}

const answerSchema = new Schema<IApplicationAnswer>(
  {
    queryId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    answer: {
      type: Schema.Types.Mixed,
      required: true,
    },
  },
  { _id: false }
);

const valueMatchSchema = new Schema<IApplicationValueMatch>(
  {
    value: { type: Schema.Types.ObjectId, ref: modelNames.VALUE, required: true },
    label: { type: String, required: true },
    matched: { type: Boolean, required: true },
  },
  { _id: false }
);

const valueCategorySchema = new Schema<IApplicationValueCategory>(
  {
    type: { type: String, enum: Object.values(VALUE_TYPE_ENUM), required: true },
    score: { type: Number, default: null },
    // undefined rather than [] keeps an older ranking's categories telling "not stored" from "none".
    values: { type: [valueMatchSchema], default: undefined },
  },
  { _id: false }
);

const matchPartSchema = new Schema<IApplicationMatchPart>(
  {
    key: { type: String, enum: Object.values(APPLICATION_MATCH_PART_ENUMS), required: true },
    score: { type: Number, default: null },
    influence: { type: Number, required: true },
    // Only the values part has categories; undefined keeps the others free of an empty [].
    categories: { type: [valueCategorySchema], default: undefined },
  },
  { _id: false }
);

const mustHavesSchema = new Schema<IApplicationMustHaves>(
  {
    missingSkills: { type: [Schema.Types.ObjectId], ref: modelNames.SKILL_CATALOG, default: [] },
    failedKnockouts: { type: [Schema.Types.ObjectId], default: [] },
    factor: { type: Number, required: true },
  },
  { _id: false }
);

const applicationSchema = new Schema<IApplicationDoc>(
  {
    jobId: {
      type: Schema.Types.ObjectId,
      ref: modelNames.JOB,
      required: true,
      index: true,
    },
    coverLetter: { type: String },
    resumeId: {
      type: Schema.Types.ObjectId,
      ref: modelNames.FILE_MEDIA,
      default: null,
    },
    caseStudyId: [
      {
        type: Schema.Types.ObjectId,
        ref: modelNames.FILE_MEDIA,
      },
    ],
    answers: [answerSchema],
    feedback: { type: String },
    appliedAt: { type: Date, default: Date.now },
    portfolioUrl: { type: String },
    currentSalary: { type: Number },
    expectedSalary: { type: Number },
    matchScore: { type: Number, default: 0 },
    // Mongoose defaults arrays to []; undefined keeps "not ranked yet" absent.
    matchBreakdown: { type: [matchPartSchema], default: undefined },
    mustHaves: { type: mustHavesSchema, default: undefined },
    rankingVersion: { type: Number },
    assessmentStatus: { type: String, enum: Object.values(APPLICATION_ASSESSMENT_STATUS_ENUMS) },
  },
  {
    timestamps: true,
  }
);

// --- Plugins ---
applicationSchema.plugin(softDeletePlugin);
applicationSchema.plugin(mongoosePaginate);
applicationSchema.plugin(aggregatePaginate);
applicationSchema.plugin(jobProfilePlugin);
applicationSchema.plugin(boardablePlugin, {
  parentModelName: modelNames.JOB,
  foreignKey: "jobId",
});
applicationSchema.plugin(tenantDataPlugin);

applicationSchema.plugin(
  automaticReferencePlugin({
    model: modelNames.APPLICATION,
    referencePrefix: "APP",
  })
);
// --- Indexes ---
applicationSchema.index({ tenantId: 1 });
applicationSchema.index({ jobId: 1, status: 1 });
applicationSchema.index({ createdAt: -1 });
applicationSchema.index({ resumeId: 1 });
applicationSchema.index({ reference: 1 });
// Best-match-first over one job's applications, independent of board order.
applicationSchema.index({ jobId: 1, matchScore: -1 });
// A job's newest applications, for the employer job list's `applicantPreview`.
applicationSchema.index({ jobId: 1, appliedAt: -1, _id: -1 });

export const Application = model<IApplicationDoc, IApplicationModel>(modelNames.APPLICATION, applicationSchema);
