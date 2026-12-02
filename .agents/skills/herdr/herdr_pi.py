"""Portable Pi profiles, read-only observation of Herdr/Pi requests, and one-call
Herdr lookups (panes, schema) that replace hand-written JSON parsing. `wait` and
`run` are the only commands that block or type; both target an explicit pane."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import tomllib
import uuid

MAX_PROFILE_BYTES = 64 * 1024
MAX_SESSION_BYTES = 32 * 1024 * 1024
MAX_ANSWER_CHARS = 24_000
NAME = re.compile(r"[a-z][a-z0-9_-]{0,63}")
MODEL = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9._-]*(?:/[a-zA-Z0-9][a-zA-Z0-9._-]*)+")
PANE = re.compile(r"w[0-9A-Za-z]+:p[0-9A-Za-z]+")
THINKING = {"off", "minimal", "low", "medium", "high", "xhigh", "max"}
ANSI = re.compile(r"\x1b\[[0-9;?]*[ -/]*[@-~]")
METHOD = re.compile(r"[a-z]+(?:\.[a-z_]+)+")
WAIT_STATES = {"idle", "working", "blocked", "done", "unknown"}
SHELLS = {"sh", "powershell"}


class Unverified(Exception):
    """An input or observation cannot be used as evidence."""


def load_profiles(path: Path) -> dict:
    try:
        with path.open("rb") as source:
            data = source.read(MAX_PROFILE_BYTES + 1)
        if len(data) > MAX_PROFILE_BYTES:
            raise Unverified("profile_file_too_large")
        doc = tomllib.loads(data.decode("utf-8"))
    except (OSError, UnicodeError, ValueError) as exc:
        raise Unverified("profile_file_unreadable_or_invalid") from exc
    version = doc.get("schema_version")
    profiles = doc.get("profiles")
    if (set(doc) != {"schema_version", "profiles"} or type(version) is not int
            or version != 1 or not isinstance(profiles, dict) or not profiles):
        raise Unverified("invalid_profile_schema")
    result = {}
    for name, values in sorted(profiles.items()):
        if not NAME.fullmatch(name) or not isinstance(values, dict):
            raise Unverified("invalid_profile")
        if values.keys() - {"notes", "model", "thinking"}:
            raise Unverified("unsupported_profile_field")
        notes = values.get("notes", "")
        if not isinstance(notes, str) or len(notes) > 500:
            raise Unverified("invalid_profile_notes")
        args = []
        if "model" in values:
            model = values["model"]
            if not isinstance(model, str) or len(model) > 200 or not MODEL.fullmatch(model):
                raise Unverified("invalid_profile_model")
            args.extend(["--model", model])
        if "thinking" in values:
            thinking = values["thinking"]
            if not isinstance(thinking, str) or thinking not in THINKING:
                raise Unverified("invalid_profile_thinking")
            args.extend(["--thinking", thinking])
        result[name] = {"name": name, "notes": notes, "kind": "pi", "pi_args": args}
    return result


def marker(request_id: uuid.UUID) -> str:
    return f"[herdr-request:{request_id}]"


def file_signature(info: os.stat_result) -> tuple:
    # Windows stat/fstat can disagree on ctime for the same file.
    return info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns


def read_snapshot(path: Path) -> bytes:
    if not path.is_absolute() or path.suffix.lower() != ".jsonl" or path.drive.startswith("\\\\"):
        raise Unverified("expected_absolute_local_session_path")
    try:
        info = path.stat()
        if not stat.S_ISREG(info.st_mode):
            raise Unverified("expected_regular_session_file")
        if info.st_size > MAX_SESSION_BYTES:
            raise Unverified("session_too_large")
        with path.open("rb") as source:
            before = os.fstat(source.fileno())
            data = source.read(MAX_SESSION_BYTES + 1)
            after = os.fstat(source.fileno())
        current = path.stat()
    except OSError as exc:
        raise Unverified("session_unreadable") from exc
    if not (file_signature(info) == file_signature(before) == file_signature(after) == file_signature(current)
            and len(data) == before.st_size):
        raise Unverified("session_changed_during_read")
    return data


def text_content(content) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list) and all(isinstance(item, dict) for item in content):
        texts = [item.get("text") for item in content if item.get("type") == "text"]
        if all(isinstance(value, str) for value in texts):
            return "\n".join(texts)
    raise Unverified("invalid_message_content")


def unique_fields(pairs):
    row = {}
    for key, value in pairs:
        if key in row:
            raise Unverified("duplicate_session_field")
        row[key] = value
    return row


def observe_snapshot(data: bytes, request_id: uuid.UUID, include_answer: bool = False,
                     expected_session: str | None = None) -> dict:
    if not data or not data.endswith(b"\n"):
        raise Unverified("incomplete_session_snapshot")
    entries = set()
    matched = None
    descendants = set()
    parents_with_child = set()
    assistant = None
    boundary = None
    session_id = None
    for i, line in enumerate(data.split(b"\n")[:-1]):
        try:
            row = json.loads(line.decode("utf-8"), object_pairs_hook=unique_fields)
        except (ValueError, RecursionError) as exc:
            raise Unverified("invalid_session_json") from exc
        if not isinstance(row, dict) or not isinstance(row.get("type"), str):
            raise Unverified("invalid_session_entry")
        entry_type = row["type"]
        entry_id = row.get("id")
        if not isinstance(entry_id, str) or not entry_id:
            raise Unverified("invalid_session_entry_id")
        if i == 0:
            version = row.get("version")
            if entry_type != "session" or type(version) is not int or version != 3:
                raise Unverified("unsupported_session_format")
            if expected_session is not None and entry_id != expected_session:
                raise Unverified("unexpected_session_id")
            session_id = entry_id
            continue
        parent = row.get("parentId")
        if (entry_type == "session" or entry_id in entries or "parentId" not in row
                or (parent is not None and (not isinstance(parent, str) or parent not in entries))):
            raise Unverified("invalid_session_tree")
        entries.add(entry_id)
        msg = row.get("message") if entry_type == "message" else {}
        if not isinstance(msg, dict) or (entry_type == "message" and not isinstance(msg.get("role"), str)):
            raise Unverified("invalid_session_message")
        role = msg.get("role")
        if role == "user" and text_content(msg.get("content")).partition("\n")[0].rstrip("\r") == marker(request_id):
            if matched is not None:
                raise Unverified("duplicate_request_marker")
            matched = entry_id
            descendants.add(entry_id)
        elif parent in descendants:
            if parent in parents_with_child:
                raise Unverified("ambiguous_request_branch")
            parents_with_child.add(parent)
            if role == "user":
                boundary = entry_id
            else:
                descendants.add(entry_id)
                if role == "assistant":
                    assistant = (entry_id, msg)

    if session_id is None:
        raise Unverified("missing_session_header")
    result = {"request_id": str(request_id), "session_id": session_id}
    if matched is None:
        return {**result, "status": "request_not_observed"}
    result.update(request_entry_id=matched, status="request_observed")
    if boundary:
        result["next_user_entry_id"] = boundary
    if assistant and assistant[1].get("stopReason") == "stop":
        content = assistant[1].get("content")
        if isinstance(content, list) and any(
                isinstance(block, dict) and block.get("type") == "toolCall" for block in content):
            return result
        answer = text_content(content).strip()
        if answer:
            result.update(status="response_observed", response_entry_id=assistant[0])
            if include_answer:
                result.update(answer=answer[:MAX_ANSWER_CHARS], answer_truncated=len(answer) > MAX_ANSWER_CHARS)
    return result


def pane_binding(pane: str) -> tuple[str, str, Path]:
    if not PANE.fullmatch(pane):
        raise Unverified("expected_explicit_pane_id")
    if os.environ.get("HERDR_ENV") != "1" or not os.environ.get("HERDR_PANE_ID"):
        raise Unverified("not_in_herdr_pane")
    binary = os.environ.get("HERDR_BIN_PATH") or shutil.which("herdr")
    if not binary or (os.name == "nt" and Path(binary).suffix.lower() != ".exe"):
        raise Unverified("herdr_native_binary_unavailable")
    try:
        run = subprocess.run([binary, "agent", "get", pane], capture_output=True, timeout=5, check=True)
        agent = json.loads(run.stdout)["result"]["agent"]
        session = agent["agent_session"]
        terminal = agent["terminal_id"]
        if (agent.get("pane_id") != pane or agent.get("agent") != "pi" or not isinstance(terminal, str)
                or not terminal or session.get("agent") != "pi" or session.get("kind") != "path"
                or session.get("source") != "herdr:pi" or not isinstance(session.get("value"), str)):
            raise Unverified("pane_has_no_reported_pi_session")
        return pane, terminal, Path(session["value"])
    except (OSError, KeyError, TypeError, AttributeError, ValueError, RecursionError, subprocess.SubprocessError) as exc:
        raise Unverified("pane_session_lookup_failed") from exc


def observe(request_id: uuid.UUID, pane: str | None, session_file: Path | None,
            include_answer: bool = False, expected_session: str | None = None) -> dict:
    binding = pane_binding(pane) if pane else None
    path = binding[2] if binding else session_file
    if path is None:
        raise Unverified("missing_session_target")
    result = observe_snapshot(read_snapshot(path), request_id, include_answer, expected_session)
    if binding and pane_binding(binding[0]) != binding:
        raise Unverified("pane_session_changed_during_read")
    return result


def herdr(args: list[str], machine: str | None = None, timeout: float = 30,
          stdin: str | None = None) -> tuple[int, str, str]:
    binary = os.environ.get("HERDR_BIN_PATH") or shutil.which("herdr")
    if not binary or (os.name == "nt" and Path(binary).suffix.lower() != ".exe"):
        raise Unverified("herdr_native_binary_unavailable")
    command = [binary] + (["--machine", machine] if machine else []) + args
    try:
        run = subprocess.run(command, capture_output=True, text=True, errors="replace",
                             timeout=timeout, input=stdin, check=False)
    except (OSError, subprocess.SubprocessError) as exc:
        raise Unverified("herdr_command_failed") from exc
    return run.returncode, run.stdout, run.stderr


def herdr_json(args: list[str], machine: str | None = None, wrapped: bool = True) -> dict:
    code, out, err = herdr(args, machine)
    try:
        doc = json.loads(out.strip() or err.strip())  # Herdr prints error responses on stderr
    except ValueError as exc:
        raise Unverified("herdr_output_unusable") from exc
    if not isinstance(doc, dict):
        raise Unverified("herdr_output_unusable")
    if isinstance(doc.get("error"), dict) and isinstance(doc["error"].get("code"), str):
        raise Unverified(f"herdr_{doc['error']['code']}")
    if code != 0:
        raise Unverified("herdr_command_failed")
    if wrapped:
        if not isinstance(doc.get("result"), dict):
            raise Unverified("herdr_output_unusable")
        doc = doc["result"]
    return doc


def session_id(path: str | None) -> str | None:
    # Pi session files are <timestamp>_<session uuid>.jsonl; the uuid is the header id.
    if not isinstance(path, str) or not path:
        return None
    stem = Path(path).stem
    return stem.rsplit("_", 1)[-1] if "_" in stem else None


def command_panes(args) -> tuple[int, object]:
    scope = ["--workspace", args.workspace] if args.workspace else []
    panes = herdr_json(["pane", "list", *scope], args.machine).get("panes")
    tabs = herdr_json(["tab", "list", *scope], args.machine).get("tabs")
    if not isinstance(panes, list) or not isinstance(tabs, list):
        raise Unverified("herdr_output_unusable")
    labels = {tab.get("tab_id"): str(tab.get("label", "")) for tab in tabs if isinstance(tab, dict)}
    rows = []
    for pane in panes:
        if not isinstance(pane, dict) or not isinstance(pane.get("pane_id"), str):
            continue
        path = (pane.get("agent_session") or {}).get("value") if isinstance(pane.get("agent_session"), dict) else None
        rows.append({
            "pane": pane["pane_id"], "workspace": pane.get("workspace_id"), "tab": pane.get("tab_id"),
            "tab_label": labels.get(pane.get("tab_id")), "agent": pane.get("agent"),
            "status": pane.get("agent_status") if pane.get("agent") else None, "session": session_id(path), "session_path": path,
            "cwd": pane.get("cwd"), "title": pane.get("terminal_title_stripped") or pane.get("terminal_title"),
            "focused": bool(pane.get("focused")),
        })
    if args.agent:
        rows = [row for row in rows if row["agent"] == args.agent]
    if args.status:
        rows = [row for row in rows if row["status"] == args.status]
    if args.session:
        rows = [row for row in rows if (row["session"] or "").startswith(args.session)]
    if args.cwd:
        rows = [row for row in rows if isinstance(row["cwd"], str) and row["cwd"].startswith(args.cwd)]
    if args.json:
        return 0, {"panes": rows}
    lines = [f"{row['pane']:<8} {row['tab'] or '-':<7} {'*' if row['focused'] else ' '} "
             f"{row['agent'] or '-':<6} {row['status'] or '-':<8} {(row['session'] or '-')[:8]:<8} "
             f"{row['cwd'] or '-'}  {row['tab_label'] or ''}".rstrip() for row in rows]
    return 0, "\n".join(lines) + ("\n" if lines else "")


def command_schema(args) -> tuple[int, object]:
    doc = herdr_json(["api", "schema", "--json"], args.machine, wrapped=False)
    request = (doc.get("schemas") or {}).get("request") or {}
    alternatives = request.get("oneOf")
    definitions = request.get("$defs") or {}
    if not isinstance(alternatives, list) or not isinstance(definitions, dict):
        raise Unverified("herdr_output_unusable")
    methods = [alt.get("properties", {}).get("method", {}).get("const") for alt in alternatives if isinstance(alt, dict)]
    if args.list:
        names = sorted(name for name in methods if isinstance(name, str) and name.startswith(args.list))
        return 0, {"methods": names} if args.json else "\n".join(names) + ("\n" if names else "")
    if not METHOD.fullmatch(args.method):
        raise Unverified("expected_method_name")
    alt = next((alt for alt in alternatives if isinstance(alt, dict)
                and alt.get("properties", {}).get("method", {}).get("const") == args.method), None)
    if alt is None:
        raise Unverified("unknown_method")

    def variant_name(item: dict) -> object:
        props = item.get("properties") or {}
        if "const" in item:
            return item["const"]
        if len(props) == 1:
            return "|".join(props)
        if isinstance(props.get("type"), dict) and "const" in props["type"]:
            return props["type"]["const"]
        return item.get("type")

    def describe(spec: dict) -> str:
        if "$ref" in spec:
            name = spec["$ref"].rsplit("/", 1)[-1]
            target = definitions.get(name, {})
            options = [variant_name(item) for item in target.get("oneOf", []) if isinstance(item, dict)] or target.get("enum") or []
            return f"{name} ({'|'.join(map(str, options))})" if options else name
        for key in ("oneOf", "anyOf", "allOf"):
            if key in spec:
                return "|".join(describe(item) for item in spec[key] if isinstance(item, dict))
        base = "|".join(spec["type"]) if isinstance(spec.get("type"), list) else str(spec.get("type", "?"))
        if isinstance(spec.get("items"), dict):
            base += f" of {describe(spec['items'])}"
        if spec.get("enum"):
            base += f" ({'|'.join(map(str, spec['enum']))})"
        return base

    properties = alt["properties"].get("params", {})
    params_name = properties.get("$ref", "").rsplit("/", 1)[-1]
    params = definitions.get(params_name, {})
    fields = {name: {"type": describe(spec), **({"default": spec["default"]} if "default" in spec else {})}
              for name, spec in (params.get("properties") or {}).items() if isinstance(spec, dict)}
    required = params.get("required") or []
    if args.json:
        return 0, {"method": args.method, "params": params_name, "required": required, "fields": fields}
    lines = [f"{args.method}  params={params_name}  required={','.join(required)}"]
    lines += [f"  {name:<20} {spec['type']}" + (f"  default={spec['default']!r}" if "default" in spec else "")
              + ("  *" if name in required else "") for name, spec in fields.items()]
    return 0, "\n".join(lines) + "\n"


def is_agent(target: str, machine: str | None) -> bool:
    # A pane id may hold an agent; `agent get` is the authoritative lookup.
    if not PANE.fullmatch(target):
        return True
    try:
        herdr_json(["agent", "get", target], machine)
        return True
    except Unverified:
        return False


def read_tail(target: str, lines: int, machine: str | None, kind: str = "agent") -> str:
    _, out, _ = herdr([kind, "read", target, "--source", "recent-unwrapped", "--lines", str(lines), "--format", "text"], machine)
    return ANSI.sub("", out).strip()


def command_wait(args) -> tuple[int, object]:
    if args.until and set(args.until) - WAIT_STATES:
        raise Unverified("unknown_wait_state")
    if not 0 < args.timeout <= 3600:
        raise Unverified("timeout_out_of_range")
    kind = "agent" if is_agent(args.target, args.machine) else None
    if kind is None:
        raise Unverified("target_has_no_agent")
    wait = ["agent", "wait", args.target, "--timeout", str(int(args.timeout * 1000))]
    for state in args.until or []:
        wait.extend(["--until", state])
    code, _, err = herdr(wait, args.machine, timeout=args.timeout + 20)
    state = None
    try:
        state = herdr_json(["agent", "get", args.target], args.machine).get("agent", {}).get("agent_status")
    except Unverified:
        pass
    tail = read_tail(args.target, args.lines, args.machine) if state is not None else ANSI.sub("", err).strip()
    result = {"target": args.target, "state": state, "reached": code == 0, "tail": tail}
    if args.json:
        return 0 if code == 0 else 3, result
    head = f"hg-wait: {args.target} state={state or 'unknown'} reached={'yes' if code == 0 else 'no'}"
    return 0 if code == 0 else 3, f"{head}\n{tail}\n" if tail else head + "\n"


def command_run(args) -> tuple[int, object]:
    if not PANE.fullmatch(args.pane):
        raise Unverified("expected_explicit_pane_id")
    if args.shell not in SHELLS:
        raise Unverified("unknown_shell")
    if not 0 < args.timeout <= 3600:
        raise Unverified("timeout_out_of_range")
    if not args.cmd.strip():
        raise Unverified("empty_command")
    pane = herdr_json(["pane", "get", args.pane], args.machine).get("pane") or {}
    if pane.get("agent") or pane.get("pane_id") != args.pane:
        raise Unverified("pane_has_agent_or_unknown_use_agent_prompt")
    token = uuid.uuid4().hex[:8]
    marker = f"__hg_run_{token}__"
    wrapped = (f"{args.cmd}; Write-Output \"{marker}$LASTEXITCODE\"" if args.shell == "powershell"
               else f'{args.cmd}; echo "{marker}$?"')
    ran, _, _ = herdr(["pane", "run", args.pane, wrapped], args.machine)
    if ran != 0:
        raise Unverified("pane_run_refused")
    # wait-output returns the snapshot it matched in, so a matched run needs no second read.
    waited, out, wait_err = herdr(["pane", "wait-output", args.pane, "--regex", f"{marker}[0-9]+", "--source", "recent-unwrapped",
                            "--lines", str(args.lines), "--timeout", str(int(args.timeout * 1000))],
                           args.machine, timeout=args.timeout + 20)
    if waited == 0:
        try:
            text = json.loads(out)["result"]["read"]["text"]
        except (ValueError, KeyError, TypeError) as exc:
            raise Unverified("herdr_output_unusable") from exc
    else:
        _, text, _ = herdr(["pane", "read", args.pane, "--source", "recent-unwrapped", "--lines", str(args.lines),
                            "--format", "text"], args.machine)
    lines = ANSI.sub("", text).splitlines()
    hits = [index for index, line in enumerate(lines) if marker in line]
    result = {"pane": args.pane, "machine": args.machine, "shell": args.shell, "finished": waited == 0 and len(hits) >= 2}
    if result["finished"]:
        try:
            result["exit"] = int(lines[hits[-1]].split(marker, 1)[1].strip(" \"'"))
        except ValueError:
            result["finished"] = False
    if result["finished"]:
        # The typed (wrapped) command line is the first hit when it is still on screen.
        echoed = next((index for index, line in enumerate(lines[:hits[-1]]) if args.cmd[:10] in line), None)
        result["output"] = "\n".join(lines[(echoed if echoed is not None else 0) + 1:hits[-1]])
        result["truncated"] = echoed is None
        code = 0 if result["exit"] == 0 else 1
    else:
        result.update(state="unfinished_or_output_scrolled", tail="\n".join(lines[-args.lines:]))
        try:
            error = json.loads(out.strip() or wait_err.strip()).get("error", {}).get("code") if waited != 0 else None
        except (ValueError, AttributeError):
            error = None
        if error == "pane_not_found":
            result["state"] = "pane_closed"  # the command ended the pane's shell
        code = 3
    if args.json:
        return code, result
    if result["finished"]:
        return code, f"{result['output']}\nhg-run: exit={result['exit']} pane={args.pane}\n"
    return code, (f"hg-run: pane_closed pane={args.pane} (the command ended its shell)\n" if result["state"] == "pane_closed"
                  else f"{result['tail']}\nhg-run: unfinished pane={args.pane} (timeout {args.timeout:g}s or output scrolled)\n")


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    profile = commands.add_parser("profile", help="read a local, explicitly selected TOML profile catalog")
    profile_commands = profile.add_subparsers(dest="action", required=True)
    for action in ("list", "show"):
        sub = profile_commands.add_parser(action)
        sub.add_argument("--file", type=Path, required=True)
        if action == "show":
            sub.add_argument("name")
    commands.add_parser("new-request", help="generate a request ID and prompt marker; never sends it")
    query = commands.add_parser("observe", help="observe a single request without sending or waiting")
    query.add_argument("request_id", type=uuid.UUID)
    target = query.add_mutually_exclusive_group(required=True)
    target.add_argument("--pane", help="explicit local Herdr pane ID")
    target.add_argument("--session-file", type=Path, help="absolute local path to a Pi JSONL session")
    query.add_argument("--expect-session", help="require the expected Pi session header ID")
    query.add_argument("--include-answer", action="store_true", help="allow returning assistant text")
    panes = commands.add_parser("panes", help="one flat line per pane: tab, agent, state, session, cwd (no JSON parsing)")
    panes.add_argument("--workspace", help="limit to one workspace id")
    panes.add_argument("--agent", help="only panes running this agent, e.g. pi")
    panes.add_argument("--status", help="only panes whose agent state matches, e.g. idle")
    panes.add_argument("--session", help="only the pane whose Pi session id starts with this prefix")
    panes.add_argument("--cwd", help="only panes whose cwd starts with this path")
    panes.add_argument("--json", action="store_true")
    panes.add_argument("--machine", help="run the lookup on a saved SSH machine")
    schema = commands.add_parser("schema", help="parameters of one socket API method, or --list [prefix]")
    schema.add_argument("method", nargs="?")
    schema.add_argument("--list", nargs="?", const="", dest="list", help="list method names, optionally by prefix")
    schema.add_argument("--json", action="store_true")
    schema.add_argument("--machine")
    wait = commands.add_parser("wait", help="wait once for an agent state, then print its state and recent lines")
    wait.add_argument("target", help="agent name or pane id")
    wait.add_argument("--until", action="append", help="state to match; repeatable (default: idle, done, blocked)")
    wait.add_argument("--timeout", type=float, default=90, help="seconds to wait (default 90)")
    wait.add_argument("--lines", type=int, default=40, help="recent lines to print afterwards")
    wait.add_argument("--json", action="store_true")
    wait.add_argument("--machine")
    run_cmd = commands.add_parser("run", help="run one command in a shell pane and return its output and exit code")
    run_cmd.add_argument("pane", help="shell pane id; a pane that runs an agent is refused")
    run_cmd.add_argument("cmd", help="command for that pane's shell")
    run_cmd.add_argument("--shell", choices=sorted(SHELLS), default="sh")
    run_cmd.add_argument("--timeout", type=float, default=60, help="seconds to wait for the command (default 60)")
    run_cmd.add_argument("--lines", type=int, default=80, help="pane lines to read back")
    run_cmd.add_argument("--json", action="store_true")
    run_cmd.add_argument("--machine")
    args = parser.parse_args(argv)
    code = 0
    text = None
    result = None
    try:
        if args.command == "panes":
            code, text = command_panes(args)
        elif args.command == "schema":
            if args.list is None and not args.method:
                raise Unverified("expected_method_name_or_list")
            code, text = command_schema(args)
        elif args.command == "wait":
            code, text = command_wait(args)
        elif args.command == "run":
            code, text = command_run(args)
        if args.command == "profile":
            profiles = load_profiles(args.file)
            if args.action == "list":
                result = {"profiles": [{"name": item["name"], "notes": item["notes"]} for item in profiles.values()]}
            elif args.name in profiles:
                result = {"profile": profiles[args.name]}
            else:
                raise Unverified("unknown_profile")
        elif args.command == "new-request":
            request_id = uuid.uuid4()
            result = {"request_id": str(request_id), "marker": marker(request_id)}
        elif args.command == "observe":
            result = observe(args.request_id, args.pane, args.session_file, args.include_answer, args.expect_session)
            code = 0 if result["status"] == "response_observed" else 1
    except Unverified as exc:
        result = {"status": "unverified", "reason": str(exc)}
        if args.command == "observe":
            result["request_id"] = str(args.request_id)
        code = 2
    if text is not None and not isinstance(text, dict):
        print(text, end="")
        return code
    print(json.dumps(result if text is None else text))
    return code


if __name__ == "__main__":
    raise SystemExit(main())
