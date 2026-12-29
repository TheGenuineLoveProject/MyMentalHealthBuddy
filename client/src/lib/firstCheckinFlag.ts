/**
 * First-check-in completion flag (Presence route guard).
 *
 * The /presence page is only accessible after the user has completed their
 * first Calm Check-in (Phase 14). This helper persists a single localStorage
 * boolean so the route guard can decide non-destructively (no DB write).
 *
 * Versioned key so a future schema change can ignore older entries without
 * breaking the gate. Read is SSR-safe (returns false when window is absent).
 */

import { readAccountDocument, writeAccountDocument, removeAccountDocument } from "./accountDocument";
const FIRST_CHECKIN_KEY = "mmhb:first_checkin_completed:v1";

export function hasCompletedFirstCheckin(): boolean {
  try {
    if (typeof window === "undefined") return false;
    return readAccountDocument<boolean>(FIRST_CHECKIN_KEY, false) === true;
  } catch {
    return false;
  }
}

export async function markFirstCheckinComplete(): Promise<void> {
  await writeAccountDocument(FIRST_CHECKIN_KEY, true);
}

export async function clearFirstCheckinFlag(): Promise<void> {
  await removeAccountDocument(FIRST_CHECKIN_KEY);
}
