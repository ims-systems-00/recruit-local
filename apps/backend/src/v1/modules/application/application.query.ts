import { omit } from "lodash";
import { PipelineStage } from "mongoose";
import { eq, ListQuerySpec, oneOf, projectQuery, range } from "../../../common/query";
import { IApplicationDoc, Application } from "../../../models";
import { accessibleBy } from "@casl/mongoose";
import { AbilityAction } from "../../../types/ability";
import { modelNames } from "../../../models/constants";
import { ApplicationAbilityBuilder, ApplicationAuthZEntity } from "@rl/authz";
import { VISIBILITY_ENUM } from "@rl/types";
import { profileSkillsLookupQuery } from "../job-profile/job-profile.query";
import { populateValuesQuery } from "../value/value.query";

export const applicationProjectionQuery = (): PipelineStage[] => {
  const fieldsToExclude: (keyof IApplicationDoc | "__v")[] = ["__v"];
  const selectedFields = Object.keys(omit(Application.schema.paths, fieldsToExclude));
  selectedFields.push("jobProfile");
  selectedFields.push("resume");
  selectedFields.push("caseStudies");
  selectedFields.push("status");

  return projectQuery(selectedFields);
};

/**
 * `jobProfile` as `{ _id, name, email }`. `detailed` adds the profile's skills,
 * each with its catalogue entry, and its values with their assessment scores —
 * for single-application reads, so list pages don't carry every applicant's.
 *
 * Values are populated as the profile's own read populates them, so the
 * recruiter sees the set the candidate does. A score keeps only its value,
 * score and date; the candidate's assessment answers and feedback stay out.
 */
export const populateJobProfileQuery = ({ detailed = false }: { detailed?: boolean } = {}): PipelineStage[] => [
  {
    $lookup: {
      from: modelNames.JOB_PROFILE,
      localField: "jobProfileId",
      foreignField: "_id",

      pipeline: [
        {
          $project: {
            name: 1,
            email: 1,
            ...(detailed
              ? {
                  skills: 1,
                  values: 1,
                  "valueScores.value": 1,
                  "valueScores.score": 1,
                  "valueScores.evaluatedAt": 1,
                }
              : {}),
          },
        },
        ...(detailed ? [...profileSkillsLookupQuery(), ...populateValuesQuery()] : []),
      ] as PipelineStage.Lookup["$lookup"]["pipeline"],
      as: "jobProfile",
    },
  },
  {
    $unwind: {
      path: "$jobProfile",
      preserveNullAndEmptyArrays: true,
    },
  },
];

export const applicationRoleScopedSecurityQuery = (ability: ReturnType<ApplicationAbilityBuilder["getAbility"]>) => {
  const query = accessibleBy(ability, AbilityAction.Read).ofType(ApplicationAuthZEntity);
  return query;
};

export const populateFilesQuery = (): PipelineStage[] => {
  const baseUrl = process.env.PUBLIC_MEDIA_BASE_URL || "";

  return [
    // 1. Populate the Resume (Single ObjectId)
    {
      $lookup: {
        from: modelNames.FILE_MEDIA,
        let: { resumeId: "$resumeId" },
        pipeline: [
          {
            $match: {
              $expr: {
                $eq: ["$_id", "$$resumeId"], // Exact match for single ID
              },
            },
          },
          {
            $addFields: {
              src: {
                $cond: {
                  if: { $eq: ["$visibility", VISIBILITY_ENUM.PUBLIC] },
                  then: { $concat: [baseUrl, "/", "$storageInformation.Key"] },
                  else: null,
                },
              },
            },
          },
          // Exclusion projection to avoid mixed projection errors
          {
            $project: {
              deleteMarker: 0,
              __v: 0,
              collectionName: 0,
              collectionDocument: 0,
              createdAt: 0,
              updatedAt: 0,
            },
          },
        ],
        as: "resume",
      },
    },
    {
      $unwind: {
        path: "$resume",
        preserveNullAndEmptyArrays: true,
      },
    },

    // 2. Populate Case Studies (Array of ObjectIds)
    {
      $lookup: {
        from: modelNames.FILE_MEDIA,
        let: { caseStudyIds: "$caseStudyId" }, // Matches your schema's array field name
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [{ $in: ["$_id", { $ifNull: ["$$caseStudyIds", []] }] }],
              },
            },
          },
          {
            $addFields: {
              src: {
                $cond: {
                  if: { $eq: ["$visibility", VISIBILITY_ENUM.PUBLIC] },
                  then: { $concat: [baseUrl, "/", "$storageInformation.Key"] },
                  else: null,
                },
              },
            },
          },
          // Exclusion projection to avoid mixed projection errors
          {
            $project: {
              deleteMarker: 0,
              __v: 0,
              collectionName: 0,
              collectionDocument: 0,
              createdAt: 0,
              updatedAt: 0,
            },
          },
        ],
        as: "caseStudies", // Output as a clean array
      },
    },
  ];
};

export const populateStatusQuery = (): PipelineStage[] => [
  {
    $lookup: {
      from: modelNames.STATUS,
      localField: "statusId",
      foreignField: "_id",
      pipeline: [
        {
          $project: {
            label: 1,
          },
        },
      ],
      as: "status",
    },
  },
  {
    $unwind: { path: "$status", preserveNullAndEmptyArrays: true },
  },
];

/**
 * Answers only store `queryId`; the question itself lives on the job's
 * `additionalQueries`. Merge each answer with its query so a reader gets the
 * question, type and options alongside the answer. An answer whose query was
 * since removed from the job keeps just `queryId` and `answer`.
 *
 * `expectedAnswer` rides along here and is stripped for candidates by the
 * application field rules, the same way the job rules hide it.
 */
export const populateAnswerQueriesQuery = (): PipelineStage[] => [
  {
    $lookup: {
      from: modelNames.JOB,
      localField: "jobId",
      foreignField: "_id",
      pipeline: [{ $project: { additionalQueries: 1 } }],
      as: "answerJob",
    },
  },
  {
    $addFields: {
      answers: {
        $map: {
          input: { $ifNull: ["$answers", []] },
          as: "a",
          in: {
            $let: {
              vars: {
                q: {
                  $arrayElemAt: [
                    {
                      $filter: {
                        input: { $ifNull: [{ $arrayElemAt: ["$answerJob.additionalQueries", 0] }, []] },
                        as: "q",
                        cond: { $eq: ["$$q._id", "$$a.queryId"] },
                      },
                    },
                    0,
                  ],
                },
              },
              in: {
                queryId: "$$a.queryId",
                answer: "$$a.answer",
                question: "$$q.question",
                type: "$$q.type",
                options: "$$q.options",
                isRequired: "$$q.isRequired",
                expectedAnswer: "$$q.expectedAnswer",
              },
            },
          },
        },
      },
    },
  },
  { $project: { answerJob: 0 } },
];

/**
 * `applicationRoleScopedSecurityQuery` is the boundary — an employer's grant is
 * scoped to `{ tenantId }`, so the `tenantId` filter here only narrows within what
 * they may already see. Anything not listed here never reaches `$match`.
 */
export const applicationListQuerySpec: ListQuerySpec = {
  filters: {
    jobId: eq("jobId"),
    tenantId: eq("tenantId"),
    jobProfileId: eq("jobProfileId"),
    statusId: eq("statusId"),
    reference: eq("reference"),
    matchScore: range("matchScore"),
    assessmentStatus: oneOf("assessmentStatus"),
  },
  sortable: ["createdAt", "updatedAt", "matchScore", "rank"],
  defaultSort: "-createdAt",
  // Kept from the old MongoQuery contract so no frontend call site has to change.
  searchKey: "clientSearch",
  searchFields: ["portfolioUrl", "coverLetter"],
};
