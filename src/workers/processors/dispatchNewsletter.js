import pool from "../../db/db.js";
import { newsletterEmailQueue } from "../../queues/newsletter.queue.js";

export async function dispatchNewsletter(job) {
  const { newsletterId, storeId, target_country } = job.data;

  // 1. Verify the newsletter is still published
  const published = await pool.query(
    `SELECT 1 FROM newsletters
     WHERE id = $1 AND store_id = $2 AND status = 'published'`,
    [newsletterId, storeId],
  );

  if (published.rowCount === 0) {
    return { skipped: true, reason: "Newsletter not found or not published" };
  }

  // 2. Create one delivery record per matching active subscriber (safe to re-run)
  await pool.query(
    `INSERT INTO newsletter_deliveries (newsletter_id, user_id, recipient_email)
     SELECT $1, s.user_id, u.email
     FROM subscriptions AS s
     JOIN users AS u ON u.id = s.user_id
     WHERE s.store_id = $2
       AND s.status = 'active'
       AND ($3::text IS NULL OR u.country = $3::text)
     ON CONFLICT (newsletter_id, user_id) DO NOTHING`,
    [newsletterId, storeId, target_country ?? null],
  );

  // 3. Load deliveries that still need sending
  const { rows: deliveries } = await pool.query(
    `SELECT id, recipient_email
     FROM newsletter_deliveries
     WHERE newsletter_id = $1 AND status = 'pending'`,
    [newsletterId],
  );

  if (deliveries.length === 0) {
    return { dispatched: 0, newsletterId };
  }

  // 4. Create one job per delivery
  const deliveryJobs = deliveries.map((delivery) => ({
    name: "deliver-newsletter",
    data: {
      newsletterId,
      storeId,
      deliveryId: delivery.id,
      recipientEmail: delivery.recipient_email,
    },
    opts: { jobId: `deliver-nl-${delivery.id}` },
  }));

  await newsletterEmailQueue.addBulk(deliveryJobs);

  return { dispatched: deliveryJobs.length, newsletterId };
}
