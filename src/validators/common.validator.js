import { param, query } from "express-validator";

export const validateStoreId = param("storeId")
  .isUUID()
  .withMessage("Store ID must be a valid UUID");

export const validateNewsletterId = param("newsletterId")
  .isUUID()
  .withMessage("Newsletter ID must be a valid UUID");

export const validateStoreSlug = param("slug")
  .trim()
  .isLength({ min: 1, max: 255 })
  .withMessage("Slug must be between 1 and 255 characters")
  .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .withMessage("Slug must contain only lowercase letters, numbers and hyphens");

export const paginationValidator = [
  query("page")
    .optional()
    .isInt({ min: 1 })
    .withMessage("Page must be a positive integer"),

  query("limit")
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage("Limit must be between 1 and 100"),
];
