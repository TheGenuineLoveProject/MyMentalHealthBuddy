import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { trackProjectEvent } from "../client/src/lib/projectAnalytics.js";

let calls;
const originals = Object.fromEntries(["window","document","localStorage","navigator"].map(
  key => [key,Object.getOwnPropertyDescriptor(globalThis,key)]));
function set(key,value) { Object.defineProperty(globalThis,key,{value,configurable:true,writable:true}); }
beforeEach(() => {
  calls=[];
  set("window",{location:new URL("https://fixture.invalid/contact"),umami:{track:(...args)=>calls.push(args)}});
  set("document",{referrer:""});
  set("navigator",{});
  set("localStorage",{getItem:key=>key==="glp_cookie_consent"?JSON.stringify({preferences:{analytics:true}}):null});
});
afterEach(() => {
  for (const [key,descriptor] of Object.entries(originals)) {
    if (descriptor) Object.defineProperty(globalThis,key,descriptor);
    else delete globalThis[key];
  }
});
test("only allowlisted names are sent, with no caller payload",()=>{
  for(const event of ["feedback_form_opened","feedback_submitted","feedback_submission_failed"])
    trackProjectEvent(event,{email:"synthetic@example.invalid",text:"must not be sent"});
  trackProjectEvent("arbitrary_free_text");
  assert.deepEqual(calls,[["feedback_form_opened"],["feedback_submitted"],["feedback_submission_failed"]]);
});
test("no consent, denied storage and privacy signals suppress events",()=>{
  for(const storage of [{getItem:()=>null},{getItem:()=>{throw Error("denied");}}]) {
    set("localStorage",storage); trackProjectEvent("feedback_form_opened");
  }
  set("localStorage",{getItem:key=>key==="glp_cookie_consent"?'{"preferences":{"analytics":true}}':null});
  for(const signal of [{globalPrivacyControl:true},{doNotTrack:"1"}]) {
    set("navigator",signal);trackProjectEvent("feedback_form_opened");
  }
  assert.equal(calls.length,0);
});
test("private, parameterized, fragment and unsafe referrer URLs suppress events",()=>{
  for(const path of ["/journal","/admin","/contact?token=synthetic","/contact#private"]) {
    window.location=new URL(path,"https://fixture.invalid");trackProjectEvent("feedback_form_opened");
  }
  window.location=new URL("https://fixture.invalid/contact");
  for(const referrer of ["https://fixture.invalid/journal","https://other.invalid/","https://fixture.invalid/?email=synthetic"]) {
    document.referrer=referrer;trackProjectEvent("feedback_form_opened");
  }
  assert.equal(calls.length,0);
});
test("absent tracker, thrown errors and rejected promises never break interactions",async()=>{
  for(const tracker of [undefined,{track:()=>{throw Error("offline");}},{track:()=>Promise.reject(Error("offline"))}]) {
    window.umami=tracker;
    assert.doesNotThrow(()=>trackProjectEvent("feedback_submitted"));
  }
  await new Promise(resolve=>setImmediate(resolve));
});
