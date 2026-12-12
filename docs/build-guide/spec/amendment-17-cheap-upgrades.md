# Amendment 17: cheap PoB2 upgrades, and the 1.0 pin

**Status: DRAFT, revision 0, 2026-12-12.** Not reviewed and not approved. §31 lists the choices for the user and the
drafter's proceed-ons; §32 says how a review could run before approval.

This amendment turns the accepted design `docs/design/2026-12-12-pob-upgrades.md` (cited [design]) into decisions, work
units and criteria. Its aim is the user's: "PoB updates for every season, about every 3 months, we need to be able to
quickly bring in those changes." It reaches the 1.0 pin, PoB2 v0.25.0, on the way: as the second port of a shake-down
that measures the new checks, not as a direct port.

Its sources:
- the user's words, quoted in §1, from this session (2026-12-11 and 2026-12-12; the work-log has no entry for it yet,
  and the approval commit adds one);
- the design, revision 1, accepted in direction with every choice answered the same day [design, header and §8];
- the condensed evidence records, committed with the design (choice L), each with its probe scripts beside it:
  - `docs/stabilization/spikes/S-5-pin-v0.25.0-surveys.md` (cited [S-5]): the five surveys of the v0.25.0 upgrade;
  - `S-6-engine-layer.md` ([S-6]): compiling by file, and the coupling map;
  - `S-7-churn-and-tools.md` ([S-7]): PoB's churn by surface, the candidates scored, and the tool audit;
  - `S-8-upgrades-design-review.md` ([S-8]): the independent review of the design and its verifier;
- the parked port draft, `docs/build-guide/spec/amendment-17-the-1.0-pin.md` at `fc0f29f` on branch `pin/v0.25.0`
  (cited [port draft]). It is not on `main` and is not this amendment. Its break list is Phase 2's scoring key (§15),
  and its open questions are carried (§16);
- the upgrade script's report of the v0.25.0 run, `vendor/.pin-upgrade/v0.25.0/pin-upgrade-report.json` (not
  committed): 613 judgment items;
- the project spine, `docs/spec/README.md`, folded through amendment 16; PoB's bugs, `docs/build-guide/pob-gaps.md`, and
  `docs/build-guide/pob-upstream.md`.

It is written against the spine folded through amendment 16. Paths are root-relative. The ids continue from the spine,
the port draft's numbering dropped [design §8 H]:
- decisions from D-526, work units from WU-169, criteria from AC-W163;
- risks from R-131, gates from HG-40, contracts from C-67;
- the milestones are M-31 to M-35;
- this amendment adds no PoB gap. Gaps found in Phase 2 take ids from PG-117 in their upgrade record.

Every id was checked against the spine, `pob-gaps.md` and the amendment files on `main`: none is taken. The port draft
used D-526…D-542 and M-31…M-32 on its own branch; those ids are reused here with new meanings, and the port draft keeps
its own numbering as a record.

**Names.**
- **The old pin** is v0.23.1 (`7d6f530`), the pin today. **The new pin** is v0.25.0 (`9a094f8`). **An upgrade** moves
  the pin from one tagged release to another (HG-11, D-508).
- **The corpus** is the recorded output of every tool and the compile over the fixtures on the old pin, normalized for
  timings and ids: the oracle each change is diffed against (§4).
- **The export** is the JSON a Lua script writes from PoB's own loaders: trees, bases, gems, uniques, config options and
  more (§6). **The export's profile** is its small committed summary (counts, keys, schema hashes).
- **A shape probe** checks a fact about PoB's data or code, such as "this table is keyed by a base's name". A **symbol
  probe** (D-508) hashes a function's body. A **mirror** is our hand copy of PoB code or constants (14 today, [S-6 §1]).
- **The ratchet** is the committed count of PoB global reads per bridge module, which may only go down (§10).
- **The file dialect** is the set of elements and attributes PoB writes in a saved build, as our readers of those files
  understand it (§12).
- **An upgrade record** is the spine's account of one upgrade: its gates, its measures and its judgment (§13).
- **The shake-down** is Phase 2: the v0.24.0 and v0.25.0 ports, measured (§15). **Blind** porting agents see the
  procedure and the upgrade report, not the port draft or the evidence records.
- **The adapter** is `pob-api/Engine/`, the one layer allowed to name PoB's internals, built only on HG-41's yes (§19).
- **The canary** is a weekly read-only run of the checks against PoB's `beta` branch (§21).
- **The Windows baseline** is the list of tests that fail on native Windows for the platform's reasons (§5).
- **Coupling work** is the part of an upgrade's code changes that comes from how we reach into PoB, as opposed to model,
  vocabulary, content or policy work (§15).

## 1. The user's direction

In this session, in order:
- "check if PoB2 has a 1.0 release yet": v0.25.0, released 2026-12-11.
- **"upgrade the pin to v0.25.0"**: the HG-11 decision. The upgrade script ran on `pin/v0.25.0`, broke 471 tests and
  stopped with 613 judgment items [S-5].
- "the work has to be done, lets plan it out": the port draft.
- **"PoB updates for every season, about every 3 months, we need to be able to quickly bring in those changes. lets
  consider all options for how to do that better, including full rewrites of the project."**
- **"Timing is not a consideration, the tool is not in usage right now so we can spend the time to do it right."**
- "Run the spikes". Then: "go with your recommendations, run the review".
- "lets go through the open questions". The answers [design, header]:
  - A, the design: the data and the checks first, the adapter only on held-out evidence;
  - B, the tree-version policy: plans keep their own version;
  - C, the export: generated and ignored, with a small committed profile;
  - D, the tool cut: **decide later**. All 86 tools stay until it is settled, before the adapter's Items and Skills
    slices;
  - E, Lookup and Coverage in TypeScript: later, after Phase 2's measurements;
  - F, tests' Lua access to PoB: through the bridge, with listed exceptions;
  - G, **the HG-11 decision to pin v0.24.0 on a branch, never merged**, on the way to v0.25.0;
  - H, this design becomes amendment 17; D-506's 17 and 18 become 18 and 19;
  - J, the canary: weekly and local;
  - K, the upgrade procedure as a spine decision, with an upgrade record per release;
  - L, the evidence committed as condensed records (done: S-5 to S-8);
  - M, the held-out test for the adapter: a backward replay of v0.15 → v0.16;
  - N, the targets, as starting values.
- "yes, commit it and write the records"; then "yes, restore vendor and draft amendment 17": this draft. `vendor/` was
  returned to v0.23.1 the same day, and the registered server works again on the old pin.

What follows from these:
- **No deadline.** The order follows the evidence, not the 1.0 league. 1.0 arrives at the end of Phase 2.
- **The goal is the next upgrade, not this one.** The design is accepted on a release nobody has studied (§3).
- **About 68 of this upgrade's 148.5 hours were content and judgment** [S-7 §1.6]. No structure removes them; the
  procedure hands them to agents behind the user's gates (§13).

## 2. The system today

On `main` at `8a12cdc` (plus the design and the records), on the old pin:
- **The coupling is wide** [S-6 Part two]:
  - 702 reads of PoB globals in 13 of the bridge's 14 modules, plus 56 `_G` reads; 1,631 to 1,861 of 11,535 code lines
    touch PoB (14 to 16%);
  - 14 mirrors of PoB code or constants, 9 of which drifted by v0.25.0;
  - about 25 TypeScript and script sites, and about 25 test files, parse PoB source; 48 test files reach PoB through
    the bridge's `__test_eval` (`pob-api/API/Handlers.lua`:622);
  - 1,546 `file:line` citations of PoB in 171 files; at v0.25.0, 7% were unchanged, 61% moved with the same text and 25%
    changed or were gone. About 750 are maintained text.
- **The compile ignores a plan's tree version.** Four sites take PoB's latest tree: `pob-api/API/Compile.lua`:1623,
  `pob-api/API/BuildOps.lua`:2738 and :2895, `pob-api/API/Lookup.lua`:671–672 [S-6 S3 §5].
- **The tree service reads `TreeData/<v>/tree.json`** and falls back silently to the newest folder that has one
  (`src/services/treeService.ts`:63–90). PoB itself never reads `tree.json`: it loads `tree.lua`, and on the old pin the
  two 0_5 files differ by two nodes (30100, 38813) and one link (30233) [S-5 A]. `analyze_build` defaults to `"3_26"`
  (`treeService.ts`:835). `TREE_JEWEL_SOCKETS` is a hand list (`src/server/toolSchemas.ts`:32).
- **The upgrade script (D-508)** covers the mechanical steps, but four of v0.25.0's five worst breaks were shape changes,
  which its symbol probe can't see (`itemBases`' keys, the `customMods` option, the rune schema, `innerShown`'s depth)
  [S-6 S3 §1]. It needs mise; the fix for this machine is in a stash
  ("pin/v0.25.0: v0.25.0 pin values and pin-upgrade.mjs no-mise path").
- **The gate on native Windows can't pass as `CLAUDE.md` words it.** 49 tests and 3 suites fail for the platform's
  reasons (symlinks, executable bits, unspawnable `.sh` and extensionless scripts, `/proc`, `EISDIR` against `EPERM`).
  One more fails for ours: `tests/unit/leagueDigest.test.ts`:611 spawns without an explicit `env`, from `e3c95ef`
  (`tests/static/testSpawnEnv.test.ts`).
- **No oracle exists.** Nothing records what each tool answers today, so a refactor's parity can only be argued.
- **PoB's history** [S-7 §1]: releases come in bursts at league launches; the launch intervals hold more than half of
  every surface's changes. Load compatibility held for parsing, with one exception, and mostly for meaning: a skill
  group's `slot` lost its weapon-set meaning at v0.24.0 with no migration [S-6 S1 §3]. PoB's `beta` branch is pushed
  from `dev` weekly.

# Part I. M-31: the oracle, the data and the checks

M-31 is Phases 0 and 1a [design §5.1–§5.5, §5.7], built on the old pin. Nothing in it fixes a v0.24.0 or v0.25.0 break
(§15's "no pre-built shims"). Its acceptance is an empty corpus diff, apart from the changes §4 lists.

## 3. D-526: the strategy

**Keep PoB, restructure in place, data and checks first** [design §4, §5]:
- PoB stays the calculation engine. Our own engine, a fork with the bridge in-tree, the XML-first engine layer as a
  whole and a server rewritten around a cut tool set are rejected [design §4].
- The order follows where the saving is [S-7 §1.6, S-8 K1]: the export, the anchors and the script fix avoid about
  18.5 h of this upgrade's 148.5 h; the tree policy about 3 h and confines more; the adapter alone saves about 13.75 h
  (9%). So the data and the checks come first (M-31), a shake-down measures them (M-32), and the adapter is built only
  on held-out evidence (HG-41, M-33).
- **What stays as it is:** the plan schema, the skills and the pipeline, the knowledge in `data/` and `skills/`, the
  tool contracts the skills call, node power in Lua, and all 86 tools until choice D [design §5.9].

**The milestones:**

| Milestone | Phase | Built on | Merges to `main` |
|---|---|---|---|
| M-31 | 0 and 1a: the oracle, the data and the checks | the old pin | yes |
| M-32 | 2: the shake-down, then the decision point | v0.24.0 (never merged), then v0.25.0 | v0.25.0, signed (HG-8) |
| M-33 | 1b: the adapter, only on HG-41's yes | the new pin | yes, slice by slice |
| M-34 | 3: the 1.0 content | the new pin | yes |
| M-35 | 4: the canary | the new pin | yes |

M-34 and M-35 start when M-32 merges; neither waits for M-33, which starts only on HG-41's yes and may run beside them.

**The targets** (choice N), measured on the next release nobody has studied, recorded in its upgrade record:
- at least 75% of the code root causes are first named by a check (a shape probe, the export diff, the dialect check, a
  fingerprint, a contract test), not by the gate;
- coupling work is at most 25% of the code hours;
- the engine part of a refactor-sized release costs under 2M subagent tokens.

They are starting values: a miss is a finding brought to the user, not a failed milestone.

**The stop rule** [design §9]: if M-31's acceptance fails twice on the same cause, or Phase 2's measures miss the
targets badly, the coordinator stops and brings the evidence to the user. The port draft stays executable as the
fallback.

**The limit, stated:** this design does not promise a one-day launch. Content and judgment work stays; it moves to agents
behind the user's gates.

Records the user's direction (2026-12-12) and the accepted design. Amends D-506 (§22).

## 4. D-527: the characterization corpus

**What it records,** on the old pin, before any other M-31 code merges [design §5.1]:
- every tool's reply over the fixtures: each call of `tests/fixtures/tool-calls.json` (171 calls), and each read tool
  over every build in `tests/fixtures/builds/`;
- every compile record of the plan fixtures the compile tests use, the new 0_4 plan included;
- node power's ranked output over the fixture builds, with its timing kept apart;
- the trade query JSON of `trade_generate_query` and `find_upgrades` on the fixture builds, trade's HTTP replaced by the
  committed fixtures (`fixtureFetch`), as their tests do;
- the export XML of each fixture build (`export_build`, `lua_save_build`).

Tools that write run on copies in a temporary `POB_DIRECTORY`. Nothing touches the network (D-34) or the user's builds
folder.

**Normalized:** timings, temporary paths, dates, snapshot and backup names, PoB's item ids. Nothing else: a figure that
moves is a finding. The rule set is in one module, and every rule names what it hides (Appendix A.1).

**The script:** `scripts/corpus.mjs capture` writes the corpus; `scripts/corpus.mjs diff` re-runs it on the working
tree and prints every difference, call by call. It is not part of the default gate (it boots the engine for each call);
it runs at M-31's acceptance, after each M-33 slice, and at each upgrade, and its output is kept in the upgrade record.

**The 0_4 plan fixture.** A small plan whose `versions.treeVersion` is `0_4`, which the old pin still ships. Today it
compiles on 0_5; after D-531 it compiles on 0_4. The corpus shows the change, and it is listed.

**The listed changes** M-31 is allowed to make, each one an expected diff in the acceptance (AC-W182):
- the 0_4 fixture's compile, on 0_4 (D-531);
- the tree tools' 0_5 graph read from `tree.lua` through PoB's loader instead of `tree.json`: nodes 30100 and 38813
  appear and link 30233 matches the engine's (D-530);
- `plan_from_build`'s "newest" as PoB's convert, and the new "keep" (D-531);
- an unknown tree version refused by name instead of a silent fallback, and `analyze_build`'s default (D-530).

Any other difference fails the acceptance until it is fixed or added to this list at the user's word.

New contract C-68 (§23).

## 5. D-528: the gate on native Windows, and Phase 0's repairs

**The Windows baseline** (carried from the port draft, as the design asks [design §5.1]):
- `tests/fixtures/windows-baseline.json` lists each test that fails on native Windows on `main` for the platform's
  reasons, by suite and full test name, with its reason (Appendix A.4). A suite that fails to run is listed with a null
  test name.
- `scripts/gate-compare.mjs` reads Jest's JSON and exits 0 only when every failure is in the baseline. It prints new
  failures, and baseline entries that now pass.
- On native Windows a gate passes when `pnpm build` exits 0 and `gate-compare.mjs` exits 0 on the full Jest run. A
  baseline entry that starts passing is removed in the same commit.
- `mise run test` on Linux stays the reference gate when a Linux machine is at hand. Fixing the Windows failures
  themselves is not this amendment's (D-506 names native Windows as designed for, not built).

**Phase 0's repairs:**
- The upgrade script's mise-free path, from the stash, committed with its tests: its tools run directly, and the pin is
  fetched with `node scripts/fetch-pob.mjs` when there is no mise.
- `tests/unit/leagueDigest.test.ts`:611 passes an explicit `env`, so `testSpawnEnv.test.ts` passes again.

Amends `CLAUDE.md`'s native-Windows gate note and every milestone gate after M-30. New contract C-69 (§23).

## 6. D-529: the data exporter

**What it is** [design §5.2, S-6 S3 §6]. `scripts/pob-export.lua` boots PoB on its own minimal path, as
`scripts/pob-internals.lua` does, not through the bridge, and writes JSON with PoB's own loaders. `scripts/pob-export.mjs`
runs it with the tools LuaJIT and Node find, and manages the key. Sections (Appendix A.2):
- `meta`: PoB's version, the pin's tag and commit, `treeVersionList`, the latest tree;
- `tree-<v>`: one per tree version PoB ships, through `main:LoadTree`: nodes, links both ways, attribute options,
  recipes, classes and ascendancies, jewel sockets;
- `bases`: under PoB's own key, with a **name index of lists** (one name may map to several bases);
- `gems` and `skills`: the subset the readers use, and the call literals of D-336;
- `uniques` and `socketables`, every field PoB's rune entries carry;
- `config-options`: var, type, label, list, defaults, placeholder, and **every gate key** (each key matching `^if%u`),
  not visibility: what a gate means is ConfigTab code over the live build [S-8 K8];
- `misc` and `quests`: the monster tables, `data.costs`, the quest rewards.

About 10 MB per pin without the optional `mods` section.

**How it stays trustworthy:**
- **Its key** is the pin's commit, a hash of the exporter's sources and its `schemaVersion`. The key is checked at
  server start, in Jest's global setup and by `pinCheck`; a stale or missing export is regenerated before a reader uses
  it. A hook on the fetch alone would leave it stale, since `fetch-pob.mjs` does nothing on a clean checkout [S-6 S3 §6].
- **Sections are independent.** At an upgrade, a section that fails is reported by name and the others are written.
- **Deterministic:** sorted keys, stable number formatting; a test exports twice and compares bytes.
- **Shape checks,** run on every export, each failure naming its section:
  - every base name the repository uses resolves through the name index;
  - every config var the bridge writes exists;
  - every config var named in fixtures, baselines and plans exists (this would have named `doomBlastSource` [S-5 B F9]);
  - the socketable fields the overlay writes exist.
- **The vocabulary inventory** lists what we consume of PoB's names: output keys, config vars, base and gem names. It is
  committed as part of the profile and diffed at each upgrade (v0.25.0's leech rework removed 23 output keys [S-5 D]).

**Where it lives** (choice C): `vendor/.pob-export/<key>/`, ignored by git. The committed **profile**,
`data/pob/export-profile.json`, holds each section's counts, key names and a schema hash, plus the vocabulary
inventory, so each upgrade's data change is a reviewable git diff (Appendix A.3).

**What keeps reading PoB source, by design:** `pinCheck` and `scripts/patch-fingerprints.mjs` (integrity);
`src/engine/pobSourceNames.ts` and `gen-expected-mod-text.lua` (code analysis); the vanilla probes
(`check-construct.lua`, `pob-internals.lua`, `gen-golden-stat-fields.lua`), which boot PoB on their own; the anchor
resolver (§9).

New contract C-67 (§23).

## 7. D-530: the readers move to the export

Every TypeScript and script reader of PoB's data reads the export instead of PoB's source [S-6 S3 §2]:
- **the tree service** (`src/services/treeService.ts`): the versions served are the export's tree sections; a request
  for any other version fails naming the versions served, instead of falling back silently; no `"0_5"` or `"3_26"`
  literal stays (`analyze_build` takes the pin's latest). The tools that use it stay engine-free at call time (C-43):
  the export is a file;
- **`src/services/fileReader.ts`**: bases, gems, skills, uniques, versions and config options;
- **`src/services/leagueOverlay.ts`**: base, rune and unique names;
- **`src/services/readBack.ts` and `src/handlers/planHandlers.ts`**: config labels;
- **`TREE_JEWEL_SOCKETS`** (`src/server/toolSchemas.ts`:32) is derived from the export's latest tree at server start,
  so `add_item`'s slot list follows the pin;
- **the scripts:** `skills/game-knowledge/scripts/league-digest.mjs` (`--reflag`), `rules-index.mjs` (its tree and
  data reads), `overlay.mjs`, `skills/build-guide/scripts/check-run.mjs` (bases and uniques), and
  `scripts/pin-upgrade.mjs`'s tree count;
- **the tests** that parse PoB source (about 25 files), through one helper that reads the export.

The scripts in `skills/` read the export through a small module in `skills/game-knowledge/scripts/`, because a plugin
user's run has the server's export but not the repository's `scripts/`. Where a script runs without an export (a plugin
user with no server yet), it says so and stops; none falls back to PoB's source.

Amends C-43 (the tree tools' versions and refusal), C-1 (`add_item`'s derived slot list). Its corpus changes are listed
in §4.

## 8. D-531: the tree-version policy

**No forced migration** (choice B) [design §5.3]:
- A plan keeps its own tree version. The compile honours `versions.treeVersion` in all four places that take the
  latest tree today: `compile_check`'s tree (`Compile.lua`:1623, and the version it reports at :1650), `new_build`'s
  first spec (`BuildOps.lua`:2738), `create_spec` (:2895) and the lookups' node table (`Lookup.lua`:671–672). PoB
  supports each: a spec's tree version is a constructor argument [S-6 S1 §4].
- A plan with no tree version takes the pin's latest, and its record says so.
- New designs start on the pin's latest tree (R1b's and `plan-reference.md`'s wording).
- `plan_from_build`: "newest" works as PoB's own convert does (PoB's `TreeTab` convert, which keeps what connects), and
  a new "keep" stays on the file's version. Its reply names both versions and the nodes the convert dropped.
- The record's version note names the plan's tree version and the pin's latest.

It defers work rather than removing it: at each launch the upgrade refreshes a named set of fixtures onto the new tree
(§13).

Amends C-41 (the compile's tree), C-62 (`plan_from_build`'s "newest" and "keep").

## 9. D-532: citations by anchor

[design §5.4, S-6 S3 §3]
- **Maintained text cites PoB by anchor**: a function (`pob:Classes/ItemsTab.lua#ItemsTabClass:Load`), a data key
  (`pob:Data/Misc.lua#data.monsterLifeTable`) or a quoted fragment, with an optional rendered line (Appendix A.5).
  `scripts/pob-anchors.mjs check` resolves every anchor against the pin and fails on one that doesn't resolve, resolves
  twice, or whose rendered line is wrong; `render --write` rewrites the rendered lines.
- **Maintained text** is the spine, the slice specs (`docs/build-guide/spec/0*.md`, `docs/stabilization/spec/`'s
  slices), amendments 8 to 17 while their sections bind, `pob-gaps.md`, `pob-upstream.md`, game knowledge's references,
  `patterns.md`, `data/` files that cite PoB, and the bridge's and `src/`'s comments. About 750 cites.
- **History** is stamped with the pin it read and no longer checked: the work-log, the studies, the spikes, and
  amendments already folded and built. A file gains one stamp line at its top.
- **Tests** that quote PoB use `pobAnchor(file, anchor)` from `tests/helpers/`, which returns the line; the 22 test files
  that index PoB by line move to it [S-6 S3 §3].
- `check` runs in the static tests; `render --write` runs at each upgrade.

New contract C-70 (§23).

## 10. D-533: the coupling checks

[design §5.5, S-6 S3 §1, S-5 B]

**Shape probes**, added to `scripts/pob-internals.lua` beside its symbols, each a judgment item at an upgrade when it
fails:
- `data.itemBases`' key shape (a known base's display name is a key, or isn't);
- every config option the bridge writes exists in `ConfigOptions`;
- the socketable fields the overlay writes exist on `data.itemMods.Runes`' entries;
- each `debug.getupvalue` read resolves to a value of the expected type (`Compile.lua`:2720, `Overlay.lua`:66);
- `TradeQueryGenerator:FinishQuery`'s callback receives the shape `pob-api/API/Trade.lua` decodes.

**Fingerprints** on the two upvalue reads, the 14 mirrors and the `calcs.deflectChance` override
(`Compile.lua`:3071–3076), in the form D-509 gives patches (Appendix A.3 of amendment 16). The mirrors are registered
in one module, `pob-api/API/Mirrors.lua`, each entry naming our copy and the PoB code it copies. A changed fingerprint
means re-check, with the PoB diff and a written reading in the upgrade record, then update. Never only update.

**The ratchet.** `scripts/pob-reads.lua`, the bytecode scanner of S-6 (`S-6-probes/bcscan.lua`), counts each bridge
module's reads of PoB globals, `_G.x` and `rawget(_G, …)` included. The counts are committed in
`tests/fixtures/pob-reads.json` (Appendix A.6). A static test fails when a count differs: a rise is refused; a fall
updates the file in the same commit. It holds the line before any adapter exists, and measures one if it comes.

Amends C-60 (fingerprints beyond patches), C-6 (the probe's shape section). New contract C-71 (§23).

## 11. D-534: tests reach PoB through the bridge, and contract tests

**Choice F** [design §8 F]. Test code reaches PoB only through the bridge's exposed surface:
- A test-only surface, `pob-api/API/TestOps.lua`, registered only when the server runs under Jest's environment, holds
  the operations the tests need that no tool action gives (build an item from text, read a base, read a group's state).
  Its PoB reads count in the ratchet.
- The 48 test files that call `__test_eval` move to TestOps, except the listed exceptions:
  - D-509's retirement tests, which must run the pin's own unpatched code;
  - `tests/static/patchFingerprints.test.ts`, which reads source;
  - the vanilla probes, which boot PoB on their own.
- A static test lists every test file that names `__test_eval` and fails on one not in the exception list.

**Contract tests** for the bridge's actions and TestOps: each checks shapes and behaviour on small synthetic builds,
never values. Values stay in the golden and recorded-figure tests, so a content change doesn't read as a code break.

The test rewrites land after the code moves, in their own commits [design §6].

New contract C-72 (§23).

## 12. D-535: the file dialect and the compatibility check

[design §5.5, S-6 S1 §3, S-8 K6 and K7]

**Our readers of PoB's saved files** (`readBack.ts`, `fileReader.ts`'s file parts) misread whatever a new PoB writes,
as v0.25.0's `weaponSet`, `set1..3`, `<CustomModifierBlock>` and `Base Type Id` showed:
- At an upgrade, PoB's re-save of each committed fixture build is kept beside the export (`vendor/.pob-export/<key>/
  resaves/`).
- A dialect test parses each fixture and its re-save with our readers and compares the models they give.
- The upgrade report lists every element and attribute PoB's `Save` functions write that our readers ignore.

**The compatibility check compares state on the old pin with state on the new pin**, per fixture and loadout:
- `scripts/pin-compat.lua` loads a fixture with PoB's own load and dumps observable state, the same way on any pin:
  for each loadout as the file sets it, the skill groups PoB's calculation includes and their enabled flags; the config
  inputs consumed against those present in the file; custom modifier lines applied; each spec's tree version and node
  count; each slot's item (Appendix A.8). Figures are left out: the golden tests hold them.
- `scripts/pin-compat.mjs` runs it on both trees and diffs. Each difference is a judgment item.
- Revision 0's form, a file against its re-save on the same pin, stays only as an idempotence test, with `slot`'s lost
  meaning named as its known miss.

New contract C-74 (§23).

## 13. D-536: the upgrade procedure and the upgrade record

**A standing procedure** (choice K) [design §5.7]. An upgrade needs an amendment only for a new design question (this
upgrade's were three weapon sets and the tree-version policy). Otherwise it is run by this procedure and recorded in an
**upgrade record**:
- a row in the spine's new upgrade-record table, `U-<tag>`, with its status and a pointer;
- the full record in `docs/upgrades/<tag>.md` (Appendix A.7), carrying:
  - the HG-11 decision, with the user's words;
  - the HG-12 grant for that upgrade's tool-contract changes, each listed;
  - the HG-40 table of moved golden figures, each with its reading, and the user's acceptance;
  - the HG-8 signing;
  - the spine rows it updates;
  - the predictions, the triage, the measures (§15), the judgment items and their outcomes.

**The kinds of work:**
- **Mechanical, by the script (D-508, D-537):** the export and its diff; the vocabulary diff; the shape probes; the
  fingerprints; the ratchet; the dialect and compatibility checks; the re-rendered anchors; the reflag; the gate; a
  patch's retirement when its "bug still present" case fails, reported.
- **By agents, reviewed by the coordinator:** the triage of the gate's failures by cluster; the rule-changer candidates
  (amendment 8 §3); the fixtures refreshed onto a new tree; each changed fingerprint re-checked with its PoB diff; the
  vocabulary migrated through PoB's rename maps.
- **Gated by the user, by id:** HG-11 (the pin), HG-12 (tool contracts), HG-40 (the golden figures), HG-8 (signing),
  HG-10 (dependencies), C-53 (a new vocabulary family), and any game fact.

**HG-40, the golden figures, is a standing gate:** before `tests/integration/golden.test.ts`'s values change, the user
accepts the table of moved figures, each traced to the PoB code or data that moved it. A figure traced to a PoB bug gets
a PG entry, and its golden value is recorded as PoB's with the entry named in the test.

**The fold rule** extends to upgrade records and to amendments built in more than two milestones (Appendix A.10):
- the approval commit enters the amendment's rows; each milestone's docs unit marks its rows built and lists the
  milestones built in the status line's parenthesis;
- a milestone a gate declines (M-33 on HG-41's no) is marked "declined" in its rows and counts as done for the
  parenthesis;
- an upgrade record's row is "open" until its HG-8 signing, then "done";
- `tests/static/specSpine.test.ts` learns both: the status line's milestone list, and that every `U-<tag>` row's file
  exists and every "done" row names its four gates.

**`CLAUDE.md`'s "Upgrading the PoB2 pin"** becomes this procedure's short form: the script first, then the kinds of work
and their gates, citing the standing rules as they are. It changes a rule only by saying so.

Amends D-508 (the procedure around the script), the fold rule (D-504's part of it), C-6. New contract C-73 (§23).

## 14. D-537: the upgrade script's new steps

`scripts/pin-upgrade.mjs` keeps D-508's steps, tags only, and gains:
- the export on both trees, its shape checks and its diff, written into the report as the game-data part (the profile's
  diff is what gets committed);
- the vocabulary diff, each consumed name that is gone listed with where we use it;
- the shape probes (§10) with the symbol probe;
- fingerprints on the upvalue reads, mirrors and override (§10) with the patches';
- the ratchet's counts on the new tree;
- the dialect check and the compatibility check (§12);
- `scripts/pob-anchors.mjs render --write` and `check`, the anchors that no longer resolve listed;
- the tree count from the export's `meta` (the latest tree is the last of `treeVersionList`), so a new tree version is a
  judgment item even when it ships only `tree.lua` [S-5, the run's stage step].

Its report (amendment 16's Appendix A.4) gains a section per new step. It still commits nothing.

**Proof before M-32:** the script runs v0.23.1 → v0.23.1 (no judgment item, every new step run) and, on a scratch
branch removed after, v0.23.1 → v0.23.0, the rehearsal D-508 used, with each new step's output recorded.

Amends D-508, C-6.

# Part II. M-32: the shake-down, and the decision point

M-32 is Phase 2 [design §6]: two real upgrades run by the procedure, measured, then the decision on the adapter. Its
first port is never merged; its second brings the 1.0 pin to `main`.

## 15. D-538: the shake-down

**The ports** (choice G, the user's HG-11 decision for v0.24.0):
1. **v0.24.0** on branch `upgrade/v0.24.0`, off `main` after M-31. Never merged. Its upgrade record lands on `main` with
   v0.25.0's merge, marked "shake-down, not merged".
2. **v0.25.0** on branch `upgrade/v0.25.0`, off `upgrade/v0.24.0` (so v0.24.0's work carries). Merged to `main` at the
   end, signed with the user (HG-8), with HG-40's table accepted.

The port draft's branch `pin/v0.25.0` stays as it is, the scorer's key.

**Predictions first.** Before each port, the coordinator commits to `docs/upgrades/<tag>.md` which checks it expects to
flag what, and the expected hours and tokens. They are scored after.

**Blind porting agents:**
- They get the procedure (`CLAUDE.md`), the upgrade report and the repository's code, in worktrees whose sparse checkout
  leaves out `docs/design/2026-12-12-pob-upgrades.md`, `docs/stabilization/spikes/S-5*` to `S-8*` and this amendment's
  §16 to §18 (a copy of the amendment without them is given instead).
- Their brief forbids reading other branches and the port draft. Each agent's tool log is checked after for reads of
  `pin/v0.25.0`, `fc0f29f` or the left-out files; a contaminated agent's work is scored as not blind.
- The coordinator cuts their work units from the triage, as the procedure says, and records them in the upgrade record.
  The coordinator is not blind and doesn't pretend to be: its predictions come first.

**No pre-built shims.** M-31 adds no shim for a v0.24.0 or v0.25.0 change. Those are Phase 2 work, and they are counted.

**What is measured,** per port, in the upgrade record:
- every file changed, tagged model, vocabulary, content, policy or coupling;
- each code root cause, and what first named it: a shape probe, the export diff, the vocabulary diff, the dialect or
  compatibility check, a fingerprint, a contract test, or only the gate;
- hours (the agents' wall time and the coordinator's), subagent tokens, judgment items;
- the corpus diff, read against the release's changes.

**The scoring.** A scorer agent that took no part in the ports compares each port's root causes with the port draft's
break list (its §2 and §3–§19) and S-5's clusters, and reports what the checks named first, what they missed, and what
the port found that the draft didn't. Phase 2's measures are a shake-down: the checks were designed knowing these
breaks, so they are not the acceptance (§3's targets are judged on an unstudied release).

**The weapon-set model change** (about 16 h [S-7 §1.6]) is tagged "model" and counted apart, so it doesn't blur the
coupling measure.

## 16. D-539: the questions carried from the port draft

The port draft's open questions are asked when a port reaches them, not before [design §8 H]. Each is put to the user
with the port draft's recommendation and the porting agents' findings, and its answer goes to the agents as a
requirement:
- **the four game facts:**
  - in 1.0, does a buff on weapon set 2 apply while set 1's skill is used, its Spirit reserved on set 2 only?
  - is an item-granted skill's level capped by the character's level and attributes?
  - when a group's granted gem comes before an ungranted active gem, does the group fill a skill slot?
  - what does Meta skills' "monster power" mean, and what should the baseline set?
- **the 1.0 sidecar's poe2db pages:** saved, or fetched again at the digest's pace (no approval needed);
- **its C**, weapon sets: two sets in PoB's flag model with set 3 refused (recommended there), or three sets now;
- **its D**, custom modifiers: one "Default" block, or one titled block per reason;
- **its E**, the fixes PoB made: retiring PG-106, PG-54 and PG-74, re-scoping PG-106's wrap for D-518's switched groups,
  D-398's "dropped" warning, the granted-skill copies;
- **its G**, naming the engine data (D-107) and whether a 1.0 guide is allowed without 1.0's gems;
- **its J**, trade extras: NOT filters, pseudo stats, GGG's Currency Exchange API;
- **its L**, the campaign's 1.0 data: a later amendment, recommended there;
- **S-5's other questions** [S-5, "Open questions for the user"], where a port meets them.

A question a port doesn't reach stays open and is listed in the upgrade record.

## 17. D-540: the newest release at the shake-down's end

The port draft's M: PoB2 v0.25.0 has 1.0's tree but none of 1.0's 146 new gems, 43 uniques or new bases [S-5]. If a
newer PoB2 release has come out by the time v0.25.0's port is ready to merge, the coordinator asks the user whether to
port it too (its own HG-11). If yes, it is ported on `upgrade/<tag>` off `upgrade/v0.25.0` by the same procedure, and
that branch merges instead. **It is the first held-out measure:** nobody studied it, so its upgrade record is scored
against §3's targets.

## 18. D-541: the decision point, the adapter

**The evidence** [design §6, S-8 K4], held out from the adapter's design:
- **The replay of v0.15 → v0.16** (choice M), the 0.5 launch, an interval no survey or spike read. Read-only, on a
  scratch clone from GitHub: for each function and data change PoB made in that interval (`S-7-probes/churn.mjs` and
  `datachurn.mjs`), the replay finds the bridge's touches of it today (the ratchet's scanner, the line classifier, the
  mirror registry) and marks each avoided, confined or unchanged by the adapter, by S-7 §1.6's method. A scorer agent
  that has not seen S-6's operation list does the marking.
- **Phase 2's coupling-tagged hours** that the adapter's modules would have held.
- **D-540's upgrade record**, if it exists.

**The rule.** The coordinator states the adapter's expected saving per upgrade and its cost, each in hours and tokens.
It goes ahead only if the saving repays the cost within about three upgrades.

**HG-41:** the user decides, on the coordinator's costed case. A no marks M-33 "declined", and the ratchet and
fingerprints hold the line.

# Part III. M-33: the adapter, only on HG-41's yes

## 19. D-542: the adapter

[design §5.6, S-6 S3 §5]

**The boundary.** `pob-api/Engine/` (Session, Calc, Tree, Items, Skills, Config, Loadouts, Data, Trade, Patches,
Compat, Power) is the only Lua that names a PoB global, class, field or data table, `_G` and `rawget(_G, …)` included.
About 95 operations return plain tables in our model. The ratchet's count outside `Engine/` falls to zero, slice by
slice.

**PoB objects cross only in listed zones:**
- `Engine/Power` holds node power's search and the compile's tree checks, which need `PassiveSpec`'s per-allocation
  fields (`path`, `depends`, `modKey`, `allocMode`) on live and scratch specs [S-6 S3 §5, S-8 K5];
- a test-mode guard walks each operation's result and fails on a PoB class metatable outside the zones.

**Node power's iteration order** becomes an explicit, tested contract before anything moves: `run_pass` relies on
`pairs(spec.nodes)` order, since `modKey` twins are cached first-measured (`NodePower.lua`:625–640), and a plain-table
copy changes that order at about a third of positions [S-8, `S-8-probes/order.lua`].

**Live operations with feature detection are the default,** as `construct()` does. The file form is used for the item
set's weapon flag in measures, at its measured cost (4 to 8 times a flip [S-6 S1 §4]). Every load re-applies the state a
reload loses: the switched marks, the main and minion indices, manual level mode; `Session.loadXml` has a contract test
for it.

**Each compatibility shim names its pin range** in `Compat`. A static test fails on a shim whose range has ended.

**What stays outside `Engine/`:** `bootstrap.lua` and `ParseFixes.lua` (a listed exception); D-509's retirement tests;
the vanilla probes and the exporter.

**The slices,** each landing green against the corpus and lowering the ratchet:
1. Session, Config, Trade, Patches;
2. Calc, Tree, Power, Data, Loadouts;
3. Items and Skills, after choice D is settled (HG-42).

New contract C-76 (§23), conditional on HG-41.

# Part IV. M-34: the 1.0 content

## 20. D-543: the knowledge on the 1.0 tree

The port draft's M-32, after v0.25.0 (or D-540's release) is on `main` [S-5 E]:
- **The rule-changer index** (D-401) on the 1.0 tree: the candidates read from the export; the choice-notable form
  (`isMultipleChoiceVariant` with inline options) read if the shake-down left it unread; about 193 changed entries
  rewritten by agents (amendment 8 §3), batched by ascendancy, new mechanics' families proposed through C-53; `check`
  and `join --write`.
- **PoB's gaps** (`pob-gaps.md`): the entries PoB fixed marked as such (likely PG-99, PG-106, PG-110, PG-111 and PG-55,
  each re-checked); the entries whose nodes were reworked re-read (PG-15, PG-16, PG-45, PG-67, PG-84); Megalomaniac's
  empty unique, a new entry if the shake-down didn't add one.
- **The pattern library** (`patterns.md`) and game knowledge's references, re-read against the 1.0 tree.
- **Not here** (the port draft's choice L): the campaign's Acts 5 and 6, the Arbiter of Divinity as benchmark, the
  waystone table, the uncut gem levels. The pin can't supply them.

It changes no tool. Its rows can reach the user only through C-53 and game facts.

# Part V. M-35: the canary

## 21. D-544: the canary on PoB's `beta`

[design §5.8, S-7 §1.8] Choice J: weekly, local.
- **Its own entry point,** `scripts/pob-canary.mjs <ref>`, not `pin-upgrade.mjs`:
  - it clones `beta` (or the ref given) into `.canary/` (ignored by git) at a recorded commit;
  - it runs the shape probes, the symbol probe, the fingerprints, the export with its diff and vocabulary diff, the
    dialect and compatibility checks, and the contract tests against that tree (the engine started with
    `POB_ALLOW_UNPINNED`, `src/engine/pinCheck.ts`:23);
  - it never touches `vendor/`, `pob-pin.json` or tracked files;
  - it takes the gate lock (D-508's), so it never runs beside a gate;
  - it writes `.canary/report.md` and `.canary/report.json` (Appendix A.9).
- **Its findings are a pre-triaged work list,** not code on `main`. Code lands when a change ships in a release, or on
  the user's say-so.
- **It is read:** `CLAUDE.md` tells a coordinator session to read `.canary/report.md` when it is newer than the last
  upgrade record.
- **The host** (HG-43): a Windows scheduled task the user creates, weekly, after PoB's Tuesday push of `beta`. A cloud
  task would clone the repository off the machine, so it isn't the default.
- It fetches only from GitHub, read-only; no cookie, no other host.

For this upgrade it would have shown up to 52 h of work about three months early [S-7 §1.8]. The launch half still
arrives with the release.

Amends D-508 (its checks run from a second, read-only entry point; the upgrade itself stays tags only). New contract
C-75 (§23).

## 22. D-545: the roadmap and the documents

**The roadmap** (choice H): this amendment is 17. D-506's 17 (review, discovery and research) becomes 18, and its 18
(the server in the plugin) becomes 19. Nothing else in the roadmap moves.

**The documents,** each milestone's docs unit:
- the spine: this amendment's rows as built, the upgrade-record table, the fold rule's forms;
- `CLAUDE.md`: the gate note (D-528), the procedure (D-536), the canary's report (D-544);
- the slices: notes in 01 (the export, the readers, the tree policy, the tree tools' refusal) and 02 (the compile's tree
  version, the corpus);
- `docs/stabilization/grounding/`'s PoB internals sheet: the coupling checks and, if built, the adapter.

Amends D-506.

# Part VI. Contracts, costs, work units and criteria

## 23. The contracts

**New:**

| Id | Contract | Milestone | Defined in |
|---|---|---|---|
| C-67 | **The export:** `scripts/pob-export.lua` and `.mjs`; its sections and `schemaVersion`; the key (commit, sources hash, schema); `vendor/.pob-export/<key>/`; the checks at server start, Jest's setup and `pinCheck`; the committed profile `data/pob/export-profile.json` with the vocabulary inventory | M-31 | §6, Appendix A.2, A.3 |
| C-68 | **The corpus:** `scripts/corpus.mjs capture` and `diff`; `tests/fixtures/corpus/`; the normalization rules, each named; the listed changes | M-31 | §4, Appendix A.1 |
| C-69 | **The Windows baseline:** `tests/fixtures/windows-baseline.json`; `scripts/gate-compare.mjs`; the Windows gate | M-31 | §5, Appendix A.4 |
| C-70 | **Anchors:** the anchor grammar; `scripts/pob-anchors.mjs check` and `render`; the history stamp; `pobAnchor` | M-31 | §9, Appendix A.5 |
| C-71 | **The coupling checks:** the shape probes; `pob-api/API/Mirrors.lua` and the fingerprints on mirrors, upvalue reads and the override; `scripts/pob-reads.lua` and `tests/fixtures/pob-reads.json` | M-31 | §10, Appendix A.6 |
| C-72 | **The test surface:** `pob-api/API/TestOps.lua`, registered under test only; `__test_eval`'s exception list; the contract tests | M-31 | §11 |
| C-73 | **The upgrade record:** the spine's `U-<tag>` table; `docs/upgrades/<tag>.md`; the gates it carries | M-31 | §13, Appendix A.7 |
| C-74 | **The compatibility state:** `scripts/pin-compat.lua` and `.mjs`; the state dumped; the re-saves; the dialect test | M-31 | §12, Appendix A.8 |
| C-75 | **The canary:** `scripts/pob-canary.mjs`; `.canary/`; its report | M-35 | §21, Appendix A.9 |
| C-76 | **The adapter:** `pob-api/Engine/`, its zones and operations, the guard, the shim ranges (only on HG-41's yes) | M-33 | §19 |

**Modified** (each delta in its section): C-1 (`add_item`'s derived jewel slots, §7); C-6 (the procedure, the probe's
shape section, the script's new steps, §10, §13, §14); C-41 (the compile honours the plan's tree version, §8); C-43
(the tree tools' versions and refusal, §7); C-60 (fingerprints beyond patches, §10); C-62 (`plan_from_build`'s "newest"
and "keep", §8). Phase 2's contract changes are each upgrade record's, under its HG-12 grant.

**Relied on unchanged:** C-17 (`buildFileWriter`), C-49 (the price tools), C-53 (the vocabulary and the pattern
library, at the user's approval).

## 24. Costs

Estimates in the harness's subagent token counts [design §7]. The spikes cost about 1M and the review about 0.75M.
- **M-31:** the corpus, the baseline and the repairs, 0.5M to 1M; the export, the readers, the tree policy, the anchors
  (about 750 citations), the checks, the test surface, the dialect and the procedure, 3M to 5M.
- **M-32:** two ports with the weapon-set model change (about 16 h) and the scoring, 4M to 7M; the replay and the
  decision, about 0.5M; D-540's port, if any, about 1M to 2M more.
- **M-33,** if built: 4M to 6M.
- **M-34:** 1.5M to 3M, most of it the rule-changer rewrite.
- **M-35:** about 0.5M.
- **This amendment's review,** if the user wants one (§32): about 1M.

## 25. Work units

**The approval commit** (the coordinator's, before WU-169): this amendment's rows enter the spine as approved (D-526…
D-545, C-67…C-76 and the modified contracts' notes, M-31…M-35, WU-169…WU-196, AC-W163…AC-W200, R-131…R-143,
HG-40…HG-43, the HG-12 grant of §29); each row an Amends line names gains its "amended by" mark (D-496); D-506's
renumbering takes effect; the work-log gains this session's entry; the status line reads "Folded through amendment 17
(approved; as built through 16)".

**Skill revisions:** none. The stage text that changes is wording (R1b's and `plan-reference.md`'s tree version). No
run-log field or step changes.

**Where the units run:** in worktrees off `main` with signing off (M-31, M-34, M-35, M-33), or off the shake-down
branches (M-32). The main checkout stays on the pin `main` names, so the user's registered server keeps working.

### M-31: the oracle, the data and the checks

| Unit | Kind | What | Depends on | Decisions | Criteria |
|---|---|---|---|---|---|
| WU-169 | build | Phase 0's repairs: the Windows baseline and `gate-compare.mjs`, `CLAUDE.md`'s gate note; the mise-free path from the stash, with tests; `leagueDigest.test.ts`:611's env | — | D-528 | AC-W163, AC-W164 |
| WU-170 | build | The corpus: `corpus.mjs`, the normalization rules, the 0_4 plan fixture; captured on the old pin and committed before any other M-31 unit merges | WU-169 | D-527 | AC-W165, AC-W166 |
| WU-171 | build | The export: `pob-export.lua` and `.mjs`, its sections, key and regeneration, determinism, shape checks, vocabulary inventory, the profile | WU-170 | D-529 | AC-W167, AC-W168 |
| WU-172 | build | The readers on the export: the tree service (versions, refusal, `analyze_build`'s default), `fileReader`, `leagueOverlay`, the label readers, the derived jewel slots, the scripts, the tests that parse PoB source | WU-171 | D-530 | AC-W169, AC-W170 |
| WU-173 | build | The tree-version policy: the four sites, the version note, `plan_from_build`'s "newest" and "keep", R1b's and `plan-reference.md`'s wording | WU-170 | D-531 | AC-W171 |
| WU-174 | build | Anchors: the grammar, `pob-anchors.mjs`, the maintained cites rewritten, history stamped, `pobAnchor` and the 22 test files | WU-170 | D-532 | AC-W172, AC-W173 |
| WU-175 | build | The coupling checks: the shape probes, `Mirrors.lua` and the new fingerprints, the ratchet's scanner, counts and test | WU-170 | D-533 | AC-W174, AC-W175 |
| WU-176 | build | The test surface: `TestOps.lua`, the 48 files moved off `__test_eval` but the exceptions, the static test; the contract tests | WU-175 | D-534 | AC-W176, AC-W177 |
| WU-177 | build | The dialect and compatibility check: the re-saves, the dialect test, the ignored-attribute report, `pin-compat.lua` and `.mjs`, the idempotence test | WU-171 | D-535 | AC-W178, AC-W179 |
| WU-178 | build | The procedure and the script: the upgrade record's form and table, the fold rule's forms and `specSpine.test.ts`, `CLAUDE.md`'s procedure; `pin-upgrade.mjs`'s new steps; the run to itself and the rehearsal | WU-171…WU-177 | D-536, D-537 | AC-W180, AC-W181 |
| WU-179 | docs | M-31's acceptance and documents: the corpus diff with only §4's listed changes; the spine's M-31 rows as built, the status line's middle step | WU-169…WU-178 | D-545 | AC-W182 |

WU-169 goes first; WU-170 follows, and the corpus is committed before any later unit merges. Then WU-171, WU-173,
WU-174 and WU-175 run in parallel, each in its own worktree; WU-172 and WU-177 follow WU-171; WU-176 follows WU-175.
**M-31's gate** passes when AC-W163 to AC-W182 hold, `pnpm build` exits 0 and the full Jest run passes `gate-compare.mjs`
(or `mise run test` exits 0 on Linux), and the corpus diff shows only §4's listed changes. M-31 merges to `main`, signed
with the user (HG-8).

### M-32: the shake-down, and the decision point

| Unit | Kind | What | Depends on | Decisions | Criteria |
|---|---|---|---|---|---|
| WU-180 | the coordinator, with agents | v0.24.0: the predictions committed; `upgrade/v0.24.0`; the script; blind porting agents in sparse worktrees; the carried questions asked as met; the upgrade record | M-31 | D-538, D-539 | AC-W183 |
| WU-181 | the coordinator, with agents, then the user | v0.25.0 on `upgrade/v0.25.0` off v0.24.0's branch, the same way; HG-40's table; HG-12's grant; the merge, signed (HG-8) | WU-180 | D-538, D-539 | AC-W184, AC-W185 |
| WU-182 | the coordinator's scorer | Both ports scored against the port draft's break list and S-5's clusters; the measures against §3's targets, for information | WU-181 | D-538 | AC-W186 |
| WU-183 | the coordinator, with agents, then the user | Only if a newer release exists: its HG-11, its port off `upgrade/v0.25.0`, merged instead, scored as held out | WU-181 | D-540 | AC-W187 |
| WU-184 | the coordinator, then the user | The replay of v0.15 → v0.16; the costed case; HG-41 | WU-182 (WU-183 if run) | D-541 | AC-W188 |
| WU-185 | docs | M-32's documents: the spine's pin rows (D-2, D-107, D-140, A-12, HG-15, R-25 as each upgrade record lists), the upgrade-record rows, M-32's rows as built | WU-184 | D-545 | AC-W189 |

**M-32's gate** passes when AC-W183 to AC-W189 hold and the merged tree passes M-31's gate form. The units inside each
port are the coordinator's, cut from the triage and recorded in the upgrade record; each lands green against its own
failures and the corpus diff read against the release's changes.

### M-33: the adapter, only on HG-41's yes

| Unit | Kind | What | Depends on | Decisions | Criteria |
|---|---|---|---|---|---|
| WU-186 | build | The ground rules: node power's iteration-order contract and test; the test-mode guard; the boundary test; the shim-range test; `Engine/`'s skeleton | HG-41 yes | D-542 | AC-W190 |
| WU-187 | build | Slice 1: Session, Config, Trade, Patches | WU-186 | D-542 | AC-W191 |
| WU-188 | build | Slice 2: Calc, Tree, Power, Data, Loadouts | WU-187 | D-542 | AC-W192 |
| WU-189 | the user, then build | Choice D settled (HG-42); slice 3: Items and Skills | WU-188 | D-542 | AC-W193 |
| WU-190 | docs | M-33's documents; the ratchet's final counts | WU-189 | D-545 | AC-W194 |

Each slice merges on its own, signed (HG-8), when the corpus diff is empty and the ratchet's counts fell.

### M-34: the 1.0 content

| Unit | Kind | What | Depends on | Decisions | Criteria |
|---|---|---|---|---|---|
| WU-191 | build | The rule-changer index on the 1.0 tree | M-32 | D-543 | AC-W195 |
| WU-192 | build | `pob-gaps.md`, `pob-upstream.md`, the pattern library and game knowledge's references on the new pin | M-32 | D-543 | AC-W196 |
| WU-193 | docs | M-34's documents | WU-191, WU-192 | D-545 | AC-W197 |

### M-35: the canary

| Unit | Kind | What | Depends on | Decisions | Criteria |
|---|---|---|---|---|---|
| WU-194 | build | `pob-canary.mjs`, `.canary/`, the report, `CLAUDE.md`'s read note | M-32 | D-544 | AC-W198 |
| WU-195 | the user, then the coordinator | The scheduled task (HG-43); the first scheduled run's report read and recorded | WU-194 | D-544 | AC-W199 |
| WU-196 | docs | The last unit: every row as built or declined; the status line's parenthesis dropped | the last of M-33…M-35 | D-545 | AC-W200 |

## 26. Acceptance criteria

### M-31

- **AC-W163 (the Windows gate; WU-169).** `windows-baseline.json` lists each platform failure on `main` by suite and
  test name with a reason; `gate-compare.mjs` exits 0 on the full run, exits 1 naming a failure not in the baseline (a
  fixture Jest JSON with one added), and lists a baseline entry that passed. Unit tests.
- **AC-W164 (Phase 0's repairs; WU-169).** `pin-upgrade.mjs` runs its steps with no mise on `PATH` (its tests, with a
  fake `PATH`); `testSpawnEnv.test.ts` passes.
- **AC-W165 (the corpus; WU-170).** `corpus.mjs capture` records every call of `tool-calls.json`, each read tool over
  each fixture build, the compile records, node power's ranks, the trade queries and the export XML; no request leaves
  the machine (Jest's fetch guard is on in the capture) and the user's builds folder isn't read.
- **AC-W166 (the corpus diff; WU-170).** On the old pin, `diff` right after `capture` is empty; a fixture change to one
  tool's reply shows as that call's difference; each normalization rule has a test showing what it hides and that a
  figure is not hidden.
- **AC-W167 (the export; WU-171).** On the old pin the export writes every section; two runs give the same bytes; the key
  changes with the commit, the sources and the schema, and a stale export is regenerated at server start and in Jest's
  setup; a section made to fail is reported and the others written.
- **AC-W168 (the export's checks; WU-171).** The shape checks pass on the old pin and each fails naming its section when
  a fixture breaks it (an unknown base name, an option the bridge writes removed, a config var in a plan that doesn't
  exist); the profile is committed and regenerates identically.
- **AC-W169 (the readers; WU-172).** No file under `src/`, `skills/` or `scripts/` reads `tree.json` or a PoB
  `Data/` file, apart from §6's listed source readers (a static test); the tree tools serve exactly the export's
  versions and refuse another by name; `analyze_build` takes the pin's latest; `TREE_JEWEL_SOCKETS` equals the export's.
- **AC-W170 (the readers' scripts; WU-172).** `league-digest.mjs --reflag`, `rules-index.mjs candidates` and
  `check-run.mjs`'s base and unique rules give on the export what they gave on the source, on the committed data, but
  for the listed 0_5 tree differences.
- **AC-W171 (the tree policy; WU-173).** The 0_4 plan compiles on 0_4 (its record names 0_4 and the pin's latest); a
  0_5 plan's record is unchanged; `new_build` and `create_spec` take the version given; `plan_from_build`'s "newest"
  on a 0_4 fixture equals PoB's own convert, and "keep" stays on 0_4. Engine tests.
- **AC-W172 (anchors; WU-174).** `pob-anchors.mjs check` passes on the maintained text and fails on a fixture with an
  unresolvable, ambiguous or misrendered anchor, naming each; every history file carries its stamp.
- **AC-W173 (tests' anchors; WU-174).** No test indexes a PoB file by a literal line number (a static test); the 22
  files use `pobAnchor`.
- **AC-W174 (the probes and fingerprints; WU-175).** Each shape probe passes on the old pin and fails on a fixture that
  breaks it; every mirror is registered with a fingerprint, and a changed line inside one fails naming the mirror and the
  file, as D-509's test does for patches.
- **AC-W175 (the ratchet; WU-175).** `pob-reads.json` equals the scanner's counts on `main`; adding a PoB global read to
  a module fails the static test; `_G.x` and `rawget(_G, 'x')` count.
- **AC-W176 (the test surface; WU-176).** Only the listed files name `__test_eval` (a static test); TestOps answers only
  when the server runs under Jest.
- **AC-W177 (contract tests; WU-176).** Each bridge action and TestOps operation has a contract test on a synthetic
  build checking its reply's shape; none asserts a calculated figure.
- **AC-W178 (the dialect; WU-177).** On the old pin, each fixture and its re-save give our readers the same model, and
  the ignored-attribute report lists what PoB writes that we skip.
- **AC-W179 (the compatibility check; WU-177).** `pin-compat.mjs` on the old pin against itself reports nothing; on the
  old pin against v0.23.0 it runs and reports each difference by fixture and loadout; the idempotence test names
  `slot` as its known miss.
- **AC-W180 (the procedure; WU-178).** `specSpine.test.ts` accepts the status line's milestone list and a "declined"
  milestone, and fails on a `U-<tag>` row without its file or, when done, without its four gates; `CLAUDE.md`'s
  procedure names the script, the kinds of work and the gates by id.
- **AC-W181 (the script; WU-178).** v0.23.1 → v0.23.1 runs every step, new ones included, with no judgment item;
  v0.23.1 → v0.23.0 on a scratch branch runs every step and its report holds a section per new step; each run's time is
  recorded.
- **AC-W182 (M-31's acceptance; WU-179).** The corpus diff against WU-170's capture shows exactly §4's listed changes;
  the spine's M-31 rows read built and the status line names M-31 in its parenthesis.

### M-32

- **AC-W183 (v0.24.0; WU-180).** `docs/upgrades/v0.24.0.md` holds the predictions (committed before the port's first
  agent started, by the commit order), the triage, the units, each file's tag, each root cause's first finder, hours,
  tokens and judgment items; every porting agent's tool log was checked for the left-out files.
- **AC-W184 (v0.25.0; WU-181).** Its record holds the same, the carried questions asked and answered, HG-40's table with
  the user's acceptance, HG-12's grant and HG-8's signing; `main`'s pin is v0.25.0 and its gate passes.
- **AC-W185 (no lost behaviour; WU-181).** The corpus diff on v0.25.0 is read call by call in the record: each difference
  traced to a release change or a carried question's answer.
- **AC-W186 (the score; WU-182).** The scorer's report lists, per port, the root causes, what named each first, what the
  port draft's break list has that the port missed and the reverse, and the measures against §3's targets.
- **AC-W187 (the newest release; WU-183, only if run).** Its record holds the same as AC-W184, scored as held out.
- **AC-W188 (the decision; WU-184).** The replay's report marks each v0.15 → v0.16 change touched by the bridge as
  avoided, confined or unchanged, by a scorer who hadn't seen S-6's operations; the costed case states saving and cost
  in hours and tokens; HG-41's answer is recorded.
- **AC-W189 (M-32's documents; WU-185).** The spine's pin rows name the new pin; the upgrade-record table holds each
  record; M-32's rows read built.

### M-33

- **AC-W190 (the ground rules; WU-186).** Node power's ranked output on the fixtures is unchanged when the iteration
  order is made explicit; the guard fails on a PoB object returned outside the zones; the shim-range test fails on an
  ended range.
- **AC-W191, AC-W192, AC-W193 (the slices; WU-187, WU-188, WU-189).** Each slice: the corpus diff is empty, the
  ratchet's counts outside `Engine/` fell, and the boundary test passes for the modules moved. WU-189's choice D answer
  is recorded before its slice starts.
- **AC-W194 (M-33's documents; WU-190).** The ratchet's counts outside `Engine/` are zero, but the listed exceptions;
  the spine's M-33 rows read built.

### M-34

- **AC-W195 (the index; WU-191).** `rules-index.mjs check` passes on the 1.0 tree; `nodes.md` has a line for every
  ascendancy notable and keystone of the pin's latest tree and no other; every new family went through C-53.
- **AC-W196 (gaps and patterns; WU-192).** Every PG entry citing PoB resolves by anchor on the new pin; each entry PoB
  fixed says so with the release; `pob-gaps.md`'s and `pob-upstream.md`'s pin statements name the new pin.
- **AC-W197 (M-34's documents; WU-193).** The spine's M-34 rows read built.

### M-35

- **AC-W198 (the canary; WU-194).** On a fixture ref (the old pin's commit), the canary runs every check, writes both
  report files, leaves `vendor/`, `pob-pin.json` and every tracked file unchanged (by `git status`), and refuses to start
  while the gate lock is held.
- **AC-W199 (the host; WU-195).** The user's scheduled task ran once on `beta`; its report was read in a coordinator
  session and its findings recorded.
- **AC-W200 (the last unit; WU-196).** Every row of this amendment reads built or declined; the status line reads
  "Folded through amendment 17".

# Part VII. Migration, risks, gates and the user's choices

## 27. Migration and compatibility

- **The main checkout now** is on `design/pob-upgrades` with `vendor/` at v0.23.1, so the registered server works on the
  old pin. The stash keeps the v0.25.0 pin values (unused: Phase 2 runs the script afresh) and the mise-free path,
  which WU-169 commits. `pin/v0.25.0` keeps the port draft and is never merged.
- **Plans.** No schema change. A plan keeps compiling on its own tree version (D-531); a plan with none takes the pin's
  latest. Records written before M-31 stay readable.
- **The tree tools** stop answering for a version PoB doesn't ship, by name; before, they answered with another version's
  graph.
- **Run folders** resume as today; no skill revision changes.
- **PoB files** the server writes after M-32 carry v0.25.0's forms; PoB migrates older files itself on load
  [S-7 §1.4].
- **Rollback.** M-31's units each revert on their own, the corpus last. M-32's merge returns to v0.23.1 only as a
  whole. M-33's slices revert one by one. M-34 is documents and data; M-35 is a script and a scheduled task the user
  removes.

## 28. Risks

| Id | Risk | Rating | Mitigation |
|---|---|---|---|
| R-131 | The corpus can't be normalized well enough to diff, so parity is argued, not shown | medium | Only timings, paths, dates and ids are normalized, each rule tested (AC-W166); a moving figure is a finding; the gate and the golden tests stay beside it |
| R-132 | The export becomes the new thing that breaks at an upgrade | medium | Its own minimal boot; independent sections, reported, not fatal; the key check; the canary runs it weekly on `beta` |
| R-133 | The checks miss a class of change, as revision 0's compatibility check missed `slot` | medium | The held-out measures (D-540's release, the replay, the next release) count the root causes a check named first |
| R-134 | The adapter decision is argued from contaminated evidence | medium | The replay of an unstudied interval, by a scorer who hasn't seen the operation list; D-540's release |
| R-135 | Blind porting agents read the evidence anyway (a grep, the git history) | medium | Sparse worktrees without the records, the brief, and a check of every tool log; a contaminated agent is scored as not blind |
| R-136 | Phase 2's weapon-set model change dominates and blurs the measure | low | Its files tagged "model" and counted apart |
| R-137 | A PoB release with 1.0's gems lands mid-M-32 | high | D-540: ported by the same procedure, under its own HG-11, and it becomes the first held-out measure |
| R-138 | The leech collapse or the max-hit drops at v0.25.0 are PoB bugs recorded as fact [S-5 D] | medium | HG-40: each figure traced to code before the table goes to the user; a bug gets a PG entry named in the test |
| R-139 | Moving the readers to the export changes answers beyond §4's list | medium | The corpus diff fails on any unlisted difference (AC-W182) |
| R-140 | An anchor resolves to the wrong place (ambiguous fragments were 7% of cites [S-6 S3 §3]) | low | `check` fails on an anchor that resolves twice; a function anchor is preferred |
| R-141 | The Windows baseline hides a new failure in a suite that already fails | low | Keyed by test name, not suite; a passing entry must be removed (AC-W163) |
| R-142 | Five milestones, one conditional, and the new fold forms leave the spine out of step | low | `specSpine.test.ts` learns the list form and "declined" (AC-W180) |
| R-143 | The content work (about 68 h of this upgrade) stays slow whatever the structure | high (accepted) | The procedure hands it to agents with reviewed output behind the user's gates; §3 states the limit |

## 29. Operational guardrails and human-decision gates

- **HG-11:** answered for v0.25.0 (2026-12-12) and for v0.24.0 on a branch, never merged (choice G). D-540's release, if
  any, needs its own.
- **HG-40, the golden figures, a standing gate** (D-536): the user accepts the table of moved figures, each traced,
  before `golden.test.ts`'s values change, at every upgrade.
- **HG-41, the adapter** (D-541): the user decides on the coordinator's costed case.
- **HG-42, the tool cut** (choice D, deferred): answered before M-33's slice 3; if M-33 is declined, it stays open.
- **HG-43, the canary's host** (D-544): the user creates the weekly scheduled task, or tells the coordinator to, on this
  machine only.
- **HG-12, the grant for M-31's build:** the tree tools serving the export's versions and refusing another by name;
  `analyze_build`'s default; `add_item`'s derived jewel slots; `compile_plan` and `compile_check` honouring a plan's
  tree version; `plan_from_build`'s "newest" as PoB's convert and its new "keep". Phase 2's contract changes are granted
  in each upgrade record. M-33 changes no tool contract.
- **HG-8:** M-31, M-32's merge, each M-33 slice, M-34 and M-35 are signed onto `main` with the user.
- **Unchanged:** tests never touch the network (D-34); the corpus capture runs offline; the replay and the canary fetch
  only from GitHub, read-only, with no cookie; poe2db at the digest's pace; no request to pathofexile.com without the
  user's approval; trade one client at a time, announced; `vendor/` never modified; one full gate at a time, under the
  gate lock; builds in worktrees with signing off; no new dependency (HG-10); never `.env`; the user's builds folder
  untouched (the corpus and every fixture are committed copies); probes from a temporary cwd.

## 30. Departures

From the design [design §5–§8]:
- **Phase 2's port units aren't listed here.** The porting agents are blind and cut their units from the triage; the
  amendment fixes the procedure, the measures and the gates, and each upgrade record lists the units.
- **The upgrade record's full text lives in `docs/upgrades/`,** with a row in the spine, not in the spine itself: the
  spine is 3,829 lines, and a record carries predictions and triage.
- **The corpus runs outside the default gate,** at the acceptances, after each M-33 slice and at each upgrade: it boots
  the engine per call.
- **M-34 and M-35 don't wait for M-33** (the design ordered Phase 1b before Phases 3 and 4).
- **Not here:** the Windows failures themselves; Lookup and Coverage in TypeScript (choice E, after Phase 2); the
  campaign's 1.0 data; the tool cut (choice D); an upstream headless API, kept for later [design §4].

## 31. The user's answers, the choices at approval, and proceed-on assumptions

**The user's answers** (§1): A §3; B §8; C §6; D §19, HG-42; E §30; F §11; G §15; H §22; J §21; K §13; L done; M §18;
N §3.

**The choices at approval** (the drafter's; each has a recommendation):
- **A. The corpus in the gate?** Recommended: outside the default gate, run at each acceptance and upgrade (§4). The
  alternative is an engine suite in every gate, adding its run time to each.
- **B. Where upgrade records live.** Recommended: `docs/upgrades/<tag>.md` with a `U-<tag>` row in the spine (§13). The
  alternative is the whole record in the spine.
- **C. The test surface for choice F.** Recommended: `TestOps.lua`, registered only under Jest, with three listed
  exceptions (§11). The alternative is keeping `__test_eval` and counting the tests' PoB reads in the ratchet only.
- **D. The order after M-32.** Recommended: M-34 and M-35 start at once; M-33 waits for HG-41 and runs beside them. The
  alternative is the design's order, the adapter first.
- **E. The canary's host.** Recommended: the user creates a Windows scheduled task (HG-43). The alternative is the
  coordinator creating it, with the user's approval.
- **F. Review before approval.** §32.

**The drafter's proceed-on assumptions** (each open to change at approval):
- names and places: `corpus.mjs`, `pob-export.lua`/`.mjs`, `vendor/.pob-export/`, `data/pob/export-profile.json`,
  `pob-anchors.mjs`, `pob-reads.lua`, `Mirrors.lua`, `TestOps.lua`, `pin-compat.lua`/`.mjs`, `pob-canary.mjs`,
  `.canary/`, `docs/upgrades/`, the branch names `upgrade/<tag>`;
- the corpus's call set (`tool-calls.json` plus each read tool over each fixture build) and its normalization list;
- the export's sections and regeneration at server start before the first reader;
- the skills' scripts reading the export through a module in `skills/game-knowledge/scripts/`, and stopping without one;
- `TREE_JEWEL_SOCKETS` derived at server start;
- the anchor grammar and the maintained/history split;
- the compatibility state's fields, read the same way on any pin;
- the shake-down's sparse worktrees and the tool-log check;
- the replay's method (S-7's scripts, S-7 §1.6's scoring) and its blind scorer;
- the canary on `beta` with `POB_ALLOW_UNPINNED`, its report read when newer than the last upgrade record;
- no skill revision.

## 32. Review before approval

The design behind this amendment had a full review: three lenses and a verifier, 61 findings, all folded [S-8]. This
draft adds what the design left open: work units, criteria, file names and the shake-down's mechanics, none of which a
reader other than the drafter has checked.

Recommended: a light review of about 1M, three lenses (the claims against the repository and the records; the unit
graph and whether each criterion can be checked; the user's intent and the standing rules), one verifier, then the
fold. The alternative is approving as drafted, each unit's verifier taking the review's place.

# Appendix A. Formats

### A.1 A corpus entry

`tests/fixtures/corpus/<tool>/<n>.json`: `{ "call": {"tool", "args", "fixture"}, "reply": <the reply, normalized>,
"normalized": ["<rule>", …], "pin": "<tag>" }`. Node power's entries keep `timingMs` beside the reply, outside the
diff. The rules list names each rule applied to that reply.

### A.2 The export

`vendor/.pob-export/<key>/`: `meta.json`, `tree-<v>.json` per version, `bases.json`, `gems.json`, `skills.json`,
`uniques.json`, `socketables.json`, `config-options.json`, `misc.json`, `quests.json`, optionally `mods.json`; `key.json`
`{commit, sourcesSha1, schemaVersion}`; `report.json`, each section's status. `bases.json`: `{ "byKey": {<PoB's key>:
{…}}, "byName": {<name>: [<key>, …]} }`.

### A.3 The export's profile

`data/pob/export-profile.json`: `{ "pin": {tag, commit}, "schemaVersion", "sections": { <name>: { "count",
"keys": [<field names>], "schemaSha1" } }, "vocabulary": { "outputKeys": [...], "configVars": [...], "baseNames": [...],
"gemNames": [...] } }`, sorted.

### A.4 The Windows baseline

`tests/fixtures/windows-baseline.json`: `{ "about": "…", "entries": [ { "suite": "<path>", "test": "<full name>" |
null, "reason": "<one line>" } ] }`. `test: null` marks a suite that fails to run.

### A.5 Anchors

```
cite    := '`pob:' file '#' anchor '`' ( '[:' line ( '-' line )? ']' )?
file    := path under PoB's src/
anchor  := function | key | '"' fragment '"'
```

`function` is a definition's name as PoB writes it (`ItemsTabClass:Load`); `key` a dotted data path
(`data.monsterLifeTable`); `fragment` text that occurs once in the file. A history file's stamp: `Read at PoB2
<tag> (<commit>); its PoB citations are not maintained.`

### A.6 The ratchet

`tests/fixtures/pob-reads.json`: `{ "pin": "<tag>", "modules": { "<file>": { "globals": n, "_G": n } } }`, sorted.

### A.7 An upgrade record

`docs/upgrades/<tag>.md`: the header (from and to, branch, status); **Gates** (HG-11 with the user's words; HG-12's
list; HG-40's table and acceptance; HG-8's commit); **Predictions** (committed first); **The script's report**
(summarized, by kind); **Triage** (clusters, units); **Measures** (files by tag, root causes by first finder, hours,
tokens, judgment items, the corpus diff read); **Questions** (asked, answered, open); **Spine rows updated**. The
spine's table row: `| U-<tag> | <from> → <to> | <status> | docs/upgrades/<tag>.md |`.

### A.8 The compatibility state

Per fixture and loadout: `{ "groups": [ {label, enabled, includedInCalc} ], "configConsumed": [...], "configPresent":
[...], "customLines": [...], "specs": [ {title, treeVersion, nodes} ], "slots": { <slot>: <item name or null> } }`.

### A.9 The canary's report

`.canary/report.json`: `{ "ref", "commit", "ranAt", "pin", "checks": { <check>: { "status", "items": [...] } } }`;
`report.md` the same for a reader, newest findings first.

### A.10 The status line's forms

- approved: "Folded through amendment 17 (approved; as built through 16)";
- during the build: "Folded through amendment 17 (approved; as built through 16 and amendment 17's M-31, M-32 and
  M-34)", listing each milestone built or declined, a declined one as "M-33 declined";
- done: "Folded through amendment 17".
