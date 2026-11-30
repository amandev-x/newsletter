import { checkSchema } from "express-validator";

const createNewsletterValidator = checkSchema({
  storeId: {
    in: "params",
    isUUID: { errorMessage: "Invalid store id" },
  },
  subject: {
    in: "body",
    exists: { errorMessage: "Subject is required", bail: true },
    isString: { errorMessage: "Subject must be a string", bail: true },
    trim: true,
    notEmpty: { errorMessage: "Subject should not be empty", bail: true },
    isLength: {
      options: { max: 255 },
      errorMessage: "Subject must be at most 255 characters",
    },
  },
  body: {
    in: "body",
    exists: { errorMessage: "Body is required", bail: true },
    isString: { errorMessage: "Body must be a string", bail: true },
    trim: true,
    notEmpty: {
      errorMessage: "Newsletter body should not be empty",
      bail: true,
    },
    isLength: {
      options: { max: 50000 },
      errorMessage: "Newsletter body must be at most 50,000 characters",
    },
  },
  target_country: {
    in: "body",
    optional: { values: "null" }, // missing or null = not provided
    isString: { errorMessage: "Country must be a string", bail: true },
    trim: true,
    toUpperCase: true,
    isISO31661Alpha2: { errorMessage: "Invalid country code" },
  },
});

export default createNewsletterValidator;
