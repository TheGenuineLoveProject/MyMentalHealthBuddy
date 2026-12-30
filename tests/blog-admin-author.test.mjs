import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { publicAuthorName } from "../server/blog/publicAuthor.mjs";
import { BlogAuthorError, resolveBlogAuthorId } from "../server/blog/systemAuthor.mjs";

const ADMIN_TOKEN = "ci-only-blog-admin-token";

async function waitForHealth(base, child) {
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error("server exited before health check");
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return;
    } catch {
      // still starting
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("server did not become healthy");
}

function cookieHeader(res) {
  const raw = res.headers.getSetCookie?.() || [];
  return raw.map((item) => item.split(";")[0]).join("; ");
}

test("token-admin sessions have no user id, and a missing author returns 400", async () => {
  await assert.rejects(
    () => resolveBlogAuthorId(undefined, {
      env: {},
      query: async () => ({ rows: [] }),
    }),
    (err) => err instanceof BlogAuthorError && err.status === 400 && /BLOG_SYSTEM_AUTHOR_ID|admin user/.test(err.message),
  );

  const fallback = await resolveBlogAuthorId(undefined, {
    env: {},
    query: async (text) => {
      if (text.includes("role = 'admin'")) return { rows: [{ id: "11111111-1111-4111-8111-111111111111" }] };
      return { rows: [] };
    },
  });
  assert.equal(fallback, "11111111-1111-4111-8111-111111111111");
});

test("public bylines for admin authors do not expose a name or email", () => {
  assert.equal(publicAuthorName({ authorName: "admin@example.com", authorRole: "admin" }), "MyMentalHealthBuddy");
  assert.equal(publicAuthorName({ authorName: "A Person", authorRole: "admin" }), "MyMentalHealthBuddy");
  assert.equal(publicAuthorName({ authorName: "reader@example.com", authorRole: "user" }), "MyMentalHealthBuddy");
  assert.doesNotMatch(publicAuthorName({ authorName: "admin@example.com", authorRole: "admin" }), /@/);
});

test("token-admin draft create uses the author fallback", async (t) => {
  if (!process.env.DATABASE_URL) {
    t.skip("DATABASE_URL is required");
    return;
  }
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === "false" ? false : undefined,
  });
  const adminId = randomUUID();
  const email = `blog-admin-${adminId}@example.test`;
  const port = 5198;
  const child = spawn(process.execPath, ["server/app.mjs"], {
    cwd: new URL("..", import.meta.url),
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: "test",
      DATABASE_SSL: "false",
      ADMIN_TOKEN,
      JWT_SECRET: process.env.JWT_SECRET || "ci-only-nonproduction-jwt-secret-1234567890",
      SESSION_SECRET: process.env.SESSION_SECRET || "ci-only-nonproduction-session-secret-1234567890",
      REPL_ID: process.env.REPL_ID || "ci-only-nonproduction-repl-id",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const base = `http://127.0.0.1:${port}`;
  let slug = "";
  try {
    await pool.query(
      `INSERT INTO users (id, email, name, role, created_at) VALUES ($1, $2, $3, 'admin', NOW() - interval '20 years')`,
      [adminId, email, email],
    );
    await waitForHealth(base, child);

    const csrfRes = await fetch(`${base}/api/session-boundary/csrf-token`);
    const csrfBody = await csrfRes.json();
    const cookie = cookieHeader(csrfRes);
    assert.equal(csrfRes.status, 200);
    assert.equal(typeof csrfBody.csrfToken, "string");

    const exchange = await fetch(`${base}/api/admin/verify-token`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: ADMIN_TOKEN }),
    });
    const exchangeBody = await exchange.json();
    assert.equal(exchange.status, 200, JSON.stringify(exchangeBody));
    const session = exchangeBody.sessionToken;
    assert.equal(typeof session, "string");

    const listed = await fetch(`${base}/api/blog/admin`, {
      headers: { "x-admin-session": session },
    });
    assert.equal(listed.status, 200, await listed.text());

    const created = await fetch(`${base}/api/blog/admin/create`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-admin-session": session,
        cookie,
        "x-csrf-token": csrfBody.csrfToken,
      },
      body: JSON.stringify({
        title: "A quiet note for readers",
        content: "This draft is for education only and is not emergency support. If you need help now, call or text 988.",
        excerpt: "A short educational note.",
      }),
    });
    const createdText = await created.text();
    assert.equal(created.status, 200, createdText);
    const createdBody = JSON.parse(createdText);
    const post = createdBody.data || createdBody;
    assert.equal(post.authorId, adminId);
    slug = post.slug;

    await pool.query(
      `UPDATE blog_posts SET status = 'published', visibility = 'public', published_at = NOW() WHERE id = $1`,
      [post.id],
    );
    const publicPost = await fetch(`${base}/api/blog/${slug}`);
    const publicText = await publicPost.text();
    assert.equal(publicPost.status, 200, publicText);
    const publicBody = JSON.parse(publicText);
    const authorName = publicBody.data?.authorName || publicBody.authorName;
    assert.equal(authorName, "MyMentalHealthBuddy");
    assert.doesNotMatch(publicText, new RegExp(email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  } finally {
    if (slug) await pool.query(`DELETE FROM blog_posts WHERE slug = $1`, [slug]).catch(() => {});
    await pool.query(`DELETE FROM users WHERE id = $1`, [adminId]).catch(() => {});
    await pool.end();
    child.kill("SIGTERM");
  }
});
