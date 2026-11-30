import { checkSchema } from "express-validator";

const updateNewsletterValidator = checkSchema({
  newsletterId: {
    in: "params",
    isUUID: { errorMessage: "Invalid newsletter id" },
  },
  subject: {
    in: "body",
    optional: true,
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
    optional: true,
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
    optional: true, // only skips undefined, so an explicit null is still validated
    customSanitizer: {
      options: (value) =>
        typeof value === "string" ? value.trim().toUpperCase() : value,
    },
    custom: {
      options: (value) => value === null || /^[A-Z]{2}$/.test(value),
      errorMessage: "Country must be a 2-letter code or null",
    },
  },
});

export default updateNewsletterValidator;
