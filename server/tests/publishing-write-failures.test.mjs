import { beforeAll, beforeEach, afterEach, afterAll, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import fs from "fs";
import os from "os";
import path from "path";

vi.mock("../middleware/auth.mjs", () => ({
  requireAuth: (_req, _res, next) => next(),
  requireAdmin: (_req, _res, next) => next(),
}));
vi.mock("../utils/logger.mjs", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));
vi.mock("../db/client.mjs", () => ({ default: {} }));

const root = fs.mkdtempSync(path.join(os.tmpdir(), "publishing-write-test-"));
const registry = "content/publishing/publishingRegistry.json";
const packs = ["socialPack_v2_1.json", "blogPack_v2_1.json", "newsletterPack_v2_1.json"]
  .map(name => `content/publishing/drafts/${name}`);
const featured = "data/publishing_featured.json";
const status = "data/publishing_status.json";
const app = express();
const read = file => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const seed = (file, data) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), JSON.stringify(data));
};

beforeAll(async () => {
  // Only this isolated router import resolves ROOT to the disposable directory.
  const cwd = vi.spyOn(process, "cwd").mockReturnValue(root);
  try {
    const { default: router } = await import("../routes/admin-publishing.mjs");
    app.use(express.json(), router);
  } finally {
    cwd.mockRestore();
  }
});
beforeEach(() => {
  seed(registry, [{ id: "fixture", status: "draft", notes: "original" }]);
  packs.forEach(file => seed(file, []));
  seed(packs[0], [{ id: "fixture", status: "draft" }]);
  seed(featured, {});
  seed(status, {});
});
afterEach(() => vi.restoreAllMocks());
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

const operations = [
  ["create registry", "post", "/registry", { type: "blog", title: "Fixture" }, registry],
  ["patch registry", "patch", "/registry/fixture", { notes: "updated" }, registry],
  ["featured", "post", "/featured", { date: "2026-09-25", glpId: "fixture" }, featured],
  ["status", "post", "/status", { itemId: "fixture", newStatus: "approved" }, status],
  ["mark posted registry", "post", "/mark-posted/fixture", {}, registry],
  ...packs.map(file => [`mark posted ${path.basename(file)}`, "post", "/mark-posted/fixture", {}, file]),
];

function selectPack(target) {
  if (packs.includes(target)) {
    packs.forEach(file => seed(file, file === target ? [{ id: "fixture", status: "draft" }] : []));
  }
}

describe("publishing saves on disposable filesystem fixtures", () => {
  describe.each(["writeFileSync", "renameSync"])("%s failures", method => {
    it.each(operations)("%s returns an error, preserves the failed destination, and permits retry",
      async (_label, verb, route, body, target) => {
        selectPack(target);
        const before = read(target);
        const original = fs[method].bind(fs);
        const injected = vi.spyOn(fs, method).mockImplementation((...args) => {
          const destination = method === "renameSync" ? args[1] : args[0];
          if (destination === path.join(root, target) + (method === "writeFileSync" ? ".tmp" : "")) {
            throw Object.assign(new Error("private filesystem failure details"), { code: "EIO" });
          }
          return original(...args);
        });
        const res = await request(app)[verb](route).send(body);
        expect(res.status).toBe(500);
        expect(res.body).toEqual({
          ok: false,
          error: "Failed to save publishing data. Changes may be partially saved. Reload and retry.",
        });
        expect(read(target)).toEqual(before);
        if (route.startsWith("/mark-posted")) {
          if (target === registry) {
            expect(read(packs[0])[0].status).toBe("draft");
          } else {
            // No rollback claim: the earlier registry save already committed.
            expect(read(registry)[0].status).toBe("posted");
          }
        }
        injected.mockRestore();
        const retried = await request(app)[verb](route).send(body);
        expect(retried.status).toBe(200);
        expect(retried.body.ok).toBe(true);
        expect(read(target)).not.toEqual(before);
      });
  });

  it.each(operations)("%s keeps the successful response and persists data",
    async (_label, verb, route, body, target) => {
      selectPack(target);
      const before = read(target);
      const res = await request(app)[verb](route).send(body);
      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.data).toBeDefined();
      expect(read(target)).not.toEqual(before);
      if (route.startsWith("/mark-posted")) {
        expect(read(registry)[0].status).toBe("posted");
        expect(read(packs.includes(target) ? target : packs[0])[0].status).toBe("posted");
      }
    });

  it("reports directory creation failures without writing a destination", async () => {
    const originalExists = fs.existsSync.bind(fs);
    vi.spyOn(fs, "existsSync").mockImplementation(file =>
      file === path.join(root, "data") ? false : originalExists(file));
    vi.spyOn(fs, "mkdirSync").mockImplementation(() => {
      throw Object.assign(new Error("private permission details"), { code: "EACCES" });
    });
    const res = await request(app).post("/featured").send({ date: "2026-09-25", glpId: "fixture" });
    expect(res.status).toBe(500);
    expect(res.body.ok).toBe(false);
    expect(res.body.error).not.toContain("private");
    expect(read(featured)).toEqual({});
  });
});