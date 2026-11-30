import { checkSchema } from "express-validator";

const updateStore = checkSchema({
  name: {
    in: "body",
    optional: true,
    isString: {
      errorMessage: "Name must be in string",
      bail: true, // Stop here if it's not string
    },
    trim: true,
    notEmpty: {
      errorMessage: "Name cannot be empty",
    },
    isLength: {
      options: { min: 3, max: 200 },
      errorMessage: "Store name must be at most 200 characters",
    },
  },
  category: {
    in: "body",
    optional: true,
    isString: {
      errorMessage: "Category must be in string",
      bail: true,
    },
    trim: true,
    notEmpty: {
      errorMessage: "Category cannot be empty",
    },
    isLength: {
      options: { min: 5, max: 100 },
      errorMessage: "Category name must be at most 100 characters",
    },
  },
  country: {
    in: "body",
    optional: true,
    isString: {
      errorMessage: "Country must be in string",
    },
    trim: true,
    notEmpty: {
      errorMessage: "Country cannot be empty",
    },
    isLength: {
      options: { min: 2, max: 10 },
    },
  },
  slug: {
    in: "body",
    optional: true,
    isString: { errorMessage: "Slug must be a string", bail: true },
    trim: true,
    toLowerCase: true,
    notEmpty: { errorMessage: "Slug cannot be empty", bail: true },
    isLength: {
      options: { max: 255 },
      errorMessage: "Slug must be at most 255 characters",
      bail: true,
    },
    matches: {
      options: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      errorMessage:
        "Slug can only contain lowercase letters, numbers and single hyphens",
    },
  },
  description: {
    in: "body",
    optional: true,
    isString: {
      errorMessage: "Description must be in string",
    },
    trim: true,
    notEmpty: {
      errorMessage: "Description cannot be empty",
    },
    isLength: {
      options: { max: 1000 },
      errorMessage: "Description must be at most 1000 characters",
    },
  },
});

export default updateStore;
