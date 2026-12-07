import * as yup from 'yup';
import {
  WORKING_DAYS_ENUMS,
  REQUIRED_DOCUMENTS_ENUMS,
  QUERY_TYPE_ENUMS,
  JOB_SKILL_LEVEL_ENUMS,
  JOB_SKILL_REQUIREMENT_ENUMS,
  JOB_SKILLS_MAX,
  JOB_VALUE_PRIORITY_ENUMS,
  JOB_VALUES_MAX_TOTAL,
} from '@rl/types';
import { isValidPhoneNumber } from 'libphonenumber-js';

// AWS Storage
export const awsStorageSchema = yup.object({
  Name: yup.string().required('Name is required'),
  Bucket: yup.string().required('Bucket is required'),
  Key: yup.string().required('Key is required'),
});

// Working Hours
export const workingHoursSchema = yup.object({
  startTime: yup
    .string()
    .matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Invalid time format (HH:MM)')
    .optional(),

  endTime: yup
    .string()
    .matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Invalid time format (HH:MM)')
    .optional(),
});

export const jobInformationSchema = yup.object({
  title: yup.string().trim().required('Job title is required'),

  employmentType: yup.string().optional(),

  workplace: yup.string().optional(),

  yearOfExperience: yup
    .number()
    .transform((value, originalValue) =>
      originalValue === '' ? undefined : value,
    )
    .typeError('Year of experience must be a number')
    .optional(),

  vacancy: yup
    .number()
    .transform((value, originalValue) =>
      originalValue === '' ? undefined : value,
    )
    .typeError('Vacancy must be a number')
    .optional(),

  salary: yup
    .number()
    .transform((value, originalValue) =>
      originalValue === '' ? undefined : value,
    )
    .typeError('Salary must be a number')
    .optional(),

  period: yup.string().optional(),

  workingDays: yup
    .number()
    .transform((value, originalValue) =>
      originalValue === '' || originalValue === null ? undefined : value,
    )
    .typeError('Working days must be a number')
    .integer('Working days must be a whole number')
    .min(1, 'Working days must be at least 1')
    .max(7, 'Working days must be at most 7')
    .optional(),

  weekends: yup
    .array()
    .of(yup.string().oneOf(Object.values(WORKING_DAYS_ENUMS)))
    .test('weekends-limit', function (weekends) {
      const { workingDays } = this.parent;

      if (!workingDays || !weekends) return true;

      const maxWeekends = 7 - workingDays;

      if (weekends.length > maxWeekends) {
        return this.createError({
          message: `You can select only ${maxWeekends} weekend day${maxWeekends > 1 ? 's' : ''}.`,
        });
      }

      return true;
    })
    .optional(),

  aboutUs: yup.string().optional(),

  email: yup.string().email('Invalid email').optional(),

  workingHours: workingHoursSchema.optional(),
  endDate: yup.date().optional(),

  number: yup
    .string()
    .optional()
    .test(
      'is-valid-phone',
      'Invalid phone number',
      (value) => !value || isValidPhoneNumber(value),
    ),

  location: yup.string().optional(),

  locationAdditionalInfo: yup.string().optional(),

  autoFill: yup.boolean().default(false),
});

export type JobInformationFormValues = yup.InferType<
  typeof jobInformationSchema
>;

export const jobDescriptionSchema = yup.object({
  description: yup.string().optional(),
  responsibility: yup.string().optional(),
  attachmentsStorage: yup.array().of(awsStorageSchema).optional(),

  requiredDocuments: yup
    .array()
    .of(yup.string().oneOf(Object.values(REQUIRED_DOCUMENTS_ENUMS)))
    .optional(),
});

export type JobDescriptionFormValues = yup.InferType<
  typeof jobDescriptionSchema
>;

export const additionalQuerySchema = yup.object({
  question: yup.string().required('Question is required'),

  type: yup
    .string()
    .oneOf(Object.values(QUERY_TYPE_ENUMS), 'Invalid Query Type')
    .required('Query Type is required'),

  options: yup
    .array()
    .of(yup.string())
    .when('type', {
      is: (type: QUERY_TYPE_ENUMS) =>
        [
          QUERY_TYPE_ENUMS.SINGLE_CHOICE,
          QUERY_TYPE_ENUMS.MULTIPLE_CHOICE,
        ].includes(type),
      then: (schema) =>
        schema
          .min(1, 'At least one option is required')
          .required('Options are required'),
      otherwise: (schema) => schema.strip(),
    }),

  isRequired: yup.boolean().default(false),

  expectedAnswer: yup
    .string()
    .optional()
    .nullable()
    .transform((value) => value || ''),

  isKnockout: yup.boolean().default(false),
});

export const jobAdditionalQuerySchema = yup.object({
  additionalQueries: yup.array().of(additionalQuerySchema).default([]),
});

export type jobAdditionalQueryFormValues = yup.InferType<
  typeof jobAdditionalQuerySchema
>;

// Skills & Requirements step: skill-catalogue ids, each with the level and
// requirement the job asks for. Mirrors the backend's job skills validation.
export const jobSkillSchema = yup.object({
  skill: yup.string().required('Skill is required'),
  level: yup
    .string()
    .oneOf(Object.values(JOB_SKILL_LEVEL_ENUMS), 'Invalid skill level')
    .required('Skill level is required'),
  requirement: yup
    .string()
    .oneOf(Object.values(JOB_SKILL_REQUIREMENT_ENUMS), 'Invalid requirement')
    .required('Requirement is required'),
});

export const jobSkillsSchema = yup.object({
  skills: yup
    .array()
    .of(jobSkillSchema)
    .max(JOB_SKILLS_MAX, `Add at most ${JOB_SKILLS_MAX} skills`)
    .default([]),
});

export type JobSkillsFormValues = yup.InferType<typeof jobSkillsSchema>;

// Values & Potentials step: value ids, each with its priority tier. The cap per
// value type needs each value's type, so the step enforces it as values are
// picked; the backend checks it again.
export const jobValueSchema = yup.object({
  value: yup.string().required('Value is required'),
  priority: yup
    .string()
    .oneOf(Object.values(JOB_VALUE_PRIORITY_ENUMS), 'Invalid priority')
    .required('Priority is required'),
});

export const jobValuesSchema = yup.object({
  values: yup
    .array()
    .of(jobValueSchema)
    .max(JOB_VALUES_MAX_TOTAL, `Choose at most ${JOB_VALUES_MAX_TOTAL} values`)
    .default([]),
});

export type JobValuesFormValues = yup.InferType<typeof jobValuesSchema>;

export const jobPreviewSchema = yup.object({
  status: yup.string().optional(),
});

export type JobPreviewFormValues = yup.InferType<typeof jobPreviewSchema>;

export const fullJobSchema = jobInformationSchema
  .concat(jobDescriptionSchema)
  .concat(jobSkillsSchema)
  .concat(jobValuesSchema)
  .concat(jobAdditionalQuerySchema)
  .concat(jobPreviewSchema);

export type MultiStepJobFormValues = yup.InferType<typeof fullJobSchema>;
