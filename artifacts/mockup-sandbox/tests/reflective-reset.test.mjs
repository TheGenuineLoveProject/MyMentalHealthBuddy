import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";

const base = process.env.REFLECTIVE_PREVIEW_ORIGIN
  || `https://${process.env.REPLIT_DEV_DOMAIN}`;
const path = "/__mockup/preview/reflective-reset/ReflectiveReset";
let browser;
before(async () => {
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH
      || (existsSync("/repl/tools/bin/chromium") ? "/repl/tools/bin/chromium" : undefined),
  });
});
after(async () => { await browser?.close(); });

async function openPreview(options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 }, ...options,
  });
  const outgoing = [];
  await context.route("**/*", route => {
    const request = route.request();
    if (request.method() !== "GET") outgoing.push(request.method());
    // Test never permits third-party calls or state-changing requests.
    if (new URL(request.url()).origin !== new URL(base).origin
        || request.method() !== "GET") return route.abort();
    return route.continue();
  });
  const page = await context.newPage();
  await page.goto(base + path);
  await page.getByRole("heading", { level: 1 }).waitFor();
  return { context, page, outgoing };
}

async function counts(page) {
  return page.evaluate(async () => {
    const module = await import("/__mockup/src/components/mockups/reflective-reset/_shared/analytics.ts");
    return module.getPreviewEventCounts();
  });
}

test("educational claim limits, audience and crisis guidance are explicit", async () => {
  const { context, page } = await openPreview();
  try {
    const text = await page.locator("body").innerText();
    assert.match(text, /Reflective Reset Starter Kit/);
    assert.match(text, /educational/i);
    assert.match(text, /not therapy, diagnosis, treatment, or crisis care/i);
    assert.match(text, /no promise of healing/i);
    assert.match(text, /call or text 988/i);
    assert.match(text, /outside the U\.S\./i);
    assert.match(text, /local crisis or emergency services/i);
    assert.equal(await page.locator('a[href="tel:988"]').count(), 1);
    assert.equal(await page.locator('a[href="sms:988"]').count(), 1);
    assert.ok(await page.locator('a[href="https://www.mymentalhealthbuddy.com/privacy"]').count());
  } finally { await context.close(); }
});

test("only email and unchecked explicit consent; no completion without consent", async () => {
  const { context, page, outgoing } = await openPreview();
  try {
    const form = page.locator("form");
    assert.equal(await form.count(), 1);
    assert.equal(await form.locator("input").count(), 2);
    assert.equal(await form.locator("textarea,select").count(), 0);
    const email = form.locator('input[type="email"]');
    const consent = form.locator('input[type="checkbox"]');
    assert.equal(await consent.isChecked(), false);
    assert.equal(await consent.getAttribute("required"), "");
    assert.equal(await email.getAttribute("required"), "");
    await email.fill("reviewer@example.com");
    await form.locator('button[type="submit"]').click();
    assert.equal((await counts(page)).waitlist_completion, 0);
    await consent.check();
    await form.locator('button[type="submit"]').click();
    await page.getByText(/Preview complete/i).waitFor();
    assert.equal(await email.inputValue(), "");
    assert.equal(await consent.isChecked(), false);
    const events = await counts(page);
    assert.equal(events.waitlist_start, 1);
    assert.equal(events.waitlist_completion, 1);
    assert.equal(events.external_checkout_click, 0);
    assert.equal(JSON.stringify(events).includes("@"), false);
    assert.deepEqual(outgoing, []);
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
    assert.equal((await context.cookies()).length, 0);
  } finally { await context.close(); }
});

test("payment stays disabled; all owner launch gates remain visible", async () => {
  const { context, page } = await openPreview();
  try {
    const disabled = page.locator("button[disabled]");
    assert.ok(await disabled.count() >= 1);
    assert.equal(await page.locator('a[href*="stripe.com"],a[href*="checkout"]').count(), 0);
    const text = await page.locator("body").innerText();
    for (const gate of [/secret rotation/i, /session invalidation/i, /legal review/i,
      /delivery testing/i, /explicit human approval/i]) assert.match(text, gate);
    assert.match(text, /\$19/);
    assert.match(text, /refund/i);
    assert.equal((await counts(page)).external_checkout_click, 0);
  } finally { await context.close(); }
});

test("SEO metadata discourages indexing and zoom remains enabled", async () => {
  const { context, page } = await openPreview();
  try {
    assert.match(await page.title(), /Reflective Reset Starter Kit/);
    assert.match(await page.locator('meta[name="description"]').getAttribute("content"), /educational reflection workbook/i);
    assert.match(await page.locator('meta[name="robots"]').getAttribute("content"), /noindex/);
    assert.doesNotMatch(await page.locator('meta[name="viewport"]').getAttribute("content"), /maximum-scale|user-scalable=no/);
  } finally { await context.close(); }
});

test("mobile has no horizontal overflow; keyboard skip link and reduced motion", async () => {
  const { context, page } = await openPreview({
    viewport: { width: 375, height: 812 }, reducedMotion: "reduce",
  });
  try {
    assert.equal(await page.evaluate(() =>
      document.documentElement.scrollWidth <= window.innerWidth), true);
    await page.keyboard.press("Tab");
    assert.match(await page.locator(":focus").innerText(), /skip/i);
    await page.keyboard.press("Enter");
    assert.ok(await page.locator("main").count());
    const css = await readFile(new URL("../src/components/mockups/reflective-reset/_group.css", import.meta.url), "utf8");
    assert.match(css, /prefers-reduced-motion/);
    assert.match(css, /focus-visible/);
    // Price view is exposure-based rather than being counted on every page load.
    assert.equal((await counts(page)).pricing_view, 0);
    await page.locator('button[disabled]').first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);
    assert.equal((await counts(page)).pricing_view, 1);
  } finally { await context.close(); }
});

test("analytics rejects arbitrary data and disabled checkout events", async () => {
  const { context, page } = await openPreview();
  try {
    const result = await page.evaluate(async () => {
      const module = await import("/__mockup/src/components/mockups/reflective-reset/_shared/analytics.ts");
      return [
        module.trackPreviewEvent("reviewer@example.com"),
        module.trackPreviewEvent({ email: "reviewer@example.com", note: "private" }),
        module.trackPreviewEvent("external_checkout_click"),
      ];
    });
    assert.deepEqual(result, [false, false, false]);
  } finally { await context.close(); }
});
