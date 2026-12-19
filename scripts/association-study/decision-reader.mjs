// Public inputs only. A score byte is a log weight in sixteenths, plus a
// common offset. The cutoff is calibrated to an attempt budget, not to risk.
export function createDecisionReader(dictionary, loadRow, cut) {
  const {clues,cards}=dictionary;
  if (!Array.isArray(clues) || !Array.isArray(cards) || clues.length!==30000 ||
      cards.length!==400 || new Set(clues).size!==clues.length ||
      new Set(cards).size!==cards.length || typeof loadRow!=="function" ||
      ![cut?.first,cut?.later].every(x=>Number.isFinite(x) && x>=0 && x<=2)) {
    throw Error("Unexpected Core score table");
  }
  const cueIds=new Map(clues.map((s,i)=>[s,i]));
  const ids=new Map(cards.map((s,i)=>[s,i]));
  const clean=s=>s.trim().replace(/\s+/gu," ").toLowerCase();
  return function suggest({clue,words,number,...extra}) {
    if (Object.keys(extra).length) throw Error("Use only a public clue, count and list of words");
    if (typeof clue!=="string" || !clue.trim()) throw Error("Enter a clue");
    const id=cueIds.get(clean(clue));
    if (id==null) throw Error("Clue outside the 30,000-word bank. Try a different word.");
    if (!Array.isArray(words) || !words.length || words.length>25 ||
        !words.every(w=>typeof w==="string" && w.trim())) throw Error("Enter 1 to 25 cards");
    if (!Number.isInteger(number) || number<1 || number>Math.min(9,words.length)) {
      throw Error("Choose a count from 1 to 9, up to the number of cards.");
    }
    const selected=words.map(w=>ids.get(clean(w)));
    if (selected.includes(undefined)) {
      throw Error("Outside the Core deck · "+words[selected.indexOf(undefined)].toUpperCase());
    }
    if (new Set(selected).size!==selected.length) throw Error("Remove duplicate cards");
    const row=loadRow(id);
    if (!(row instanceof Uint8Array) || row.length!==400) throw Error("Invalid score row");
    const order=words.map((_,i)=>i).sort((a,b)=>
      row[selected[b]]-row[selected[a]] || selected[a]-selected[b]);
    const e=new Float64Array(number+1);
    e[0]=1;
    const confidence=new Float64Array(number);
    const top=row[selected[order[0]]];
    for (let j=order.length-1;j>=0;j--) {
      const w=Math.exp((row[selected[order[j]]]-top)/16);
      for (let k=number;k>=1;k--) {
        const part=w*e[k-1];
        e[k]+=part;
        if (j<number && k===number-j) confidence[j]=part/e[k];
      }
    }
    let attempts=0;
    for (let j=0;j<number;j++) {
      if (j>=2) confidence[j]=Math.min(confidence[j],confidence[j-1]);
      if (attempts===j && confidence[j]>=(j===0?cut.first:cut.later)) attempts++;
    }
    return {ranking:order.slice(0,number),confidence:[...confidence],attempts};
  };
}
