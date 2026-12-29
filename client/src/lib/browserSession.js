// Storage can be denied. Keep authentication usable in this document without
// persisting any journal text or silently treating cached user JSON as identity.
const memory = new Map();
let generation = 0;
export const sessionGeneration = () => generation;
export const advanceSessionGeneration = () => ++generation;
export function readSessionItem(key) {
  try { return localStorage.getItem(key) ?? memory.get(key) ?? null; }
  catch { return memory.get(key) ?? null; }
}
export function writeSessionItem(key, value) {
  memory.set(key, value);
  try { localStorage.setItem(key, value); } catch { /* document-only session */ }
}
export function removeSessionItem(key) {
  memory.delete(key);
  try { localStorage.removeItem(key); } catch { /* already inaccessible */ }
}
