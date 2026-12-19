"""Score all displayed choices with a local chat model. Never generate or parse free-form answers."""
from collections import defaultdict
import argparse
import hashlib
import json
from pathlib import Path
import time

import mlx.core as mx
from mlx_lm import load
import numpy as np
from public_board import Study, TERMS, ROOT, average, digest

REVISION = "545dc4251c05440727734bcd94334791f6ab0192"
MODEL = Path.home() / ".cache/huggingface/hub/models--mlx-community--Qwen3-8B-4bit/snapshots" / REVISION
INSTRUCTION = ("In a word association game, a teammate gave one clue. "
               "Which card is most strongly connected to that clue? "
               "Consider common phrases, double meanings, wordplay, and cultural references. "
               "Choose one option. Reply with the capital letter only.\n")
ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"


def order(clue, words, turn):
    key = f"treats|{turn//2}|{clue}|" + "|".join(words)
    rng = np.random.default_rng(int(hashlib.sha256(key.encode()).hexdigest()[:16], 16))
    permutation = rng.permutation(len(words))
    return permutation[::-1] if turn % 2 else permutation


def choices(clue, words, turn):
    sequence = order(clue, words, turn)
    board = "\n".join(f"{ALPHABET[j]}. {words[i]}" for j, i in enumerate(sequence))
    return f"{INSTRUCTION}Clue: {clue}\n{board}\nClue: {clue}\nAnswer:", sequence


def prompt(tokenizer, text):
    return tokenizer.apply_chat_template([dict(role="user", content=text)],
         add_generation_prompt=True, enable_thinking=False, tokenize=True, return_dict=False)


def score_cards(model, tokenizer, public, rows, turn, batch, cache_root):
    items = defaultdict(list)
    result = np.full(public.mask.shape, -np.inf, dtype=np.float32)
    tokens = [tokenizer.encode(t, add_special_tokens=False) for t in ALPHABET]
    assert all(len(t) == 1 for t in tokens)
    letter_ids = mx.array([t[0] for t in tokens])
    all_tokens = []
    cache_root.mkdir(parents=True, exist_ok=True)
    for i in rows:
        words = [TERMS[j] for j in public.cards[i, public.mask[i]]]
        text, indices = choices(TERMS[public.clues[i]], words, turn)
        key = hashlib.sha256((REVISION + "|" + text).encode()).hexdigest()
        file = cache_root / f"{key}.npy"
        if file.exists():
            scores = np.load(file)
            if scores.shape != (len(indices),) or not np.isfinite(scores).all():
                raise ValueError(f"Corrupt output for {key}")
            result[i, indices] = scores
            continue
        token_ids = prompt(tokenizer, text)
        items[len(token_ids)//16].append((i, token_ids, indices, file))
        all_tokens.append(token_ids)
    if not items:
        return result
    seen = 0
    started = time.monotonic()
    for length, records in sorted(items.items(), key=lambda x:-len(x[1])):
        for a in range(0, len(records), batch):
            part = records[a:a+batch]
            # Causal attention makes right padding after the answer invisible.
            raw = mx.array([v+[0]*((length+1)*16-len(v)) for _, v, _, _ in part])
            last = mx.array([len(v)-1 for _, v, _, _ in part])
            hidden = model.model(raw)[mx.arange(len(part)), last]
            logits = model.lm_head(hidden)
            values = np.asarray(logits[:, letter_ids].astype(mx.float32))
            if seen == 0:
                # Check the decision against the unpadded forward pass.
                _, test_tokens, indices, _ = part[0]
                control = np.asarray(model(mx.array([test_tokens]))[0, -1, letter_ids].astype(mx.float32))
                check = np.corrcoef(values[0], control)[0,1]
                assert check > .98 and np.isfinite(values).all(), check
                print(f"Unpadded logit correlation {check:.4f}, top agreement "
                      f"{np.argmax(values[0,:len(indices)]) == np.argmax(control[:len(indices)])}", flush=True)
            for (i, _, indices, file), row in zip(part, values):
                data = row[:len(indices)]
                result[i, indices] = data
                with file.with_suffix(".tmp").open("wb") as target:
                    np.save(target, data)
                file.with_suffix(".tmp").replace(file)
            seen += len(part)
            if seen == len(part) or seen//250 > (seen-len(part))//250:
                print(f"order {turn} · {seen}/{len(all_tokens)} boards in {time.monotonic()-started:.1f}s", flush=True)
    print(f"order {turn} · {seen} boards in {time.monotonic()-started:.1f}s", flush=True)
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--phase", choices=["preflight", "screen", "development", "all"], default="preflight")
    parser.add_argument("--orders", type=int, default=2)
    parser.add_argument("--batch", type=int, default=12)
    args = parser.parse_args()
    study = Study()
    dev = np.flatnonzero(study.splits["development"])
    np.random.default_rng(7461).shuffle(dev)
    rows = dict(preflight=dev[:24], screen=dev[:300], development=dev, all=np.arange(len(study.turns)))[args.phase]
    model, tokenizer = load(MODEL)
    started = time.monotonic()
    outputs = []
    cache_root = ROOT / "language" / digest(__file__)[:16]
    for turn in range(args.orders):
        outputs.append(score_cards(model, tokenizer, study.public, rows, turn, args.batch, cache_root))
        if args.phase != "all":
            from public_board import score, vectors
            base = score(study.public, vectors("gemini2"))
            idx = np.isin(np.arange(len(base)), rows)
            average_lm = np.mean(outputs, axis=0)
            for name, s in (("gemini", base), ("language", average_lm), ("both", average_lm + 30*base)):
                print(name, average(study.measures(np.where(idx[:, None], s, base)), idx), flush=True)
    final = np.stack(outputs)
    assert np.isfinite(final[:, rows, :][:, study.public.mask[rows]]).all()
    np.save(ROOT / f"language-{args.phase}.npy", final)
    print(f"Total {time.monotonic()-started:.1f}s. Peak {mx.get_peak_memory()/1e9:.2f} GB.")
