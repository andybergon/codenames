"""Ablate Italian evidence before choosing a shipping size. All private matrices stay in .cache."""
import argparse
import json
import base64
import numpy as np
from italian_evidence import ROOT, read, cards, terms, summary, paired, associations, sha, matrix

# Each independent encoder uses the same standard deviation as Italian E5's
# background. Reserve two other encoders as non-input transfer listeners.
def align(m):
    grid = m[800:]
    return (m - grid.mean()) / grid.std() * read("e5")[800:].std() + read("e5")[800:].mean()


def scaled(name):
    return align(read(name))


def associate(fusion=False):
    # Generate responses to single cues only. No deck or seed is supplied
    # to the language model. Blend exact responses with indirect evidence.
    rows = json.loads((ROOT / "associates.json").read_text())
    assert rows["terms"] == sha("\n".join(terms).encode())
    contexts = [", ".join(x) or t for x, t in zip(rows["pivot"], terms, strict=True)]
    def links(model):
        def vectors(tag):
            info = json.loads((ROOT / f"{model}{tag}.json").read_text())
            raw = (ROOT / f"{model}{tag}.f32").read_bytes()
            assert info["vectors"] == sha(raw) and info["corpus"] == rows["terms"]
            if tag:
                assert info["pivot"] == sha("\n".join(contexts).encode())
            x = np.frombuffer(raw,"<f4").reshape(len(terms),-1)
            x = x - x.mean(0,dtype=np.float64).astype("f")
            return x / np.linalg.norm(x, axis=1, keepdims=True)
        direct, linked = vectors(""), vectors("-assoc")
        n = len(cards)
        return (align(linked @ linked[:n].T), align(linked @ direct[:n].T),
                align(direct @ linked[:n].T))
    components = zip(links("gemma"), links("mpnet"))
    overlap, forward, reverse = [.625*g+.375*p for g,p in components]
    context = align(.40*overlap+.40*forward+.20*reverse)
    native = .625*scaled("gemma")+.375*scaled("mpnet")
    english = np.minimum(.625*scaled("gemma-en")+.375*scaled("mpnet-en"),.48)
    bilingual = .72*native+.28*english
    ids = {w:i for i,w in enumerate(terms)}
    response = np.zeros_like(native)
    for i, words in enumerate(rows["pivot"]):
        for rank, word in enumerate(words):
            j = ids.get(word)
            if j is None:
                continue
            value = 1 - .07*rank
            if j < len(cards):
                response[i,j] += value
            if i < len(cards):
                response[j,i] += .50*value
    print("Explicit links",np.count_nonzero(response),"context",summary(context))
    if fusion:
        # A frequent response like "mare" by itself is weak evidence. Strong
        # ratings can support a direct link, a low rating can veto a false friend.
        grade = np.load(ROOT/"grade.npz")
        rating = np.full_like(native, 3.)
        rating[grade["i"],grade["j"]] = grade["scores"]
        discount = np.clip((2.85-rating)/.8, 0, 1)
        quality = np.clip((rating-3.5)/1.5, 0, 1)
        freq = (response > 0).sum(0)
        specific = np.clip(np.log((len(terms)+1)/(freq+1)) / 5.2,.35,1)
        explicit = response*specific
        def verify(name,negative=.16,strength=.18,bonus=.105,scale=1.58,alpha=.84,source=forward,width=24):
            # Keep the original shortlist when discounting so that an omitted
            # pair cannot replace an explicit low rating merely by its spelling.
            m = (1-strength)*bilingual + strength*source + bonus*explicit
            ids = np.argpartition(-m,width-1,axis=1)[:,:width]
            checked = m - discount*negative + .03*quality
            table(name,checked,width,alpha,.34,scale,ids)
        verify("balanced")
        verify("judged",.24,.14)
        verify("clear",.24,.22,.12,1.67,.88)
        verify("spare",.16,.18,.105,1.58,.84,forward,12)
        verify("text",.19,.25,.095,1.64,.85,context)
        verify("specific",.15,0,.115)
        verify("rated",.19,0,0)
        verify("clean",.21,.12,.08,1.7)
        return
    # Compare one-way, two-way, direct response and multi-source approaches.
    def blend(label, signal, strength, bonus, scale=1.55, width=24, alpha=.82, tail=.46):
        m = (1-strength)*bilingual + strength*signal + bonus*response
        table(label,m,width,alpha,tail,scale)
    blend("exact",context,0,.115)
    blend("forward",forward,.29,.07)
    blend("related",overlap,.29,.07)
    blend("links",context,.29,.07)
    blend("lightlinks",context,.16,.045)
    blend("heavy",context,.43,.09)
    blend("soft",context,.29,.07,1.39)
    blend("swift",context,.29,.07,1.68)
    blend("sparse",context,.29,.07,1.55,12)
    blend("solo",context,.92,.07,1.55,24,.88)
    blend("mutual",np.minimum(context,bilingual),.44,.09,1.7)
    blend("vivid",context,.4,.105,1.65,24,.9,.28)


def table(name, m, size, alpha, tail, scale, selected=None):
    # Six bits encode affinity, ten encode the column. Scores round to the
    # nearest 1/100 with a 0.63 ceiling. Rare peaks stay well separated.
    row = np.arange(len(terms))[:, None]
    ids = np.argpartition(-m, size - 1, axis=1)[:, :size] if selected is None else selected.copy()
    assert ids.shape == (len(terms),size)
    ids.sort(axis=1)
    affinity = np.rint(m[row, ids] * 100).clip(0, 63).astype("<u2")
    packed = ((affinity << 10) | ids).astype("<u2")
    raw = packed.tobytes()
    data = dict(version=1, terms=terms, width=size, blend=alpha, tail=tail, scale=scale,
                data=base64.b64encode(raw).decode())
    data_bytes = (json.dumps(data, ensure_ascii=False, separators=(",", ":"))+"\n").encode()
    (ROOT / f"{name}.json").write_bytes(data_bytes)
    e5 = read("e5")
    padded = e5 * tail
    padded[row, ids] = e5[row, ids]*(1-alpha) + alpha*affinity.astype("f")*.01
    new = padded * scale
    new.tofile(ROOT / f"matrix-{name}.bin")
    print(name, len(data_bytes), sha(data_bytes)[:10], summary(new)[-4:],
          [round(float(associations(new, paired(s))),3) for s in (
              "wordsim353-italian-rel.txt","wordsim353-italian.txt","simlex-italian.txt")])


def build():
    g, p = scaled("gemma"), scaled("mpnet")
    mix = .625*g + .375*p
    print("Scores exclude the original deck words from scale fitting.")
    print("Gemma, MPNet, blend", summary(g), summary(p), summary(mix))
    for label, m in [("gem",g), ("mp",p), ("mix",mix)]:
        table(label+"24", m, 24, .70, .52, 1.15)
    for k in (8, 48, 96):
        table(f"mix{k}", mix, k, .70, .52, 1.15)
    table("shrink",mix,48,.45,.72,1.10)
    table("strong",mix,48,.85,.35,1.15)
    table("flat",mix,48,.70,.52,1.0)
    table("wide",mix,48,.70,.52,1.32)
    table("agree",mix-.22*abs(g-p),48,.70,.52,1.27)
    # Downweight board words that look like the closest candidate for almost
    # every clue. Clip the self-pair before estimating the card baseline.
    adjust = np.mean(np.partition(mix[800:],-50,axis=0)[-50:],axis=0)
    table("density",mix-.35*(adjust-adjust.mean()),48,.70,.52,1.2)


def bilingual():
    for model in ["gemma-en", "mpnet-en"]:
        meta = json.loads((ROOT / (model+".json")).read_text())
        assert meta["pivot"] == sha("\n".join(json.loads((ROOT / "translation.json").read_text())["pivot"]).encode())
        m = matrix(model)
        m.astype("<f4").tofile(ROOT / ("matrix-"+model+".bin"))
    ita = .625*scaled("gemma")+.375*scaled("mpnet")
    eng = .625*scaled("gemma-en")+.375*scaled("mpnet-en")
    # A translated homonym or plural must not become as strong as an exact card.
    eng = np.minimum(eng, .48)
    ita = np.minimum(ita, .56)
    mix = .55*ita + .45*eng
    print("Bilingual", summary(mix))
    for label, m in [("native",ita), ("pivot",eng), ("bi",mix), ("bistrong",.35*ita+.65*eng),
                     ("bimild",.70*ita+.30*eng), ("both",mix-.22*abs(ita-eng))]:
        table(label, m, 24, .82, .46, 1.43 if label=="both" else 1.30)
    table("bifast", mix, 10, .82, .46, 1.36)
    table("bifull", mix, 48, .82, .46, 1.36)
    table("bipure", mix, 24, .97, .35, 1.31)
    table("biwide", mix, 24, .82, .46, 1.52)
    table("bicool", mix, 24, .82, .46, 1.12)
    table("bidense", mix, 24, .70, .62, 1.40)


def likelihood():
    meta = json.loads((ROOT / "likelihood.json").read_text())
    assert meta["matrix"] == sha((ROOT/"matrix-bi.bin").read_bytes())
    assert meta["scores"] == sha((ROOT/"likelihood.npz").read_bytes())
    raw = np.load(ROOT/"likelihood.npz")
    ids = raw["ids"]
    row = np.arange(len(terms))[:, None]
    g = .625*scaled("gemma")+.375*scaled("mpnet")
    e = np.minimum(.625*scaled("gemma-en")+.375*scaled("mpnet-en"),.48)
    mixed = .68*g+.32*e
    centered = raw["logp"]-.7*raw["prior"]
    def apply(name, features=mixed, weight=.016, offset=1.5, blend=.82, scale=1.30, tail=.46,
              logodds=centered, compact=None):
        x=features.copy()
        x[row,ids] += np.clip(weight*(logodds+offset),-.15,.115)
        keep=ids
        if compact:
            order=np.argsort(-x[row,ids],axis=1,kind="stable")
            keep=np.take_along_axis(ids,order[:,:compact],axis=1)
        table(name,x,keep.shape[1],blend,tail,scale,keep)
    apply("llbase",weight=0)
    apply("llsoft",weight=.008)
    apply("ll")
    apply("llhigh",weight=.026)
    apply("llnative",features=g)
    apply("llstrong",features=.45*g+.55*e)
    apply("llcal",offset=3.0,scale=1.39)
    apply("llfast",compact=8)
    apply("ll12",compact=12)
    apply("llpmi",logodds=raw["logp"]-raw["prior"],offset=-1.5)
    apply("llraw",logodds=raw["logp"],offset=9)
    apply("llsafe",weight=.018,offset=0,scale=1.17)
    apply("llpure",blend=.94)
    apply("llmatch",weight=.012,blend=.70,scale=1.40)


def calibrate():
    g = .625*scaled("gemma")+.375*scaled("mpnet")
    e = np.minimum(.625*scaled("gemma-en")+.375*scaled("mpnet-en"),.48)
    m = .72*g+.28*e
    table("speed",m,24,.82,.46,1.42)
    table("speed2",m,24,.82,.46,1.55)
    table("speed3",m,24,.82,.46,1.68)
    table("mini",m,16,.82,.46,1.47)
    table("pace",m,32,.82,.46,1.47)
    table("core",.84*g+.16*e,24,.82,.46,1.42)
    table("easy",.6*g+.4*e,24,.87,.40,1.44)
    table("light",.62*g+.38*e,12,.87,.40,1.45)


def guard(graded=False, gated=False):
    # Discounts apply to retrieved edges only. Keep the column even if an
    # unsupported spelling match has fallen below the shortlist threshold.
    g = .625*scaled("gemma")+.375*scaled("mpnet")
    e = np.minimum(.625*scaled("gemma-en")+.375*scaled("mpnet-en"),.48)
    m = .72*g+.28*e
    width = 24
    ids = np.argpartition(-m,width-1,axis=1)[:,:width]
    row = np.arange(len(terms))[:,None]
    bigrams = [set(zip(w,w[1:])) for w in terms]
    def echo(i,j):
        x,y = terms[i],terms[j]
        a,b = bigrams[i],bigrams[j]
        return max(2*len(a&b)/(len(a)+len(b)), .50 if x[:2]==y[:2] or x[-3:]==y[-3:] else 0)
    similarity=np.array([[echo(i,j) for j in v] for i,v in enumerate(ids)])
    shape=np.clip((similarity-.18)*3.2,0,1)
    low=np.clip((.145-e[row,ids])/.13,0,1)
    negative=np.clip((.115-e[row,ids])/.14,0,1)
    supported=np.clip((e[row,ids]-.16)/.16,0,1)
    if gated:
        # A low-scoring omitted edge should never overtake a verified one
        # just because the original encoder found a near-spelling match.
        def guarded(name, bias, cap, penalty, alpha=.86, scale=1.55, tail=.2):
            x=m.copy()
            support=np.maximum(e[row,ids],0)
            limit=np.maximum(.07,bias+cap*support)
            x[row,ids]=np.minimum(x[row,ids],limit)-penalty*shape*np.clip((.30-support)/.16,0,1)
            table(name,x,width,alpha,tail,scale,ids)
        guarded("tail",1,1,0,alpha=.82)
        guarded("cap",.09,1,.08)
        guarded("min",.04,1,.09)
        guarded("hinge",.075,1.15,.095)
        guarded("spell",1,1,.16)
        guarded("literal",.04,1.1,.14,alpha=.90,scale=1.65)
        guarded("moderated",.045,1.2,.12,alpha=.84,scale=1.45,tail=.32)
        return
    def variant(name,delta,scale=1.55,blend=.82):
        x=m.copy()
        x[row,ids]+=delta
        table(name,x,width,blend,.46,scale,ids)
    if not graded:
        variant("shape",-.15*low*shape)
        variant("verify",-.13*low*shape-.065*negative+.025*supported)
        variant("strict",-.16*low*shape-.12*negative+.03*supported)
        variant("meaning",-.11*negative+.035*supported,1.52)
        variant("fluent",-.18*low*shape-.085*negative+.035*supported,1.62,.90)
        variant("ground",-.18*low*shape-.105*negative+.03*supported,1.7)
        return
    grade=json.loads((ROOT/"grade.json").read_text())
    assert grade["hash"]==sha((ROOT/"grade.npz").read_bytes())
    scores=np.load(ROOT/"grade.npz")
    text=np.full_like(m,3.)
    text[scores["i"],scores["j"]]=scores["scores"]
    rating=np.clip((text[row,ids]-3)/1.25,-1,1)
    delta=-.15*low*shape-.075*negative+.02*supported
    variant("moderate",delta+.055*rating,1.5)
    variant("firm",delta+.10*rating,1.5)
    variant("quiet",delta+.10*rating,1.37)
    variant("steady",delta+.075*rating,1.63)
    variant("equal",.085*rating,1.54)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--pivot",action="store_true")
    parser.add_argument("--likelihood",action="store_true")
    parser.add_argument("--calibrate",action="store_true")
    parser.add_argument("--guard",action="store_true")
    parser.add_argument("--graded",action="store_true")
    parser.add_argument("--gated",action="store_true")
    parser.add_argument("--associate",action="store_true")
    parser.add_argument("--fusion",action="store_true")
    args = parser.parse_args()
    if args.associate or args.fusion:
        associate(args.fusion)
    elif args.guard or args.graded or args.gated:
        guard(args.graded,args.gated)
    else:
        (calibrate if args.calibrate else likelihood if args.likelihood else bilingual if args.pivot else build)()
