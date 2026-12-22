// Compare normal passing on the app's first 100 boards, separate from the
// compulsory transfer study. No change to public assets or remote model calls.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

const root = ".cache/treats-language/it/";
const folder = root + "app-3k/";
const index = "public/data/model-lab/it/multilingual-e5-small/";
const read = f=>JSON.parse(readFileSync(f));
const digest = b=>createHash("sha256").update(b).digest("hex");
const study = "docs/evaluations/language-study/";
// Preserve the two-shard historical manifest used by the 3k/10k control.
const {associations, owners, ...manifest} = read(index+"manifest.json");
manifest.shards = manifest.shards.filter(s=>s.end<=10_000);
const policy = read(study+"owner-selection.json"), latest = read(study+"meaning-selection.json");
assert.equal(policy.name,latest.prior);

function requireBytes(file, bytes) {
  if (existsSync(file)) assert.ok(readFileSync(file).equals(bytes), file);
  else writeFileSync(file,bytes,{flag:"wx",mode:0o600});
}

function smallIndex(dir, selection) {
  mkdirSync(dir,{recursive:true});
  const base = {...manifest};
  if (selection) {
    const bytes = readFileSync(root+selection.name+".json");
    assert.equal(digest(bytes),selection.sha256);
    assert.equal(bytes.length,selection.bytes);
    base.associations = {file:associations.file,bytes:bytes.length,sha256:selection.sha256};
    requireBytes(dir+associations.file,bytes);
  }
  const bytes = Buffer.from(JSON.stringify(base,null,2)+"\n");
  requireBytes(dir+"manifest.json",bytes);
  const shard = manifest.shards[0].file;
  requireBytes(dir+shard,readFileSync(index+shard));
  return digest(bytes);
}

for (const selection of [null,policy,latest]) {
  const name = selection?.name ?? "e5";
  const dir = folder+name+"/";
  const hash = smallIndex(dir,selection);
  for (const partner of ["same","minilm-l6"]) {
    const dest = dir+partner+".json";
    if (!existsSync(dest)) {
      const flags = ["scripts/benchmark-play-policy.mjs","--language","it","--candidates","3000",
        "--comparison-only","--boards","100","--index-dir",dir,"--output",dest];
      if (partner!=="same") flags.push("--operative-model",partner,"--report-detail","compact");
      execFileSync(process.execPath,flags,{stdio:["ignore","ignore","inherit"],
        env:{...process.env,ALLOW_REMOTE_MODELS:"0"}});
    }
    const test = read(dest);
    const m = test.methodology;
    assert.equal(test.configuration.spymaster.modelIndex.manifestSha256,hash);
    assert.equal(m.boardCount,100);
    assert.equal(m.boardOffset,0);
    assert.equal(m.candidateCount,3000);
    assert.equal(m.language,"it");
    assert.equal(m.comparisonOnly,true);
    const v=test.policies.hybrid;
    console.log(name,partner,v.completedGames,v.correctCardsPerTurn,v.assassinHits,v.meanTurnsPerGame);
  }
}
