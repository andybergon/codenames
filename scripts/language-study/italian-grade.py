"""Local verification of the strongest candidate links. No held-out guesses or game keys."""
import importlib.util
import json
from pathlib import Path
import sys
import time

import numpy as np
from italian_evidence import ROOT, terms, cards, sha, read

lib = Path(__file__).resolve().parents[1] / "association-study"
sys.path.insert(0,str(lib))
spec = importlib.util.spec_from_file_location("edge_grader",lib/"grade-pair.py")
grader = importlib.util.module_from_spec(spec)
spec.loader.exec_module(grader)
grader.INSTRUCTION = (
    "In un gioco di associazioni di parole, un compagno italiano dà un indizio. "
    "Quanto è spontaneo collegarlo alla carta indicata? Entrambe le parole sono in italiano. "
    "Considera significati comuni, modi di dire e cultura italiana. "
    "Le somiglianze di suono o di lettere senza un vero legame di significato valgono zero. "
    "Non tradurre in inglese. Valuta il legame con una cifra da 0 a 5: "
    "0 nessun legame, 1 molto lontano, 2 debole, 3 plausibile, 4 forte, 5 immediato. "
    "Rispondi con una sola cifra.\nIndizio: "
)
TEST = [
    ("mare","spiaggia"),("mare","martello"),("ape","miele"),("ape","gorilla"),
    ("dottore","ospedale"),("dottore","torta"),("formaggio","latte"),("formaggio","formica"),
    ("notte","sonno"),("notte","noce"),("partita","calcio"),("partita","patata"),
    ("architetto","palazzo"),("architetto","gatto"),("bottiglia","vino"),("bottiglia","biglia"),
]
EDGE = .27
BATCH = 80


def main():
    phase = sys.argv[1]
    model,tok = grader.load(str(grader.MODEL))
    if phase == "probe":
        lp, details = grader.grade(model,tok,TEST,BATCH,3)
        scores=np.exp(lp)@np.arange(6)
        print(details)
        print(list(zip(TEST,scores.round(2).tolist())))
        print("Contrasts",int((scores[::2]>scores[1::2]).sum()),"of",len(TEST)//2)
        return
    assert phase=="score"
    # Restrict the calculation to active, high-scoring Italian edges.
    initial=np.maximum(read("native"),read("bi"))
    np.fill_diagonal(initial,0)
    i,j = np.nonzero(initial >= EDGE)
    pairs = [(terms[a],cards[b]) for a,b in zip(i,j)]
    info = dict(revision=grader.REVISION, prompt=grader.INSTRUCTION, source=sha(Path(__file__).read_bytes()),
                grader=sha((lib/"grade-pair.py").read_bytes()), batch=BATCH, edge=EDGE,
                pairs=sha(json.dumps(pairs).encode()),n=len(pairs))
    key = sha(json.dumps(info).encode())[:16]
    saved = ROOT / ("scores-"+key)
    saved.mkdir(exist_ok=True)
    data=[]
    start=time.monotonic()
    for pos in range(0,len(pairs),2500):
        batch=pairs[pos:pos+2500]
        out=saved/(str(pos)+".npy")
        if not out.exists():
            lp,meta=grader.grade(model,tok,batch,BATCH,0)
            assert meta["meanDigitMass"]>.9
            np.save(out,(np.exp(lp)@np.arange(6)).astype("f"))
        part=np.load(out)
        assert part.shape==(len(batch),) and np.isfinite(part).all()
        data.append(part)
        print(pos+len(batch),len(pairs),round(time.monotonic()-start,1),"s")
    scores=np.concatenate(data)
    np.savez(ROOT/"grade.npz",i=i,j=j,scores=scores)
    info.update(hash=sha((ROOT/"grade.npz").read_bytes()))
    (ROOT/"grade.json").write_text(json.dumps(info,indent=2))
    print("Scores",np.quantile(scores,[0,.1,.25,.5,.75,.9,1]))


if __name__=="__main__":
    main()
