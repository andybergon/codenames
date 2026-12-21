"""Reweight the Owner's lookup with evidence that does not depend on spelling.

Only uses cached features for the language side. Each process fits the matrices
in under 1.5 GB. Transfer partners and evaluation labels are absent.
"""
import argparse
import json
from pathlib import Path
import runpy

import numpy as np

from italian_evidence import ROOT, sha, read, terms, cards

TABLES = runpy.run_path(str(Path(__file__).with_name("owner-tables.py")))
BASE, encode, save = (TABLES[k] for k in ("BASE", "encode", "write"))
scaled, align = (TABLES["LINKS"][k] for k in ("scaled", "align"))
ids = {w:i for i,w in enumerate(terms)}


def meanings():
    responses=json.loads((ROOT/"associates.json").read_bytes())
    assert responses["terms"]==sha("\n".join(terms).encode())
    contexts = [", ".join(v) or t for t,v in zip(terms,responses["pivot"],strict=True)]
    explicit=np.zeros((len(terms),len(cards)),dtype="f")
    for i,words in enumerate(responses["pivot"]):
        for rank,word in enumerate(words):
            j=ids.get(word,len(terms))
            if j<len(cards):
                explicit[i,j]=max(explicit[i,j],1-.05*rank)
            if i<len(cards) and j<len(terms):
                explicit[j,i]=max(explicit[j,i],.72-.04*rank)

    def center(name, suffix=""):
        tag=name+suffix
        meta=json.loads((ROOT/f"{tag}.json").read_bytes())
        raw=(ROOT/f"{tag}.f32").read_bytes()
        assert meta["vectors"]==sha(raw) and meta["corpus"]==responses["terms"]
        if suffix:
            assert sha("\n".join(contexts).encode())==meta["pivot"]
        v=np.frombuffer(raw,"<f4").reshape(len(terms),-1)
        v=v-v.mean(0,dtype=np.float64).astype("f")
        return v/np.linalg.norm(v,axis=1,keepdims=True)
    def anchor(name):
        # A cue and its response list often use quite different letters.
        v=center(name)
        r=center(name,"-assoc")
        n=len(cards)
        return (.36*align(r @ r[:n].T)+.41*align(r @ v[:n].T)+.23*align(v @ r[:n].T))
    context=.625*anchor("gemma")+.375*anchor("mpnet")
    pivot=np.minimum(.625*scaled("gemma-en")+.375*scaled("mpnet-en"),.48)
    return explicit, context, pivot


def echo(grid):
    # Forbid a spelling shortcut unless the other languages or the response
    # list also connect the pair. Keep the existing legality rules untouched.
    bigrams=[set(zip(w,w[1:])) for w in terms]
    def match(i,j):
        a,b=terms[i],terms[j]
        x,y=bigrams[i],bigrams[j]
        return max(2*len(x&y)/(len(x)+len(y)), .5 if (
            a[:2]==b[:2] or a[-2:]==b[-2:] or a in b or b in a) else 0)
    out=np.zeros_like(grid)
    i,j=np.nonzero(grid>.085)
    out[i,j]=np.fromiter((match(a,b) for a,b in zip(i,j)),dtype="f")
    return np.clip((out-.14)/.32,0,1)


def generate(focus=False, selective=False, graded=False):
    expected=json.loads(Path("docs/evaluations/language-study/owner-selection.json").read_bytes())
    assert sha((ROOT/"vetsure.json").read_bytes())==expected["sha256"]
    direct,g,guess=read("e5"),scaled("gemma"),read("clean")
    agreement=np.clip((guess-.15)/.135,0,1)
    mix=.43*g+.42*direct+.15*guess/BASE["scale"]
    support=1.53*mix+.08*agreement-.20*(1-agreement)
    grade=np.load(ROOT/"grade.npz")
    rating=np.full_like(direct,3.)
    rating[grade["i"],grade["j"]]=grade["scores"]
    positive=np.clip((rating-3.85)/1.15,0,1)
    negative=np.clip((3.45-rating)/1.5,0,1)
    explicit,context,pivot=meanings()
    # A connection must survive changing either the surface form or the
    # language. Explicit associations can rescue idioms and polysemy.
    context=np.clip(context,-.08,.40)
    meaning=np.maximum(.55*pivot+.45*context,.76*context)+.1*explicit
    quality=np.clip((meaning-.045)/.18,0,1)
    spelling=echo(support)
    if graded:
        # Strong agreement permits ambitious clues. With little semantic
        # evidence, limit the target bonus without suppressing warnings.
        conflict=np.clip((.19-pivot)/.12,0,1)*np.clip((.19-context)/.12,0,1)*(1-explicit)
        strength=np.clip(.76*quality+.24*np.clip((np.maximum(pivot,context)-.07)/.135,0,1),0,1)
        merit=.18*positive+.18*explicit-.38*negative
        for name,drop,base,bump,cred,cap,d,a,v,tail in [
            ("semplus",.38,.14,.12,.17,1.31,1.25,1.00,.72,.24),
            ("semlead",.32,.12,.08,.14,1.41,1.24,1.00,.72,.24),
            ("semcore",.31,.10,.08,.18,1.37,1.25,1.07,.75,.22),
            ("semjoint",.40,.08,.07,.07,1.33,1.23,1.00,.67,.23),
            ("semclear",.35,.20,.14,.24,1.29,1.31,1.00,.72,.24),
            ("semclose",.41,.14,.16,.28,1.39,1.30,1.09,.77,.24),
            ("semprecise",.4,.15,.13,.22,1.34,1.37,1.07,.77,.20),
            ("semsignal",.48,.21,.17,.35,1.30,1.39,1.16,.85,.25),
            ("semadapt",.43,.16,.10,.21,1.22,1.2,.95,.55,.3),
            ("semtrust",.42,.19,.085,.24,1.16,1.2,1.01,.70,.28),
        ]:
            score=1.05*support+bump*strength+cred*merit
            score-=drop*conflict*(base+(1-base)*spelling)
            score-=base*(1-strength)*(.4+.6*spelling)
            # Capping the score of weak links reduces the temptation to
            # group an obvious first card with a dubious second one.
            score=np.minimum(score,guess*(cap-.12*(1-strength))+.04)
            rule={**expected["owner"],"warnDirect":d,"warnAssociation":a,"extraVet":v,
                  "tail":tail,"data":encode(score/expected["owner"]["scale"],16)}
            save(name,{**BASE,"owner":rule})
        return
    if selective:
        # A weak translation is informative only when the response list also
        # fails to support the pair. Do not penalize the generic background.
        conflict=np.clip((.15-pivot)/.112,0,1)*np.clip((.155-context)/.105,0,1)*(1-explicit)
        consensus=np.clip((pivot+.9*context-.2)/.3,0,1)
        for name,drop,base,boost,coef,scale,cap,d,a,v in [
            ("semveto",.46,.06,.02,.08,1.04,1.30,1.20,.95,.6),
            ("semcredit",.36,.1,.11,.08,1.02,1.35,1.26,.94,.62),
            ("semrely",.35,.12,.08,.08,1.06,1.38,1.25,1.06,.7),
            ("semclip",.40,.15,.08,.14,1.09,1.23,1.21,.96,.58),
            ("semrescue",.55,.18,.10,.10,1.14,1.36,1.18,.92,.6),
            ("semrich",.52,.23,.09,.19,1.09,1.26,1.25,.97,.65),
            ("semfast",.4,.15,.11,.09,1.16,1.38,1.26,.99,.7),
            ("semspeed",.32,.08,.074,.09,1.09,1.5,1.21,.98,.66),
            ("semnative",.7,.32,.115,.15,1.21,1.34,1.25,1,.6),
            ("semtarget",.56,.31,.06,.12,1.14,1.3,1.27,1.02,.68),
            ("semcalib",.55,.6,.078,.07,1.19,1.42,1.3,.99,.68),
            ("semhigh",.65,.76,.105,.08,1.22,1.4,1.36,1.04,.7),
        ]:
            benefit=.34*positive+.20*explicit-.14*negative
            score=scale*support+boost*consensus+coef*benefit
            score-=drop*conflict*(base+(1-base)*np.maximum(spelling,np.clip((direct-.34)/.20,0,1)))
            score=np.minimum(score,cap*guess+.045)
            rule={**expected["owner"],"warnDirect":d,"warnAssociation":a,"extraVet":v,
                  "data":encode(score/expected["owner"]["scale"],16)}
            save(name,{**BASE,"owner":rule})
        return
    if focus:
        # Apportion the target score by independent agreement, with the
        # tightest cap on edges whose translated meanings drift apart.
        other=scaled("mpnet")
        for name,penalty,credit,bonus,growth,cap,d,a,v,ww in [
            ("semfocus",.21,.38,.015,1.04,1.27,1.24,.96,.62,16),
            ("semplain",.17,.30,.015,1.04,1.27,1.24,.96,.62,16),
            ("semcross",.27,.45,.04,1.12,1.27,1.24,.96,.62,16),
            ("semfirm",.30,.42,.045,1.06,1.21,1.42,1.05,.50,16),
            ("semprime",.27,.48,.04,1.10,1.22,1.45,1.10,.75,16),
            ("semsteady",.23,.46,.025,1.04,1.22,1.42,1.05,.75,16),
            ("semselect",.24,.45,.02,1.06,1.22,1.32,1.08,.72,8),
            ("semcalm",.31,.45,.035,1.04,1.15,1.34,1.10,.64,12),
            ("semwide",.32,.42,.03,1.09,1.28,1.43,1.08,.74,28),
            ("semflow",.22,.42,.065,1.16,1.25,1.36,1.08,.71,16),
        ]:
            proof=np.clip((np.maximum(pivot,context*1.14)-.035)/.15+.56*explicit,0,1)
            strength=np.clip(.76*quality+.24*proof,0,1)
            merit=.12*positive+.18*explicit-.25*negative
            signal=support*growth+bonus*strength+credit*merit
            risk=(1-strength)*(.58+.42*spelling)+.15*(1-proof)
            score=signal-penalty*risk
            # A single shared spelling cannot supply evidence for a high score.
            score=np.minimum(score,.155+1.6*meaning+.30*np.maximum(0,other)+.10*positive+.08*explicit)
            score=np.minimum(score,guess*cap+.03)
            rule={**expected["owner"],"warnDirect":d,"warnAssociation":a,"extraVet":v,
                  "width":ww,"tail":.18,"data":encode(score/expected["owner"]["scale"],ww)}
            save(name,{**BASE,"owner":rule})
        return
    for name,weak,shape,bonus,cap,bump,confidence,wd,wa in [
        ("semform",0,.24,.0,2,0,0,1.20,.92),
        ("semsoft",.12,.10,.03,1.38,.05,0,1.20,.92),
        ("semguard",.19,.18,.04,1.25,.04,0,1.20,.92),
        ("semhard",.36,.22,.07,1.25,.05,0,1.20,.92),
        ("semquick",.30,.16,.12,1.28,.13,0,1.18,.92),
        ("semsure",.30,.18,.075,1.17,.085,.14,1.20,1),
        ("semlink",.28,.20,.10,1.23,.12,.27,1.20,.95),
        ("semlight",.11,.3,.085,1.21,.115,.12,1.23,.95),
        ("semtight",.43,.30,.11,1.18,.13,.22,1.18,.96),
        ("semverify",.29,.17,.08,1.21,.06,.12,1.18,1),
        ("semextra",.46,.32,.115,1.28,.16,.42,1.27,.99),
    ]:
        scaled_score=support*(1+bump)+bonus*quality
        scaled_score+=confidence*(.25*positive+.18*explicit-.60*negative)
        width=16
        score=scaled_score-(1-quality)*(weak+spelling*shape)
        if name=="semverify":
            score=np.minimum(score,.12+.5*direct+1.18*meaning+.04*positive)
        if cap<2:
            score=np.minimum(score,guess*cap+.025)
        owner={**expected["owner"],"warnDirect":wd,"warnAssociation":wa,
               "data":encode(score/expected["owner"]["scale"],width)}
        # Lower tail for missing target pairs. E5 remains a full warning.
        owner["tail"]=.19
        save(name,{**BASE,"owner":owner})


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    group=parser.add_mutually_exclusive_group()
    group.add_argument("--focus",action="store_true")
    group.add_argument("--selective",action="store_true")
    group.add_argument("--graded",action="store_true")
    args=parser.parse_args()
    generate(args.focus,args.selective,args.graded)
