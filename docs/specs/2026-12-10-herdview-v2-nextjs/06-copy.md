# 06 — Copy, language, and the 135 words that survive

English is the source language and stays the default (Q5, D19). Vietnamese is a translation of it.

The interesting question is not which language ships first. It is: **of 2 112 keys, which ones are
still true when the UI is rebuilt from scratch?**

## 1. The dictionary today

`src/lib/i18n.ts` — 2 339 lines, 2 112 keys in one flat `EN` object (`:20`), English source.
`src/lib/i18n.vi.ts` — 2 191 lines, 2 112 keys, lazily imported chunk.

The mechanism is good and is kept verbatim (D5): `translate(lang, key, vars)` with `{name}`
interpolation (`:2245`), lazy Vietnamese chunk via `loadLang` (`:2261`), `useSyncExternalStore`
subscription (`:2304`), `Record<MessageKey, string>` satisfied in the VI file so a new key cannot
ship half-translated. English is always in memory; Vietnamese lands and re-renders; a missing
translation falls back to English, never to a key.

Two things about the mechanism are load-bearing for v2:

- **`MessageKey` is derived from the object.** `keyof typeof EN` (`:2236`). So deleting a key is a
  compile error everywhere it is still read — the dictionary is its own safety net.
- **Families are typed too.** `` t(`agents5.phase.${p}`) `` works because `p` is a union whose
  members are keys. Adding a phase without adding its key does not compile.

## 2. What actually survives: 135 keys

**[M]** Reachability, resolving string literals *and* template families against the declared set:

```
declared                                                          2 112
├─ reachable from src/lib/** (survives)                             135   ← carried verbatim
│   ├─ via a literal key in code                                    110
│   └─ via a template family (e.g. `agents5.phase.${p}`)             25
├─ reachable only from src/components/** (dies)                   1 809
├─ reachable only from App.tsx / main.tsx (dies)                     56
└─ reachable from nothing at all                                    168
```

(1 828 reachable from components, of which 19 are also read by `src/lib`. Numbers overlap by design;
the decision uses the union.)

### The 135 are the logic's words, not the UI's

They are what `src/lib` *produces*, and a new UI cannot invent them, because a new UI does not
decide what a pane outcome is called — the state machine does:

| Prefix | Keys | What they name |
|---|---|---|
| `kb.…` | 30 | keybinding action labels — `client/shortcuts.ts`, `key-bindings.ts` |
| `agents5.…` | 25 | agent phase, outcome, verdict, attention — `protocol/subagents.ts` |
| `ux.…` | 19 | evidence/verify states the core computes |
| `set4.…` | 13 | settings section names the settings index returns — `client/back-layers.ts` |
| `pane.…` | 10 | pane lane words — `client/pane-lane.ts` |
| `tab.…`, `notice.…`, `herdr.…`, `error.…`, `view.…`, `section.…`, `install.…`, `away.…` | 5+5+5+5+4+3+3+3 | status, notices, notices from herdr, error classes |
| `nav.…`, `kit.…`, `insights.…`, `composer.…`, `agents4.…` | 1 each | singles |

Sample, verbatim from `src/lib/i18n.ts`:

```
agents5.attention.blocked_too_long   Blocked for a long time
agents5.outcome.awaiting             Awaiting receipt
agents5.outcome.delivered            Delivered
agents5.outcome.verified             Verified
agents5.phase.dispatching            Sending the brief
agents5.verdict.need_evidence        Need evidence
pane.lane.waiting                    Waiting
error.timeout                        The host did not answer in time
```

The full list is derivable — the derivation is the point, so it is a script, not a file
(`scripts/alive-keys.mjs`, ticket 05 §3).

## 3. The other ~1 800

They go with the UI (D22). Three honesty notes:

1. **Nobody is deleting translations out of laziness.** They are the words of 187 components that
   will not exist. Keeping them turns the dictionary into a graveyard that the next screen quietly
   borrows from instead of writing a sentence.
2. **Reuse is allowed where meaning survives.** A new screen that means "Connection" reuses
   `connection` if that key exists and says the same thing. What is forbidden (D20) is designing a
   screen by walking the old dictionary — that is how a rebuilt UI ends up sounding like the old one.
3. **The deletion is measured, not assumed.** Ticket 12 re-runs the reachability script after the
   last screen lands and requires the dead set to be empty. Leftovers are keys added for a screen
   that later changed.

## 4. What "new copy" means in practice

Per screen, ticket by ticket:

1. list the jobs from `05-screens.md`
2. write the words for those jobs, in English, from the job — not from the old screen
3. for each string, check: does a key already say this? The 135 first, then any key an earlier
   screen already uses. An old key outside those is reused only if its meaning survives unchanged
   (D20), and the screen's commit names it — the copy carries all 2 112 until ticket 12's sweep
4. anything else is a new key, added to `i18n.ts` **and** `i18n.vi.ts` **in the same commit** —
   `Record<MessageKey, string>` will not compile otherwise, which is the rule enforcing itself
5. nothing ships with an English string typed inline in a `.tsx`

One exception, stated explicitly: `src/lib` has three developer-facing notes hard-coded
(`MODEL_NOTE`, `NO_TRANSCRIPT`, `ATTACH_NOTE` in `client/s7-agents.ts`, `s7-attach.ts`). They are
technical text about the host, not UI copy, and they keep their Vietnamese as written. Changing them
would be editing a surviving module for cosmetics.

## 5. Vietnamese

- Untranslated is not allowed to be silent: `Record<MessageKey, string>` in `i18n.vi.ts` makes a
  missing translation a type error. Keep that property.
- The 135 carried keys keep their existing Vietnamese strings **character for character**. They were
  reviewed by a human; retyping them is how a tone change sneaks in.
- New keys get Vietnamese written by the person who wrote the English, in the same commit. Not
  deferred — a deferred translation is an English string in a Vietnamese UI.
- No machine translation, ever. The old VI file has hand-written tone; matching it badly is worse than
  leaving a key out.

## 6. `lang-boot`

40 lines, unchanged in its decision, generated as `public/lang-boot.js` after the build (D19). It
reads the stored language preference and the browser tag, and if Vietnamese is wanted it preloads the
hashed `i18n.vi` chunk — whose URL `postbuild-lang-boot.mjs` wrote into it — before the entry runs.
English asks for nothing and costs nothing.

It is loaded from the root layout's `<head>`, still `'self'`, still not inline (O6 decides whether
through `next/script` or a plain tag). The CSP measurement in ticket 01 covers this file too: if the policy
rejects anything Next injects, `lang-boot` is where the difference shows up first.

## 7. Numbers to hold

| | Now | After |
|---|---|---|
| Keys declared | 2 112 | 2 112 at the copy (D5); after ticket 12's sweep, the 135 plus the keys the 105 jobs read |
| Vietnamese keys | 2 112 | equal to English, enforced by type |
| Keys read by `src/lib` | 135 | **135, verbatim, unchanged** |
| Keys that exist for nothing | 168 | **0**, enforced by a script |
| Inline English strings in `.tsx` | (old UI had many) | **0** |
| Parity test | `i18n-lazy.test.ts` | same test, new size |
