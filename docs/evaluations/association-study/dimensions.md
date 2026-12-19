# Gemini Embedding 2 dimensions · 2026-12-19

**Keep 768 dimensions.** The [corrected public-board run](dimensions-public.json) gives 70.25% target recall on 7,703 Cultural Codes turns. At 768 dimensions int8 gave 70.22%, a change of −0.03 points [−0.08, +0.01]. Float32 gave 70.28% at 1,536 dimensions and 70.21% at 3,072. Neither larger size gave a clear gain. See [association strategies](strategies.md) for the comparison with concept links.

The tables below preserve the earlier Cultural Codes run, whose target pool omitted untargeted goal cards. The reproduction command now scores the complete public board and writes `dimensions-public.json`. The archived `gemini-dimensions.json` retains the restricted results.

## 1. Matryoshka retrieval

[Google documents Matryoshka support](https://docs.cloud.google.com/gemini/platform/models/gemini/embedding-2) for Gemini Embedding 2. The first coordinates carry a useful representation at shorter lengths. Changing the output length preserves the underlying model and changes vector storage and comparison cost. Google does not specify a parameter count on that model page.

For each of 31,294 identical terms, take the indicated prefix of the 3,072-dimensional vector and renormalize it. Recompute the mean of the same first 30,000 normalized terms at that length, subtract it and renormalize again. Before centering, the minimum cosine between a 768 prefix and an independent 768 API vector was 0.99999952. Do not mix vectors from different models or lengths.

| Dimensions | Cultural Codes recall | Change vs API 768 in points, 95% interval | Connector recall | Strategy human recall | Float32 pack |
|---:|---:|---:|---:|---:|---:|
| 128 | 62.83% | −10.08 [−11.41, −8.79] | 55.53% | 63.50% | ~75 MB |
| 256 | 68.83% | −4.09 [−5.13, −3.18] | 60.18% | 67.17% | ~91 MB |
| 512 | 71.65% | −1.27 [−2.01, −0.60] | 63.67% | 71.75% | ~122 MB |
| 768 | 72.91% | 0.00 [0.00, 0.00] | 64.76% | 74.42% | 154 MB |
| 1,536 | 73.13% | +0.22 [−0.16, +0.59] | 64.58% | 75.25% | ~249 MB |
| 3,072 | 73.04% | +0.12 [−0.24, +0.46] | 64.71% | 74.83% | ~438 MB |

Target recall is the fraction of intended targets in the first N predictions when N cards were intended. First-guess agreement on Cultural Codes was 64.87%, 65.02% and 64.87% at 768, 1,536 and 3,072 respectively. Intervals use the [same paired clue bootstrap](cloud.md#1-human-clues). These exploratory comparisons reuse recorded fixtures and do not measure live player enjoyment.

## 2. Storage and cost

The measured Google pack was 153,925,720 bytes. Estimates change only the 30,801 human-side rows, with four bytes per coordinate and a fixed BGE bank. They omit small header changes and function code. The [standard Vercel function limit](https://vercel.com/docs/functions/limitations) is 250 MB uncompressed. The 1,536 pack leaves little room for code. A 3,072 pack exceeds that limit.

A separate signed-byte simulation scaled each centered row to a maximum absolute coordinate of 127, rounded it, then normalized it for scoring. Cultural Codes recall was 72.89%, 73.16% and 73.03% at 768, 1,536 and 3,072. Storing only those human rows as signed bytes would put the combined packs near 83, 107 and 154 MB respectively. The running code still uses float32. These compact estimates assume per-row normalization on read.

The 3,072 run used 326 OpenRouter requests, 257,467 billed input tokens, 168.5 seconds and $0.051493. The matching 768 run billed the same tokens. A larger response transfers more data. Bulk wall time includes network and provider effects.

[All metrics and vector hashes](gemini-dimensions.json) · [Paired 768 and 3,072 record](dimension-pair.html)

## 3. Reproduction

Prepare the [768 baseline and recorded fixtures](cloud.md#4-reproduction) first. The gateway command needs the OpenRouter credential and can incur charges. The Python step runs from cached vectors.

```bash
E=.cache/embedding-experiments
mkdir -p "$E/gemini2-3072"
cp "$E/gemini2/terms.json" "$E/gemini2-3072/terms.json"
npm run embed:gateway-candidate -- --gateway openrouter --experiment-dir "$E/gemini2-3072" --model google/gemini-embedding-2 --dimensions 3072 --batch-size 96 --concurrency 5 --max-attempts 1 --max-cost-usd 0.15
VECLIB_MAXIMUM_THREADS=1 OPENBLAS_NUM_THREADS=1 .cache/treats-study/env/bin/python scripts/association-study/compare-human.py --dimensions
```
