import { checkSchema } from "express-validator";
import pool from "../db/db.js";

const userSchema = checkSchema({
  name: {
    notEmpty: {
      errorMessage: "Name is required",
    },
    trim: true,
    isLength: {
      options: { min: 3, max: 100 },
      errorMessage:
        "Name must be at least 3 characters long and not more than 100 characters.",
    },
  },
  username: {
    trim: true,
    notEmpty: {
      errorMessage: "Username is required",
    },
    isLength: {
      options: { min: 3, max: 100 },
      errorMessage:
        "Username must be at least 3 characters long and not more than 100 characters.",
    },

    // Custom validation to check if the username is unique
    custom: {
      options: async (value) => {
        const result = await pool.query(
          "SELECT id FROM users WHERE username = $1",
          [value],
        );
        if (result.rows.length > 0) {
          throw new Error("Username is already taken");
        }
        return true;
      },
    },
  },
  email: {
    in: ["body"],
    exists: { errorMessage: "Email required", bail: true },
    isString: { errorMessage: "Email must be string", bail: true },
    trim: true,
    toLowerCase: true,
    notEmpty: {
      errorMessage: "Email required",
      bail: true,
    },
    isEmail: {
      errorMessage: "Please enter valid email",
      bail: true,
    },
    custom: {
      options: async (value) => {
        const result = await pool.query(
          "SELECT id FROM users WHERE email = $1",
          [value],
        );

        if (result.rows.length > 0) {
          throw new Error("Email already taken");
        }
        return true;
      },
    },
  },
  country: {
    in: "body",
    optional: { values: "null" },
    isString: { errorMessage: "Country must be a string", bail: true },
    trim: true,
    toUpperCase: true,
    isLength: {
      options: { min: 2, max: 3 },
      errorMessage: "Country must be a two- or three-letter ISO country code",
    },
    isISO31661Alpha2: {
      if: (value) => value.length === 2,
      errorMessage: "Invalid country code",
    },
    isISO31661Alpha3: {
      if: (value) => value.length === 3,
      errorMessage: "Invalid country code",
    },
  },
  password: {
    notEmpty: {
      errorMessage: "Password required",
    },
    isLength: {
      options: { min: 5, max: 100 },
      errorMessage: "Password length must be atleast 5 characters long",
    },
    isStrongPassword: {
      options: {
        minLength: 5,
        minLowercase: 1,
        minUppercase: 1,
        minNumbers: 1,
        minSymbols: 1,
      },
      errorMessage:
        "Password must contain uppercase, lowercase, number and special character",
    },
  },
});

export default userSchema;
