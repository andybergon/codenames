// Shared by the private browser demo and the Node parity checks. The caller
// provides exactly one public clue and public cards. No scores or secret roles.
export function createMobileReader(dictionary, loadRow) {
  const { clues, cards } = dictionary;
  if (!Array.isArray(clues) || !Array.isArray(cards) || clues.length!==30000 ||
      cards.length!==400 || new Set(clues).size!==clues.length ||
      new Set(cards).size!==cards.length || typeof loadRow!=="function") {
    throw Error("Unexpected Core dictionary");
  }
  const cueIds = new Map(clues.map((s,i)=>[s,i]));
  const ids = new Map(cards.map((s,i)=>[s,i]));
  const clean = s=>s.trim().replace(/\s+/gu," ").toLowerCase();
  return function rank({clue,words,...extra}) {
    if (Object.keys(extra).length) throw Error("Use public words and one clue only");
    if (typeof clue!=="string" || !clue.trim()) throw Error("Enter a clue");
    const id = cueIds.get(clean(clue));
    if (id==null) throw Error("Clue outside the 30,000-word bank. Try a different word.");
    if (!Array.isArray(words) || !words.length || words.length>25 ||
        !words.every(w=>typeof w==="string" && w.trim())) throw Error("Enter 1 to 25 cards");
    const chosen = words.map(word=>ids.get(clean(word)));
    if (chosen.includes(undefined)) {
      throw Error("Outside the Core deck · "+words[chosen.indexOf(undefined)].toUpperCase());
    }
    if (new Set(chosen).size!==chosen.length) throw Error("Remove duplicate cards");
    const row = loadRow(id);
    if (!(row instanceof Uint8Array) || row.length!==450) throw Error("Invalid clue row");
    const position = new Int16Array(400).fill(-1);
    let at = 0;
    for (let group=0; group<450; group+=9) {
      const high = row[group+8];
      for (let i=0;i<8;i++) {
        const card = row[group+i]+(((high>>i)&1)<<8);
        if (card>=400 || position[card]!==-1) throw Error("Invalid card order");
        position[card] = at++;
      }
    }
    return chosen.map((_,i)=>i).sort((a,b)=>position[chosen[a]]-position[chosen[b]]);
  };
}
