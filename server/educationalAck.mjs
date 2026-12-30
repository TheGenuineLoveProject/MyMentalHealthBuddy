import crypto from "node:crypto";
import { sql } from "drizzle-orm";
import db from "./db/client.mjs";
import { optionalAuth } from "./middleware/auth.mjs";
import {
  EDUCATIONAL_ACK_COOKIE,
  EDUCATIONAL_ACK_REQUIRED,
  EDUCATIONAL_NOTICE,
  EDUCATIONAL_NOTICE_VERSION,
} from "../shared/educationalNotice.mjs";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function signingSecret() {
  const secret = process.env.SESSION_SECRET || process.env.JWT_SECRET || "";
  if (secret.length < 32) {
    throw new Error("SESSION_SECRET or JWT_SECRET is required to sign educational acknowledgements.");
  }
  return secret;
}

function signPayload(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", signingSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function readSignedPayload(value) {
  if (typeof value !== "string" || !value.includes(".")) return null;
  const [body, sig] = value.split(".");
  if (!body || !sig) return null;
  const expected = crypto.createHmac("sha256", signingSecret()).update(body).digest("base64url");
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

export function setGuestAckCookie(res, acknowledgedAt = new Date().toISOString()) {
  res.cookie(EDUCATIONAL_ACK_COOKIE, signPayload({
    v: EDUCATIONAL_NOTICE_VERSION,
    t: acknowledgedAt,
  }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

export function guestAckFromRequest(req) {
  const payload = readSignedPayload(req.cookies?.[EDUCATIONAL_ACK_COOKIE]);
  if (!payload || payload.v !== EDUCATIONAL_NOTICE_VERSION || typeof payload.t !== "string") return null;
  return payload;
}

export async function ensureEducationalAckColumns() {
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS educational_ack_at timestamp`);
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS educational_ack_version text`);
}

export async function readAccountAck(userId) {
  await ensureEducationalAckColumns();
  const rows = await db.execute(sql`
    SELECT educational_ack_at, educational_ack_version
    FROM users
    WHERE id = ${userId}
    LIMIT 1
  `);
  const row = rows.rows?.[0];
  if (!row?.educational_ack_at || row.educational_ack_version !== EDUCATIONAL_NOTICE_VERSION) return null;
  return {
    acknowledgedAt: row.educational_ack_at,
    noticeVersion: row.educational_ack_version,
  };
}

export async function recordAccountAck(userId) {
  await ensureEducationalAckColumns();
  await db.execute(sql`
    UPDATE users
    SET educational_ack_at = NOW(),
        educational_ack_version = ${EDUCATIONAL_NOTICE_VERSION},
        updated_at = NOW()
    WHERE id = ${userId}
  `);
  return readAccountAck(userId);
}

async function resolveUser(req, res) {
  if (req.dbUserId || req.user?.id) return req.dbUserId || req.user.id;
  if (!req.headers?.authorization) return null;
  await new Promise((resolve, reject) => {
    optionalAuth(req, res, (err) => (err ? reject(err) : resolve()));
  });
  if (res.headersSent) return undefined;
  return req.dbUserId || req.user?.id || null;
}

export async function currentAcknowledgement(req, res) {
  const userId = await resolveUser(req, res);
  if (userId === undefined) return undefined;
  if (userId) {
    const account = await readAccountAck(userId);
    return account
      ? { acknowledged: true, scope: "account", ...account, noticeVersion: EDUCATIONAL_NOTICE_VERSION }
      : { acknowledged: false, scope: "account", noticeVersion: EDUCATIONAL_NOTICE_VERSION };
  }
  const guest = guestAckFromRequest(req);
  return guest
    ? { acknowledged: true, scope: "session", acknowledgedAt: guest.t, noticeVersion: EDUCATIONAL_NOTICE_VERSION }
    : { acknowledged: false, scope: "session", noticeVersion: EDUCATIONAL_NOTICE_VERSION };
}

export async function requireEducationalAck(req, res, next) {
  try {
    const current = await currentAcknowledgement(req, res);
    if (current === undefined) return;
    if (current.acknowledged) return next();
    return res.status(403).json({
      ok: false,
      code: EDUCATIONAL_ACK_REQUIRED,
      error: "Please acknowledge the educational notice before using this tool.",
      notice: EDUCATIONAL_NOTICE,
      noticeVersion: EDUCATIONAL_NOTICE_VERSION,
    });
  } catch {
    return res.status(503).json({
      ok: false,
      error: "The educational acknowledgement could not be checked. Please try again.",
    });
  }
}

export function gateToolWrites(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  return requireEducationalAck(req, res, next);
}

export { EDUCATIONAL_NOTICE, EDUCATIONAL_NOTICE_VERSION, EDUCATIONAL_ACK_REQUIRED };
