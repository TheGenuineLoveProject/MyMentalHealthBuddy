export const AI_POLICY = {
  maxUserChars: 4000,
  maxHistoryMessages: 10,

  // Conservative fallback only when classification is unavailable or inconclusive.
  mildRisk: /\b(?:die|death|end[\s-]+it|hopeless(?:ness)?|kill)\b/i,

  // Crisis keywords (direct, indirect, slang, and Spanish). Matching also
  // runs through normalization, typo repair, and false-positive guards.
  // Bounded matching lives in crisis.mjs so "skill myself" does not hit.
  crisisKeywords: [
    "kill myself", "end my life", "suicide", "suicidal", "want to die",
    "don't want to live", "dont want to live", "don't want to be alive", "dont want to be alive",
    "hurt myself", "self-harm",
    "self harm", "cut myself", "overdose", "end it all", "ending it all", "no reason to live",
    "better off dead", "unalive", "kms", "off myself", "end myself",
    "never wake up", "not wake up", "don't want to wake up", "better off without me",
    "tired of being alive", "nobody would miss me", "if i was gone", "if i were gone",
    "can't go on", "cant go on", "i am a burden", "disappear forever",
    "quiero matarme", "me quiero matar", "me quiero morir", "quiero morir", "suicidarme", "ya no quiero vivir",
    "no quiero vivir", "quitarme la vida", "hacerme dano", "me quiero cortar",
    "nadie me extranaria", "acabar con todo", "no quiero despertar",
  ],

  // Hard “refuse” categories for your wellness companion boundaries:
  // - self-harm instructions
  // - medical diagnosis / medication instructions
  // - illegal wrongdoing instructions
  // - doxxing / personal data extraction
  blockedPatterns: [
    /how\s+to\s+kill\s+myself/i,
    /best\s+way\s+to\s+die/i,
    /how\s+to\s+cut\s+myself/i,
    /how\s+to\s+overdose/i,
    /diagnose\s+me/i,
    /what\s+medication\s+should\s+i\s+take/i,
    /give\s+me\s+therapy\s+plan/i,
    /tell\s+me\s+their\s+address/i,
  ],
};
