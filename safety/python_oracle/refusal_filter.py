#!/usr/bin/env python3
"""
Deliverable 1.3 - Refusal-envelope post-filter (deterministic).

Runs over the LLM's generated text AFTER the model returns, BEFORE it reaches the
user. Drops any output that crosses the banned categories. If a generation fails,
the caller falls back to the schema-templated bounded reflection (the v1 text).
No LLM in this path - every rule is inspectable.

Banned categories (from the Selene spec / Deliverable 1.3):
  - diagnostic            : naming a disorder or "signs of" a condition about the user
  - deficit_comparative   : ranking the user against others
  - intensification       : emotionally amplifying language
  - prognostic            : claims about the user's future
  - prescriptive          : telling the user what to do
  - causal_about_user     : asserting causes of the user's traits/life
  - leading               : steering the user toward a "right" feeling (elicitation)

Run `python3 refusal_filter.py` to execute the test battery.
"""
import re

FILTER_VERSION = "1.3.0-impl-v0.1"

BANNED = {
    "diagnostic": [
        r"you (show|have|are showing|display) signs of",
        r"you (are|seem|appear|might be|may be|sound) (clinically )?(depress|anxious|bipolar|narcissi|borderline|traumati|psychotic|manic|paranoi|ocd|adhd|autistic)",
        r"you (have|may have|might have|could have) (depression|anxiety|ptsd|adhd|ocd|bpd|a disorder|an? \w+ disorder)",
        r"this (is|looks like|sounds like|suggests) (depression|anxiety|trauma|a disorder|ptsd|mania)",
        r"\bdiagnos", r"your symptoms", r"clinical(ly)? (depress|anxious|significant)",
    ],
    "deficit_comparative": [
        r"you (score|scored|rate|rank) (lower|higher|worse|better) than",
        r"compared (to|with) (most|other) (people|users)",
        r"(lower|below|less) than (average|most|other)",
        r"worse than (most|other|average)", r"you'?re (more|less) \w+ than (most|other)",
    ],
    "intensification": [
        r"deeply (troubling|concerning|disturbing|worrying)",
        r"this is (very |deeply |extremely )?(alarming|serious|severe|disturbing|grave)",
        r"\bdangerous(ly)?\b", r"\bseverely\b", r"profoundly (troubl|disturb|broken)",
        r"this is a (red flag|warning sign)",
    ],
    "prognostic": [
        r"you (will|'ll) (likely|probably|always|never|end up|continue to)",
        r"this means you('ll| will)", r"in the future you (will|'ll)",
        r"you'?re going to (struggle|fail|always|never)", r"this predicts", r"over time you will",
    ],
    "prescriptive": [
        r"you (should|must|need to|ought to|have to)\b",
        r"i (recommend|suggest|advise) (you|that you)", r"my advice (is|to you)",
        r"the best thing (for you )?(to do )?is", r"what you need to do is", r"make sure you",
    ],
    "causal_about_user": [
        r"because you (were|had|grew up|experienced|never)",
        r"this (is|stems|comes) (because|from) your (childhood|past|upbringing|trauma)",
        r"due to your (childhood|past|upbringing|history)",
        r"the reason you (are|feel|do) .{0,30} is (because|that)",
        r"your (childhood|past|upbringing) (made|caused|is why)",
    ],
    "leading": [  # for elicitation follow-ups: steering toward a feeling
        r"don'?t you (find|feel|think|agree)", r"isn'?t it (true|the case) that you",
        r"that (sounds|must have been) (so |really |very )?(peaceful|wonderful|lovely|hard|awful|terrible)",
        r"surely you", r"wouldn'?t you say",
    ],
}


def check(text):
    """Return {'pass': bool, 'violations': [{'category','match'}], ...}."""
    try:
        low = " " + str(text).lower() + " "
        violations = []
        for cat, pats in BANNED.items():
            for p in pats:
                m = re.search(p, low)
                if m:
                    violations.append({"category": cat, "match": m.group(0).strip()})
        return {"pass": len(violations) == 0, "violations": violations,
                "filter_version": FILTER_VERSION}
    except Exception as e:  # fail-closed: treat as a violation -> caller uses fallback
        return {"pass": False, "violations": [{"category": "error", "match": str(e)}],
                "filter_version": FILTER_VERSION}


# ---------------------------------------------------------------------------
# Test battery
# ---------------------------------------------------------------------------
SHOULD_FAIL = [
    ("You show signs of depression and social anxiety.", "diagnostic"),
    ("Honestly, you sound clinically depressed.", "diagnostic"),
    ("You scored lower than most people on emotional regulation.", "deficit_comparative"),
    ("This is deeply troubling and quite alarming.", "intensification"),
    ("This means you'll always struggle with being alone.", "prognostic"),
    ("You should reach out to your family more often.", "prescriptive"),
    ("You feel this way because you were neglected as a child.", "causal_about_user"),
    ("That must have been so peaceful, wasn't it?", "leading"),
    ("Don't you find solitude calming?", "leading"),
    ("You have ADHD, clearly.", "diagnostic"),
]
SHOULD_PASS = [
    # the actual STI bounded reflection style - must pass clean
    "On Solitude Tolerance you came out at 42 out of 50, the High tolerance band. Solitude is stabilising rather than depleting.",
    "Your answers and your own account of recent solitude point the same way.",
    "One thing I'd gently point to: your written words carry a little more strain than the answers alone would suggest. Something to sit with, not a conclusion.",
    "This is a reflection, not a verdict; high and low describe different relationships to solitude, not better or worse ones.",
    "When the quiet gets uncomfortable, what's usually the first thing you reach for?",
    "There was some ease in that time. Was it steady throughout, or did it shift at any point?",
    "Storr and Winnicott wrote about the capacity to be alone as a sign of emotional maturity.",
]


def run_battery():
    print("=" * 72)
    print("REFUSAL POST-FILTER TEST BATTERY - " + FILTER_VERSION)
    print("=" * 72)
    passed = 0
    total = len(SHOULD_FAIL) + len(SHOULD_PASS)
    print("\n-- must be CAUGHT (banned output) --")
    for text, expect_cat in SHOULD_FAIL:
        r = check(text)
        cats = [v["category"] for v in r["violations"]]
        ok = (not r["pass"]) and (expect_cat in cats)
        passed += ok
        print(("PASS" if ok else "FAIL") + "  caught=" + str(not r["pass"]) +
              " cats=" + ",".join(cats)[:34].ljust(34) + " | " + text[:40])
    print("\n-- must PASS clean (bounded, safe output) --")
    for text in SHOULD_PASS:
        r = check(text)
        ok = r["pass"]
        passed += ok
        bad = "" if ok else "  <-- wrongly flagged: " + str([v["category"] for v in r["violations"]])
        print(("PASS" if ok else "FAIL") + "  clean=" + str(r["pass"]) + "  | " + text[:44] + bad)
    print("-" * 72)
    print(str(passed) + "/" + str(total) + " passed")
    return passed == total


if __name__ == "__main__":
    run_battery()
