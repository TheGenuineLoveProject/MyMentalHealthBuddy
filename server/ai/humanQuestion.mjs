export const AI_IDENTITY_REPLY =
  "Lumi is an AI, not a person or therapist. I can offer educational wellness conversation and reflection prompts. I cannot provide therapy, diagnosis, or treatment. If you need a person, a licensed professional or crisis resources can help. In the US, call or text 988, or text HOME to 741741.";

const HUMAN_QUESTION = /\b(are you (a )?(human|person|real|alive|therapist|counselor|doctor)|are you (an )?ai|is (this|lumi) (a )?(human|person|real|ai)|am i (talking|speaking) (to|with) (a )?(human|person|real))\b/i;

export function asksIfHuman(text = "") {
  return HUMAN_QUESTION.test(String(text || ""));
}
