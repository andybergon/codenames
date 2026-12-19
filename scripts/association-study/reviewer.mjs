import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const weight = 100;
const sha = bytes => createHash("sha256").update(bytes).digest("hex");

export function reviewClue(ranked, original, cards, similarity) {
  let best = original;
  let high = -Infinity;
  for (const { candidate, score } of ranked) {
    if (candidate.number !== original.number) continue;
    const targets = new Set(candidate.targets.map(t => t.layoutId));
    let weakest = Infinity, rival = -Infinity;
    for (const card of cards) {
      if (card.done) continue;
      const s = similarity(candidate.clue, card.word);
      if (targets.has(card.layoutId)) weakest = Math.min(weakest, s);
      else rival = Math.max(rival, s);
    }
    if (!Number.isFinite(weakest)) throw Error("Missing active target");
    const adjusted = score + weight * (weakest - (rival === -Infinity ? 0 : rival));
    if (adjusted > high) {
      best = candidate;
      high = adjusted;
    }
  }
  return best;
}

export async function loadReviewer(root) {
  const dir = resolve(root, ".cache/embedding-experiments/gemma2");
  const { terms, inputHash, clueCorpus } = JSON.parse(await readFile(resolve(dir,"terms.json")));
  const meta = JSON.parse(await readFile(resolve(dir,"vector-metadata.json")));
  const bytes = await readFile(resolve(dir,"vectors", "0-" + terms.length + ".f32"));
  const d = meta.dimensions;
  if (meta.model !== "google/embeddinggemma-2" || d !== 768 || bytes.length !== terms.length*d*4 ||
      meta.inputHash !== inputHash || sha(JSON.stringify(terms)) !== inputHash ||
      clueCorpus.length !== 30000 || !clueCorpus.every((w,i) => w === terms[i])) {
    throw Error("Invalid Gemma review inputs");
  }
  const raw = new Float32Array(bytes.buffer, bytes.byteOffset, terms.length*d);
  const mean = new Float64Array(d);
  for (let i=0; i<30000*d; i++) mean[i%d] += raw[i]/30000;
  const vectors = new Map(terms.map((word,i) => {
    const row = raw.subarray(i*d,(i+1)*d);
    let sum = 0;
    for (let j=0; j<d; j++) {
      row[j] -= mean[j];
      sum += row[j]*row[j];
    }
    if (!(sum > 0 && Number.isFinite(sum))) throw Error("Invalid review vector");
    const length = Math.sqrt(sum);
    for (let j=0; j<d; j++) row[j] /= length;
    return [word,row];
  }));
  function similarity(clue,word) {
    const a = vectors.get(clue), b = vectors.get(word);
    if (!a || !b) throw Error("Missing review vector for " + clue + "/" + word);
    let score = 0;
    for (let j=0; j<d; j++) score += a[j]*b[j];
    return score;
  }
  return {
    identity: { selector:"gemma2-margin", transport:"local", revision:meta.revision, weight,
      inputHash, centeredVectorsSha256:sha(bytes), implementation:sha(await readFile(new URL(import.meta.url))) },
    select: (ranked, original, cards) => reviewClue(ranked,original,cards,similarity)
  };
}
