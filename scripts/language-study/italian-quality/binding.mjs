import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { sha, read } from "../italian-plus/frozen.mjs";
import { old,tablePath } from "./sparse.mjs";
import { rank as baseline } from "../italian-plus/engines.mjs";

const engine=new URL("../italian-plus/engines.mjs",import.meta.url);
assert.equal(sha(readFileSync(engine)),old.inputs["engines.mjs"]);
const instances=new Map();

// Plain Four uses no support bank. Guided Four reads a different row for
// non-friendly cards in both its shortlist and its expected-utility step.
// Only this audited snapshot can be adapted. Keep original files unchanged.
function adapt(loaded,guard) {
  assert.equal(sha(loaded.source),old.inputs["engines.mjs"]);
  let source=Buffer.from(loaded.source).toString();
  if (guard) {
    const insertions=[
      ["[depth, signal ?? null, scale, meaning]", "[depth, signal ?? null, scale, meaning, !!spec.danger]"],
      ['const guide = meaning && get("support");',
       'const guide = meaning && get(spec.danger ? "protected" : "support");'],
      ["const readings = banks.map(table => active.map(c => table[column(c.word)]));",
       'const danger = readingsFor(depth, {...spec,danger:true});\n'+
       '  const readings = banks.map((table,m) => active.map(c => '+
       '(c.team === "friendly" ? table : danger[m])[column(c.word)]));'],
    ];
    for (const [pattern,replacement] of insertions) {
      assert.equal(source.split(pattern).length,2);
      source=source.replace(pattern,replacement);
    }
  }
  return {...loaded,source:source+"\nexport {readingsFor};\n"};
}

export function configID(c) {
  if (c.bank==="original") return {bank:c.bank,policy:c.policy};
  assert.equal(c.policy.depth,30000);
  const revision=read(tablePath(c.bank)+"ready.json");
  return {bank:c.bank,policy:c.policy,owner:revision.owner,
    support:revision.support,warning:revision.warning};
}

export async function bindOwner(config,onlyExtra=false) {
  if (onlyExtra) assert.equal(config.policy.depth,30000);
  const meta=configID(config);
  const guard=Boolean(config.bank!=="original" && config.policy.four && config.policy.meaning);
  const query=new URLSearchParams({bank:config.bank,hash:meta.owner??"original",
    mask:onlyExtra?"extra":"all",guard:guard?"on":"off"});
  const url=engine.href+"?"+query;
  if (!instances.has(url)) {
    const input=new URL("./tables.mjs?"+query,import.meta.url).href;
    // The pinned owner uses module-local caches. Instantiate it separately
    // per bank and scope. Each side retains its own immutable table views.
    const hook=registerHooks({
      load(id,context,next) {
        const loaded=next(id,context);
        return id===url ? adapt(loaded,guard) : loaded;
      },
      resolve(specifier,context,next) {
        if (context.parentURL===url && specifier==="./frozen.mjs") {
          return {url:input,shortCircuit:true};
        }
        return next(specifier,context);
      },
    });
    try { instances.set(url,await import(url)); }
    finally { hook.deregister(); }
  }
  const mod=instances.get(url);
  const choose=mod.owner(config.policy);
  return {choose,analyze:mod.analyzeFixed,meta,readings:mod.readingsFor};
}

export function visible(cards) {
  // Display indices are opaque to the ranker. The game key and original
  // layout identifiers remain with the engine and retrospective scorer.
  return cards.filter(c=>!c.done).map(({word},layoutId)=>({word,layoutId}));
}

export function guesses(cards,clue,who) {
  const active=cards.filter(c=>!c.done);
  const result=baseline(visible(cards),clue,who);
  return result.map(({layoutId,similarity})=>({layoutId:active[layoutId].layoutId,similarity}));
}
