import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const globalSearch = await readFile(new URL("../../client/src/components/GlobalSearch.jsx", import.meta.url), "utf8");
const shortcuts = await readFile(new URL("../../client/src/components/KeyboardShortcuts.jsx", import.meta.url), "utf8");

test("global search traps focus and restores its opener", () => {
  assert.match(globalSearch, /useFocusTrap\(isOpen\)/);
  assert.match(globalSearch, /returnFocusRef\.current = document\.activeElement/);
  assert.match(globalSearch, /previous\?\.isConnected/);
  assert.match(globalSearch, /triggerRef\.current\?\.focus\(\)/);
  assert.match(globalSearch, /if \(e\.key === "Escape" && isOpen\)/);
  assert.match(globalSearch, /aria-modal="true"/);
});

test("keyboard shortcut dialog traps focus and exposes modal controls", () => {
  assert.match(shortcuts, /useFocusTrap\(isOpen\)/);
  assert.match(shortcuts, /ref=\{dialogRef\}/);
  assert.match(shortcuts, /aria-modal="true"/);
  assert.match(shortcuts, /aria-label="Close keyboard shortcuts"/);
  assert.match(shortcuts, /if \(e\.key === "Escape" && isOpen\)/);
});
