# 02 — A `read` device runs only the probes: `hc` argv is an allowlist per scope

**Status:** ready-for-agent
**Wave:** 1
**Blocked by:** —
**Blocks:** —
**Hotfix:** may land on `main` alone and ship as 0.19.2 (D8) — closes CRITICAL-1, no wire change.

## Today, measured 2026-12-20 [Đ]

`plugin/server/ssh.mjs:470-477` — after the `tuiOnly` check and `parts[0] !== "hc"`, the plugin answers
`ssh.granted` and runs `start(device, ch, scope, hc, parts.slice(1))`: **whatever followed `hc`**, for both scopes.
`READ_METHODS` (`:22-34`) filters only the JSON-RPC inside `hc connect` (`:297`). `src/host/ssh.ts:3` re-exports the
same module, so the host bridge has the same hole.

Fixture against the handler, hc 0.1.21, scope `read`:

| argv | reply |
|---|---|
| `hc connect` | `granted` (methods filtered — correct) |
| `hc run <id> …` | **`granted`** |
| `hc exec -- sh -c 'id'` | **`granted`** |
| `hc send …` | **`granted`** |
| `hc server stop` | **`granted`** |

A `read` device pairs without the host's approval (`gateway.ts:1515`), so this is remote code execution for any
paired phone. The verbs `hc` knows in 0.1.21: `run ls get attach read kill rm label keep send keys interrupt wait put
exec file templates events server update machine connect schema`.

## Target

1. One table in `plugin/server/ssh.mjs`, next to `READ_METHODS`, re-exported like it:
   ```js
   /** What a remote device may run as `hc <verb>`, by scope (D5). Anything else is `ssh.denied`. */
   export const HC_ARGV = Object.freeze({
     read: new Set(["connect"]),
     act:  new Set(["connect", "run", "exec", "send", "kill", "file"]),
   });
   ```
   Before fixing the `act` row, grep the repo for every `hc <verb>` the project itself sends through `ssh.open`
   (`plugin/agents/`, `src/host/`, `experiments/`, `.agents/skills/herdr*/`, `herdview_v2/`); a verb the project
   uses under `act` goes on the list, nothing else does.
2. The check, before `ssh.granted`: `verb = parts[1]`; if `!HC_ARGV[scope].has(verb)` → the existing
   `ssh.denied` path with its existing reason string, plus a log line
   `ssh: <device>/<ch> denied: hc <verb> (<scope>)`. The `hc connect` row keeps `READ_METHODS` and the `act`
   method filter exactly as they are. The `tuiOnly` + `translateMobileCore` branch is untouched.
3. `hc` with no verb, `hc --help`, `hc` + unknown flag → denied (no verb on the list).
4. No wire change, no pairing change. The plugin ships in the npm package; the publisher's pin (0.16.6) is not
   involved.

## Words

- **Verb** — `parts[1]` of the command the device asked to open, the word after `hc`.
- **Allowlist** — the per-scope sets in `HC_ARGV`; widening `act` is adding a verb there, never removing the check.

## Files

- `plugin/server/ssh.mjs` — the table and the check (`:470-477`); `src/host/ssh.ts` re-exports it (`:3`).
- `test/ssh-argv-allowlist.test.ts` — new.

## Tests

`test/ssh-argv-allowlist.test.ts`, table-driven through the plugin's `ssh` handler the way `test/ssh.test.ts` drives
it (same `FAKE_HC` env, same spawn):

- rows from the fixture: `run`, `exec`, `send`, `server stop`, `update`, `machine add`, `rm`, `put` under `read` →
  `ssh.denied`, and the fake `hc` log shows no spawn;
- `exec`, `send` under `act` → `granted` (existing `act` tests stay green);
- `server stop`, `update`, `machine add` under `act` → `denied`;
- `hc connect` under `read` with `{"method":"server.stop"}` on stdin → not answered (the existing filter, asserted);
- `hc` alone, `hc --help` → `denied`.

## Acceptance

- [ ] Every row of the fixture replies `ssh.denied` under `read`.
- [ ] `npm test` green; `test/ssh.test.ts`, `test/ssh-ws.test.ts` unchanged in behaviour.
- [ ] The `act` row lists every verb the repo itself uses through `ssh.open`, and no other.
- [ ] Commit: `plugin: hc argv is an allowlist per scope — a read device runs only hc connect` (on `main` if the
      owner takes the hotfix, else on `gate-data-plane`).

## Comments
