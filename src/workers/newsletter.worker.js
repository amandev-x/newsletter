import { Worker } from "bullmq";
import { dispatchNewsletter } from "./processors/dispatchNewsletter.js";
import { deliverNewsletter } from "./processors/deliverNewsletter.js";
import connection from "../config/redis-bullmq.js";
import pool from "../db/db.js";
import { newsletterEmailQueue } from "../queues/newsletter.queue.js";

let shuttingDown = false;

// export const dispatchWorker = new Worker("newsletter-dispatch", dispatchNewsletter, {
//   connection,
//   concurrency: 2,
// });

// export const deliveryWorker = new Worker("newsletter-email", deliverNewsletter, {
//   connection,
//   concurrency: 10,
//   limiter: { max: 20, duration: 1000 },
// });
export const newsletterWorker = new Worker(
  "newsletter-emails",
  async (job) => {
    if (job.name === "dispatch-newsletter") {
      return await dispatchNewsletter(job);
    } else if (job.name === "deliver-newsletter") {
      return await deliverNewsletter(job);
    } else {
      throw new Error(`Unknown job name: ${job.name}`);
    }
  },
  {
    connection,
    concurrency: 10,
    limiter: {
      max: 20,
      duration: 1000,
    },
  },
);

async function gracefulShutDown(signal) {
  if (shuttingDown) return;

  shuttingDown = true;

  console.log(`\n${signal} received. Shutting down worker...`);

  // Safety net in case a job hangs
  const forceExit = setTimeout(() => {
    console.error("Shutdown timed out, forcing exit");
    process.exit(1);
  }, 30_000);
  forceExit.unref();

  try {
    // 1.Stop accepting new jobs and wait for active jobs
    await newsletterWorker.close();

    console.log("Newsletter worker closed successfully");

    // 2. Close the queue (used by dispatchNewsletter for addBulk)
    await newsletterEmailQueue.close();

    // 3. Close PostgreSQL connection pool
    await pool.end();

    console.log("PostgreSQL pool closed successfully");

    console.log("Graceful shutdown completed");
  } catch (error) {
    console.error("Error during graceful shutdown:", error);
    process.exitCode = 1;
  }
}

process.on("SIGTERM", () => gracefulShutDown("SIGTERM"));
process.on("SIGINT", () => gracefulShutDown("SIGINT"));

newsletterWorker.on("completed", (job) => {
  console.log(`[${job.name}] Job ${job.id} completed:`, job.returnvalue);
});

newsletterWorker.on("failed", (job, err) => {
  console.error(
    `[${job?.name ?? "unknown"}] Job ${job?.id} failed (attempt ${job?.attemptsMade}):`,
    err.message,
  );
});

// Worker-level errors
newsletterWorker.on("error", (error) => {
  console.error("Newsletter worker error:", error);
});
