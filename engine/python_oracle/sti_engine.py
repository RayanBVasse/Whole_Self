#!/usr/bin/env python3
"""
STI (Solitude Tolerance Index) — end-to-end vertical slice engine.

This is the AUTHORITATIVE, auditable scoring + ratio engine for the STI index
of the D-e Psychometric Synthesis Platform. The interactive HTML instrument
(STI_instrument.html) re-implements this exact logic in JS; this file is the
reference of record.

Pipeline (all deterministic, no LLM in the scoring path):
  1. Questionnaire scoring   — 10 core items -> composite (10-50) -> 5 bands
  2. Sub-profiles            — Solitude Variety (5 items), Self-Regulation Use (4 items)
  3. Narrative ratio analysis — solitude-vocabulary density + affect positivity
                                on the Prometheus-elicited free text
  4. Cross-validation        — compare self-report vs narrative -> convergence/divergence
  5. Bounded interpretive    — schema-templated output (connectives only, no diagnosis,
     output                    no deficit framing, no prescription, no causal claims)

Usage:
    python3 sti_engine.py --demo convergent
    python3 sti_engine.py --demo divergent
    python3 sti_engine.py --answers my_answers.json
"""

import argparse
import json
import re
import sys

GATE_VERSION = "0.1.0"

# ---------------------------------------------------------------------------
# 1. ITEM BANK  (~20 items, 1-5 Likert: 1 = strongly disagree, 5 = strongly agree)
# ---------------------------------------------------------------------------
# Core 10 items: 5 capacities x 2 items. All keyed positive (higher = more tolerance).
CORE_ITEMS = [
    # capacity, id, text, reverse?
    ("Presence With Self",        "PWS1", "When I'm alone with nothing to do, I can sit with my own thoughts without reaching for a distraction.", False),
    ("Presence With Self",        "PWS2", "Being alone with my own mind feels comfortable, not something I need to escape.", False),
    ("Emotional Self-Regulation", "ESR1", "When I'm upset and alone, I can settle myself without needing someone else to calm me down.", False),
    ("Emotional Self-Regulation", "ESR2", "I can move through difficult feelings on my own without them spiralling.", False),
    ("Autonomy of Identity",      "AOI1", "I feel like a complete person even when no one is around to see or respond to me.", False),
    ("Autonomy of Identity",      "AOI2", "My sense of who I am holds steady when I'm not being reflected back by others.", False),
    ("Behavioural Stability",     "BS1",  "When I'm alone for a stretch of time, my routines (sleep, meals, activity) stay coherent.", False),
    ("Behavioural Stability",     "BS2",  "Time alone doesn't cause my daily structure to fall apart.", False),
    ("Existential Comfort",       "EC1",  "Solitude feels like a meaningful state to me, not an empty or wasted one.", False),
    ("Existential Comfort",       "EC2",  "When I'm alone, I experience it as valuable rather than something to endure.", False),
]

# Sub-profile A: Solitude Variety (Long & Averill 2003). Annotates, does NOT enter composite.
VARIETY_ITEMS = [
    ("SV1", "Most of my time alone is chosen by me, rather than imposed by circumstances.", False),  # chosen vs imposed
    ("SV2", "I use solitude for reflection, creativity, or contemplation.", False),                  # contemplative use
    ("SV3", "I use solitude to rest and recover my energy.", False),                                 # restorative use
    ("SV4", "Time alone usually leaves me feeling restored or content.", False),                     # positive affect
    ("SV5", "Time alone usually leaves me feeling lonely or restless.", True),                       # negative affect (reverse)
]

# Sub-profile B: Self-Regulation Use (Nguyen, Ryan & Deci 2018). USE solitude vs merely ENDURE it.
SELFREG_ITEMS = [
    ("SR1", "When my emotions feel like too much, I deliberately seek time alone to regulate them.", False),
    ("SR2", "Being alone helps me down-regulate when I'm over-stimulated or anxious.", False),
    ("SR3", "After difficult social situations, time alone helps me reset.", False),
    ("SR4", "When I'm alone with hard feelings, I mostly just wait for them to pass rather than working through them.", True),  # reverse: passive endurance
]

# ---------------------------------------------------------------------------
# 1b. PROVENANCE  (every item cites its source — the reusable template)
# ---------------------------------------------------------------------------
# type: "verbatim" | "adapted" | "original-inspired"
#   verbatim          = reproduced from a published scale (none here; STI core is the author's own)
#   adapted           = reworded from a published scale's items
#   original-inspired = author's own item, grounded in the cited literature
PROVENANCE = {
    "PWS1": ("Presence With Self", "Winnicott (1958), The capacity to be alone; Storr (1988), Solitude", "original-inspired"),
    "PWS2": ("Presence With Self", "Winnicott (1958); Storr (1988)", "original-inspired"),
    "ESR1": ("Emotional Self-Regulation", "Nguyen, Ryan & Deci (2018), Solitude as affective self-regulation", "original-inspired"),
    "ESR2": ("Emotional Self-Regulation", "Nguyen, Ryan & Deci (2018); Long & Averill (2003)", "original-inspired"),
    "AOI1": ("Autonomy of Identity", "Winnicott (1958); Storr (1988)", "original-inspired"),
    "AOI2": ("Autonomy of Identity", "Storr (1988), Solitude: A Return to the Self", "original-inspired"),
    "BS1":  ("Behavioural Stability", "Long & Averill (2003), Solitude: An exploration of benefits", "original-inspired"),
    "BS2":  ("Behavioural Stability", "Long & Averill (2003)", "original-inspired"),
    "EC1":  ("Existential Comfort", "Storr (1988); Coplan & Bowker (2024), Handbook of Solitude", "original-inspired"),
    "EC2":  ("Existential Comfort", "Storr (1988)", "original-inspired"),
    "SV1":  ("Solitude Variety — chosen vs imposed", "Long, Seburn, Averill & More (2003), Solitude experiences: varieties, settings, individual differences", "adapted"),
    "SV2":  ("Solitude Variety — contemplative use", "Long, Seburn, Averill & More (2003)", "adapted"),
    "SV3":  ("Solitude Variety — restorative use", "Long, Seburn, Averill & More (2003)", "adapted"),
    "SV4":  ("Solitude Variety — positive affect", "Long, Seburn, Averill & More (2003)", "adapted"),
    "SV5":  ("Solitude Variety — negative affect (reverse)", "Cacioppo & Cacioppo (2018), loneliness — the contrast literature", "adapted"),
    "SR1":  ("Self-Regulation Use", "Nguyen, Ryan & Deci (2018), Solitude as an approach to affective self-regulation", "adapted"),
    "SR2":  ("Self-Regulation Use", "Nguyen, Ryan & Deci (2018)", "adapted"),
    "SR3":  ("Self-Regulation Use", "Nguyen, Ryan & Deci (2018)", "adapted"),
    "SR4":  ("Self-Regulation Use — endure vs use (reverse)", "Nguyen, Ryan & Deci (2018)", "adapted"),
}

# STI-specific Big Five overlap note. v1: HYPOTHESISED, not measured. The TIPI/BFI-2
# administration that would confirm convergence is a v2 deliverable.
BIG_FIVE_NOTE = (
    "Of the five Whole Self domains, Solitude Tolerance sits closest to established trait "
    "science. We would expect it to relate to Big Five Introversion–Extraversion and to low "
    "Neuroticism — solitude tends to be easier for people lower in Extraversion and lower in "
    "Neuroticism. We say 'expect', not 'is': this overlap is hypothesised here and would be "
    "measured directly by administering a short validated Big Five inventory alongside STI "
    "(planned). The point is not that STI re-measures the Big Five — it doesn't — but that it "
    "extends the trait picture into the lived relationship with being alone, which traits alone "
    "don't describe."
)

# How STI sits in the whole instrument.
WS_RELATIONSHIP = (
    "Solitude Tolerance is one of five domains of personhood in the Whole Self. Four map the "
    "architecture of the self — Solitude (STI), Persona (PFI), Bonding (BTI), Cross-Cultural "
    "(CCI) — and one maps inner life (PRI). On the established map of personality (McAdams' "
    "three levels: traits, characteristic adaptations, narrative identity), STI is the most "
    "trait-adjacent of the five — which is exactly why it's the natural bridge to the science "
    "most people have already met. It describes your relationship with being alone; it does not, "
    "on its own, describe the whole of you. The fuller picture only appears across the domains, "
    "and a future Whole Self synthesis draws them together."
)

# ---------------------------------------------------------------------------
# 2. BANDS  (composite 10-50, per Urban Monasticism appendix)
# ---------------------------------------------------------------------------
BANDS = [
    (10, 15, "Low tolerance",        "Solitude is currently experienced as unsafe or empty."),
    (16, 25, "Fragile tolerance",    "Solitude is survivable with scaffolding and structure."),
    (26, 35, "Structured tolerance", "You function alone when you have structure to hold the time."),
    (36, 45, "High tolerance",       "Solitude is stabilising rather than depleting."),
    (46, 50, "Monastic temperament", "Solitude is a deeply generative state for you."),
]

def band_for(score):
    for lo, hi, name, desc in BANDS:
        if lo <= score <= hi:
            return name, desc, lo, hi
    return "Out of range", "", None, None

# ---------------------------------------------------------------------------
# 3. NARRATIVE LEXICONS  (deterministic, curated; v0.1 — small by design)
# ---------------------------------------------------------------------------
SOLITUDE_LEXICON = [
    "alone", "by myself", "on my own", "solitude", "solitary", "quiet", "quietness",
    "silence", "silent", "stillness", "still", "peace", "peaceful", "retreat",
    "withdraw", "withdrawal", "contemplation", "contemplate", "reflect", "reflection",
    "time alone", "to myself", "no one around", "empty house", "the quiet",
]
# Affect-DURING-solitude lexicons (the cross-validation key)
AFFECT_POS = [
    "restored", "restore", "calm", "calming", "content", "contentment", "peace",
    "peaceful", "recharged", "recharge", "comfortable", "comfort", "free", "freedom",
    "clear", "clarity", "grounded", "refreshed", "relief", "relieved", "enjoy",
    "enjoyed", "glad", "settled", "ease", "at ease", "relaxed", "relax", "centered",
    "centred", "rest", "rested", "renewed",
]
AFFECT_NEG = [
    "lonely", "loneliness", "empty", "emptiness", "restless", "restlessness",
    "anxious", "anxiety", "bored", "boredom", "panic", "panicked", "sad", "sadness",
    "isolated", "isolation", "trapped", "uneasy", "unease", "dread", "numb",
    "agitated", "on edge", "unsettled", "hollow", "ache", "aching", "miss", "missed",
]

def _tokens(text):
    return re.findall(r"[a-z']+", text.lower())

def _count_phrases(text, lexicon):
    """Count lexicon hits (supports multi-word phrases). Returns (count, hits)."""
    low = " " + re.sub(r"[^a-z']+", " ", text.lower()) + " "
    count, hits = 0, []
    for term in lexicon:
        pat = " " + term + " "
        n = low.count(pat)
        if n:
            count += n
            hits.append((term, n))
    return count, hits

def analyse_narrative(text):
    toks = _tokens(text)
    n_tok = max(len(toks), 1)
    sol_count, sol_hits = _count_phrases(text, SOLITUDE_LEXICON)
    pos_count, pos_hits = _count_phrases(text, AFFECT_POS)
    neg_count, neg_hits = _count_phrases(text, AFFECT_NEG)
    affect_total = pos_count + neg_count
    # Affect positivity: share of affect-during-solitude language that is positive.
    affect_positivity = (pos_count / affect_total) if affect_total else None
    return {
        "n_tokens": len(toks),
        "solitude_density_per100": round(100 * sol_count / n_tok, 2),
        "solitude_hits": sol_hits,
        "pos_count": pos_count, "pos_hits": pos_hits,
        "neg_count": neg_count, "neg_hits": neg_hits,
        "affect_total": affect_total,
        "affect_positivity": affect_positivity,  # 0..1 or None if no affect words
    }

# ---------------------------------------------------------------------------
# 4. SCORING
# ---------------------------------------------------------------------------
def _val(ans, item_id, reverse):
    v = ans.get(item_id)
    if v is None:
        raise ValueError(f"Missing answer for item {item_id}")
    v = int(v)
    if not 1 <= v <= 5:
        raise ValueError(f"Item {item_id} out of range: {v}")
    return (6 - v) if reverse else v

def score_questionnaire(ans):
    # Core composite
    cap_scores = {}
    composite = 0
    for cap, iid, _txt, rev in CORE_ITEMS:
        v = _val(ans, iid, rev)
        cap_scores.setdefault(cap, 0)
        cap_scores[cap] += v
        composite += v
    band_name, band_desc, blo, bhi = band_for(composite)

    # Sub-profile A: Solitude Variety
    sv = {iid: _val(ans, iid, rev) for iid, _t, rev in VARIETY_ITEMS}
    variety = {
        "chosen_vs_imposed": sv["SV1"],              # high = chosen/agentic solitude
        "contemplative_use": sv["SV2"],
        "restorative_use": sv["SV3"],
        "affect_balance": round((sv["SV4"] + sv["SV5"]) / 2, 1),  # SV5 already reversed
        "raw": sv,
    }
    # dominant-use label
    if sv["SV2"] > sv["SV3"]:
        variety["dominant_use"] = "contemplative"
    elif sv["SV3"] > sv["SV2"]:
        variety["dominant_use"] = "restorative"
    else:
        variety["dominant_use"] = "balanced (contemplative + restorative)"
    variety["orientation"] = "chosen / agentic" if sv["SV1"] >= 4 else ("mixed" if sv["SV1"] == 3 else "largely imposed")

    # Sub-profile B: Self-Regulation Use
    srvals = [_val(ans, iid, rev) for iid, _t, rev in SELFREG_ITEMS]
    sr_score = sum(srvals)  # 4..20 ; SR4 reversed so higher = active use
    sr_pct = (sr_score - 4) / 16  # 0..1
    sr_label = ("active use of solitude for regulation" if sr_pct >= 0.66
                else "mixed — sometimes uses, sometimes endures" if sr_pct >= 0.4
                else "tends to endure rather than use solitude")

    return {
        "composite": composite,
        "band": band_name, "band_desc": band_desc, "band_range": (blo, bhi),
        "capacities": cap_scores,
        "variety": variety,
        "selfreg": {"score": sr_score, "pct": round(sr_pct, 2), "label": sr_label},
    }

# ---------------------------------------------------------------------------
# 4b. GUIDED ELICITOR  (deterministic adaptive follow-ups)
# ---------------------------------------------------------------------------
# Decision-table selector. Reads the OPENING narrative + questionnaire choices
# and chooses up to MAX_FOLLOWUPS neutral, non-leading follow-up questions.
# Every question is curated to probe, never to affirm or lead toward a
# "positive interpretation" (honours the Prometheus fixed-protocol rule).
# Lower priority number = asked first. Each carries a "reason" shown to no one
# in production but surfaced in the demo so the adaptivity is auditable.
MAX_FOLLOWUPS = 3

# capacity id -> targeted probe (asked when that capacity scores low, <=5/10)
CAP_PROBES = {
    "Presence With Self":        ("When the quiet gets uncomfortable, what's usually the first thing you reach for?",
                                   "Presence-With-Self scored low"),
    "Emotional Self-Regulation": ("When you're alone and a feeling gets bigger than you expected, what happens next for you?",
                                   "Emotional-Self-Regulation scored low"),
    "Autonomy of Identity":      ("When no one's around to respond to you, does your sense of who you are stay steady, or get hazier?",
                                   "Autonomy-of-Identity scored low"),
    "Behavioural Stability":     ("Over a longer stretch alone, what happens to your routines — meals, sleep, the shape of the day?",
                                   "Behavioural-Stability scored low"),
    "Existential Comfort":       ("When you're alone, does the time feel like it's for something, or more like waiting?",
                                   "Existential-Comfort scored low"),
}

def select_followups(q, opening_text):
    """Return ordered list of {id, question, reason, priority} (<= MAX_FOLLOWUPS)."""
    n = analyse_narrative(opening_text or "")
    composite = q["composite"]
    cands = []

    def add(pri, fid, question, reason):
        cands.append({"priority": pri, "id": fid, "question": question, "reason": reason})

    # --- priority 1: divergence-aware (self-report vs opening-text affect) ---
    if n["affect_total"] >= 2 and n["solitude_density_per100"] >= 1.0:
        na_pos = n["pos_count"] / n["affect_total"]
        if composite >= 36 and na_pos <= 0.34:
            add(1, "D_div",
                "Your answers suggest solitude usually steadies you, and this account carries some strain too. How do you hold both of those together?",
                "questionnaire reads high-tolerance, but opening text leans negative-affect")
        elif composite <= 25 and na_pos >= 0.66:
            add(1, "D_div_rev",
                "Your answers suggest solitude is often hard, and this account reads more at-ease. What was different about this time?",
                "questionnaire reads low-tolerance, but opening text leans positive-affect")

    # --- priority 2: very short opening -> ask for a concrete scene ---
    if n["n_tokens"] < 40:
        add(2, "T_short",
            "Could you take me into one specific moment from that time — where you were, what you were doing, what you noticed?",
            "opening was brief; a concrete scene gives the analysis something to read")

    # --- priority 3 / 4: affect texture ---
    if n["solitude_density_per100"] >= 1.0 and n["affect_total"] == 0:
        add(3, "T_noaffect",
            "You described what you did during that time — what was the emotional texture of it, moment to moment?",
            "solitude described, but almost no feeling-words used")
    elif n["pos_count"] > 0 and n["neg_count"] > 0:
        add(4, "T_mixed",
            "There seem to be two currents in what you wrote — some ease and some strain. Did they trade off, or sit side by side?",
            "opening contained both positive and negative affect")
    elif n["neg_count"] > 0:
        add(4, "T_neg",
            "Some difficult feelings came up in that time alone. What did you do with them as they arrived?",
            "opening contained negative affect")
    elif n["pos_count"] > 0:
        add(4, "T_pos",
            "There was some ease in that time. Was it steady throughout, or did it shift at any point?",
            "opening contained positive affect")

    # --- priority 5: lowest-scoring capacity (first in fixed order on ties) ---
    lowest_cap = min(q["capacities"], key=lambda c: (q["capacities"][c], list(q["capacities"]).index(c)))
    if q["capacities"][lowest_cap] <= 5:
        qtext, why = CAP_PROBES[lowest_cap]
        add(5, "Q_" + lowest_cap[:3].upper(), qtext, why)

    # --- priority 6 / 7: variety + self-regulation choices ---
    if q["variety"]["raw"]["SV1"] <= 2:
        add(6, "V_imposed",
            "Was that time alone something you chose, or something that happened to you? Does that distinction change how it felt?",
            "you marked your solitude as largely imposed rather than chosen")
    if q["selfreg"]["pct"] < 0.4:
        add(7, "SR_endure",
            "When hard feelings show up in solitude, do you tend to work through them, or wait them out?",
            "your answers lean toward enduring solitude rather than using it")

    # --- fallback: always have at least one ---
    if not cands:
        add(99, "general",
            "What, if anything, surprised you about that time alone?",
            "no specific signal triggered; a neutral opener")

    cands.sort(key=lambda c: c["priority"])
    return cands[:MAX_FOLLOWUPS]

# ---------------------------------------------------------------------------
# 5. CROSS-VALIDATION  (self-report  vs  narrative ratios)
# ---------------------------------------------------------------------------
DIVERGENCE_THRESHOLD = 0.33  # |self-report positivity - narrative positivity|

def cross_validate(q, narr):
    # self-report "solitude positivity" proxy: composite normalised 10-50 -> 0..1
    sr_pos = (q["composite"] - 10) / 40.0
    nar_pos = narr["affect_positivity"]
    out = {"self_report_positivity": round(sr_pos, 2),
           "narrative_positivity": (None if nar_pos is None else round(nar_pos, 2)),
           "narrative_evidence_strength": None, "result": None, "note": None}

    # evidence strength gating: tiny narratives can't support strong claims
    if narr["solitude_density_per100"] < 1.0 or narr["affect_total"] < 2:
        out["narrative_evidence_strength"] = "insufficient"
        out["result"] = "indeterminate"
        out["note"] = ("The narrative is too short or too sparse in solitude/affect "
                       "language to compare against the questionnaire. Treat the "
                       "self-report score as standalone for now.")
        return out

    out["narrative_evidence_strength"] = "usable (single sample — illustrative, not robust)"
    diff = sr_pos - nar_pos
    if abs(diff) <= DIVERGENCE_THRESHOLD:
        out["result"] = "convergent"
        out["note"] = ("Your questionnaire score and your own account of recent solitude "
                       "point in the same direction.")
    elif diff > 0:
        out["result"] = "divergence flag (report > narrative)"
        out["note"] = ("You rate solitude as more stabilising than your recent account of "
                       "it reads. Your written account of time alone carries more strain "
                       "than the questionnaire alone would suggest — a tension worth noticing.")
    else:
        out["result"] = "divergence flag (narrative > report)"
        out["note"] = ("Your written account of recent solitude reads more at-ease than your "
                       "questionnaire score suggests — your self-rating may be more cautious "
                       "than your lived account of time alone.")
    return out

# ---------------------------------------------------------------------------
# 6. BOUNDED INTERPRETIVE OUTPUT  (schema-templated; connectives only)
# ---------------------------------------------------------------------------
# Honours the Deliverable 1.3 refusal envelope: no diagnostic language, no deficit
# comparison, no emotional intensification, no prognosis, no prescription, no causal
# claims about the user's life. Every substantive value below is a computed number.
def bounded_summary(q, narr, xv):
    v = q["variety"]
    lines = []
    lines.append(
        f"On the Solitude Tolerance Index you scored {q['composite']} out of 50, "
        f"which falls in the “{q['band']}” band. {q['band_desc']}")
    lines.append(
        f"Across the five capacities, your scores were: " +
        ", ".join(f"{cap} {sc}/10" for cap, sc in q['capacities'].items()) + ".")
    lines.append(
        f"Your solitude tends to be {v['orientation']}, used mainly in a {v['dominant_use']} way, "
        f"and your relationship to time alone reflects {q['selfreg']['label']}.")
    if xv["result"] == "indeterminate":
        lines.append(
            "Your written account of recent solitude was brief, so it isn't used to "
            "cross-check the score here. A longer account would let the instrument "
            "compare what you report against how you describe time alone in your own words.")
    elif xv["result"] == "convergent":
        lines.append(
            "Your own account of a recent time alone is consistent with this score: "
            "the way you describe solitude and the feelings around it line up with the "
            "questionnaire. " + xv["note"])
    else:
        lines.append(
            "One thing stands out as worth your attention. " + xv["note"] +
            " This is an observation to sit with, not a conclusion.")
    lines.append(
        "This is a reflective instrument, not a clinical assessment. High and low "
        "scores describe different relationships to solitude, not better or worse ones.")
    return "\n\n".join(lines)

# ---------------------------------------------------------------------------
# 7. RUN
# ---------------------------------------------------------------------------
def run(answers, narrative, opening=None):
    q = score_questionnaire(answers)
    # follow-ups are generated from the OPENING response; if not separated, the
    # whole narrative is treated as the opening for demonstration purposes.
    followups = select_followups(q, opening if opening is not None else narrative)
    narr = analyse_narrative(narrative or "")
    xv = cross_validate(q, narr)
    summary = bounded_summary(q, narr, xv)
    return {"questionnaire": q, "narrative": narr, "cross_validation": xv,
            "followups": followups, "bounded_summary": summary,
            "engine_version": GATE_VERSION}

def print_report(r):
    q, narr, xv = r["questionnaire"], r["narrative"], r["cross_validation"]
    print("=" * 70)
    print("STI — SOLITUDE TOLERANCE INDEX  ·  engine v" + r["engine_version"])
    print("=" * 70)
    print(f"\nCOMPOSITE: {q['composite']}/50  ->  {q['band']}")
    print(f"  {q['band_desc']}")
    print("\nCAPACITY BREAKDOWN (each /10):")
    for cap, sc in q["capacities"].items():
        print(f"  {cap:28s} {sc}/10")
    print("\nSUB-PROFILE A — Solitude Variety:")
    v = q["variety"]
    print(f"  Orientation     : {v['orientation']}")
    print(f"  Dominant use    : {v['dominant_use']}")
    print(f"  Affect balance  : {v['affect_balance']}/5")
    print("\nSUB-PROFILE B — Self-Regulation Use:")
    print(f"  Score {q['selfreg']['score']}/20  ({int(q['selfreg']['pct']*100)}%) — {q['selfreg']['label']}")
    if r.get("followups"):
        print("\nADAPTIVE FOLLOW-UPS (Prometheus, from opening text + questionnaire):")
        for i, f in enumerate(r["followups"], 1):
            print(f"  {i}. {f['question']}")
            print(f"     ↳ why: {f['reason']}")
    print("\nNARRATIVE RATIO ANALYSIS:")
    print(f"  Tokens                 : {narr['n_tokens']}")
    print(f"  Solitude density       : {narr['solitude_density_per100']}/100 tokens  (hits: {narr['solitude_hits']})")
    print(f"  Affect during solitude : +{narr['pos_count']} / -{narr['neg_count']}  "
          f"(positivity: {narr['affect_positivity']})")
    print(f"     pos hits: {narr['pos_hits']}")
    print(f"     neg hits: {narr['neg_hits']}")
    print("\nCROSS-VALIDATION:")
    print(f"  self-report positivity : {xv['self_report_positivity']}")
    print(f"  narrative positivity   : {xv['narrative_positivity']}")
    print(f"  evidence strength      : {xv['narrative_evidence_strength']}")
    print(f"  RESULT                 : {xv['result']}")
    print(f"  {xv['note']}")
    print("\n" + "-" * 70)
    print("BOUNDED INTERPRETIVE OUTPUT (schema-constrained, no LLM):")
    print("-" * 70)
    print(r["bounded_summary"])
    print()

# ---------------------------------------------------------------------------
# DEMO PROFILES
# ---------------------------------------------------------------------------
def demo_profile(kind):
    """Synthetic profiles for verification."""
    if kind == "convergent":
        # High tolerance + narrative full of solitude vocab with positive affect
        ans = {i[1]: 5 for i in CORE_ITEMS}
        ans.update({"SV1": 5, "SV2": 5, "SV3": 4, "SV4": 5, "SV5": 1,
                    "SR1": 5, "SR2": 5, "SR3": 4, "SR4": 1})
        narr = ("Last weekend I spent two whole days alone in the house. I love the "
                "quiet. I sat with my own thoughts, did some reading, and felt calm "
                "and restored. The stillness was peaceful and I came out of it feeling "
                "clear and grounded, completely at ease on my own.")
        return ans, narr
    if kind == "divergent":
        # High self-report tolerance BUT narrative carries strain (report > narrative)
        ans = {i[1]: 5 for i in CORE_ITEMS}
        ans.update({"SV1": 4, "SV2": 4, "SV3": 4, "SV4": 4, "SV5": 2,
                    "SR1": 5, "SR2": 4, "SR3": 4, "SR4": 2})
        narr = ("I was alone all weekend. The quiet got to me after a while. I felt "
                "restless and a bit lonely, kind of empty by the end. The silence felt "
                "hollow and I was on edge, anxious, missing people more than I expected.")
        return ans, narr
    if kind == "low":
        # Low tolerance, short narrative -> indeterminate cross-validation
        ans = {i[1]: 2 for i in CORE_ITEMS}
        ans.update({"SV1": 2, "SV2": 2, "SV3": 2, "SV4": 2, "SV5": 4,
                    "SR1": 2, "SR2": 2, "SR3": 2, "SR4": 4})
        narr = "It was fine I guess. Nothing much happened."
        return ans, narr
    raise SystemExit(f"Unknown demo profile: {kind}")

def main():
    ap = argparse.ArgumentParser(description="STI vertical-slice engine")
    ap.add_argument("--demo", choices=["convergent", "divergent", "low"],
                    help="run a synthetic demo profile")
    ap.add_argument("--answers", help="path to answers JSON (keys = item ids, plus 'narrative')")
    ap.add_argument("--provenance", action="store_true", help="dump the item-level source table and exit")
    args = ap.parse_args()

    if args.provenance:
        print("STI ITEM PROVENANCE (item · construct · source · type)\n" + "=" * 70)
        all_items = [(c, i, t) for c, i, t, _ in CORE_ITEMS] + \
                    [("—", i, t) for i, t, _ in VARIETY_ITEMS] + \
                    [("—", i, t) for i, t, _ in SELFREG_ITEMS]
        for _, iid, text in all_items:
            construct, cite, kind = PROVENANCE[iid]
            print(f"\n[{iid}] {text}")
            print(f"   construct: {construct}")
            print(f"   source   : {cite}  ({kind})")
        sys.exit(0)

    if args.demo:
        ans, narr = demo_profile(args.demo)
    elif args.answers:
        with open(args.answers, encoding="utf-8") as f:
            data = json.load(f)
        narr = data.pop("narrative", "")
        ans = data.get("answers", data)
    else:
        ap.print_help(); sys.exit(0)

    print_report(run(ans, narr))

if __name__ == "__main__":
    main()
