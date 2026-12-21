"""Two non-search Qwen controls, one encoder and one listwise instruction model."""
from pathlib import Path
from types import SimpleNamespace
import sys
import numpy as np
from english_scores import read, filehash, write_json, DIR, TERMS

cases = read("english") + read("panel")
vocabulary = list(TERMS[:30000])
vocabulary.extend(sorted({w for t in cases for w in [t["clue"], *t["remaining"]]}-set(vocabulary)))
ids = {w:i for i,w in enumerate(vocabulary)}
mask = np.arange(25)[None,:] < np.array([len(c["remaining"]) for c in cases])[:,None]
cards = np.zeros(mask.shape,dtype=int)
cards[mask] = [ids[w] for t in cases for w in sorted(t["remaining"])]
clues = np.array([ids[t["clue"]] for t in cases])


def encode():
    import torch
    from sentence_transformers import SentenceTransformer
    from vectors import center
    torch.set_num_threads(3)
    model = SentenceTransformer("Qwen/Qwen3-Embedding-0.6B", revision="97b0c614be4d77ee51c0cef4e5f07c00f9eb65b3",
                                device="mps" if torch.backends.mps.is_available() else "cpu",local_files_only=True)
    values=model.encode(vocabulary,prompt="Instruct: Retrieve words with the same or related meaning.\nQuery: ",
                        normalize_embeddings=True,batch_size=96,show_progress_bar=False)
    m=center(values.astype("f"))
    return np.einsum("nd,nkd->nk",m[clues],m[cards])


def listwise():
    import board_language as b
    b.TERMS = vocabulary
    model,tok = b.load(str(b.MODEL))
    public = SimpleNamespace(clues=clues,cards=cards,mask=mask)
    # Position reversal mitigates arbitrary letter preferences. No cards are excluded.
    first, second = [b.score_cards(model,tok,public,range(len(cases)),i,10,DIR/"local-logits")
                     for i in [0,1]]
    print("first choice agreement on order reversal", (first.argmax(1)==second.argmax(1)).mean())
    return .5*(first+second)


if __name__=="__main__":
    name=sys.argv[1]
    scores={"qwen":encode,"qwenLM":listwise}[name]()
    assert np.isfinite(scores[mask]).all()
    order=np.argsort(-np.where(mask,scores,-np.inf),axis=1,kind="stable")
    answers=[[vocabulary[cards[i,j]] for j in indices[:cases[i]["number"]]] for i,indices in enumerate(order)]
    first=len(read("english"))
    for dataset,results in [("english",answers[:first]),("panel",answers[first:])]:
        write_json(DIR/f"{dataset}-{name}.json",dict(inputs=filehash(dataset),results=results))
        print(dataset,len(results),name)
