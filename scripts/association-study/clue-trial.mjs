// One public prediction for every legal clue, count and model. All data stay
// private. This module is also embedded in the offline exercise.
export function createClueTrial() {
  const policies=["gemini","portable"];
  const requireState=(test,message)=>{if(!test) throw Error(message);};

  // The ranking is independent of the clue count. Store each position in
  // five bits. The spare bits hold all nine stop points in mixed radix.
  function pack(order,attempts) {
    requireState(order.length===9 && attempts.length===9 && new Set(order).size===9 &&
      order.every(i=>Number.isInteger(i) && i>=0 && i<25),"Invalid order");
    let digits=0;
    for(let i=8;i>=0;i--){
      const n=attempts[i];
      requireState(Number.isInteger(n) && n>=0 && n<=i+1,"Invalid planned count");
      digits=digits*(i+2)+n;
    }
    return Uint8Array.from(order,(index,i)=>index|(((digits>>>(3*i))&7)<<5));
  }

  function unpack(bytes,number) {
    requireState(bytes.length===9 && Number.isInteger(number) && number>=1 && number<=9,"Invalid lookup");
    const ranking=Array.from(bytes,b=>b&31);
    requireState(new Set(ranking).size===9 && ranking.every(i=>i<25),"Invalid stored order");
    let digits=0;
    for(let i=8;i>=0;i--) digits=(digits<<3)|(bytes[i]>>>5);
    requireState(digits<3628800,"Invalid stored counts");
    for(let k=1;k<number;k++) digits=Math.floor(digits/(k+1));
    return {ranking:ranking.slice(0,number),attempts:digits%(number+1)};
  }

  function validate(board,response) {
    if(response===null) return;
    requireState(response && Object.keys(response).sort().join(",")==="clue,targets","Unexpected fields");
    const {targets,clue}=response;
    requireState(typeof clue==="string" && /^[a-z]{1,48}$/u.test(clue),"Use a single English word with letters only.");
    requireState(Array.isArray(targets) && targets.length>=1 && targets.length<=9 &&
      new Set(targets).size===targets.length && targets.every(w=>board.some(c=>c.word===w && c.team==="friendly")),
      "Choose one or more of your cards.");
  }

  // This is the first place the generated key and human targets meet the
  // predicted order. A bad card ends a turn, even if a later pick would win.
  function score(board,targets,plan) {
    const {ranking,attempts}=plan;
    const top=ranking.map(i=>board[i].word);
    const ranked=top.filter(word=>targets.includes(word)).length;
    const picked=[];
    let friendly=0,found=0,stop="count";
    for(const i of ranking.slice(0,attempts)) {
      const {word,team}=board[i];
      picked.push(word);
      if(team!=="friendly") { stop=team;break; }
      friendly++;
      if(targets.includes(word)) found++;
    }
    if(stop==="count" && attempts<targets.length) stop="pass";
    return {top,ranked,picked,found,friendly,stop};
  }

  function report(boards,answers,lookup){
    requireState(Array.isArray(answers) && answers.length>=1 && answers.length<=boards.length,
      "Check the number of submitted boards.");
    const summary={answered:0,covered:0,skipped:0,targets:0,rows:[]};
    for(const key of policies) summary[key]={found:0,friendly:0,recall:0,enemy:0,neutral:0,assassin:0,pass:0,count:0};
    for(const [i,response] of answers.entries()){
      const board=boards[i];
      validate(board,response);
      const row={number:i+1,response};
      summary.rows.push(row);
      if(response===null){ summary.skipped++;continue; }
      summary.answered++;
      const {clue,targets}=response;
      const plans=lookup(i,clue,targets.length);
      if(plans===null) continue;
      summary.covered++;
      summary.targets+=targets.length;
      for(const key of policies){
        const result=score(board,targets,plans[key]);
        const t=summary[key];
        t.found+=result.found;
        t.friendly+=result.friendly;
        t.recall+=result.ranked/targets.length;
        t[result.stop]++;
        row[key]=result;
      }
    }
    for(const key of policies) summary[key].recall=summary.covered?summary[key].recall/summary.covered:null;
    return summary;
  }
  return {pack,unpack,validate,score,report,policies};
}
