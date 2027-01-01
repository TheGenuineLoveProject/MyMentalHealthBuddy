import express from "express";
import { eq } from "drizzle-orm";
import { db } from "../db/connection.mjs";
import { leads } from "../db/schema.mjs";
import { success, badRequest } from "../utils/response.mjs";
import { authRateLimit } from "../middleware/rateLimit.mjs";
import { requireAuth } from "../middleware/auth.mjs";
import { requireVerifiedAdministrator as isAdmin } from "../middleware/adminAccess.mjs";
import { logger } from "../utils/logger.mjs";
import { z } from "zod";
import crypto from "crypto";
import { sql } from "drizzle-orm";
import { sendTransactionalEmail } from "../utils/email.mjs";
import { safeAiRouteError } from "../utils/logRedaction.mjs";


const router = express.Router();

const leadSchema = z.object({
  email: z.string().email("Valid email required"),
  consent: z.boolean().refine(v => v === true, "Consent is required"),
  company: z.string().optional(),
  interests: z.array(z.string()).optional(),
  source: z.string().optional(),
  utmSource: z.string().optional(),
  utmMedium: z.string().optional(),
  utmCampaign: z.string().optional(),
  utmContent: z.string().optional(),
  utmTerm: z.string().optional(),
  utmTimestamp: z.number().optional(),
});

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

async function ensureLeadColumns() {
  await db.execute(sql`ALTER TABLE leads ADD COLUMN IF NOT EXISTS consent_at timestamp`);
  await db.execute(sql`ALTER TABLE leads ADD COLUMN IF NOT EXISTS confirm_token varchar(64)`);
  await db.execute(sql`ALTER TABLE leads ADD COLUMN IF NOT EXISTS confirmed_at timestamp`);
  await db.execute(sql`ALTER TABLE leads ADD COLUMN IF NOT EXISTS unsubscribe_token varchar(64)`);
  await db.execute(sql`ALTER TABLE leads ADD COLUMN IF NOT EXISTS status varchar(20) DEFAULT 'pending'`);
  await db.execute(sql`ALTER TABLE leads ADD COLUMN IF NOT EXISTS confirm_sent_at timestamp`);
}

export function mailingConfigured(env = process.env) {
  return Boolean(env.MAILING_ADDRESS?.trim() && env.RESEND_FROM_EMAIL?.trim());
}

export function confirmationExpired(sentAt, now = Date.now()) {
  if (!sentAt) return true;
  return now - new Date(sentAt).getTime() > 48 * 60 * 60 * 1000;
}

function appOrigin() {
  return (process.env.APP_BASE_URL || "https://mymentalhealthbuddy.com").replace(/\/$/, "");
}

function mailingAddress() {
  return process.env.MAILING_ADDRESS?.trim() || "Mailing address available on request";
}

async function sendLeadEmail(to, subject, html) {
  try {
    await sendTransactionalEmail({ to, subject, html });
  } catch (error) {
    logger.warn("Lead email was not sent", { ...safeAiRouteError(error, "LEADS_FAILED_1") });
  }
}

router.get("/config", (_req, res) => {
  res.json({ enabled: mailingConfigured() });
});

router.post("/", authRateLimit, async (req, res) => {
  try {
    if (!mailingConfigured()) {
      return res.status(503).json({ ok: false, message: "Email signup is not available." });
    }
    if (typeof req.body?.company === "string" && req.body.company.trim()) {
      return success(res, { subscribed: true }, "Check your email to confirm your subscription.");
    }
    const validation = leadSchema.safeParse(req.body);
    if (!validation.success) {
      return badRequest(res, validation.error.issues[0].message);
    }
    await ensureLeadColumns();

    let { email, consent, interests, source, utmSource, utmMedium, utmCampaign, utmContent, utmTerm, utmTimestamp } = validation.data;
    
    const isUtmExpired = !utmTimestamp || (Date.now() - utmTimestamp) > THIRTY_DAYS_MS;
    if (isUtmExpired) {
      utmSource = undefined;
      utmMedium = undefined;
      utmCampaign = undefined;
      utmContent = undefined;
      utmTerm = undefined;
    }

    const existing = await db
      .select({ id: leads.id })
      .from(leads)
      .where(eq(leads.email, email.toLowerCase()))
      .limit(1);

    const confirmToken = crypto.randomBytes(24).toString("hex");
    const unsubscribeToken = crypto.randomBytes(24).toString("hex");
    const normalized = email.toLowerCase();

    if (existing.length === 0) {
      await db.insert(leads).values({
        email: normalized,
        consent,
        interests: interests || [],
        source: source || "newsletter",
        utmSource,
        utmMedium,
        utmCampaign,
        utmContent,
        utmTerm,
      });
    }
    await db.execute(sql`
      UPDATE leads
      SET consent = true,
          consent_at = NOW(),
          confirm_token = ${confirmToken},
          confirm_sent_at = NOW(),
          unsubscribe_token = ${unsubscribeToken},
          status = 'pending',
          source = ${source || "newsletter"},
          updated_at = NOW()
      WHERE email = ${normalized}
    `);

    const confirmUrl = `${appOrigin()}/api/leads/confirm?token=${confirmToken}`;
    await sendLeadEmail(
      normalized,
      "Confirm your Healing Library Starter Guide",
      `<p>Please confirm your email to receive the Healing Library Starter Guide.</p><p><a href="${confirmUrl}">Confirm subscription</a></p><p>${mailingAddress()}</p>`,
    );

    logger.info("New lead captured", { email: email.substring(0, 3) + "***", source });

    return res.status(201).json({
      ok: true,
      data: { subscribed: false, pending: true },
      message: "Check your email to confirm your subscription.",
    });
  } catch (error) {
    logger.error("Lead capture failed", { ...safeAiRouteError(error, "LEADS_FAILED_2"), requestId: req.requestId });
    return res.status(500).json({ ok: false, message: "Server error" });
  }
});

router.get("/confirm", async (req, res) => {
  const token = typeof req.query.token === "string" ? req.query.token : "";
  if (!/^[a-f0-9]{48}$/.test(token)) return res.status(400).send("Invalid confirmation link.");
  await ensureLeadColumns();
  const rows = await db.execute(sql`SELECT id, email, unsubscribe_token, confirm_sent_at FROM leads WHERE confirm_token = ${token} LIMIT 1`);
  const lead = rows.rows?.[0];
  if (!lead || confirmationExpired(lead.confirm_sent_at)) return res.status(404).send("This confirmation link is no longer valid.");
  await db.execute(sql`UPDATE leads SET status = 'confirmed', confirmed_at = NOW(), consent_at = COALESCE(consent_at, NOW()), confirm_token = NULL, updated_at = NOW() WHERE id = ${lead.id}`);
  const guideUrl = `${appOrigin()}/healing-library-starter-guide`;
  const unsubscribeUrl = `${appOrigin()}/api/leads/unsubscribe?token=${lead.unsubscribe_token}`;
  await sendLeadEmail(
    lead.email,
    "Your Healing Library Starter Guide",
    `<p>Welcome. Your starter guide is ready:</p><p><a href="${guideUrl}">Open the Healing Library Starter Guide</a></p><p><a href="${unsubscribeUrl}">Unsubscribe</a></p><p>${mailingAddress()}</p>`,
  );
  return res.redirect(guideUrl);
});

router.get("/unsubscribe", async (req, res) => {
  const token = typeof req.query.token === "string" ? req.query.token : "";
  if (!/^[a-f0-9]{48}$/.test(token)) return res.status(400).send("Invalid unsubscribe link.");
  await ensureLeadColumns();
  await db.execute(sql`UPDATE leads SET status = 'unsubscribed', consent = false, updated_at = NOW() WHERE unsubscribe_token = ${token}`);
  return res.send("You have been unsubscribed.");
});

router.get("/export", isAdmin, async (req, res) => {
  try {
    const allLeads = await db.select().from(leads).orderBy(leads.createdAt);

    const csv = [
      ["Email", "Consent", "Interests", "Source", "UTM Source", "UTM Medium", "UTM Campaign", "Created At"].join(","),
      ...allLeads.map(lead => [
        lead.email,
        lead.consent,
        (lead.interests || []).join(";"),
        lead.source || "",
        lead.utmSource || "",
        lead.utmMedium || "",
        lead.utmCampaign || "",
        lead.createdAt?.toISOString() || "",
      ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(","))
    ].join("\n");

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename="leads-${new Date().toISOString().split("T")[0]}.csv"`);
    return res.send(csv);
  } catch (error) {
    logger.error("Lead export failed", { ...safeAiRouteError(error, "LEADS_FAILED_3") });
    return res.status(500).json({ ok: false, message: "Export failed" });
  }
});

router.get("/", isAdmin, async (req, res) => {
  try {
    const allLeads = await db.select().from(leads).orderBy(leads.createdAt);
    return success(res, { leads: allLeads, count: allLeads.length });
  } catch (error) {
    logger.error("Lead list failed", { ...safeAiRouteError(error, "LEADS_FAILED_4") });
    return res.status(500).json({ ok: false, message: "Server error" });
  }
});

export default router;
