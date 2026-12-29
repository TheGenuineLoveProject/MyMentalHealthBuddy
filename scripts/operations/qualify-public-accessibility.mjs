// Only static built output, never the configured application or its services.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import { chromium } from "playwright";
import { assertAccessibilityEvidence } from "./assert-accessibility-evidence.mjs";
const root = process.argv[2];
assert.ok(root?.startsWith("/tmp/mmhb-operations-"));
const app = express();
app.use("/api", (_req, res) => res.status(503).json({ error: "Isolated qualification: integrations disabled" }));
app.use(express.static(path.join(root, "client/dist")));
app.get("*", (_req, res) => res.sendFile(path.join(root, "client/dist/index.html")));
const server = app.listen(6093, "0.0.0.0");
await new Promise(resolve => server.once("listening", resolve));
const browser = await chromium.launch({ executablePath: "/repl/tools/bin/chromium", headless: true, args: ["--no-sandbox"] });
const results = [];
try {
  for (const width of process.env.DENIED_ONLY === "1" ? [] : [320,375,768,1280]) {
    const context = await browser.newContext({ viewport: { width, height: 850 } });
    await context.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue() : route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("http://127.0.0.1:6093/pricing");
    await page.waitForTimeout(2200);
    const essential = page.getByRole("button", { name: /essential only/i });
    if (await essential.count()) await essential.click();
    const open = page.getByTestId("button-open-a11y");
    const record = { width, errors, toolbar: await open.isVisible(), checks: {} };
    record.checks.overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    record.helpers = await page.evaluate(() => {
      const buttons = [...document.querySelectorAll('[data-testid="button-open-a11y"],[data-testid="button-open-companion"],[data-testid="button-open-feedback"]')]
        .filter(el => getComputedStyle(el).visibility !== "hidden" && el.getClientRects().length);
      return buttons.map(el => {
        const r = el.getBoundingClientRect();
        return { id: el.dataset.testid, width: r.width, height: r.height,
          unobscured: el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
          insideViewport: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight };
      });
    });
    if (width === 375) {
      record.contrast = await page.evaluate(() => {
        const rgb = value => value.match(/[\d.]+/g)?.map(Number);
        const lum = c => c.slice(0,3).map(v => v / 255).map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4)
          .reduce((sum,v,i) => sum + v * [.2126,.7152,.0722][i],0);
        const failures = [], unmeasured = [];
        for (const el of document.querySelectorAll("p, a, button, label, span, h1, h2, h3")) {
          if (!el.getClientRects().length || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
          const style = getComputedStyle(el), rect = el.getBoundingClientRect();
          if (rect.bottom < 0 || rect.top > innerHeight || style.visibility === "hidden") continue;
          let bg, parent = el, uncertain = Number(style.opacity) < 1;
          while (parent) {
            const p = getComputedStyle(parent);
            if (p.backgroundImage !== "none" || Number(p.opacity) < 1) uncertain = true;
            const color = rgb(p.backgroundColor);
            if (color?.[3] === undefined || color[3] === 1) { bg = color; break; }
            if (color[3] > 0) uncertain = true;
            parent = parent.parentElement;
          }
          const text = el.textContent.trim().slice(0,80);
          const fg = rgb(style.color);
          if (uncertain || !fg || (fg.length > 3 && fg[3] !== 1)) { unmeasured.push(text); continue; }
          bg ||= [255,255,255];
          const a = lum(fg), b = lum(bg), ratio = (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
          const minimum = parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
          if (ratio < minimum) failures.push({ text, ratio: Number(ratio.toFixed(2)), minimum, color: style.color, background: bg });
        }
        return { failures, unmeasured, scope: "Visible solid-color text only; gradients/alpha need manual review" };
      });
      record.keyboard = [];
      await page.locator("body").click({ position: { x: 1, y: 1 } });
      for (let i = 0; i < 35; i++) {
        await page.keyboard.press("Tab");
        record.keyboard.push(await page.evaluate(() => {
          const el = document.activeElement, r = el.getBoundingClientRect(), s = getComputedStyle(el);
          return { tag: el.tagName, label: el.getAttribute("aria-label") || el.textContent.trim().slice(0,60),
            visible: r.width > 0 && r.height > 0 && s.visibility !== "hidden",
            outline: s.outlineStyle };
        }));
      }
    }
    if (record.toolbar) {
      await open.focus();
      await page.keyboard.press("Enter");
      record.checks.openFocus = await page.getByTestId("button-close-a11y").evaluate(el => el === document.activeElement);
      await page.keyboard.press("Escape");
      record.checks.returnFocus = await open.evaluate(el => el === document.activeElement);
      await open.click();
      await page.getByTestId("font-size-xlarge").click();
      record.checks.largeTextOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      await page.keyboard.press("Escape");
      // Two-times text zoom; reflow at 320px also covers the 1280px/400% equivalent width.
      await page.evaluate(() => document.documentElement.style.fontSize = "200%");
      record.checks.zoomOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      await page.evaluate(() => document.documentElement.style.fontSize = "");
    }
    await page.screenshot({ path: path.join(root, `public-${width}.png`) });
    results.push(record);
    await context.close();
  }
  const context = await browser.newContext({ viewport: { width: 375, height: 850 } });
  await context.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
  await context.addInitScript(() => {
    for (const key of ["localStorage", "sessionStorage"])
      Object.defineProperty(window, key, { get() { throw new Error("Qualification denies storage"); } });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.stack));
  await page.goto("http://127.0.0.1:6093/pricing");
  await page.waitForTimeout(6000);
  results.push({ storageDenied: true, errors, bodyPresent: await page.locator("h1").count() > 0,
    consentVisible: await page.getByRole("dialog", { name: "Cookie consent" }).isVisible() });
  await page.screenshot({ path: path.join(root, "storage-denied.png") });
  await context.close();
  const extended = await browser.newContext({ viewport: { width: 320, height: 850 } });
  await extended.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
  const auditPage = await extended.newPage();
  for (const route of ["/", "/privacy", "/safety", "/research", "/faq", "/login", "/register", "/admin"]) {
    const errors = [];
    const onError = error => errors.push(error.message);
    auditPage.on("pageerror", onError);
    await auditPage.goto(`http://127.0.0.1:6093${route}`);
    await auditPage.waitForTimeout(1000);
    const consent = auditPage.getByRole("button", { name: /essential only/i });
    if (await consent.isVisible()) await consent.click();
    const record = { route, width: 320, errors };
    record.layout = await auditPage.evaluate(() => {
      const controls = [...document.querySelectorAll("button,a,input,textarea,select")].filter(el => {
        const s = getComputedStyle(el), r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && s.visibility !== "hidden";
      });
      return { heading: document.querySelector("h1")?.textContent, overflow: document.documentElement.scrollWidth > innerWidth,
        unnamed: controls.filter(el => !(el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.labels?.length || el.textContent.trim() || el.getAttribute("title") || el.querySelector("img[alt]"))).map(el => el.outerHTML.slice(0,200)) };
    });
    const input = auditPage.locator("input:visible,textarea:visible").first();
    if (await input.count()) {
      await input.focus();
      record.inputHelpers = await auditPage.evaluate(() => [...document.querySelectorAll('[data-testid="button-open-companion"],[data-testid="button-open-feedback"]')]
        .map(el => ({ id: el.dataset.testid, visible: !!el.getClientRects().length && getComputedStyle(el).visibility !== "hidden" })));
    }
    await auditPage.evaluate(() => document.body.style.zoom = "2");
    record.cssZoom200Overflow = await auditPage.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    await auditPage.evaluate(() => document.body.style.zoom = "");
    await auditPage.screenshot({ path: path.join(root, `audit-${route.replaceAll("/","") || "home"}.png`), fullPage: false });
    results.push(record);
    auditPage.off("pageerror", onError);
  }
  await extended.close();
  fs.writeFileSync(path.join(root, "accessibility.json"), JSON.stringify(results, null, 2));
  assertAccessibilityEvidence(results);
  console.log(JSON.stringify(results, null, 2));
  if (process.env.HOLD_SCREENSHOT === "1") {
    console.log("Isolated screenshot fixture on 6093; expires in 120 seconds");
    await new Promise(resolve => setTimeout(resolve, 120000));
  }
} finally {
  await browser.close();
  server.close();
}
