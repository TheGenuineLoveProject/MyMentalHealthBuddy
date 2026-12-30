/**
 * Email Service - Resend Integration
 * Integration: connection:conn_resend_01KFQ9GTXKV3PY89K1GDEQGNGF
 * 
 * Handles transactional emails for The Genuine Love Project:
 * - Welcome emails
 * - Password reset
 * - Challenge reminders
 * - Journey milestones
 */

import { Resend } from 'resend';
import { logger } from '../utils/logger.mjs';
import { resolveSupportEmail } from '../../shared/supportEmail.mjs';
import { crisisEmailHtml } from '../../shared/crisisCopy.mjs';
import { unsubscribeHeaders, unsubscribeUrl } from './emailUnsubscribe.mjs';

export async function optionalEmailsAllowed(toEmail) {
  try {
    const { default: db } = await import('../db/client.mjs');
    const { sql } = await import('drizzle-orm');
    const email = String(toEmail || "").trim().toLowerCase();
    const found = await db.execute(sql`
      SELECT p.preferences
      FROM users u
      LEFT JOIN user_preferences p ON p.user_id = u.id
      WHERE lower(u.email) = ${email}
    `);
    return !(found.rows || []).some((row) => row?.preferences?.marketingEmails === false);
  } catch (error) {
    logger.error("[Email] Optional email preference lookup failed", { error: error?.message || error });
    throw error;
  }
}

async function marketingUnsubscribe(toEmail) {
  try {
    const { default: db } = await import('../db/client.mjs');
    const { sql } = await import('drizzle-orm');
    const email = String(toEmail || "").trim().toLowerCase();
    const found = await db.execute(sql`SELECT id FROM users WHERE lower(email) = ${email} LIMIT 1`);
    const userId = found.rows?.[0]?.id;
    if (!userId) return null;
    const href = unsubscribeUrl(userId);
    if (!href.includes("token=")) return null;
    return {
      html: `<p style="color:#888;font-size:12px;margin-top:16px;"><a href="${href}" style="color:#2d5a4a;">Unsubscribe from optional emails</a></p>`,
      headers: unsubscribeHeaders(userId),
    };
  } catch (error) {
    logger.error("[Email] Unsubscribe link could not be created", { error: error?.message || error });
    return null;
  }
}

function maskEmail(email) {
  const value = String(email || "");
  const at = value.indexOf("@");
  if (at < 1) return "***";
  return `${value[0]}***${value.slice(at)}`;
}

function supportReplyTo() {
  return resolveSupportEmail(process.env.SUPPORT_EMAIL);
}

function requireFromEmail(fromEmail) {
  if (!fromEmail) throw new Error('Resend from_email is not configured');
  return fromEmail;
}

let connectionSettings = null;
const EMAIL_CONNECTOR_TIMEOUT_MS = 10000;

function emailError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

async function resolveConnectorCredentials() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY
    ? 'repl ' + process.env.REPL_IDENTITY
    : process.env.WEB_REPL_RENEWAL
    ? 'depl ' + process.env.WEB_REPL_RENEWAL
    : null;

  if (!hostname || !xReplitToken) {
    throw emailError('EMAIL_CONNECTOR_UNAVAILABLE', 'Replit Resend connector is not configured');
  }

  connectionSettings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=resend',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      },
      signal: AbortSignal.timeout(EMAIL_CONNECTOR_TIMEOUT_MS)
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  if (!connectionSettings || (!connectionSettings.settings.api_key)) {
    throw emailError('EMAIL_CONNECTOR_UNAVAILABLE', 'Resend not connected');
  }
  return {
    apiKey: connectionSettings.settings.api_key,
    fromEmail: connectionSettings.settings.from_email,
    source: 'connector',
  };
}

// Production deployments provide RESEND_API_KEY / RESEND_FROM_EMAIL.
// The Replit connector remains a fallback when those secrets are absent.
export async function resolveEmailCredentials() {
  const envKey = String(process.env.RESEND_API_KEY || '').trim();
  const envFrom = String(process.env.RESEND_FROM_EMAIL || '').trim();
  if (envKey && envFrom) {
    return { apiKey: envKey, fromEmail: envFrom, source: 'env' };
  }
  if (envKey && !envFrom) {
    throw emailError('EMAIL_FROM_MISSING', 'RESEND_FROM_EMAIL is not configured');
  }
  try {
    return await resolveConnectorCredentials();
  } catch (error) {
    if (error?.code) throw error;
    throw emailError('EMAIL_CREDENTIALS_MISSING', error?.message || 'Email credentials are not configured');
  }
}

async function getCredentials() {
  return resolveEmailCredentials();
}

async function getResendClient() {
  const credentials = await resolveEmailCredentials();
  return {
    client: new Resend(credentials.apiKey),
    fromEmail: credentials.fromEmail,
    source: credentials.source,
  };
}

async function recordEmailSend(kind, result) {
  try {
    const { logAuditEvent } = await import('../utils/auditLogger.mjs');
    await logAuditEvent({
      action: kind === 'upgrade' ? 'email_upgrade' : 'email_welcome',
      resourceType: 'email',
      metadata: {
        success: Boolean(result?.success),
        errorCode: result?.success ? null : (result?.errorCode || 'EMAIL_SEND_FAILED'),
      },
    });
  } catch {
    // Status recording must never block the send path.
  }
}

export async function sendWelcomeEmail(toEmail, userName) {
  try {
    const unsubscribe = await marketingUnsubscribe(toEmail);
    if (!unsubscribe) {
      logger.error("[Email] Welcome email skipped because the unsubscribe link could not be created", { toEmail: maskEmail(toEmail) });
      return { success: false, skipped: true, error: "Unsubscribe link unavailable" };
    }
    const { client, fromEmail } = await getResendClient();
    
    const result = await client.emails.send({
      from: requireFromEmail(fromEmail),
      replyTo: supportReplyTo(),
      to: toEmail,
      headers: unsubscribe.headers,
      subject: 'Welcome to MyMentalHealthBuddy',
      html: `
        <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; padding: 40px 20px;">
          <h1 style="color: #2d5a4a; font-size: 28px; margin-bottom: 20px;">Welcome, ${escapeHtml(userName || 'friend')}</h1>
          
          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            You've taken a brave step by joining us. This is a quiet corner of the internet 
            built for people who carry more than they show.
          </p>
          
          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            Here, you can process grief, calm your nervous system, reconnect with your inner child, 
            and learn to hold yourself with compassion—all in complete privacy.
          </p>
          
          <div style="background: #f8f5f0; padding: 20px; border-radius: 8px; margin: 30px 0;">
            <p style="color: #2d5a4a; font-size: 16px; margin: 0;">
              <strong>Remember:</strong> You're in control. Pause or stop anytime. 
              There's no deadline—come back whenever you're ready.
            </p>
          </div>
          
          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            Small steps count. You're allowed to go slowly.
          </p>

          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            Your account starts on Free. Open your dashboard to see a Start here path: AI companion, Journal, Calming Scenes, a learning topic, and a check-in. If you want unlimited AI companion messages, new Pro members get a 7-day free trial, cancel anytime before it ends. Pro is $12.99/month or $79.99/year after the trial. A card is required for the trial. Elite is coming soon.
          </p>
          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            <a href="https://www.mymentalhealthbuddy.com/dashboard" style="color: #2d5a4a;">Open your dashboard</a>
            ·
            <a href="https://www.mymentalhealthbuddy.com/pricing" style="color: #2d5a4a;">See Free and Pro</a>
          </p>
          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            Questions? Email <a href="mailto:positivetalkspace@gmail.com" style="color: #2d5a4a;">positivetalkspace@gmail.com</a>.
            Manage optional emails anytime:
            <a href="https://www.mymentalhealthbuddy.com/email-preferences" style="color: #2d5a4a;">email preferences</a>.
          </p>
          ${unsubscribe.html}
          
          <p style="color: #888; font-size: 14px; margin-top: 40px;">
            With warmth,<br>
            MyMentalHealthBuddy
          </p>
          
          <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
          
          <p style="color: #999; font-size: 12px;">
            This is educational support—not therapy or medical advice.<br>
            ${crisisEmailHtml()}
          </p>
        </div>
      `
    });
    
    if (result?.error != null) {
      throw new Error("Welcome email provider rejected the request");
    }
    const messageId = result?.data?.id || result?.id;
    if (typeof messageId !== "string" || !messageId.trim()) {
      throw new Error("Welcome email provider returned no message ID");
    }
    logger.info("[Email] Welcome email sent", { toEmail: maskEmail(toEmail), source: "resolved" });
    const outcome = { success: true, id: messageId };
    await recordEmailSend("welcome", outcome);
    return outcome;
  } catch (error) {
    const errorCode = error?.code || "EMAIL_SEND_FAILED";
    logger.error("[Email] Failed to send welcome email", { errorCode, error: error?.message || error });
    const outcome = { success: false, error: error.message, errorCode };
    await recordEmailSend("welcome", outcome);
    return outcome;
  }
}

export async function sendChallengeReminder(toEmail, userName, dayNumber) {
  try {
    if (!(await optionalEmailsAllowed(toEmail))) {
      return { success: true, skipped: true };
    }
    const unsubscribe = await marketingUnsubscribe(toEmail);
    if (!unsubscribe) {
      logger.error("[Email] Challenge reminder skipped because the unsubscribe link could not be created", { toEmail: maskEmail(toEmail) });
      return { success: false, skipped: true, error: "Unsubscribe link unavailable" };
    }
    const { client, fromEmail } = await getResendClient();
    
    const result = await client.emails.send({
      from: requireFromEmail(fromEmail),
      replyTo: supportReplyTo(),
      to: toEmail,
      headers: unsubscribe.headers,
      subject: `Day ${dayNumber}: Your Gentle Challenge Awaits`,
      html: `
        <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; padding: 40px 20px;">
          <h1 style="color: #2d5a4a; font-size: 24px; margin-bottom: 20px;">
            Day ${dayNumber} of Your 7-Day Gentle Challenge
          </h1>
          
          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            Hi ${escapeHtml(userName || 'friend')},
          </p>
          
          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            Your next reflection is ready whenever you are. No pressure—just a gentle invitation.
          </p>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="https://www.mymentalhealthbuddy.com/challenge/day/${dayNumber}" 
               style="background: #2d5a4a; color: white; padding: 14px 28px; 
                      text-decoration: none; border-radius: 8px; font-size: 16px;">
              Continue Your Journey
            </a>
          </div>
          
          <p style="color: #888; font-size: 14px; text-align: center;">
            Skip today. You're still welcome here.
          </p>
          
          <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
          
          <p style="color: #999; font-size: 12px;">
            Educational support only—not therapy.<br>
            ${crisisEmailHtml()}
          </p>
          ${unsubscribe.html}
        </div>
      `
    });
    
    logger.info("[Email] Challenge reminder sent", { toEmail: maskEmail(toEmail) });
    return { success: true, id: result.id };
  } catch (error) {
    logger.error("[Email] Failed to send challenge reminder", { error: error?.message || error });
    return { success: false, error: error.message };
  }
}

export async function sendMilestoneEmail(toEmail, userName, milestone) {
  try {
    if (!(await optionalEmailsAllowed(toEmail))) {
      return { success: true, skipped: true };
    }
    const unsubscribe = await marketingUnsubscribe(toEmail);
    if (!unsubscribe) {
      logger.error("[Email] Milestone email skipped because the unsubscribe link could not be created", { toEmail: maskEmail(toEmail) });
      return { success: false, skipped: true, error: "Unsubscribe link unavailable" };
    }
    const { client, fromEmail } = await getResendClient();
    
    const milestoneMessages = {
      'first-reflection': {
        title: 'You Took Your First Step',
        message: 'Your first reflection is complete. That took courage.'
      },
      'week-complete': {
        title: 'One Week of Growth',
        message: 'Seven days of showing up for yourself. That\'s meaningful.'
      },
      'challenge-complete': {
        title: 'Challenge Complete',
        message: 'You finished the 7-Day Gentle Challenge. Look how far you\'ve come.'
      }
    };
    
    const content = milestoneMessages[milestone] || {
      title: 'A Moment to Celebrate',
      message: 'You\'ve reached a milestone on your journey.'
    };
    
    const result = await client.emails.send({
      from: requireFromEmail(fromEmail),
      replyTo: supportReplyTo(),
      to: toEmail,
      headers: unsubscribe.headers,
      subject: content.title,
      html: `
        <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; padding: 40px 20px;">
          <h1 style="color: #2d5a4a; font-size: 28px; margin-bottom: 20px;">
            ${content.title}
          </h1>
          
          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            ${escapeHtml(userName || 'Friend')},
          </p>
          
          <p style="color: #555; font-size: 18px; line-height: 1.7;">
            ${content.message}
          </p>
          
          <div style="background: linear-gradient(135deg, #f8f5f0 0%, #fff 100%); 
                      padding: 30px; border-radius: 12px; margin: 30px 0; text-align: center;">
            <p style="color: #2d5a4a; font-size: 20px; font-style: italic; margin: 0;">
              "Small steps count. Consistency over intensity."
            </p>
          </div>
          
          <p style="color: #888; font-size: 14px;">
            With warmth,<br>
            MyMentalHealthBuddy
          </p>
          
          <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
          
          <p style="color: #999; font-size: 12px;">
            Educational support—not therapy or medical advice.<br>
            ${crisisEmailHtml()}
          </p>
          ${unsubscribe.html}
        </div>
      `
    });
    
    logger.info("[Email] Milestone email sent", { toEmail: maskEmail(toEmail) });
    return { success: true, id: result.id };
  } catch (error) {
    logger.error("[Email] Failed to send milestone email", { error: error?.message || error });
    return { success: false, error: error.message };
  }
}

export async function sendAccountDeletionEmail(toEmail, userName, scheduledDate) {
  try {
    const { client, fromEmail } = await getResendClient();
    
    const formattedDate = new Date(scheduledDate).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
    
    const result = await client.emails.send({
      from: requireFromEmail(fromEmail),
      replyTo: supportReplyTo(),
      to: toEmail,
      subject: 'Account Deletion Request Received',
      html: `
        <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; padding: 40px 20px;">
          <h1 style="color: #2d5a4a; font-size: 28px; margin-bottom: 20px;">Account Deletion Request</h1>
          
          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            Dear ${escapeHtml(userName || 'friend')},
          </p>
          
          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            We've received your request to delete your account. We respect your decision and want to make sure you're aware of what happens next.
          </p>
          
          <div style="background: #fff5f5; padding: 20px; border-radius: 8px; margin: 30px 0; border-left: 4px solid #e53e3e;">
            <p style="color: #c53030; font-size: 16px; margin: 0;">
              <strong>Scheduled Deletion Date:</strong><br>
              ${formattedDate}
            </p>
          </div>
          
          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            <strong>What happens during the 7-day waiting period:</strong>
          </p>
          
          <ul style="color: #555; font-size: 16px; line-height: 1.7;">
            <li>Your account remains active</li>
            <li>You can cancel the deletion request at any time</li>
            <li>After 7 days, your data will be permanently removed</li>
          </ul>
          
          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            If you change your mind, you can cancel this request by logging into your account and visiting the Account Settings page.
          </p>
          
          <div style="background: #f8f5f0; padding: 20px; border-radius: 8px; margin: 30px 0;">
            <p style="color: #2d5a4a; font-size: 16px; margin: 0;">
              <strong>Didn't request this?</strong><br>
              If you didn't make this request, please log in immediately and change your password, then contact our support team.
            </p>
          </div>
          
          <p style="color: #888; font-size: 14px; margin-top: 40px;">
            Take care of yourself,<br>
            MyMentalHealthBuddy
          </p>
          
          <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
          
          <p style="color: #999; font-size: 12px;">
            This is an automated email regarding your account.<br>
            ${crisisEmailHtml()}
          </p>
        </div>
      `
    });
    
    logger.info("[Email] Account deletion email sent", { toEmail: maskEmail(toEmail) });
    return { success: true, id: result.id };
  } catch (error) {
    logger.error("[Email] Failed to send account deletion email", { error: error?.message || error });
    return { success: false, error: error.message };
  }
}

export async function sendUpgradeConfirmation(toEmail, userName, { trialDays = 0, interval = "monthly", trialEnd = null } = {}) {
  const renewal = interval === "yearly" ? "$79.99/year" : "$12.99/month";
  const chargeAmount = interval === "yearly" ? "$79.99" : "$12.99";
  const trialEndLabel = trialEnd
    ? new Date(trialEnd).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "America/Los_Angeles" })
    : null;
  const trialNote = trialDays > 0
    ? `<p style="color: #2C3E50; line-height: 1.6; font-weight: bold;">${trialDays === 7 ? "7-day free trial, cancel anytime before it ends." : `Your free trial lasts ${trialDays} days. Cancel anytime before it ends.`} You will not be charged until the trial ends${trialEndLabel ? ` on ${escapeHtml(trialEndLabel)}` : ""}. After that, Pro is ${renewal} (plus any tax) until you cancel. The first charge is ${chargeAmount}${trialEndLabel ? ` on ${escapeHtml(trialEndLabel)}` : ""}. To avoid any charge, cancel before the trial ends in Account → Billing → Manage subscription.</p>`
    : `<p style="color: #2C3E50; line-height: 1.6;">Pro is ${renewal} (plus any tax) until you cancel. Manage or cancel anytime in Account → Billing → Manage subscription.</p>`;
  try {
    const { client, fromEmail } = await getResendClient();
    
    const result = await client.emails.send({
      from: requireFromEmail(fromEmail),
      replyTo: supportReplyTo(),
      to: toEmail,
      subject: 'Welcome to Pro — unlimited AI companion messages are on',
      html: `
        <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; padding: 40px 20px;">
          <h1 style="color: #2d5a4a; font-size: 28px; margin-bottom: 20px;">Welcome to Pro, ${escapeHtml(userName || 'friend')}</h1>
          
          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            Your Pro membership is now active. The daily limit on AI companion messages is removed.
            Everything in Free stays included.
          </p>
          ${trialNote}
          
          <div style="background: #f8f5f0; padding: 20px; border-radius: 8px; margin: 30px 0;">
            <p style="color: #2d5a4a; font-size: 16px; margin: 0 0 10px 0; font-weight: bold;">
              What Pro includes:
            </p>
            <ul style="color: #555; font-size: 15px; line-height: 1.8; margin: 0; padding-left: 20px;">
              <li>Unlimited AI companion messages (no daily limit)</li>
              <li>Everything in Free: mood tracking, journaling, daily reflections, guided journaling, calming scenes, and crisis resources</li>
            </ul>
          </div>

          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            Start here after you sign in:
          </p>
          <ul style="color: #555; font-size: 15px; line-height: 1.8; margin: 0 0 20px 0; padding-left: 20px;">
            <li><a href="https://www.mymentalhealthbuddy.com/dashboard" style="color: #2d5a4a;">Dashboard — Your Pro plan and Start here path</a></li>
            <li><a href="https://www.mymentalhealthbuddy.com/chat" style="color: #2d5a4a;">AI companion</a></li>
            <li><a href="https://www.mymentalhealthbuddy.com/journal" style="color: #2d5a4a;">Journal</a></li>
            <li><a href="https://www.mymentalhealthbuddy.com/calming-scenes" style="color: #2d5a4a;">Calming Scenes</a></li>
            <li><a href="https://www.mymentalhealthbuddy.com/account/billing" style="color: #2d5a4a;">Account → Billing → Manage subscription</a></li>
          </ul>
          
          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            A $0 trial invoice does not send a separate payment receipt. Your first paid receipt appears after the trial if you stay subscribed.
            You can manage or cancel anytime from
            <a href="https://www.mymentalhealthbuddy.com/account/billing" style="color: #2d5a4a; text-decoration: underline;">Account → Billing</a>.
          </p>
          
          <p style="color: #888; font-size: 14px; margin-top: 40px;">
            With gratitude,<br>
            MyMentalHealthBuddy
          </p>
          
          <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
          
          <p style="color: #999; font-size: 12px;">
            This is educational support—not therapy or medical advice.<br>
            ${crisisEmailHtml()}
          </p>
        </div>
      `
    });
    
    if (result?.error != null) {
      throw new Error('Billing email provider rejected the request');
    }
    const messageId = result?.data?.id;
    if (typeof messageId !== 'string' || !messageId.trim()) {
      throw new Error('Billing email provider returned no message ID');
    }
    logger.info("[Email] Upgrade confirmation accepted", { toEmail: maskEmail(toEmail) });
    const outcome = { success: true, id: messageId };
    await recordEmailSend("upgrade", outcome);
    return outcome;
  } catch (error) {
    const errorCode = error?.code || "EMAIL_SEND_FAILED";
    logger.error("[Email] Failed to send upgrade confirmation", { errorCode, error: error?.message || error });
    const outcome = { success: false, error: error.message, errorCode };
    await recordEmailSend("upgrade", outcome);
    return outcome;
  }
}

export async function sendCancellationAcknowledgment(toEmail, userName, periodEnd) {
  try {
    const { client, fromEmail } = await getResendClient();
    
    const endDate = periodEnd 
      ? new Date(periodEnd * 1000).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
      : 'the end of your current billing period';
    
    const result = await client.emails.send({
      from: requireFromEmail(fromEmail),
      replyTo: supportReplyTo(),
      to: toEmail,
      subject: 'Your Subscription Update',
      html: `
        <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; padding: 40px 20px;">
          <h1 style="color: #2d5a4a; font-size: 28px; margin-bottom: 20px;">We hear you, ${escapeHtml(userName || 'friend')}</h1>
          
          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            Your Pro subscription has been canceled. You'll keep unlimited AI companion messages 
            until <strong>${endDate}</strong>.
          </p>
          
          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            After that, your account will return to the free plan. 
            Your journal entries, mood history, and all your data will still be here — nothing gets deleted.
          </p>
          
          <div style="background: #f8f5f0; padding: 20px; border-radius: 8px; margin: 30px 0;">
            <p style="color: #2d5a4a; font-size: 16px; margin: 0;">
              <strong>Changed your mind?</strong><br>
              You can resubscribe anytime from your 
              <a href="https://www.mymentalhealthbuddy.com/account/billing" style="color: #2d5a4a; text-decoration: underline;">billing page</a>. 
              No pressure — come back whenever feels right.
            </p>
          </div>
          
          <p style="color: #555; font-size: 16px; line-height: 1.7;">
            Core wellness tools like journaling, mood tracking, and daily reflection 
            will always be free. You're welcome here no matter what.
          </p>
          
          <p style="color: #888; font-size: 14px; margin-top: 40px;">
            With care,<br>
            MyMentalHealthBuddy
          </p>
          
          <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
          
          <p style="color: #999; font-size: 12px;">
            This is educational support—not therapy or medical advice.<br>
            ${crisisEmailHtml()}
          </p>
        </div>
      `
    });
    
    if (result?.error != null) {
      throw new Error('Billing email provider rejected the request');
    }
    const messageId = result?.data?.id;
    if (typeof messageId !== 'string' || !messageId.trim()) {
      throw new Error('Billing email provider returned no message ID');
    }
    logger.info("[Email] Cancellation acknowledgment accepted", { toEmail: maskEmail(toEmail) });
    return { success: true, id: messageId };
  } catch (error) {
    logger.error("[Email] Failed to send cancellation acknowledgment", { error: error?.message || error });
    return { success: false, error: error.message };
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Sent when Stripe reports customer.subscription.trial_will_end (3 days before a
// trial ends). California's automatic-renewal law requires a reminder before the
// first charge after a free trial longer than 31 days.
// trialEnd: Unix seconds (subscription.trial_end). cancelAtPeriodEnd: already cancelled.
export async function sendTrialEndingReminder(toEmail, userName, { trialEnd = null, cancelAtPeriodEnd = false } = {}) {
  try {
    const { client, fromEmail } = await getResendClient();
    const endDate = trialEnd
      ? new Date(trialEnd * 1000).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Los_Angeles' })
      : 'the end of your free period';
    const chargeNote = cancelAtPeriodEnd
      ? `<p style="color: #2C3E50; line-height: 1.6;">Your subscription is already set to cancel, so you will not be charged. Pro access ends on ${escapeHtml(endDate)}, and your account returns to the Free plan.</p>`
      : `<p style="color: #2C3E50; line-height: 1.6; font-weight: bold;">Your free trial ends on ${escapeHtml(endDate)}. After that, Pro renews automatically at the price you chose, $12.99/month or $79.99/year (plus any tax), until you cancel.</p>
          <p style="color: #2C3E50; line-height: 1.6;">If you don't want to be charged, cancel before ${escapeHtml(endDate)} in Account → Billing → Manage Subscription. It only takes a moment, and you won't be charged.</p>`;
    const result = await client.emails.send({
      from: requireFromEmail(fromEmail),
      replyTo: supportReplyTo(),
      to: toEmail,
      subject: cancelAtPeriodEnd ? 'Your Pro free trial is ending' : 'Reminder: your Pro free trial ends soon',
      html: `
        <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; padding: 40px 20px;">
          <h1 style="color: #2d5a4a; font-size: 24px; margin-bottom: 20px;">Hi ${escapeHtml(userName || 'friend')},</h1>
          ${chargeNote}
          <p style="color: #2C3E50; line-height: 1.6;">
            You can review or cancel anytime on your
            <a href="https://www.mymentalhealthbuddy.com/account/billing" style="color: #2d5a4a; text-decoration: underline;">billing page</a>.
          </p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
          <p style="color: #999; font-size: 12px;">
            MyMentalHealthBuddy offers educational support only, not therapy.<br>
            ${crisisEmailHtml()}
          </p>
        </div>
      `
    });
    if (result?.error != null) {
      throw new Error('Billing email provider rejected the request');
    }
    logger.info("[Email] Trial ending reminder accepted", { toEmail: maskEmail(toEmail) });
    return { success: true, id: result?.data?.id };
  } catch (error) {
    logger.error("[Email] Failed to send trial ending reminder", { error: error?.message || error });
    return { success: false, error: error.message };
  }
}

export async function sendAnnualRenewalReminder(toEmail, userName, { renewsAt = null } = {}) {
  try {
    const { client, fromEmail } = await getResendClient();
    const renewDate = renewsAt
      ? new Date(renewsAt * 1000).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "America/Los_Angeles" })
      : "your yearly renewal date";
    const result = await client.emails.send({
      from: requireFromEmail(fromEmail),
      replyTo: supportReplyTo(),
      to: toEmail,
      subject: "Reminder: your yearly Pro plan renews soon",
      html: `<p>Hi ${escapeHtml(userName || "friend")},</p><p>Your yearly Pro plan renews on ${escapeHtml(renewDate)} at $79.99/year until you cancel. Cancel online anytime in Account &gt; Billing.</p>`,
    });
    if (result?.error != null) throw new Error("Billing email provider rejected the request");
    return { success: true, id: result?.data?.id };
  } catch (error) {
    logger.error("[Email] Failed to send annual renewal reminder", { error: error?.message || error });
    return { success: false, error: error.message };
  }
}

export async function sendPriceChangeNotice(toEmail, userName, { notice } = {}) {
  try {
    const { client, fromEmail } = await getResendClient();
    const result = await client.emails.send({
      from: requireFromEmail(fromEmail),
      replyTo: supportReplyTo(),
      to: toEmail,
      subject: "Your MyMentalHealthBuddy price is changing",
      html: `<p>Hi ${escapeHtml(userName || "friend")},</p><p>${escapeHtml(notice || "")}</p>`,
    });
    if (result?.error != null) throw new Error("Billing email provider rejected the request");
    return { success: true, id: result?.data?.id };
  } catch (error) {
    logger.error("[Email] Failed to send price-change notice", { error: error?.message || error });
    return { success: false, error: error.message };
  }
}

export async function sendEliteOnboardingNotice({ buyerEmail, buyerName = "" } = {}) {
  const ownerEmail = process.env.ELITE_OWNER_EMAIL || process.env.CONTACT_NOTIFY_EMAIL || supportReplyTo();
  try {
    const { client, fromEmail } = await getResendClient();
    const result = await client.emails.send({
      from: requireFromEmail(fromEmail),
      replyTo: supportReplyTo(),
      to: ownerEmail,
      subject: "New Elite purchase — book onboarding",
      html: `<p>An Elite subscription was purchased.</p>
        <p>Buyer: ${buyerName || "Unknown"} &lt;${buyerEmail || "unknown"}&gt;</p>
        <p>Please book the 1-on-1 onboarding and coaching session.</p>`,
    });
    if (result?.error != null) {
      throw new Error("Billing email provider rejected the request");
    }
    logger.info("[Email] Elite onboarding notice accepted", { ownerEmail });
    return { success: true, id: result?.data?.id };
  } catch (error) {
    logger.error("[Email] Failed to send Elite onboarding notice", { error: error?.message || error });
    return { success: false, error: error.message };
  }
}

export async function testEmailConnection() {
  try {
    const credentials = await getCredentials();
    return { connected: true, fromEmail: credentials.fromEmail, source: credentials.source };
  } catch (error) {
    return { connected: false, error: error.message, errorCode: error?.code || "EMAIL_CREDENTIALS_MISSING" };
  }
}
