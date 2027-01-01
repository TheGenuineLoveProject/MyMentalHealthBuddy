import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { validatePublishingContent } from "../shared/publishingRules.mjs";
import { slugForExistingPost } from "../server/blog/slug.mjs";
import { appendPublishedBlogUrls } from "../server/blog/sitemapPosts.mjs";
import { loadAllBlogDrafts, seedBlogDrafts } from "../scripts/seed-blog-drafts.mjs";

test("all blog draft bodies pass the publishing rules unchanged", () => {
  for (const draft of loadAllBlogDrafts()) {
    const result = validatePublishingContent(draft.title, draft.excerpt, draft.content);
    assert.equal(result.valid, true, `${draft.slug}: ${result.errors.join("; ")}`);
    assert.deepEqual(result.errors, []);
    assert.equal(draft.status, "draft");
    assert.doesNotMatch(draft.content, /^# /);
    // Generated slugs end in a "-" + base36 timestamp suffix; fixed slugs must not.
    assert.doesNotMatch(draft.slug, /-(?=[0-9a-z]*\d)[0-9a-z]{8,}$/);
  }
  assert.deepEqual(loadAllBlogDrafts().map((draft) => draft.slug), [
    "cbt-thought-record-step-by-step",
    "dbt-tipp-skills-distress-tolerance",
    "box-breathing-how-to-and-research",
    "self-compassion-when-you-mess-up",
  ]);
});

test("a title edit keeps an existing slug and generates one only when the slug is empty", () => {
  assert.equal(
    slugForExistingPost("cbt-thought-record-step-by-step", "A new title"),
    "cbt-thought-record-step-by-step",
  );
  const generated = slugForExistingPost("", "A new title");
  assert.match(generated, /^a-new-title-[a-z0-9]+$/);
  const source = readFileSync(new URL("../server/routes/blog.mjs", import.meta.url), "utf8");
  assert.match(source, /slugForExistingPost\(post\.slug/);
  assert.match(source, /slugForExistingPost\(existing\[0\]\.slug/);
  assert.doesNotMatch(source, /updateValues\.slug = generateSlug/);
});

test("the sitemap lists /blog and published posts, and never drafts", () => {
  const sitemap = readFileSync(new URL("../client/public/sitemap.xml", import.meta.url), "utf8");
  assert.match(sitemap, /https:\/\/www\.mymentalhealthbuddy\.com\/blog</);
  assert.doesNotMatch(sitemap, /cbt-thought-record-step-by-step/);
  assert.doesNotMatch(sitemap, /dbt-tipp-skills-distress-tolerance/);
  const xml = appendPublishedBlogUrls(sitemap, [
    { slug: "gentle-daily-practice", status: "published", visibility: "public", updatedAt: "2026-12-01" },
    { slug: "cbt-thought-record-step-by-step", status: "draft", visibility: "draft" },
  ]);
  assert.match(xml, /\/blog\/gentle-daily-practice/);
  assert.doesNotMatch(xml, /cbt-thought-record-step-by-step/);
});

test("seed-blog-drafts inserts drafts once and skips existing slugs", async (t) => {
  if (!process.env.DATABASE_URL) {
    t.skip("DATABASE_URL is required");
    return;
  }
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === "false" ? false : undefined,
  });
  const query = (text, params) => pool.query(text, params);
  const authorId = randomUUID();
  const email = `blog-seed-${authorId}@example.test`;
  try {
    await query(
      `INSERT INTO users (id, email, name, role) VALUES ($1, $2, 'Blog Seed', 'admin')`,
      [authorId, email],
    );
    await query(`DELETE FROM blog_posts WHERE slug = ANY($1::text[])`, [[
      "cbt-thought-record-step-by-step",
      "dbt-tipp-skills-distress-tolerance",
      "box-breathing-how-to-and-research",
      "self-compassion-when-you-mess-up",
    ]]);
    const first = await seedBlogDrafts({ query, authorId });
    assert.deepEqual(first.map((row) => row.action), ["inserted", "inserted", "inserted", "inserted"]);
    assert.deepEqual(first.map((row) => row.status), ["draft", "draft", "draft", "draft"]);
    const second = await seedBlogDrafts({ query, authorId });
    assert.deepEqual(second.map((row) => row.action), ["skipped", "skipped", "skipped", "skipped"]);
    const rows = await query(
      `SELECT slug, status, visibility FROM blog_posts WHERE slug = ANY($1::text[]) ORDER BY slug`,
      [["cbt-thought-record-step-by-step", "dbt-tipp-skills-distress-tolerance", "box-breathing-how-to-and-research", "self-compassion-when-you-mess-up"]],
    );
    assert.equal(rows.rows.length, 4);
    for (const row of rows.rows) {
      assert.equal(row.status, "draft");
      assert.notEqual(row.status, "published");
    }
  } finally {
    await query(`DELETE FROM blog_posts WHERE slug = ANY($1::text[])`, [[
      "cbt-thought-record-step-by-step",
      "dbt-tipp-skills-distress-tolerance",
      "box-breathing-how-to-and-research",
      "self-compassion-when-you-mess-up",
    ]]).catch(() => {});
    await query(`DELETE FROM users WHERE id = $1`, [authorId]).catch(() => {});
    await pool.end();
  }
});
