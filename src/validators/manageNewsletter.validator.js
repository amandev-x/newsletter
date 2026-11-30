import { param, query } from "express-validator";

const manageNewslettersValidator = [
  param("storeId").isUUID().withMessage("Store ID must be a valid UUID"),

  query("status")
    .optional()
    .isIn(["draft", "published"])
    .withMessage("Status must be either draft or published"),
];

export default manageNewslettersValidator;
