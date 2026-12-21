// One deterministic cell per process. Pin each side to its own evidence hash.
import assert from "node:assert/strict";
import { existsSync,readFileSync } from "node:fs";
import { root,plan } from "./sparse.mjs";
import { read, save, sha } from "../italian-plus/frozen.mjs";
import { bindOwner,configID } from "./binding.mjs";
import { play,opening } from "./simulate.mjs";

const [file,interval,blue,red,task,output]=process.argv.slice(2);
assert.ok([file,output].every(p=>p.startsWith(root)&&!p.includes("..")));
const [start,last]=plan.boards[interval];
const dev=interval.startsWith("development");
const variants=read(file);
const control=variants[blue],opponent=variants[red];
const isOpening=["open","full"].includes(task);
const external=dev?plan.readers.slice(0,2):plan.readers;
if (!isOpening) assert.ok([...external,"same"].includes(task));
else assert.equal(blue,red);
const readers=isOpening?[...external,"same"]:[];
const sources=["run.mjs","binding.mjs","tables.mjs","sparse.mjs","simulate.mjs"].map(
  f=>sha(readFileSync(new URL(f,import.meta.url))));
const meta={interval,blue,red,task,start,last,readers,spec:[configID(control),configID(opponent)],sources};
if (existsSync(output)) {
  const prior=read(output);
  assert.deepEqual(prior.meta,meta);
  assert.equal(prior.rows.length,last-start+1);
  process.exit(0);
}
const a=(await bindOwner(control)).choose;
const b=blue===red?a:(await bindOwner(opponent)).choose;
const mask=task==="full" ? (await bindOwner(control,true)).choose : null;
const rows=[];
for (let board=start; board<=last; board++) {
  rows.push(isOpening?opening(board,a,mask,readers):play(board,a,b,task,blue!==red));
}
save(output,JSON.stringify({meta,rows}));
console.log(interval,blue,red,task,rows.length,Math.round(process.resourceUsage().maxRSS/1024)+"MB");
