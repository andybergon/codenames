// Load an immutable reference independently of the working implementation.
// The three files imported by the released scorer are unchanged.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { digest } from "./stats.mjs";

export const release = "86fb433b34d57ec177ddecd0d61c4b5f7484bbdd";
const sourceAtRelease = file => execFileSync("git", ["show", release + ":src/" + file],
  { maxBuffer: 8 * 1024 * 1024 });
for (const file of ["word-data.js", "generated/english-word-relations.js", "gameplay.js"]) {
  assert.ok(sourceAtRelease(file).equals(readFileSync("src/" + file)));
}
export const source = sourceAtRelease("model.js");
assert.equal(digest(source), "8fdf9c7f0096ebd13f589fd1bdcd5df1eb8366f0aee65d759bbb64dd7bd2dac4");
const target = new URL("../../../src/model.js?release=" + release, import.meta.url).href;
const hook = registerHooks({
  load(url, context, next) {
    return url === target ? { format: "module",
      source: source + "\nexport { buildCandidateSimilarities };\n", shortCircuit: true }
      : next(url, context);
  },
});
let prior;
try {
  prior = await import(target);
} finally {
  hook.deregister();
}
export { prior };
