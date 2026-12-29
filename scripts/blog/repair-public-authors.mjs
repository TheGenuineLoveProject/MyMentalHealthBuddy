#!/usr/bin/env node
/**
 * Optional production repair for placeholder blog authors.
 * Dry-run by default. Pass --apply to write.
 *
 * Does not print secrets. Requires DATABASE_URL.
 */
import { db } from "../../server/db/connection.mjs";
import { sql } from "drizzle-orm";

const APPLY = process.argv.includes("--apply");

const SLUG_AUTHORS = {
  "privacy-safety-commitments": "MyMentalHealthBuddy Team",
  "gentle-daily-practice": "MyMentalHealthBuddy Team",
  "why-this-exists": "Maria Landa",
  "how-to-use-this-platform-gently": "MyMentalHealthBuddy Team",
  "welcome-to-genuine-love": "Maria Landa",
  "breathing-exercises-for-anxiety": "MyMentalHealthBuddy Team",
  "power-of-daily-gratitude": "MyMentalHealthBuddy Team",
  "mindful-mornings-intention": "MyMentalHealthBuddy Team",
  "understanding-self-care-beyond-bubble-baths": "MyMentalHealthBuddy Team",
};

async function main() {
  const rows = await db.execute(sql`
    SELECT p.slug, p.title, u.id AS author_id, u.name AS author_name
    FROM blog_posts p
    LEFT JOIN users u ON u.id = p.author_id
    WHERE p.status = 'published'
    ORDER BY p.published_at DESC
  `);
  const posts = rows.rows || rows;
  console.log(JSON.stringify({ apply: APPLY, count: posts.length, posts }, null, 2));

  if (!APPLY) {
    console.log("Dry run only. Re-run with --apply to rename placeholder author accounts.");
    return;
  }

  await db.execute(sql`
    UPDATE users
    SET name = 'MyMentalHealthBuddy Team', updated_at = NOW()
    WHERE id = '00000000-0000-0000-0000-000000000001'
      AND LOWER(name) IN ('test fixture user', 'test user')
  `);
  await db.execute(sql`
    UPDATE users
    SET name = 'MyMentalHealthBuddy Team', updated_at = NOW()
    WHERE id = '2075687d-08f5-4eef-aa9a-b0a5fca80dc9'
      AND LOWER(name) IN ('test fixture user', 'test user')
  `);
  console.log("Placeholder author accounts renamed where they still used fixture names.");
  console.log("Public API responses also map slugs to:", SLUG_AUTHORS);
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
