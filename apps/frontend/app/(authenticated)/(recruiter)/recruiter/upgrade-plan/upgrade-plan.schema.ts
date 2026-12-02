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

export const paymentMethodSchema = yup.object({
  paymentMethod: yup
    .mixed<'bank' | 'card'>()
    .oneOf(['bank', 'card'])
    .required(),
  cardBrand: yup
    .mixed<'visa' | 'paypal' | 'mastercard'>()
    .oneOf(['visa', 'paypal', 'mastercard'])
    .required(),
  cardHolderName: yup
    .string()
    .trim()
    .default('')
    .when('paymentMethod', {
      is: 'card',
      then: (schema) => schema.required('Card holder name is required'),
      otherwise: (schema) => schema.optional(),
    }),
  cardNumber: yup
    .string()
    .default('')
    .when('paymentMethod', {
      is: 'card',
      then: (schema) =>
        schema
          .required('Card number is required')
          .test(
            'valid-card-number',
            'Please enter a valid card number',
            (val) => (val || '').replace(/\D/g, '').length >= 12,
          ),
      otherwise: (schema) => schema.optional(),
    }),
  expiryDate: yup
    .string()
    .trim()
    .default('')
    .when('paymentMethod', {
      is: 'card',
      then: (schema) => schema.required('Expiry date is required'),
      otherwise: (schema) => schema.optional(),
    }),
  cvv: yup
    .string()
    .trim()
    .default('')
    .when('paymentMethod', {
      is: 'card',
      then: (schema) =>
        schema
          .required('CVV is required')
          .matches(/^\d{3,4}$/, 'CVV must be 3 or 4 digits'),
      otherwise: (schema) => schema.optional(),
    }),
  bankAccountName: yup
    .string()
    .trim()
    .default('')
    .when('paymentMethod', {
      is: 'bank',
      then: (schema) => schema.required('Account holder name is required'),
      otherwise: (schema) => schema.optional(),
    }),
  bankName: yup
    .string()
    .trim()
    .default('')
    .when('paymentMethod', {
      is: 'bank',
      then: (schema) => schema.required('Bank name is required'),
      otherwise: (schema) => schema.optional(),
    }),
  sortCode: yup.string().trim().default(''),
  accountNumber: yup
    .string()
    .trim()
    .default('')
    .when('paymentMethod', {
      is: 'bank',
      then: (schema) =>
        schema
          .required('Account number is required')
          .test(
            'valid-account-number',
            'Account number must be at least 6 digits',
            (val) => (val || '').replace(/\D/g, '').length >= 6,
          ),
      otherwise: (schema) => schema.optional(),
    }),
});

export type PaymentMethodFormValues = yup.InferType<typeof paymentMethodSchema>;

export const buyerInfoSchema = yup.object({
  organizationName: yup
    .string()
    .trim()
    .required('Organization name is required'),
  email: yup
    .string()
    .trim()
    .required('Email address is required')
    .email('Invalid email address'),
});

export type BuyerInfoFormValues = yup.InferType<typeof buyerInfoSchema>;

export const cancelReasonSchema = yup.object({
  reason: yup.string().required('Please select a reason for cancelling'),
  otherReason: yup
    .string()
    .trim()
    .default('')
    .when('reason', {
      is: 'Other',
      then: (schema) => schema.required('Please enter your reason for cancelling'),
      otherwise: (schema) => schema.optional(),
    }),
});

export type CancelReasonFormValues = yup.InferType<typeof cancelReasonSchema>;
