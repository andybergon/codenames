# Cloud guessers and vocabulary size · 2026-12-19

**Use Gemini Embedding 2 for human clues on the optional cloud host. Keep BGE-small for bot clues at 30,000 candidates.** This is a local engineering recommendation. The public default stays local. Both [server options](../../cloud-play.md) load precomputed vectors. Provider latency applies only to uncached human clues.

## 1. Human clues

**Correction.** The historical Cultural Codes target, exact and avoid rows below used a pool restricted by the hidden key. All visible cards give 68.22% for Gemma and 70.25% for Gemini on target recovery. The first-guess rows already used all visible cards. See [corrected retrieval](cloud-public.json) and the [strategy study](strategies.md). Strategy's 74.42% is recovery of intended targets.

The run compared 31,294 identical terms, 768 dimensions and the same sentence similarity instruction. Each model used its own mean over the first 30,000 normalized terms, then renormalization. Target recall is the recovered fraction in the first N predictions for N intended targets. Exact requires all N. First means matching the first recorded human guess. The intervals resample paired clue clusters 2,000 times with seed 20261219.

| Measure | Observations | Gemma | Gemini | Difference in points, 95% interval |
|---|---:|---:|---:|---:|
| Cultural Codes target recall | 7,703 | 71.02% | 72.91% | +1.90 [+0.94, +2.86] |
| Cultural Codes exact | 7,703 | 64.96% | 66.99% | +2.03 [+1.07, +3.05] |
| Cultural Codes first | 7,625 | 63.55% | 64.87% | +1.31 [+0.23, +2.40] |
| Cultural Codes avoid hit, lower is better | 7,703 | 6.69% | 6.48% | −0.21 [−0.75, +0.31] |
| Connector target recall | 2,250 | 62.60% | 64.76% | +2.16 [+0.58, +3.75] |
| Strategy and Structure human target recall | 400 | 73.08% | 74.42% | +1.33 [−0.50, +3.33] |
| Strategy and Structure human first | 4,009 | 44.20% | 46.27% | +2.07 [+0.48, +3.83] |
| Strategy and Structure GPT-4o target recall | 400 | 73.33% | 76.00% | +2.67 [+1.11, +4.35] |
| Co-occurrence first | 443 | 37.02% | 37.25% | +0.23 [−2.97, +3.27] |

[All retrieval metrics, source revisions and vector hashes](cloud-human.json). Differences use unrounded rates. These are historical outcomes on reused fixtures. No new player ratings or held-out trials were collected.

## 2. Vocabulary and gameplay

Each cell uses the same 20 seeded smoke boards with a BGE-small clue giver and direct guesser. Each simulation used the corresponding candidate prefix. BGE can exploit its own scoring preferences. The cross-model columns measure transfer to other bots. The two independent int8 indexes stop at 30k. Their results on bot clues do not predict the human-clue scores above.

| Vocabulary | BGE correct/turn | Gemma correct/turn | Gemini correct/turn | Median / p95 scoring | Uses covered | Distinct covered |
|---|---:|---:|---:|---:|---:|---:|
| 3k | 1.362 | 0.808 | 0.878 | 31 / 35 ms | 62.10% | 39.38% |
| 10k | 1.586 | 0.884 | 0.944 | 77 / 85 ms | 85.47% | 67.94% |
| 30k | 1.727 | 0.866 | 0.938 | 195 / 218 ms | 93.89% | 85.70% |
| 100k | 1.719 | n/a | n/a | 636 / 675 ms | 96.27% | 91.86% |

At 30k the vocabulary covers 9,262 of 9,865 single-word uses and 2,296 of 2,679 distinct clues across Cultural Codes and Connector. Going to 100k adds 235 covered uses and multiplies median scoring time by 3.26. The small differences in gameplay above 10k for independent guessers do not establish an optimum. At 30k, Gemini beat Gemma by 0.072 correct cards per turn [0.011, 0.133]. Both lagged BGE on BGE clues.

The timing run rotates tiers on the same English Core boards, with two warmups followed by 20 measurements per tier. Each sample scores both teams and computes board metrics on the Mac. It excludes loading, embedding, database and network overhead. The 95th percentile is the 19th sorted observation. Coverage measures exact normalized vocabulary presence. Real provider traffic will also depend on clue phrasing, repeats and player choices.

[Scoring samples](scaling.json) · [200 simulated games by tier](scale-games.json) · [Coverage counts](../../../scripts/generated/candidate-coverage.json) · [Paired 30k game analysis](cloud-guesser.html)

## 3. Execution and cost

EmbeddingGemma 2 ran locally with MPS in 15.72 seconds after model loading. Gemini ran through OpenRouter in 104.44 seconds with 326 requests of up to 96 terms and five workers. The gateway reported 257,467 tokens, about $0.05149 at the [listed rate](https://openrouter.ai/api/v1/embeddings/models). The two times measure different hardware and transport.

Direct Google accepted a 100-term preflight, then rate-limited the concurrent bulk run. No vectors from those failed batches were mixed into the comparison. The first 100 Google and gateway vectors matched to float32 cosine precision. The direct preflight used 801 tokens, about $0.00016 at [Google text rates](https://ai.google.dev/gemini-api/docs/pricing#gemini-embedding-2). Including the small direct preparation and live probes, total estimated spend was approximately $0.052. Quota errors returned no metered usage. The task cap was $0.80.

Local checks exercised both 154 MB private packs, cloud build flags, cached board scoring, admission failures, provider response validation and cross-host consent. One live Google miss took 386 ms in the engine and a second took 424 ms through the local handler with test admission. The local Cloudflare handler took 511 ms on a live miss. Across 24 public vocabulary words, the minimum cosine between centered local and Cloudflare vectors was 0.99978 and the mean was 0.99985. These timings are individual samples. No production service latency was measured. See the [Gemini dimension sweep](dimensions.md) for the separate full-length experiment.

## 4. Reproduction

Follow [the setup](reproduce.md#1-prepare-and-validate-the-term-list) to prepare the common terms, local Gemma vectors, BGE cache, recorded turns and finalized Gemma index. The gateway command below is paid and needs a process-scoped OpenRouter key. Use a fresh cache for a fresh comparison. The study keeps the original fixed Gemma index for the simulation and regenerates floating-point Gemma vectors for retrieval. Pass a separate fresh file with `--gemma` when retaining an older local index.

```bash
E=.cache/embedding-experiments
mkdir -p "$E/gemini2"
cp "$E/gemma2/terms.json" "$E/gemini2/terms.json"
npm run embed:gateway-candidate -- --gateway openrouter --experiment-dir "$E/gemini2" --model google/gemini-embedding-2 --dimensions 768 --batch-size 96 --concurrency 5 --max-attempts 1 --max-cost-usd 0.30
npm run finalize:embedding-candidate -- --experiment-dir "$E/gemini2" --candidates 30000
.cache/treats-study/env/bin/python scripts/association-study/compare-human.py
node scripts/association-study/scaling.mjs
bash scripts/association-study/scale-games.sh
```
