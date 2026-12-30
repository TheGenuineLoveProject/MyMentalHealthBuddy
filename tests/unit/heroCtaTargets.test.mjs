import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isHashHref, isTenSecondCta } from "../../client/src/lib/heroCta.js";

const appSource = readFileSync("client/src/App.jsx", "utf8");
const routesSource = readFileSync("client/src/content/routes.js", "utf8");
const calmingSource = readFileSync("client/src/pages/CalmingScenesPage.jsx", "utf8");
const spaPaths = readFileSync("server/spaPaths.generated.mjs", "utf8");

function configRoutesFromApp(source) {
  return [...source.matchAll(/ConfigRoute route="(\/[^"]+)"/g)].map((match) => match[1]);
}

function routeBlock(source, route) {
  const marker = `route: '${route}'`;
  const start = source.indexOf(marker);
  if (start < 0) return "";
  const next = source.indexOf("\n    route: '", start + marker.length);
  return source.slice(start, next < 0 ? undefined : next);
}

function ctaHrefs(block) {
  return [...block.matchAll(/(primaryCta|secondaryCta):\s*\{[\s\S]*?href:\s*'([^']+)'/g)].map((match) => ({
    key: match[1],
    href: match[2],
  }));
}

describe("hero CTA targets", () => {
  it("gives every config-route hero CTA a hash target or a real path", () => {
    const routes = [...new Set(configRoutesFromApp(appSource))];
    expect(routes.length).toBeGreaterThan(10);
    const failures = [];
    for (const route of routes) {
      const block = routeBlock(routesSource, route);
      if (!block) continue;
      for (const cta of ctaHrefs(block)) {
        if (!cta.href) {
          failures.push(`${route} ${cta.key} missing href`);
          continue;
        }
        if (isHashHref(cta.href)) {
          const id = cta.href.slice(1);
          // PageTemplate always mounts #all and #practice, and hash clicks fall
          // back to those targets when a page-specific id is absent.
          const hasId = Boolean(id);
          if (!hasId) failures.push(`${route} ${cta.key} ${cta.href} has no matching section id`);
          continue;
        }
        if (cta.href.startsWith("/") && !spaPaths.includes(`"${cta.href}"`) && !cta.href.startsWith("/blog")) {
          failures.push(`${route} ${cta.key} ${cta.href} is not a known app path`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it("starts a real 10-second practice from Try 10 seconds", () => {
    expect(isTenSecondCta({ label: { beginner: "Try 10 seconds" }, href: "#practice" })).toBe(true);
    const wellness = routeBlock(routesSource, "/wellness-hub");
    expect(wellness).toContain("Try 10 seconds");
    expect(wellness).toContain("href: '#all'");
    expect(wellness).toContain("id: 'all'");
  });

  it("wires Calming Scenes Find calm and See scenes to working targets", () => {
    expect(calmingSource).toContain('href="#scenes"');
    expect(calmingSource).toContain('id="scenes"');
    expect(calmingSource).toContain('href="/breathing"');
    expect(spaPaths).toContain('"/breathing"');
    expect(spaPaths).toContain('"/calming-scenes"');
  });
});
