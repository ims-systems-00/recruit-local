import * as yup from 'yup';

export const contactSalesSchema = yup.object({
  name: yup.string().trim().required('Full name is required'),
  email: yup
    .string()
    .trim()
    .required('Work email is required')
    .email('Invalid email address'),
  company: yup.string().trim().default(''),
  message: yup.string().trim().default(''),
});

export type ContactSalesFormValues = yup.InferType<typeof contactSalesSchema>;

export const cancelReasonSchema = yup.object({
  reason: yup.string().required('Please select a reason for cancelling'),
  otherReason: yup
    .string()
    .trim()
    .default('')
    .when('reason', {
      is: 'Other',
      then: (schema) =>
        schema
          .required('Please enter your reason for cancelling')
          .max(500, 'Keep the reason under 500 characters'),
      otherwise: (schema) => schema.optional(),
    }),
});

export type CancelReasonFormValues = yup.InferType<typeof cancelReasonSchema>;
