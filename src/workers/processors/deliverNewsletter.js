import { UnrecoverableError, DelayedError } from "bullmq";
import pool from "../../db/db.js";
import { randomUUID } from "node:crypto";
import { sendEmail } from "../../services/emailSender.js";
import {
  isTransientFailure,
  isProviderWideFailure,
  isPermanentFailure,
} from "../../utils/email-errors.js";
import {
  recordProviderFailure,
  getSendPermission,
  openCircuitBreaker,
  recordProviderSuccess,
  recordProbeSuccess,
  releaseProbeLock,
} from "../../utils/email-circuit-breaker.js";

const CIRCUIT_OPEN_DELAY = 30_000; // 30 seconds delay before retrying after a provider-wide failure
const MAX_OUTAGE_WAIT_MS =  5 * 60 * 1000    // 60 * 1000; // 1 minute

async function delayOrFailDuringProviderOutage(
  job,
  token,
  deliveryId,
  errorMessage,
) {
  const now = Date.now();
  const firstOutageTime = job.data.firstOutageTime ?? now;
  const outageDuration = now - firstOutageTime;

  if (job.data.firstOutageTime == null) {
    await job.updateData({ ...job.data, firstOutageTime });
  }

  if (outageDuration >= MAX_OUTAGE_WAIT_MS) {
    const failureMessage = `Provider unavailable for more than ${MAX_OUTAGE_WAIT_MS} ms: ${errorMessage}`;

    await pool.query(
      `
      UPDATE newsletter_deliveries
      SET status = 'failed',
          error_message = $2,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $1`,
      [deliveryId, failureMessage],
    );

    throw new UnrecoverableError(failureMessage);
  }

  await pool.query(
    `
    UPDATE newsletter_deliveries
    SET status = 'pending',
        error_message = $2,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = $1`,
    [deliveryId, errorMessage],
  );

  await job.moveToDelayed(now + CIRCUIT_OPEN_DELAY, token);
  throw new DelayedError(
    `Provider-wide failure detected. Delaying job for ${CIRCUIT_OPEN_DELAY} ms`,
  );
}

export async function deliverNewsletter(job, token) {
  const probeToken = randomUUID();
  const { newsletterId, storeId, deliveryId, recipientEmail } = job.data;

  // 1. Fetch the published newsletter
  const { rows } = await pool.query(
    `SELECT subject, body
          FROM newsletters
          WHERE id = $1 AND store_id = $2 AND status = 'published'
        `,
    [newsletterId, storeId],
  );

  if (rows.length === 0) {
    return { skipped: true, reason: "Newsletter not found or not published" };
  }

  const { subject, body } = rows[0];

  // 2. Check circuit breaker permission
  const permission = await getSendPermission(probeToken);

  if (permission === "PROBE") {
    console.log(new Date().toISOString(), "Probe lock acquired", {
      jobId: job.id,
      deliveryId,
    });
  }

  if (permission === "BLOCK") {
    console.log(new Date().toISOString(), job.id, permission);
    await delayOrFailDuringProviderOutage(
      job,
      token,
      deliveryId,
      "Circuit breaker is open or another worker is probing SMTP",
    );
  }

  const isProbe = permission === "PROBE";

  // 3.Mark delivery as processing
  const { rows: deliveries } = await pool.query(
    `UPDATE newsletter_deliveries
     SET status = 'processing',
         error_message = NULL,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
       AND  newsletter_id = $2
       AND recipient_email = $3
       AND status <> 'sent'
     RETURNING id, attempts `,
    [deliveryId, newsletterId, recipientEmail],
  );

  if (deliveries.length === 0) {
    if (isProbe) {
      await releaseProbeLock(probeToken);
    }
    return {
      skipped: true,
      reason: "Delivery record not found or already sent",
    };
  }

  try {
    // 4. Mailtrap sandbox email delivery
    const deliveryResult = await sendEmail({
      recipientEmail,
      subject,
      body,
    });

    if (job.data.firstOutageTime != null) {
      const recoveredJobData = { ...job.data };
      delete recoveredJobData.firstOutageTime;

      try {
        await job.updateData(recoveredJobData);
      } catch (error) {
        console.error(
          "Failed to clear firstOutageTime after successful delivery:",
          error.message,
        );
      }
    }

    try {
      if (isProbe) {
        await recordProbeSuccess(probeToken);
      } else {
        await recordProviderSuccess();
      }
    } catch (error) {
      console.error(
        "Failed to update circuit breaker after successful delivery:",
        error.message,
      );
    }

    await pool.query(
      `
    UPDATE newsletter_deliveries
      SET status = 'sent',
          attempts = attempts + 1,
          sent_at = CURRENT_TIMESTAMP,
          error_message = NULL,
          updated_at = CURRENT_TIMESTAMP
    WHERE id = $1`,
      [deliveryId],
    );

    return {
      success: deliveryResult.success,
      sentTo: recipientEmail,
      newsletterId,
      attempts: deliveries[0].attempts + 1,
      messageId: deliveryResult.messageId,
    };
  } catch (error) {
    const isTransient = isTransientFailure(error);
    const isProviderWide = isProviderWideFailure(error);

    console.log({
      code: error.code,
      responseCode: error.responseCode,
      message: error.message,
      isTransient,
      isProviderWide,
    });

    // 1. Provider-wide failure first
    if (isProviderWide) {
      try {
        if (isProbe) {
          await openCircuitBreaker(probeToken);
        } else {
          await recordProviderFailure();
        }
      } catch (breakerError) {
        console.error(
          "Failed to update circuit breaker state:",
          breakerError.message,
        );
      }

      await delayOrFailDuringProviderOutage(
        job,
        token,
        deliveryId,
        error.message,
      );
    }

    // 2. If it's a transient failure, we can retry
    if (isTransient) {
      if (isProbe) {
        await releaseProbeLock(probeToken);
      }
      await pool.query(
        `
        UPDATE newsletter_deliveries
         SET status = 'pending',
             attempts = attempts + 1,
             error_message = $2,
         updated_at = CURRENT_TIMESTAMP
        WHERE id = $1`,
        [deliveryId, error.message],
      );

      throw error;
    }

    // if (isProbe) {
    //   await releaseProbeLock(probeToken);
    // }

    // 3. If it's a permanent failure, mark the delivery as failed and throw an unrecoverable error
    if (isPermanentFailure(error)) {
      if (isProbe) {
        await releaseProbeLock(probeToken);
      }
    await pool.query(
      `
      UPDATE newsletter_deliveries
      SET status = 'failed',
          attempts = attempts + 1,
          error_message = $2,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $1`,
      [deliveryId, error.message],
    );

    throw new UnrecoverableError(
      `Permanent error occurred: ${error.message}. Marking delivery as failed.`,
    );
  }
}
}
