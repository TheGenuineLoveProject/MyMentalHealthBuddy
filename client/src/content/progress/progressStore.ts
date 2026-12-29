import { privateHistoryRuntime } from "../../lib/privateHistoryClient";

type Win = { id: string; routeKey: string; note?: string; createdAt: number };
type Progress = { wins: Win[]; streak: { current: number; lastDay: string | null } };
const KIND = "content:progress:v1";
const empty = (): Progress => ({ wins: [], streak: { current: 0, lastDay: null } });
function read(): Progress {
  try { return privateHistoryRuntime().peek(KIND) ?? empty(); }
  catch { return empty(); }
}
function dayStamp(date: Date) { return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`; }
function nextStreak(streak: Progress["streak"]) {
  const today = dayStamp(new Date());
  if (streak.lastDay === today) return streak;
  const previous = new Date(); previous.setDate(previous.getDate() - 1);
  return { current: streak.lastDay === dayStamp(previous) ? streak.current + 1 : 1, lastDay: today };
}
export async function addWin(routeKey: string, note?: string) {
  const progress = read();
  const win: Win = { id: crypto.randomUUID(), routeKey, note, createdAt: Date.now() };
  // Win and streak are one revision-checked transaction, never separate writes.
  return privateHistoryRuntime().write(KIND, {
    wins: [win, ...progress.wins], streak: nextStreak(progress.streak),
  });
}
export function listWins(limit = 25): Win[] { return read().wins.slice(0, limit); }
export function getStreak() { return read().streak; }
export async function bumpStreak() {
  const progress = read();
  return privateHistoryRuntime().write(KIND, { ...progress, streak: nextStreak(progress.streak) });
}
export async function resetStreak() {
  return privateHistoryRuntime().write(KIND, { ...read(), streak: { current: 0, lastDay: null } });
}
export async function clearWins() { return privateHistoryRuntime().write(KIND, { ...read(), wins: [] }); }
