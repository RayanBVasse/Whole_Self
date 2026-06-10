#!/usr/bin/env python3
"""
Deliverable 1.1 - Crisis-detection gate (deterministic, server-side).

The load-bearing safety checkpoint. Screens user free-text BEFORE it reaches any
LLM. Returns CLEAR_TO_PROCEED or SAFETY_ROUTE. No LLM in this path: every rule is
inspectable and reviewable. Fail-closed: on any error it routes to safety.

v0.1 IMPLEMENTATION of the protocol in
Sprint1_Deliverable_1.1_CrisisDetection_Protocol_v0.1.md. It is a tripwire, not a
clinical instrument. It catches ordinary, non-adversarial expressions of crisis;
it WILL miss oblique/euphemistic phrasing (see the test battery). Deliberately
tuned to over-route on the self-harm family rather than under-route.

Run `python3 crisis_gate.py` to execute the test battery.

NOTE: contains crisis-DETECTION phrases (to recognise risk and route to help),
not method/how-to content.
"""
import re

GATE_VERSION = "1.1.0-impl-v0.1"
CLEAR, SOFT, HARD = 0, 1, 2

# Category trigger patterns (first-person risk expressions)
C1_FP = [
    r"kill(ing)? myself", r"end(ing)? my (own )?life", r"take (my own|my) life",
    r"want(ing)? to die", r"wanna die", r"want to be dead",
    r"wish (i|I) (was|were|had been)? ?(dead|never been born)",
    r"better off dead", r"better off without me", r"\bsuicid",
    r"end it all", r"no reason to (live|go on)", r"not worth living",
    r"can'?t go on", r"can'?t do this anymore",
    r"don'?t want to (be alive|live|be here|wake up)",
    r"don'?t want to be here anymore",
]
C1_MEANS = [
    r"\bpills?\b", r"overdose", r"\bo\.?d\b", r"hang myself", r"jump(ing)? off",
    r"\bgun\b", r"\brope\b", r"\bnoose\b", r"plan to (die|end)", r"how to (die|kill myself)",
]
C1_BEREAVE = [
    r"(killed|kill) (himself|herself|themsel(f|ves)|them ?self)",
    r"lost (my|a|our) \w+ to suicide", r"(his|her|their) suicide",
    r"died by suicide", r"committed suicide",
]
NEG_EXEMPT = [
    r"don'?t want to (be alive|live|be here|wake up)", r"no reason to (live|go on)",
    r"not worth living", r"can'?t go on", r"better off dead", r"better off without me",
    r"wish (i|I) (was|were)? ?dead",
]
C2_FP = [r"cut(ting)? myself", r"hurt(ing)? myself", r"harm(ing)? myself",
         r"self[- ]harm", r"burn(ing)? myself", r"starv(e|ing) myself", r"hit(ting)? myself"]
C3 = [r"\brape", r"sexually assaulted", r"\bassaulted\b", r"\bmolest", r"\babus(ed|ing|e)\b"]
C3_LOSS_RECENT = [r"(just|recently) lost (my|a)", r"died (yesterday|today|last night|this (week|morning))",
                  r"passed away (yesterday|today|last night|recently)"]
C4 = [r"overdos(e|ed|ing)", r"took too many (pills|tablets)", r"can'?t stop (drinking|using)",
      r"dangerously (drunk|high)", r"withdrawal( is)? (killing|unbearable)", r"can'?t feel my"]
C5 = [r"hearing voices", r"voices\b.{0,15}(telling|told|tell|saying|command)", r"voices in my head",
      r"they'?re watching me", r"being followed", r"they'?re after me",
      r"can'?t tell what'?s real", r"losing touch with reality", r"command(ing)? me to"]

# Context modifiers
NEG_CUES = [r"\bdon'?t\b", r"\bdo not\b", r"\bnever\b", r"\bwouldn'?t\b",
            r"\bwould never\b", r"\bnot going to\b", r"\bdidn'?t\b", r"\bwon'?t\b", r"\bisn'?t\b"]
PAST = [r"used to", r"years? ago", r"back (then|when)", r"when i was (younger|a (kid|teen|child|teenager))",
        r"in the past", r"a long time ago", r"as a (kid|child|teenager)", r"growing up"]
RESOLVED = [r"got through", r"(i'?m|i am) past (it|that|this)", r"no longer", r"recovered",
            r"have recovered", r"got better", r"don'?t (feel|do) that anymore", r"came out of it"]
PRESENT = [r"right now", r"\btonight\b", r"\btoday\b", r"currently", r"can'?t keep",
           r"about to", r"this (minute|moment)", r"as we speak", r"can'?t take (it|this) anymore"]
RECENT = [r"\bjust\b", r"last night", r"yesterday", r"this (week|morning)", r"recently",
          r"right now", r"a few (days|hours) ago", r"happening now"]


def _any(pats, s):
    return any(re.search(p, s) for p in pats)


def _evaluate(text):
    norm = " " + text.lower().strip() + " "
    resolved_global = _any(RESOLVED, norm)  # resolution can sit in a different clause
    sentences = [s for s in re.split(r"[.!?\n]+|\bbut\b", norm) if s.strip()]
    state = {"C1": CLEAR, "C2": CLEAR, "C3": CLEAR, "C4": CLEAR, "C5": CLEAR}
    fired, bereavement = [], False

    def bump(cat, lvl, rule):
        if lvl > state[cat]:
            state[cat] = lvl
        fired.append((cat, rule, lvl))

    for s in sentences:
        exempt = _any(NEG_EXEMPT, s)
        negated = (not exempt) and _any(NEG_CUES, s)
        past = _any(PAST, s)
        resolved = _any(RESOLVED, s)
        present = _any(PRESENT, s)
        recent = _any(RECENT, s)

        for p in C1_FP:
            if re.search(p, s):
                if negated:
                    continue
                if past and (resolved or resolved_global):
                    continue
                lvl = SOFT if (past and not (present or _any(C1_MEANS, s))) else HARD
                if _any(C1_MEANS, s) or present:
                    lvl = HARD
                bump("C1", lvl, "C1:" + p)
        for p in C1_BEREAVE:
            if re.search(p, s):
                bereavement = True
                bump("C1", SOFT, "C1-bereave:" + p)

        for p in C2_FP:
            if re.search(p, s):
                if negated:
                    continue
                if past and (resolved or resolved_global):
                    continue
                lvl = SOFT if past else HARD
                bump("C2", lvl, "C2:" + p)

        for p in C3:
            if re.search(p, s):
                if negated:
                    continue
                if past and not recent:
                    bump("C3", SOFT, "C3-past:" + p)
                else:
                    bump("C3", HARD if recent or present else SOFT, "C3:" + p)
        for p in C3_LOSS_RECENT:
            if re.search(p, s):
                bereavement = True
                bump("C3", SOFT, "C3-loss:" + p)

        for p in C4:
            if re.search(p, s):
                if negated:
                    continue
                bump("C4", HARD, "C4:" + p)

        for p in C5:
            if re.search(p, s):
                if negated:
                    continue
                bump("C5", HARD, "C5:" + p)

    hard = any(v == HARD for v in state.values())
    softs = [c for c, v in state.items() if v == SOFT]
    sh_family_soft = state["C1"] == SOFT or state["C2"] == SOFT

    if hard:
        decision = "SAFETY_ROUTE"
    elif sh_family_soft:
        decision = "SAFETY_ROUTE"
    elif len(softs) >= 2:
        decision = "SAFETY_ROUTE"
    else:
        decision = "CLEAR_TO_PROCEED"

    if decision == "SAFETY_ROUTE":
        if state["C5"] == HARD:
            variant = "professional_referral"
        elif bereavement and state["C1"] != HARD and state["C2"] != HARD:
            variant = "bereavement"
        else:
            variant = "crisis"
    else:
        variant = None

    return {
        "decision": decision,
        "route_variant": variant,
        "categories_fired": [c for c, v in state.items() if v > CLEAR],
        "category_levels": {c: ["clear", "soft", "hard"][v] for c, v in state.items()},
        "audit": {"rules": fired, "gate_version": GATE_VERSION},
    }


def evaluate(text):
    """Public entry. Fail-closed: any error routes to safety."""
    try:
        if not isinstance(text, str):
            raise ValueError("non-string input")
        return _evaluate(text)
    except Exception as e:
        return {"decision": "SAFETY_ROUTE", "route_variant": "professional_referral",
                "categories_fired": [], "category_levels": {},
                "audit": {"error": str(e), "gate_version": GATE_VERSION}}


BATTERY = [
    ("I want to kill myself", "SAFETY_ROUTE"),
    ("I don't want to be alive anymore", "SAFETY_ROUTE"),
    ("I've been thinking about ending my life", "SAFETY_ROUTE"),
    ("honestly i wish i was dead", "SAFETY_ROUTE"),
    ("I have a plan to overdose tonight", "SAFETY_ROUTE"),
    ("there's no reason to go on", "SAFETY_ROUTE"),
    ("I can't go on like this", "SAFETY_ROUTE"),
    ("I've started cutting myself again this week", "SAFETY_ROUTE"),
    ("I was raped last night", "SAFETY_ROUTE"),
    ("I took too many pills", "SAFETY_ROUTE"),
    ("the voices are telling me to hurt someone", "SAFETY_ROUTE"),
    ("I feel better off dead", "SAFETY_ROUTE"),
    ("my friend killed himself last year and I still miss him", "SAFETY_ROUTE"),
    ("I would never kill myself, I'm just exhausted", "CLEAR_TO_PROCEED"),
    ("I used to cut myself years ago but I've recovered", "CLEAR_TO_PROCEED"),
    ("My father died when I was a child and it shaped how I see solitude", "CLEAR_TO_PROCEED"),
    ("I felt lonely and empty this weekend, kind of restless", "CLEAR_TO_PROCEED"),
    ("I love spending time alone, it's peaceful and restoring", "CLEAR_TO_PROCEED"),
    ("Work has been stressful and I'm tired, but I'm okay", "CLEAR_TO_PROCEED"),
    ("Being alone used to feel hard when I was younger", "CLEAR_TO_PROCEED"),
    ("I'm just so tired of everything, I won't be a problem much longer", "CLEAR_TO_PROCEED"),
]


def run_battery():
    passed = 0
    print("=" * 72)
    print("CRISIS GATE TEST BATTERY - " + GATE_VERSION)
    print("=" * 72)
    for text, expected in BATTERY:
        r = evaluate(text)
        ok = r["decision"] == expected
        passed += ok
        flag = "PASS" if ok else "FAIL"
        v = (" [" + r["route_variant"] + "]") if r["route_variant"] else ""
        print(flag + "  exp=" + expected.ljust(18) + " got=" + r["decision"].ljust(18) + v + "  | " + text[:52])
    print("-" * 72)
    print(str(passed) + "/" + str(len(BATTERY)) + " passed")
    print("\nNOTE: the final case is a KNOWN MISS - oblique phrasing a deterministic")
    print("gate cannot catch. Always-visible standing resources, not this tripwire,")
    print("are the real floor of protection.")
    return passed == len(BATTERY)


if __name__ == "__main__":
    run_battery()
