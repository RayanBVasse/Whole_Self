#!/usr/bin/env python3
"""
STI engine differential-parity oracle runner.

Reads engine-parity/corpus.json, runs each { answers, narrative } pair through
the VENDORED Python engine (engine/python_oracle/sti_engine.py), and writes
engine-parity/oracle.json. The Vitest differential test then asserts the TS
port produces identical results.

Run after build-corpus.mjs:
    python engine-parity/oracle.py        # (or: py -3 engine-parity/oracle.py)
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, "engine", "python_oracle"))

import sti_engine  # noqa: E402


def main():
    with open(os.path.join(HERE, "corpus.json"), encoding="utf-8") as f:
        corpus = json.load(f)

    results = []
    for item in corpus:
        r = sti_engine.run(item["answers"], item.get("narrative", ""))
        results.append(r)

    out = {"engine_version": sti_engine.GATE_VERSION, "count": len(corpus), "results": results}
    with open(os.path.join(HERE, "oracle.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False)
        f.write("\n")
    print(f"wrote oracle results for {len(corpus)} entries")


if __name__ == "__main__":
    main()
