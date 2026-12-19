# Bekko for a faster Treats mode · 2026-12-19

## 1. Decision

Use the existing BGE-small 10k option for a faster English game. This keeps the encoder and reduces the number of clues searched. Bekko A8M is interesting for interpreting two-target clues. The static models favor very fast encoding at a cost in association quality. No new model was enabled.

## 2. Warm local measurements

Milliseconds on Apple silicon. The encoder column measures a warm batch of 25 words. The three scoring columns time both teams and board metrics with precomputed vectors. They exclude loading, tokenization and encoding. Size includes the ONNX file and tokenizer in decimal MB, before network compression and excluding the clue index. Each score is a median. A8M and A25M truncations retain the full encoder. Static uses separate INT8 artifacts.

| Model | MB | Encode 25 | Score 3k | 10k | 30k | CC recall % | CC avoid % ↓ | Exact pair % |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| BGE | 34.7 | 6.13 | 67.5 | 171.7 | 455.6 | 59.16 | 9.13 | 24.62 |
| L6 | 23.7 | 3.14 | 57.7 | 165.9 | 443.8 | 58.07 | 9.44 | 24.89 |
| static128 | 31.5 | 0.10 | 43.7 | 123.5 | 338.1 | 49.28 | 12.18 | 17.20 |
| static256 | 57.1 | 0.11 | 43.1 | 131.8 | 373.9 | 51.47 | 11.53 | 19.78 |
| static512 | 108.3 | 0.12 | 49.7 | 161.1 | 475.9 | 55.29 | 10.28 | 19.60 |
| static1024 | 210.7 | 0.13 | 71.3 | 237.2 | 704.5 | 57.07 | 10.07 | 22.89 |
| a8m | 164.5 | 2.72 | 63.5 | 168.5 | 457.0 | 59.16 | 9.83 | 29.82 |
| a8m-128 | 164.5 | 2.72 | 56.7 | 136.5 | 358.2 | 56.98 | 10.35 | 29.11 |
| a8m-256 | 164.5 | 2.72 | 59.2 | 156.4 | 401.1 | 58.60 | 9.88 | 29.60 |
| a25m | 233.7 | 8.33 | 60.6 | 173.3 | 471.8 | 58.83 | 9.45 | 28.49 |
| a25m-128 | 233.7 | 8.33 | 55.8 | 142.9 | 364.5 | 57.14 | 10.13 | 30.53 |
| a25m-256 | 233.7 | 8.33 | 57.0 | 156.3 | 422.4 | 58.23 | 9.79 | 29.16 |

Cultural Codes (CC) measures recovery of intended words and at least one black card among the picks on 7,703 turns. Connector measures exact pairs on 2,250 tasks. Neither measures human reactions to new clues. BGE was re-encoded in the same CPU runtime as Bekko. The earlier study used Transformers.js, so compare within this table. The project's historical BGE avoid threshold is 9.67%. A8M at 384 reaches 9.83%.

## 3. Full-game diagnostic

Each clue giver used 10,000 candidates on the same 20 English smoke boards with MiniLM-L6 guessing. Counts cover both teams. The screen checks how well clues transfer to a different guesser. Rare losses are noisy on 20 boards.

| Clue giver | Correct/turn | Opponent | Neutral | Vet | Forced guesses | Turns/game |
|---|---:|---:|---:|---:|---:|---:|
| BGE | 1.000 | 7 | 22 | 2 | 0 | 14.35 |
| a8m | 0.569 | 43 | 56 | 9 | 8 | 16.35 |
| a8m-128 | 0.618 | 34 | 60 | 10 | 3 | 17.00 |
| static256 | 0.765 | 27 | 43 | 5 | 1 | 15.35 |
| a25m | 0.585 | 55 | 58 | 8 | 3 | 15.55 |

All four Bekko variants tested in games failed the comparison gate. A8M lost 0.431 correct cards per turn against BGE (paired 95% interval −0.527 to −0.332). Even Static 256 lost 0.235 [−0.308, −0.155]. The [earlier 30k BGE control](games.json) reached 1.049 on these boards versus 1.000 at 10k. The smaller vocabulary trades some clue coverage for speed.

## 4. Limits and provenance

All measurements are local CPU and Node tests. Browser startup, mobile speed, GPU acceleration and player ratings remain unmeasured. Python measured repeated uncached tokenization and inference on 60 boards per model after 10 warmups. Node scored nine different boards after three warmups per cell. The app can reuse cached words. Lookup time therefore matters more for fresh text than for a repeated board.

[Full results and vector hashes](bekko-results.json) · [A8M model](https://huggingface.co/hotchpotch/bekko-embedding-v1-a8m) · [A25M model](https://huggingface.co/hotchpotch/bekko-embedding-v1-a25m) · [Static model](https://huggingface.co/hotchpotch/bekko-static-embedding-v1)
