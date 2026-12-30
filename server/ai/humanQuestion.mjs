export const AI_IDENTITY_REPLY =
  "Lumi is an AI, not a person or therapist. I can offer educational wellness conversation and reflection prompts. I cannot provide therapy, diagnosis, or treatment. If you need a person, a licensed professional or crisis resources can help. In crisis or thinking about suicide? Call or text 988 (Suicide & Crisis Lifeline, US). In an emergency, call 911. Or text HOME to 741741 (Crisis Text Line).";

const HUMAN_QUESTION = /\b((are|r) you|is (this|lumi|it)) (a |an )?(human|person|real( person)?|alive|bot|ai|artificial intelligence|therapist|counselor|doctor)\b|\bam i (talking|speaking|chatting) (to|with) (a |an )?(human|person|bot|ai|real person)\b/i;

export function asksIfHuman(text = "") {
  return HUMAN_QUESTION.test(String(text || ""));
}
