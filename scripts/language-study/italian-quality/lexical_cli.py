"""One isolated subscription request per batch. Offline replay by default."""

import json
import subprocess
import tempfile
import time
from pathlib import Path

import play_cli as cli
from meaning_panel import capacity
from quality_common import CACHE, PLAN, load, sha

RULE = PLAN["sources"]
FLOW = CACHE / "language"
LIMIT = RULE["maxCalls"]
SELECTOR = RULE["openai"]
assert SELECTOR == cli.MODELS["terra"]
assert RULE["maxMeteredUsd"] == RULE["retries"] == 0 and RULE["fallback"] is None
SIZES = {"meaning": 100, "rating": 80}
MEANING = """Sei un lessicografo italiano. Considera ogni lemma o forma scritta isolatamente e rispetta esattamente il suo senso italiano più comune. Per ogni chiave rispondi con una stringa in formato F|english|a,b,c,d. F è 3 per una forma italiana normale, familiare e utilizzabile come indizio autonomo, 2 per una parola comprensibile ma specialistica o una forma meno naturale, 1 per una parola rara, troppo vaga, un forestierismo poco comune o una forma verbale difficile da usare da sola, 0 per rumore, frammenti, nomi propri oscuri o refusi. English è una breve traduzione inglese di uso quotidiano (da una a quattro parole, traduci anche i plurali). a,b,c,d sono le prime quattro associazioni spontanee, diverse e concrete IN ITALIANO, di una sola parola ciascuna. Pensa anche a espressioni comuni ed oggetti collegati. Non usare derivati, somiglianze di lettere o suono, né la parola stessa. Se non c'è alcun significato legittimo usa 0|-|-. Non prendere spunto dalle altre righe. Esempio: 'mirtilli' diventa '3|blueberries|bosco,frutta,torta,viola'. Niente testo extra. Non usare strumenti."""
RATING = """Sei un madrelingua italiano. Valuta in modo rigoroso, su una scala da 0 a 5, quanto sia spontaneo collegare un indizio isolato a ciascuna delle 12 parole elencate. Usa il significato italiano della parola così come è scritta. 5 legame immediato e specifico, 4 legame forte e naturale, 3 plausibile ma indiretto, 2 debole o solo dello stesso ambito, 1 remotissimo, 0 nessun vero rapporto o somiglianza solo grafica o fonetica. Non basta immaginare una storia. Un gioco di lettere non vale. Espressioni note, significati comuni alternativi ed associazioni culturali valgono. Ogni riga è indipendente. Le 12 parole sono divise in tre blocchi di quattro. Restituisci per ogni chiave SOLO tre gruppi di QUATTRO cifre da 0 a 5, nello stesso ordine, separati da uno spazio. Le singole cifre corrispondono alle singole parole. Una riga può anche avere tutti zeri, non scegliere vincitori per forza. Esempio: 'neve: sci sole montagna formica / bianco candela ghiaccio freddo / stivale cane patente pane' diventa '5250 5045 3000'. Non usare strumenti o altre fonti."""


# A calibration vocabulary, independent of all game boards and player choices.
def identity(kind, cases):
    assert kind in SIZES and 1 <= len(cases) <= SIZES[kind]
    data = {f"r{i:02d}": t for i, t in enumerate(cases)}
    schema = {
        "type": "object",
        "properties": {k: {"type": "string"} for k in data},
        "required": list(data),
        "additionalProperties": False,
    }
    prompt = (MEANING if kind == "meaning" else RATING) + "\n" + cli.encode(data)
    flags = [*cli.BASE, "--model", SELECTOR, "--output-schema", "result.json", "-"]
    return {
        "selector": SELECTOR,
        "flags": flags,
        "prompt": prompt,
        "schema": schema,
        "transport": cli.VERSION,
        "kind": kind,
        "timeout": RULE["timeoutSeconds"],
        "retries": 0,
        "fallback": None,
    }


def request_path(spec):
    return FLOW / "responses" / (sha(cli.encode(spec).encode()) + ".json")


def verify(rec, key):
    assert rec["identity"] == key
    assert rec["checksum"] == sha(cli.encode(rec["result"]).encode())
    assert set(rec["result"]) == set(key["schema"]["required"])
    assert all(isinstance(s, str) for s in rec["result"].values())
    assert rec["usage"]["output_tokens"] > 0
    return rec


def request(kind, cases, live=False):
    ident = identity(kind, cases)
    file = request_path(ident)
    if file.exists():
        return verify(load(file), ident)
    if not live:
        raise FileNotFoundError(file)
    assert cli.VERSION == "codex-cli 0.179.0" and cli.EFFORT == "low"
    signed = subprocess.run(
        [cli.BINARY, "login", "status"],
        env=cli.ENV,
        check=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    assert "using ChatGPT" in signed.stdout
    folder = file.parent
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    assert not list(folder.glob("*.stop"))
    assert len(list(folder.glob("*.json"))) + len(list(folder.glob("*.inflight"))) < LIMIT
    assert capacity() <= RULE["maximumUsedPercentBeforeCall"]
    flag = file.with_suffix(".inflight")
    with tempfile.TemporaryDirectory(prefix="treats-lexical-") as cwd:
        cli.write_json(Path(cwd) / "result.json", ident["schema"])
        flag.touch(mode=0o600, exist_ok=False)
        start = time.monotonic()
        try:
            proc = subprocess.run(
                [cli.BINARY, *ident["flags"]],
                input=ident["prompt"],
                env=cli.ENV,
                cwd=cwd,
                capture_output=True,
                timeout=ident["timeout"],
                text=True,
                check=False,
            )
            if proc.returncode:
                raise RuntimeError("Transport failed with exit code " + str(proc.returncode))
            events = [json.loads(line) for line in proc.stdout.splitlines() if line]
            assert not any(e["type"] in ("error", "turn.failed") for e in events)
            items = [e["item"] for e in events if e["type"] == "item.completed"]
            assert all(i["type"] in ("agent_message", "reasoning") for i in items)
            (answer,) = [i["text"] for i in items if i["type"] == "agent_message"]
            (usage,) = [e["usage"] for e in events if e["type"] == "turn.completed"]
            result = json.loads(answer)
            rec = {
                "identity": ident,
                "result": result,
                "checksum": sha(cli.encode(result).encode()),
                "usage": usage,
                "seconds": time.monotonic() - start,
            }
            verify(rec, ident)
            cli.write_json(file, rec)
            flag.unlink()
            return rec
        except Exception as exc:
            cli.write_json(file.with_suffix(".stop"), {"kind": kind, "reason": type(exc).__name__})
            raise
