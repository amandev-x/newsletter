import { Queue } from "bullmq";

import connection from "../config/redis-bullmq.js";

// export const newsletterDispatchQueue = new Queue("newsletter-dispatch", {
//   connection,
//   defaultJobOptions: { attempts: 3, backoff: { type: "exponential", delay: 5000 } },
// });

// export const newsletterEmailQueue = new Queue("newsletter-email", {
//   connection,
//   defaultJobOptions: { attempts: 5, backoff: { type: "exponential", delay: 10000 } },
// });

export const newsletterEmailQueue = new Queue("newsletter-emails", {
  connection,
  defaultJobOptions: {
    attempts: 5,
    backoff: {
      type: "exponential",
      delay: 5000,
    },
    removeOnComplete: {
      age: 24 * 3600, // 24 hours
      count: 1000, // or at most the latest 1,000 completed jobs
    },
    removeOnFail: {
      age: 7 * 24 * 3600, // keep failed jobs longer (e.g., 7 days) for debugging
      count: 5000,
    },
  },
});
