import { Router } from "express";

import { isAuthenticated } from "../middlewares/isAuthenticated.js";
import validateRequest from "../middlewares/validateRequest.js";
import {
  paginationValidator,
  validateStoreSlug,
} from "../validators/common.validator.js";

import createStoreValidator from "../validators/store-create.validator.js";
import updateStoreValidator from "../validators/store-update.validator.js";

import {
  createStore,
  deleteStore,
  getParticularStore,
  getStores,
  getStoresOwnedByUser,
  updateStore as updateStoreController,
} from "../controllers/stores.controllers.js";

const router = Router();

router.post(
  "/api/stores",
  isAuthenticated,
  createStoreValidator,
  validateRequest,
  createStore,
);

// Get all stores
router.get(
  "/api/stores",
  isAuthenticated,
  paginationValidator,
  validateRequest,
  getStores,
);

// Get stores owned by signed-in user
router.get(
  "/api/stores/my-stores",
  isAuthenticated,
  paginationValidator,
  validateRequest,
  getStoresOwnedByUser,
);

// GET a particular store
router.get(
  "/api/stores/:slug",
  isAuthenticated,
  validateStoreSlug,
  validateRequest,
  getParticularStore,
);

// Update store
router.patch(
  "/api/stores/:slug",
  isAuthenticated,
  updateStoreValidator,
  validateStoreSlug,
  validateRequest,
  updateStoreController,
);

// DELETE STORE
router.delete(
  "/api/stores/:slug",
  isAuthenticated,
  validateStoreSlug,
  validateRequest,
  deleteStore,
);

export default router;
