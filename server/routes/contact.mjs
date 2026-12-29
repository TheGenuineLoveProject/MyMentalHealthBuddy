import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { desc } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/client.mjs';
import { contactMessages } from '../db/schema.mjs';
import { notifyContact } from '../utils/email.mjs';
import { logger } from '../utils/logger.mjs';

const router = Router();
const limit = rateLimit({
  windowMs: 15 * 60 * 1000, max: 5, standardHeaders: true, legacyHeaders: false,
  message: { ok: false, message: 'Too many messages. Please try again in 15 minutes.' },
});
const contactSchema = z.object({
  name: z.string().trim().min(1).max(100).regex(/^[^\r\n\0]+$/),
  email: z.string().trim().max(254).email(),
  subject: z.string().trim().max(200).regex(/^[^\r\n\0]*$/).optional(),
  message: z.string().max(5000).refine(s => s.trim().length > 0 && !s.includes('\0')),
});

router.post('/', limit, async (req, res) => {
  const input = contactSchema.safeParse(req.body);
  if (!input.success) {
    return res.status(400).json({ ok: false, message: 'Check your name, email and message and try again.' });
  }
  const { name, email, subject, message } = input.data;
  // Preserve the optional subject sent by older forms in the five-column record.
  const entry = { name, email, message: subject ? `Subject: ${subject}\n\n${message}` : message };
  try {
    const [saved] = await db.insert(contactMessages).values(entry).returning({ id: contactMessages.id });
    if (!saved?.id) throw new Error('No insert confirmation');
  } catch {
    logger.error('[Contact] Database save not confirmed');
    return res.status(503).json({ ok: false, message: 'Could not confirm your message was saved. Please try again.' });
  }
  // Provider latency or failure must not make a committed submission look unsaved.
  res.status(201).json({ ok: true, saved: true });
  void notifyContact(entry).catch(() => logger.warn('[Contact] Message saved; email notification failed'));
});

// Mounted inside the verified /api/admin namespace, not on the public router.
export async function listContactMessages(req, res) {
  res.set('Cache-Control', 'private, no-store');
  if (!req.administratorSessionVerified || req.user?.role !== 'admin') return res.sendStatus(403);
  const page = z.coerce.number().int().min(1).max(1000000).safeParse(req.query.page ?? 1);
  if (!page.success) return res.status(400).json({ ok: false });
  const size = 25;
  try {
    const rows = await db.select().from(contactMessages)
      .orderBy(desc(contactMessages.createdAt), desc(contactMessages.id))
      .limit(size + 1).offset((page.data - 1) * size);
    return res.json({ ok: true, messages: rows.slice(0, size), hasMore: rows.length > size });
  } catch {
    logger.error('[Contact] Inbox read failed');
    return res.status(503).json({ ok: false, message: 'Unable to load messages.' });
  }
}

router.get('/', (_req, res) => {
  res.json({ ok: true, module: 'contact', status: 'operational', timestamp: new Date().toISOString() });
});

export default router;
