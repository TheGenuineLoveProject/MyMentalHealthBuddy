import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { injectCrawlerMeta, isPrivatePath, metaForPath } from "../server/seo/crawlerMeta.mjs";
import { learnAndBookPaths, publicOrigin } from "../server/seo/learnMeta.mjs";

const escapeHtml = (value) => String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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
    assert.match(html, new RegExp(`<title>${escapeRegExp(escapeHtml(meta.title))}</title>`));
    assert.match(html, /property="og:title"/);
    assert.match(html, /name="twitter:title"/);
    const origin = publicOrigin();
    assert.equal(origin, "https://www.mymentalhealthbuddy.com");
    assert.match(html, new RegExp(`rel="canonical" href="${origin}${path}"`));
    assert.match(html, /"@type":"Organization"/);
    assert.match(html, /"name":"MyMentalHealthBuddy"/);
    assert.doesNotMatch(html, /The Genuine Love Project/);
    assert.match(html, /"@type":"WebSite"/);
    assert.match(html, /data-crawler-summary/);
  }
});

test("every learn slug and /books has a unique title and a self canonical", () => {
  const paths = learnAndBookPaths();
  assert.ok(paths.length >= 50, `expected the learn catalog, got ${paths.length}`);
  assert.equal(paths.includes("/books"), true);
  assert.equal(paths.includes("/learn/library"), true);
  assert.equal(paths.includes("/learn/downloads"), true);
  const titles = new Set();
  const origin = publicOrigin();
  for (const path of paths) {
    const html = injectCrawlerMeta(shell, path);
    const meta = metaForPath(path);
    assert.equal(titles.has(meta.title), false, meta.title);
    titles.add(meta.title);
    assert.notEqual(meta.title, "MyMentalHealthBuddy | AI wellness companion");
    assert.ok(meta.description && meta.description.length > 40, path);
    assert.equal(meta.canonical, `${origin}${path}`);
    assert.match(html, new RegExp(`<title>${escapeRegExp(escapeHtml(meta.title))}</title>`));
    assert.match(html, new RegExp(`rel="canonical" href="${origin}${path}"`));
    assert.match(html, /property="og:title"/);
    assert.match(html, /property="og:description"/);
    assert.match(html, new RegExp(`property="og:url" content="${origin}${path}"`));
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
  assert.equal(sitemap.includes("https://www.mymentalhealthbuddy.com/"), true);
  assert.equal(sitemap.includes("https://mymentalhealthbuddy.com/"), false);
});

test("home and pricing include business facts in the initial HTML for every user agent", () => {
  const indexHtml = readFileSync(new URL("../client/index.html", import.meta.url), "utf8");
  assert.match(indexHtml, /<noscript data-business-info>/);
  assert.match(indexHtml, /href="\/business-info\.css"/);
  const fallback = indexHtml.match(/<noscript data-business-info>[\s\S]*?<\/noscript>/);
  assert.ok(fallback);
  assert.doesNotMatch(fallback[0], /<script/);
  assert.doesNotMatch(fallback[0], /style=/);
  assert.match(fallback[0], /Aaliyah Draws Art LLC/);

  for (const path of ["/", "/pricing"]) {
    const html = injectCrawlerMeta(shell, path);
    const root = html.match(/<div id="root">([\s\S]*?)<\/div>/);
    assert.ok(root, path);
    assert.match(root[1], /data-business-info/);
    assert.match(root[1], /MyMentalHealthBuddy, operated by Aaliyah Draws Art LLC\./);
    assert.match(root[1], /Free costs \$0\./);
    assert.match(root[1], /\$12\.99\/month, or \$79\.99\/year/);
    assert.match(root[1], /7-day free trial/);
    assert.match(root[1], /A card is required to start the free trial/);
    assert.match(root[1], /If you cancel, paid access continues until the end of the current paid period/);
    assert.match(root[1], /cancel online anytime in Account &gt; Billing/);
    assert.doesNotMatch(root[1], /<h1[\s>]/);
    assert.match(root[1], /Elite: \$29\.99\/month, coming soon/);
    assert.match(root[1], /30-day money-back guarantee/);
    assert.match(root[1], /href="\/terms"/);
    assert.match(root[1], /href="\/privacy"/);
    assert.match(root[1], /href="\/refund"/);
    assert.match(root[1], /positivetalkspace@gmail\.com/);
    assert.match(root[1], /not therapy, medical care, or crisis support/);
    assert.match(root[1], /call or text 988/);
    assert.match(html, /<noscript data-business-info>/);
    assert.doesNotMatch(html, /<div id="root"><\/div>/);
  }

  const other = injectCrawlerMeta(shell, "/glossary");
  assert.match(other, /<div id="root"><\/div>/);
  assert.doesNotMatch(other, /data-business-info/);

  const pageHtml = readFileSync(new URL("../client/index.html", import.meta.url), "utf8");
  for (const path of ["/", "/pricing"]) {
    const html = injectCrawlerMeta(pageHtml, path);
    const h1s = html.match(/<h1[\s>]/g) || [];
    assert.equal(h1s.length, 1, `${path} h1 count ${h1s.length}`);
    assert.match(html, /class="crisis-fallback"/);
    assert.match(html, /href="tel:988"/);
    assert.match(html, /If you are in crisis right now/);
    assert.doesNotMatch(html, /#root:not\(:empty\) ~ \.crisis-fallback/);
    const rootOpen = html.indexOf('<div id="root">');
    const fallbackAt = html.indexOf('class="crisis-fallback"');
    assert.ok(rootOpen >= 0 && fallbackAt > rootOpen, "crisis fallback stays outside #root");
  }
});

test("homepage, learn, and books share the www canonical host", () => {
  const origin = publicOrigin();
  assert.equal(origin, "https://www.mymentalhealthbuddy.com");
  for (const path of ["/", "/learn", "/books"]) {
    const html = injectCrawlerMeta(shell, path);
    const canonicalPath = path === "/" ? "/" : path;
    assert.match(html, new RegExp(`rel="canonical" href="${origin}${canonicalPath}"`));
    assert.match(html, new RegExp(`property="og:url" content="${origin}${canonicalPath}"`));
    assert.match(html, /property="og:image" content="https:\/\/www\.mymentalhealthbuddy\.com\/brand\/og-image\.png"/);
  }
  const cbt = metaForPath("/learn/library/cbt");
  assert.match(cbt.description, /Cognitive Behavioral Therapy \(CBT\)|CBT/);
});
