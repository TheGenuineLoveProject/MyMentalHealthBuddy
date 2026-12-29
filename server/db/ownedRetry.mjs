import { and, eq } from "drizzle-orm";

export async function insertOwnedRetry(db, table, id, values) {
  if (id !== undefined && (typeof id !== "string" ||
      !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))) {
    throw Object.assign(new Error("Invalid save identifier"), { status: 400 });
  }
  const [inserted] = await db.insert(table).values({ ...values, ...(id ? { id } : {}) })
    .onConflictDoNothing().returning();
  if (inserted) return inserted;
  const [existing] = await db.select().from(table)
    .where(and(eq(table.id, id), eq(table.userId, values.userId)));
  if (!existing || Object.entries(values).some(([key, value]) => existing[key] !== value)) {
    throw Object.assign(new Error("Save conflict; existing content has not been changed"), { status: 409 });
  }
  return existing;
}
