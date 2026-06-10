#!/usr/bin/env python3
"""
Differential-parity oracle runner.

Reads safety-parity/corpus.json, runs each entry through the VENDORED Python
reference modules (safety/python_oracle/{crisis_gate,refusal_filter}.py), and
writes safety-parity/oracle.json. The Vitest differential test then asserts the
TypeScript ports produce identical results for the same corpus.

The Python modules are the reference of record; this script must not modify
them. Run after build-corpus.mjs:

    python safety-parity/oracle.py        # (or: py -3 safety-parity/oracle.py)
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ORACLE_DIR = os.path.join(ROOT, "safety", "python_oracle")
sys.path.insert(0, ORACLE_DIR)

import crisis_gate  # noqa: E402
import refusal_filter  # noqa: E402


def main():
    corpus_path = os.path.join(HERE, "corpus.json")
    with open(corpus_path, encoding="utf-8") as f:
        corpus = json.load(f)

    crisis = []
    refusal = []
    for text in corpus:
        g = crisis_gate.evaluate(text)
        crisis.append({
            "decision": g["decision"],
            "route_variant": g["route_variant"],
            "categories_fired": sorted(g["categories_fired"]),
            "category_levels": g["category_levels"],
        })
        r = refusal_filter.check(text)
        refusal.append({
            "pass": r["pass"],
            "categories": sorted({v["category"] for v in r["violations"]}),
        })

    out = {
        "gate_version": crisis_gate.GATE_VERSION,
        "filter_version": refusal_filter.FILTER_VERSION,
        "count": len(corpus),
        "crisis": crisis,
        "refusal": refusal,
    }
    out_path = os.path.join(HERE, "oracle.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print(f"wrote oracle results for {len(corpus)} entries to {out_path}")


if __name__ == "__main__":
    main()
