// server/utils/email.mjs
import { Resend } from "resend";
import { logger } from "./logger.mjs";
import { resolveSupportEmail } from "../../shared/supportEmail.mjs";

const RESEND_API_KEY = process.env.RESEND_API_KEY || "";
const RESEND_FROM_EMAIL = process.env.RESEND_FROM_EMAIL || "";

let resend = null;

if (RESEND_API_KEY) {
  resend = new Resend(RESEND_API_KEY);
} else {
  logger.warn("RESEND_API_KEY not set. Emails will be logged but not sent");
}

export async function sendTransactionalEmail({ to, subject, html }) {
  if (!to || !subject) {
    throw new Error("Missing 'to' or 'subject' for email");
  }

  if (!resend) {
    logger.info("Skipping email send (no RESEND_API_KEY)", { to, subject });
    return { ok: false, skipped: true };
  }
  if (!RESEND_FROM_EMAIL.trim()) {
    throw new Error("RESEND_FROM_EMAIL is not configured");
  }

  const result = await resend.emails.send({
    from: RESEND_FROM_EMAIL,
    replyTo: resolveSupportEmail(process.env.SUPPORT_EMAIL),
    to,
    subject,
    html
  });

  return { ok: true, result };
}

// Contact messages are untrusted text, never markup or email headers.
export async function notifyContact({ name, email, message }) {
  if (!resend || !process.env.RESEND_FROM_EMAIL?.trim()) {
    throw new Error("Contact notification unavailable");
  }
  const result = await resend.emails.send({
    from: RESEND_FROM_EMAIL,
    to: process.env.CONTACT_NOTIFY_EMAIL?.trim() || resolveSupportEmail(process.env.SUPPORT_EMAIL),
    replyTo: email,
    subject: "New MyMentalHealthBuddy contact message",
    text: `From: ${name}\nEmail: ${email}\n\n${message}`,
  });
  if (result?.error || !result?.data?.id) throw new Error("Notification not confirmed");
}
