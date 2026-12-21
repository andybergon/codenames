"""Isolated, subscription-only research transport. No apps, API keys, history or labels."""
import argparse
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
import time
from pathlib import Path

ROOT = Path(".cache/treats-language")
BANK = ROOT / "requests"
MODELS = {"astra": "gpt-6.3-astra", "sol": "gpt-6.2-sol", "terra": "gpt-6.1-terra"}
TIMEOUT = 100
EFFORT = "low"
BINARY = shutil.which("codex")
ENV = {key: os.environ[key] for key in ("HOME", "PATH", "TMPDIR", "LANG") if key in os.environ}
VERSION = subprocess.check_output([BINARY, "--version"], env=ENV, text=True).strip()
BASE = ["exec", "--ignore-user-config", "--ignore-rules", "--ephemeral", "--skip-git-repo-check",
        "--sandbox", "read-only", "--disable", "shell_tool", "--disable", "plugins", "--disable",
        "plugin_sharing", "--disable", "tool_suggest", "-c", "project_doc_max_bytes=0",
        "-c", f'model_reasoning_effort="{EFFORT}"', "--json"]
RULES = {
    "guess": "Guess the intended targets of independent Codenames clues. Each case gives a single clue, "
             "its number and every remaining card in shuffled order. Choose exactly number distinct words "
             "from that case, copied verbatim, strongest association first. Consider meaning, compounds, "
             "idioms, cultural connections and alternate senses. Never use words from another case.",
    "owner": "Give a Codenames clue as the spymaster on this board. Choose one ordinary English word "
             "(letters only, no spaces or punctuation) with a number from 1 to 4, and exactly that many "
             "distinct intended friendly words copied verbatim. It cannot be a visible word, a part of one, "
             "an inflection, derivation or spelling hint. Avoid previous clues. Maximize the number a human "
             "would actually guess in order before an error, strongly favor clear links to multiple cards "
             "when safe. Avoid the enemy and neutral cards and especially the assassin.",
}


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as f:
        f.write(encode(data))
    os.replace(f.name, path)


def schema(role):
    def obj(**fields):
        return dict(type="object", properties=fields, required=list(fields), additionalProperties=False)
    text = {"type": "string"}
    words = dict(type="array", items=text)
    fields = {"id": text, "words": words}
    if role == "owner":
        fields.update(clue=text, number={"type": "integer"})
    return obj(answers=dict(type="array", items=obj(**fields)))


def projection(case, role):
    keys = ["clue", "number", "remaining"] if role == "guess" else [
        "friendly", "enemy", "neutral", "assassin", "previous"]
    row = {key: case[key] for key in keys}
    if role == "guess":
        cards = row["remaining"]
        assert isinstance(row["clue"], str) and 1 <= row["number"] <= len(cards) <= 25
    else:
        cards = row["friendly"] + row["enemy"] + row["neutral"] + row["assassin"]
        assert 1 <= len(row["friendly"]) <= 9 and len(row["assassin"]) == 1
        assert all(isinstance(w, str) for w in row["previous"])
    assert all(type(w) is str and w.strip() for w in cards)
    assert len(cards) == len(set(cards))
    return row


def request(cases, role, language):
    assert 1 <= len(cases) <= (1 if role == "owner" else 8)
    inputs = [dict(id=str(n), **projection(t, role)) for n, t in enumerate(cases)]
    # Do not let two versions of one board give each other away.
    if role == "guess":
        assert len({tuple(sorted(x["remaining"])) for x in inputs}) == len(inputs)
    return encode(dict(instruction=RULES[role], language=language, cases=inputs,
                       format="Use only this data and no tools. Return only JSON with answers in input "
                              "order, each with its id and words" +
                              (", plus clue and number." if role == "owner" else ".")))


def command(model, role):
    return [*BASE, "--model", MODELS[model], "--output-schema", "result.json", "-"]


def identity(model, cases, role, language, repeat=0):
    return dict(selector=MODELS[model], transport=VERSION, flags=command(model, role), role=role,
                schema=schema(role), prompt=request(cases, role, language), repeat=repeat,
                timeout=TIMEOUT, retries=0, fallback=None, launcher="isolated-subscription-v1")


def path_for(idn):
    return BANK / (digest(encode(idn).encode()) + ".json")


def verify_output(value, size):
    answers = value["answers"]
    if len(answers) != size or [a["id"] for a in answers] != list(map(str, range(size))):
        raise ValueError("Malformed answer alignment")
    return answers


def invoke(model, cases, role, language="English", *, live=False, repeat=0):
    idn = identity(model, cases, role, language, repeat)
    path = path_for(idn)
    if path.is_file():
        record = json.loads(path.read_text())
        if record["identity"] != idn or record["checksum"] != digest(encode(record["result"]).encode()):
            raise ValueError("Mismatched cached request or response")
        verify_output(record["result"], len(cases))
        return record
    if not live:
        raise FileNotFoundError(path)
    if path.with_suffix(".stop").exists():
        raise RuntimeError(f"Previous interruption for {path.name}. Inspect before resuming.")
    assert "using ChatGPT" in subprocess.run([BINARY, "login", "status"], env=ENV, check=True,
        text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT).stdout
    with tempfile.TemporaryDirectory(prefix="treats-") as sandbox:
        write_json(Path(sandbox) / "result.json", idn["schema"])
        start = time.monotonic()
        try:
            proc = subprocess.run([BINARY, *idn["flags"]], input=idn["prompt"], env=ENV, cwd=sandbox,
                                  capture_output=True, timeout=TIMEOUT, text=True)
            seconds = time.monotonic() - start
            if proc.returncode:
                raise RuntimeError("CLI transport failure: " + (proc.stderr or proc.stdout)[-500:])
            events = [json.loads(s) for s in proc.stdout.splitlines() if s]
            if any(e["type"] in ("error", "turn.failed") for e in events):
                raise RuntimeError("Subscription error, do not retry")
            items = [e["item"] for e in events if e["type"] == "item.completed"]
            if any(item["type"] not in ("agent_message", "reasoning") for item in items):
                raise RuntimeError("Unexpected CLI action")
            messages = [i["text"] for i in items if i["type"] == "agent_message"]
            if len(messages) != 1:
                raise RuntimeError("Expected one answer")
            value = json.loads(messages[0])
            usage, = [e["usage"] for e in events if e["type"] == "turn.completed"]
            assert 0 <= usage["cached_input_tokens"] <= usage["input_tokens"]
            assert 0 < usage["output_tokens"]
            verify_output(value, len(cases))
            record = dict(identity=idn, result=value, usage=usage, seconds=seconds,
                          checksum=digest(encode(value).encode()))
            write_json(path, record)
            return record
        except Exception as exc:
            write_json(path.with_suffix(".stop"), dict(reason=type(exc).__name__, selector=MODELS[model]))
            raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--probe", choices=MODELS, required=True)
    args = parser.parse_args()
    case = dict(clue="fruit", number=2, remaining=["anchor", "pear", "march", "apple", "paris"])
    assert request([case], "guess", "English") == request(
        [{**case, "enemy": ["apple"], "targets": ["anchor"]}], "guess", "English")
    record = invoke(args.probe, [case], "guess", live=True)
    print(VERSION, record["identity"]["selector"], record["usage"], record["seconds"])
    assert set(record["result"]["answers"][0]["words"]) == {"apple", "pear"}
