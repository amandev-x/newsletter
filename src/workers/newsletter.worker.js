import { Worker } from "bullmq";
import { dispatchNewsletter } from "./processors/dispatchNewsletter.js";
import { deliverNewsletter } from "./processors/deliverNewsletter.js";
import { welcomeSubscriber } from "./processors/welcomeSubscriber.js";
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
  async (job, token) => {
    if (job.name === "dispatch-newsletter") {
      return await dispatchNewsletter(job);
    } else if (job.name === "deliver-newsletter") {
      return await deliverNewsletter(job, token);
    } else if (job.name === "welcome-subscriber") {
      return await welcomeSubscriber(job);
    } else {
      throw new Error(`Unknown job name: ${job.name}`);
    }
  },
  {
    connection,
    concurrency: 10,
    limiter: {
      max: 1,
      duration: 2000, // max 1 email every 2 seconds (adjust to 3000-5000ms if Mailtrap still rate-limits)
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

newsletterWorker.on("failed", async (job, err) => {
  console.error(
    `[${job?.name ?? "unknown"}] Job ${job?.id} failed (attempt ${job?.attemptsMade}):`,
    err?.message ?? err,
  );

  // Mark delivery failed only after retry exhaustion
  // if (
  //   job?.name === "deliver-newsletter" &&
  //   job.data?.deliveryId &&
  //   job.attemptsMade >= (job.opts.attempts ?? 1)
  // ) {
  //   try {
  //     const { rowCount } = await pool.query(
  //       `
  //       UPDATE newsletter_deliveries
  //       SET status = 'failed',
  //           error_message = $2,
  //           updated_at = CURRENT_TIMESTAMP
  //       WHERE id = $1 AND status = 'pending'`,
  //       [job.data.deliveryId, err?.message ?? String(err)],
  //     );

  //     if (rowCount === 1) {
  //       console.log(
  //         `Delivery ${job.data.deliveryId} exhausted retries and is marked failed in DB`,
  //       );
  //     } else {
  //       console.warn(
  //         `Delivery ${job.data.deliveryId} exhausted retries, but no pending row was updated`,
  //       );
  //     }
  //   } catch (dbError) {
  //     console.error(
  //       "Failed to update exhausted delivery in PostgreSQL:",
  //       dbError.message,
  //     );
  //   }
  // }
});

// Worker-level errors
newsletterWorker.on("error", (error) => {
  console.error("Newsletter worker error:", error);
});
