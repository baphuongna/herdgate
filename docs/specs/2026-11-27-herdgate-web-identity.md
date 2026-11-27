# Herdgate Web: product identity and current machine

The Ovis fork is the Herdgate web client, not a separate Ovis installation. The fork build defaults to **Herdgate** in the shell, browser tab, visible app wordmark and installed web-app metadata. Reuse the existing Herdgate Gate icons, not the upstream sheep or an external image URL. Show Ovis as the upstream project in About and retain all licenses and notices. Do not rename paths, environment variables, protocol identifiers, CSS/storage keys, PWA identity (`id`, `scope`, `start_url`) or service-worker handshake fields. The pristine Ovis lane stays Ovis. Existing installs need no deliberate unregister/reinstall; when a platform refreshes an already installed label is platform-dependent.

The sidebar shows the existing machine header even when the fork has only one `local` machine. It uses the name from the current authenticated roster, retains per-role workspace permissions, and does not infer that a local session authorizes any other machine. The identity and roster layout follow Herdgate's existing Gate PWA (app brand and Machines are separate; `src/web/index.html`), not a new pairing flow. No account, pairing or enrollment feature is restored.

## Acceptance and boundaries

- Build and verify the fork, patched upstream lane and pristine reference with the offline pinned toolchain. Verify shell and PWA names, same-origin icon assets, unchanged PWA identity and upstream attribution.
- In real Chrome on disposable Herdr, verify the dynamic browser title, visible wordmark and a single machine header with accessible fold/unfold and workspaces. The same new-workspace control is enabled for `drive` and disabled for `watch`; also check a phone-width drawer (not a real phone). Keep the service-worker upgrade and no-retired-route checks.
- No restart, access change or live pane mutation is required to develop this. The current Cloudflare path is unchanged; branding does not alter interaction latency.

## Follow-up: remote machines

Gate's Machines page lists paired **rooms/hosts**, not the individual browser/SSH devices in `/v1/devices`. The local Ovis roster must not read or proxy a Gate admin/account token from the browser. A separate F6 spec must bind any remote host to an explicitly authorized Herdgate identity and role, preserve revocation and distinguish publisher liveness from device presence. Begin with a read-only roster and verify cross-account isolation and stale/offline state before considering remote control; do not restore Ovis SSH enrollment or cloud relay for it.
