#!/usr/bin/env node
/**
 * Insert the approved blog articles as drafts.
 * Idempotent: a slug that already exists is left unchanged.
 * Never publishes.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { validatePublishingContent } from "../shared/publishingRules.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DRAFT_DIR = join(ROOT, "scripts/content/blog-drafts");

export const BLOG_DRAFTS = [
  {
    slug: "cbt-thought-record-step-by-step",
    draftFile: "cbt-thought-record-step-by-step.blog-draft.json",
    contentFile: "cbt-thought-record-step-by-step.blog-content.md",
  },
  {
    slug: "dbt-tipp-skills-distress-tolerance",
    draftFile: "dbt-tipp-skills-distress-tolerance.blog-draft.json",
    contentFile: "dbt-tipp-skills-distress-tolerance.blog-content.md",
  },
  {
    slug: "box-breathing-how-to-and-research",
    draftFile: "box-breathing-how-to-and-research.blog-draft.json",
    contentFile: "box-breathing-how-to-and-research.blog-content.md",
  },
  {
    slug: "self-compassion-when-you-mess-up",
    draftFile: "self-compassion-when-you-mess-up.blog-draft.json",
    contentFile: "self-compassion-when-you-mess-up.blog-content.md",
  },
];

export function rendererSafeBody(markdown) {
  return String(markdown || "").replace(/^# .+\n+/, "").trim() + "\n";
}

export function loadBlogDraft(spec, dir = DRAFT_DIR) {
  const draft = JSON.parse(readFileSync(join(dir, spec.draftFile), "utf8"));
  const content = rendererSafeBody(readFileSync(join(dir, spec.contentFile), "utf8"));
  const check = validatePublishingContent(draft.title, draft.excerpt, content);
  if (!check.valid) {
    throw new Error(`${spec.slug} failed publishing rules: ${check.errors.join("; ")}`);
  }
  return {
    slug: spec.slug,
    title: draft.title,
    excerpt: draft.excerpt,
    tags: draft.tags || "",
    contentType: draft.contentType || "blog_post",
    featuredImage: draft.featuredImage || null,
    content,
    status: "draft",
    visibility: "draft",
  };
}

export function loadAllBlogDrafts(dir = DRAFT_DIR) {
  return BLOG_DRAFTS.map((spec) => loadBlogDraft(spec, dir));
}

function readingTimeMinutes(content) {
  const words = String(content || "").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

export async function seedBlogDrafts({ query, authorId }) {
  if (!authorId) throw new Error("An author id is required to seed blog drafts.");
  const results = [];
  for (const draft of loadAllBlogDrafts()) {
    const existing = await query("SELECT id, slug, status FROM blog_posts WHERE slug = $1 LIMIT 1", [draft.slug]);
    if (existing.rows.length) {
      results.push({ slug: draft.slug, action: "skipped", status: existing.rows[0].status });
      continue;
    }
    const inserted = await query(
      `INSERT INTO blog_posts
        (id, title, slug, content, excerpt, author_id, status, content_type, visibility, reading_time_minutes, tags, featured_image, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,'draft',$7,'draft',$8,$9,$10, NOW(), NOW())
       RETURNING id, slug, status`,
      [
        randomUUID(),
        draft.title,
        draft.slug,
        draft.content,
        draft.excerpt,
        authorId,
        draft.contentType,
        readingTimeMinutes(draft.content),
        draft.tags,
        draft.featuredImage,
      ],
    );
    results.push({ slug: inserted.rows[0].slug, action: "inserted", status: inserted.rows[0].status });
  }
  return results;
}

async function resolveAuthorId(query) {
  if (process.env.BLOG_SEED_AUTHOR_ID) return process.env.BLOG_SEED_AUTHOR_ID;
  const admin = await query("SELECT id FROM users WHERE role = 'admin' ORDER BY created_at ASC LIMIT 1");
  if (admin.rows[0]?.id) return admin.rows[0].id;
  throw new Error("No admin user found. Set BLOG_SEED_AUTHOR_ID to an existing user id.");
}

async function main() {
  const { pool } = await import("../server/db/connection.mjs");
  const query = (text, params) => pool.query(text, params);
  try {
    const authorId = await resolveAuthorId(query);
    const results = await seedBlogDrafts({ query, authorId });
    for (const row of results) {
      console.log(`${row.action} ${row.slug} status=${row.status}`);
    }
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err?.message || err);
    process.exit(1);
  });
}
