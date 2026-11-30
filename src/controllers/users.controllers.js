import pool from "../db/db.js";
import hashPassword from "../auth/password-hash.js";
import comparePassword from "../auth/compare-password.js";
import { matchedData } from "express-validator";

const UPDATABLE_FIELDS = ["name", "username", "email", "country"];

export const signup = async (req, res) => {
  const { name, username, email, password, country } = matchedData(req, {
    locations: ["body"],
  });

  try {
    const hashedPassword = await hashPassword(password);

    // Store the hashed password in the database
    await pool.query(
      "INSERT INTO users (name, username, email, password, country) VALUES ($1, $2, $3, $4, $5)",
      [name, username, email, hashedPassword, country ?? null],
    );

    res.status(201).json({ message: "User registered successfully!" });
  } catch (error) {
    if (error.code === "23505") {
      if (error.constraint?.includes("users_email_key")) {
        return res.status(409).json({
          message: "Email already registered",
        });
      }

      if (error.constraint?.includes("users_username_key")) {
        return res.status(409).json({
          message: "Username already taken",
        });
      }

      return res.status(409).json({
        message: "Account already exists",
      });
    }

    console.error(error);
    res
      .status(500)
      .json({ error: "Internal server error during registration" });
  }
};

export const login = (req, res) => {
  return res.status(200).json({
    message: "Logged in successfully",
    user: req.user,
  });
};

export const updateUser = async (req, res) => {
  const data = matchedData(req, {
    locations: ["body"],
  });

  const userID = req.user.id;

  const fields = Object.keys(data).filter((key) =>
    UPDATABLE_FIELDS.includes(key),
  );

  if (fields.length === 0) {
    return res.status(400).json({
      message: "No fields provided to update",
    });
  }

  const setClause = fields.map((field, i) => `${field} = $${i + 1}`).join(", ");
  const values = fields.map((field) => data[field]);

  try {
    const result = await pool.query(
      `UPDATE users 
      SET ${setClause}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $${fields.length + 1}
      RETURNING id, name, email, country, updated_at`,
      [...values, userID],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    return res.status(200).json({
      message: "User updated successfully",
      user: result.rows[0],
    });
  } catch (error) {
    switch (error.code) {
      case "23505":
        return res
          .status(409)
          .json({ message: "A user with that unique value already exists" });

      case "23514":
      case "23503":
      case "23502":
      case "22P02":
      case "22001":
      case "22003":
        return res.status(400).json({
          message: "Invalid user data provided",
        });

      default:
        console.error("Failed to update user:", error);
        return res.status(500).json({
          message: "Internal server error",
        });
    }
  }
};

export const updatePassword = async (req, res) => {
  const { currentPassword, newPassword } = matchedData(req, {
    locations: ["body"],
  });
  const userID = req.user.id;

  try {
    const user_result = await pool.query(
      `SELECT password FROM users WHERE id = $1`,
      [userID],
    );

    if (user_result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const currentHashedPassword = user_result.rows[0].password;

    const isPasswordCorrect = await comparePassword(
      currentPassword,
      currentHashedPassword,
    );

    if (!isPasswordCorrect) {
      return res.status(400).json({
        success: false,
        message: "Current password is incorrect",
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: "New password must be different from your current password",
      });
    }

    const updatedPassword = await hashPassword(newPassword);

    await pool.query(
      `
      UPDATE users 
        SET password = $2 
      WHERE id = $1`,
      [userID, updatedPassword],
    );

    return res.status(200).json({
      success: true,
      message: "Password updated successfully",
    });
  } catch (error) {
    console.error("Failed to update password:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const profile = (req, res) => {
  if (!req.isAuthenticated()) {
    return res.status(401).json({ message: "You are not authenticated" });
  }

  return res.status(200).json({
    message: "Authenticated successfully",
    user: {
      id: req.user.id,
      name: req.user.name,
      username: req.user.username,
      email: req.user.email,
      country: req.user.country,
    },
  });
};

export const dashboard = (req, res) => {
  // req.isAuthenticated() provided automatically by Passport
  if (!req.isAuthenticated()) {
    return res
      .status(401)
      .json({ error: "Unauthorized! Please log in first." });
  }

  res.json({ message: `Welcome back, user id: ${req.user.id}` });
};

export const logout = (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);

    req.session.destroy((err) => {
      if (err) {
        return next(err);
      }

      res.clearCookie("connect.sid");

      res.json({ message: "Logged out successfully." });
    });
  });
};
