import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { communityShareId, communityShareValues, isExactCommunityShare } from "../../server/utils/communityShare.mjs";

const root = new URL("../../", import.meta.url);
const source = async path => readFile(new URL(path, root), "utf8");

test("community sharing uses a stable private-journal-derived UUID and exact receipt", () => {
  const input = {
    userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    journalId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    content: "  café 🌿\n你好\t  ", mood: "reflective", displayName: null, isAnonymous: true,
  };
  const first = communityShareId(input.userId, input.journalId);
  assert.match(first, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(first, communityShareId(input.userId, input.journalId));
  assert.notEqual(first, communityShareId(input.userId, "cccccccc-cccc-4ccc-8ccc-cccccccccccc"));
  const expected = communityShareValues(input);
  assert.equal(expected.content, input.content);
  assert.equal(isExactCommunityShare({ ...expected }, expected), true);
  assert.equal(isExactCommunityShare({ ...expected, content: input.content.trim() }, expected), false);
  const long = communityShareValues({ ...input, content: `${input.content}${"🌿".repeat(600)}` });
  assert.ok(long.content.length <= 500);
  assert.ok(long.content.startsWith(input.content));
  assert.doesNotMatch(long.content, /[\uD800-\uDBFF]$/);
});

test("journal preserves and confirms the exact title and reports partial community sharing", async () => {
  const route = await source("server/routes/journal.mjs");
  const page = await source("client/src/pages/JournalPage.jsx");
  assert.match(route, /title: String\(title\),/);
  assert.doesNotMatch(route, /title: String\(title\)\.trim\(\),/);
  assert.match(route, /const t = String\(title\);/);
  assert.match(route, /if \(t\.trim\(\)\.length === 0\)/);
  assert.match(page, /result\.data\.title !== data\.title/);
  assert.match(route, /partial: communityShare\.requested && !communityShare\.confirmed/);
  assert.match(page, /communityShare\?\.confirmed !== true/);
});

const fenceCases = [
  ["client/src/pages/tools/GriefLetter.jsx", 'isCurrentToolFields("GriefLetter"', "setSavedLocally(true)"],
  ["client/src/components/GratitudePrompt.jsx", 'isCurrentToolFields("GratitudePrompt"', "setIsSaved(true)"],
  ["client/src/components/WeeklyReflection.jsx", 'isCurrentToolFields("WeeklyReflection"', "setSaved(true)"],
  ["client/src/components/consciousness/SilenceMode.tsx", 'isCurrentToolFields("SilenceMode"', "setSaved(true)"],
];

for (const [path, fence, success] of fenceCases) {
  test(`${path} fences stale success before marking current content saved`, async () => {
    const text = await source(path);
    const fenceIndex = text.indexOf(fence);
    const successIndex = text.indexOf(success, fenceIndex);
    assert.ok(fenceIndex >= 0, "missing current-content fence");
    assert.ok(successIndex > fenceIndex, "success is not guarded by the current-content fence");
  });
}

test("Daily Reflection checks all mutable submission identity before Saved", async () => {
  const text = await source("client/src/pages/Reflection.jsx");
  const fence = text.indexOf('isCurrentToolFields("Reflection", { text, addToJournal, saveId })');
  const branch = text.indexOf("if (!currentSubmission)", fence);
  const success = text.indexOf("setSaved(true)", branch);
  assert.ok(fence >= 0 && branch > fence && success > branch);
});

test("SilenceMode does not clear text changed after a confirmed older save", async () => {
  const text = await source("client/src/components/consciousness/SilenceMode.tsx");
  const timer = text.indexOf("setTimeout(() =>");
  const fence = text.indexOf('isCurrentToolFields("SilenceMode", { text: submittedText })', timer);
  const clear = text.indexOf('setText("")', timer);
  assert.ok(timer >= 0 && fence > timer && clear > fence);
  assert.doesNotMatch(text, /Your words stay in your browser\. We never see them\./);
});
