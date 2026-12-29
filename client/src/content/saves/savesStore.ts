import { privateHistoryRuntime } from "../../lib/privateHistoryClient";

const KIND = "content:saves:v1";
export function listSaves(): string[] {
  try { return privateHistoryRuntime().peek(KIND) ?? []; }
  catch { return []; }
}
export function isSaved(routeKey: string): boolean { return listSaves().includes(routeKey); }
export async function toggleSave(routeKey: string) {
  const client = privateHistoryRuntime();
  const values = listSaves();
  await client.write(KIND, values.includes(routeKey) ? values.filter(key => key !== routeKey) : [routeKey, ...values]);
}
export async function clearSaves() { return privateHistoryRuntime().remove(KIND); }
