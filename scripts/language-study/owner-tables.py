"""Owner-only ablations. The guesser keeps the original unmodified 30k clean table."""
import argparse
import base64
import json
from pathlib import Path
import runpy

import numpy as np
from italian_evidence import ROOT, terms, read, sha

LINKS = runpy.run_path(str(Path(__file__).with_name("italian-links.py")))
BASE = json.loads((ROOT/"clean30.json").read_bytes())
OWNER_ROWS = len(terms)
assert BASE["terms"][:OWNER_ROWS]==terms


def encode(m, width):
    ids=np.argpartition(-m,width-1,axis=1)[:,:width]
    ids.sort(axis=1)
    affinity=np.clip(np.rint(np.take_along_axis(m,ids,axis=1)*100),0,63).astype("<u2")
    return base64.b64encode(((affinity<<10)|ids).astype("<u2").tobytes()).decode()


def recipes():
    # Keep a version with exactly the same bytes and only reweight the E5
    # channel. Test an additional tiny vocabulary of native-language links.
    for name,blend,tail,scale in [
        ("oanchor",.54,.70,1.35),("oquiet",.45,.78,1.18),("oassert",.45,.78,1.48),
        ("otrust",.65,.58,1.43),("ohalf",.50,.50,1.32),("odirect",.32,.82,1.22),
        ("ofast",.60,.70,1.56),("oboth",.50,.94,1.35),("ocheck",.67,.88,1.37),
        ("otame",.68,.64,1.25)]:
        yield name,dict(blend=blend,scale=scale,tail=tail,width=BASE["width"],
                        data=base64.b64encode(base64.b64decode(BASE["data"])[:OWNER_ROWS*2*BASE["width"]]).decode())
    g,p=LINKS["scaled"]("gemma"),LINKS["scaled"]("mpnet")
    direct=read("e5")
    clean=read("clean")/BASE["scale"]
    # Quantize only after forming the independent signals. No test listener
    # vectors or ratings from the Italian response survey enter these rules.
    for name,grid,width,blend,tail,scale in [
        ("ogem",g,24,.68,.67,1.33),("ogem8",g,8,.70,.65,1.35),
        ("ogem16",g,16,.72,.69,1.48),("ogem48",g,48,.67,.67,1.35),
        ("ogemstrong",g,24,.65,.76,1.56),("ogembal",g,24,.5,.75,1.34),
        ("olocal",.8*g+.2*p,24,.6,.71,1.35),
        ("otwo",.7*g+.3*clean,24,.64,.65,1.38),
        ("othree",.55*g+.15*p+.3*clean,24,.61,.68,1.48),
        ("oagree",.7*g+.3*clean-.23*abs(g-direct),24,.65,.64,1.48),
        ("oconfirm",.7*g+.3*clean-.3*abs(g-clean),24,.62,.7,1.44),
        ("omedian",np.median(np.stack([g,clean,direct]),axis=0),24,.75,.70,1.51),
        ("ocompact",.72*g+.28*clean,12,.63,.64,1.44),
        ("osmall",.72*g+.28*clean,8,.63,.64,1.44),
        ("owide",.72*g+.28*clean,48,.63,.64,1.44),
    ]:
        yield name,dict(blend=blend,scale=scale,tail=tail,width=width,data=encode(grid,width))


def write(key,body):
    target=ROOT/(key+".json")
    raw=(json.dumps(body,ensure_ascii=False,separators=(",",":"))+"\n").encode()
    if target.exists():
        assert target.read_bytes()==raw, target
    else:
        with target.open("xb") as f:
            f.write(raw)
    print(key,len(raw),sha(raw)[:10])


def join(key, direct=0, association=0):
    # A shared table needs only the new coefficients. Different rows cover
    # Owner search to 10k, independently of guesser coverage to 30k.
    data=json.loads((ROOT/(key+".json")).read_bytes())
    assert data.pop("terms")==terms and data.pop("version")==1
    if base64.b64decode(BASE["data"]).startswith(base64.b64decode(data["data"])):
        assert data.pop("width")==BASE["width"]
        data.pop("data")
    if direct or association:
        data.update(warnDirect=direct,warnAssociation=association)
    return {**BASE,"owner":data}


def safety():
    # A strong positive association with another card can matter even when
    # the scoring channel ranks it below its sparse top-K cutoff.
    for channel,name in [("oassert","shared"),("othree","base"),("ogemstrong","native"),
                         ("otwo","mixed"),("ocompact","compact"),("wide","wide")]:
        for suffix,d,a in [("both",1.14,.76),("guard",1.30,.9),("mild",1,.6)]:
            yield "risk"+name+suffix,join(channel,d,a)
    for channel,name in [("othree","base"),("ogemstrong","native")]:
        for suffix,d,a in [("direct",1.18,0),("links",0,.86)]:
            yield "risk"+name+suffix,join(channel,d,a)


def supported():
    # A two-card clue should not rely on a second card that the actual
    # operative would pass over. Cap its score by that operative's evidence.
    # The cap acts before sparse retrieval. Keep the two dangers separate.
    direct=read("e5")
    gemma=LINKS["scaled"]("gemma")
    first=read("clean")
    for key,ge,extra,scale,cap,width,d,a in [
        ("anchor",.42,.22,1.56,1,16,1.1,.78),
        ("narrow",.42,.22,1.56,1,8,1.1,.78),
        ("broad",.42,.22,1.56,1,32,1.1,.78),
        ("swift",.42,.22,1.69,1.06,16,1.1,.78),
        ("both",.5,.12,1.62,1,16,1.2,.88),
        ("literal",.62,0,1.55,1.05,16,1.14,.76),
        ("balanced",.34,.32,1.56,1.05,16,1.1,.78),
        ("strict",.48,.2,1.55,.88,16,1.1,.78),
        ("safer",.44,.2,1.58,1,16,1.3,.94),
        ("quiet",.48,.2,1.43,1,16,1.1,.78),
        ("quick",.48,.2,1.62,1,16,0,0),
        ("tiny",.48,.2,1.62,1,5,1.1,.78),
        ("brisk",.48,.2,1.75,1,16,1.25,.84),
        ("lean",.32,.26,1.67,1,8,1.15,.85),
    ]:
        signal=ge*gemma+extra*(first/BASE["scale"])+(1-ge-extra)*direct
        support=np.minimum(signal*scale,first*cap)
        owner=dict(scale=1.28,blend=1,tail=.32,width=width,
                   data=encode(support/1.28,width),warnDirect=d,warnAssociation=a)
        yield "backed"+key,{**BASE,"owner":owner}


def joint():
    # Test a soft discount for an unsupported second pick. Calibrate strong
    # consensus links separately from guesses that only one model predicts.
    direct=read("e5")
    gemma=LINKS["scaled"]("gemma")
    first=read("clean")
    support=np.clip((first-.15)/.135,0,1)
    for label,ge,extra,scale,bonus,deduction,width,d,a in [
        ("main",.45,.18,1.56,.055,.10,16,1.14,.80),
        ("soft",.45,.18,1.57,.026,.065,16,1.14,.80),
        ("hard",.45,.18,1.54,.052,.17,16,1.14,.80),
        ("sure",.43,.15,1.53,.08,.20,16,1.2,.92),
        ("high",.45,.18,1.68,.06,.12,16,1.2,.85),
        ("guard",.45,.18,1.63,.045,.10,16,1.3,.96),
        ("quick",.45,.18,1.67,.04,.055,16,1.14,.78),
        ("sprint",.45,.18,1.72,.08,.14,16,1.16,.85),
        ("tiny",.45,.18,1.61,.045,.11,6,1.12,.8),
        ("wide",.45,.18,1.59,.05,.12,32,1.12,.8),
        ("direct",.33,.16,1.63,.06,.12,12,1.2,.86),
        ("native",.59,.04,1.54,.07,.15,12,1.14,.86),
        ("consensus",.39,.22,1.57,.052,.09,12,1.2,.85),
        ("even",.33,.34,1.6,.035,.12,12,1.1,.8),
        ("pace",.53,.12,1.59,.044,.085,12,1.14,.7),
        ("free",.45,.18,1.56,.055,.10,16,0,0),
    ]:
        signal=ge*gemma+extra*(first/BASE["scale"])+(1-ge-extra)*direct
        score=signal*scale+bonus*support-deduction*(1-support)
        owner=dict(scale=1.28,blend=1,tail=.32,width=width,
                   data=encode(score/1.28,width),warnDirect=d,warnAssociation=a)
        yield "joint"+label,{**BASE,"owner":owner}


def vet():
    # Test the cost of a Vet miss separately from other hazards. Limit the
    # safety premium to positive similarities and never apply it to a guess.
    for label,source,factor in [
        ("sure","jointsure",.55),("guard","jointguard",.55),
        ("hard","jointhard",.55),("sprint","jointsprint",.65),
        ("soft","jointsure",.30),("high","jointhigh",.55),
        ("direct","jointdirect",.55),("consensus","jointconsensus",.55),
    ]:
        body=json.loads((ROOT/(source+".json")).read_bytes())
        body["owner"]["extraVet"]=factor
        yield "vet"+label,body


def assured():
    # Keep useful near-threshold links while preventing a very weak teammate
    # match from being promoted on the strength of the other views alone.
    direct=read("e5")
    gemma=LINKS["scaled"]("gemma")
    first=read("clean")
    agreement=np.clip((first-.15)/.135,0,1)
    mix=.43*gemma+.42*direct+.15*first/BASE["scale"]
    for label,scale,bonus,cap,width,d,a,vet_cost in [
        ("clear",1.56,.080,1.30,16,1.20,.95,.55),
        ("fast",1.65,.084,1.33,16,1.19,.95,.55),
        ("strict",1.64,.080,1.17,16,1.19,1,.65),
        ("prudent",1.60,.085,1.22,16,1.32,1.05,.60),
        ("small",1.63,.080,1.25,10,1.22,.96,.65),
        ("light",1.64,.085,1.27,8,1.18,.92,.50),
        ("solo",1.60,.085,1.25,16,0,0,.65),
        ("balanced",1.57,.087,1.24,16,1.22,.94,.80),
        ("sprint",1.75,.090,1.27,16,1.28,1,.75),
    ]:
        score=np.minimum(mix*scale+bonus*agreement-.18*(1-agreement),first*cap+.025)
        owner=dict(scale=1.28,blend=1,tail=.32,width=width,
                   data=encode(score/1.28,width),warnDirect=d,warnAssociation=a,extraVet=vet_cost)
        yield "assured"+label,{**BASE,"owner":owner}


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--assemble",nargs="+")
    p.add_argument("--safety",action="store_true")
    p.add_argument("--supported",action="store_true")
    p.add_argument("--joint",action="store_true")
    p.add_argument("--vet",action="store_true")
    p.add_argument("--assured",action="store_true")
    args=p.parse_args()
    if args.assured:
        for key,body in assured():
            write(key,body)
    elif args.vet:
        for key,body in vet():
            write(key,body)
    elif args.joint:
        for key,body in joint():
            write(key,body)
    elif args.supported:
        for key,body in supported():
            write(key,body)
    elif args.safety:
        for key,body in safety():
            write(key,body)
    elif args.assemble:
        for key in args.assemble:
            write(key+"pair",join(key))
    else:
        for key,spec in recipes():
            write(key,dict(version=1,terms=terms,**spec))
