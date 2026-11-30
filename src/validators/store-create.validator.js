import { checkSchema } from "express-validator";

const createStoreValidator = checkSchema({
  name: {
    in: "body",
    exists: { errorMessage: "Store name is required", bail: true },
    isString: { errorMessage: "Store name must be a string", bail: true },
    trim: true,
    notEmpty: { errorMessage: "Store name cannot be empty", bail: true },
    isLength: {
      options: { min: 1, max: 200 },
      errorMessage: "Store name must be at most 200 characters",
    },
  },
  category: {
    in: "body",
    exists: { errorMessage: "Category is required", bail: true },
    isString: { errorMessage: "Category must be a string", bail: true },
    trim: true,
    notEmpty: { errorMessage: "Category cannot be empty" },
    isLength: {
      options: { min: 5, max: 100 },
      errorMessage: "Category name must be at most 100 characters",
    },
  },
  country: {
    in: "body",
    optional: true,
    isString: { errorMessage: "Country must be a string", bail: true },
    trim: true,
    isLength: {
      options: { min: 2, max: 10 },
    },
  },
  slug: {
    in: "body",
    exists: { errorMessage: "Slug is required", bail: true },
    isString: { errorMessage: "Slug must be a string", bail: true },
    trim: true,
    toLowerCase: true,
    matches: {
      options: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      errorMessage:
        "Slug can only contain lowercase letters, numbers and single hyphens",
    },
    isLength: {
      options: { max: 255 },
    },
  },
  description: {
    in: "body",
    exists: { errorMessage: "Description is required", bail: true },
    isString: { errorMessage: "Description must be a string", bail: true },
    trim: true,
    notEmpty: { errorMessage: "Description cannot be empty", bail: true },
    isLength: {
      options: { max: 1000 },
      errorMessage: "Description must be at most 1000 characters",
    },
  },
});

export default createStoreValidator;
