// Candidate copy, including dormant/unmounted components; no claim of clinical validation.
import fs from "node:fs";
import path from "node:path";
const rules = {
  ratings: /rating|testimonials|[0-9][,.][0-9]\s*(?:stars|out of)|\d[\d,]*\+?\s+(?:users|members|check.ins)/i,
  clinical: /clinically|evidence.based|trauma.informed|proven|no side effects|heal(?:s|ing)? trauma/i,
  privacy: /encrypt|never shared|complete control|delete.*(?:all|permanent)|hipaa|confidential/i,
  pricing: /free forever|always free|unlimited|cancel anytime|refund|\$\d|per month|monthly|annually/i,
  safety: /crisis|emergency|suicide|self.harm|not.*(?:therapy|medical|clinical)/i,
  metaphor: /\bNLP\b|neuro.linguistic|quantum/i,
};
const results = [];
function scan(dir) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, item.name);
    if (item.isDirectory()) scan(file);
    else if (/\.(jsx?|tsx?|html)$/.test(file)) {
      fs.readFileSync(file, "utf8").split("\n").forEach((text, index) => {
        const categories = Object.entries(rules).filter(([, rule]) => rule.test(text)).map(([name]) => name);
        if (categories.length) results.push({ file, line: index + 1, categories, text: text.trim() });
      });
    }
  }
}
scan("client/src");
console.log(JSON.stringify({ scope: "Full client source candidate scan, including non-rendered code; findings require context, not every match is an unsupported assertion.", results }, null, 2));
