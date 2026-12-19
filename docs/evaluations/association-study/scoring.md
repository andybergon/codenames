# 30k scoring and private Play inference · 2026-12-19

**Keep 30,000 clues.** BGE-small scoring fell from 459.6 to 186.2 ms per board, a 59.5% reduction. Every paired result matched. Server Play is an optional way to avoid mobile model and index downloads. [Private host instructions](../../clue-engine.md#private-server-play)

## 1. Matched scoring

The control used `src/model.js` at `8042551`. The two implementations shared the same three BGE-small shards and centered board vectors from the cached q8 encoder. The harness scored both teams with six suggestions per size and calculated board metrics. Loading, embedding and equality checks were outside the timer. Node 26.15.1 ran on an Apple M5 Pro. The order alternated after each board. Two warmups preceded the 20 measurements.

The seeds were the Base64URL encoding of the four ASCII bytes `CODE` followed by a big-endian unsigned 32-bit integer, 1 through 22. Each board used English Core and the generated random layout. The first implementation in each pair was the control for odd seeds. A strict deep comparison covered the full pair including scores, target order, danger, safe and stretch suggestions, and candidate totals. All 20 measured boards were faster. Another 65 small comparisons exercised both languages, varying dimensions, partial boards, ties, overrides, and different exclusions and calibrations.

| Scoring time | Control | Optimized |
|---|---:|---:|
| Median, both teams | 459.6 ms | 186.2 ms |
| Slowest measured board | 586.6 ms | 232.1 ms |

The [picker benchmark](../../../scripts/generated/model-picker-benchmark.json) uses synthetic vectors, separate warmups and seven measurements per cell. Its BGE-small 30k median was 193.5 ms.

Across Cultural Codes and Connector combined, the [30k vocabulary](../../../scripts/generated/candidate-coverage.json) covered 9,262 of 9,865 recorded single-word clue uses (93.89%) and 2,296 of 2,679 distinct clues (85.70%). A cache containing only these 30,000 clue vectors would miss 603 uses across 383 distinct clues in this sample. Actual cache hit rates depend on player vocabulary. Neither percentage measures clue quality.

## 2. Guesser selection

The table uses the same 20 smoke boards with a BGE-small 30k Owner. Each row represents simulated bot games. The Gemma comparison uses the precomputed 768-dimensional int8 index. The private server computes floating-point vectors for arbitrary human clues. This screen measures transfer between bots. It cannot measure how much a person will enjoy the game.

| Guesser | Correct/turn | Opponent | Neutral | Vet | Turns/game |
|---|---:|---:|---:|---:|---:|
| BGE guarded | 1.712 | 0 | 1 | 0 | 9.20 |
| BGE direct | 1.727 | 0 | 0 | 0 | 9.15 |
| Gemma direct | 0.866 | 15 | 26 | 1 | 16.45 |

All games finished. The small gap between the two BGE variants gives limited evidence about their relative quality. The large transfer loss supports keeping bot-generated clues with BGE. For human clues, [recorded Cultural Codes turns](README.md#2-recorded-clues) favored Gemma with 71.02% target recall versus 58.81% for BGE. Server mode routes by public authorship and uses direct similarity. A person choosing a hint and submitting it counts as the human author.

The [paired direct-guessing report](server-guesser.html) estimates a loss of 0.861 correct cards per turn with Gemma. The 95% paired bootstrap interval runs from a loss of 0.954 to a loss of 0.767.

Run `npm run benchmark:play -- --comparison-only --split smoke --output .cache/control.json` for the first row. Use distinct output paths and append `--operative-ranking direct` for the second row or `--operative-ranking direct --operative-model gemma2` for the third after [preparing the local index](reproduce.md). No held-out boards or new human answers were used.

## 3. Private HTTPS checks

Warm Chromium fetches through the private hostname on the same Mac took a median 191.1 ms for both teams, 41.3 ms for a human clue and 3.6 ms for a bot clue. Ten generated boards followed two warmups. The human clue was ASTRONOMY and the bot clue was the first suggestion for each board. The timer included response parsing. The BGE cache was already warm. The Gemma checkpoint on disk was 1,488,915,288 bytes. This is the full checkpoint size, separate from runtime memory and any future browser-specific download. The server loads the [text-only encoder](https://developers.googleblog.com/embeddinggemma-2-the-developer-guide/).

Chromium and WebKit exercised the setting at 320, 390, 768 and 1440 CSS pixels and completed the touch flow at 390 pixels. The run covered switching back to local settings, requesting hints, giving a clue, receiving a guess, resuming, rejecting one request and retrying. No browser model weights or index shards were requested. A separate Chromium run checked a multi-card bot turn, the shared-game consent gate and the Extended pool. A physical phone and off-machine latency remain unmeasured.
