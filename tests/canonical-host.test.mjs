import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canonicalRedirect, rewritePublicHost, siteOrigin } from "../server/canonicalHost.mjs";

test("canonical redirect stays off when CANONICAL_HOST is unset", () => {
  assert.equal(siteOrigin({}), "https://mymentalhealthbuddy.com");
  assert.equal(canonicalRedirect({ headers: { host: "mymentalhealthbuddy.com" }, path: "/pricing", originalUrl: "/pricing?plan=pro" }, {}), null);
});

test("apex redirects to the canonical host and keeps path and query", () => {
  const env = { CANONICAL_HOST: "www.mymentalhealthbuddy.com" };
  assert.equal(
    canonicalRedirect({ headers: { host: "mymentalhealthbuddy.com" }, path: "/pricing", originalUrl: "/pricing?plan=pro&interval=yearly" }, env),
    "https://www.mymentalhealthbuddy.com/pricing?plan=pro&interval=yearly",
  );
  assert.equal(canonicalRedirect({ headers: { host: "www.mymentalhealthbuddy.com" }, path: "/", originalUrl: "/" }, env), null);
});

test("health checks and the Stripe webhook are not redirected", () => {
  const env = { CANONICAL_HOST: "www.mymentalhealthbuddy.com" };
  for (const path of ["/api/health", "/api/health/ready", "/healthz", "/readyz", "/api/webhooks/stripe"]) {
    assert.equal(canonicalRedirect({ headers: { host: "mymentalhealthbuddy.com" }, path, originalUrl: path }, env), null);
  }
});

test("free AI limit copy says 3 per day", () => {
  const pricing = readFileSync(new URL("../client/src/pages/Pricing.jsx", import.meta.url), "utf8");
  const faq = readFileSync(new URL("../client/src/sections/PricingFAQ.jsx", import.meta.url), "utf8");
  assert.match(pricing, /3 free messages per day/);
  assert.match(faq, /3 free messages per day/);
  assert.doesNotMatch(pricing, /5 per day/);
  assert.doesNotMatch(faq, /5 per day/);
});

test("sitemap and canonical URLs follow the canonical host", () => {
  const env = { CANONICAL_HOST: "www.mymentalhealthbuddy.com" };
  assert.equal(siteOrigin(env), "https://www.mymentalhealthbuddy.com");
  assert.match(rewritePublicHost("<loc>https://mymentalhealthbuddy.com/pricing</loc>", env), /https:\/\/www\.mymentalhealthbuddy\.com\/pricing/);
});
