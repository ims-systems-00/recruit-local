/** Amounts are stored in minor units (pence), never as decimals. */
export const penceField = (required = true) => ({
  type: Number,
  required,
  min: 0,
  validate: { validator: Number.isInteger, message: "{PATH} must be a whole number of pence" },
});
