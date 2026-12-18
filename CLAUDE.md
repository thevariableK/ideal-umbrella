# ideal-umbrella: notes for Claude Code sessions

An MCP server (TypeScript, SDK 1.20.2, stdio) over a headless Path of Building 2 engine: `luajit` runs
the pinned PathOfBuilding-PoE2 checkout in `vendor/` through our Lua bridge in `pob-api/`. The README
covers setup, registration and configuration. The binding design is the project spine, `docs/spec/README.md`:
contracts, decisions, test strategy and the state of the project, with an index of the slice specs in
`docs/stabilization/spec/` and `docs/build-guide/spec/`.

## Setting up a checkout or worktree

```bash
mise trust && pnpm install --frozen-lockfile && mise run pob:fetch
```

- **`mise trust` first.** Every `mise` command in an untrusted checkout fails with exit code 1.
- In a new git worktree, also run `git config --worktree commit.gpgsign false` if commit signing would
  prompt (a signing prompt hangs a headless session).
- `mise run setup` is the first-time equivalent (install, build, fetch the pin).

**On native Windows (this checkout, `E:\Code\ideal-umbrella`)** there is no mise. The toolchain lives in the
ignored `tools\` folder: Node 24 in `tools\node` (on the user `PATH`), pnpm through corepack with
`COREPACK_HOME=tools\corepack`, pnpm's store in `tools\pnpm-store`, and LuaJIT built from source into
`tools\luajit` (Jest's setup puts it on `PATH`). First-time setup is `pnpm run setup:windows`; after it,
`pnpm run smoke` checks the server against the Grenadator build. `pnpm run luajit:build` rebuilds LuaJIT and needs the
Visual Studio C++ build tools.

## The gate

```bash
mise run test; echo "test rc=$?"
pnpm build; echo "build rc=$?"
```

Both must exit 0. `mise run test` fetches the pin if needed, builds, and runs the full Jest suite. On native Windows
the gate is `pnpm run pob:fetch; pnpm build; pnpm run gate`, each exiting 0 (D-528). `pnpm run gate` runs the full
Jest suite and then the timing NFR tests, as `mise run test` does, and passes when every failure is in
`tests/fixtures/windows-baseline.json`, the tests that fail on Windows for the platform's reasons
(`scripts/gate-compare.mjs`). It prints each new failure, and each baseline entry that now passes: remove that entry in
the same commit. Fixing the baseline's failures themselves is a separate decision, not part of the gate.

**The gate lock.** `pnpm run gate`, `scripts/pin-upgrade.mjs`, the corpus and the canary take
one lock per machine, `%LOCALAPPDATA%\ideal-umbrella\gate.lock` (`~/.local/state/ideal-umbrella/gate.lock` elsewhere),
outside every checkout (`scripts/gate-lock.mjs`). A second gate from any checkout or worktree is refused, naming the holder's process
and folder; wait for it rather than deleting the lock. A lock whose process is dead is replaced. The holder's children
inherit it through `IDEAL_UMBRELLA_GATE_LOCK`, so a gate run inside an upgrade proceeds.

**The corpus** (D-527): what every tool and four scripts answer over the fixtures, recorded on the pin in
`tests/fixtures/corpus/<tool or script>/<n>.json`. `node scripts/corpus.mjs capture` records it, `node scripts/corpus.mjs diff`
runs it again and prints each call whose reply differs (exit 0 when none does, but a difference it labels PG-116). It
is its own Jest project, `jest.corpus.config.cjs` (`tests/corpus/*.corpus.ts`), outside the default run, so neither the
gate nor `pnpm test` runs it; both commands take the gate lock and need the engine, and run like the gate: in the
background, one at a time (about 10 minutes). Its normalization rules are `scripts/corpus-normalize.mjs`, each named
(`pob-table-order` among them: LuaJIT seeds its string hash per process, so PoB's `pairs` loops write in another order
each run); a figure that moves is a finding, never a new rule.

**The canary** (D-544, C-75): `node scripts/pob-canary.mjs [<ref>]` runs the upgrade's checks on PoB's `beta` (or another
branch or tag): the ref's clone, its export and the diffs, the symbol and shape probes, the fingerprints, the
compatibility check and the contract tests. It works in the server's state folder, `~/.local/state/ideal-umbrella/canary/`
(`$XDG_STATE_HOME/ideal-umbrella/canary/` when that is set; on Windows `%USERPROFILE%\.local\state\...`), never in `vendor/`,
`pob-pin.json` or the checkout; it takes the gate lock and fetches only from GitHub. A weekly Windows scheduled task the user
creates runs it (HG-43, WU-196). Its report, `canary/report.md` (and `report.json`), lists its findings newest first: a
coordinator session reads it when it is newer than the last upgrade record (`docs/upgrades/`) and tells the user what
it lists. The findings are a work list: code lands when a change ships in a release, or on the user's say-so.

## Cautions

- **No pipes in mise tasks.** mise's task shell is `sh -c -o errexit` without pipefail, so a failing
  command before a `|` doesn't fail the task. Keep `mise.toml` tasks pipe-free, and let exit codes
  propagate.
- **Tests never touch the network or the real builds folder (D-34).** Jest's setup makes global `fetch`
  throw, scrubs `POESESSID`/`POE_SESSION_ID`, and points `POB_DIRECTORY` and `XDG_STATE_HOME` at temp
  dirs. HTTP in tests goes through `fixtureFetch` and the committed fixtures in `tests/fixtures/`. No
  test makes requests to pathofexile.com or poe.ninja, and no agent contacts pathofexile.com or sends a
  request that carries a cookie or personal data without the user's approval: the rate limits are shared
  with the user's IP and account. In development, agents may query poe.ninja's documented economy endpoints
  politely: serial requests, a back-off on HTTP 429, and nothing fetched twice that a cache could hold. Its
  builds, profiles and character API is closed to third parties by poe.ninja's terms, so no agent or tool
  uses it (build-guide D-297, D-335). Requests to poe2db.tw need no approval either, at the league digest's pace:
  serial, at least 3 s apart, no cookie, one retry after 60 s on a 429 or 5xx, nothing fetched twice (D-400, D-497).
- **Trade searches go one client at a time, slowly.** With the user's approval, only one agent at a time
  sends trade requests, through the session's ideal-umbrella server. An agent that starts its own server keeps trade
  off, as `spawnServer` does. Tell the user before a pricing run starts, because their browser shares the
  limit. The server paces trade searches itself: at least 45 s between one search's start and the next, and
  at most 7 in any 5 minutes, waiting inside the tool call (D-461). So make one trade call at a time; calls
  in parallel queue past the 60 s wait cap and come back `would_wait`. Ad-hoc pricing (studies, probes) makes
  at most 30 searches without asking. On the first 429, `rate_limited` or `locked_out`, stop, report when the
  lockout ends, and don't retry before then.
- **The session's ideal-umbrella server runs the code built when it started.** After a rebuild, reconnect it with `/mcp`
  before relying on new tool behaviour.
- **Spawned test servers use `spawnServer`** (`tests/helpers/spawnServer.ts`). It gives the child an
  explicit safe env: trade and poe.ninja disabled, trade requests pointed at a dead address, temp
  folders. In-process tests use `startTestServer` (`tests/helpers/server.ts`).
- **Never read or print `.env`.** It holds the user's trade session cookie. Don't cat, grep, source or
  copy it, and never set `POESESSID` yourself.
- **Engine tests fail without the engine; `POB_SKIP_ENGINE=1` skips them.** They need `luajit` (from
  mise) and the pinned `vendor/` checkout, so run them through `mise run test`. They are registered with
  `engineDescribe` (`tests/helpers/engine.ts`). The PoB data export's tests (D-529) need the same: Jest's setup
  regenerates the export (`scripts/pob-export.mjs`, into the ignored `vendor/.pob-export/`) when it is stale, and they
  are registered with `exportDescribe` (`tests/helpers/export.ts`), so `POB_SKIP_ENGINE=1` skips them too.
- **Run probes from a temp cwd, never the repo root.** Anything that starts the server or the engine by
  hand runs from `mktemp -d`, with `POB_DIRECTORY` and `XDG_STATE_HOME` pointed at temp dirs.
- **The user's builds folder is off limits.** On this machine it is `.userdata\Builds` in this checkout (ignored by
  git), the registered server's `POB_DIRECTORY`, with its guides in `.userdata\Guides`; on WSL it was on the Windows drive (`/mnt/c/...`). Only the user works against
  it.
- **Only the session starts the engine.** Tool code reaches the engine through the engine session
  (`src/engine/session.ts`), which holds one lock per tool call, restores a snapshot after a crash and
  checks the loaded file for changes on disk.
- **Every write into the builds folder goes through `buildFileWriter`** (`src/services/buildFileWriter.ts`):
  backup first, canonical on-disk name, refused over a file that changed on disk.
- **The spine never falls behind an approved amendment.** The approval commit puts an approved amendment's rows
  (decisions, contracts, gates, milestone, work units, risks) into `docs/spec/README.md` with status approved, and its
  status line reads "Folded through amendment <n> (approved; as built through <n−1>)"; the last unit of the build
  marks the rows as built and drops the parenthesis. An amendment built in two milestones adds a middle step: the first
  milestone's docs unit marks that milestone's rows built, and the line reads "(approved; as built through <n−1> and
  amendment <n>'s M-<m>)". An amendment built in more than two milestones lists each one built: "(approved; as built
  through <n−1> and amendment <n>'s M-<a>, M-<b> and M-<c>)"; a milestone a gate declines is listed "M-<m> declined",
  one waiting on an open user decision "M-<m> deferred (HG-<k> open)", both counting as done. While a later amendment
  is approved and this one is still open, the line names the later one and keeps this one's list: "Folded through
  amendment <n+1> (approved; as built through <n−1> and amendment <n>'s M-<a>)" (amendment 17 Appendix A.10). An
  upgrade is an upgrade record: a `U-<tag>` row in the spine's §1.7, status open, done or not merged (shake-down), and
  `docs/upgrades/<tag>.md`. `tests/static/specSpine.test.ts` fails when the spine falls behind.

## Code conventions

- ESM TypeScript with Node16 resolution: relative imports end in `.js`, and `import type` is used for
  types. Jest compiles `src/` as CommonJS, so `src/` has **no `import.meta`, `__dirname` or top-level
  `await`**.
- A tool is a JSON-Schema literal in `src/server/toolSchemas.ts`, a `TOOL_META` entry in
  `src/server/toolMeta.ts`, a `case` in `src/server/toolRouter.ts`, and a `handle<Name>` in
  `src/handlers/`, wrapped with `wrapHandler`. Handlers fail by throwing; the router turns that into an
  `isError` result.
- **stdout belongs to MCP.** Log only to stderr, as `console.error('[Component] ...')`.
- Only `src/index.ts` reads `process.env`. Everything else gets the env through the server deps.
- Lua in `pob-api/` uses two-space indentation and `local M = {} ... return M`. PoB2's own files in
  `vendor/` are never modified.
- After changing a tool's name, group or description, run `pnpm build && pnpm docs:tools --write` to
  regenerate the README tool table; `tests/static/readme.test.ts` fails until it matches.
- Maintained text cites PoB by anchor, never by line (D-532, C-70): `` `pob:<file>#<anchor>`[:<line>] ``, the anchor a
  function, a data key or a quoted fragment (`scripts/pob-anchors.mjs` states the rules; `scripts/pob-anchors.json` lists
  the maintained and the history files). Tests reach PoB's lines through `pobAnchor`/`citedIn`
  (`tests/helpers/pobAnchor.ts`), never a literal line number.
- `tests/fixtures/tool-hygiene-allowlist.json` and `tests/static/poe1-cruft-waivers.json` are empty
  and stay empty: fix the tool or the text instead of adding an entry.

## Upgrading the PoB2 pin

The pin is `pob-pin.json` (`repo`, `tag`, `commit`, `version`, `headlessWrapperSha1`, `simpleGraphicDefSha1`). Upgrading it is
a user decision each time (HG-11), because the golden values move. An upgrade needs an amendment only for a new design
question; otherwise it runs by this standing procedure (D-536) on a branch, `upgrade/<tag>`, and is recorded as an
upgrade record: a `U-<tag>` row in the spine's §1.7 and `docs/upgrades/<tag>.md` (its form: `docs/upgrades/README.md`),
which ends with the elapsed time from the tag to `main`.

**On the day a release lands:** the coordinator reads the canary's latest report when there is one (D-544), tells the
user what the release holds and what the canary already listed, and on the user's HG-11 commits the record's
predictions, then runs the upgrade script first: `node scripts/pin-upgrade.mjs <tag>` (D-508, D-537), a tagged release
`v<n>.<n>.<n>` only, never a branch or a commit. It does the mechanical part of the steps below, commits nothing, and
writes the list of what needs judgment to `vendor/.pin-upgrade/<tag>/pin-upgrade-report.json`, a section per step with
its elapsed time. It takes the gate lock and runs the full gate, so run it like one: in the background, one at a time,
at `nice -n 19`. On native Windows it reads the gate's failures against the Windows baseline, so only the failures
outside it are judgment.

**The kinds of work, and their gates:**
- **Mechanical, by the script:** the PoB data export on both trees and its diff, the game data's and the vocabulary's
  (each name we consume that is gone, with where we use it; each gem renamed, matched by game id, and each base renamed,
  from PoB's own rename map, listed as a rename); the symbol and shape probes, with PoB's stderr lines per phase on both
  trees (a jump is judgment: v0.26.0's debug print flooded the gate); the fingerprints; the compatibility check, the
  re-saves and the ignored-attribute list; the anchors re-rendered; the digests re-flagged; the gate, last; a patch's
  retirement when its "bug still present" case fails. Each is reported; its judgment items are the rest.
- **By agents, reviewed by the coordinator:** the triage of the gate's failures by cluster; the rule-changer candidates
  and their rewrite (step 7), so the gate passes on the new tree; the anchors that no longer resolve; the fixtures
  refreshed onto a new tree; each changed fingerprint re-checked against its PoB diff (step 8); the vocabulary migrated
  through PoB's rename maps. The merge waits for all of it.
- **Gated by the user, by id:** HG-11 (the pin, the user's words in the record); HG-12 (tool contracts: each contract
  change an upgrade makes is listed and granted in its record before it reaches `main`); HG-40 (the golden figures:
  before `tests/integration/golden.test.ts`'s changed values reach `main`, the user accepts the table of moved figures,
  each traced to the PoB code or data that moved it; a figure traced to a PoB bug is patched first under D-509, or
  accepted as a named exception with a PG entry); HG-8 (signing onto `main`); HG-10 (dependencies); C-53 (a new
  vocabulary family); and any game fact. Stop at each and report; the record holds each answer.

The steps (spike S-2, `docs/stabilization/spikes/S-2-pin-v0.23.1.md`), each with what the script does and what is
left:

1. Update `pob-pin.json` to the new tag and commit, its `manifest.xml` version, and the CRLF-normalized
   sha1s of `src/HeadlessWrapper.lua` and of `src/_SimpleGraphic.def.lua`, the stubs it loads (K-27; neither is in the
   manifest). The script writes them, and the pin's values in `tests/unit/pobPin.test.ts`
   and `tests/integration/protocol.lua.test.ts`.
2. Run `mise run pob:fetch`. The script does, after staging the new tree with `scripts/fetch-pob.sh <tag> <commit>
   <dest>`.
3. Re-run the PoB internals probe and the golden tests (`mise run test`). The golden build's recorded
   stats must equal the engine's. The script runs the probe (`scripts/pob-internals.lua`, its list
   `scripts/pob-internals.symbols.json`) on both trees and lists each symbol missing or changed and each shape probe
   (D-533: the bases' keys, the config options we write, the rune fields, the upvalue reads, `FinishQuery`'s callback)
   that fails on the new tree, then the gate, listing each golden figure that moved, old and new, and every other
   failure. Beside them it runs (D-537) the PoB data export on both trees, with its shape checks and the profiles'
   diff (`data/pob/export-profile.json`, written for the new pin: its diff is what gets committed), each consumed name
   that is gone listed with where we use it; the compatibility check,
   `node scripts/pin-compat.mjs check --old <old tree> --new <new tree>`, each difference by fixture and loadout; and,
   on the new pin, the re-saves and the ignored-attribute list (`data/pob/ignored-attributes.json`, written for the new
   pin), whose difference from the old pin's is judgment (D-535).
4. Update the recorded values where the new release legitimately changed them, and re-check the bridge's
   `construct()` helper and `pob-api/API/Trade.lua` against the new release. Left to judgment: the report names
   `scripts/check-construct.lua` and `Trade.lua`'s lines when a PoB file they mirror changed, and the tree version
   when the new export's newest tree (the last of its meta's `treeVersionList`) isn't the pin's. The script re-renders
   the PoB citations (D-532), `node scripts/pob-anchors.mjs render --write` then `check`, and lists each anchor that
   no longer resolves, or resolves twice: re-anchor it by hand against the new code.
5. Re-check the skills-tab refresh in `BuildOps.get_main_output` (`pob-api/API/BuildOps.lua`): it calls
   `skillsTab:UpdateGlobalGemCountAssignments()` so PoB's skill-slot warning fires headless (D-428). If the
   new release renames that method, the guard skips it silently and the warning stops; the engine test
   `tests/integration/skillSlots.test.ts` then fails. The script lists the method when it is gone, and PoB's warning
   when its text is; the skill-slot tests find the warning's line by its text.
6. Re-check the bridge's parse fixes, `pob-api/API/ParseFixes.lua` (D-492), and its function patches,
   `pob-api/API/Patches.lua` (D-509). Each entry corrects a PoB bug (PG-103: Crystalline Phylactery) and names its
   retirement test, whose "bug still present" case fails once the new release fixes the bug (PG-103's is in
   `tests/integration/parseFixes.test.ts`). The script retires an entry only when that case fails on its assertion and
   nothing else in its test file fails: it removes the entry and that case and re-runs the failed suites. Any other outcome of a retirement test (an error, a
   hook that throws, a skipped case) is judgment, and so is the rest of a retired entry (its `pob-gaps.md` entry, its
   test file's other cases).
7. Rebuild the rule-changer index, `data/rules/` (D-401), and re-check the league digests (D-400). The data builders
   are game knowledge's, in `skills/game-knowledge/scripts/`. List the new pin's candidates with
   `mise exec -- node skills/game-knowledge/scripts/rules-index.mjs candidates --json`, have agents rewrite the
   entries that changed (amendment 8 §3), then run `node skills/game-knowledge/scripts/rules-index.mjs check` and
   `join --write`. Run `node skills/game-knowledge/scripts/league-digest.mjs --reflag <slug>` on each digest in
   `data/league/`. The script writes the candidates, lists the entries that differ from the old pin's, and re-flags
   each digest (written only when a flag or the pin's label changes), before the gate runs; the rewrite and the join are
   left.
8. Re-check the bridge patches' fingerprints (D-509): each entry of both patch modules records the sha1 of the PoB
   code it relies on, checked by `tests/static/patchFingerprints.test.ts` through `scripts/patch-fingerprints.mjs`.
   The script lists each one that changed on the new tree. A changed fingerprint means re-check the patch against the
   new code and then update its `sha1`, never retire it on that alone. Also re-check `invalid_options` in
   `pob-api/API/Compile.lua`: a read plan's configuration callout reads PoB's option gate in `Classes/ConfigTab.lua`
   through `debug.getupvalue` (D-519). If a release renames that upvalue, the callout reports nothing, and
   `tests/integration/compileReadPlan.test.ts` fails. The same check covers `scripts/pob-mirrors.json` (D-533): our 23
   mirrors of PoB code or constants (Lua and TypeScript), both upvalue reads and the `calcs.deflectChance` override, each
   with fingerprints in the same form (`tests/static/pobMirrors.test.ts`); a changed one means re-check our copy against
   PoB's diff, with a reading in the upgrade record, then update its `sha1`, never only update it. The ratchet,
   `scripts/pob-reads.mjs` over `tests/fixtures/pob-reads.json` (`tests/static/pobReads.test.ts`), counts each bridge
   module's PoB global and `_G` reads: a fall is lowered with `--write`, a rise needs a reason entry in the same commit,
   and the upgrade record lists its port's rises. `--write` keeps the file's `pin` label: set it to the new pin by
   hand.

**League launch.** Commit the new league's digest before or at its launch: the readers take only running leagues, so
an early digest waits for its start (D-507). Re-run the digest script when poe2db's dates move; it rewrites the other
digests' `League:` sentences too. Correct `data/economy/prices.json`'s league name and dates (D-514). Each under the
rules above: poe2db at the digest's pace, anything else with the user's approval.

## Where things are

- `docs/spec/README.md`: the project spine, the single source of truth for what crosses slices and for the
  project's state. The two spines it replaced, `docs/stabilization/spec/README.md` and
  `docs/build-guide/spec/README.md`, are kept as history.
- `docs/stabilization/grounding/`: fact sheets on the code, PoB2's Lua internals, MCP and the tooling.
- The repository is also the Claude Code plugin `ideal-umbrella` (amendment 15, D-499): its manifests in `.claude-plugin/`,
  the build-guide skill in `skills/build-guide/` (run as `/ideal-umbrella:build-guide`), the pieces `skills/compile/`,
  `skills/pricing/` and `skills/writer/` (`/ideal-umbrella:compile`, `/ideal-umbrella:pricing`, `/ideal-umbrella:writer`, amendment 16), game
  knowledge's references and data builders in `skills/game-knowledge/`, the four agent types in `agents/`
  (`ideal-umbrella:build-guide-coordinator` and the rest), the run scripts' commands in `bin/` (`ideal-umbrella-check-run`,
  `ideal-umbrella-run-log`, `ideal-umbrella-render-audit`, `ideal-umbrella-render-notes`, `ideal-umbrella-league-digest`) and the compaction reminder's hook
  in `hooks/hooks.json`. Skill and agent text names plugin
  files from the plugin root (D-500).
- `scripts/fresh-clone-check.sh`: clones HEAD into a temp dir, runs `mise run setup`, and checks the
  result as a server, with no trade or poe.ninja requests.
