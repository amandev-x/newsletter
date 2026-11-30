import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";

import pool from "../db/db.js";
import comparePassword from "../auth/compare-password.js";

passport.use(
  new LocalStrategy(async (username, password, done) => {
    try {
      const result = await pool.query(
        "SELECT * FROM users WHERE username = $1",
        [username],
      );

      if (result.rows.length === 0) {
        return done(null, false, {
          message: "Incorrect username or password.",
        });
      }

      const user = result.rows[0];

      const isValid = await comparePassword(password, user.password);

      if (!isValid) {
        return done(null, false, { message: "Incorrect username or password" });
      }

      const authenticatedUser = {
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        country: user.country,
      };

      return done(null, authenticatedUser);
    } catch (error) {
      return done(error, null);
    }
  }),
);

// Serialize user ID into the session cookie
passport.serializeUser((user, done) => {
  done(null, user.id);
});

// Deserialize user from the session cookie
passport.deserializeUser(async (id, done) => {
  try {
    const result = await pool.query(
      "SELECT id, name, username, email, country FROM users WHERE id = $1",
      [id],
    );

    if (result.rows.length === 0) {
      return done(null, false);
    }

    return done(null, result.rows[0]);
  } catch (error) {
    return done(error);
  }
});

export default passport;
