// JSON object member order is not meaningful (PostgreSQL JSONB reorders keys).
// Preserve array order and exact strings; do not rebase genuinely changed data.
export function equalJson(left, right) {
  const serialize = value => JSON.stringify(value, (_key, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]))
      : item);
  const expected = serialize(left);
  return expected !== undefined && expected === serialize(right);
}
