import { Router } from "express";

import userSchema from "../validators/users.signup-validator.js";
import usersLoginValidator from "../validators/users.login-validator.js";
import updateUserSchema from "../validators/userUpdate.validator.js";
import changePasswordSchema from "../validators/users.password.validator.js"
import validateRequest from "../middlewares/validateRequest.js";
import { isAuthenticated } from "../middlewares/isAuthenticated.js";

import {
  signup,
  login,
  updateUser,
  updatePassword,
  profile,
  dashboard,
  logout,
} from "../controllers/users.controllers.js";
import passport from "../config/passport.js";

const router = Router();

// SIGNUP ROUTE
router.post("/api/auth/signup", userSchema, validateRequest, signup);

// LOGIN ROUTE
router.post(
  "/api/auth/login",
  usersLoginValidator,
  validateRequest,
  passport.authenticate("local"),
  login,
);

// EDIT USER
router.patch("/api/auth/me",isAuthenticated, updateUserSchema, validateRequest, updateUser);

// RESET PASSWORD - For Logged-In User
router.patch("/api/users/me", isAuthenticated, changePasswordSchema, validateRequest, updatePassword);

// ME
router.get("/api/auth/profile", profile);

// Protected Dashboard Route
router.get("/dashboard", dashboard);

// Logout route
router.get("/api/auth/logout", logout);

export default router;
