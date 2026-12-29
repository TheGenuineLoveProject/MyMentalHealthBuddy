import OpenAI from "openai";

// No provider construction or network activity at module import.
export function createLazyOpenAI(options) {
  let client;
  return function getClient() {
    const configured = options();
    if (!configured.apiKey) return null;
    if (!client) client = new OpenAI(configured);
    return client;
  };
}

export function providerUnavailable(res) {
  return res.status(503).json({
    ok: false,
    code: "AI_PROVIDER_UNAVAILABLE",
    error: "AI service is unavailable. Please try again later.",
  });
}
