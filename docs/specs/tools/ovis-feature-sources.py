#!/usr/bin/env python3
"""Collect Ovis feature candidates from every written/source surface (read-only).

Usage: ovis-feature-sources.py <ovis-image> <bare-mirror-gitdir> <pin> <out.json>

<ovis-image> is frontend/ovis (upstream at <pin> plus the Herdgate patches). Everything that
exists only because of a Herdgate patch is kept but tagged "fork": true, so the coverage check
can count Ovis features and Herdgate additions apart. Prints counts; writes one JSON corpus.
"""
import json, re, subprocess, sys, tomllib
from pathlib import Path

image, mirror, pin, out = Path(sys.argv[1]), sys.argv[2], sys.argv[3], Path(sys.argv[4])
mg = ["git", f"--git-dir={mirror}"]


def upstream(path):
    return subprocess.run(mg + ["show", f"{pin}:{path}"], capture_output=True, text=True, check=True).stdout


upstream_files = set(upstream_ls := subprocess.run(mg + ["ls-tree", "-r", "--name-only", pin], capture_output=True, text=True, check=True).stdout.split("\n"))


def is_fork(rel):
    return rel not in upstream_files


# ---- CHANGELOG: one entry per bullet (a bullet runs until the next bullet or heading)
changelog, version, date, section, buf = [], None, None, None, []
counts = {}


def flush():
    if buf and version and section:
        text = " ".join(line.strip() for line in buf).strip()
        text = re.sub(r"\s*\(\[#\d+\]\([^)]*\)\)(?: by @[\w-]+)?", "", text)  # PR reference
        text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text)                     # [text](url) -> text
        text = " ".join(text.split())
        changelog.append({"version": version, "date": date, "section": section, "text": text})
        counts[(version, section)] = counts.get((version, section), 0) + 1
    buf.clear()


for line in (image / "CHANGELOG.md").read_text().splitlines():
    h = re.match(r"^## \[([^\]]+)\](?: - (\S+))?", line)
    if h:
        flush(); version, date, section = h.group(1), h.group(2), None; continue
    s = re.match(r"^### (\w+)", line)
    if s:
        flush(); section = s.group(1); continue
    if line.startswith("- "):
        flush(); buf.append(line)
    elif buf and line.strip():
        buf.append(line)
flush()
for i, e in enumerate(changelog):
    e["index"] = i

# ---- unreleased fragments (changelog.d; these are the entries after the pin's release)
fragments = []
for f in sorted((image / "changelog.d").glob("*.md")):
    lines = f.read_text().splitlines()
    heading = next((l.lstrip("# ").strip() for l in lines if l.startswith("#")), "")
    body = " ".join(l.strip() for l in lines if l.strip() and not l.startswith("#") and not l.startswith("<!--"))
    fragments.append({"file": f.name, "heading": heading, "text": body[:600]})

# ---- release summaries
summaries = json.loads((image / "release-summaries.json").read_text())

# ---- DESIGN.md sections (### with their ## parent)
design, parent = [], None
for n, line in enumerate((image / "DESIGN.md").read_text().splitlines(), 1):
    h2 = re.match(r"^## (.+)", line)
    if h2:
        parent = h2.group(1).strip()
    h3 = re.match(r"^### (.+)", line)
    if h3:
        design.append({"line": n, "parent": parent, "title": h3.group(1).strip()})

# ---- upstream docs: headings per file (vendor excludes docs/, so read the bare mirror)
docs = {}
for path in upstream_ls:
    if path.endswith(".md") and path.startswith("docs/"):
        heads = [f"{m.group(1)} {m.group(2).strip()}" for m in re.finditer(r"^(#{1,4}) (.+)$", upstream(path), re.M)]
        docs[path[5:]] = heads

# ---- settings keys (upstream Settings interface + SETTING_SCOPE), shortcut ids
src = upstream("src/lib/settings.ts")
interface = re.search(r"export interface Settings \{(.*?)\n\}", src, re.S).group(1)
settings = re.findall(r"^\s{2}(\w+)\??:", interface, re.M)
scope_block = re.search(r"export const SETTING_SCOPE = \{(.*?)\n\};", src, re.S).group(1)
scope = dict(re.findall(r"(\w+):\s*\"(\w+)\"", scope_block))
shortcuts = re.findall(r'"([a-z-]+)"', re.search(r"CUSTOM_SHORTCUT_IDS = \[(.*?)\]", upstream("src/lib/shortcutBindings.ts"), re.S).group(1))

# ---- API route literals in server sources (upstream files only; fork routes tagged)
routes = {}
for f in sorted((image / "server").rglob("*.ts")):
    if ".test." in f.name or "fixture" in f.name or "fake" in f.name or "test-helpers" in f.name:
        continue
    rel = str(f.relative_to(image))
    for r in re.findall(r"[\"'`](/api/[A-Za-z0-9_\-/{}<>:.]*)", f.read_text()):
        routes.setdefault(r, []).append(rel)

# ---- plugin manifest, crates, other directories
plugin = tomllib.loads(upstream("herdr-plugin.toml"))
manifest = {"actions": [a["id"] for a in plugin.get("actions", [])], "panes": [(p["id"], p.get("title")) for p in plugin.get("panes", [])],
            "startup": len(plugin.get("startup", [])), "build": len(plugin.get("build", [])), "keys": [k for k in plugin if k not in ("actions", "panes", "startup", "build")]}
crates = {c: sorted(p.name for p in (image / "crates" / c / "src").glob("*.rs")) for c in ("acp-keeper", "ovis-tui", "pty-sidecar") if (image / "crates" / c / "src").is_dir()}
others = {}
for d in ("integrations", "push-relay", "relay", "shared", "telemetry", "tui"):
    files = sorted(str(p.relative_to(image / d)) for p in (image / d).rglob("*") if p.is_file() and not any(x in p.parts for x in ("node_modules", "vendor", "assets")) and ".test." not in p.name)
    others[d] = [{"file": x, "fork": is_fork(f"{d}/{x}")} for x in files]

# ---- client surfaces, counted the way the inventory spec counts them (§0)
def rel_files(paths):
    return [{"file": str(p.relative_to(image)), "fork": is_fork(str(p.relative_to(image)))} for p in paths]

components = rel_files(sorted(p for p in (image / "src/components").iterdir() if p.suffix in (".ts", ".tsx") and ".test." not in p.name))
lib = rel_files(sorted(p for p in (image / "src/lib").rglob("*") if p.is_file() and p.suffix in (".ts", ".tsx") and ".test." not in p.name and ".generated." not in p.name
                          and not p.name.startswith("fixtures-") and "i18n" not in p.parts and p.name not in ("i18n.ja.ts", "i18n.ko.ts", "i18n.zh.ts")))
server = rel_files(sorted(p for p in (image / "server").rglob("*.ts") if ".test." not in p.name and "test-helpers" not in p.name))

# ---- deeper surfaces (second pass): UI strings (the English key is the text), OVIS_* env names, Herdr/hc API names, doc bullets
T_CALL = re.compile(r"\bt\(\s*\"((?:[^\"\\]|\\.)*)\"")
ui_strings = {}
for f in sorted((image / "src").rglob("*.ts*")):
    if f.suffix not in (".ts", ".tsx") or ".test." in f.name or "i18n" in f.name:
        continue
    rel = str(f.relative_to(image))
    for m in T_CALL.finditer(f.read_text()):
        ui_strings.setdefault(m.group(1), []).append(rel)
ui_strings = [{"text": k, "files": sorted(set(v))} for k, v in sorted(ui_strings.items())]

ENV = re.compile(r"\bOVIS_[A-Z0-9_]+")
env = {}
for d in ("server", "scripts", "shared", "src/lib", "tui", "crates", "app"):
    root = image / d
    if not root.is_dir():
        continue
    for f in sorted(root.rglob("*")):
        if f.suffix not in (".ts", ".tsx", ".rs", ".sh", ".toml", ".mjs") or ".test." in f.name or "fixture" in f.name or "fake" in f.name:
            continue
        rel = str(f.relative_to(image))
        for m in ENV.finditer(f.read_text(errors="replace")):
            env.setdefault(m.group(0), []).append(rel)
env = [{"name": k, "files": sorted(set(v)), "fork": all(is_fork(x) for x in v)} for k, v in sorted(env.items()) if not re.search(r"TEST|FAKE|FIXTURE", k)]

API = re.compile(r"\"((?:pane|tab|workspace|worktree|agent|terminal|machine|session|layout|doc|label|event|app|health|daemon|prompt|notification|server|core|terminal|hc)\.[a-z_]+)\"")
api = {}
for d in ("server", "shared", "src/lib"):
    for f in sorted((image / d).rglob("*.ts")):
        if ".test." in f.name or ".generated." in f.name or ".fake." in f.name or "fixture" in f.name:
            continue
        rel = str(f.relative_to(image))
        for m in API.finditer(f.read_text()):
            api.setdefault(m.group(1), []).append(rel)
api = [{"method": k, "files": sorted(set(v)), "fork": all(is_fork(x) for x in v)} for k, v in sorted(api.items())]

doc_bullets = []
for path, heads in docs.items():
    body = upstream("docs/" + path)
    section = ""
    for line in body.splitlines():
        h = re.match(r"^(#{1,4}) (.+)$", line)
        if h:
            section = h.group(2).strip(); continue
        b = re.match(r"^\s*[-*] (.+)$", line)
        if b and len(b.group(1)) > 40 and not b.group(1).startswith(("[ ]", "[x]", "http")):
            doc_bullets.append({"file": path, "section": section, "text": " ".join(b.group(1).split())[:400]})

# ---- settings rows of SettingsDialog: label, description and the Settings keys the row reads/writes (the app's own words for each setting)
settings_rows = []
sd = (image / "src/components/SettingsDialog.tsx").read_text()
for m in re.finditer(r"<SettingsRow\b(.*?)</SettingsRow>", sd, re.S):
    block = m.group(1)
    lab = re.search(r'\blabel=\{t\("((?:[^"\\]|\\.)*)"\)', block)
    desc = re.search(r'\bdescription=\{t\("((?:[^"\\]|\\.)*)"', block)
    keys = sorted(set(re.findall(r"settings\.(\w+)|(?:update|onChange)\(\{\s*(\w+)", block)))
    keys = sorted({a or b for a, b in keys})
    if lab or desc:
        settings_rows.append({"label": lab.group(1) if lab else "", "description": desc.group(1) if desc else "", "keys": keys, "text": " ".join(x.group(1) for x in re.finditer(r'\bt\("((?:[^"\\]|\\.)*)"\)', block))})

corpus = {"pin": pin, "changelog": changelog, "fragments": fragments, "summaries": summaries, "design": design, "docs": docs,
          "ui_strings": ui_strings, "env": env, "api": api, "doc_bullets": doc_bullets, "settings_rows": settings_rows,
          "settings": {"keys": settings, "scope": scope}, "shortcuts": shortcuts, "routes": routes, "plugin": manifest, "crates": crates, "others": others,
          "components": components, "lib": lib, "server": server}
out.write_text(json.dumps(corpus, indent=1, ensure_ascii=False))
print(f"changelog entries {len(changelog)} across {len({c['version'] for c in changelog})} versions; by section",
      {s: sum(v for (ver, sec), v in counts.items() if sec == s) for s in sorted({sec for _, sec in counts})})
print(f"fragments {len(fragments)}; summaries {len(summaries)} versions; design sections {len(design)}; docs {len(docs)} files, {sum(map(len, docs.values()))} headings")
print(f"settings keys {len(settings)} (scoped {len(scope)}); shortcut ids {len(shortcuts)}; api route literals {len(routes)} ({sum(1 for r, fs in routes.items() if all(is_fork(f) for f in fs))} fork-only); plugin {manifest['actions']} panes {manifest['panes']} keys {manifest['keys']}")
print("crates", {k: len(v) for k, v in crates.items()}, "others", {k: len(v) for k, v in others.items()})
print(f"components {len(components)} ({sum(c['fork'] for c in components)} fork); lib {len(lib)} ({sum(c['fork'] for c in lib)} fork); server {len(server)} ({sum(c['fork'] for c in server)} fork)")
print(f"settings rows {len(settings_rows)} ({sum(1 for r in settings_rows if r['keys'])} with keys, {sum(1 for r in settings_rows if r['description'])} with description) over {len(set(k for r in settings_rows for k in r['keys']))} keys; ui strings {len(ui_strings)}; env names {len(env)} ({sum(e['fork'] for e in env)} fork-only); api names {len(api)} ({sum(a['fork'] for a in api)} fork-only); doc bullets {len(doc_bullets)}")
