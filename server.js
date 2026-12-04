import express from "express";
import fs from "fs";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { configDotenv } from "dotenv";
import { fileURLToPath } from "url";
import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import { newsletterEmailQueue } from "./src/queues/newsletter.queue.js";

import pool from "./src/db/db.js";
import userRouter from "./src/routes/users.route.js";
import storeRouter from "./src/routes/stores.route.js";
import SubscriptionRouter from "./src/routes/subscribe.router.js";
import NewsletterRouter from "./src/routes/newsletter.route.js";
import passport from "./src/config/passport.js";
import hashPassword from "./src/auth/password-hash.js";
import { authQueueAdmin } from "./src/config/admin.js";

import client from "./src/config/redis.js";
import message_queue_client from "./src/config/redis-bullmq.js";

const app = express();
const PORT = 3000;

const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath("/admin/queues");

createBullBoard({
  queues: [new BullMQAdapter(newsletterEmailQueue)],
  serverAdapter,
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

configDotenv({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });

// PostgreSQL session store configuration
const PgSession = connectPgSimple(session);

const sessionStore = new PgSession({
  pool: pool,
  tableName: "session",
  createTableIfMissing: true,
});

// Session Middleware
app.use(
  session({
    store: sessionStore,
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 1000 * 30 * 60, // 30 minutes
    },
  }),
);

// Passport Middleware
app.use(passport.initialize());
app.use(passport.session());

app.use(userRouter);
app.use(storeRouter);
app.use(SubscriptionRouter);
app.use(NewsletterRouter);

app.use("/admin/queues", serverAdapter.getRouter());

// 404 for unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

// Central error handler
app.use((err, req, res, next) => {
  // Invalid JSON Body
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON in request body",
    });
  }

  if (err.type === "entity.too.large") {
    return res.status(400).json({
      success: false,
      message: "Request body too large",
    });
  }

  if (res.headerSent) {
    return next(err);
  }

  console.log(err);
  return res.status(500).json({
    success: false,
    message: "Internal server error",
  });
});

app.get("/", (req, res) => {
  res.send("<h1>Welcome to Newsletter Service</h1>");
});

async function startServer() {
  try {
    // Read the SQL file
    const sqlFilePath = new URL("./init-db.sql", import.meta.url);
    const sqlFileContent = fs.readFileSync(sqlFilePath, "utf-8");

    // Execute the SQL commands from the file
    await pool.query(sqlFileContent);
    console.log("Connected to PostgreSQL database and ran init-db.sql");

    const adminName = process.env.ADMIN_NAME || "Admin";
    const adminUsername = process.env.ADMIN_USERNAME || "admin";
    const adminEmail = process.env.ADMIN_EMAIL;
    const adminPassword = process.env.ADMIN_PASSWORD;

    if (adminEmail && adminPassword) {
      const hashedPassword = await hashPassword(adminPassword);

      await pool.query(
        `INSERT INTO users (name, username, email, password, role)
       VALUES ($1, $2, $3, $4, 'admin')
       ON CONFLICT (email)
       DO UPDATE SET role = 'admin'`,
        [adminName, adminUsername, adminEmail, hashedPassword],
      );

      console.log(`Admin user ensured for ${adminEmail}`);
    }
  } catch (error) {
    console.error("PostgreSQL startup failed:", error);

    await pool.end();
    process.exitCode = 1;
    return;
  }

  try {
    await client.connect();
    console.log("Connected to Redis docker successfully");
  } catch (err) {
    console.error("Cache Redis startup failed:", err.message);
    console.log("Continuing without Redis caching...");
  }

  try {
    await newsletterEmailQueue.waitUntilReady();
    console.log("Connected to Redis BullMQ successfully");
  } catch (err) {
    console.error(
      "BullMQ Redis startup failed; server will not start:",
      err.message,
    );

    try {
      await newsletterEmailQueue.close();
    } catch (closeError) {
      console.error("Failed to close newsletter queue:", closeError);
    }

    for (const [name, redisClient] of [
      ["BullMQ Redis", message_queue_client],
      ["Cache Redis", client],
    ]) {
      if (redisClient.isOpen) {
        try {
          await redisClient.quit();
        } catch (closeError) {
          console.error(`Failed to close ${name}:`, closeError);
        }
      }
    }

    await pool.end();
    process.exitCode = 1;
    return;
  }

  app.listen(PORT, () => {
    console.log(`Server is up and running on http://localhost:${PORT}`);
  });
}

if (process.env.NODE_ENV !== "test") {
  startServer();
}

export default app;
