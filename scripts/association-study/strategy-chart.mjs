// The standalone chart uses aggregates and four constructed examples only.
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const directory = new URL("../../docs/evaluations/association-study/", import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name + ".json", directory)));
const sweep = read("vocabulary-games");
const speed = read("vocabulary-speed");
const openings = read("pressure");
const mobile = read("mobile-signals");
const whole = mobile.results.openings;
const norms = read("extra-associations").results.openings;
const portable = read("portable-decisions");
const stops = portable.crossed;
const transfer = read("transfer-clues").results;
const guessers = read("guesser-games").results;
const priorStops = read("decisions").crossed;
assert.equal(stops.turns,whole.turns);
assert.deepEqual(stops.methods.v1.means,priorStops.methods.v1.means);
assert.equal(norms.n,whole.turns);
assert.equal(norms.means.mobile.recall,whole.models.mobile.recall);
const links = read("combination").results.openings;
const earlier = read("strategy-games").duel;
const fresh = read("cohere-duels").competition.matched;
const planner = read("partner-games").duel;
const screen = read("clue-screen");
assert.deepEqual(screen.diagnostic.names, ["cohere-v4", "mpnet-base", "voyage-4-large"]);
assert.equal(screen.boards, 256);
const ownerNames = {four:"Four", hybrid:"Hybrid", standalone:"Standalone", union:"Both lists"};
const clueRows = Object.fromEntries(screen.diagnostic.names.map(id => {
  const {profiles, comparisons} = screen.games[id];
  return [id, Object.entries(ownerNames).map(([key, name]) => {
    const {rate, vet, multi, early, meanTurns, games} = profiles[key];
    assert.equal(games, screen.boards);
    const difference = key === "four" ? null : comparisons[key+"-four"].deltas.correctCardsPerTurn;
    return {name, rate, vet, multi, early, meanTurns, difference, ms:screen.timings[key].median};
  })];
}));
const policies = ["bge-small", "plan-greedy", "plan-wide"];
const partners = ["mpnet-base", "voyage-4-large-1024-expanded", "cohere/embed-v4.0"];
const sizes = Object.keys(sweep.measured).map(Number);
assert.deepEqual(sizes, [3000,10000,20000,30000,100000]);
assert.equal(whole.turns, links.turns);
assert.equal(whole.models.gemini.recall, links.models.gemini.recall);
assert.equal(openings.boards, 512);
assert.equal(sweep.games, 512 * sizes.length * policies.length);
assert.equal(speed.matches,speed.boards*sizes.length*policies.length);
const games = sizes.map(n => policies.map((id,i) => {
  const {games, rate, meanTurns, multi, vet, wrong, neutral, fun} = sweep.measured[n].profiles[id];
  assert.equal(games, 512);
  const {medianMs,p95Ms}=speed.results[n][["current","greedy","planner"][i]];
  return {rate, meanTurns, multi, vet, wrong, neutral, fun:fun.score, medianMs, p95Ms};
}));
const pressure = sizes.slice(0,-1).map(n => partners.map(id => openings.panel[id].results[n].correct));
const duel = (name, value) => {
  const {winRate, interval, boards, winsBySide:{red,blue}} = value;
  assert.equal(boards, 512);
  assert(Math.abs(winRate - (red + blue) / (boards * 2)) < 1e-6);
  return {name,winRate,interval,wins:red+blue};
};
const data = {
  examples:read("decision-examples").examples,
  sizes, games, pressure,
  duels:[
    duel("Planner · BGE", planner), duel("Four · BGE",earlier.same),
    duel("Four · MPNet",earlier["mpnet-base"]),duel("Four · Voyage",earlier["voyage-4-large"]),
    duel("Four · Cohere",fresh),
  ],
  guesses:[duel("BGE clues",guessers.bge.duel),duel("Four-model clues",guessers["four-legal"].duel)],
  turns:whole.turns,
  people:[
    ["Gemma",whole.models.gemma],["Gemini",whole.models.gemini],
    ["Gemini + links",links.models["Cloud links"]],["Gemini + links + rank 16",whole.models.links16],
    ["Local mix",whole.models.local],["Local + SWOW",norms.means.localNorms],
    ["Combined mix",whole.models.mobile],["Combined + SWOW",norms.means.mobileNorms],
  ],
  policies:[["Current",stops.methods.v1.means],["Order only",stops.methods.sameAttempts.means],
    ["Order + stopping",stops.methods.matched.means],["Try every pick",stops.methods.allDeclared.means]],
  fallback:stops.servingRecall.combined,
  extra:[["Experiment 2",transfer.experiment2.all],["Experiment 4",transfer.experiment4.all],
    ["Exp. 4, new boards",transfer.experiment4.differentBoards]].map(([label,group])=>({
      label,n:group.n,scores:["gemma","local","localNorms"].map(id=>group.means[id].recall)})),
  paired:norms.paired["mobileNorms vs gemini"].recall.family,
  count:whole.contrasts["mobile vs gemini"].firstAgreement.byFamily.n,
};

function render(d) {
  const $ = id=>document.getElementById(id);
  const pct = (n,k=2)=>(100*n).toFixed(k)+"%";
  const fmt = n=>n.toLocaleString("en-US");
  const names=["Current","Greedy","Planner"];
  const colors = ["var(--base)","var(--mid)","var(--best)"];
  const metrics = {
    rate:["Correct cards per turn",[1.2,1.4,1.6,1.8,2,2.2],v=>v.toFixed(3)],
    meanTurns:["Turns per game",[6,7,8,9,10,11,12],v=>v.toFixed(2)],
    multi:["Clues for two or more cards",[.3,.4,.5,.6,.7,.8,.9,1],v=>pct(v,1)],
    fun:["Fun Index out of 100",[60,70,80,90,100],v=>v.toFixed(1)],
    medianMs:["Fresh board median in milliseconds",[0,100,200,300,400,500,600],v=>v.toFixed(1)],
    p95Ms:["Fresh board p95 in milliseconds",[0,100,200,300,400,500,600,700],v=>v.toFixed(1)],
    opening:["Correct cards per opening",[1.6,1.7,1.8,1.9,2,2.1,2.2],v=>v.toFixed(3)],
  };
  let at=3;
  const metric = ()=>$("metric").value;
  const opening = ()=>metric()==="opening";
  const labels = ()=>opening()?["MPNet","Voyage","Cohere"]:names;
  const rows = ()=>opening()?d.pressure:d.games.map(cells=>cells.map(c=>c[metric()]));
  const n = i=>d.sizes[i]/1000+"k";
  function select(index){
    at=index;
    const values=rows()[at];
    const format=metrics[metric()][2];
    $("active").textContent=n(at)+" clues";
    $("values").innerHTML=labels().map((name,i)=>'<div><span class="legend"><i class="s'+i+'"></i>'+name+'</span><strong>'+format(values[i])+'</strong></div>').join("");
    $("focus").setAttribute("x1",positions[at]);
    $("focus").setAttribute("x2",positions[at]);
    Array.from($("tiers").children).forEach((el,i)=>el.setAttribute("aria-pressed",i===at));
    $("hazards").textContent=opening()?"Four-model clues. Each guesser had to keep picking until the first miss or the clue number.":"Planner mistakes in 512 games · "+d.games[at][2].wrong+" opponent, "+d.games[at][2].neutral+" neutral, "+d.games[at][2].vet+" Vet.";
    $("explain").textContent=opening()?"512 matched openings per size. The four-model search uses a 30k bank. No 100k trial here.":metric()==="fun"?"A project heuristic that rewards 8 to 12 turns. No player ratings.":"512 matched games per size and strategy. BGE guessed for both teams. The vocabulary tiers are equally spaced.";
    if(metric().endsWith("Ms")){
      $("hazards").textContent="Apple M5 Pro · Node · 120 timed openings per size after 8 warmups.";
      $("explain").textContent="Includes preparing a fresh board with embeddings ready. Greedy and planner times almost coincide. No download, rendering or network time.";
    }
  }
  let positions=[];
  function plot(){
    const series=rows();
    const [label,ticks]=metrics[metric()];
    const width=Math.max(210,$("plot").clientWidth),left=39,right=width-29,top=12,bottom=188;
    const x=i=>left+(right-left)*i/(series.length-1);
    const y=v=>bottom-(v-ticks[0])*(bottom-top)/(ticks.at(-1)-ticks[0]);
    positions=series.map((_,i)=>x(i));
    $("ylabel").textContent=label;
    $("plot").setAttribute("viewBox","0 0 "+width+" 200");
    $("plot").setAttribute("aria-label",label+" by available clues. "+series.map((row,i)=>n(i)+" clues. "+row.map((v,k)=>labels()[k]+" "+metrics[metric()][2](v)).join(", ")).join(". "));
    let out=ticks.map(v=>'<line x1="'+left+'" x2="'+right+'" y1="'+y(v)+'" y2="'+y(v)+'" class="grid"/><text x="'+(left-7)+'" y="'+(y(v)+4)+'" text-anchor="end">'+(metric()==="multi"?pct(v,0):Number(v.toFixed(1)))+'</text>').join("");
    out+='<line id="focus" y1="3" y2="'+(bottom+9)+'" stroke="currentColor" opacity=".22" stroke-width="2"/>';
    for(let i=0;i<3;i++){
      const points=series.map((r,j)=>x(j)+","+y(r[i])).join(" ");
      const marks=series.map((r,j)=>{
        const shape=i===0?'<rect x="-3.6" y="-3.6" width="7.2" height="7.2"/>':i===1?'<path d="M0 -5L5 0L0 5L-5 0Z"/>':'<circle r="4.3"/>';
        return '<g transform="translate('+x(j)+' '+y(r[i])+')">'+shape+'</g>';
      });
      out+='<g fill="'+colors[i]+'"><polyline points="'+points+'" fill="none" stroke="'+colors[i]+'" stroke-width="'+(i===2?3:2)+'" stroke-linejoin="round" '+(i===1?'stroke-dasharray="6 4"':'')+'/>'+marks.join("")+'</g>';
    }
    $("plot").innerHTML=out;
    const space=(right-left)/(series.length-1);
    $("tiers").innerHTML=series.map((_,i)=>'<button type="button" aria-label="'+fmt(d.sizes[i])+' clues" style="left:'+x(i)+'px;width:'+Math.min(54,space-2)+'px">'+n(i)+'</button>').join("");
    Array.from($("tiers").children).forEach((el,i)=>el.onclick=()=>select(i));
    select(Math.min(at,series.length-1));
  }
  $("metric").onchange=plot;
  $("plot").onclick=e=>{
    const loc=e.clientX-$("plot").getBoundingClientRect().left;
    select(positions.reduce((best,p,i)=>Math.abs(p-loc)<Math.abs(positions[best]-loc)?i:best,0));
  };
  new ResizeObserver(plot).observe($("plot"));
  plot();
  function people(){
    const key=$("peopleMetric").value;
    const size=key==="multi"?1491:key==="firstAgreement"?d.count:d.turns;
    const min=key==="avoid"?0:key==="recall"?0.65:0.55;
    const max=key==="avoid"?0.07:key==="recall"?0.8:0.75;
    $("humanAxis").innerHTML=scale(min,max);
    $("people").innerHTML=d.people.map(([name,model],i)=>{
      const v=model[key],position=(v-min)/(max-min)*100;
      return '<div class="row"><span>'+name+'</span><div class="track"><i class="point" style="left:'+position+'%;background:'+colors[i===d.people.length-1?2:i<2?0:1]+'"></i></div><b>'+pct(v)+'</b></div>';
    }).join("");
    $("peopleNote").textContent=fmt(size)+" recorded turns. "+({
      recall:"Mean fraction of intended cards found at the intended count. Combined + SWOW gained "+(100*d.paired.delta).toFixed(2)+" points over Gemini (95% interval "+d.paired.interval.map(v=>(v*100).toFixed(2)).join(" to ")+").",
      multi:"Only clues intended for multiple cards. Each turn counts equally.",
      firstAgreement:"The top prediction matched the first recorded guess. This measures agreement, including human mistakes.",
      avoid:"Lower is better. The ranked guesses include a black card. This is exposure before applying any stop rule.",
    })[key];
  }
  function scale(low,high){
    return '<span></span><span class="scale"><span>'+pct(low,0)+'</span><span>'+pct((low+high)/2,1).replace(".0%","%")+'</span><span>'+pct(high,0)+'</span></span>';
  }
  function actions(){
    const key=$("stopMetric").value;
    const [max,note]={
      goals:[1,"Friendly cards found before the turn ended. Untargeted friendly cards count too."],
      neutral:[.22,"Turns ending on a neutral card. Lower is better."],
      black:[.05,"Turns ending on a black card. Lower is better."],
      planned:[1.3,"Mean guesses planned per turn, before stopping on a mistake."],
    }[key];
    $("stops").innerHTML=d.policies.map(([name,model],i)=>{
      const v=model[key],color=colors[[0,1,2,0][i]];
      const format=key==="goals"||key==="planned"?v.toFixed(3):pct(v);
      return '<div class="row"><span>'+name+'</span><div class="track"><span class="bar" style="background:'+color+';width:'+pct(v/max)+'"></span></div><b>'+format+'</b></div>';
    }).join("");
    $("stopNote").textContent=note+" Order only keeps each original guess count. Attempting every pick raises both neutral and black hits.";
  }
  $("stopMetric").onchange=actions;
  actions();
  function exercise(){
    const example=d.examples[$("trialClue").selectedIndex];
    $("trialResponse").replaceChildren();
    $("trialWords").replaceChildren(...example.words.map(word=>{
      const el=document.createElement("button");
      el.type="button";
      el.textContent=word;
      el.setAttribute("aria-pressed","false");
      el.onclick=()=>{
        for(const candidate of $("trialWords").children) candidate.setAttribute("aria-pressed",String(el===candidate));
        $("trialResponse").replaceChildren(...[["Gemini",example.gemini],["12 MB file",example.portable]].map(([label,p])=>{
          const entry=document.createElement("div"),title=document.createElement("strong"),answer=document.createElement("span");
          title.textContent=label;
          answer.textContent=p.attempts===0?"Pass":p.top.slice(0,p.attempts).join(" → ")+(p.attempts<p.top.length?" → pass":"");
          const detail=document.createElement("small");
          detail.textContent=p.attempts<p.top.length?"Next in rank · "+p.top[p.attempts]:"Both picks planned";
          entry.append(title,answer,detail);
          return entry;
        }));
      };
      return el;
    }));
  }
  $("trialClue").replaceChildren(...d.examples.map(row=>{
    const option=document.createElement("option");
    option.value=row.clue;
    option.textContent=row.clue.toUpperCase()+" · "+row.number;
    return option;
  }));
  $("trialClue").onchange=exercise;
  exercise();
  $("transfer").innerHTML=d.extra.map(({label,n,scores})=>'<tr><th scope="row">'+label+'<small>'+fmt(n)+' clues</small></th>'+
    scores.map((value,i)=>'<td style="color:'+(i===2?"var(--best)":"inherit")+'">'+pct(value,1)+'</td>').join("")+'</tr>').join("");
  $("winAxis").innerHTML=scale(0,1);
  $("peopleMetric").onchange=people;
  people();
  $("fallback").textContent=pct(d.fallback);
  function showWins(){
    const owner=$("role").value==="owner";
    $("duelIntro").textContent=owner?
      "The planner and the four-model clue giver each face the current clue giver. Both teams use the guesser named in each row.":
      "Win rate of the 12 MB guesser against Gemini. Both teams use the same bot clue giver. These are synthetic clues.";
    $("duelScope").textContent=owner?
      "MPNet and Voyage informed selection. Cohere used matched score scales. No human played these games.":
      "The compact method improved on recorded human clues but lost ground on bot clues. Keep BGE for its own bot partner.";
    $("duels").innerHTML=(owner?d.duels:d.guesses).map(({name,winRate,interval:[lo,hi],wins})=>
    '<div class="row contest"><span>'+name+'</span><div class="track" title="'+wins+'/1,024 wins, 95% interval '+pct(lo)+' to '+pct(hi)+'"><i class="middle"></i><i class="range" style="left:'+pct(lo)+';width:'+pct(hi-lo)+'"></i><i class="point" style="left:'+pct(winRate)+';background:'+(winRate<.5?"var(--loss)":"var(--best)")+'"></i></div><b>'+pct(winRate)+'</b><small>'+pct(lo,1)+' to '+pct(hi,1)+'</small></div>').join("");
  }
  $("role").onchange=showWins;
  showWins();
}

function renderClues(rows) {
  const $ = id => document.getElementById(id);
  const percent = x => (100*x).toFixed(1)+"%";
  const metrics = {
    rate:[1.2, x=>x.toFixed(3)],
    meanTurns:[18, x=>x.toFixed(2)],
    multi:[1, percent],
    early:[1, percent],
  };
  const signed = n => (n>0?"+":n<0?"−":"")+Math.abs(n).toFixed(4);
  function draw() {
    const metric = $("clueMetric").value;
    const [max,format] = metrics[metric];
    const group = rows[$("cluePartner").value];
    $("clueResults").innerHTML=group.map(({name,vet,...row},i) =>
      '<div class="clueRow"><span>'+name+'</span><div class="track" aria-hidden="true">'+
      '<i class="bar" style="background:var(--'+["best","mid","base","best"][i]+');width:'+
      (row[metric]*100/max)+'%"></i></div><b>'+format(row[metric])+'</b><strong>'+vet+'</strong></div>'
    ).join("");
    $("clueDiffs").innerHTML=group.map(({name,difference,ms})=>
      '<tr><th scope="row">'+name+'</th><td>'+(difference?signed(difference.estimate):"Base")+
      '</td><td>'+(difference?signed(difference.lower)+" to "+signed(difference.upper):"n/a")+
      '</td><td>'+ms.toFixed(2)+'</td></tr>'
    ).join("");
    $("clueScale").textContent="0 to "+(max===1?"100%":max);
    const delta=group[1].difference;
    $("clueLead").textContent=delta.upper>=0
      ? "With MPNet guessing, Four and hybrid were too close to call."
      : "Four gained "+(-delta.estimate).toFixed(3)+" correct cards per turn over hybrid.";
    $("clueRisk").textContent="Standalone lost "+group[2].vet+" games to the Vet, compared with "+group[0].vet+" for Four.";
  }
  $("cluePartner").onchange=draw;
  $("clueMetric").onchange=draw;
  draw();
}

const clueSection = `<section id="clues">
<header><h2>2a · Who should choose the clue?</h2>
<select id="cluePartner" aria-label="Simulated guesser"><option value="cohere-v4">Cohere v4</option><option value="mpnet-base">MPNet</option><option value="voyage-4-large">Voyage 4</option></select></header>
<p class="intro">Hybrid lets Combined + SWOW suggest clues and Four judge them. Standalone uses Combined + SWOW for both steps.</p>
<div class="clueAxis"><select id="clueMetric" aria-label="Clue generation metric"><option value="rate">Correct cards per turn</option><option value="multi">Multi-card clues</option><option value="early">Early passes</option><option value="meanTurns">Turns per game</option></select><span id="clueScale"></span><span>Vet losses</span></div>
<div id="clueResults" class="rows" aria-live="polite"></div>
<p class="intro" aria-live="polite"><strong id="clueLead"></strong> <span id="clueRisk"></span></p>
<p>30,000 clues · 256 paired games per row. Both teams used the selected guesser. A Vet loss ends the game early, so fewer turns can mean more mistakes.</p>
<details class="trial"><summary>How the strategies work</summary>
<p><b>Four</b> finds clues and checks them against four predicted guessers. Each model can flag a dangerous link to the Vet.</p>
<p><b>Hybrid</b> uses Combined + SWOW to suggest clues and target groups. Four makes the final call. Only two of 512 opening clues came from outside Four’s shortlist.</p>
<p><b>Standalone</b> uses Combined + SWOW for both decisions. Its scores combine the two Google embeddings, word links, a learned correction and human associations. A good match to one card can still lead to an unsafe group.</p>
<p><b>Both lists</b> gives Four both sets of suggestions. It chose the same opening clues and counts as Four on all 512 boards. Searching both took nearly twice as long.</p></details>
<details class="trial"><summary>Paired changes and search time</summary>
<table aria-label="Correct cards per turn relative to Four and warm search latency"><thead><tr><th>Strategy</th><th>Change</th><th>95% interval</th><th>ms</th></tr></thead><tbody id="clueDiffs"></tbody></table>
<p>Change in correct cards per turn versus Four. Intervals use 10,000 resamples of the same boards. Time measures the median warm opening search on 64 boards with precomputed tables, excluding startup.</p></details>
</section>
<script>(${renderClues.toString()})(${JSON.stringify(clueRows).replaceAll("<","\\u003c")});</script>`;

const style = `
:root{color-scheme:light dark;--base:var(--chart-3,#697486);--mid:var(--chart-2,#8471bf);--best:var(--chart-1,#107f73);--loss:var(--destructive,#c34844);--hair:var(--border,rgba(130,138,150,.29));--dim:var(--muted-foreground,#606d7a)}
@media(prefers-color-scheme:dark){:root{--dim:var(--muted-foreground,#a7b3c2);--base:var(--chart-3,#90a2b9);--mid:var(--chart-2,#bba4fa);--best:var(--chart-1,#59c9ad)}}
*{box-sizing:border-box}
body{margin:0;color:var(--foreground,CanvasText);font:14px/1.45 var(--font-sans,system-ui,sans-serif);font-variant-numeric:tabular-nums}
main{max-width:866px;margin:auto}
section{padding:10px 0 15px}
main>section:not(:first-child){border-top:1px solid var(--hair);padding-top:17px}
h2{font-size:16px;line-height:1.35;letter-spacing:-.3px;font-weight:650;margin:0}
p,small,.fine{color:var(--dim);font-size:12px;line-height:1.45;margin:6px 0 0}
.intro{font-size:13px;color:inherit;margin:7px 0 10px}
header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}
select,button{background:var(--secondary,rgba(140,145,150,.1));color:inherit;border:1px solid var(--hair);border-radius:8px;cursor:pointer;font:inherit;font-size:12px;font-weight:550;min-height:33px;padding:4px 8px;max-width:100%}
select:focus-visible,button:focus-visible{outline:2px solid var(--ring,currentColor);outline-offset:1px}
button{position:absolute;transform:translateX(-50%);background:transparent;padding:0;min-height:31px;border-color:transparent}
button[aria-pressed=true]{color:inherit;background:var(--secondary,rgba(130,148,160,.13));border-color:var(--hair);font-weight:750}
button:hover{background:var(--accent,rgba(130,148,160,.18))}
#plot{width:100%;height:200px;display:block;cursor:pointer;overflow:visible}
#plot text{fill:var(--dim);font-size:11px}
.grid{stroke:var(--hair);stroke-width:1}
#tiers{position:relative;height:45px}
select,button{min-height:44px}
select{appearance:none;-webkit-appearance:none;padding-right:28px;background-image:linear-gradient(45deg,transparent 50%,currentColor 50%),linear-gradient(135deg,currentColor 50%,transparent 50%);background-size:5px 5px;background-repeat:no-repeat;background-position:right 15px center,right 10px center}
.axis{text-align:center;margin:0;font-size:11px}
#values,.summary{display:flex;justify-content:space-between;gap:10px;align-items:center}
.summary{margin-top:7px;padding:8px 0;border-block:1px solid var(--hair)}
#active{font-size:13px;white-space:nowrap}
#values{width:74%}#values div{flex:1}
#values strong{display:block;font-size:18px;line-height:1.35;font-weight:650;letter-spacing:-.3px}
.legend{display:flex;gap:6px;align-items:center;font-size:12px;color:var(--dim)}
.legend i{width:8px;height:8px;flex-shrink:0}
.s0{background:var(--base)}.s1{background:var(--mid);transform:rotate(45deg)}.s2{background:var(--best);border-radius:50%}
.rows{display:grid;row-gap:9px;margin:14px 0}
.row{display:grid;align-items:center;grid-template-columns:minmax(104px,31%) 1fr 60px;column-gap:9px;font-size:12px}
.row b{text-align:right;font-size:13px}
.track{height:3px;border-radius:4px;position:relative;background:var(--hair)}
#stops .track{height:8px}.bar{display:block;height:100%;border-radius:4px}
.trial{margin:8px 0 0}.trial summary{line-height:44px;font-weight:600;cursor:pointer;font-size:13px}
.trial label{display:flex;align-items:center;gap:14px;font-weight:550;font-size:13px}
#trialWords{display:flex;flex-wrap:wrap;gap:5px;margin:10px 0}
.trial button{position:static;transform:none;min-width:48px;border-color:var(--hair);padding:4px 10px}
.trial button[aria-pressed=true]{color:var(--best);border-color:currentColor}
#trialResponse{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
#trialResponse strong,#trialResponse span,#trialResponse small{display:block;font-size:12px}
#trialResponse span{font-size:13px;font-weight:550;margin-top:3px}
#trialResponse div{padding:10px 0;border-top:2px solid var(--base)}
#trialResponse div+div{border-color:var(--best)}
table{width:100%;font-size:12px;border-collapse:collapse;font-variant-numeric:tabular-nums;margin:10px 0}
th,td{text-align:right;font-weight:550;padding:6px 3px;border-bottom:1px solid var(--hair)}
th:first-child{text-align:left;padding-left:0}td:last-child{font-weight:750}
thead th,tbody small{color:var(--dim);font-size:11px}tbody small{display:block;font-weight:450;margin:0}
.clueAxis,.clueRow{display:grid;align-items:center;gap:8px;grid-template-columns:89px 1fr 54px 60px;font-size:13px}
.clueAxis{font-size:11px;color:var(--dim)}
.clueAxis select{grid-column:span 2;justify-self:start;max-width:100%;color:var(--foreground,CanvasText)}
.clueRow .track{height:9px}
.clueRow strong,.clueRow b,.clueAxis span{text-align:right}
.clueRow strong{font-weight:550}
#clueResults{gap:14px}
#clueScale{white-space:nowrap}
#clues .trial summary{line-height:1.45;min-height:44px;padding:12px 0}
#clues .trial{border-top:1px solid var(--hair);margin:8px 0 0}
#clues .trial+.trial{margin-top:0}
#clues .trial[open]{padding-bottom:10px}
#clues .trial p{margin:0 0 8px;max-width:76ch}
@media(max-width:480px){.clueAxis,.clueRow{grid-template-columns:75px 1fr 51px 44px;gap:5px;font-size:12px}.clueAxis{font-size:11px}.clueAxis select{font-size:12px}#clueScale{font-size:10px}.clueAxis span{white-space:normal}#clues table{font-size:11px}}
.scale{display:flex;justify-content:space-between;font-size:10px;color:var(--dim)}
#winAxis,#humanAxis{margin:12px 0 -7px}
.contest{grid-template-columns:minmax(104px,23%) 1fr 60px 110px}
.contest small{margin:0;text-align:right;font-size:11px}
.contest .track{height:3px}
.middle,.range,.point{position:absolute;top:50%;transform:translateY(-50%)}
.middle{width:1px;left:50%;height:17px;background:var(--dim);opacity:.65}
.range{background:currentColor;height:4px;border-radius:2px}
.point{height:9px;width:9px;border-radius:50%;transform:translate(-50%,-50%);box-shadow:0 0 0 1px var(--background,Canvas)}
#peopleNote,#explain{margin-top:5px}
@media(max-width:520px){header{gap:7px}select{font-size:13px}#values{width:100%}.summary{flex-wrap:wrap;gap:4px}#active{font-size:11px;color:var(--dim)}.row{column-gap:6px}.contest{grid-template-columns:98px 1fr 59px}.contest small{grid-column:2/4;font-size:10px;margin-top:0}.contest .track{margin:0 3px}.rows{row-gap:7px}}
@media(max-width:320px){.row{grid-template-columns:88px 1fr 55px}.row b{font-size:12px}#values strong{font-size:15px}.legend{gap:4px;font-size:11px}button{font-size:11px}}
`;
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Treats · English strategy comparisons</title><style>${style}</style></head>
<body><main>
<section id="vocabulary">
<header><h2>1 · Strategy gains at each vocabulary size</h2>
<select id="metric" aria-label="Game metric"><option value="rate">Correct cards per turn</option><option value="meanTurns">Turns per game</option><option value="multi">Multi-card clues</option><option value="fun">Fun Index</option><option value="medianMs">Selection time · median</option><option value="p95Ms">Selection time · p95</option><option value="opening">Other partners · openings</option></select></header>
<p class="intro">Planning at 30k beat the current strategy at 100k. Expanding the planner to 100k added just 2.2%.</p>
<p id="ylabel"></p><svg id="plot" role="img"></svg><div id="tiers" aria-label="Select vocabulary size"></div><p class="axis">Available clues</p>
<div class="summary" aria-live="polite"><b id="active"></b><div id="values"></div></div>
<p id="hazards"></p><p id="explain"></p>
</section>
<section id="duel">
<header><h2>2 · Head-to-head win rate</h2>
<select id="role" aria-label="Head-to-head comparison"><option value="owner">Clue givers</option><option value="guess">Guessers on bot clues</option></select></header>
<p id="duelIntro" class="intro"></p>
<div id="winAxis" class="row contest"></div><div id="duels" class="rows" aria-live="polite"></div>
<p>1,024 games per row, swapping colors on 512 boards. The center mark is 50%. Ranges show 95% intervals by board.</p>
<p id="duelScope"></p>
</section>
${clueSection}
<section id="interpretation">
<header><h2>3 · Interpreting recorded human clues</h2>
<select id="peopleMetric" aria-label="Human replay metric"><option value="recall">Target recall</option><option value="multi">Multi-target recall</option><option value="firstAgreement">First guess agreement</option><option value="avoid">Black card in top picks</option></select></header>
<div id="humanAxis" class="row"></div><div id="people" class="rows" aria-live="polite"></div>
<p id="peopleNote"></p>
<p>Every visible card competed. Fits held out the opening board and clue family. The local mix uses Gemma, word links, Qwen and a learned correction. The combined mix adds Gemini. SWOW adds human responses from Small World of Words.</p>
<p>With the one-byte scores, 30k clues and direct Gemini fallback on 606 misses, combined + SWOW reached <b id="fallback"></b>.</p>
</section>
<section id="decisions">
<header><h2>4 · When to guess again</h2>
<select id="stopMetric" aria-label="Stopping policy metric"><option value="goals">Friendly cards per turn</option><option value="neutral">Neutral hits</option><option value="black">Black hits</option><option value="planned">Planned guesses</option></select></header>
<p class="intro">The new order and stopping rule found 5.1% more friendly cards than the current policy with nearly the same number of planned guesses.</p>
<div id="stops" class="rows" aria-live="polite"></div><p id="stopNote"></p>
<p>7,703 cooperative turns. All policies kept the original guesses on misses. On a smaller, overlapping 1,414-turn split the single offline file with fallback gained 3.1%.</p>
<details class="trial"><summary>Try four examples and compare your first pick</summary>
<label>Pick a card for <select id="trialClue" aria-label="Example clue"></select></label>
<div id="trialWords" role="group" aria-label="Visible cards"></div>
<div id="trialResponse" aria-live="polite"></div>
<p>Constructed examples with no answer key. A second pick assumes the first one was correct. No choices are saved.</p>
</details>
</section>
<section>
<h2>5 · Two more sets of human clues</h2>
<p class="intro">Target recall across all 20 cards. The same local model ran with and without the extra human associations.</p>
<table aria-label="Connector target recovery"><thead><tr><th>Connector</th><th>Gemma</th><th>Local mix</th><th>Local + SWOW</th></tr></thead><tbody id="transfer"></tbody></table>
<p>Experiment 4 used only ten boards. Six were absent from the earlier fixtures. The gain for the local mix alone was uncertain. SWOW helped recover pairs, but matching a person's first guess remained inconclusive.</p>
</section>
</main><script>(${render.toString()})(${JSON.stringify(data).replaceAll("<","\\u003c")});</script></body></html>\n`;
writeFileSync(new URL("strategy-results.html",directory),html);
