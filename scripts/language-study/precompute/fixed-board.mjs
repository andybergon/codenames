// Research only. The caller supplies already loaded, canonical card rows.
// Each one has both Float32 lanes plus sparse revisions. Materialize the
// active columns in the same clue order and layout used by the app.
export function getItalianBoard(cache, entries, index, { boardScores }) {
  const { rows } = cache;
  const stride = entries.length;
  const candidates = new Float32Array(stride * index.clues.length);
  const warnings = new Float32Array(candidates.length);
  const veto = new Uint8Array(index.clues.length);
  for (const { word, entryIndex } of entries) {
    const id = index.italianLinks.id(word);
    const { targets, risks, edits, corrected, danger } = rows[id];
    for (let i = 0, pos = entryIndex; i < targets.length; i++, pos += stride) {
      candidates[pos] = targets[i];
      warnings[pos] = risks[i];
    }
    if (index.italianLinks !== index.italianBotLinks) {
      for (let i = 0; i < edits.length; i++) {
        const pos = edits[i] * stride + entryIndex;
        candidates[pos] = corrected[i];
        warnings[pos] = danger[i];
      }
    }
    for (const row of index.italianBoard.checks[id].blocked) veto[row] = 1;
  }
  return {
    board: boardScores(entries), candidates, warnings, stride,
    legal(_entries, excluded) {
      for (const term of excluded) {
        const i = index.italianLinks.id(term);
        if (i !== undefined) veto[i] = 1;
      }
      const result = [];
      for (let i = 0; i < veto.length; i++) if (!veto[i]) result.push(i);
      return result;
    },
  };
}
