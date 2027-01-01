import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import compression from "compression";
import request from "supertest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { acceptedEncoding, advertiseHeadCompression, shouldCompressHttpResponse } from "../../server/middleware/httpCompression.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CLIENT_DIST = path.join(ROOT, "client", "dist");

function createCompressionApp() {
  const app = express();
  app.use(advertiseHeadCompression);
  app.use(compression({
    threshold: 1024,
    filter: shouldCompressHttpResponse,
  }));
  return app;
}

function findBuiltAsset(extension) {
  const assetsDir = path.join(CLIENT_DIST, "assets");
  if (!fs.existsSync(assetsDir)) {
    throw new Error("client/dist/assets is missing; run npm run build before this test");
  }
  const match = fs.readdirSync(assetsDir).find((name) => name.endsWith(extension));
  if (!match) {
    throw new Error(`No built ${extension} asset found in client/dist/assets`);
  }
  return match;
}

describe("HTTP compression", () => {
  it("mounts compression in the Express app after request IDs and security headers", () => {
    const source = fs.readFileSync(path.join(ROOT, "server", "app.mjs"), "utf8");
    expect(source).toContain('import compression from "compression"');
    expect(source).toContain("shouldCompressHttpResponse");
    const requestIdAt = source.indexOf("app.use(requestLogger)");
    const compressionAt = source.indexOf("filter: shouldCompressHttpResponse");
    const staticAt = source.indexOf("express.static(CLIENT_DIST");
    expect(requestIdAt).toBeGreaterThan(-1);
    expect(compressionAt).toBeGreaterThan(requestIdAt);
    expect(staticAt).toBeGreaterThan(compressionAt);
    expect(source).toContain("max-age=31536000, immutable");
  });

  it("gzips a built CSS or JS asset when the client accepts gzip", async () => {
    const app = createCompressionApp();
    app.use("/assets", express.static(path.join(CLIENT_DIST, "assets")));

    const jsName = findBuiltAsset(".js");
    const cssName = fs.existsSync(path.join(CLIENT_DIST, "assets"))
      ? fs.readdirSync(path.join(CLIENT_DIST, "assets")).find((name) => name.endsWith(".css"))
      : null;
    const assetName = cssName || jsName;

    const res = await request(app)
      .get(`/assets/${assetName}`)
      .set("Accept-Encoding", "gzip")
      .buffer(true)
      .parse((response, callback) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => callback(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers["content-encoding"]).toBe("gzip");
    expect(Buffer.isBuffer(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);

    const head = await request(app)
      .head(`/assets/${assetName}`)
      .set("Accept-Encoding", "gzip");
    expect(head.status).toBe(200);
    expect(head.headers["content-encoding"]).toBe("gzip");
  });

  it("does not compress a text/event-stream response", async () => {
    const app = createCompressionApp();
    const payload = `data: ${"stream-chunk ".repeat(200)}\n\n`;

    app.get("/sse", (_req, res) => {
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.write(payload);
      res.end();
    });

    const res = await request(app)
      .get("/sse")
      .set("Accept-Encoding", "gzip")
      .buffer(true)
      .parse((response, callback) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => callback(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/event-stream/);
    expect(res.headers["content-encoding"]).toBeUndefined();
    expect(res.body.toString("utf8")).toBe(payload);
  });

  it("does not compress ranged static asset responses", async () => {
    const app = createCompressionApp();
    app.use("/assets", express.static(path.join(CLIENT_DIST, "assets")));

    const assetName = findBuiltAsset(".js");
    const res = await request(app)
      .get(`/assets/${assetName}`)
      .set("Accept-Encoding", "gzip")
      .set("Range", "bytes=0-2047")
      .buffer(true)
      .parse((response, callback) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => callback(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(206);
    expect(res.headers["content-encoding"]).toBeUndefined();
    expect(res.headers["content-range"]).toMatch(/^bytes 0-2047\//);
    expect(Buffer.isBuffer(res.body)).toBe(true);
    expect(res.body.length).toBe(2048);
    expect(res.body.subarray(0, 2).equals(Buffer.from([0x1f, 0x8b]))).toBe(false);
    const uncompressed = fs.readFileSync(path.join(CLIENT_DIST, "assets", assetName));
    expect(res.body.equals(uncompressed.subarray(0, 2048))).toBe(true);
  });

  it("honors Accept-Encoding q-values and treats gzip;q=0 as no gzip", async () => {
    expect(acceptedEncoding({ headers: { "accept-encoding": "gzip;q=0" } })).toBe(null);
    expect(acceptedEncoding({ headers: { "accept-encoding": "gzip;q=0.2, br;q=0.8" } })).toBe("br");
    expect(acceptedEncoding({ headers: { "accept-encoding": "br;q=0.1, gzip;q=0.9" } })).toBe("gzip");
    expect(acceptedEncoding({ headers: { "accept-encoding": "gzip" } })).toBe("gzip");

    const app = createCompressionApp();
    app.get("/plain", (_req, res) => {
      res.type("text/plain").send("n".repeat(2048));
    });

    const denied = await request(app)
      .get("/plain")
      .set("Accept-Encoding", "gzip;q=0");
    expect(denied.status).toBe(200);
    expect(denied.headers["content-encoding"]).toBeUndefined();
    expect(denied.text).toHaveLength(2048);

    const headDenied = await request(app)
      .head("/plain")
      .set("Accept-Encoding", "gzip;q=0");
    expect(headDenied.status).toBe(200);
    expect(headDenied.headers["content-encoding"]).toBeUndefined();

    const preferGzip = await request(app)
      .head("/plain")
      .set("Accept-Encoding", "br;q=0.1, gzip;q=0.9");
    expect(preferGzip.headers["content-encoding"]).toBe("gzip");
  });

  it("does not compress when x-no-compression is set", async () => {
    const app = createCompressionApp();
    app.get("/plain", (_req, res) => {
      res.type("text/plain").send("n".repeat(2048));
    });

    const res = await request(app)
      .get("/plain")
      .set("Accept-Encoding", "gzip")
      .set("x-no-compression", "1");

    expect(res.status).toBe(200);
    expect(res.headers["content-encoding"]).toBeUndefined();
    expect(res.text).toHaveLength(2048);
  });
});

describe("Stripe webhook raw-body verification with compression mounted", () => {
  let webhookApp;

  beforeAll(async () => {
    process.env.NODE_ENV = process.env.NODE_ENV || "test";
    process.env.OTEL_DISABLED = "true";
    process.env.DATABASE_SSL = process.env.DATABASE_SSL || "false";
    process.env.DATABASE_URL = process.env.DATABASE_URL
      || "postgresql://postgres:postgres@127.0.0.1:5432/postgres";
    process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || "sk_test_compression_webhook_local";
    process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || "whsec_compression_webhook_local";
    process.env.JWT_SECRET = process.env.JWT_SECRET || "local-only-nonproduction-jwt-secret-1234567890";
    process.env.SESSION_SECRET = process.env.SESSION_SECRET || "local-only-nonproduction-session-secret-1234567890";

    const { default: webhookRoutes } = await import("../../server/routes/webhook.mjs");
    webhookApp = express();
    webhookApp.use(advertiseHeadCompression);
    webhookApp.use(compression({
      threshold: 1024,
      filter: shouldCompressHttpResponse,
    }));
    webhookApp.use("/api/webhooks", webhookRoutes);
  });

  afterAll(async () => {
    try {
      const { pool } = await import("../../server/db/client.mjs");
      await pool.end();
    } catch {
      // Pool may already be closed or never opened.
    }
  });

  it("still verifies a signed Stripe test payload", async () => {
    const Stripe = (await import("stripe")).default;
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: "2024-06-20" });
    const payload = JSON.stringify({
      id: "evt_compression_test",
      object: "event",
      type: "ping",
      data: { object: { id: "obj_compression_test" } },
    });
    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: process.env.STRIPE_WEBHOOK_SECRET,
    });

    const invalid = await request(webhookApp)
      .post("/api/webhooks/stripe")
      .set("Accept-Encoding", "gzip")
      .set("stripe-signature", "t=1,v1=invalid")
      .type("json")
      .send(payload);

    expect(invalid.status).toBe(400);
    expect(String(invalid.text || invalid.body)).toMatch(/signature verification failed/i);

    const valid = await request(webhookApp)
      .post("/api/webhooks/stripe")
      .set("Accept-Encoding", "gzip")
      .set("stripe-signature", signature)
      .type("json")
      .send(payload);

    expect(valid.status).not.toBe(400);
    expect(String(valid.text || "")).not.toMatch(/signature verification failed/i);
  });
});
