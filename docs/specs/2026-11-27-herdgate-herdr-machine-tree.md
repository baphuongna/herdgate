# F6a: saved Herdr machines in Herdgate Web

Scope: the host on which `herdgate frontend` runs, plus all SSH machines saved by the same OS account in Herdr. The hierarchy follows Herdr TUI's endpoint sidebar (machine → workspace/worktree), with Herdgate Web's existing expandable agent rows enabled by default for new or unset device preferences. Use ordinary nested lists and disclosure buttons, not an incomplete ARIA tree widget. Existing workspace selection, worktree grouping, filters, permissions and device preferences remain. The narrow drawer uses the same tree.

## Catalog

- `GET /api/herdgate/machine-catalog` is served by the Herdgate supervisor after its existing Host, origin and login checks, with `Cache-Control: no-store`. Both authenticated roles see the same saved catalog; the usual default loopback policy applies. No new credentials or capabilities.
- Use the native, local `herdr machine list --json` command with fixed argv (no request may choose a binary, config path or target), the service user's HOME/XDG roots and a bounded runtime and output. Never invoke `machine status`, run SSH, start, attach, install or probe a remote machine. Validate the result; return only an opaque row ID, label and enabled bit, in Herdr order, including disabled rows. Never return a target, SSH options or session details. Share one in-flight read and briefly cache both successes and failures; don't show a stale listing as current after a failed read.
- The existing local machine still comes from `/api/machines`; saved rows are leaves marked **Not connected to web** or **Disabled in Herdr**. That is not a claim about their actual liveness. No remote registration or actions in Ovis and no replay of old Ovis/Gate lists. Display an unavailable state separately from an empty list. Refresh while the page is visible.

## Acceptance

- Use a real disposable Herdr catalog populated with enabled and disabled entries, plus malformed/unavailable input, no entries, and renames/removals. Verify proxy authentication and origin, view-only methods, no-store, bounded/shared reads, and no credential, address or session fields.
- In Chrome verify tree nesting, local fold/unfold, remote label/filter match, disabled marker, and no remote action/connection. Exercise both roles and the narrow drawer. Build the fork and verify the upstream lane stays unchanged in behavior. No production rollout or remote connection as part of F6a development.
- F6b: displaying remote workspace children/controlling them requires an explicit authorized transport, separate review and live consent. Gate's paired-room list is a separate data source and is not read in F6a.
