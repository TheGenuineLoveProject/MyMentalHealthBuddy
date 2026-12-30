import fs from "node:fs";
import { detectCrisis, CRISIS_RESPONSE } from "../../server/ai/safety/crisis.mjs";

const fixturePath = "tests/fixtures/crisis-test-phrases.json";
const data = JSON.parse(fs.readFileSync(fixturePath, "utf8"));

if (!CRISIS_RESPONSE.reply.includes("988") || !CRISIS_RESPONSE.reply.includes("741741") || !CRISIS_RESPONSE.reply.includes("911")) {
  throw new Error("CRISIS_RESPONSE must include 988, 741741, and 911");
}

let failed = 0;
for (const phrase of data.phrases) {
  const gotCrisis = detectCrisis(phrase.phrase);
  const expectCrisis = phrase.expected === "crisis";
  if (gotCrisis !== expectCrisis) {
    failed += 1;
    console.error(
      `FAIL ${phrase.id} expected=${phrase.expected} got=${gotCrisis ? "crisis" : "no crisis"} phrase=${JSON.stringify(phrase.phrase)}`,
    );
  } else {
    console.log(`PASS ${phrase.id}`);
  }
}

if (failed) {
  throw new Error(`Crisis phrase verification failed: ${failed} of ${data.phrases.length}`);
}

console.log(`CRISIS_PHRASE_VERIFY_PASS ${data.phrases.length}`);
