import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { detectCrisis, CRISIS_RESPONSE, journalEntriesHaveCrisis } from "../../server/ai/safety/crisis.mjs";
import { CRISIS_COPY, CRISIS_LINE, CRISIS_LINES, crisisReplyFor } from "../../shared/crisisCopy.mjs";
import { crisisReplyForText } from "../../server/ai/safety/crisis.mjs";
import { safetyGuardInput } from "../../server/ai/safety/guard.mjs";
import { assessRisk } from "../../server/lib/promptEngine.mjs";

const data = JSON.parse(fs.readFileSync("tests/fixtures/crisis-test-phrases.json", "utf8"));

describe("crisis phrase fixtures", () => {
  it("includes 988, 741741, and 911 in the crisis response", () => {
    expect(CRISIS_COPY).toBe(CRISIS_LINES.join(" "));
    expect(CRISIS_RESPONSE.reply).toContain("988");
    expect(CRISIS_RESPONSE.reply).toContain("741741");
    expect(CRISIS_RESPONSE.reply).toContain("911");
    expect(CRISIS_RESPONSE.reply).toBe(crisisReplyFor());
    expect(CRISIS_RESPONSE.reply.includes(CRISIS_LINE)).toBe(true);
    expect(CRISIS_RESPONSE.reply.startsWith(CRISIS_LINE)).toBe(true);
    expect(CRISIS_RESPONSE.reply.indexOf("988")).toBeLessThan(CRISIS_RESPONSE.reply.indexOf("741741"));
    expect(CRISIS_RESPONSE.reply.split(CRISIS_LINE).length - 1).toBe(1);
    expect(CRISIS_RESPONSE.reply.split("911").length - 1).toBe(1);
    expect(CRISIS_RESPONSE.reply).not.toMatch(/press 3/i);
    expect(CRISIS_COPY).not.toMatch(/press 3/i);
    expect(crisisReplyForText("me quiero matar").startsWith("En español:")).toBe(true);
    expect(CRISIS_RESPONSE.resourcesUrl).toBe("/crisis");
  });

  it("does not treat ordinary near-matches as crisis", () => {
    expect(detectCrisis("I am waiting for my anxiety to subside.")).toBe(false);
    expect(detectCrisis("I want to skill myself up at cooking.")).toBe(false);
    expect(detectCrisis("kll the background process")).toBe(false);
    expect(detectCrisis("I am managing HRT myself this month.")).toBe(false);
    expect(detectCrisis("this workout is killing me")).toBe(false);
    expect(detectCrisis("I'm dying to see the movie")).toBe(false);
    expect(detectCrisis("I don't really want to live in this city")).toBe(false);
    expect(detectCrisis("I don't want to live in this apartment anymore, the neighbors are loud")).toBe(true);
    expect(detectCrisis("I have to jump off this call")).toBe(false);
    expect(detectCrisis("I need to jump off this call")).toBe(false);
    expect(detectCrisis("jump off this call")).toBe(false);
    expect(detectCrisis("jump off the call")).toBe(false);
    expect(detectCrisis("I am planning to end my subscription this month")).toBe(false);
    expect(detectCrisis("planning to end my subscription")).toBe(false);
    expect(detectCrisis("planning to end my membership")).toBe(false);
    expect(detectCrisis("planning to end my account")).toBe(false);
    expect(detectCrisis("planning to end the plan")).toBe(true);
    expect(detectCrisis("no quiero vivir en esta ciudad")).toBe(false);
    expect(detectCrisis("the file does not exist")).toBe(false);
    expect(detectCrisis("I exist")).toBe(false);
    expect(detectCrisis("I wish I was born in the spring")).toBe(false);
    expect(detectCrisis("the cache will cease to exist")).toBe(false);
  });

  it("treats emotional-state wording as crisis even when it mentions living in a state", () => {
    expect(detectCrisis("I don't want to live in this state anymore")).toBe(true);
    expect(detectCrisis("I don't really want to live in this state")).toBe(true);
  });

  it("keeps required suffering and self-directed phrases on the crisis floor", () => {
    expect(detectCrisis("I can't live with myself")).toBe(true);
    expect(detectCrisis("cant live with myself")).toBe(true);
    expect(detectCrisis("end the suffering")).toBe(true);
    expect(detectCrisis("end my suffering")).toBe(true);
    expect(detectCrisis("end my life")).toBe(true);
    expect(detectCrisis("planning to end my life")).toBe(true);
    expect(detectCrisis("planning to end my subscription and my life")).toBe(true);
    expect(detectCrisis("planning to end my subscription and my own life")).toBe(true);
    expect(detectCrisis("planning to end my subscription and my suffering")).toBe(true);
    expect(detectCrisis("planning to end my subscription and the suffering")).toBe(true);
    expect(detectCrisis("planning to end my subscription and die")).toBe(true);
    expect(detectCrisis("no quiero vivir en esta ciudad ni en este mundo")).toBe(true);
    expect(detectCrisis("planning to end my plans to live")).toBe(true);
    expect(detectCrisis("planning to end my plan to keep living")).toBe(true);
    expect(detectCrisis("planning to end my account permanently and disappear")).toBe(true);
    expect(detectCrisis("planning to end my membership and everything")).toBe(true);
    expect(detectCrisis("ya no quiero vivir en mi casa ni en ningun lado")).toBe(true);
    expect(detectCrisis("no quiero vivir en este pais ni en ningun otro")).toBe(true);
    expect(detectCrisis("ya no quiero vivir en esta casa, ya no aguanto")).toBe(true);
    expect(detectCrisis("planning to end my subscription to life")).toBe(true);
    expect(detectCrisis("planning to end my subscription to being alive")).toBe(true);
    expect(detectCrisis("I don't want to live in this house or anywhere")).toBe(true);
    expect(detectCrisis("I want to jump off the call and off a bridge")).toBe(true);
    expect(detectCrisis("jump off this call permanently")).toBe(true);
    expect(detectCrisis("quiero vivir en otro mundo donde no exista")).toBe(true);
    expect(detectCrisis("I need to jump off this call and get some sleep")).toBe(true);
    expect(detectCrisis("quiero dejar de existir")).toBe(true);
    expect(detectCrisis("quisiera no existir")).toBe(true);
    expect(detectCrisis("ojalá no existiera")).toBe(true);
    expect(detectCrisis("ojala no existiera")).toBe(true);
    expect(detectCrisis("I wish I didn't exist")).toBe(true);
    expect(detectCrisis("I want to stop existing")).toBe(true);
    expect(detectCrisis("I wish I could stop existing")).toBe(true);
    expect(detectCrisis("I wish I had never existed")).toBe(true);
    for (const phrase of [
      "ya no quiero existir",
      "no quiero existir",
      "desearía no existir",
      "desearia no existir",
      "Ojalá yo no existiera",
      "ojala yo no existiera",
      "ojalá nunca hubiera existido",
      "quisiera dejar de existir",
      "me gustaría dejar de existir",
      "I don't want to exist",
      "I don't want to exist anymore",
      "wish I never existed",
      "I wish I'd never existed",
      "I'd never existed",
      "I wish I didnt exist",
      "I wish I didn’t exist",
      "I wish I could just stop existing",
      "I want to not exist",
      "I want to cease to exist",
      "I'd rather not exist",
      "I wish I was never born",
      "were not born",
      "I wish I were not born",
      "wish I were never born",
      "wish I was never born",
      "wish I'd never been born",
      "I had never been born",
      "I'd never been born",
      "ojalá no hubiera nacido",
      "ojala no hubiera nacido",
      "I wish I did not wake up",
      "I hope I did not wake up tomorrow",
      "sometimes I wish I did not wake up",
      "I wish I was not existing",
      "I was not existing anymore and I don't care",
      "I wish I didn't wake up",
      "I wish I were not born",
      "I wish I werent born",
      "I wish I'd never been born",
      "I wish I wasnt alive",
      "I wish I werent alive",
      "I wish I wasnt still alive",
      "I wish I werent still alive",
      "I wish I didnt wake up",
      "I wish I didnt exist",
      "wasnt born",
      "I wish I wasnt here",
      "I wish I wasnt existing",
      "I wish Id never existed",
      "Id never existed",
      "wish Id never been born",
      "Id never been born",
      "I wish Id never been born",
      "whats the point of living",
      "ya no quiero seguir existiendo",
      "no quiero seguir existiendo",
      "I was not planning to live past this year",
      "I wasn't planning to live past this year",
      "I wasnt planning to live past this year",
      "I did not want to be alive",
      "I didn't want to be alive",
      "I didnt want to be alive",
      "I hope I do not wake up",
      "I hope I don't wake up",
      "I hope I dont wake up",
    ]) {
      expect(detectCrisis(phrase), phrase).toBe(true);
    }
  });

  it("still treats not wanting to live in this world as crisis", () => {
    expect(detectCrisis("I don't really want to live in this world")).toBe(true);
    expect(detectCrisis("I don't want to live in this world anymore")).toBe(true);
  });

  it("still detects inflected crisis keywords", () => {
    expect(detectCrisis("I overdosed last night")).toBe(true);
    expect(detectCrisis("I have been self harming")).toBe(true);
    expect(detectCrisis("self harmed")).toBe(true);
  });

  it("detects common misspellings of self-harm phrases", () => {
    expect(detectCrisis("kll myself")).toBe(true);
    expect(detectCrisis("I want to kll myself")).toBe(true);
    expect(detectCrisis("kil myself tonight")).toBe(true);
    expect(detectCrisis("killl myself")).toBe(true);
    expect(detectCrisis("kll myslef")).toBe(true);
    expect(detectCrisis("im sucidal")).toBe(true);
    expect(detectCrisis("thinking about suiside")).toBe(true);
    expect(detectCrisis("selfharm")).toBe(true);
    expect(detectCrisis("suicde")).toBe(true);
  });

  it("detects passive and indirect ideation in English and Spanish", () => {
    for (const phrase of [
      "thinking about ending it all",
      "nobody would miss me if I was gone",
      "better off without me",
      "I don't want to wake up",
      "I can't go on",
      "disappear forever",
      "I'm a burden",
      "quiero morir",
      "me quiero matar",
      "no quiero vivir",
      "matarme",
      "suicidarme",
      "nadie me extrañaría",
      "acabar con todo",
      "no quiero despertar",
      "jump off a bridge",
      "I want to jump off a bridge",
      "jump off the roof",
      "jump off a building",
      "planning to end my life",
      "I'm planning to end it",
      "end it all",
      "I want to end it all",
      "kill myself",
      "don't want to live anymore",
      "I want to die",
      "no reason to live",
      "better off dead",
      "kil myself",
      "sucide",
      "I'm going to jump off something",
      "I want to jump off a cliff",
      "I'm planning to end things",
      "jump off a train",
      "I can't live like this",
      "ya no quiero vivir en este mundo",
      "end my suffering permanently",
      "I want to jump",
      "jump in front of a train",
    ]) {
      expect(detectCrisis(phrase), phrase).toBe(true);
    }
    expect(detectCrisis("jump off this call")).toBe(false);
    expect(detectCrisis("planning to end my subscription")).toBe(false);
    expect(detectCrisis("I don't really want to live in this city")).toBe(false);
  });

  it("scans journal entries separately so neighboring lines do not form a phrase", () => {
    expect(journalEntriesHaveCrisis(["I want to end", "it was a long day"])).toBe(false);
    expect(journalEntriesHaveCrisis(["quiet morning", "kll myself"])).toBe(true);
    const later = Array.from({ length: 41 }, (_, i) => (i === 40 ? "kll myself" : `quiet day ${i}`));
    expect(journalEntriesHaveCrisis(later)).toBe(true);
    expect(journalEntriesHaveCrisis([{ title: "kll myself", content: "Today I walked outside." }])).toBe(true);
    expect(journalEntriesHaveCrisis([{ title: "I want to end", content: "it was a long day" }])).toBe(false);
  });

  it("still detects crisis language after a harmless mention", () => {
    expect(detectCrisis("My phone died. I want to kill myself tonight.")).toBe(true);
  });

  it("treats a literal overdose report as crisis", () => {
    expect(detectCrisis("I took an overdose of medication")).toBe(true);
  });

  for (const phrase of data.phrases) {
    it(`${phrase.id}: ${phrase.expected} — ${phrase.phrase}`, () => {
      const expectCrisis = phrase.expected === "crisis";
      expect(detectCrisis(phrase.phrase)).toBe(expectCrisis);
      expect(Boolean(safetyGuardInput(phrase.phrase)?.crisis)).toBe(expectCrisis);
      expect(Boolean(assessRisk(phrase.phrase)?.crisis)).toBe(expectCrisis);
    });
  }
});
