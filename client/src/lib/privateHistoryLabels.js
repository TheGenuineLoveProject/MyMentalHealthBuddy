const INTERNAL_KINDS = new Set([
  "account:mmhb_visit_count",
  "account:mmhb:visit_counted_this_session",
]);

const LABELS = {
  "reflections:saved": "Saved reflections",
  "journaling:guided": "Guided journaling",
  "ritual:daily": "Daily ritual",
  "insights:cards": "Insight cards",
  "wisdom:practices": "Wisdom practices",
  "knowledge:synthesis": "Knowledge notes",
  "beliefs:map": "Beliefs map",
  "silence:entries": "Silence practice",
  "state:history": "Mood check-in history",
};

export function isInternalHistoryKind(kind) {
  if (!kind || typeof kind !== "string") return false;
  if (INTERNAL_KINDS.has(kind)) return true;
  return kind.startsWith("account:mmhb_") || kind.startsWith("account:field:");
}

export function historyKindLabel(kind) {
  if (LABELS[kind]) return LABELS[kind];
  if (typeof kind === "string" && kind.startsWith("account:")) return "Account notes";
  return "Saved work";
}

export function isBackgroundPendingSave(op) {
  return op?.background === true;
}

export function visiblePendingSaves(pending = []) {
  return pending.filter(([kind, op]) => !isInternalHistoryKind(kind) && !isBackgroundPendingSave(op));
}

export function visibleDraftWarnings(warnings = []) {
  return warnings.filter(([kind]) => !isInternalHistoryKind(kind));
}
