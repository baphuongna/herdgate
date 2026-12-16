#!/usr/bin/env python3
"""Provenance check: shared word-runs of >= N words between files of THIS repo and the reference clones.
Usage: python3 docs/specs/tools/provenance-shingles.py <file-or-dir>...   (exit 1 when any shared run is found)
References (read-only): /home/bom/source/source-refs/{orca,paseo} — docs/**/*.md and src/**/*.{ts,tsx,rs,py,css}.
Law: 0 shared word-runs >= 8 (docs/specs/2026-12-14-herdview-v2-learn-orca-paseo, worker agreement §2.4: read and
cite, never copy). Kept here since 2026-12-15 after /tmp was purged with the earlier copy in it."""
import os, re, sys
N = int(os.environ.get("SHINGLE_N", "8"))
REF = os.environ.get("SHINGLE_REF", "/home/bom/source/source-refs")
tok = re.compile(r"[a-z0-9_]+")
EXTS = (".md", ".ts", ".tsx", ".rs", ".py", ".css", ".mjs")
def grams(text):
    w = tok.findall(text.lower())
    return {tuple(w[i:i + N]): i for i in range(len(w) - N + 1)}
def files(root):
    for d, _, fs in os.walk(root):
        if "/.git" in d or "node_modules" in d or "/target" in d or "/.next" in d:
            continue
        for f in fs:
            if f.endswith(EXTS):
                yield os.path.join(d, f)
ref = {}
for repo in ("orca", "paseo"):
    root = os.path.join(REF, repo)
    if not os.path.isdir(root):
        sys.exit(f"reference clone missing: {root}")
    for p in files(root):
        try:
            for g in grams(open(p, encoding="utf-8", errors="ignore").read()):
                ref.setdefault(g, p)
        except OSError:
            pass
hits = 0
targets = []
for a in sys.argv[1:]:
    targets += list(files(a)) if os.path.isdir(a) else [a]
for p in targets:
    try:
        text = open(p, encoding="utf-8", errors="ignore").read()
    except OSError:
        continue
    seen = set()
    for g in grams(text):
        if g in ref and g not in seen:
            seen.add(g)
            hits += 1
            print(f"{p}: '{' '.join(g)}' also in {ref[g]}")
print(f"{hits} shared {N}-word run(s) across {len(targets)} file(s)")
sys.exit(1 if hits else 0)
