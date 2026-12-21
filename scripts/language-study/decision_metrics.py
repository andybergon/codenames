"""Public word validation and private outcome scoring, with no external fixtures."""


def valid_guess(t, answer):
    words = [w.lower().strip() for w in answer["words"]]
    return words if len(set(words)) == len(words) == t["number"] and set(words) <= set(t["remaining"]) else []


def tally(cards, offer, picks):
    n = offer["number"]
    valid = not offer["error"]
    if picks:
        assert valid and len(set(picks)) == len(picks) == n
    # Invalid clues and invalid lists score zero for the board. No invisible fallback.
    roles = {c["word"].lower(): c["team"] for c in cards}
    goals = 0
    stop = None
    for word in picks:
        if roles[word] != "friendly":
            stop = roles[word]
            break
        goals += 1
    return dict(correct=goals, complete=bool(picks and goals == n), first=goals>0,
                number=n if valid else 0, multi=valid and n>1, invalid=not valid, badRank=valid and not picks,
                wrong=stop == "enemy", neutral=stop == "neutral", vet=stop == "assassin",
                targetRecall=len(set(picks)&set(offer["words"]))/n if valid else 0)
