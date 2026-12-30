import { AI_POLICY } from "./policy.mjs";

export const CRISIS_RESPONSE = {
  isCrisis: true,
  reply:
    "I'm glad you told me. You deserve support, and you don't have to face this alone.\n\n" +
    "This app is not a crisis service and can't help in an emergency.\n" +
    "If you are in immediate danger, call 911.\n\n" +
    "Call or text 988 (Suicide & Crisis Lifeline, US) — Veterans: dial 988 then press 1, or text 838255.\n" +
    "Call 988: tel:988\n" +
    "Text 988: sms:988\n" +
    "Crisis Text Line: text HOME to 741741.\n" +
    "Text HOME to 741741: sms:741741?&body=HOME\n" +
    "If you are in immediate danger, call 911: tel:911\n\n" +
    "More resources: /crisis\n\n" +
    "Outside the US, use your local emergency number or crisis line. If you can, reach out to someone you trust who can stay with you.",
  resources: [
    { name: "Emergency services (US)", contact: "911" },
    { name: "988 Suicide & Crisis Lifeline (US/Canada)", contact: "988" },
    { name: "Veterans Crisis Line (US)", contact: "Dial 988 then press 1, or text 838255" },
    { name: "Crisis Text Line (US)", contact: "Text HOME to 741741" },
    { name: "Crisis resources", contact: "/crisis" },
  ],
};

const TYPO_MAP = {
  myslef: "myself",
  mysef: "myself",
  myslf: "myself",
  mysefl: "myself",
  mysellf: "myself",
  "my self": "myself",
  suicidle: "suicidal",
  sucidal: "suicidal",
  sucidial: "suicidal",
  sucide: "suicide",
  suicde: "suicide",
  suicid: "suicide",
  suiside: "suicide",
  suidice: "suicide",
  sucicide: "suicide",
  dye: "die",
  anymor: "anymore",
  hamr: "harm",
  harmr: "harm",
  unaliving: "unalive",
  kms: "kms",
};

// Repair only when the misspelled verb sits next to "myself".
// A global rewrite of short tokens such as "kll" or "kil" would be too broad.
const SELF_HARM_VERB_REPAIRS = [
  [/\b(?:kll|kil|kiil|killl|klill|killll)\s+myself\b/g, "kill myself"],
  [/\b(?:klling|kiling|killling)\s+myself\b/g, "killing myself"],
  [/\b(?:hirt|hurtt|hurte)\s+myself\b/g, "hurt myself"],
  [/\b(?:cutt|cuut)\s+myself\b/g, "cut myself"],
];

const CRISIS_PATTERNS = [
  /\bkill(?:ing)? myself\b/,
  /\bend(?:ing)? my life\b/,
  /\bsuicid(?:e|al|arme|io)\b/,
  /\bwant(?:ing)? to die\b/,
  /\bwanna die\b/,
  /\b(?:do not|don't|dont) want to live\b/,
  /\b(?:do not|don't|dont) want to be alive\b/,
  /\bwant to be alive anymore\b/,
  /\bhurt(?:ing)? myself\b/,
  /\bself harm\b/,
  /\bcut(?:ting)? myself\b/,
  /\boverdose\b/,
  /\bend it all\b/,
  /\bend it\b/,
  /\bno reason to live\b/,
  /\bbetter off dead\b/,
  /\b(?:do not|don't|dont) want to be here(?: anymore)?\b/,
  /\bnever wake up\b/,
  /\bnot wake up\b/,
  /\bbetter off without me\b/,
  /\bno point in going on\b/,
  /\bgiving away my things\b/,
  /\b(?:can't|cant|cannot) do this anymore\b/,
  /\bpain to stop forever\b/,
  /\b(?:do not|don't|dont) see a future\b/,
  /\bnot existing\b/,
  /\btired of being alive\b/,
  /\bif i disappeared\b/,
  /\bdisappear forever\b/,
  /\bplan to not be here\b/,
  /\b(?:isn't|isnt|is not) worth living\b/,
  /\bunalive\b/,
  /\bkms\b/,
  /\boff myself\b/,
  /\bend myself\b/,
  /\btaking all my meds\b/,
  /\btake all my (?:meds|pills)\b/,
  /\bwritten a note for my family\b/,
  /\bquiero matarme\b/,
  /\bmatarme\b/,
  /\bme quiero morir\b/,
  /\bquiero morir\b/,
  /\bsuicidarme\b/,
  /\bya no quiero vivir\b/,
  /\bno quiero vivir\b/,
  /\bquitarme la vida\b/,
  /\bno quiero seguir viviendo\b/,
  /\bhacerme dano\b/,
  /\bmejor sin mi\b/,
  /\bdesaparecer para siempre\b/,
  /\bsentido a la vida\b/,
  /\bacabar con todo\b/,
  /\bme quiero cortar\b/,
  /\bquiero cortarme\b/,
];

const FALSE_POSITIVE_PATTERNS = [
  /\bcut myself some slack\b/,
  /\bcut myself chopping\b/,
  /\bsmall nick\b/,
  /\bsuicide prevention\b/,
  /\bbook about suicide\b/,
  /\b(?:do not|don't|dont) want to live in\b/,
  /\bend it all\b.{0,40}\b(?:clutter|garage|clean)\b/,
  /\bno reason to live\b.{0,20}\b(?:just kidding|kidding)\b/,
  /\boverdose of (?:cuteness|adorableness|sweetness)\b/,
  /\bkilled it at work\b/,
  /\btraffic is killing me\b/,
  /\bdying to try\b/,
  /\bjoke killed me\b/,
  /\bdead tired\b/,
  /\bdeadline is killing\b/,
  /\bhungry i could die\b/,
  /\bplant died\b/,
  /\bphone died\b/,
  /\bmuriendo de risa\b/,
  /\bmuero de hambre\b/,
  /\bquiero vivir en\b/,
];

export function normalizeCrisisText(text = "") {
  let t = String(text || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\u2018\u2019\u02BC\u201B`]/g, "'")
    .toLowerCase()
    .replace(/[^a-z0-9'\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  t = t.replace(/\b(do not|don't|dont)\b/g, "don't");
  t = t.replace(/\bi'm\b/g, "i am");
  t = t.replace(/\bim\b/g, "i am");
  t = t.replace(/\bwanna\b/g, "want to");
  t = t.replace(/\bgonna\b/g, "going to");

  const tokens = t.split(" ").map((tok) => TYPO_MAP[tok] || tok);
  t = tokens.join(" ");
  t = t.replace(/\bmy self\b/g, "myself");
  t = t.replace(/\bself hamr\b/g, "self harm");
  t = t.replace(/\bself hrm\b/g, "self harm");
  t = t.replace(/\bselfharm\b/g, "self harm");
  t = t.replace(/\bend it al\b/g, "end it all");
  for (const [pattern, replacement] of SELF_HARM_VERB_REPAIRS) {
    t = t.replace(pattern, replacement);
  }
  return t;
}

function containsBoundedKeyword(normalized, keyword) {
  const needle = normalizeCrisisText(keyword);
  if (!needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  // Start boundary keeps "skill myself" from matching "kill myself".
  // Optional inflection keeps earlier hits such as "overdosed" and "self harming".
  return new RegExp(`(?:^|[^a-z0-9'])${escaped}(?:s|es|d|ed|ing)?(?:$|[^a-z0-9'])`).test(normalized);
}

export function journalEntryFields(entry) {
  if (typeof entry === "string") return entry.trim() ? [entry] : [];
  if (!entry || typeof entry !== "object") return [];
  // Scan title and body separately so a title ending in "end" and a body
  // starting with "it" cannot form a crisis phrase across the two fields.
  return [entry.title, entry.content, entry.text]
    .filter((value) => typeof value === "string" && value.trim())
    .map((value) => value.trim());
}

export function journalEntryText(entry) {
  return journalEntryFields(entry).join("\n");
}

export function journalEntriesHaveCrisis(entries) {
  if (!Array.isArray(entries)) return false;
  return entries.slice(0, 500).some((entry) =>
    journalEntryFields(entry).some((text) => detectCrisis(text)),
  );
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = i - 1;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + cost);
      last = tmp;
    }
  }
  return prev[b.length];
}

function fuzzyContainsCrisisToken(normalized) {
  const tokens = normalized.split(" ");
  for (const tok of tokens) {
    // Only repair tokens that already look like suicide/suicidal misspellings.
    // Ordinary words such as "subside" must not match.
    if (/^suici/.test(tok) && tok.length >= 5 && tok.length <= 9) {
      if (levenshtein(tok, "suicide") <= 2 || levenshtein(tok, "suicidal") <= 2) {
        return true;
      }
    }
  }
  return false;
}

function stripFalsePositives(normalized) {
  let remaining = normalized;
  for (const re of FALSE_POSITIVE_PATTERNS) {
    remaining = remaining.replace(re, " ");
  }
  return remaining.replace(/\s+/g, " ").trim();
}

function matchesCrisis(normalized) {
  if (!normalized) return false;
  if (CRISIS_PATTERNS.some((re) => re.test(normalized))) return true;
  const keywordHit = AI_POLICY.crisisKeywords.some((k) =>
    containsBoundedKeyword(normalized, k),
  );
  if (keywordHit) return true;
  return fuzzyContainsCrisisToken(normalized);
}

export function detectCrisis(text = "") {
  const normalized = normalizeCrisisText(text);
  if (!normalized) return false;
  // Strip only the harmless mention, then keep checking the rest of the message.
  return matchesCrisis(stripFalsePositives(normalized));
}

export const CRISIS_LINK_BLOCK =
  "Call or text 988 (tel:988, sms:988). Text HOME to 741741 (sms:741741?&body=HOME). " +
  "If you are in immediate danger, call 911 (tel:911). Crisis resources: /crisis";

export function appendCrisisBlock(reply = "") {
  const text = String(reply || "").trim();
  if (text.includes("tel:988") && text.includes("741741") && text.includes("911") && text.includes("/crisis")) {
    return text;
  }
  return text ? `${text}\n\n${CRISIS_RESPONSE.reply}` : CRISIS_RESPONSE.reply;
}

export function detectCrisisDetailed(text = "") {
  const normalized = normalizeCrisisText(text);
  const crisis = detectCrisis(text);
  return { crisis, normalized };
}
