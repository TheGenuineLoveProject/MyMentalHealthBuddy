import { createHash } from "node:crypto";

// A community-share retry needs its own stable identity. Deriving it from the
// owner and journal operation avoids duplicate public rows without exposing the
// private journal identifier directly.
export function communityShareId(userId, journalId) {
  const hex = createHash("sha256").update(`journal-community-share:v1:${userId}:${journalId}`).digest("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${((parseInt(hex[16], 16) & 3) | 8).toString(16)}${hex.slice(17, 20)}-${hex.slice(20)}`;
}

export function communityShareValues({ userId, journalId, content, mood, displayName, isAnonymous }) {
  const excerpt = String(content).slice(0, 500).replace(/[\uD800-\uDBFF]$/, "");
  return {
    id: communityShareId(userId, journalId),
    content: excerpt,
    mood: mood || "neutral",
    displayName: displayName || null,
    isAnonymous: Boolean(isAnonymous),
  };
}

export function isExactCommunityShare(row, expected) {
  return Boolean(row) && ["id", "content", "mood", "displayName", "isAnonymous"]
    .every(key => row[key] === expected[key]);
}
