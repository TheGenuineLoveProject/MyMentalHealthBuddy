import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CHAT_FAILURE_REPLY,
  DEFAULT_CHAT_MODEL,
  FALLBACK_CHAT_MODEL,
  openAIBaseHost,
  resolveChatModel,
  resolveFallbackModel,
  resolveOpenAIBaseURL,
} from "../server/ai/modelConfig.mjs";
import { createChatQuota } from "../server/utils/chatQuota.mjs";
import { getProviderPolicy } from "../server/ai/providerPolicy.mjs";
import { CRISIS_COPY, CRISIS_COUNSELOR_LINE, CRISIS_LINE } from "../shared/crisisCopy.mjs";

test("chat defaults to current mini-class and fallback models", () => {
  assert.equal(DEFAULT_CHAT_MODEL, "gpt-6-luna");
  assert.equal(FALLBACK_CHAT_MODEL, "gpt-6.1-terra");
  assert.equal(resolveChatModel({}), "gpt-6-luna");
  assert.equal(resolveFallbackModel({}), "gpt-6.1-terra");
  assert.equal(resolveChatModel({ AI_MODEL: "custom-model" }), "custom-model");
  assert.equal(resolveFallbackModel({ OPENAI_FALLBACK_MODEL: "other-model" }), "other-model");
  assert.equal(getProviderPolicy().model === "gpt-4o-mini", false);
});

test("chat uses the standard OpenAI host unless OPENAI_BASE_URL is set", () => {
  assert.equal(resolveOpenAIBaseURL({ AI_INTEGRATIONS_OPENAI_BASE_URL: "https://modelfarm.replit.dev/v1" }), undefined);
  assert.equal(openAIBaseHost({ AI_INTEGRATIONS_OPENAI_BASE_URL: "https://modelfarm.replit.dev/v1" }), "api.openai.com");
  assert.equal(resolveOpenAIBaseURL({ OPENAI_BASE_URL: "https://example.test/v1" }), "https://example.test/v1");
  assert.equal(openAIBaseHost({ OPENAI_BASE_URL: "https://example.test/v1" }), "example.test");
});

test("a failed AI reply does not consume the free daily chat allowance", () => {
  const reserve = createChatQuota({ FREE_DAILY_MESSAGE_LIMIT: "1" });
  const identity = { userId: "free-user", ip: "192.0.2.8" };
  assert.equal(reserve(identity), null);
  reserve.release(identity);
  assert.equal(reserve(identity), null);
  assert.equal(reserve(identity)?.error, "free_limit");
});

test("chat failure copy includes 988, 741741, 911, and /crisis", () => {
  assert.match(CHAT_FAILURE_REPLY, /988/);
  assert.match(CHAT_FAILURE_REPLY, /741741/);
  assert.match(CHAT_FAILURE_REPLY, /911/);
  assert.match(CHAT_FAILURE_REPLY, /\/crisis/);
  const orchestrator = readFileSync(new URL("../server/ai/orchestrator.mjs", import.meta.url), "utf8");
  const route = readFileSync(new URL("../server/routes/ai.mjs", import.meta.url), "utf8");
  assert.match(orchestrator, /CHAT_FAILURE_REPLY/);
  assert.match(CHAT_FAILURE_REPLY, /Or text HOME to 741741 \(Crisis Text Line\)/);
  assert.equal(CHAT_FAILURE_REPLY.includes(CRISIS_COPY), true);
  assert.equal(CHAT_FAILURE_REPLY.includes(CRISIS_COUNSELOR_LINE), true);
  assert.equal(CHAT_FAILURE_REPLY.indexOf(CRISIS_LINE) < CHAT_FAILURE_REPLY.indexOf("741741"), true);
  assert.doesNotMatch(CHAT_FAILURE_REPLY, /press 3/i);
  assert.match(CHAT_FAILURE_REPLY, /call 911/);
  assert.doesNotMatch(orchestrator, /error: aiResult\.error/);
  assert.match(route, /reserveChat\.release/);
  assert.match(route, /CHAT_FAILURE_REPLY/);
  assert.doesNotMatch(route, /Internal server error/);
  assert.match(route, /status\(503\)/);
  assert.match(orchestrator, /status: 503/);
  assert.match(route, /\[redacted\]/);
  assert.match(readFileSync(new URL("../client/src/App.jsx", import.meta.url), "utf8"), /path="\/crisis"/);
});
