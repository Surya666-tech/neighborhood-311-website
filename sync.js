// Copies the agent's documents and the tested code from the project into the website.
// Run after changing the instructions, attachments, lookup or languages: npm run sync
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "..", ".."), SITE = path.resolve(__dirname, "..");
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), "utf8");
const INSTRUCTIONS = "agent-instructions-v0.10.md";
const sheet = read("attachment-reference-sheet.md");
const left = sheet.match(/\[[^\]]+\]/g);
if (left) throw new Error(`Fill in the reference sheet first: ${left.length} [brackets] left, e.g. ${left[0].slice(0, 80)}`);
const docs = {
  version: INSTRUCTIONS.replace("agent-instructions-", "").replace(".md", ""),
  instructions: read(INSTRUCTIONS),
  record_format: read("attachment-record-format.md"),
  examples: read("attachment-examples.md"),
  reference_sheet: sheet,
};
fs.writeFileSync(path.join(SITE, "lib", "docs.json"), JSON.stringify(docs, null, 1));
for (const [from, to] of [
  [["test-harness", "boston-lookup.js"], ["lib", "boston-lookup.js"]],
  [["test-harness", "boston-index.json"], ["lib", "boston-index.json"]],
  [["mvp-handoff", "code", "search-open-cases.js"], ["lib", "search-open-cases.js"]],
  [["test-harness", "i18n.js"], ["public", "i18n.js"]],
  [["test-harness", "dashboard.js"], ["public", "dashboard.js"]],
]) fs.copyFileSync(path.join(ROOT, ...from), path.join(SITE, ...to));
console.log("Synced", docs.version);
