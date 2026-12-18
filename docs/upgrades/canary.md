# The canary on PoB's `beta`

The canary (amendment 17 §21, D-544, C-75) runs the pin upgrade's checks on PoB's `beta` branch, the pre-release that
PoB's maintainers push each week, so a release's work is listed before the release lands. It is
`scripts/pob-canary.mjs`, a read-only entry point beside the upgrade script: the upgrade itself still takes tagged
releases only (D-508).

## What it runs

```
node scripts/pob-canary.mjs [<ref>] [--repo <https://github.com/...>] [--tests <contract test file>]... [--lock <path>]
```

`<ref>` is a branch or a tag of the pin's repository, `beta` by default.
- `--tests` narrows the contract run to some of `tests/integration/contract*.test.ts`. No other test is taken, since
  another test may write the pin's export folder from the clone.
- `--lock` names another lock file, for the tests only.

Six checks run, each a section of the report:

| Check | What it compares | A finding |
|---|---|---|
| `clone` | `vendor/` is the pin; the ref's sparse clone; its `manifest.xml` version; `HeadlessWrapper.lua` and `_SimpleGraphic.def.lua` against the pin's sha1s (K-27) | `headlessFile`: one of the two changed, so the engine's pin check refuses the tree |
| `export` | both trees' PoB data exports, their shape checks, the profiles' diff, the vocabulary and the renames (as the upgrade's `export` step) | `exportCheck`, `exportSection`, `exportFields`, `vocabulary`, `rename`, `renameReworked`, `jewelSockets` |
| `probe` | the symbol probe and the shape probes on both trees (D-533); PoB's stderr lines per phase | `symbol`, `shape`, `stderrJump` |
| `fingerprints` | the bridge patches', the mirrors' and `pin-compat.lua`'s fingerprints on the clone; the PoB files the bridge mirrors | `fingerprint`, `mirrorFingerprint`, `compatFingerprint`, `reread` |
| `compat` | the compatibility check, the pin against the clone, by fixture and loadout (D-535) | `compat` |
| `contract` | the contract tests (D-534), Jest on the clone with its own export | `contractTest`, `contractSuite` |

The re-saves and the ignored-attribute list (the upgrade's `dialect` step) aren't run: the re-saves are written
beside the pin's export, in `vendor/`.

## Where it works, and what it never touches

Its folder is the server's state folder's `canary/`: `~/.local/state/ideal-umbrella/canary/`, on Windows
`%USERPROFILE%\.local\state\ideal-umbrella\canary\`, or `$XDG_STATE_HOME/ideal-umbrella/canary/` when that is set. It
holds the clone (`pob/`), both exports (`export-pin/`, `export/`), each check's output and the report. It refuses a
folder inside the checkout.

It never writes `vendor/`, `pob-pin.json` or any file in the checkout. Every child runs from a temporary folder, with
`spawnServer`'s safe environment: the trade cookie removed, trade and poe.ninja off, temporary builds, state and guides
folders (`TEMP` and `TMP` too, on Windows), the clone's git included. The one exception to the temporary cwd is the
probe, which PoB's module loading needs to run in the tree's `src/`. The folder is always absolute: a relative
`XDG_STATE_HOME` is resolved where the canary starts. Its Jest run
reads and writes the clone's export through `POB_EXPORT_DIR`, never `vendor/.pob-export`. It takes the gate lock, so it
refuses while a gate, an upgrade or the corpus runs, and fetches only from GitHub, read-only, with no cookie.

## The report

`canary/report.json` (Appendix A.9): `{ ref, repo, commit, version, ranAt, pin, elapsedMs, checks }`, each check
`{ status, items, summary, elapsedMs, error? }`, `status` one of `ok`, `findings`, `failed` and `skipped`. Each item
carries `firstSeen`, the run that first reported it on that ref, kept in `canary/first-seen.json` across runs. A run whose
checks failed, or a one-off run on another ref, loses no date. A finding's identity leaves out the text that moves with our
own files: a test failure's message, and a mirror's cited lines. `canary/report.md` is the same for a reader: the
checks' table, then every finding, newest first. Each run overwrites both report files, a one-off run on another ref
included. The weekly run puts `beta`'s back.

The findings are a pre-triaged work list, not code on `main`. Code lands when a change ships in a release, or on the
user's say-so. A coordinator session reads `report.md` when it is newer than the last upgrade record, and the release
day's first step reads it (`CLAUDE.md`).

Exit 0 when every check ran, with findings or none; 1 when a check failed (the report says which and why); 2 a usage
error, a folder inside the checkout, or the gate lock held, with nothing written.

## The weekly task (HG-43)

The host is a Windows scheduled task on this machine, which the user creates (HG-43, approval choice E): weekly, after
PoB's Tuesday push of `beta`. Its action is `scripts\pob-canary-task.cmd`. That script runs the canary from the checkout
with the Windows toolchain in `tools\` and writes its output to `%USERPROFILE%\.local\state\ideal-umbrella\canary-task.log`.
It needs no build.

To create the task, run this in a terminal as yourself (not as administrator):

```
schtasks /Create /TN "ideal-umbrella canary" /SC WEEKLY /D WED /ST 06:00 /TR "E:\Code\ideal-umbrella\scripts\pob-canary-task.cmd"
```

- It runs on Wednesdays at 06:00, only while you are logged on, as you.
- In Task Scheduler's Settings tab you can tick "Run task as soon as possible after a scheduled start is missed", so a
  week the machine was off still gets its run.
- A run takes about three minutes and fetches about 5 MiB from GitHub.
- A run that meets a gate holding the lock exits 2 and does nothing until the next week; its log says so.
- `schtasks /Run /TN "ideal-umbrella canary"` runs it once now. `schtasks /Delete /TN "ideal-umbrella canary"` removes it.

Elsewhere, a weekly cron line does the same from the checkout: `node scripts/pob-canary.mjs`.

## Runs

The first scheduled run's report is read and recorded here (WU-196, AC-W199).

- **2026-12-18, by hand, through `pob-canary-task.cmd` (WU-195's check, before the task):** `beta` at `de13c028ede2`, version
  0.26.0, its `src/` the same as v0.26.0's: `beta` hasn't moved since the release. Every check ok, no finding, 126 s
  (the contract tests 84 s, 137 passed).
