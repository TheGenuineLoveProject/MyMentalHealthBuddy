import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { buildSync } from "esbuild";
import {
  BLOG_CRISIS_LINE,
  freeLessonForSlug,
  injectBlogCrisisHtml,
} from "../shared/blogNextStep.mjs";

const require = createRequire(import.meta.url);

function renderNextStep(props) {
  const bundled = buildSync({
    entryPoints: [new URL("../client/src/components/blog/NextStep.jsx", import.meta.url).pathname],
    bundle: true,
    write: false,
    format: "cjs",
    platform: "node",
    jsx: "automatic",
    alias: { "@shared": new URL("../shared", import.meta.url).pathname },
    external: ["react", "react-dom", "react/jsx-runtime"],
    define: { "import.meta.env.VITE_BLOG_PRO_TRIAL_CTA": JSON.stringify(props.flag || "") },
  });
  const module = { exports: {} };
  const fn = new Function("require", "module", "exports", bundled.outputFiles[0].text);
  fn(require, module, module.exports);
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  return renderToStaticMarkup(React.createElement(module.exports.default, props));
}

test("blog posts render the next-step block and hide the Pro trial when the flag is off", () => {
  const post = readFileSync(new URL("../client/src/pages/BlogPost.jsx", import.meta.url), "utf8");
  assert.match(post, /<NextStep slug=\{slug\} \/>/);
  assert.equal(freeLessonForSlug("cbt-thought-record-step-by-step").href, "/learn/library/cbt/cognitive-triangle");
  assert.equal(freeLessonForSlug("dbt-tipp-skills-distress-tolerance").href, "/learn/library/dbt-emotion-regulation/tipp-and-accepts");
  assert.equal(freeLessonForSlug("tipping-the-scales").href, "/learn/library");
  assert.equal(freeLessonForSlug("a-thoughtful-morning").href, "/learn/library");

  const hidden = renderNextStep({ slug: "cbt-thought-record-step-by-step" });
  assert.match(hidden, /data-testid="blog-next-step"/);
  assert.match(hidden, /The Cognitive Triangle/);
  assert.match(hidden, /In crisis or thinking about suicide\? Call or text 988 \(Suicide &amp; Crisis Lifeline, US\)\. In an emergency, call 911\./);
  assert.match(hidden, /Or text HOME to 741741 \(Crisis Text Line\)\./);
  assert.doesNotMatch(hidden, /Try MMHB Pro free for 7 days/);
  assert.doesNotMatch(hidden, /blog-next-step-pro/);

  const shown = renderNextStep({ slug: "dbt-tipp-skills-distress-tolerance", showProTrial: true });
  assert.match(shown, /Try MMHB Pro free for 7 days/);
  assert.match(shown, /A card is required to start\. Cancel anytime before the trial ends\./);
  assert.match(shown, /\/pricing\?utm_source=mmhb_blog&amp;utm_medium=blog&amp;utm_campaign=dbt-tipp-skills-distress-tolerance/);
});

test("blog post server HTML includes the crisis line for readers without JavaScript", () => {
  const html = injectBlogCrisisHtml("<html><body><div id=\"root\"></div></body></html>");
  assert.match(html, /<noscript data-blog-crisis>/);
  assert.match(html, new RegExp(BLOG_CRISIS_LINE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(html, /Or text HOME to 741741 \(Crisis Text Line\)\./);
  const app = readFileSync(new URL("../server/app.mjs", import.meta.url), "utf8");
  assert.match(app, /injectBlogCrisisHtml/);
  for (const path of ["client/src/pages/Start.tsx", "client/src/pages/Journal.jsx", "client/src/pages/Mood.jsx"]) {
    try {
      const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
      assert.doesNotMatch(source, /blog-next-step/);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
});
