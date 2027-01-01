import express from "express";
import {
  CRISIS_COPY,
  CRISIS_LINES,
  CRISIS_STRUCTURED_RESOURCES,
} from "../../shared/crisisCopy.mjs";

const router = express.Router();

router.get("/", (_req, res) => {
  res.json({
    ok: true,
    type: "crisis_support",
    message:
      `If you are in immediate danger or may hurt yourself or someone else, call 911 or local emergency services now. ${CRISIS_COPY} More resources: /crisis`,
    lifeline: "988",
    resourcesUrl: "/crisis",
    disclaimer:
      "This platform is not a replacement for emergency care, therapy, medical care, legal advice, or a licensed professional.",
    lines: [...CRISIS_LINES],
    resources: CRISIS_STRUCTURED_RESOURCES,
  });
});

export default router;
