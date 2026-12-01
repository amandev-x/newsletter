import { sendEmail } from "../../services/emailSender.js";

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
}

export async function welcomeSubscriber(job) {
  const { recipientEmail, userName, storeName } = job.data;

  if (!recipientEmail || !storeName) {
    throw new Error("Welcome subscriber job is missing recipient or store name");
  }

  return sendEmail({
    recipientEmail,
    subject: `Welcome to ${storeName}`,
    body: `<p>Hello ${escapeHtml(userName || "Subscriber")},</p>
      <p>Welcome to ${escapeHtml(storeName)}. You are now subscribed to updates from this store.</p>`,
  });
}
