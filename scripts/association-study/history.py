"""Study public carryover in each recorded clue-giver stream, never alternate streams."""
import json

import numpy as np
from public_board import Study, OUT, average, bootstrap, digest, vectors
from public_features import read_features
from interpretation import combine, fit, LINKS

HISTORY = ["past", "missed", "skipped", "related", "repeat"]


def signals(public, count, previous_picks, score, embeddings):
    """An observation receives only earlier picks from its stream, never its own."""
    features = {key:np.zeros_like(score) for key in HISTORY}
    history = []
    lengths = []
    for i, picks in enumerate(previous_picks):
        ids = public.cards[i, public.mask[i]]
        if history:
            last = history[-1]
            # Require strict continuity. A repeated opening is ambiguous.
            if len(ids) == 25 or last[0].difference(last[1]) != set(ids):
                history.clear()
        lengths.append(len(history))
        for j in range(len(history)-1, -1, -1):
            _, guessed, clue, estimate, values = history[j]
            age = len(history) - j - 1
            q = np.array([values[k] for k in ids])
            strength = np.maximum(0, q-.10) * (.8 ** age)
            leftover = len(guessed)<estimate
            weak = min((values.get(k,-1) for k in guessed), default=-1)
            related = max(0, embeddings[clue] @ embeddings[public.clues[i]])
            additions = [strength, strength*leftover,
                         np.maximum(0, q-weak)*strength, strength*related,
                         strength*(clue == public.clues[i])]
            for key, x in zip(HISTORY, additions, strict=True):
                values_now = features[key][i,:len(ids)]
                np.maximum(values_now, x, out=values_now)
        history.append((set(ids), picks, public.clues[i], count[i],
                       dict(zip(ids, score[i, public.mask[i]], strict=True))))
    return features, np.array(lengths)


def main():
    s = Study()
    p = s.public
    raw = read_features(p)
    g = vectors("gemini2")
    cc = np.flatnonzero(s.splits["allCC"])
    assert np.array_equal(cc, np.arange(len(cc)))
    # Match the raw public record only after making each prediction.
    observed = [set(t["guesses"]) for t in s.turns[:len(cc)]]
    from public_board import INDEX
    observed = [{INDEX[w] for w in guesses if w in INDEX} for guesses in observed]
    features, lengths = signals(p,s.n,observed,raw["gemini_cos"],g)
    assert np.count_nonzero(lengths) > 6000
    # Appending or changing the most recent guesses must not affect any prediction.
    check, _ = signals(p,s.n,observed[:199]+[set()],raw["gemini_cos"],g)
    for k in HISTORY:
        np.testing.assert_array_equal(features[k][:200],check[k][:200])
    raw.update(features)
    report = {"method":"Within-stream prior public clues, numbers and recorded guesses. Reset on a full board or any break in continuity.",
              "code":digest(__file__), "consecutive":int((lengths>0).sum()), "results":{}}
    train = s.splits['train']
    for name, extra in (("cosine",[]), ("links",LINKS)):
        main_features = ["gemini_cos", *extra]
        params = fit(main_features,raw,p.mask,train,s.targets)
        base = combine(raw,params)
        combined = combine(raw, fit(main_features+HISTORY,raw,p.mask,train,s.targets))
        fixed = base + params["gemini_cos"] * .20 * raw["missed"]
        baseline = s.measures(base)
        for key,score in (("learned",combined), ("unresolved",fixed)):
            out = report["results"][name+"-"+key] = {}
            m = s.measures(score)
            for split in ("development","confirmation"):
                mask = s.splits[split]
                out[split] = dict(baseline=average(baseline,mask), adjusted=average(m,mask),
                                  paired=bootstrap((m["recall"]-baseline["recall"])[mask], s.families[mask]),
                                  changed=int(np.sum(mask & (m["recall"] != baseline["recall"]))))
                print(name,key,split,out[split]["paired"])
    (OUT/"history.json").write_text(json.dumps(report,indent=2)+"\n")


if __name__ == "__main__":
    main()
