import { createLazyOpenAI } from "./lazyOpenAI.mjs";

export const getOpenAIClient = createLazyOpenAI(() => ({
  apiKey: process.env.OPENAI_API_KEY || process.env.AI_INTEGRATIONS_OPENAI_API_KEY
}));