import pool from "../db/db.js";

import { checkSchema } from "express-validator";

const updateUserSchema = checkSchema({
  name: {
    in: "body",
    optional: true,
    isString: { errorMessage: "Name must be a string", bail: true },
    trim: true,
    notEmpty: { errorMessage: "Name cannot be empty", bail: true },
    isLength: {
      options: { max: 100 },
      errorMessage: "Name must be at most 100 characters",
    },
  },
  username: {
    in: "body",
    optional: true,
    isString: { errorMessage: "Username must be a string", bail: true },
    trim: true,
    notEmpty: { errorMessage: "Username cannot be empty", bail: true },
    isLength: {
      options: { min: 3, max: 30 },
      errorMessage: "Username must be 3 to 30 characters",
      bail: true,
    },
    matches: {
      options: /^[a-zA-Z0-9_]+$/,
      errorMessage:
        "Username can only contain letters, numbers and underscores",
      bail: true,
    },
    custom: {
      options: async (value, { req }) => {
        const result = await pool.query(
          "SELECT 1 FROM users WHERE username = $1 AND id <> $2",
          [value, req.user.id],
        );
        if (result.rowCount > 0) throw new Error("Username already taken");
        return true;
      },
    },
  },
  email: {
    in: "body",
    optional: true,
    isString: { errorMessage: "Email must be a string", bail: true },
    trim: true,
    toLowerCase: true,
    isEmail: { errorMessage: "Please enter a valid email", bail: true },
    isLength: {
      options: { max: 255 },
      errorMessage: "Email must be at most 255 characters",
      bail: true,
    },
    custom: {
      options: async (value, { req }) => {
        const result = await pool.query(
          "SELECT 1 FROM users WHERE email = $1 AND id <> $2",
          [value, req.user.id],
        );
        if (result.rowCount > 0) throw new Error("Email already taken");
        return true;
      },
    },
  },
  country: {
    in: "body",
    optional: true,
    isString: { errorMessage: "Country must be a string", bail: true },
    trim: true,
    toUpperCase: true,
    isISO31661Alpha2: { errorMessage: "Invalid country code" },
  },
});

export default updateUserSchema;
