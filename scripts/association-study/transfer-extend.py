"""Fill the local-only features required for the two new Connector tests.

This command accepts a list of words only. It adds 40 queries and two
card types to the original public term inventory, in a separate directory.
"""
import argparse
import importlib.util
import json
from pathlib import Path
import numpy as np
from public_board import TERMS, ROOT, digest
from transfer_inputs import DIR


def encode_gemma(extra):
    import gemma
    rows=gemma.embed(extra)
    np.save(DIR/"gemma.npy",rows)
    return dict(model=gemma.MODEL,revision=gemma.REVISION,
                hashes={"gemma.npy":digest(DIR/"gemma.npy")})


def encode_qwen(terms,words):
    # Use a private module instance with a longer term inventory. All inference
    # and sampling settings, including the 30k completion vocabulary, stay fixed.
    src=Path(__file__).with_name("association-tokens.py")
    spec=importlib.util.spec_from_file_location("connector_tokens",src)
    mod=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    mod.TERMS=terms
    idx={w:i for i,w in enumerate(terms)}
    cards=np.array(sorted(idx[w] for w in words))
    cues=np.arange(len(terms))
    model,tok=mod.load(mod.MODEL)
    info={}
    for key in ["free","link"]:
        out,meta=mod.generate(model,tok,cues,cards,key,96,256,False)
        file=DIR/(key+".npz")
        np.savez(file,**out)
        meta.update(hash=digest(file),inventory=digest(DIR/"words.json"))
        info[key]=meta
    return info


def graphs(terms):
    import association_graph as graph
    from scipy import sparse
    # Keep the original arrays and all 30k centering statistics untouched.
    graph.TERMS=terms
    graph.INDEX={w.replace(" ","_"):i for i,w in enumerate(terms)}
    assert len(graph.INDEX)==len(terms)
    resources=[("conceptnet","conceptnet.gz",graph.conceptnet,graph.GRAPH_HASH),
               ("edinburgh","edinburgh.json",graph.edinburgh,graph.EAT_HASH),
               ("florida","usf.txt",graph.florida,graph.USF_HASH)]
    hashes={}
    for name,file,loader,expected in resources:
        assert digest(ROOT/file)==expected
        table=graph.build(loader(ROOT/file),name=="conceptnet")
        path=DIR/(name+".npz")
        sparse.save_npz(path,table)
        hashes[name]=digest(path)
        print(name,table.shape,table.nnz,flush=True)
    return dict(hashes=hashes,code=digest(graph.__file__))


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("stage",choices=["qwen","gemma","graphs"])
    job=parser.parse_args().stage
    raw=json.loads((DIR/"words.json").read_text())
    assert len(raw["extra"])==40 and not set(raw["extra"])&set(TERMS)
    terms=TERMS+raw["extra"]
    if job=="gemma":
        out=encode_gemma(raw["extra"])
    elif job=="qwen":
        out=encode_qwen(terms,raw["cards"])
    else:
        out=graphs(terms)
    out.update(codeExtension=digest(__file__),vocabulary=digest(DIR/"words.json"))
    (DIR/(job+".json")).write_text(json.dumps(out,indent=2)+"\n")
    print("Completed",job,flush=True)
