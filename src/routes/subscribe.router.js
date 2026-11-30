import { Router } from "express";

import { isAuthenticated } from "../middlewares/isAuthenticated.js";
import validateRequest from "../middlewares/validateRequest.js";
import {
  paginationValidator,
  validateStoreId,
} from "../validators/common.validator.js";

import {
  listSubscriptions,
  subscribe,
  unsubscribe,
} from "../controllers/subscriptions.controller.js";

const router = Router();

// POST - Subscribe to a store
router.post(
  "/api/stores/:storeId/subscribe",
  isAuthenticated,
  [validateStoreId],
  validateRequest,
  subscribe,
);

// DELETE - Unsubscribe from store
router.delete(
  "/api/stores/:storeId/subscribe",
  isAuthenticated,
  [validateStoreId],
  validateRequest,
  unsubscribe,
);

// GET - Logged-in user subscriptions
router.get(
  "/api/users/me/subscriptions",
  isAuthenticated,
  paginationValidator,
  validateRequest,
  listSubscriptions,
);

export default router;
