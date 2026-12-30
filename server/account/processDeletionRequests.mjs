import { deleteUserAccount } from "./deleteUserAccount.mjs";
import { sendTransactionalEmail } from "../services/email.mjs";
import { logger } from "../utils/logger.mjs";

async function sendAccountDeletionConfirmation(toEmail, userName) {
  return sendTransactionalEmail({
    to: toEmail,
    subject: "Your MyMentalHealthBuddy account has been deleted",
    html: `<p>Hello ${userName || "there"},</p><p>Your MyMentalHealthBuddy account and the personal information tied to it have been deleted.</p>`,
  });
}

const GRACE_DAYS = Number(process.env.ACCOUNT_DELETION_GRACE_DAYS || 7);
const MAX_DAYS = 30;

export async function ensureDeletionRequestStatus(pool) {
  await pool.query(`ALTER TABLE account_deletion_requests DROP CONSTRAINT IF EXISTS account_deletion_requests_status_check`);
  await pool.query(`ALTER TABLE account_deletion_requests ADD CONSTRAINT account_deletion_requests_status_check CHECK (status IN ('received', 'cancelled', 'completed'))`);
}

export async function processDueDeletionRequests(pool, { now = new Date(), deleteAccount = deleteUserAccount, sendEmail = sendAccountDeletionConfirmation } = {}) {
  await ensureDeletionRequestStatus(pool);
  const due = await pool.query(
    `SELECT r.id, r.user_id, u.email, u.name
     FROM account_deletion_requests r
     JOIN users u ON u.id = r.user_id
     WHERE r.status = 'received'
       AND r.created_at <= $1::timestamptz - ($2 || ' days')::interval
     ORDER BY r.created_at ASC
     LIMIT 50`,
    [now.toISOString(), String(Math.min(GRACE_DAYS, MAX_DAYS))],
  );

  const results = [];
  for (const row of due.rows) {
    const deleted = await deleteAccount(row.user_id);
    await pool.query(
      `UPDATE account_deletion_requests
       SET status = 'completed', updated_at = clock_timestamp()
       WHERE id = $1`,
      [row.id],
    );
    if (row.email) {
      await sendEmail(row.email, row.name || "there").catch((error) => {
        logger.warn("Account deletion confirmation email failed", { error: error?.message || error });
      });
    }
    logger.info("Account deletion request completed", { requestId: row.id, deleted: deleted?.deleted === true });
    results.push({ id: row.id, userId: row.user_id, deleted: deleted?.deleted === true });
  }
  return results;
}
