import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { injectCrawlerMeta, isPrivatePath, metaForPath } from "../server/seo/crawlerMeta.mjs";

const shell = `<!doctype html><html><head>
<title>Home</title>
<meta name="description" content="Home description" />
<meta name="robots" content="index, follow" />
<meta property="og:title" content="Home" />
<meta property="og:description" content="Home description" />
<meta property="og:url" content="https://mymentalhealthbuddy.com" />
<meta property="og:image" content="https://mymentalhealthbuddy.com/brand/og-image.png" />
<meta name="twitter:title" content="Home" />
<meta name="twitter:description" content="Home description" />
<meta name="twitter:image" content="https://mymentalhealthbuddy.com/brand/og-image.png" />
<link rel="canonical" href="https://mymentalhealthbuddy.com/" />
</head><body><div id="root"></div></body></html>`;

test("crawler meta covers glossary, signup, and library pages", () => {
  for (const path of ["/glossary", "/wellness-glossary", "/healing-library", "/library", "/learn/library", "/learn/library/cbt"]) {
    const html = injectCrawlerMeta(shell, path);
    const meta = metaForPath(path);
    assert.match(html, new RegExp(`<title>${meta.title.replace(/[|]/g, "\\|")}</title>`));
    assert.match(html, /property="og:title"/);
    assert.match(html, /name="twitter:title"/);
    assert.match(html, new RegExp(`rel="canonical" href="https://mymentalhealthbuddy.com${path}"`));
    assert.match(html, /"@type":"Organization"/);
    assert.match(html, /"name":"MyMentalHealthBuddy"/);
    assert.doesNotMatch(html, /The Genuine Love Project/);
    assert.match(html, /"@type":"WebSite"/);
    assert.match(html, /data-crawler-summary/);
  }
});

test("FAQ pages include FAQPage JSON-LD", () => {
  const html = injectCrawlerMeta(shell, "/faq");
  assert.match(html, /"@type":"FAQPage"/);
});

test("account, admin, and checkout stay out of the sitemap and robots allow list", () => {
  const sitemap = readFileSync(new URL("../client/public/sitemap.xml", import.meta.url), "utf8");
  const robots = readFileSync(new URL("../client/public/robots.txt", import.meta.url), "utf8");
  for (const path of ["/account", "/admin", "/checkout", "/dashboard"]) {
    assert.equal(sitemap.includes(`mymentalhealthbuddy.com${path}`), false);
    assert.match(robots, new RegExp(`Disallow: ${path}`));
    assert.equal(isPrivatePath(path), true);
  }
  assert.equal(sitemap.includes("/signup"), false);
  assert.match(robots, /Disallow: \/journal/);
  assert.match(robots, /Disallow: \/mood/);
  assert.match(robots, /Disallow: \/chat/);
  assert.equal(metaForPath("/mood").robots, "noindex, nofollow");
  assert.equal(metaForPath("/chat").robots, "noindex, nofollow");
  assert.match(robots, /Disallow: \/login/);
  assert.match(robots, /Disallow: \/signup/);
  assert.match(robots, /Disallow: \/reset/);
  assert.match(robots, /Disallow: \/verify/);
  assert.equal(metaForPath("/journal").robots, "noindex, nofollow");
  assert.equal(metaForPath("/login").robots, "noindex, nofollow");
  assert.equal(metaForPath("/disclaimer").description, "Learn what MyMentalHealthBuddy's AI wellness companion can and cannot do, when to seek professional care, and where to get urgent help in the US.");
  assert.equal(sitemap.includes("/glossary"), true);
  assert.equal(sitemap.includes("/wellness-glossary"), true);
});
