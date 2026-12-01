import { UnrecoverableError } from "bullmq";
import pool from "../../db/db.js";
import { sendEmail } from "../../services/emailSender.js";
import { isTransientFailure } from "../../utils/email-errors.js";
import { isProviderWideFailure } from "../../utils/email-errors.js";

export async function deliverNewsletter(job) {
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

  // 2.Mark delivery as processing and increment attempts
  const { rows: deliveries } = await pool.query(
    `UPDATE newsletter_deliveries
     SET status = 'processing',
         attempts = attempts + 1,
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
    return {
      skipped: true,
      reason: "Delivery record not found or already sent",
    };
  }

  try {
    // 3. Mailtrap sandbox email delivery
    const deliveryResult = await sendEmail({
      recipientEmail,
      subject,
      body,
    });

    await pool.query(
      `
    UPDATE newsletter_deliveries
      SET status = 'sent',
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
      attempts: deliveries[0].attempts,
      messageId: deliveryResult.messageId,
    };
  } catch (error) {
    const isTransient = isTransientFailure(error);
    const isProviderWide = isProviderWideFailure(error);

    await pool.query(
      `
        UPDATE newsletter_deliveries
         SET status = $2, error_message = $3,
         updated_at = CURRENT_TIMESTAMP
        WHERE id = $1`,
      [deliveryId, isTransient ? "pending" : "failed", error.message],
    );

    if (!isTransient) {
      throw new UnrecoverableError(error.message);
    }

    throw error;
  }
}
