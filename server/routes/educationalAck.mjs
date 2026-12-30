import { Router } from "express";
import {
  currentAcknowledgement,
  recordAccountAck,
  setGuestAckCookie,
  EDUCATIONAL_NOTICE,
  EDUCATIONAL_NOTICE_VERSION,
} from "../educationalAck.mjs";

const router = Router();

router.get("/", async (req, res) => {
  try {
    const current = await currentAcknowledgement(req, res);
    if (current === undefined) return;
    res.json({
      ok: true,
      notice: EDUCATIONAL_NOTICE,
      noticeVersion: EDUCATIONAL_NOTICE_VERSION,
      ...current,
    });
  } catch {
    res.status(503).json({ ok: false, error: "The educational acknowledgement could not be checked. Please try again." });
  }
});

router.post("/", async (req, res) => {
  try {
    if (req.body?.acknowledged !== true) {
      return res.status(400).json({ ok: false, error: "Check the acknowledgement box to continue." });
    }
    if (req.body?.noticeVersion && req.body.noticeVersion !== EDUCATIONAL_NOTICE_VERSION) {
      return res.status(409).json({
        ok: false,
        code: "EDUCATIONAL_NOTICE_VERSION_CHANGED",
        error: "The educational notice changed. Please read it and acknowledge again.",
        notice: EDUCATIONAL_NOTICE,
        noticeVersion: EDUCATIONAL_NOTICE_VERSION,
      });
    }

    const current = await currentAcknowledgement(req, res);
    if (current === undefined) return;

    if (current.scope === "account") {
      const userId = req.dbUserId || req.user?.id;
      const saved = await recordAccountAck(userId);
      return res.json({
        ok: true,
        acknowledged: true,
        scope: "account",
        acknowledgedAt: saved?.acknowledgedAt || new Date().toISOString(),
        notice: EDUCATIONAL_NOTICE,
        noticeVersion: EDUCATIONAL_NOTICE_VERSION,
      });
    }

    const acknowledgedAt = new Date().toISOString();
    setGuestAckCookie(res, acknowledgedAt);
    return res.json({
      ok: true,
      acknowledged: true,
      scope: "session",
      acknowledgedAt,
      notice: EDUCATIONAL_NOTICE,
      noticeVersion: EDUCATIONAL_NOTICE_VERSION,
    });
  } catch {
    res.status(503).json({ ok: false, error: "The educational acknowledgement could not be saved. Please try again." });
  }
});

export default router;
