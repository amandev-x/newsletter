import { Router } from "express";

import createNewsletterValidator from "../validators/newsletter-create.validator.js";
import manageNewslettersValidator from "../validators/manageNewsletter.validator.js";
import updateNewsletterValidator from "../validators/updateNewsletter.validator.js";

import { isAuthenticated } from "../middlewares/isAuthenticated.js";
import validateRequest from "../middlewares/validateRequest.js";
import {
  paginationValidator,
  validateNewsletterId,
  validateStoreId,
} from "../validators/common.validator.js";

import {
  createStoreNewsletter,
  deleteNewsletter,
  getStoreNewsletterById,
  getStoreNewsletters,
  getManagedStoreNewsletters,
  publishNewsletter,
  updateNewsletter,
} from "../controllers/newsletters.controller.js";

const router = Router();

// POST - Create Newsletter
router.post(
  "/api/stores/:storeId/newsletters",
  isAuthenticated,
  [validateStoreId],
  createNewsletterValidator,
  validateRequest,
  createStoreNewsletter,
);

// POST - Publish a Newsletter
router.post(
  "/api/newsletters/:newsletterId/publish",
  isAuthenticated,
  [validateNewsletterId],
  validateRequest,
  publishNewsletter,
);

// GET - Newsletter lists
router.get(
  "/api/stores/:storeId/newsletters",
  [validateStoreId],
  paginationValidator,
  validateRequest,
  getStoreNewsletters,
);

// GET - Only owner will see the drafts newsletter
router.get(
  "/api/stores/:storeId/newsletters/manage",
  isAuthenticated,
  [validateStoreId],
  paginationValidator,
  manageNewslettersValidator,
  validateRequest,
  getManagedStoreNewsletters,
);

// GET - Specific newsletter
router.get(
  "/api/stores/:storeId/newsletters/:newsletterId",
  [validateStoreId, validateNewsletterId],
  validateRequest,
  getStoreNewsletterById,
);

// PATCH - Update draft newsletter
router.patch(
  "/api/newsletters/:newsletterId",
  isAuthenticated,
  [validateNewsletterId],
  updateNewsletterValidator,
  validateRequest,
  updateNewsletter,
);

// DELETE - Delete draft newsletter
router.delete(
  "/api/newsletters/:newsletterId",
  isAuthenticated,
  [validateNewsletterId],
  validateRequest,
  deleteNewsletter,
);
// DELETE FROM newsletters AS n
//  USING stores AS s
//  WHERE n.id = $1
//  AND s.owner_id = $2
//  AND status = 'draft'`,
export default router;
