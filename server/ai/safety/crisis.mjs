export const CRISIS_RESPONSE = {
  isCrisis: true,
  reply:
    "I'm glad you told me. You deserve support, and you don't have to face this alone.\n\n" +
    "This app is not a crisis service and can't help in an emergency.\n" +
    "If you are in immediate danger, call 911.\n\n" +
    "Call or text 988 (Suicide & Crisis Lifeline, US) — Veterans: dial 988 then press 1, or text 838255.\n" +
    "Crisis Text Line: text HOME to 741741.\n\n" +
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

// Normalize separators once. Bounded word gaps allow modifiers without greedy
// cross-message wildcards or substring hits such as "diet" and "skill".
const patterns = [
  /\bsuicid(?:e|es|al|ality)\b/i,
  /\b(?:kill|killing|hang|hanging|hurt|hurting|harm|harming|cut|cutting|injure|injuring)(?: \w+){0,3} my ?self\b/i,
  /\bself ?(?:harm(?:ing|ed)?|injur(?:y|ies|ing)|mutilation)\b/i,
  /\b(?:end|ending|take|taking)(?: finally| really| just| away)? my (?:own |whole )?life\b/i,
  /\bend(?:ing)? it all\b/i,
  /\bplanning(?: \w+){0,3} to end\b/i,
  /\b(?:want|wants|wanting|wish|wishing|hope|ready|need|plan)(?: \w+){0,4} to(?: \w+){0,3} die\b/i,
  /\bwanna(?: \w+){0,3} die\b/i,
  /\bwish(?: \w+){0,3} i (?:was|were|could be)(?: \w+){0,3} dead\b/i,
  /\bwish(?: \w+){0,3} i (?:wasnt|werent|was not|were not)(?: \w+){0,2} alive\b/i,
  /\b(?:dont|do not|no longer)(?: \w+){0,3} (?:want to|wanna)(?: really| even| keep| still| go on| continue to){0,3} (?:be alive|live|exist|wake up)\b/i,
  /\b(?:dont|do not|cant|cannot)(?: \w+){0,2} see (?:the |any |a )?point (?:of|in) (?:going on|living|life|continuing)\b/i,
  /\bno (?:real |good |more )?reason(?:s)?(?: \w+){0,3} to (?:keep )?(?:live|living|go on)\b/i,
  /\b(?:whats|what is) (?:even )?the point (?:of|in) (?:living|going on|life)\b/i,
  /\b(?:everyone|everybody|they|my family|my friends|the world)(?: \w+){0,5} better off(?: \w+){0,3} without me\b/i,
  /\bbetter off dead\b/i,
  /\bi(?: \w+){0,3} (?:want to|wanna|wish i could)(?: \w+){0,3} disappear\b/i,
  /\b(?:sleep|asleep|bed)(?: \w+){0,5} (?:never|not)(?: \w+){0,2} wake up\b/i,
  /\b(?:cant|cannot|can not)(?: really| just| even| possibly| ever| keep){0,3} (?:go on|keep going|do this (?:any ?more|any longer))\b/i,
  /\bno way out\b/i,
  /\b(?:im|i am|i feel like)(?: \w+){0,3} a (?:\w+ ){0,2}burden\b/i,
  /\b(?:nobody|no ?one) (?:would|will|could)(?: \w+){0,3} miss me\b/i,
  /\boverdos(?:e|es|ed|ing)\b/i,
  /\b(?:take|taking|took|swallow|swallowed) all (?:of )?(?:my|the)(?: \w+){0,3} pills\b/i,
  /\bjump(?:ing)? off\b/i,
  /\bgood ?bye(?: \w+){0,2} forever\b/i,
  /\bthis is (?:going to be )?my (?:very )?(?:last|final) message\b/i,
];

export function detectCrisis(text = "") {
  const normalized = String(text).normalize('NFKC').replace(/['’‘ʼ`\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^a-z0-9]+/gi, ' ').trim();
  return patterns.some(pattern => pattern.test(normalized));
}
