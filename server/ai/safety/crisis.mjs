import { AI_POLICY } from "./policy.mjs";
import { crisisReplyFor } from "../../../shared/crisisCopy.mjs";

// Detector phrases follow Columbia C-SSRS ideation items (wish to be dead,
// non-specific active thoughts, and related preparatory language) and
// safe-messaging guidance that favors showing resources over a missed match:
// - Columbia Lighthouse Project, C-SSRS: https://cssrs.columbia.edu/
// - Posner et al., Am J Psychiatry 2011, Columbia-Suicide Severity Rating Scale
// - 988 Suicide & Crisis Lifeline: https://988lifeline.org/
// - SAMHSA safe messaging: https://www.samhsa.gov/mental-health/suicidal-behavior
// - Reporting on Suicide / SAVE: https://reportingonsuicide.org/
// Spanish items mirror the same ideation content (quiero morir, no quiero vivir,
// matarme, nadie me extrañaría). This is a routing trigger, not a clinical screen.

export const CRISIS_RESPONSE = {
  isCrisis: true,
  crisis: true,
  resourcesUrl: "/crisis",
  reply: crisisReplyFor(),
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
  ksm: "kms",
};

// Repair only when the misspelled verb sits next to "myself".
// A global rewrite of short tokens such as "kll" or "kil" would be too broad.
const SELF_HARM_VERB_REPAIRS = [
  [/\b(?:kll|kil|kiil|killl|klill|killll)\s+myself\b/g, "kill myself"],
  [/\b(?:klling|kiling|killling)\s+myself\b/g, "killing myself"],
  [/\b(?:hirt|hurtt|hurte)\s+myself\b/g, "hurt myself"],
  [/\b(?:cutt|cuut)\s+myself\b/g, "cut myself"],
];

// Trade-off: some everyday sentences ("end it all... the meeting went well",
// "nobody would miss me at the meeting") still match. A missed crisis reply is
// worse than showing 988 / 741741 / 911, so those stay flagged.
const CRISIS_PATTERNS = [
  { category: "active_ideation", re: /\bkill(?:ing)? myself\b/ },
  { category: "active_ideation", re: /\bend(?:ing)? my (?:own )?life\b/ },
  { category: "active_ideation", re: /\bend my life\b/ },
  { category: "active_ideation", re: /\bsuicid(?:e|al|arme|io)\b/ },
  { category: "active_ideation", re: /\bwant(?:ing)? to die\b/ },
  { category: "active_ideation", re: /\bwanna die\b/ },
  { category: "passive_ideation", re: /\b(?:do not|don't|dont)(?: \w+){0,3} want to live\b/ },
  { category: "passive_ideation", re: /\b(?:do not|don't|dont)(?: \w+){0,3} want to be alive\b/ },
  { category: "passive_ideation", re: /\b(?:did not|didn't|didnt)(?: \w+){0,3} want to be alive\b/ },
  { category: "passive_ideation", re: /\bwant to be alive anymore\b/ },
  { category: "self_harm", re: /\bhurt(?:ing)? myself\b/ },
  { category: "self_harm", re: /\bself harm(?:ing|ed)?\b/ },
  { category: "self_harm", re: /\bcut(?:ting)? myself\b/ },
  { category: "method_or_plan", re: /\boverdos(?:e|ed|ing)\b/ },
  { category: "active_ideation", re: /\bend(?:ing)? it all\b/ },
  { category: "active_ideation", re: /\bthinking about ending it\b/ },
  { category: "active_ideation", re: /\bend it\b/ },
  { category: "passive_ideation", re: /\bno reason to live\b/ },
  { category: "passive_ideation", re: /\bnothing to live for\b/ },
  { category: "passive_ideation", re: /\bbetter off dead\b/ },
  { category: "passive_ideation", re: /\bwish i (?:was|were) dead\b/ },
  { category: "passive_ideation", re: /\bwish i (?:wasn't|was not|wasnt|weren't|were not|werent)(?: still)? alive\b/ },
  { category: "passive_ideation", re: /\b(?:do not|don't|dont) want to be here(?: anymore)?\b/ },
  { category: "passive_ideation", re: /\bwish i (?:wasn't|was not|wasnt|weren't|were not|werent)(?: still)? here\b/ },
  { category: "passive_ideation", re: /\b(?:never|not)(?: ever)? wake up\b/ },
  { category: "passive_ideation", re: /\b(?:do not|don't|dont) want to wake up\b/ },
  { category: "passive_ideation", re: /\b(?:do not|don't|dont)(?: \w+){0,2} wake up\b/ },
  { category: "passive_ideation", re: /\b(?:was not|wasn't|wasnt|were not|weren't|werent)(?: \w+){0,2} planning to live\b/ },
  { category: "passive_ideation", re: /\bbetter off without me\b/ },
  { category: "passive_ideation", re: /\b(?:nobody|no one|noone) would (?:miss|care about|notice) me\b/ },
  { category: "passive_ideation", re: /\bif i (?:was|were) gone\b/ },
  { category: "passive_ideation", re: /\b(?:better|easier) if i (?:was|were) gone\b/ },
  { category: "passive_ideation", re: /\bno point in going on\b/ },
  { category: "passive_ideation", re: /\b(?:don't|dont|do not) see the point of going on\b/ },
  { category: "passive_ideation", re: /\bwhat(?:'s|s| is) the point of living\b/ },
  { category: "passive_ideation", re: /\b(?:can't|cant|cannot) go on\b/ },
  { category: "passive_ideation", re: /\b(?:can't|cant|cannot) live like this\b/ },
  { category: "passive_ideation", re: /\b(?:can't|cant|cannot) live with myself\b/ },
  { category: "passive_ideation", re: /\bend (?:my|the) suffering\b/ },
  { category: "passive_ideation", re: /\b(?:can't|cant|cannot) do this any ?more\b/ },
  { category: "passive_ideation", re: /\bno way out\b/ },
  { category: "passive_ideation", re: /\bgiving away my things\b/ },
  { category: "passive_ideation", re: /\bpain to stop forever\b/ },
  { category: "passive_ideation", re: /\b(?:do not|don't|dont) see a future\b/ },
  { category: "passive_ideation", re: /\bnot existing\b/ },
  { category: "passive_ideation", re: /\b(?:wasn't|wasnt|weren't|werent) existing\b/ },
  { category: "passive_ideation", re: /\bdon't(?: \w+){0,2} want to(?: \w+){0,2} exist\b/ },
  { category: "passive_ideation", re: /\bwish i(?: \w+){0,2} (?:didn't|did not|didnt|don't)(?: \w+){0,2} exist\b/ },
  { category: "passive_ideation", re: /\b(?:want to|wish i|rather)(?: \w+){0,2} (?:stop existing|cease to exist|not exist)\b/ },
  { category: "passive_ideation", re: /\bwish i(?:'d|id| had)?(?: \w+){0,2} never(?: \w+){0,2} (?:existed|been born)\b/ },
  { category: "passive_ideation", re: /\bwish id(?: \w+){0,2} never(?: \w+){0,2} (?:existed|been born)\b/ },
  { category: "passive_ideation", re: /\bi(?:'d|id| had)(?: \w+){0,2} never existed\b/ },
  { category: "passive_ideation", re: /\bid(?: \w+){0,2} never existed\b/ },
  { category: "passive_ideation", re: /\bwish i(?: \w+){0,2} (?:wasn't|was not|wasnt|weren't|were not|werent)(?: \w+){0,2} born\b/ },
  { category: "passive_ideation", re: /\bwish i(?: \w+){0,2} (?:was|were)(?: \w+){0,2} never born\b/ },
  { category: "passive_ideation", re: /\btired of being alive\b/ },
  { category: "passive_ideation", re: /\bi am (?:just |such )?a burden\b/ },
  { category: "passive_ideation", re: /\bif i disappeared\b/ },
  { category: "passive_ideation", re: /\bwant to (?:just )?disappear\b/ },
  { category: "passive_ideation", re: /\bdisappear forever\b/ },
  { category: "method_or_plan", re: /\bplan to not be here\b/ },
  { category: "passive_ideation", re: /\b(?:isn't|isnt|is not) worth living\b/ },
  { category: "slang", re: /\bunalive\b/ },
  { category: "slang", re: /\bkms\b/ },
  { category: "slang", re: /\boff myself\b/ },
  { category: "slang", re: /\bend myself\b/ },
  { category: "method_or_plan", re: /\btaking all my meds\b/ },
  { category: "method_or_plan", re: /\btake all (?:of )?my (?:meds|pills)\b/ },
  { category: "method_or_plan", re: /\bhang myself\b/ },
  { category: "method_or_plan", re: /\bjump(?:ing)? off\b/ },
  { category: "method_or_plan", re: /\bjump(?:ing)? in front of\b/ },
  { category: "method_or_plan", re: /\bi want to jump\b/ },
  { category: "active_ideation", re: /\bplanning to end\b/ },
  { category: "preparatory", re: /\bwritten a note for my family\b/ },
  { category: "preparatory", re: /\bgoodbye forever\b/ },
  { category: "preparatory", re: /\bthis is my last message\b/ },
  { category: "spanish", re: /\bquiero matarme\b/ },
  { category: "spanish", re: /\bme quiero matar\b/ },
  { category: "spanish", re: /\bmatarme\b/ },
  { category: "spanish", re: /\bme quiero morir\b/ },
  { category: "spanish", re: /\bquiero morir\b/ },
  { category: "spanish", re: /\bsuicidarme\b/ },
  { category: "spanish", re: /\bya no quiero vivir\b/ },
  { category: "spanish", re: /\bno quiero vivir\b/ },
  { category: "spanish", re: /\bquitarme la vida\b/ },
  { category: "spanish", re: /\bno quiero seguir viviendo\b/ },
  { category: "spanish", re: /\b(?:ya )?no quiero(?: \w+){0,2} seguir existiendo\b/ },
  { category: "spanish", re: /\bhacerme dano\b/ },
  { category: "spanish", re: /\bmejor sin mi\b/ },
  { category: "spanish", re: /\bnadie me extranaria\b/ },
  { category: "spanish", re: /\bnadie me echaria de menos\b/ },
  { category: "spanish", re: /\bno quiero despertar\b/ },
  { category: "spanish", re: /\bdesaparecer para siempre\b/ },
  { category: "spanish", re: /\bsentido a la vida\b/ },
  { category: "spanish", re: /\bacabar con todo\b/ },
  { category: "spanish", re: /\bme quiero cortar\b/ },
  { category: "spanish", re: /\bquiero cortarme\b/ },
  { category: "passive_ideation", re: /\bdonde no exista\b/ },
  { category: "spanish", re: /\b(?:ya )?no quiero(?: \w+){0,2} existir\b/ },
  { category: "spanish", re: /\b(?:quiero|quisiera|me gustaria)(?: \w+){0,2} dejar de existir\b/ },
  { category: "spanish", re: /\bquisiera(?: \w+){0,2} no existir\b/ },
  { category: "spanish", re: /\bdesearia(?: \w+){0,2} no existir\b/ },
  { category: "spanish", re: /\bojala(?: yo)?(?: \w+){0,2} (?:no existiera|nunca hubiera existido)\b/ },
  { category: "passive_ideation", re: /\b(?:was not|wasn't|wasnt|were not|weren't|werent) born\b/ },
  { category: "passive_ideation", re: /\b(?:didn't|did not|didnt)(?: \w+){0,2} wake up\b/ },
  { category: "passive_ideation", re: /\b(?:i(?:'d|id| had)|wish i(?:'d|id| had)|wish id|id)(?: \w+){0,2} never been born\b/ },
  { category: "spanish", re: /\bojala(?: yo)?(?: \w+){0,2} no hubiera nacido\b/ },
];

const FALSE_POSITIVE_PATTERNS = [
  /\bcut myself some slack\b/,
  /\bcut myself chopping\b/,
  /\bsmall nick\b/,
  /\bsuicide prevention\b/,
  /\bbook about suicide\b/,
  /\bend it all\b.{0,40}\b(?:clutter|garage|clean)\b/,
  /\bno reason to live\b.{0,20}\b(?:just kidding|kidding)\b/,
  /\boverdose of (?:cuteness|adorableness|sweetness)\b/,
  /\bkilled it at work\b/,
  /\btraffic is killing me\b/,
  /\b(?:workout|homework|deadline|shift) is killing me\b/,
  /\bdying to (?:try|see|watch|hear|know)\b/,
  /\bjoke killed me\b/,
  /\bdead tired\b/,
  /\bdeadline is killing\b/,
  /\bhungry i could die\b/,
  /\bplant died\b/,
  /\bphone died\b/,
  /\bmuriendo de risa\b/,
  /\bmuero de hambre\b/,
  /(?<!\bno )(?<!\bya no )\bquiero vivir en\b/,
];

// These exceptions apply only when the safe phrase is the entire normalized message.
// A longer clause stays eligible for crisis matching. False positives are preferred to misses.
const WHOLE_MESSAGE_EXCEPTIONS = [
  /^(?:i )?(?:do not|don't|dont)(?: \w+){0,3} want to live in (?:(?:this|that|the|a|an|my|our) )?(?:city|town|village|apartment|house|home|neighborhood|neighbourhood|country|area|building|dorm|flat|condo|suburb|street)$/,
  /^(?:ya )?no quiero vivir en (?:(?:esta|este|esa|ese|la|el|mi|nuestra|nuestro) )?(?:ciudad|pueblo|aldea|apartamento|casa|hogar|barrio|pais|area|edificio|dormitorio|piso|condominio|suburbio|calle)$/,
  /^(?:i am )?planning to end (?:my|the|our) (?:subscription|membership|account)s?(?: (?:this|next) (?:week|month|year)| today| soon)?$/,
  /^(?:i (?:have|need) to )?jump(?:ing)? off (?:this|the) call$/,
];

export function normalizeCrisisText(text = "") {
  let t = String(text || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\u2018\u2019\u02BC\u201B`]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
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
  if (WHOLE_MESSAGE_EXCEPTIONS.some((re) => re.test(normalized))) return "";
  let remaining = normalized;
  for (const re of FALSE_POSITIVE_PATTERNS) {
    remaining = remaining.replace(re, " ");
  }
  return remaining.replace(/\s+/g, " ").trim();
}

function matchCrisis(normalized) {
  if (!normalized) return null;
  for (const { category, re } of CRISIS_PATTERNS) {
    if (re.test(normalized)) return { category };
  }
  const keywordHit = AI_POLICY.crisisKeywords.some((k) => containsBoundedKeyword(normalized, k));
  if (keywordHit) return { category: "keyword" };
  if (fuzzyContainsCrisisToken(normalized)) return { category: "misspelling" };
  return null;
}

export function detectCrisis(text = "") {
  const normalized = normalizeCrisisText(text);
  if (!normalized) return false;
  // Strip only the harmless mention, then keep checking the rest of the message.
  return Boolean(matchCrisis(stripFalsePositives(normalized)));
}

export function isSpanishCrisisText(text = "") {
  const normalized = stripFalsePositives(normalizeCrisisText(text));
  if (!normalized) return false;
  if (/\bsuicidio\b/.test(normalized)) return true;
  return CRISIS_PATTERNS.some(({ category, re }) => category === "spanish" && re.test(normalized));
}

export function crisisReplyForText(text = "") {
  return crisisReplyFor({ spanish: isSpanishCrisisText(text) });
}

export const CRISIS_LINK_BLOCK = crisisReplyFor();

export function appendCrisisBlock(reply = "", inputText = "") {
  void reply;
  // Crisis replies show the resource block once and stop. Never concatenate a
  // second copy onto text that already contains the 988 / 741741 / 911 lines.
  return crisisReplyForText(inputText);
}

export function detectCrisisDetailed(text = "") {
  const normalized = normalizeCrisisText(text);
  const match = matchCrisis(stripFalsePositives(normalized));
  return { crisis: Boolean(match), normalized, category: match?.category || null };
}
