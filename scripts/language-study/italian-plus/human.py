"""Aggregate the PD-DPSS norms locally. No prompts, responses or weights in git."""
from collections import defaultdict
from io import BytesIO
from pathlib import Path
import json
import subprocess
import unicodedata
import zipfile

import numpy as np
from scipy import sparse
import xlrd

from geometry import CACHE, IDS, TERMS, N, W, sha, write

URL = "https://www.dpss.unipd.it/sites/dpss.unipd.it/files/associations.zip"
PIN = "980486dba9489ae1155265fa448c62ac7b59fea3c4e1abab9fe35d2c81ad2671"


def fetch():
    path = CACHE / "sources/associations.zip"
    if not path.exists():
        path.parent.mkdir(exist_ok=True, parents=True)
        data = subprocess.check_output(["curl", "-fsSL", "--max-time", "50", URL])
        assert sha(data) == PIN
        write(path, data)
    data = path.read_bytes()
    assert sha(data) == PIN
    return data


def clean(text):
    return unicodedata.normalize("NFC", text.strip().lower().rstrip("*"))


def norms():
    # In each workbook, two independent four-column blocks run down the
    # page. Ignore footnotes and page formatting. The last two columns give
    # total mentions in the first three responses and first mentions.
    with zipfile.ZipFile(BytesIO(fetch())) as archive:
        for member in ("associations/A-LE.xls", "associations/LI-Z.xls"):
            tab = xlrd.open_workbook(file_contents=archive.read(member)).sheet_by_index(0)
            for column in (0, 5):
                cue = None
                for i in range(tab.nrows):
                    a, b, all_mentions, first = tab.row_values(i)[column:column+4]
                    if a and a.strip().isalpha():
                        cue = clean(a)
                    if isinstance(all_mentions, float):
                        assert cue and b and 0 <= int(first or 0) <= all_mentions <= 30
                        yield cue, clean(b), int(all_mentions), int(first or 0)


def extract(rows):
    # Direct forward production is stronger evidence than a backward
    # association. Repeated mentions saturate. Missing cells contribute zero.
    direct = defaultdict(float)
    reverse = defaultdict(float)
    for cue, response, count, first in rows:
        a, b = IDS.get(cue, N), IDS.get(response, N)
        if max(a, b) >= N or a == b:
            continue
        strength = min(1., ((count + 1.6 * first) / 20) ** .5)
        if b < W:
            direct[a, b] = max(direct[a, b], strength)
        if a < W:
            reverse[b, a] = max(reverse[b, a], .78 * strength)
    return dict(direct), dict(reverse)


def neighbors(rows):
    # Compare production profiles among cues, and the profiles of cues
    # eliciting two responses. Retain all response words as intermediates.
    lookup = {w: i for i, w in enumerate(sorted(set(TERMS).union(x for r in rows for x in r[:2])))}
    a, b, weight = zip(*[(lookup[c], lookup[r], n + 1.6*f) for c, r, n, f in rows if c != r])
    m = sparse.csr_matrix((np.sqrt(weight), (a, b)), shape=(len(lookup), len(lookup)))
    pos = np.array([lookup[w] for w in TERMS])
    def profile(x):
        x = x[pos, :]
        length = np.asarray(x.multiply(x).sum(axis=1)).ravel()
        # Shrink tiny intersections. Singletons sharing a cue are insufficient.
        x = (sparse.diags(1 / np.sqrt(18 + length)) @ x).tocsr()
        g = (x @ x[:W].T).tocoo()
        return {(int(i), int(j)): float(min(.68, (v-.075)*2.1))
                for i, j, v in zip(g.row, g.col, g.data) if i != j and v > .085}
    return merge(profile(m), profile(m.T.tocsr()))


def merge(*tables):
    return {key: max(t.get(key, 0) for t in tables) for key in set().union(*tables)}


def stats(d):
    return {str(n): dict(links=sum(i < n for i, j in d), clues=len({i for i, j in d if i < n}),
                         cards=len({j for i, j in d if i < n})) for n in (10000, 30000)}


def main():
    rows = list(norms())
    cues = {c for c, r, n, f in rows}
    assert (len(rows), len(cues)) == (12117, 294)
    direct, reverse = extract(rows)
    joint = merge(direct, reverse)
    shared = neighbors(rows)
    tables = {"direct": direct, "back": reverse, "native": joint, "profile": merge(joint, shared)}
    recorded = dict(url=URL, sha256=PIN, cues=len(cues), responses=len(rows),
                    mentions=sum(n for _, _, n, _ in rows), indexed=sum(c in IDS for c in cues),
                    summaries={})
    for name, grid in tables.items():
        data = json.dumps([[i, j, round(v, 6)] for (i, j), v in sorted(grid.items())],
                          separators=(",", ":")).encode()
        write(CACHE / f"{name}.json", data)
        recorded["summaries"][name] = dict(stats(grid), sha256=sha(data))
        print(name, stats(grid))
    write(CACHE / "human.json", json.dumps(recorded, indent=2).encode())


if __name__ == "__main__":
    main()
