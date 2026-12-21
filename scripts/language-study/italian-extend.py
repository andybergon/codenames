"""Add 20k scores for player-entered clues only. No expansion of the Owner search."""
import argparse
import base64
import gzip
import json
from pathlib import Path
import numpy as np
from italian_evidence import ROOT, terms, cards, sha, read

vocab = json.loads(Path(".cache/italian/vocabulary.json").read_text())
assert len(vocab)==len(set(vocab))==30000 and vocab[:10000]==terms
extra = vocab[len(terms):]


def load(key, bank):
    raw=(ROOT/f"{key}.f32").read_bytes()
    meta=json.loads((ROOT/f"{key}.json").read_text())
    assert meta["corpus"]==sha("\n".join(bank).encode()) and meta["vectors"]==sha(raw)
    return np.frombuffer(raw,"<f4").reshape(len(bank),-1)


def more(key):
    x=load(key, terms)
    mean=x.mean(0,dtype=np.float64).astype("f")
    def center(v):
        v=v-mean
        return v/np.linalg.norm(v,axis=1,keepdims=True)
    s=center(load(key+"-extra", extra)) @ center(x[:len(cards)]).T
    initial=read(key)[800:]
    e5=read("e5")[800:]
    return (s-initial.mean())/initial.std()*e5.std()+e5.mean()


def extend(key, matrix):
    detail=json.loads((ROOT/(key+".json")).read_text())
    assert detail["terms"]==terms
    size=detail["width"]
    order=np.argpartition(-matrix,size-1,axis=1)[:,:size]
    order.sort(axis=1)
    affinity=np.rint(np.take_along_axis(matrix,order,axis=1)*100).clip(0,63).astype("<u2")
    codes=((affinity<<10)|order).astype("<u2")
    raw=base64.b64decode(detail["data"])+codes.tobytes()
    detail.update(terms=vocab,data=base64.b64encode(raw).decode())
    b=(json.dumps(detail,ensure_ascii=False,separators=(",",":"))+"\n").encode()
    file=ROOT/(key+"30.json")
    file.write_bytes(b)
    print(key,len(b),len(gzip.compress(b,mtime=0)),sha(b))


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("keys",nargs="+")
    args=p.parse_args()
    m=.625*more("gemma")+.375*more("mpnet")
    for key in args.keys:
        extend(key,m)
