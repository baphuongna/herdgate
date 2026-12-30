# Historical tests — not the local release suite

These tests describe the remote stack and the old packaging contract at `44dc1c7e`.
They are kept as reference, not as evidence for the current CLI. To reproduce the old
suite, use that revision and its matching lockfiles in a separate checkout.

Tests for active features belong in `test/*.test.ts`. The root test command and
release proof discover those files automatically. Tests for local Git reads, child
environment filtering, and agent dispatch remain there even though the related remote
integration scenarios are archived here.
