# Treats

A local-first word-association trainer and one-human game. Cat Owners give clues so Cats can find fish, while Dog Owners guide Dogs toward bones. Vegetables are neutral, and finding The Veterinarian ends the game.

[Open Treats](https://treats.andybergon.me) · [Compatibility address](https://codenames.andybergon.me)

## Current product

- 🎮 **Modes** · Play is the default · Train keeps the complete analysis workflow at `?mode=train`
- 📖 **How the bots play** · Open the guide below Play settings to see the next game's clue giver and guesser, or visit `?mode=guide` for the setup on this device. Try a turn with the standard guesser’s confidence rule. The [strategy comparisons](docs/evaluations/association-study/strategy-followup.md#2e-can-human-associations-find-better-clues) at `?mode=guide&section=strategies` describe experiments separate from live Play.
- 🌍 **Languages** · English remains the default · Italian Extended is available as a Train and Play beta
- 🤖 **Play bots** · configurable model, vocabulary, clue policy, missed-target timing, pet confidence, local concept bridges, guess variation, and bonus guesses
- ☁️ **[Cloud Play](docs/cloud-play.md)** · Guests use local bots. Select **Sign in with Google** in [Play](https://treats.andybergon.me/) to use Vercel bots. Each Google account gets its own [bot request limits](docs/resource-admission.md#cloud-play). The server uses a private 30k index and Cloudflare's EmbeddingGemma 2 for uncached human clues. [Comparison and measurements](docs/evaluations/association-study/cloud.md).
- 🐾 **[Human teammates](docs/clue-engine.md#human-teammates)** · On a host with both private tables, English Core starts with Four giving you clues or Combined + SWOW guessing yours. The opposing bots use BGE-small. **Use local bots** remembers your choice on this device. To switch back, choose the pairing in **Settings → All bots → Run bots**.
- 🖥️ **Private server** · The optional [English Play host](docs/clue-engine.md#private-server-play) can also run the original BGE and EmbeddingGemma 2 pairing.
- 🧠 **Train model** · MiniLM-L6 for English · Multilingual E5 small with word associations for Italian · browser-local inference
- 📚 **Clue index** · selectable 3k, 10k, 30k, and experimental 100k tiers
- 🛡️ **Recommendations** · safe clues for one to three targets · stretch clues for four to nine
- 💬 **Explanations** · clue-to-target and clue-to-guess relationships · score-based danger stays separate
- 🎴 **Board words** · Core 400-word set · Extended 800-word strict superset
- 🔁 **New boards** · fully random or avoid words from recent local games
- 🔗 **Sharing** · board-only `?b=` links · resumable Play `?g=` links
- 🎨 **Appearance** · system, light, and dark modes
- 🔒 **[Privacy](public/privacy.html)** · Sign-in lasts seven days on this browser. Saves stay on the device. Server inference needs the key for clues and only public information for guesses. Play links and [analytics snapshots](docs/play-analytics.md) contain the key and history, including when you play as a guest.

English Play searches **30,000 clues** by default. Local Play and Train reuse [exact word scores](docs/evaluations/english-precompute/README.md) as cards turn over. The server also reuses BGE-small scores and speeds up Four’s risk checks. A human clue giver still needs to open **Hints** to request suggestions.

Italian Train and Play search **30,000 clues** by default. Your team, requested hints and Train use additional meaning checks for the last 20,000 words. The opposing bot pair uses the original scores. Both teams use the same guesser. All of this runs in the browser. The full index is 20.0 MB before compression, plus the cached 118.3 MB E5 model. The first clue search [caches the board scores](docs/evaluations/italian-precompute/README.md) for reuse after reveals and side changes. Typing a clue skips the Owner download.

Training progress is session-local. Play progress, including language, is saved after every event and can be resumed or discarded from setup. During an active game, history can move backward and forward. Board-only links open Train without Play history. Play links reopen the current phase, revealed cards, and complete history so far. Completed games are also kept in a bounded local archive.

## Public theme and compatibility

The public theme maps Cat team to the stable `blue` side and Dog team to `red`. Owners use the internal `spymaster` role, pets use `operative`, fish use `friendly`, bones use `enemy`, Vegetables use `neutral`, and The Veterinarian uses `assassin`. Those internal values, storage keys, and export fields remain unchanged so existing saves, analytics records, and shared links continue to decode.

## Docs

- [English and Italian strategy review](docs/evaluations/session-review/README.md) compares clue giving, guessing, bot pairs and runtime costs. The [interactive report](docs/evaluations/session-review/index.html) includes nine example boards and works offline.
- [Italian strategy results](docs/evaluations/language-study/italian-plus/README.md) compare Four, 30,000 clues and Italian word associations with the study’s 10k baseline, outside embeddings and two blinded models. The [reproduction guide](scripts/language-study/italian-plus/README.md) covers the offline experiments.
- [Italian clue quality](docs/evaluations/language-study/italian-quality/README.md) tests meaning checks for the extra 20,000 words while keeping the guesser and existing 10,000 clues fixed.

- [Clue engine](docs/clue-engine.md) explains the embedding pipeline, legality filter, scoring contract, model assets, and evaluation commands.
- [Association strategies](docs/evaluations/association-study/strategy-followup.md) compares concept links, mobile lookup, BGE planning and clue generation for unfamiliar partners. The [interactive charts](docs/evaluations/association-study/strategy-results.html) cover the vocabulary tiers. The [first public-board study](docs/evaluations/association-study/strategies.md) explains the corrected metric and earlier experiments.
- [Play game sharing](docs/play-game-sharing.md) defines the portable active and completed game export, local archive, and validation boundary.
- [Play analytics](docs/play-analytics.md) defines automatic snapshot ingestion, anonymous browser ownership, player feedback, and the internal review UI.
- [Data licenses and attribution](docs/data-licenses.md) records Italian board, corpus, and model provenance.
- [Play clue number analysis](docs/play-clue-number-analysis.md) records the controlled Play-policy evidence.
- [Play fun optimization](docs/play-fun-optimization.md) defines the Fun Index and hosted-model promotion gates.
- [Italian language support](docs/italian-language-support.md) evaluates vocabulary rights, multilingual models, compatibility, cost, and staged implementation.
- [Italian associations and English model tests](docs/evaluations/language-study/README.md) compares Italian scoring strategies and Astra, Sol and Terra with the English bots.
- [TODO.md](TODO.md) tracks unfinished gameplay, calibration, vocabulary, and model work.

## Run

```sh
npm install
npm run dev
```

Selecting **Explain** asks GPT-6 Luna to explain one recommendation, reviewed clue or reviewed guess. Opening a Play analysis row only reveals its action and remains free. `npm run dev` works without a key. For paid explanations, configure `DATABASE_URL` and provide `OPENAI_API_KEY` or load the app’s key from Doppler with the following command.

```sh
npm run dev:semantic
```

The Vite server accepts explicit host and port arguments:

```sh
npm run dev -- --host 127.0.0.1 --port 3535
```

Semantic explanations require server-side `OPENAI_API_KEY` and `DATABASE_URL` for shared resource admission, including local paid development. The browser never receives these values. Keyless gameplay remains local. See [resource admission](docs/resource-admission.md) for budgets, isolated concurrency tests, and rollout requirements.

The hidden human-calibration page remains fully usable with browser storage alone. To sync answers between browsers, connect a Neon database to the Vercel project and provide server-side `DATABASE_URL` and `CALIBRATION_SYNC_SECRET` variables. Production asks for the sync key once, exchanges it for an HTTP-only cookie, and then records each correction automatically in both browser storage and Postgres. Sync retries transient failures, resolves concurrent edits by timestamp, and stores clears as deletion records so older answers cannot reappear. Only requests arriving from a loopback socket bypass the pairing key in Vite. Copy `.env.example` to `.env.local` to exercise the local flow.

## Verification

```sh
npm run check
npm test
```

`npm run check` syntax-checks the generators and application modules, runs the checked-in sample-board smoke fixture, and builds the production bundle. `npm test` adds the responsive Playwright suite.

Refresh controlled model-picker performance after changing scoring or selectable assets:

```sh
npm run benchmark:picker
```

## Play mode

Play defaults to the preserved table order. The top-right EN/IT control selects English or Italian Extended for a new game, while first-time visitors remain on English. Cats and Dogs see only unrevealed words and public card reveals. Cat Owners and Dog Owners see the full key, can switch between table and treat-grouped order, and type a one-word clue. Play computes suggestions only when you open **Hints**. Reopening it on the same turn reuses the result.

Game settings control the board word set and reuse policy. All bots controls the embedding model, Owners controls clue generation, and Pets controls guessing. Bot settings remain independent from Train's Model picker and persist with each saved game. Local English Play defaults to BGE-small with 30,000 candidates. On a partner-enabled server, the human-facing bot uses the strategy shown above the Start button. Italian uses Multilingual E5 small with 3,000, 10,000 or 30,000 candidates. The smaller options retain their previous scores. Both languages default to hybrid scoring, a ten-point multi-clue tolerance, fresh targets before missed targets, Dynamic pet confidence, deterministic ranking with no guess variation, and no automatic extra guess. English BGE also defaults Concept bridges to On.

Retry missed targets controls when a bot Owner returns to intended fish or bones that remain unrevealed after an earlier clue. Late strongly prefers never-targeted words until few remain, Mid-game applies a lighter early bias, and Immediately leaves clue ranking unchanged. Pet confidence controls whether the guessing bot continues through weaker associations. Conservative passes on doubt, Aggressive pursues the declared clue number, and Dynamic adapts using only public remaining-treat counts. Concept bridges can be switched On or Off. On lets weak multi-card clues with the default English BGE-small model use local WordNet sense definitions to recover an association chain that direct embeddings miss. Off keeps direct similarity only. Other models and stronger direct matches always retain exact direct similarity ranking. Selected turn analysis shows the WordNet sense pairs that actually raised card rankings. Guess variation defaults Off. Standard adds a reproducible adjustment from `-0.0275` to `+0.0275` after association scoring without changing passing thresholds.

The final Developer settings section enables marked diagnostic games. Unlike other Play settings, enabling Developer mode also applies immediately to a saved game in progress. Once a game is marked, disabling the preference does not remove its developer provenance. Developer games store `developerMode: true` at the game root and on the canonical `game-started` event. They also retain versioned raw clue scores and bot decision traces on the related clue, guess, and pass events. Show live turn analysis reuses the post-game clue review while the game is active, including the reconstructed board, intended targets, guesses, roles, all pet scores, and selectable clue and guess rows that reveal explicit paid explanation actions. Its Score board order sorts the visible cards by current-turn pet association score. Turning live analysis off restores the playable current turn and preserved table order. The display resets off for each tab, but the developer provenance and collected data remain in the saved game so archives, review links, and later calibration can include or filter them.

New boards remain fully random by default. The optional Avoid recent words policy records the last 32 local Play boards, uses every unseen word in the selected pool before the least-recently-used repeats, and warns when fewer than 25 unseen words remain. Clear history resets board reuse without changing the selected policy. History and policy stay local under `codenames-play-word-reuse-v1`.

After a game ends, select any clue in the Game log to replay that turn from the event history. The review restores which cards were already revealed when the clue was given, marks intended targets and guess outcomes, and shows the configured pet model's association score for every board word. Selecting a full clue or guess row is free and reveals its explicit paid explanation action on that row. The review is completion-gated, so none of these annotations or hidden roles appear while a Cat or Dog is playing. The header Share action always copies a `?mode=play&g=` link. Active links preserve the current phase, revealed cards, and turn history; completed links open the full review.

Completed games are deduplicated into a 32-game local archive. The newest completed save keeps its prominent review action, while older records stay in a collapsed Past games section below Play Settings. Each archived game can be reviewed, copied as a link, or removed. Developer records retain raw diagnostics locally, while copied links contain only provenance plus the starting state, settings, and actions needed for replay. The export versions its format, rules, and settings separately; unsupported historical completed-game rules fall back to an action-log review without rewriting the original link. See [Play game sharing](docs/play-game-sharing.md) for the versioned export contract and privacy boundary.

The Play implementation keeps rules, bot choices, persistence, and rendering separate:

- `src/play/game-state.js` owns the rules, seat authorization, event history, public projection, win conditions, and completed-turn replay.
- `src/play/game-share.js` owns the versioned active and completed Play export and validated replay.
- `src/play/concept-ranking.js` adds a guarded local WordNet sense bridge for weak English multi-card clues.
- `src/play/bots.js` chooses bot clues and guesses. The pet-facing API accepts only public association scores and never receives card roles or intended targets.
- `src/play/human-partner.js` routes turns and applies the guess plan. `server/partner-engine.js` loads the verified Four and Combined + SWOW tables.
- `src/play/session-store.js` persists the resumable game under `codenames-play-session-v1` and the bounded completed archive under `codenames-play-completed-v1`.
- `src/play/analytics.js` owns eligible local-game uploads, retry coalescing, and player-feedback submission. `server/play-analytics-service.js` validates replay and owns the `analytics_` tables.
- `src/developer-settings.js` persists the separate Developer mode preference under `codenames-developer-settings-v1`.
- `src/play/word-reuse.js` owns new-board reuse policy, bounded local history, exhaustion fallback, and reset behavior.
- `src/play/mode.js` owns Play setup, rendering, model orchestration, bot pacing, resume/backward/forward controls, and post-game score overlays.
- `scripts/play-smoke.mjs` covers seat ownership, information boundaries, reveal outcomes, deterministic bots, and bounded self-play.

Run `npm run benchmark:play` for English comparisons, `npm run benchmark:play:italian` for Italian E5 self-play, `npm run benchmark:play:italian-transfer` for the independent MiniLM operative stress test, `npm run evaluate:concept-ranking` for multi-reranker human, JOUST, bridge, latency, and memory checks, and `npm run analyze:play-clues` for controlled opening-board analysis. The optional hosted listwise fixture uses `npm run evaluate:hosted-reranker -- --preflight-only --max-cost-usd <cap>` before any paid run. The full-game benchmark accepts `--missed-target-timing late|balanced|immediate`, `--operative-ranking concept|concept-rerank|direct`, and `--operative-noise none|standard` for controlled comparisons. `concept-rerank` is an evaluation-only mode, not a Play setting. [Benchmark reporting](docs/benchmark-reporting.md) defines the canonical behavior configuration, stable fingerprints, frozen evidence splits, paired comparison report, uncertainty rules, and promotion verdict. The durable [operative-ranking evaluation archive](docs/evaluations/operative-ranking/README.md) preserves the bridge and reranker ablations, while the generated summaries retain the [English same-model benchmark](scripts/generated/play-policy-benchmark.md), [English cross-model stress test](scripts/generated/play-operative-aggression-cross-model.md), [Italian same-model result](scripts/generated/italian-play-policy-benchmark.md), and [Italian transfer result](scripts/generated/italian-play-minilm-transfer-benchmark.md).

The benchmark also reports a 0-100 Fun Index that balances ambitious multi-card clues, productive guesses, close finishes, and games in the 8 to 12 turn range. Other-side hits, Veterinarian losses, Vegetable hits, and fallbacks remain promotion guardrails rather than sources of points. Use `--operative-model <model-id>` to stress-test whether clues transfer to a different embedding geometry instead of relying only on optimistic same-model self-play.

Embedding selection uses frozen board splits, model-specific similarity calibration, paired bootstrap intervals, cross-model transfer gates, and a one-time blinded human round. Open `?mode=calibrate` directly to complete or correct the calibration, export answers, or import another versioned round. Choices, ratings, and notes save automatically in browser storage and sync to Postgres when configured; recording a pass remains an explicit action. The tool is intentionally absent from normal Play and Train navigation, and its public round data excludes the separate model answer key.

For the [blind Italian test](docs/evaluations/language-study/meaning.md#1c7-blind-player-test), open `?mode=calibrate&round=italian-a-v1` or `?mode=calibrate&round=italian-b-v1`. Each player uses one form. Each series has 100 openings, with equal numbers of original and updated clues in every ten. These two forms save separately in the browser and never sync responses to the database. You can export, correct or resume your answers.

## Board word sets

**Core** contains the historical 400-word English pool, including the multi-word entries `ICE CREAM`, `LOCH NESS`, `NEW YORK`, and `SCUBA DIVER`. It is based on a [public transcription](https://gist.github.com/siemanko/6cc17ee2a253089969b1b904660b4097) with obvious spelling errors normalized. The internal value remains `official` for saved-link compatibility.

**Extended** is a strict 800-word superset. Its 400 additions are selected from a reviewed candidate universe using frequency, association breadth, semantic-domain entropy, and category fit across 14 domains.

**Italian Extended beta** is an independently authored 800-word pool. It is not a translation or transcription of an official Codenames list. The Italian clue corpus is derived from the CC BY 4.0 Leipzig Italian News 2024 100K corpus, with the source archive, checksum, filters, model revision, task prefix, and 30,000-word centering mean recorded in the generated manifest. The official Italian preset remains unavailable until public redistribution permission is documented.

Regenerate the checked-in Extended set and audit report with:

```sh
npm run generate:extended
npm run generate:italian
```

Version 4 share links encode Italian, the `it:extended-v1` asset version, and UTF-8 custom words. English remains on version 3. Version 1 retains the historical 366-word pool, and version 2 retains the former Core 400 and Extended 407 pools so existing shared boards remain reproducible.

## Generated assets

Clue words and model indexes are generated together:

```sh
python3 -m venv .venv
source .venv/bin/activate
pip install -r scripts/requirements-clues.txt
npm run generate:data
```

Do not update one model shard independently. See [Clue engine](docs/clue-engine.md) for the asset contract and evaluation reports.
