const memory = new Map();

export async function recordCrisisReferral(kind = "chat") {
  const day = new Date().toISOString().slice(0, 10);
  const key = `${day}:${kind}`;
  memory.set(key, (memory.get(key) || 0) + 1);
  try {
    const { sql } = await import("drizzle-orm");
    const { db } = await import("./db/client.mjs");
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS crisis_referral_counts (
        day date NOT NULL,
        kind varchar(40) NOT NULL,
        total integer NOT NULL DEFAULT 0,
        PRIMARY KEY (day, kind)
      )
    `);
    await db.execute(sql`
      INSERT INTO crisis_referral_counts (day, kind, total)
      VALUES (${day}, ${kind}, 1)
      ON CONFLICT (day, kind) DO UPDATE SET total = crisis_referral_counts.total + 1
    `);
  } catch {
    // Counts must never block a crisis reply.
  }
}

export function crisisReferralMemoryCounts() {
  return Object.fromEntries(memory);
}
