#!/usr/bin/env python3
"""Check that the citations a change adds are evidence: pinned, present, and — when quoted — in the source.

Usage: cite.py [--base REF] [--all] [--roots FILE] [--strict-unpinned] [--allow-missing-roots] [--window N] [PATH ...]

A citation names its root, its commit and its lines, so a later reader can re-derive it without the
author's checkout (herdgate-teams 04 §7: blob id and line hash; a bare `file:line` is a breadcrumb):

    `key@sha:path:line`            L1  the path exists at that commit and the line is inside it
    `key@sha:path:first-last`      L1  the same, for a range
    "verbatim words" (key@sha:path:line)
                                   L2  the same, and the quoted words stand within ±window lines of `line`

`key` is `this` (the repository the check runs in) or a line of the roots file: `key = /absolute/path`
(`#` starts a comment). `sha` is a commit (7–40 hex digits), never a branch: branches move; evidence may not.
Objects are read with `git show` / `git cat-file`: no checkout, no fetch.

What is checked: by default the citations on the lines a change ADDED since `--base` (default `main`),
from `git diff -U0 base...HEAD -- '*.md'`, restricted to the PATH prefixes given; older citations are
history and stay unchecked. `--all` checks every `*.md` under PATH (default `docs/`), added or not.

A citation without a pin (`path:line`) is a warning, or a problem with `--strict-unpinned`. A root that is
not on this machine is a problem (the check cannot vouch for what it cannot open), or a warning with
`--allow-missing-roots`. Exit 0 when there are no problems, 1 when there are, 2 on a usage error.
Standard library only. The gate runs it as a named test: teams.json `test_commands` holds the command line.
"""
import re
import subprocess
import sys
from pathlib import Path

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

SHA = r"[0-9a-f]{7,40}"
CITE = rf"(?P<key>[A-Za-z0-9_.-]+)@(?P<sha>{SHA}):(?P<path>[A-Za-z0-9_./-]+):(?P<first>\d+)(?:-(?P<last>\d+))?"
PINNED = re.compile(rf"(?<![\w@/]){CITE}")
QUOTED = re.compile(rf'"(?P<text>[^"\n]+)"\s*\(\s*{CITE}\s*\)')
UNPINNED = re.compile(r"(?<![\w@/])(?P<path>[A-Za-z0-9_./-]+\.[A-Za-z]{1,5}):(?P<first>\d+)(?:-(?P<last>\d+))?")
MD = re.compile(r"\.md$", re.I)
HUNK = re.compile(r"^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@")


def norm(text):
    """Lower-case, apostrophes dropped, everything but letters and digits collapsed to one space."""
    text = text.lower().replace("\u2019", "'").replace("'", "")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", text)).strip()


def git(root, *args):
    """`git -C root …` → (exit code, stdout, stderr); never raises."""
    done = subprocess.run(["git", "-C", str(root), *args], capture_output=True, text=True, errors="replace")
    return done.returncode, done.stdout, done.stderr


def usage(message):
    """A usage error: the message on stderr, exit 2 (a citation problem exits 1)."""
    print(f"cite.py: {message}", file=sys.stderr)
    raise SystemExit(2)


def parse(argv):
    opts = {"base": "main", "all": False, "roots": None, "strict": False, "missing_ok": False, "window": "5"}
    paths, i = [], 0
    while i < len(argv):
        a = argv[i]
        if a in ("--base", "--roots", "--window"):
            if i + 1 >= len(argv):
                usage(f"{a} needs a value")
            opts[{"--base": "base", "--roots": "roots", "--window": "window"}[a]] = argv[i + 1]
            i += 2
        elif a == "--all":
            opts["all"] = True; i += 1
        elif a == "--strict-unpinned":
            opts["strict"] = True; i += 1
        elif a == "--allow-missing-roots":
            opts["missing_ok"] = True; i += 1
        elif a.startswith("-"):
            usage(f"unknown option {a}")
        else:
            paths.append(a); i += 1
    if not opts["window"].isdigit():
        usage("--window is a non-negative integer")
    opts["window"] = int(opts["window"])
    opts["roots"] = Path(opts["roots"]) if opts["roots"] else None
    return opts, paths


def load_roots(file, repo):
    """{key: directory}; `this` is the repository itself. The file is `key = /absolute/path`, one per line."""
    roots = {"this": repo}
    if file and file.exists():
        for n, line in enumerate(file.read_text(encoding="utf-8-sig").splitlines(), 1):
            line = line.split("#", 1)[0].strip()
            if not line:
                continue
            if "=" not in line:
                usage(f"{file}:{n}: expected `key = /absolute/path`, got {line!r}")
            key, path = (x.strip() for x in line.split("=", 1))
            if not re.fullmatch(r"[A-Za-z0-9_.-]+", key) or key == "this":
                usage(f"{file}:{n}: a key is letters, digits, dots, dashes, underscores, and not 'this': {key!r}")
            roots[key] = Path(path).expanduser()
    return roots


def added_lines(repo, base):
    """{relative path: set of line numbers} that HEAD added since the merge base with `base` (markdown only)."""
    code, _, err = git(repo, "rev-parse", "--verify", "--quiet", base)
    if code:
        usage(f"--base {base}: not a ref in {repo}")
    code, out, err = git(repo, "diff", "-U0", f"{base}...HEAD", "--", "*.md")
    if code:
        usage(f"git diff {base}...HEAD failed in {repo}: {err.strip()}")
    added, path, first, left = {}, None, None, 0
    for line in out.splitlines():
        if line.startswith("+++ "):
            name = line[6:] if line.startswith("+++ b/") else line[4:]
            path, left = (None if name == "/dev/null" else name), 0
        elif (hunk := HUNK.match(line)):
            first, left = int(hunk.group(1)), int(hunk.group(2)) if hunk.group(2) is not None else 1
        elif line.startswith("+") and path and left:
            added.setdefault(path, set()).add(first)
            first, left = first + 1, left - 1
    return added


def check(root, sha, path, first, last, text, window):
    """(problem, warning) for one citation, either or both None. `text` None: L1; a string: L2."""
    if last < first:
        return f"range {first}-{last} is reversed", None
    code, _, _ = git(root, "rev-parse", "--git-dir")
    if code:
        return f"{root} is not a Git repository", None
    code, _, _ = git(root, "cat-file", "-e", f"{sha}^{{commit}}")
    if code:
        return f"commit {sha} is not in {root} (fetch it, or pin one that is)", None
    code, _, _ = git(root, "cat-file", "-e", f"{sha}:{path}")
    if code:
        return f"{path} is not in {sha[:12]}", None
    code, out, err = git(root, "show", f"{sha}:{path}")
    if code:
        return f"cannot read {sha[:12]}:{path}: {err.strip()}", None
    lines = out[:-1].split("\n") if out.endswith("\n") else out.split("\n")
    if last > len(lines):
        return f"line {last} is beyond the end of {path} ({len(lines)} lines at {sha[:12]})", None
    if text is None:
        return None, None
    wanted = norm(text)
    if not wanted:
        return "the quoted words are empty", None
    lo, hi = max(1, first - window), min(len(lines), last + window)
    if any(wanted in norm(lines[n - 1]) for n in range(lo, hi + 1)):
        return None, None
    for n, line in enumerate(lines, 1):
        if wanted in norm(line):
            return None, f"the quoted words are at {path}:{n}, cited {first} (outside the ±{window} lines)"
    return f"the quoted words are nowhere in {path} at {sha[:12]}", None


def resolve(roots, opts, where, cite):
    """(problem, warning, root): why this citation cannot be checked here, a note, and the root to check it in."""
    key = cite["key"]
    if key not in roots:
        return f"unknown root '{key}' (declare it in the roots file)", None, None
    if not roots[key].exists():
        message = f"root '{key}' is not on this machine ({roots[key]})"
        return (None, message, None) if opts["missing_ok"] else (message, None, None)
    return None, None, roots[key]


def main():
    opts, paths = parse(sys.argv[1:])
    here = Path.cwd().resolve()
    code, out, _ = git(here, "rev-parse", "--show-toplevel")
    if code and not opts["all"]:
        usage(f"not a Git repository: {here} (use --all to check files without a diff)")
    repo = Path(out.strip()) if code == 0 else here
    roots = load_roots(opts["roots"], repo)
    problems, warnings = [], []
    counts = {"pinned": 0, "quoted": 0, "unpinned": 0}

    if opts["all"]:
        folders = [Path(p) if Path(p).is_absolute() else repo / p for p in (paths or ["docs"])]
        files = sorted(f for r in folders for f in ([r] if r.is_file() else r.rglob("*.md")) if MD.search(f.name) and ".git" not in f.parts)
        keep_of = lambda f: None  # noqa: E731 — every line
    else:
        added = added_lines(repo, opts["base"])
        under = lambda p: not paths or any(p == x or p.startswith(x.rstrip("/") + "/") for x in paths)  # noqa: E731
        files = [repo / p for p in sorted(added) if MD.search(p) and under(p)]
        keep_of = lambda f: added[f.relative_to(repo).as_posix()]  # noqa: E731

    for f in files:
        rel = f.relative_to(repo).as_posix()
        keep = keep_of(f)
        try:
            lines = f.read_text(encoding="utf-8-sig", errors="replace").split("\n")
        except OSError as error:
            problems.append(f"{rel}: cannot read: {error}")
            continue
        for n, line in enumerate(lines, 1):
            if keep is not None and n not in keep:
                continue
            where = f"{rel}:{n}"
            spans, found = [], []
            for m in QUOTED.finditer(line):
                spans.append(m.span())
                counts["quoted"] += 1
                found.append((m.groupdict(), m.group("text")))
            pinned = [m for m in PINNED.finditer(line) if not any(a <= m.start() < b for a, b in spans)]
            spans += [m.span() for m in pinned]
            found += [(m.groupdict(), None) for m in pinned]
            for cite, text in found:
                counts["pinned"] += 1
                problem, warning, root = resolve(roots, opts, where, cite)
                if problem or warning:
                    (problems if problem else warnings).append(f"{where}: {problem or warning}")
                    continue
                problem, warning = check(root, cite["sha"], cite["path"], int(cite["first"]), int(cite["last"] or cite["first"]), text, opts["window"])
                if problem or warning:
                    (problems if problem else warnings).append(f"{where}: {problem or warning}")
            for m in UNPINNED.finditer(line):
                if any(a <= m.start() < b for a, b in spans):
                    continue
                counts["unpinned"] += 1
                message = f"{where}: unpinned citation {m.group(0)} (pin it: key@sha:{m.group('path')}:{m.group('first')})"
                (problems if opts["strict"] else warnings).append(message)

    what = f"lines added since {opts['base']}" if not opts["all"] else "every line"
    print(f"{len(files)} file(s), {what}: {counts['pinned']} pinned citation(s), {counts['quoted']} of them quoted; {counts['unpinned']} unpinned")
    for w in warnings:
        print(f"  warning: {w}")
    for p in problems:
        print(f"  problem: {p}")
    if problems:
        print(f"FAIL: {len(problems)} problem(s), {len(warnings)} warning(s)")
        return 1
    print(f"ok: every pinned citation resolves ({len(warnings)} warning(s))")
    return 0


if __name__ == "__main__":
    sys.exit(main())
