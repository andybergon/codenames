"""Self-contained comparison for T3 and local files. All values come from the aggregate reports."""
import argparse
import json
from batch import DOC, ARMS, load


def chart_data():
    opening = load(DOC/"openings.json")
    blind = load(DOC/"blind.json")
    games = load(DOC/"games.json")
    duels = load(DOC/"duels.json")["challengers"] | load(DOC/"additional-duels.json")["challengers"]
    keys = ["control","four","wide","human","fourWide","fourHuman","wideHuman","all"]
    assert sorted(keys)==sorted(ARMS)
    names = ["Current · 10k","Four · 10k","30k only","Padova · 10k","Four · 30k",
             "Four + Padova · 10k","Padova · 30k","All three · 30k"]
    public = ["3 outside embeddings","Astra + Sol"]
    paired = ["3 outside embeddings","Deployed guesser"]
    def averages(a,b,key):
        return [[table["scores"][k][key] for table in (a,b)] for k in keys]
    def offers(kind,key):
        return averages(opening[kind],blind[kind],key)
    def gameset(key):
        return averages(games["transfer"],games["same"],key)
    def outcome(k,p):
        if k=="control":
            return .5
        return duels[k][p]["win95"][0]
    def duels_for(p,q):
        return [[outcome(k,r) for r in (p,q)] for k in keys]
    tests = load(DOC/"replication.json")["matches"]
    def matchup(a,p,label):
        x=tests[a][p]
        return dict(label=label,wins=x["wins"],games=x["games"],interval=x["win95"])
    assert blind["commonPairs"]==blind["boards"]==128 and opening["commonPairs"]==opening["boards"]==512
    return dict(names=names,series=[
        dict(tab="Openings",label="Correct cards before the first mistake",limit=2,unit="",legend=public,
             values=offers("natural","correct"),
             note="The clue giver chose the number. Three outside models played 512 openings each. Astra and Sol played 128 different openings each. Compare strategies within each color. Guessers saw all 25 words and no roles."),
        dict(tab="Wins",label="Games won against the current strategy",limit=1,unit="%",legend=paired,
             baseline=.5, values=duels_for("transfer","same"),
             note="Both teams used the same guesser and swapped sides on 256 boards. The 50% line marks an even match. The outside models played 1,536 games per comparison and the deployed guesser played 512. The 512-board follow-up is separate."),
        dict(tab="Follow-up",label="Repeat matchups on 512 boards",matches=[
            matchup("wide vs control","same","30k vs current · deployed guesser"),
            matchup("fourWide vs control","transfer","Four 30k vs current · outside average"),
            matchup("fourWide vs control","itbert","Four 30k vs current · Italian SBERT"),
            matchup("fourWide vs control","use","Four 30k vs current · DistilUSE"),
            matchup("fourWide vs control","m3","Four 30k vs current · BGE-M3"),
            matchup("all vs fourWide","transfer","All three vs Four 30k · outside average")],
            note="Each row shows wins for the first strategy with both colors. The line around each dot is a 95% interval by board. An even match is 50%. The outside average combines the three models shown below it."),
        dict(tab="Second pick",label="Second card correct after a correct first pick",limit=1,unit="%",legend=public,
             values=offers("natural","second"),
             note="Only openings where the clue giver chose two. A different friendly card still counts as a success. The set of eligible boards changes with the strategy."),
        dict(tab="Exact pair",label="Both intended cards found when asked for two",limit=1,unit="%",legend=public,
             values=offers("pair","exact"),
             note="The same boards and the same number for every strategy. A different friendly card counts as a miss. This separates identifying the intended pair from finding any two friendly cards."),
        dict(tab="Turns",label="Average turns per game",limit=16,unit="",legend=paired,
             values=gameset("turns"),
             note="Both teams used the strategy shown. A game can also end early when someone hits the Vet. Read this alongside Vet risk. The deployed guesser could pass early."),
        dict(tab="Vet risk",label="Games that ended on the Vet",limit=.5,unit="%",legend=paired,
             values=gameset("vet"),
             note="Lower is safer. Both teams used the same strategy on 256 boards per guesser. Outside guessers had to guess through the number or until their first mistake."),
        dict(tab="Pace",label="Correct cards per turn across the whole game",limit=2,unit="",legend=paired,
             values=gameset("correct"),
             note="Correct picks divided by turns across all games. The deployed guesser could pass. The three outside guessers played through the number or stopped at the first error."),
        dict(tab="By model",label="Win rate with two different outside guessers",limit=1,unit="%",
             legend=["Italian SBERT","BGE-M3"], baseline=.5, values=duels_for("itbert","m3"),
             note="These two models showed the largest difference. DistilUSE was the third outside guesser. All three are included in Wins. Each model played 512 side-swapped games per comparison.")
    ])


TEMPLATE = r"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Treats | Italian strategy comparison</title>
<style>
:root{color-scheme:light dark;--one:var(--chart-1,light-dark(#087968,#62d9bf));--two:var(--chart-2,light-dark(#995319,#f5b26d));--soft:var(--border,light-dark(#dedfdf,#393c44));--secondary-txt:color-mix(in srgb,var(--muted-foreground,light-dark(#525960,#b6bbc3)) 84%,var(--foreground,currentColor))}
*{box-sizing:border-box}
body{margin:0;color:var(--foreground,light-dark(#232526,#eff2f5));font:14px/1.45 var(--font-sans,system-ui,sans-serif);font-variant-numeric:tabular-nums}
main{width:100%;margin-inline:auto;max-width:860px}
nav{display:flex;flex-wrap:wrap;gap:4px;padding-block:2px 6px}
button{color:inherit;font:inherit;font-weight:550;font-size:12px;border:1px solid var(--soft);background:transparent;padding:5px 9px;border-radius:20px;cursor:pointer}
button:hover{border-color:var(--one)}
button[aria-pressed=true]{background:color-mix(in srgb,var(--one) 12%,transparent);border-color:var(--one);color:var(--one)}
button:focus-visible{outline:2px solid currentColor;outline-offset:2px}
h2{font-size:17px;font-weight:650;line-height:1.28;margin:10px 0 7px;letter-spacing:-.25px}
.legend{display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px;color:var(--secondary-txt);font-size:12px}
.key{display:inline-flex;align-items:center;gap:6px}
.key:before{content:"";display:inline-block;width:11px;height:7px;background:var(--swatch);border-radius:2px}
#chart{margin:13px 0 9px;--label:145px;--num:48px;--gap:12px}
.scale,.entry{display:grid;grid-template-columns:var(--label) minmax(0,1fr) var(--num);column-gap:var(--gap);align-items:center}
.scale{font-size:11px;color:var(--secondary-txt);margin-bottom:4px}
.scale div{display:flex;justify-content:space-between}
.entry{border-top:1px solid color-mix(in srgb,var(--soft) 72%,transparent);min-height:44px;font-size:13px;line-height:1.18}
.entry:last-child{border-bottom:1px solid var(--soft)}
.entry strong{font-weight:550;overflow-wrap:anywhere}
.entry[data-index="0"] strong,.entry[data-index="7"] strong{font-weight:730}
.bars,.values{display:flex;flex-direction:column;justify-content:center;position:relative;height:41px;gap:5px}
.bars:before{content:"";position:absolute;inset:0;background:linear-gradient(to right,transparent calc(50% - .5px),var(--soft) calc(50% - .5px),var(--soft) calc(50% + .5px),transparent calc(50% + .5px));pointer-events:none}
.entry.pivot .bars:after{content:"";position:absolute;top:0;bottom:0;left:50%;border-left:1px dashed var(--secondary-txt)}
.track{height:9px;border-radius:2px;background:color-mix(in srgb,var(--soft) 34%,transparent)}
.fill{height:100%;background:var(--swatch);border-radius:2px}
.values{align-items:flex-end;gap:2px;font-weight:640;font-size:12px}
.values span{color:color-mix(in srgb,var(--swatch) 64%,var(--foreground,currentColor))}
p{font-size:12px;color:var(--secondary-txt);margin:7px 0 0;line-height:1.48}
#detail{border-top:1px solid var(--soft);padding:8px 0 3px}
#detail b{font-weight:650;color:var(--foreground,inherit)}
.duel{padding:9px 0;border-bottom:1px solid var(--soft);font-size:13px}
.duel b{font-weight:580}
.duel .caption,.ticks{display:flex;justify-content:space-between;align-items:baseline;gap:6px}
.ticks,.interval{font-size:11.5px;color:var(--secondary-txt)}
.duel .caption>span{text-align:right;white-space:nowrap;line-height:1.36}
.duel .caption strong{font-size:14px}
.duel .ruler{position:relative;margin:8px 0 3px;background:var(--soft);height:3px}
.ruler:before{content:"";position:absolute;top:-6px;bottom:-6px;left:50%;border-left:1px dashed var(--secondary-txt)}
.ruler i,.ruler em{position:absolute;background:var(--one);border-radius:8px}
.ruler i{top:-1px;height:5px}.ruler em{width:11px;height:11px;top:-4px;transform:translateX(-50%)}
@media(max-width:500px){
#chart{--label:105px;--num:42px;--gap:6px}
.entry{font-size:12px;min-height:47px}.legend{gap:4px 11px;font-size:11.5px}
button{font-size:11.6px;padding:5px 8px}h2{font-size:16px}
}
@media print{button[aria-pressed=false]{display:none}.fill,.key{print-color-adjust:exact}}
</style></head>
<body><main>
<nav aria-label="Comparison metric"></nav>
<section aria-live="polite">
<h2></h2><div class="legend"></div>
<div id="chart" role="group"></div><p id="method"></p>
</section>
<p id="detail"><b>Four</b> checks each clue with four embedding models. <b>Padova</b> adds associations recorded from Italian speakers. <b>All three</b> combines both with 30,000 clues. All players were bots.</p>
</main>
<script>
const data=DATA_PLACEHOLDER;
const el=s=>document.querySelector(s);
const colors=['var(--one)','var(--two)'];
const labels=data.names;
function show(index){
  const s=data.series[index], pct=s.unit==='%';
  const format=n=>pct?(100*n).toFixed(1)+'%':n.toFixed(2);
  const tick=n=>pct?+(100*n).toFixed(2)+'%':+n.toFixed(3);
  [...el('nav').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
  el('h2').textContent=s.label;
  el('#method').textContent=s.note;
  const chart=el('#chart');
  chart.setAttribute('aria-label',s.label);
  if(s.matches){
    el('.legend').innerHTML='';
    const pct=v=>(v*100).toFixed(1)+'%';
    chart.innerHTML='<div class="ticks"><span>0%</span><span>50% · even</span><span>100%</span></div>';
    for(const m of s.matches){
      const [win,lo,hi]=m.interval;
      const div=document.createElement('div');div.className='duel';
      div.innerHTML='<div class="caption"><b>'+m.label+'</b><span><strong>'+pct(win)+'</strong> <span class="interval">['+pct(lo)+', '+pct(hi)+']</span><br><span class="interval">'+m.wins.toLocaleString('en')+' / '+m.games.toLocaleString('en')+' won</span></span></div>'+
        '<div class="ruler"><i style="left:'+100*lo+'%;width:'+100*(hi-lo)+'%"></i><em style="left:'+100*win+'%"></em></div>';
      chart.append(div);
    }
    return;
  }
  el('.legend').innerHTML=s.legend.map((t,i)=>'<span class="key" style="--swatch:'+colors[i]+'">'+t+'</span>').join('');
  chart.innerHTML='<div class="scale"><span>Clue giver</span><div><span>0</span><span>'+tick(s.limit/2)+'</span><span>'+tick(s.limit)+'</span></div></div>';
  for(const [i,pair] of s.values.entries()){
    if(i===0&&s.baseline)continue;
    const row=document.createElement('div');
    row.className='entry'+(s.baseline?' pivot':'');
    row.dataset.index=i;
    row.setAttribute('role','img');
    row.setAttribute('aria-label',labels[i]+', '+pair.map((v,j)=>s.legend[j]+' '+format(v)).join(', '));
    row.innerHTML='<strong>'+labels[i]+'</strong><div class="bars">'+pair.map((v,j)=>
      '<div class="track"><div class="fill" style="--swatch:'+colors[j]+';width:'+Math.min(100,100*v/s.limit)+'%"></div></div>').join('')+
      '</div><div class="values">'+pair.map((v,j)=>'<span style="--swatch:'+colors[j]+'">'+format(v)+'</span>').join('')+'</div>';
    chart.append(row);
  }
}
for(const [i,s] of data.series.entries()){
  const b=document.createElement('button');b.type='button';b.textContent=s.tab;b.onclick=()=>show(i);el('nav').append(b);
}
show(0);
</script>
</body></html>
"""


def build():
    data = chart_data()
    for s in data["series"]:
        if "matches" in s:
            for m in s["matches"]:
                v,lo,hi=m["interval"]
                assert 0<=lo<=v<=hi<=1 and abs(v-m["wins"]/m["games"])<1e-6
            continue
        assert len(s["values"]) == len(data["names"]) and all(0<=v<=s["limit"] for pair in s["values"] for v in pair)
    return TEMPLATE.replace("DATA_PLACEHOLDER",json.dumps(data,ensure_ascii=False,separators=(",",":")))


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--check",action="store_true")
    args=p.parse_args()
    file=DOC/"comparison.html"
    html=build()
    if args.check:
        assert file.read_text()==html
    else:
        file.write_text(html)
