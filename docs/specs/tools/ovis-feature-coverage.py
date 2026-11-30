#!/usr/bin/env python3
"""Check that every Ovis source surface item maps to a feature row of the checklist (read-only).

Usage: ovis-feature-coverage.py <corpus.json> <feature-map.json> <checklist.md> [--unmatched] [--json <report.json>]

Exit 0 when every item of every surface has at least one feature id (or an explicit non-feature
tag) and every id exists in the checklist; exit 1 otherwise and print what is missing.
Surfaces: changelog (every bullet), fragments (unreleased), settings keys, shortcut ids, api routes,
plugin actions/panes, crates, other directories, components, lib modules, server modules,
DESIGN sections, upstream docs (file and heading), release summaries.
"""
import json, re, sys
from collections import Counter, defaultdict

argv = sys.argv[1:]
args = [a for i, a in enumerate(argv) if not a.startswith("--") and (i == 0 or argv[i - 1] != "--json")]
corpus, fmap, checklist = (json.load(open(args[0])), json.load(open(args[1])), open(args[2]).read())
show_unmatched = "--unmatched" in argv
report_path = next((argv[i + 1] for i, a in enumerate(argv) if a == "--json" and i + 1 < len(argv)), None)

rows = re.findall(r"^\| ([A-Z]\d{2}) \|", checklist, re.M)
known = set(rows)
dupes = [k for k, n in Counter(rows).items() if n > 1]
problems = []
if dupes:
    problems.append(f"duplicate checklist ids: {dupes}")

NON_FEATURE = set(fmap.get("non_feature_tags", ["DEV", "TEST", "CI", "DOCS", "SITE", "BRAND", "INTERNAL", "FIX-INT"]))


def valid(ids):
    return bool(ids) and all(i in known or i in NON_FEATURE for i in ids)


def bad(ids):
    return [i for i in ids if i not in known and i not in NON_FEATURE]


def rules_for(kind):
    return [(re.compile(r["re"], re.I), r["ids"]) for r in fmap["rules"].get(kind, [])]


def by_rules(text, kind):
    ids = []
    for rx, rids in rules_for(kind):
        if rx.search(text):
            ids += rids
    return ids


def by_pattern(key, kind):
    for r in fmap["patterns"].get(kind, []):
        if re.search(r["re"], key):
            return r["ids"]
    return []


report = {"surfaces": {}, "unmatched": {}}


def file_ids(path, fork_files=fmap["fork_files"]):
    """Feature ids of a source file: explicit component/lib/server map, then the file patterns, then src/ top-level rules."""
    if path in fork_files:
        return ["INTERNAL"]
    base = path.rsplit("/", 1)[-1]
    kind = "components" if path.startswith("src/components/") else "lib" if path.startswith("src/lib/") else "server" if path.startswith("server/") else "src"
    return fmap.get(kind, {}).get(path) or fmap.get(kind, {}).get(base) or by_pattern(path, kind) or []


def feature_ids(ids):
    return [i for i in ids if i in known]


def surface(name, total, mapped, unmatched, extra=None):
    report["surfaces"][name] = {"items": total, "mapped": mapped, "unmatched": total - mapped, **(extra or {})}
    if unmatched:
        report["unmatched"][name] = unmatched
        problems.append(f"{name}: {total - mapped} unmapped")


used_ids = Counter()

# ---- changelog: every bullet; Added/Changed/Removed need an explicit id (or override), Fixed/Maintenance may fall to tags
un = []
sections = Counter()
for e in corpus["changelog"]:
    key = str(e["index"])
    ids = fmap["changelog_overrides"].get(key) or by_rules(e["text"], "changelog")
    sec = e["section"]
    sections[sec] += 1
    if not valid(ids):
        un.append(f"{key}|{e['version']}|{sec}|{e['text'][:170]}")
    else:
        used_ids.update(i for i in ids if i in known)
surface("changelog", len(corpus["changelog"]), len(corpus["changelog"]) - len(un), un, {"by_section": dict(sections)})

# ---- fragments (unreleased): file-level map, heading/text rules, or tags
un = []
for f in corpus["fragments"]:
    ids = fmap["fragments"].get(f["file"]) or by_rules(f["file"] + " " + f["text"], "fragments")
    if not valid(ids):
        un.append(f"{f['file']}|{f['text'][:150]}")
    else:
        used_ids.update(i for i in ids if i in known)
surface("fragments", len(corpus["fragments"]), len(corpus["fragments"]) - len(un), un)

# ---- settings keys
un = []
for k in corpus["settings"]["keys"]:
    ids = fmap["settings"].get(k) or by_pattern(k, "settings")
    if not valid(ids):
        un.append(k)
    else:
        used_ids.update(i for i in ids if i in known)
surface("settings", len(corpus["settings"]["keys"]), len(corpus["settings"]["keys"]) - len(un), un)

# ---- shortcuts
un = []
for k in corpus["shortcuts"]:
    ids = fmap["shortcuts"].get(k) or by_pattern(k, "shortcuts")
    if not valid(ids):
        un.append(k)
    else:
        used_ids.update(i for i in ids if i in known)
surface("shortcuts", len(corpus["shortcuts"]), len(corpus["shortcuts"]) - len(un), un)

# ---- api routes (upstream ones must map; fork-only routes map to the fork tag)
un = []
fork_routes = 0
for r, files in corpus["routes"].items():
    fork_only = all(f in fmap["fork_files"] for f in files)
    if fork_only:
        fork_routes += 1
        continue
    ids = fmap["routes"].get(r) or by_pattern(r, "routes")
    if not valid(ids):
        un.append(f"{r}  <- {','.join(files[:2])}")
    else:
        used_ids.update(i for i in ids if i in known)
surface("routes", len(corpus["routes"]) - fork_routes, len(corpus["routes"]) - fork_routes - len(un), un, {"fork_only": fork_routes})

# ---- plugin manifest
un = []
p = corpus["plugin"]
for a in p["actions"]:
    ids = fmap["plugin"]["actions"].get(a)
    if not valid(ids):
        un.append(f"action:{a}")
    else:
        used_ids.update(i for i in ids if i in known)
for pid, _ in p["panes"]:
    ids = fmap["plugin"]["panes"].get(pid)
    if not valid(ids):
        un.append(f"pane:{pid}")
    else:
        used_ids.update(i for i in ids if i in known)
surface("plugin", len(p["actions"]) + len(p["panes"]), len(p["actions"]) + len(p["panes"]) - len(un), un)

# ---- crates and other directories (file level)
un = []
total = mapped = 0
for c, files in corpus["crates"].items():
    total += len(files)
    for f in files:
        ids = fmap["crates"].get(c)
        if valid(ids):
            mapped += 1; used_ids.update(i for i in ids if i in known)
        else:
            un.append(f"crates/{c}/src/{f}")
for d, files in corpus["others"].items():
    for f in files:
        if f["fork"]:
            continue
        total += 1
        ids = fmap.get("others", {}).get(f"{d}/{f['file']}") or by_pattern(f"{d}/{f['file']}", "others")
        if valid(ids):
            mapped += 1; used_ids.update(i for i in ids if i in known)
        else:
            un.append(f"{d}/{f['file']}")
surface("crates+others", total, mapped, un)

# ---- client/server source files
for kind in ("components", "lib", "server"):
    un = []
    items = [c for c in corpus[kind] if not c["fork"]]
    for c in items:
        base = c["file"].rsplit("/", 1)[-1]
        ids = fmap.get(kind, {}).get(c["file"]) or fmap.get(kind, {}).get(base) or by_pattern(c["file"], kind)
        if not valid(ids):
            un.append(c["file"])
        else:
            used_ids.update(i for i in ids if i in known)
    surface(kind, len(items), len(items) - len(un), un, {"fork_files": sum(c["fork"] for c in corpus[kind])})

# ---- DESIGN sections
un = []
for d in corpus["design"]:
    key = f"{d['line']}|{d['title']}"
    ids = fmap["design"].get(key) or fmap["design"].get(d["title"]) or by_rules(d["parent"] + " " + d["title"], "design")
    if not valid(ids):
        un.append(key)
    else:
        used_ids.update(i for i in ids if i in known)
surface("design", len(corpus["design"]), len(corpus["design"]) - len(un), un)

# ---- upstream docs: every file and every heading
un = []
total = mapped = 0
for path, heads in corpus["docs"].items():
    total += 1
    ids = fmap["docs"].get(path) or by_pattern(path, "docs")
    if valid(ids):
        mapped += 1; used_ids.update(i for i in ids if i in known)
    else:
        un.append(path)
    for h in heads:
        total += 1
        hkey = f"{path}#{h.lstrip('# ').strip()}"
        ids = fmap["docs"].get(hkey) or by_rules(h, "docs_headings") or fmap["docs"].get(path)
        if valid(ids):
            mapped += 1; used_ids.update(i for i in ids if i in known)
        else:
            un.append(hkey)
surface("docs", total, mapped, un, {"files": len(corpus["docs"]), "headings": sum(map(len, corpus["docs"].values()))})

# ---- release summaries: every new/improved/fixed line of every language maps like a changelog bullet; a translation inherits the English line's ids (same index)
un = []
total = mapped = 0
for ver, s in corpus["summaries"].items():
    en = [l for part in ("new", "improved", "fixed") for l in ((s.get("en") or {}).get(part) or [])] if isinstance(s, dict) else []
    en_ids = [by_rules(line, "summaries") or by_rules(line, "changelog") for line in en]
    for lang, body in (s.items() if isinstance(s, dict) else []):
        for i, line in enumerate([l for part in ("new", "improved", "fixed") for l in (body.get(part) or [])] if isinstance(body, dict) else []):
            total += 1
            ids = en_ids[i] if (lang != "en" and i < len(en_ids) and valid(en_ids[i])) else (by_rules(line, "summaries") or by_rules(line, "changelog"))
            if valid(ids):
                mapped += 1; used_ids.update(i for i in ids if i in known)
            else:
                un.append(f"{ver}/{lang}|{line[:150]}")
surface("summaries", total, mapped, un)

# ---- Herdr/hc API names Ovis calls (server, shared, lib): explicit map, then patterns
un = []
for a in corpus["api"]:
    if a["fork"]:
        continue
    ids = fmap["api"].get(a["method"]) or by_pattern(a["method"], "api")
    if not valid(ids):
        un.append(f"{a['method']}  <- {','.join(a['files'][:2])}")
    else:
        used_ids.update(i for i in ids if i in known)
surface("api", sum(not a["fork"] for a in corpus["api"]), sum(not a["fork"] for a in corpus["api"]) - len(un), un)

# ---- OVIS_* environment names: explicit map, then patterns
un = []
for e in corpus["env"]:
    if e["fork"]:
        continue
    ids = fmap["env"].get(e["name"]) or by_pattern(e["name"], "env")
    if not valid(ids):
        un.append(f"{e['name']}  <- {','.join(e['files'][:2])}")
    else:
        used_ids.update(i for i in ids if i in known)
surface("env", sum(not e["fork"] for e in corpus["env"]), sum(not e["fork"] for e in corpus["env"]) - len(un), un)

# ---- UI strings: a string maps through every file that shows it (components explicit, lib patterns, src/ rules)
un = []
tag_only = 0
for u in corpus["ui_strings"]:
    ids = []
    for f in u["files"]:
        ids += file_ids(f)
    feats = feature_ids(ids)
    if feats:
        used_ids.update(feats)
    elif ids and all(i in NON_FEATURE for i in ids):
        tag_only += 1
    else:
        un.append(f"{u['text'][:60]}  <- {','.join(u['files'][:2])}")
surface("ui_strings", len(corpus["ui_strings"]), len(corpus["ui_strings"]) - len(un) - tag_only, un, {"tag_only": tag_only})

# ---- settings rows (SettingsDialog): keys must map; a row without keys is a settings-surface row (I03)
un = []
for r in corpus["settings_rows"]:
    ids = []
    for k in r["keys"]:
        ids += fmap["settings"].get(k) or by_pattern(k, "settings")
    ids = ids or ["I03"]
    if not valid(ids):
        un.append(f"{r['label']} {r['keys']}")
    else:
        used_ids.update(i for i in ids if i in known)
surface("settings_rows", len(corpus["settings_rows"]), len(corpus["settings_rows"]) - len(un), un)

# ---- doc bullets: rules on the bullet text, else the file's ids
un = []
inherited = 0
for b in corpus["doc_bullets"]:
    ids = by_rules(b["text"], "changelog") or by_rules(b["section"] + " " + b["text"], "docs_headings")
    if valid(ids):
        used_ids.update(i for i in ids if i in known)
        continue
    ids = fmap["docs"].get(b["file"]) or by_pattern(b["file"], "docs")
    if valid(ids):
        inherited += 1; used_ids.update(i for i in ids if i in known)
    else:
        un.append(f"{b['file']}#{b['section'][:30]}|{b['text'][:120]}")
surface("doc_bullets", len(corpus["doc_bullets"]), len(corpus["doc_bullets"]) - len(un), un, {"inherited_from_file": inherited})

# ---- orphan rows: a checklist row no source item points at
referenced = set(used_ids) | set(fmap.get("rows_without_source_ok", []))
orphans = [r for r in rows if r not in referenced]
report["orphan_rows"] = orphans
report["rows"] = {"total": len(rows), "referenced": len(rows) - len(orphans)}

print(json.dumps(report["surfaces"], indent=1, ensure_ascii=False))
print("rows", report["rows"], "orphan rows", orphans)
if problems:
    print("PROBLEMS:"); [print(" -", p) for p in problems]
if show_unmatched:
    for s, items in report["unmatched"].items():
        print(f"\n## {s} ({len(items)})"); [print("  " + x) for x in items]
if report_path:
    json.dump(report, open(report_path, "w"), indent=1, ensure_ascii=False)
sys.exit(1 if problems or orphans else 0)
