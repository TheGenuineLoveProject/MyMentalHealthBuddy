import { describe, it, expect, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { boundedBillingRead, billingUnavailable } from "../utils/billingRead.mjs";

describe("billing-only database limits", () => {
  it("sets transaction-local lock and statement deadlines before the read", async () => {
    const statements = [];
    const dialect = new PgDialect();
    const tx = { execute: async query => {
      statements.push(dialect.sqlToQuery(query).sql);
      return { rows: [{ count: "3" }] };
    } };
    const db = { transaction: vi.fn(callback => callback(tx)) };
    expect(await boundedBillingRead(db, sql`SELECT COUNT(*) FROM subscriptions`))
      .toEqual({ rows: [{ count: "3" }] });
    expect(statements).toEqual([
      "SET LOCAL lock_timeout = '1500ms'",
      "SET LOCAL statement_timeout = '5000ms'",
      "SELECT COUNT(*) FROM subscriptions",
    ]);
    expect(db.transaction).toHaveBeenCalledOnce();
  });
  it("propagates database failure to trigger transaction rollback", async () => {
    const error = Object.assign(new Error("fixture lock failure"), { code: "55P03" });
    let calls = 0;
    const db = { transaction: callback => callback({
      execute: async () => { if (++calls === 3) throw error; },
    }) };
    await expect(boundedBillingRead(db, sql`SELECT 1`)).rejects.toBe(error);
  });
  it("returns only a generic unavailable response", () => {
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    billingUnavailable(res);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({
      ok: false, code: "BILLING_DATA_UNAVAILABLE",
      message: "Subscription reporting is temporarily unavailable. Please retry.",
    });
  });
});
