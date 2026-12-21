"""Local word-sense pivot. Only frozen vocabulary terms, no boards or human labels."""
import argparse
import collections
import json
from pathlib import Path
import re
import sys
import time

import mlx.core as mx
from mlx_lm import load
from mlx_lm.models.cache import ConcatenateKVCache
import numpy as np
from italian_evidence import ROOT, terms, sha
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "association-study"))
from board_language import MODEL, REVISION, prompt
from word_language import call, gather_cache

INSTRUCTION = ("Translate one Italian word into its most familiar English meaning. Prefer a concrete noun "
               "over a verb if there is ambiguity. Use a short everyday English expression in lower case. "
               "Return only the translation. No punctuation, explanations or lists. "
               "Examples: mela → apple, ape → bee, regalo → gift, pesca → peach, maglia → shirt, "
               "venti → twenty, stella → star, spugna → sponge.\nItalian word: ")
REPLY = "Translation:"
STEPS = 6
ASSOCIATE = ("In un gioco di associazioni, leggi la parola italiana e scrivi le prime sei parole che "
             "ti vengono in mente. Scegli oggetti, persone, luoghi o azioni concrete, espressioni comuni "
             "e legami molto naturali per chi parla italiano. Evita somiglianze di suono o di grafia. "
             "Non ripetere la parola. Rispondi con sei nomi in italiano, separati da virgole, "
             "senza spiegazioni né numeri.\nParola: ")


def generate(words, batch, associations, checkpoint=None, short=False):
    model, tok = load(str(MODEL))
    instruction, reply = (ASSOCIATE, "Associazioni:") if associations else (INSTRUCTION, REPLY)
    if short:
        instruction = ("Scrivi quattro parole italiane collegate alla parola seguente. "
                       "Separa le parole con virgole. Esempio: sole → estate, caldo, luce, mare. Parola: ")
        reply = "→"
    tokens = [prompt(tok, instruction + w) + tok.encode(reply, add_special_tokens=False) for w in words]
    equal = next(i for i, t in enumerate(zip(*tokens)) if len(set(t)) > 1)
    cache = [ConcatenateKVCache() for _ in model.layers]
    mx.eval(call(model, cache, [tokens[0][:equal]]))
    rows = collections.defaultdict(list)
    for i, ids in enumerate(tokens):
        rows[len(ids)].append((i, ids[equal:]))
    start = time.monotonic()
    translated = [None] * len(words)
    done = 0
    for _, group in sorted(rows.items(), key=lambda p:-len(p[1])):
        for j in range(0, len(group), batch):
            part = group[j:j+batch]
            save = checkpoint / f"{part[0][0]}.json" if checkpoint else None
            if save and save.is_file():
                with save.open() as f:
                    prior = json.load(f)
                assert [ix for ix,_ in part] == [ix for ix,_ in prior]
                for ix, result in prior:
                    translated[ix] = result
                done += len(part)
                continue
            branch = gather_cache(cache, mx.zeros((len(part),), dtype=mx.int32))
            x = [r for _,r in part]
            generated = []
            for _ in range(24 if associations else STEPS):
                hidden = call(model, branch, x)[:, -1]
                x = mx.argmax(model.lm_head(hidden), axis=-1)[:,None]
                mx.eval(x)
                generated.append(np.asarray(x))
            for (ix, _), output in zip(part, np.hstack(generated)):
                text = tok.decode(output.tolist()).strip().lower()
                if associations:
                    if not re.search("[<.;:\n!?]", text):
                        text = text.rsplit(",", 1)[0]
                    text = re.split("[<.;:\n!?]", text)[0]
                    cleaned = dict.fromkeys(t.strip(" -\"'*") for t in text.split(","))
                    choices = [t for t in cleaned if re.fullmatch(r"[a-zàèéìòù]+(?:[ '][a-zàèéìòù]+)?", t)
                               and t != words[ix] and len(t) > 2]
                    translated[ix] = choices[:6]
                    continue
                text = re.split("[<,()/.;:\n?!]", text)[0].strip(" -\"'*")
                translated[ix] = text if re.fullmatch(r"[a-z]+(?:[ '-][a-z]+){0,3}", text) else words[ix]
            if save:
                with save.open("x") as f:
                    json.dump([(ix, translated[ix]) for ix, _ in part], f)
            done += len(part)
            if done % (10*batch) < batch:
                print(done, "terms", round(time.monotonic()-start,1), "seconds", round(mx.get_peak_memory()/1e9,1), "GB")
    return translated


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--full", action="store_true")
    p.add_argument("--associations", action="store_true")
    p.add_argument("--finish-lists", action="store_true", help="Fill only the empty saved responses")
    p.add_argument("--batch", type=int, default=64)
    args = p.parse_args()
    words = terms if args.full else terms[:90] + ["ape","burro","regalo","gioielli","panino","cavaliere"]
    meta = dict(terms=sha("\n".join(words).encode()), source=sha(Path(__file__).read_bytes()),
                revision=REVISION, batch=args.batch, associations=args.associations)
    checkpoint = None
    if args.full:
        checkpoint = ROOT / ("generated-" + sha(json.dumps(meta).encode())[:16])
        checkpoint.mkdir(exist_ok=True)
    first = ROOT / "associates-first.json"
    if args.finish_lists:
        assert args.associations and args.full
        prior = json.loads(first.read_bytes())
        assert all(meta[k] == prior[k] for k in ("terms", "revision", "batch", "associations"))
        data = prior["pivot"]
    else:
        data = generate(words, args.batch, args.associations, checkpoint)
        if args.associations and args.full:
            with first.open("x") as f:
                json.dump(dict(meta, pivot=data), f, ensure_ascii=False)
    if args.full and args.associations:
        missing = [i for i,v in enumerate(data) if not v]
        meta["filledFromShortPrompt"] = len(missing)
        if missing:
            print("Short prompt for",len(missing),"empty lists")
            extra = generate([words[i] for i in missing], args.batch, True, short=True)
            for i, row in zip(missing,extra,strict=True):
                data[i] = row
        print("Remaining empty lists",sum(not v for v in data))
    print(list(zip(words[:12], data[:12])),list(zip(words[-6:],data[-6:])))
    print("unchanged", sum(t==w for t,w in zip(data,words)))
    if args.full:
        assert len(data) == 10_000
        assert (sum(bool(x) for x in data) > 9800 if args.associations else all(data))
        meta["pivot"] = data
        target = ROOT / ("associates.json" if args.associations else "translation.json")
        with target.open("x") as f:
            json.dump(meta, f, ensure_ascii=False)
