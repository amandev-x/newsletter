import nodemailer from "nodemailer";
import "dotenv/config";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

// export async function verifySmtpConnection() {
//   return await transporter.verify()
// }

export async function sendEmail({ recipientEmail, subject, body }) {
  const info = await transporter.sendMail({
    from: `Newsletter Service <${process.env.SMTP_USER}>`,
    to: recipientEmail,
    subject,
    html: body,
  });

  return {
    success: true,
    messageId: info.messageId,
    recipientEmail,
  };
}


try {
  await transporter.verify();
  console.log("SMTP server is ready to accept messages:");
} catch (error) {
  console.error("SMTP connection failed:", error.message);
}
