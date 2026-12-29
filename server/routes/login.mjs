import express from "express";

const router = express.Router();

router.post("/login", (req, res) => {
  res.status(410).json({ error: "Use the authenticated /api/auth/login endpoint." });
});


// Health check endpoint for admin daily tools monitoring
router.get("/", (req, res) => {
  res.json({ ok: true, module: "login", status: "operational", timestamp: new Date().toISOString() });
});

export default router;
