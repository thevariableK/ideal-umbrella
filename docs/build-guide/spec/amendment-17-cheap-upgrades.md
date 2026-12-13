# Amendment 17: cheap PoB2 upgrades, and the 1.0 pin

**Status: APPROVED, revision 2, 2026-12-12.** The user approved it on 2026-12-12 ("yes, make the approval
commit"), with the five approval choices A–E answered as recommended (§31); its rows entered the spine as approved the
same day. Revision 1 folded the light review of revision 0 (§32): three lenses, 69 findings, one skeptical verifier,
35 confirmed, 8 partly confirmed, none refuted; and the user's seven answers to the decisions it raised (§1). Revision 2
folds a targeted re-check of revision 1 (§32): no high, 4 medium, 13 low. The drafter's proceed-ons are listed in
§31 with the choices.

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
  (cited [port draft]). It is not on `main` and is not this amendment. Its breaks seed Phase 2's scoring key (§15), and
  its open questions are carried (§16);
- the upgrade script's report of the v0.25.0 run, `vendor/.pin-upgrade/v0.25.0/pin-upgrade-report.json` (not
  committed): 613 judgment items;
- the light review of revision 0, in the coordinator's session folder (three lenses and `verify.md`; §32);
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
- **The corpus** is the recorded output of every tool and the compile over the fixtures, normalized for timings and ids:
  the oracle each change is diffed against (§4). **The baseline capture** is the latest committed one.
- **The export** is the JSON a Lua script writes from PoB's own loaders: trees, bases, gems, uniques, config options and
  more (§6). **The export's profile** is its small committed summary (counts, keys, schema hashes, the vocabulary). A
  build saved as PoB XML is a **saved build**, never "an export".
- **A shape probe** checks a fact about PoB's data or code, such as "this table is keyed by a base's name". A **symbol
  probe** (D-508) hashes a function's body. A **mirror** is our hand copy of PoB code or constants, in Lua or TypeScript
  (14 today, [S-6 S3 §1]).
- **The ratchet** is the committed count of PoB global reads per bridge module, which rises only with a stated reason
  (§10).
- **The file dialect** is the set of elements and attributes PoB writes in a saved build, as our readers of those files
  understand it (§12).
- **An upgrade record** is the spine's account of one upgrade: its gates, its measures and its judgment (§13).
- **The gate lock** is one lock file per machine, outside every checkout, that serializes gates, upgrades, captures
  and the canary across the main checkout, its worktrees and the isolated repositories (§5).
- **The shake-down** is Phase 2: the v0.24.0 and v0.25.0 ports, measured (§15). **Blind** porting agents work in an
  **isolated repository** that holds the code and the procedure, not the evidence. **The scoring key** is the list of
  root causes their work is scored against (§15).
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
  - H, this design becomes amendment 17; D-506's 17 and 18 become 18 and 19; the port draft's break list becomes Phase
    2's scoring key, held from the porting agents; its open questions are carried;
  - J, the canary: weekly and local;
  - K, the upgrade procedure as a spine decision, with an upgrade record per release;
  - L, the evidence committed as condensed records (done: S-5 to S-8);
  - M, the held-out test for the adapter: a backward replay of v0.15 → v0.16;
  - N, the targets, as starting values.
- "yes, commit it and write the records"; "yes, restore vendor and draft amendment 17" (`vendor/` returned to v0.23.1
  the same day; the registered server works on the old pin); "yes, commit it and run the light review".
- **The review's decisions** (2026-12-12), each answered as recommended:
  - U1: v0.24.0's commits never enter `main`'s history. v0.25.0 lands squashed; the shake-down branches stay as tagged
    refs (§15);
  - U2: the porting agents work in an isolated repository with no shared history (§15);
  - U3: a golden figure traced to a PoB bug is patched first, under D-509 (§13);
  - U4: the port does what the merge gate checks, the rule-changer rewrite and the anchors included (§13, §15, §20);
  - U5: `plan_from_build` stays engine-free: "newest" keeps today's read, and "keep" is added (§8);
  - U6: when the export can't be generated, the tools that read it are disabled with a hint (§6);
  - U7: if a newer release merges instead of v0.25.0, v0.25.0's branch is recorded "not merged" (§17).

What follows from these:
- **No deadline.** The order follows the evidence, not the 1.0 league. 1.0 arrives at the end of Phase 2.
- **The goal is the next upgrade, not this one.** The design is accepted on a release nobody has studied, which may come
  after this amendment closes (§3, §13).
- **About 68 of this upgrade's 148.5 hours were content and judgment** [S-7 §1.6]. No structure removes them; the
  procedure hands them to agents behind the user's gates (§13).

## 2. The system today

On `main` (plus the design and the records), on the old pin:
- **The coupling is wide** [S-6 Part two]:
  - 702 reads of PoB globals in 13 of the bridge's 14 modules, plus 56 `_G` reads; 1,631 to 1,861 of 11,535 code lines
    touch PoB (14 to 16%);
  - 14 mirrors of PoB code or constants, in Lua and TypeScript, 9 of which drifted by v0.25.0;
  - about 25 TypeScript and script sites, and about 25 test files, parse PoB source; 47 test files call the bridge's
    `__test_eval` (`pob-api/API/Handlers.lua`:622; S-6 counted 50, and a 48th names it in a comment);
  - 1,546 `file:line` citations of PoB in 171 files; at v0.25.0, 7% were unchanged, 61% moved with the same text and 25%
    changed or were gone. About 750 are maintained text.
- **The compile and the tree-building actions take PoB's latest tree:** `compile_check`'s tree
  (`pob-api/API/Compile.lua`:1623, reported at :1650); `new_build`, whose class check reads the latest tree
  (`pob-api/API/BuildOps.lua`:2738) and whose first spec is PoB's `newBuild()` (:2744); `create_spec` (:2895); and the
  lookups' node table (`pob-api/API/Lookup.lua`:671–672) [S-6 S3 §5]. A record's `versionNotes`
  (`src/plan/record.ts`:1607) flags a plan whose tree version isn't the engine's.
- **The tree service reads `TreeData/<v>/tree.json`** and falls back silently to the newest folder that has one
  (`src/services/treeService.ts`:63–90). PoB itself never reads `tree.json`: it loads `tree.lua`. On the old pin the 0_5
  `tree.json` holds two nodes the engine's `tree.lua` lacks (30100, 38813) and one different link (30233) [S-5 A].
  `analyze_build` defaults to `"3_26"` (`treeService.ts`:835). `add_item`'s jewel slots are a hand list,
  `TREE_JEWEL_SOCKETS` (`src/server/toolSchemas.ts`:32, C-46).
- **The upgrade script (D-508)** covers the mechanical steps, but four of v0.25.0's five worst breaks were shape
  changes, which its symbol probe can't see [S-6 S3 §1]. It needs mise; the fix for this machine is in a stash, beside
  v0.25.0's pin values, which stay out of it.
- **The gate on native Windows can't pass as `CLAUDE.md` words it.** 49 tests and 3 suites fail for the platform's
  reasons (symlinks, executable bits, unspawnable `.sh` and extensionless scripts, `/proc`, `EISDIR` against `EPERM`).
  One more fails for ours: `tests/unit/leagueDigest.test.ts`:611 spawns without an explicit `env`, from `e3c95ef`
  (`tests/static/testSpawnEnv.test.ts`). The "gate lock" the spine mentions was a session `flock` on a scratch path
  under WSL (spine:3336); the repository has none, and native Windows has no `flock`.
- **No oracle exists.** Nothing records what each tool answers today, so a refactor's parity can only be argued.
- **PoB's history** [S-7 §1]: releases come in bursts at league launches; the launch intervals hold more than half of
  every surface's changes. No release stopped reading what an older one wrote, but one parsing exception (v0.23.0's
  `Str:`/`Dex:`/`Int:` item lines); and every format change shipped with PoB's own migration but one: a skill group's
  `slot` lost its weapon-set meaning at v0.24.0 [S-7 §1.4]. PoB's `beta` branch is pushed from `dev` weekly.

# Part I. M-31: the oracle, the data and the checks

M-31 is Phases 0 and 1a [design §5.1–§5.5, §5.7], built on the old pin. It adds no shim and no fix aimed at a single
v0.24.0 or v0.25.0 break beyond what its structure does; what its structure absorbs (the export's trees from `tree.lua`,
its bases' name index) is scored as "absorbed by M-31" (§15). Its acceptance is a corpus diff showing only §4's listed
changes.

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

| Milestone | Phase | Built on | Lands on `main` |
|---|---|---|---|
| M-31 | 0 and 1a: the oracle, the data and the checks | the old pin | yes, signed (HG-8) |
| M-32 | 2: the shake-down, then the decision point | v0.24.0 and v0.25.0 (or D-540's release), each on its own branch | the last port only, squashed and signed (HG-8) |
| M-33 | 1b: the adapter, only on HG-41's yes | the new pin | yes, slice by slice |
| M-34 | 3: the 1.0 content left after the port | the new pin | yes |
| M-35 | 4: the canary | the new pin | yes |

M-34 and M-35 start when M-32's merging unit (WU-183) lands; neither waits for M-33, which starts only on HG-41's yes
and may run beside them.

**The targets** (choice N), measured on the next release nobody has studied, recorded in its upgrade record:
- at least 75% of the code root causes are first named by a check (a shape probe, the export diff, the vocabulary diff,
  the dialect or compatibility check, a fingerprint, a contract test), not by the gate;
- coupling work is at most 25% of the code hours;
- the engine part of a refactor-sized release costs under 2M subagent tokens.

They are starting values: a miss is a finding brought to the user, not a failed milestone. Each upgrade record also
states the elapsed time from the release's tag to its landing on `main`, beside this upgrade's 148.5 hours, so the
user's question, "quickly", has a number each time.

**The stop rule** [design §9]: if M-31's acceptance fails twice on the same cause, or Phase 2's measures miss the
targets badly, the coordinator stops and brings the evidence to the user. The port draft stays executable as the
fallback.

**The limit, stated:** this design does not promise a one-day launch. Content and judgment work stays; it moves to agents
behind the user's gates.

Records the user's direction (2026-12-12) and the accepted design. Amends D-506 (§22).

## 4. D-527: the characterization corpus

**What it records** [design §5.1]:
- every tool's reply over the fixtures: each call of `tests/fixtures/tool-calls.json` (171 calls), and each read tool
  over every build in `tests/fixtures/builds/`;
- every compile record of the plan fixtures the compile tests use;
- node power's ranked output over the fixture builds, with its timing kept apart;
- the trade queries of `find_upgrades` and `trade_query_options` on the fixture builds;
- each fixture build saved (`export_build`, `lua_save_build`);
- the outputs, on the committed data, of the four scripts §7 moves to the export: `league-digest.mjs --reflag` (on a
  temporary copy), `rules-index.mjs candidates`, `check-run.mjs`'s base and unique rules, `overlay.mjs`;
- the calls each listed change needs: a 0_4 plan and a new 0_4 **build** fixture, a plan naming a tree version the pin
  doesn't ship, `plan_from_build` on the 0_4 build with "newest" (and, after D-531, "keep"); `search_tree_nodes` for
  the Ritualist ascendancy (nodes 30100 and 38813 are Ritualist's); a new fixture build whose spec names no tree
  version, through `analyze_build` and a tree tool; and a tree tool asked for an unserved version (`3_26`).

**How it runs.** The capture is a Jest project outside the default run, started by `scripts/corpus.mjs capture` (or
`diff`). Each call goes in-process through `startTestServer`; every HTTP request goes through `fixtureFetch` and the
committed fixtures (the trade tools `search_trade_items`, `get_item_price`, `get_leagues`, `search_stats`,
`trade_query_options`, `find_upgrades`, and poe.ninja's `get_currency_rates`); the cwd, `POB_DIRECTORY` and
`XDG_STATE_HOME` are temporary. Nothing touches the network (D-34) or the user's builds folder. It takes the gate lock.

**Normalized:** timings, temporary paths, dates, snapshot and backup names, PoB's item ids. Nothing else: a figure that
moves is a finding. The rules are in one module, each named (Appendix A.1).

**PoB's layout-dependent figure (PG-116).** One compile figure moves with the engine's memory layout, not with the code:
the fifteen-stage plan's Earthquake Aftershock area figure (`pob-gaps.md`, PG-116). A difference confined to PG-116's
figures, shown to follow layout by PG-116's own probe (a line that never runs moves it), is recorded in the diff's
reading as PG-116 and accepted at the user's word. It is neither a parity failure nor a cause for the stop rule. **An
empty diff**, here and below, means empty but for such a recorded PG-116 difference.

**When.** WU-170 captures it on the old pin before any M-31 change to a tool's behaviour merges. The diff runs at
M-31's acceptance, after each M-33 slice and at each upgrade; its output is kept in the upgrade record. **The baseline
capture is the latest committed one:** WU-179 re-captures after M-31's acceptance, and each upgrade that lands on `main`
re-captures after its diff is read call by call (AC-W186), committed with its record.

**The listed changes** M-31 may make, each an expected difference (AC-W182):
- the 0_4 plan compiles on 0_4, and its record's `versionNotes` no longer flags the version (D-531);
- a plan naming a tree version the pin doesn't ship is refused by the compile check, naming the versions served (D-531);
- the tree tools' 0_5 graph is the engine's (`tree.lua` through PoB's loader): nodes 30100 and 38813, in `tree.json`
  only, leave their answers, and link 30233 matches the engine's (D-530);
- the tree tools refuse an unserved version by name instead of falling back, and `analyze_build` takes the pin's latest
  (D-530);
- `plan_from_build`'s new "keep" (D-531).

Any other difference fails the acceptance until it is fixed or added to this list at the user's word, but a recorded
PG-116 difference (below).

New contract C-68 (§23).

## 5. D-528: the gate on native Windows, the gate lock, and Phase 0's repairs

**The Windows baseline** (carried from the port draft [design §5.1]):
- `tests/fixtures/windows-baseline.json` lists each test that fails on native Windows on `main` for the platform's
  reasons, by suite and full test name, with its reason (Appendix A.4). A suite that fails to run is listed with a null
  test name.
- `scripts/gate-compare.mjs` reads Jest's JSON and exits 0 only when every failure is in the baseline. It prints new
  failures, and baseline entries that now pass.
- On native Windows a gate passes when `pnpm build` exits 0 and `pnpm run gate` (the full Jest run, then
  `gate-compare.mjs`) exits 0. A baseline entry that starts passing is removed in the same commit.
- `mise run test` on Linux stays the reference gate when a Linux machine is at hand. Fixing the Windows failures
  themselves is not this amendment's (D-506 names native Windows as designed for, not built).

**The gate lock.** `scripts/gate-lock.mjs` creates one lock file per machine, outside every checkout, exclusively:
`%LOCALAPPDATA%\ideal-umbrella\gate.lock` on Windows, `~/.local/state/ideal-umbrella/gate.lock` elsewhere, resolved
from the user's home and never from `XDG_STATE_HOME` (which Jest points at a temporary folder). It holds the holder's
process id and the folder it runs in; a lock whose process is dead is stale and is replaced. `pnpm run gate`,
`pin-upgrade.mjs`, `corpus.mjs` and `pob-canary.mjs` take it, and each refuses to start while a live lock is held,
naming the holder and its folder. **It is re-entrant for the holder's children:** the holder passes its process id to
its children in `IDEAL_UMBRELLA_GATE_LOCK`, and a child whose variable names the live holder proceeds without taking
it, so `pin-upgrade.mjs`'s gate step runs `pnpm run gate` inside the script's lock. The module takes the lock's path as
a parameter, so its tests never touch the real one. It replaces the WSL-era session `flock`, one shared path for every
lane as this is (spine:3336).

**Phase 0's repairs:**
- The upgrade script's mise-free path: `scripts/pin-upgrade.mjs`'s change taken from the stash, with new tests. Its
  tools run directly, and the pin is fetched with `node scripts/fetch-pob.mjs` when there is no mise. **Only
  `scripts/pin-upgrade.mjs`:** the stash's other changes (`pob-pin.json` and the pin literals in the tests) are left
  out; they stay at v0.23.1 (HG-11).
- `tests/unit/leagueDigest.test.ts`:611 passes an explicit `env`, so `testSpawnEnv.test.ts` passes again.

Amends `CLAUDE.md`'s native-Windows gate note (and its gate-lock wording) and every milestone gate after M-30. New
contract C-69 (§23).

## 6. D-529: the data exporter

**What it is** [design §5.2, S-6 S3 §6]. `scripts/pob-export.lua` boots PoB on its own minimal path, as
`scripts/pob-internals.lua` does, not through the bridge, and writes JSON with PoB's own loaders.
`scripts/pob-export.mjs` runs it as a one-shot child process and manages the key. It is not the engine: the session
still starts the only engine (D-59). Sections (Appendix A.2):
- `meta`: PoB's version, the pin's tag and commit, `treeVersionList`, the latest tree;
- `tree-<v>`: one per tree version PoB ships, through `main:LoadTree`: nodes, links both ways, attribute options,
  recipes, classes and ascendancies, jewel sockets;
- `bases`: under PoB's own key, with a **name index of lists** (one name may map to several bases);
- `gems` and `skills`: the subset the readers use, and the call literals of D-336;
- `uniques` and `socketables`, every field PoB's rune entries carry;
- `config-options`: var, type, label, list, defaults, placeholder, and every gate key (each key matching `^if%u`), not
  visibility: what a gate means is ConfigTab code over the live build [S-8 K8];
- `misc` and `quests`: the monster tables, `data.costs`, the quest rewards.

About 10 MB per pin without the optional `mods` section.

**How it stays trustworthy:**
- **Its key** is the pin's commit, a hash of the exporter's sources and its `schemaVersion`. The server checks it after
  the MCP handshake and regenerates a stale or missing export then; a reader called meanwhile waits for it. `pinCheck`
  reports a stale export. Jest's global setup does the same for the tests that need the export, which register like
  engine tests and skip under `POB_SKIP_ENGINE=1`. A hook on the fetch alone would leave it stale, since
  `fetch-pob.mjs` does nothing on a clean checkout [S-6 S3 §6].
- **When it can't be generated** (no LuaJIT, a failing boot), the tools that read it are disabled with a hint, as D-2
  disables the engine tools without the engine (U6), and the server says why.
- **Sections are independent.** At an upgrade, a section that fails is reported by name and the others are written.
- **Deterministic:** sorted keys, stable number formatting; a test exports twice and compares bytes.
- **Shape checks,** run on every export, each failure naming its section:
  - every base name the repository uses resolves through the name index;
  - every config var the bridge writes exists;
  - every config var named in fixtures, baselines and plans exists;
  - the socketable fields the overlay writes exist.
- **The vocabulary inventory** lists what we consume of PoB's names: output keys, config vars, base and gem names. It is
  part of the profile and diffed at each upgrade.

**Where it lives** (choice C): `vendor/.pob-export/<key>/`, ignored by git, with `vendor/.pob-export/current.json`
naming the live key. The committed **profile**, `data/pob/export-profile.json`, holds each section's counts, key names
and a schema hash, the vocabulary inventory and the latest tree's jewel sockets, so each upgrade's data change is a
reviewable git diff (Appendix A.3).

**What keeps reading PoB source, by design:** `pinCheck` and `scripts/patch-fingerprints.mjs` (integrity);
`src/engine/pobSourceNames.ts` and `gen-expected-mod-text.lua` (code analysis); the vanilla probes
(`check-construct.lua`, `pob-internals.lua`, `gen-golden-stat-fields.lua`) and the exporter itself, which boot PoB on
their own; `scripts/pin-compat.lua` (§12); `pin-upgrade.mjs`'s probe, symbol and skill-slot steps; the anchor resolver
(§9); `rules-index.mjs`'s candidates step, which boots the engine.

Amends D-2 (the export-reading tools disabled with a hint) and `CLAUDE.md`'s engine-tests caution. New contract C-67
(§23).

## 7. D-530: the readers move to the export

Every TypeScript and script reader of PoB's data reads the export instead of PoB's source [S-6 S3 §2]:
- **the tree service** (`src/services/treeService.ts`) and the tools on it (`search_tree_nodes`, `find_path_to_node`,
  `get_nearby_nodes`, `compare_trees`, `analyze_build`): the versions served are the export's tree sections; a request
  for any other version fails naming the versions served, instead of falling back silently; no `"0_5"` or `"3_26"`
  literal stays (`analyze_build` takes the pin's latest). They take no engine lock at call time (C-43): the export is a
  file;
- **`src/services/fileReader.ts`**: bases, gems, skills, uniques, versions and config options;
- **`src/services/leagueOverlay.ts`**: base, rune and unique names;
- **`src/services/readBack.ts` and `src/handlers/planHandlers.ts`**: config labels;
- **`TREE_JEWEL_SOCKETS`** (`src/server/toolSchemas.ts`:32, C-46) is read from the committed profile, so `add_item`'s
  slot list follows the pin while the tool schema, `pnpm docs:tools`, the README table and the hygiene tests stay
  deterministic;
- **the scripts:** `skills/game-knowledge/scripts/league-digest.mjs` (`--reflag`), `overlay.mjs`,
  `skills/build-guide/scripts/check-run.mjs` (bases and uniques), and `scripts/pin-upgrade.mjs`'s tree count;
  `rules-index.mjs`'s candidates step keeps booting the engine;
- **the tests** that parse PoB source (about 25 files, `tests/static/rulesIndex.test.ts`:38–41's `tree.json` read
  among them), through one helper that reads the export.

The scripts in `skills/` find the export at the plugin root's `vendor/.pob-export/current.json` (the repository is the
plugin, D-499) through one small module in `skills/game-knowledge/scripts/`. With no export, `check-run.mjs`'s base and
unique rules are skipped with a stated line, as they are today without PoB's files; the other scripts stop, naming the
missing export. None falls back to PoB's source.

Amends C-43, the path tools' block (D-360, D-364) and D-81 for `compare_trees` and `analyze_build` (the versions
served, the refusal, the default), C-46 (`add_item`'s slots from the profile). Its corpus changes are listed in §4.

## 8. D-531: the tree-version policy

**No forced migration** (choice B) [design §5.3]:
- A plan keeps its own tree version. The compile honours `versions.treeVersion` wherever the latest tree is taken
  today: `compile_check`'s tree (`Compile.lua`:1623, and the version it reports at :1650); `new_build`, whose class check
  (`BuildOps.lua`:2738) reads the plan's tree and whose first spec (`newBuild()`, :2744) is re-initialized at the plan's
  version; `create_spec` (:2895); and the lookups' node table (`Lookup.lua`:671–672). `new_build` and `create_spec`
  gain a tree-version parameter as **bridge actions** (C-2); no tool argument changes. PoB supports each: a spec's tree
  version is a constructor argument [S-6 S1 §4].
- `versions.treeVersion` is required (`src/plan/schema.ts`). A plan naming a version the pin doesn't ship is a
  compile-check defect naming the versions served.
- New designs start on the pin's latest tree (R1b's and `plan-reference.md`'s wording).
- **`plan_from_build`** stays engine-free (C-62, U5): "newest" keeps today's read, leaving out and naming the nodes the
  newest tree lacks; a new "keep" stays on the file's version. The compile's tree check reports any disconnection the
  read leaves.
- **The record's `versionNotes`** (`src/plan/record.ts`:1607, C-33) names the plan's tree version and the pin's latest,
  and no longer flags a plan whose version isn't the latest.

It defers work rather than removing it: at each launch the upgrade refreshes a named set of fixtures onto the new tree
(§13).

Amends C-2 (the two actions' parameter), C-33 (`versionNotes`), C-41 (the compile's tree), C-62 (`plan_from_build`'s
"keep").

## 9. D-532: citations by anchor

[design §5.4, S-6 S3 §3]
- **Maintained text cites PoB by anchor**: a function (`pob:Classes/ItemsTab.lua#ItemsTabClass:Load`), a data key
  (`pob:Data/Misc.lua#data.monsterLifeTable`) or a quoted fragment, with an optional rendered line (Appendix A.5).
  `scripts/pob-anchors.mjs check` resolves every anchor against the pin and fails on one that doesn't resolve, resolves
  twice, or whose rendered line is wrong; `render --write` rewrites the rendered lines.
- **The two lists,** by path in C-70:
  - **maintained:** the spine; the slice specs (`docs/build-guide/spec/0*.md`, `docs/stabilization/spec/`'s slices);
    amendments 8 to 17 until slices 01 to 03 fold (amendment 19), then stamped; `pob-gaps.md`, `pob-upstream.md`, game
    knowledge's references, `patterns.md`; `docs/stabilization/grounding/`; the `data/` files that cite PoB; the
    comments in the bridge, `src/`, `scripts/` and the skills' scripts. About 750 cites;
  - **history,** stamped with the pin it read and no longer checked: the work-log, `docs/stabilization/spikes/`, the
    studies, the design notes in `docs/design/`, the handoffs, amendments 1 to 7. A file gains one stamp line at its
    top.
  - **Any other file** that cites PoB is history: a static test fails on a PoB cite in a file on neither list that has
    no stamp.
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
(`Compile.lua`:3071–3076), in the form D-509 gives patches (amendment 16 Appendix A.3). The mirrors are registered in
one file, `scripts/pob-mirrors.json`, each entry naming our copy (Lua or TypeScript) and the PoB code it copies, checked
by `scripts/patch-fingerprints.mjs`. A changed fingerprint means re-check, with the PoB diff and a written reading in the
upgrade record, then update. Never only update.

**The ratchet.** `scripts/pob-reads.lua`, the bytecode scanner of S-6 (`S-6-probes/bcscan.lua`), counts each bridge
module's reads of PoB globals and its `_G.x` and `rawget(_G, …)` reads, separately. The counts are committed in
`tests/fixtures/pob-reads.json` (Appendix A.6). A static test fails when a count differs from the file. A fall updates
the file in the same commit. A rise passes only with a reason entry in the file in the same commit (a new module, a
port's change), and an upgrade record lists the rises of its port; an unexplained rise fails. It holds the line before
any adapter exists, and measures one if it comes.

Amends C-60 (fingerprints beyond patches), C-6 (the probe's shape section). New contract C-71 (§23).

## 11. D-534: tests reach PoB through the bridge, and contract tests

**Choice F** [design §8 F]. Test code reaches PoB only through the bridge's exposed surface:
- A test-only surface, `pob-api/API/TestOps.lua`, registered only under C-2's existing `POB_API_TEST_ACTIONS=1`, as the
  test actions are, holds the operations the tests need that no tool action gives (build an item from text, read a base,
  read a group's state). Its PoB reads count in the ratchet, with their reason entries.
- The 47 test files that call `__test_eval` move to TestOps, except the listed exceptions: D-509's retirement tests,
  which must run the pin's own unpatched code, and the vanilla probes, which boot PoB on their own.
- A static test lists every test file that names `__test_eval` in code and fails on one not in the exception list.

**Contract tests** for the bridge's actions (the action list in `src/engine/schemas.ts`) and TestOps' operations: each
checks shapes and behaviour on small synthetic builds, never values. A static test fails on an action or operation
with no contract test. Values stay in the golden and recorded-figure tests, so a content change doesn't read as a code
break.

The test rewrites land after the code moves, in their own commits [design §6].

Amends C-2 (TestOps under its test gate). New contract C-72 (§23).

## 12. D-535: the file dialect and the compatibility check

[design §5.5, S-6 S1 §3, S-8 K6 and K7]

**Our readers of PoB's saved files** (`readBack.ts`, `fileReader.ts`'s file parts) misread whatever a new PoB writes:
- `scripts/pin-compat.lua` saves each committed fixture build through PoB's own load and save (a **re-save**), kept with
  the export under a key of the export key plus a hash of the fixtures (Appendix A.2).
- A dialect test parses each fixture and its re-save with our readers and compares the models they give.
- The report lists every element and attribute PoB's `Save` functions write that our readers ignore; at an upgrade, only
  its difference from the old pin's list is judgment.

**The compatibility check compares state on the old pin with state on the new pin**, per fixture and loadout:
- `scripts/pin-compat.lua` loads a fixture with PoB's own load and dumps observable state, read the same way on any pin,
  its PoB reads fingerprinted: for each loadout as the file sets it, the active weapon set PoB's calculation uses, the
  skill groups the calculation includes and their enabled flags; the config inputs consumed against those present in
  the file; custom modifier lines applied; each spec's tree version and node count; each slot's item (Appendix A.8).
  Figures are left out: the golden tests hold them.
- `scripts/pin-compat.mjs` runs it on both trees and diffs. Each difference is a judgment item.
- The state records the active set per loadout and whether each group is included, so it sees a group's binding to a
  weapon set only through a fixture that has one: the fixtures hold a build with a skill group bound to weapon set 2
  (WU-177 adds one if none does).
- Revision 0's form, a file against its re-save on the same pin, stays only as an idempotence test, with `slot`'s lost
  meaning named as its known miss.

New contract C-74 (§23).

## 13. D-536: the upgrade procedure and the upgrade record

**A standing procedure** (choice K) [design §5.7]. An upgrade needs an amendment only for a new design question.
Otherwise it is run by this procedure and recorded in an **upgrade record**:
- a row in the spine's new upgrade-record table, `U-<tag>`, with its status and a pointer: **open**, **done** (landed on
  `main`, its gates recorded), or **not merged (shake-down)** (a branch kept as a tagged ref, gated by HG-11 only);
- the full record in `docs/upgrades/<tag>.md` (Appendix A.7), carrying:
  - the HG-11 decision, with the user's words;
  - the HG-12 grant for that upgrade's tool-contract changes, each listed, granted before any unit using them lands on
    `main`;
  - the HG-40 table of moved golden figures, each with its reading, and the user's acceptance;
  - the HG-8 signing;
  - the spine rows it updates;
  - the predictions, the triage, the measures (§15), the judgment items and their outcomes, and the elapsed time from
    the tag to `main`.
  The record of the upgrade that lands on `main` carries HG-12 and HG-40 for everything since `main`'s pin, a
  shake-down branch's included.

**HG-12 and HG-40 gate what reaches `main`.** On a port branch (`upgrade/<tag>`), a unit may change a tool contract or a
golden value to land green there; each change is recorded in the branch's upgrade record as it lands, and the landing
record's grant and table cover all of them before WU-183 lands anything on `main`. A shake-down branch that never
merges needs HG-11 only. This is how the standing gates' "stop work whenever their condition arises" (spine:242)
applies to an upgrade: the condition is a change reaching `main`.

**On the day a release lands:** the coordinator reads the canary's latest report (§21), tells the user what the release
holds and what the canary already listed, and on the user's HG-11 commits the predictions and runs the script.

**The kinds of work:**
- **Mechanical, by the script (D-508, D-537):** the export and its diff; the vocabulary diff; the shape probes; the
  fingerprints; the dialect and compatibility checks; the re-rendered anchors; the reflag; the gate; a patch's
  retirement when its "bug still present" case fails, reported.
- **By agents, reviewed by the coordinator:** the triage of the gate's failures by cluster; the rule-changer candidates
  and their rewrite (amendment 8 §3), so the gate passes on the new tree; the anchors that no longer resolve; the
  fixtures refreshed onto a new tree; each changed fingerprint re-checked with its PoB diff; the vocabulary migrated
  through PoB's rename maps. The merge waits for all of it (U4).
- **Gated by the user, by id:** HG-11 (the pin), HG-12 (tool contracts), HG-40 (the golden figures), HG-8 (signing),
  HG-10 (dependencies), C-53 (a new vocabulary family), and any game fact.

**HG-40, the golden figures, is a standing gate:** before `tests/integration/golden.test.ts`'s changed values reach
`main`, the user accepts the table of moved figures, each traced to the PoB code or data that moved it. A figure traced
to a PoB bug follows D-509 (U3): a bridge patch with its retirement test comes first, the golden value is the patched
one, and the table shows both. Where a patch isn't feasible in the port, the user may accept PoB's figure in the table
as a named D-509 exception, with a PG entry named in the test.

**The acceptance release.** The first release nobody studied that lands by this procedure is scored against §3's
targets in its record, and the result goes to the user, the stop rule applying. This is a standing duty: it may come
after this amendment closes.

**The fold rule** extends to upgrade records and to amendments built in more than two milestones (Appendix A.10):
- the approval commit enters the amendment's rows; each milestone's docs unit marks its rows built and lists the
  milestones built in the status line's parenthesis;
- a milestone a gate declines (M-33 on HG-41's no) is marked "declined"; one waiting on an open user decision is
  "deferred (HG-<n> open)"; both count as done for the parenthesis;
- while a later amendment is approved and this one is still open, the status line names the later one and keeps this
  one's milestone list (A.10);
- `tests/static/specSpine.test.ts` learns the list form, "declined", "deferred", the three statuses, that every
  `U-<tag>` row's file exists, and that every "done" row names its four gates.

**The texts:** the fold rule's three texts (the spine's front matter, `CLAUDE.md`'s "The spine never falls behind"
caution, and the handoff's "Every amendment build", `docs/build-guide/build-handoff-amendments.md`) say so.
`CLAUDE.md`'s "Upgrading the PoB2 pin" becomes this procedure's short form: the script first, then the kinds of work and
their gates, citing the standing rules as they are, and naming no v0.24.0 or v0.25.0 break, since it is what blind
agents read (§15).

Amends D-508 (the procedure around the script), D-509 (HG-40's exception route), HG-12 and the spine's standing-gates
paragraph (an upgrade's contract changes and golden values are granted in its record, before they reach `main`), the
fold rule (D-504's and D-525's parts), C-6.
New contract C-73 (§23).

## 14. D-537: the upgrade script's new steps

`scripts/pin-upgrade.mjs` keeps D-508's steps, tags only, takes the gate lock, and gains:
- the export on both trees, its shape checks and its diff, written into the report as the game-data part (the profile's
  diff is what gets committed);
- the vocabulary diff, each consumed name that is gone listed with where we use it;
- the shape probes (§10) with the symbol probe;
- fingerprints on the upvalue reads, mirrors and override (§10) with the patches';
- the dialect check and the compatibility check (§12);
- `scripts/pob-anchors.mjs render --write` and `check`, the anchors that no longer resolve listed;
- the tree count from the export's `meta` (the latest tree is the last of `treeVersionList`), so a new tree version is a
  judgment item;
- on native Windows, the gate step through `gate-compare.mjs`: only failures outside the Windows baseline are judgment.

Its report (amendment 16 Appendix A.4) gains a section per new step. It still commits nothing.

**Proof before M-32:** the script runs v0.23.1 → v0.23.1 (every step run, no judgment item outside the Windows
baseline) and, on a scratch branch removed after, v0.23.1 → v0.23.0, the rehearsal D-508 used, with each new step's
output recorded.

Amends D-508, C-6.

# Part II. M-32: the shake-down, and the decision point

M-32 is Phase 2 [design §6]: two real upgrades run by the procedure, measured, then the decision on the adapter. Only
the last port lands on `main`, squashed.

## 15. D-538: the shake-down

**The ports** (choice G, the user's HG-11 decision for v0.24.0):
1. **v0.24.0** on `upgrade/v0.24.0`, off `main` after M-31. Never merged: its record's status is "not merged
   (shake-down)".
2. **v0.25.0** on `upgrade/v0.25.0`, off `upgrade/v0.24.0`, so v0.24.0's work carries. It ends "ready to merge", where
   D-540's question is asked.
3. **The merge** (WU-183) lands the last port on `main` as squashed, signed commits (HG-8 with the user, D-48), so no
   commit on `main` pins v0.24.0 (U1). Both shake-down branches are kept as tagged refs, `shakedown/<tag>`, where each
   port's commits, their order and the evidence live.

The port draft's branch `pin/v0.25.0` stays as it is.

**The scoring key,** committed by the coordinator before the first port starts, in `docs/upgrades/scoring-key.md`: the
code root causes of the port draft's breaks (its §3–§14) and S-5's clusters, each tagged v0.24.0, v0.25.0 or either
[S-7 §1.5], non-breaks removed, and those M-31's structure absorbed marked "absorbed by M-31". The port draft's §15–§17
(the rule-changer index, the digests, `pob-gaps.md`) are listed apart, tagged "content", and not counted in the code
measure. A root cause is **named by a check** when an item of that check's report points at it; a tie between a check
and the gate goes to the check.

**Predictions first.** Before each port, the coordinator commits to `docs/upgrades/<tag>.md` which checks it expects to
flag what, and the expected hours and tokens. They are scored after.

**Blind porting agents** (U2):
- They work in an **isolated repository**: a folder outside the checkout, made by `git init` from an archive of the port
  branch's tree, with no shared objects or history. It leaves out the design, S-5 to S-8, this amendment, the work-log
  from this amendment's approval on, `docs/upgrades/` and the port draft. Its spine holds back every passage this
  amendment added (its rows, its guardrail, migration, criteria and constraint bullets, its state lines) but D-536's and
  D-537's rows, each replaced by "held back during the shake-down". It holds the code, `CLAUDE.md`'s procedure and the
  upgrade report.
- **Its mechanics:** the folder's first commit is the import. The agents commit on top of it and never edit the spine,
  which is the coordinator's; the coordinator replays their commits onto `upgrade/<tag>` (`git format-patch` from the
  import, `git am`), so the redacted spine never reaches the branch. The toolchain is the main checkout's `tools\`
  folder, read-only, on `PATH`: the one path outside the folder the log check allows.
- Their brief forbids reading outside that folder. Each agent's tool log is checked after for any other path outside
  it, another repository, or a git command reaching one; a contaminated agent's work is scored as not blind.
- **Who cuts the units:** blind triage agents propose them from the triage; the coordinator approves them and records
  every edit it makes to a brief, in the upgrade record. A root cause first named in the coordinator's edit scores
  "coordinator", not a check.

**What is measured,** per port, in the upgrade record:
- every file changed, tagged model, vocabulary, content, policy or coupling;
- each code root cause, and what first named it: a check, the gate, the coordinator, or "absorbed by M-31";
- hours (the agents' wall time and the coordinator's), subagent tokens, judgment items;
- the corpus diff, read against the release's changes.

**The scoring.** A scorer agent that took no part in the ports compares each port's root causes with the scoring key
and reports what the checks named first, what they missed, and what the port found that the key didn't. Phase 2's
measures are a shake-down: the checks were designed knowing these breaks, so they are not the acceptance (§13's
acceptance release is).

**The weapon-set model change** (about 16 h [S-7 §1.6]) is tagged "model" and counted apart, so it doesn't blur the
coupling measure.

## 16. D-539: the questions carried from the port draft

The port draft's open questions are asked when a port or M-34 reaches them, not before [design §8 H]. Each is put to
the user with the port draft's recommendation and what the work found, and its answer goes to the agents as a
requirement in their brief:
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
- **S-5's other questions** [S-5, "Open questions for the user"], where the work meets them.

A question nothing reaches stays open and is listed in the last upgrade record; M-34's units ask any still open.

## 17. D-540: the newest release at the shake-down's end

The port draft's M: PoB2 v0.25.0 has 1.0's tree but none of 1.0's 146 new gems or 43 uniques, and few of its new bases
[S-5]. If a newer PoB2 release has come out by the time v0.25.0's port is ready to merge, the coordinator asks the user
whether to port it too (its own HG-11). If yes, it is ported on `upgrade/<tag>` off `upgrade/v0.25.0` by the same
procedure, the merge lands it instead, and v0.25.0's record reads "not merged (shake-down)" (U7). **It is the first
held-out measure:** nobody studied it, so its record is scored against §3's targets.

## 18. D-541: the decision point, the adapter

**The evidence** [design §6, S-8 K4], held out from the adapter's design:
- **The replay of v0.15 → v0.16** (choice M), the 0.5 launch, an interval no survey scored against the bridge.
  Read-only, on a scratch clone from GitHub: for each function and data change PoB made in that interval
  (`S-7-probes/churn.mjs` and `datachurn.mjs`), the replay finds the bridge's touches of it today (the ratchet's scanner,
  the line classifier, the mirror registry) and marks each avoided, confined or unchanged by the adapter, by S-7 §1.6's
  method. A scorer agent that has not seen S-6's operation list does the marking.
- **Phase 2's coupling-tagged hours** that the adapter's modules would have held.
- **D-540's upgrade record**, if it exists.

**The rule.** The coordinator states the adapter's expected saving per upgrade and its cost, each in hours and tokens.
It goes ahead only if the saving repays the cost within about three upgrades.

**HG-41:** the user decides, on the coordinator's costed case. A no marks M-33 "declined" (WU-185 writes it), and the
ratchet and fingerprints hold the line.

# Part III. M-33: the adapter, only on HG-41's yes

## 19. D-542: the adapter

[design §5.6, S-6 S3 §5]

**The boundary.** `pob-api/Engine/` (Session, Calc, Tree, Items, Skills, Config, Loadouts, Data, Trade, Patches,
Compat, Power) is the only Lua that names a PoB global, class, field or data table, `_G` and `rawget(_G, …)` included.
About 95 operations return plain tables in our model. The ratchet's count outside `Engine/` falls to zero, slice by
slice, but for the listed exceptions.

**PoB objects cross only in listed zones:**
- `Engine/Power` holds node power's search and the compile's tree checks, which need `PassiveSpec`'s per-allocation
  fields (`path`, `depends`, `modKey`, `allocMode`) on live and scratch specs [S-6 S3 §5, S-8 K5];
- a test-mode guard walks each operation's result and fails on a PoB class metatable outside the zones.

**Node power's iteration order** becomes an explicit, tested contract before anything moves: `run_pass` relies on
`pairs(spec.nodes)` order, since `modKey` twins are cached first-measured (`NodePower.lua`:625–640), and a plain-table
copy changes that order at about a third of positions [S-8, `S-8-probes/order.lua`].

**Live operations with feature detection are the default,** as `construct()` does. The file form is used for the item
set's weapon flag in measures, at its measured cost (4 to 8 times a flip [S-6 S1 §4]), and may be used for one load per
compile if that option is ever taken [design §4], never per edit. Every load re-applies the state a reload loses: the
switched marks, the main and minion indices, manual level mode; `Session.loadXml` has a contract test for it.

**Each compatibility shim names its pin range** in `Compat`. A static test fails on a shim whose range has ended.

**What stays outside `Engine/`:** `bootstrap.lua` and `ParseFixes.lua`; TestOps (§11), the test-only surface; D-509's
retirement tests; the vanilla probes, the exporter and `pin-compat.lua`.

**The slices,** each landing green against the corpus and lowering the ratchet:
1. Session, Config, Trade, Patches;
2. Calc, Tree, Power, Data, Loadouts;
3. Items and Skills, after choice D is settled (HG-42). While HG-42 stays open, slice 3 is "deferred (HG-42 open)".

New contract C-76 (§23), conditional on HG-41.

# Part IV. M-34: the 1.0 content

## 20. D-543: the knowledge on the 1.0 tree

The port lands the rule-changer rewrite and the anchors the gate checks (U4, §13). M-34 does the rest, after the merge
[S-5 E]:
- **The rule-changer index** (D-401): a verifier reads a sample of the port's rewritten entries (amendment 8 §3's
  review); new mechanics' families go through C-53.
- **PoB's gaps** (`pob-gaps.md`): the entries PoB fixed marked as such (likely PG-99, PG-106, PG-110, PG-111 and PG-55,
  each re-checked); the entries whose nodes were reworked re-read (PG-15, PG-16, PG-45, PG-67, PG-84); Megalomaniac's
  empty unique, a new entry if the port didn't add one.
- **The pattern library** (`patterns.md`) and game knowledge's references, re-read against the 1.0 tree.
- **The carried questions still open** (§16), its G and L among them, asked.
- **Not here** (the port draft's choice L): the campaign's Acts 5 and 6, the Arbiter of Divinity as benchmark, the
  waystone table, the uncut gem levels. The pin can't supply them.

It changes no tool. Its rows can reach the user only through C-53 and game facts.

# Part V. M-35: the canary

## 21. D-544: the canary on PoB's `beta`

[design §5.8, S-7 §1.8] Choice J: weekly, local.
- **Its own entry point,** `scripts/pob-canary.mjs <ref>`, not `pin-upgrade.mjs`:
  - it clones `beta` (or the ref given) from GitHub into the server's state folder, `<stateDir>/canary/`, outside the
    checkout, at a recorded commit, and writes that tree's export there too;
  - it runs the shape probes, the export with its diff and vocabulary diff, and the contract tests against that tree
    (the engine started with `POB_ALLOW_UNPINNED`, `src/engine/pinCheck.ts`:23); and, beyond the design's list, the
    symbol probe, the fingerprints and the compatibility check, which cost nothing more. Its Jest run reads and writes
    the clone's export folder under `<stateDir>/canary/`, never `vendor/.pob-export/`;
  - every child process runs from a temporary cwd with `spawnServer`'s safe env: trade and poe.ninja off, temporary
    `POB_DIRECTORY` and `XDG_STATE_HOME`, no `.env`;
  - it never touches `vendor/`, `pob-pin.json` or any file in the checkout;
  - it takes the gate lock, so it never runs beside a gate;
  - it writes `<stateDir>/canary/report.md` and `report.json` (Appendix A.9).
- **Its findings are a pre-triaged work list,** not code on `main`. Code lands when a change ships in a release, or on
  the user's say-so.
- **It is read:** `CLAUDE.md` tells a coordinator session to read the report when it is newer than the last upgrade
  record, and the release-day step reads it (§13).
- **The host** (HG-43): a Windows scheduled task the user creates, weekly, after PoB's Tuesday push of `beta`. A cloud
  task would clone the repository off the machine, so it isn't the default.
- It fetches only from GitHub, read-only; no cookie, no other host.

For this upgrade it would have shown up to 52 h of work about three months early [S-7 §1.8]. The launch half still
arrives with the release.

Amends D-508 (its checks run from a second, read-only entry point; the upgrade itself stays tags only). New contract
C-75 (§23).

## 22. D-545: the roadmap and the documents

**The roadmap** (choice H): this amendment is 17. D-506's 17 (review, discovery and research) becomes 18, and its 18
(the server in the plugin, its setup, the slice folds and the live test) becomes 19. The approval commit rewrites every
spine passage and slice line that names them, each row marked "amended by D-545" (D-496). Found at drafting: D-136,
D-185, D-499, D-504, D-506, D-525, C-57's block, HG-15, HG-37, R-114, R-115, R-129, the spine's §4 slice lines, its
state and next-step lines, amendment 15's non-goals line and the constraint lines; and eleven lines in five slices
(01, 02, 03, 04, 05). The approval commit searches again and takes every mention of D-506's 17 or 18, not only these.
D-525's "notes in 01 and 02, folded at amendment 18" reads 19; the notes this amendment adds to 01 and 02 are
notes too, folded with the rest at amendment 19. Nothing else in the roadmap moves.

**The documents,** each milestone's docs unit:
- the spine: this amendment's rows as built, the upgrade-record table, the fold rule's forms and its three texts;
- `CLAUDE.md`: the gate note and the gate lock (D-528), the engine-tests caution (D-529), the procedure (D-536), the
  canary's report (D-544), the fold-rule caution;
- the handoff, `docs/build-guide/build-handoff-amendments.md`: its "Every amendment build" text (D-536);
- the slices: notes in 01 (the export, the readers, the tree policy, the tree tools' refusal) and 02 (the compile's tree
  version, the corpus);
- `docs/stabilization/grounding/`'s PoB internals sheet: the coupling checks and, if built, the adapter.

Amends D-506, D-525.

# Part VI. Contracts, costs, work units and criteria

## 23. The contracts

**New:**

| Id | Contract | Milestone | Defined in |
|---|---|---|---|
| C-67 | **The export:** `scripts/pob-export.lua` and `.mjs`; its sections and `schemaVersion`; the key (commit, sources hash, schema); `vendor/.pob-export/<key>/` and `current.json`; the check after the handshake, in Jest's setup and in `pinCheck`; the export-reading tools disabled with a hint on failure; the committed profile `data/pob/export-profile.json` with the vocabulary inventory and the jewel sockets | M-31 | §6, Appendix A.2, A.3 |
| C-68 | **The corpus:** `scripts/corpus.mjs capture` and `diff`, a Jest project outside the default run; `tests/fixtures/corpus/`; the normalization rules, each named; the listed changes; the baseline capture | M-31 | §4, Appendix A.1 |
| C-69 | **The Windows gate and the gate lock:** `tests/fixtures/windows-baseline.json`; `scripts/gate-compare.mjs`; `pnpm run gate`; `scripts/gate-lock.mjs`, its one path per machine outside every checkout, and its re-entry for a holder's children through `IDEAL_UMBRELLA_GATE_LOCK` | M-31 | §5, Appendix A.4 |
| C-70 | **Anchors:** the anchor grammar; `scripts/pob-anchors.mjs check` and `render`; the maintained and history lists by path; the stamp; `pobAnchor` | M-31 | §9, Appendix A.5 |
| C-71 | **The coupling checks:** the shape probes; `scripts/pob-mirrors.json` and the fingerprints on mirrors, upvalue reads and the override; `scripts/pob-reads.lua` and `tests/fixtures/pob-reads.json` with its reason entries | M-31 | §10, Appendix A.6 |
| C-72 | **The test surface:** `pob-api/API/TestOps.lua` under `POB_API_TEST_ACTIONS=1`; `__test_eval`'s exception list; the contract tests and their coverage test | M-31 | §11 |
| C-73 | **The upgrade record:** the spine's `U-<tag>` table and its three statuses; `docs/upgrades/<tag>.md`; the gates it carries; the scoring key | M-31 | §13, §15, Appendix A.7 |
| C-74 | **The compatibility state:** `scripts/pin-compat.lua` and `.mjs`; the state dumped; the re-saves and their key; the dialect test | M-31 | §12, Appendix A.8 |
| C-75 | **The canary:** `scripts/pob-canary.mjs`; `<stateDir>/canary/`; its report | M-35 | §21, Appendix A.9 |
| C-76 | **The adapter:** `pob-api/Engine/`, its zones and operations, the guard, the shim ranges (only on HG-41's yes) | M-33 | §19 |

**Modified** (each delta in its section): C-2 (`new_build`'s and `create_spec`'s tree-version parameter, TestOps under
the test gate, §8, §11); C-6 (the procedure, the probe's shape section, the script's new steps, §10, §13, §14); C-33
(`versionNotes`, §8); C-41 (the compile honours the plan's tree version, §8); C-43, the path tools' block (D-360,
D-364) and D-81 for `compare_trees` and `analyze_build` (the versions served, the refusal and the default, §7); C-46
(`add_item`'s jewel slots from the profile, §7); C-60 (fingerprints beyond patches, §10); C-62 (`plan_from_build`'s
"keep", §8). Phase 2's contract changes are each upgrade record's, under its HG-12 grant.

**Relied on unchanged:** C-17 (`buildFileWriter`), C-49 (the price tools), C-53 (the vocabulary and the pattern
library, at the user's approval).

## 24. Costs

Estimates in the harness's subagent token counts [design §7]. The spikes cost about 1M, the design's review about
0.75M, and this amendment's light review about 0.79M.
- **M-31:** the corpus, the baseline, the lock and the repairs, 0.5M to 1M; the export, the readers, the tree policy, the
  anchors (about 750 citations), the checks, the test surface, the dialect and the procedure, 3M to 5M.
- **M-32:** two ports with the weapon-set model change (about 16 h), the rule-changer rewrite (200k to 300k) and the
  scoring, 4.5M to 7.5M; the replay and the decision, about 0.5M; D-540's port, if any, about 1M to 2M more.
- **M-33,** if built: 4M to 6M.
- **M-34:** 1M to 2M.
- **M-35:** about 0.5M.

## 25. Work units

**The approval commit** (the coordinator's, before WU-169): this amendment's rows enter the spine as approved (D-526…
D-545, C-67…C-76 and the modified contracts' notes, M-31…M-35, WU-169…WU-197, AC-W163…AC-W200, R-131…R-144,
HG-40…HG-43, the HG-12 grant of §29); each row an Amends line names gains its "amended by" mark (D-496); D-545's
renumbering is applied to the rows §22 lists; the work-log gains this session's entry; the status line reads "Folded
through amendment 17 (approved; as built through 16)".

**Skill revisions:** none. The stage text that changes is wording (R1b's and `plan-reference.md`'s tree version). No
run-log field or step changes.

**Where the units run:** in worktrees off `main` with signing off (M-31, M-33, M-34, M-35); M-32's ports in isolated
repositories, their commits fetched into the shake-down branches. The main checkout stays on the pin `main` names, so
the user's registered server keeps working.

### M-31: the oracle, the data and the checks

| Unit | Kind | What | Depends on | Decisions | Criteria |
|---|---|---|---|---|---|
| WU-169 | build | Phase 0's repairs and the gate: the Windows baseline, `gate-compare.mjs`, `pnpm run gate`, the gate lock, `CLAUDE.md`'s gate note; `pin-upgrade.mjs`'s mise-free change from the stash, with new tests; `leagueDigest.test.ts`:611's env | — | D-528 | AC-W163, AC-W164 |
| WU-170 | build | The corpus: the Jest project, `corpus.mjs`, the normalization rules and PG-116's reading, the 0_4 plan and build fixtures, the build with no tree version, the listed changes' calls, the scripts' outputs; captured on the old pin and committed | WU-169 | D-527 | AC-W165, AC-W166 |
| WU-171 | build | The export: `pob-export.lua` and `.mjs`, its sections, key and regeneration, the failure route, determinism, shape checks, vocabulary inventory, the profile; `CLAUDE.md`'s engine-tests caution | WU-170 | D-529 | AC-W167, AC-W168 |
| WU-172 | build | The readers on the export: the tree service and its tools, `fileReader`, `leagueOverlay`, the label readers, the jewel slots, the scripts, the tests that parse PoB source | WU-171, WU-173 | D-530 | AC-W169, AC-W170 |
| WU-173 | build | The tree-version policy: the sites and the bridge parameter, the unserved-version defect, `versionNotes`, `plan_from_build`'s "keep", R1b's and `plan-reference.md`'s wording | WU-170 | D-531 | AC-W171 |
| WU-174 | build | Anchors: the grammar, `pob-anchors.mjs`, the maintained cites rewritten, the history stamped, `pobAnchor` and the 22 test files | WU-172, WU-176 | D-532 | AC-W172, AC-W173 |
| WU-175 | build | The coupling checks: the shape probes, `pob-mirrors.json` and the new fingerprints, the ratchet's scanner, counts, reasons and test | WU-173 | D-533 | AC-W174, AC-W175 |
| WU-176 | build | The test surface: `TestOps.lua`, the 47 files moved off `__test_eval` but the exceptions, the static test; the contract tests and their coverage test | WU-172, WU-175 | D-534 | AC-W176, AC-W177 |
| WU-177 | build | The dialect and compatibility check: `pin-compat.lua` and `.mjs`, the re-saves and their key, the dialect test, the ignored-attribute list, the idempotence test; v0.23.0 staged with `fetch-pob.mjs <tag> <commit> <dest>` | WU-171 | D-535 | AC-W178, AC-W179 |
| WU-178 | build | The procedure and the script: the upgrade record's form, statuses and table, the scoring key's form, the fold rule's forms and three texts, `specSpine.test.ts`, `CLAUDE.md`'s procedure; `pin-upgrade.mjs`'s new steps; the run to itself and the rehearsal | WU-169…WU-177 | D-536, D-537 | AC-W180, AC-W181 |
| WU-179 | docs | M-31's acceptance and documents: the corpus diff with only §4's listed changes, then the re-capture committed; the fresh-clone check; the spine's M-31 rows as built, the status line's middle step | WU-169…WU-178 | D-545 | AC-W182 |

WU-169 goes first, then WU-170. WU-171 and WU-173 then run in parallel; WU-177 follows WU-171, and WU-172 follows both
WU-171 and WU-173, since both edit `src/services/fileReader.ts` and `src/server/toolSchemas.ts`. WU-175 follows WU-173,
so the ratchet's counts include the policy's bridge changes; WU-176 follows WU-172 and WU-175, so a test file that both
parses PoB source and calls `__test_eval` is rewritten by WU-172 first and by WU-176 after it merges. WU-174 runs last
of the build units but WU-178, after WU-172's and WU-176's test rewrites.
**M-31's gate** passes when AC-W163 to AC-W182 hold, `pnpm build` exits 0 and `pnpm run gate` exits 0 (or `mise run
test` exits 0 on Linux), the corpus diff shows only §4's listed changes, and a clean clone sets up and serves:
`scripts/fresh-clone-check.sh` on Linux, or on native Windows a fresh worktree through `pnpm run setup:windows` then
`pnpm run smoke`. M-31 lands on `main`, signed with the user (HG-8).

### M-32: the shake-down, and the decision point

| Unit | Kind | What | Depends on | Decisions | Criteria |
|---|---|---|---|---|---|
| WU-180 | the coordinator, with agents | The scoring key committed; the isolated-repository script; v0.24.0: the predictions committed, `upgrade/v0.24.0`, the script, blind agents, the carried questions as met, the record "not merged (shake-down)", `shakedown/v0.24.0` | M-31 | D-538, D-539 | AC-W183 |
| WU-181 | the coordinator, with agents | v0.25.0 on `upgrade/v0.25.0` off v0.24.0's branch, the same way, to "ready to merge": the rule-changer rewrite and the anchors done, a PoB bug behind a moved figure patched first; D-540's question asked | WU-180 | D-538, D-539 | AC-W184 |
| WU-182 | the coordinator, with agents | Only if the user says yes at D-540: the newer release's HG-11, its port off `upgrade/v0.25.0` to "ready to merge"; v0.25.0's record "not merged (shake-down)" | WU-181 | D-540 | AC-W185 |
| WU-183 | the coordinator, then the user | The merge: HG-12's grant, HG-40's table, the gate, the corpus diff read call by call and the re-capture, the squashed landing signed with the user (HG-8), the tagged refs | WU-181 (WU-182 if run) | D-536, D-538 | AC-W186 |
| WU-184 | the coordinator's scorer | Both ports (and D-540's) scored against the key; the measures against §3's targets, D-540's as held out | WU-183 | D-538, D-540 | AC-W187 |
| WU-185 | the coordinator, then the user | The replay of v0.15 → v0.16; the costed case; HG-41; M-33 marked "declined" on a no | WU-184 | D-541 | AC-W188 |
| WU-186 | docs | M-32's documents: the spine's pin rows (D-2, D-107, D-140, A-12, HG-15, R-25 as the landing record lists), the upgrade-record rows, M-32's rows as built | WU-185 | D-545 | AC-W189 |

**M-32's gate** passes when AC-W183 to AC-W189 hold (AC-W185 reading "not run" when no newer release came) and the
landed tree passes M-31's gate form, the corpus clause read as AC-W186 says. The units inside each port are recorded in
its upgrade record; each lands green against its own failures.

### M-33: the adapter, only on HG-41's yes

| Unit | Kind | What | Depends on | Decisions | Criteria |
|---|---|---|---|---|---|
| WU-187 | build | The ground rules: node power's iteration-order contract and test; the test-mode guard; the boundary test; the shim-range test; `Engine/`'s skeleton | HG-41 yes | D-542 | AC-W190 |
| WU-188 | build | Slice 1: Session, Config, Trade, Patches; `Session.loadXml`'s contract test | WU-187 | D-542 | AC-W191 |
| WU-189 | build | Slice 2: Calc, Tree, Power, Data, Loadouts | WU-188 | D-542 | AC-W192 |
| WU-190 | the user, then build | Choice D settled (HG-42); slice 3: Items and Skills. "Deferred (HG-42 open)" until then | WU-189 | D-542 | AC-W193 |
| WU-191 | docs | M-33's documents; the ratchet's final counts | WU-190 (or its deferral) | D-545 | AC-W194 |

Each slice lands on its own, signed (HG-8), when the corpus diff is empty and the ratchet's counts fell.

### M-34: the 1.0 content

| Unit | Kind | What | Depends on | Decisions | Criteria |
|---|---|---|---|---|---|
| WU-192 | build | The rule-changer index's review sample; new families through C-53; the carried questions still open | WU-183 | D-543 | AC-W195 |
| WU-193 | build | `pob-gaps.md`, `pob-upstream.md`, the pattern library and game knowledge's references on the new pin | WU-183 | D-543 | AC-W196 |
| WU-194 | docs | M-34's documents | WU-192, WU-193 | D-545 | AC-W197 |

### M-35: the canary

| Unit | Kind | What | Depends on | Decisions | Criteria |
|---|---|---|---|---|---|
| WU-195 | build | `pob-canary.mjs`, its folder and report, the safe env, the lock, `CLAUDE.md`'s read note | WU-183 | D-544 | AC-W198 |
| WU-196 | the user, then the coordinator | The scheduled task (HG-43); the first scheduled run's report read and recorded | WU-195 | D-544 | AC-W199 |
| WU-197 | docs | The last unit: every row as built, declined or deferred; the status line's parenthesis dropped | the last of M-33…M-35 | D-545 | AC-W200 |

## 26. Acceptance criteria

### M-31

- **AC-W163 (the Windows gate and the lock; WU-169).** `windows-baseline.json` lists each platform failure on `main` by
  suite and test name with a reason; `gate-compare.mjs` exits 0 on the full run, exits 1 naming a failure not in the
  baseline (a fixture Jest JSON with one added), and lists a baseline entry that passed. `gate-lock.mjs`, on a
  temporary lock path, refuses a second holder started from another folder while a live lock is held, naming its
  process and folder; lets a child whose `IDEAL_UMBRELLA_GATE_LOCK` names the live holder proceed; and replaces a lock
  whose process is dead. Its default path is outside the checkout and doesn't follow `XDG_STATE_HOME`. `CLAUDE.md`'s
  gate note names `pnpm run gate` and the lock. Unit tests.
- **AC-W164 (Phase 0's repairs; WU-169).** `pin-upgrade.mjs` runs its steps with no mise on `PATH` (its tests, with a
  fake `PATH`); `pob-pin.json` and the pin literals in `tests/unit/pobPin.test.ts` and
  `tests/integration/protocol.lua.test.ts` still name v0.23.1; `testSpawnEnv.test.ts` passes.
- **AC-W165 (the capture; WU-170).** `corpus.mjs capture` records every call of `tool-calls.json`, each read tool over
  each fixture build, the compile records, node power's ranks, the trade queries, the saved builds, the four scripts'
  outputs and the listed changes' calls (the Ritualist search, the build with no tree version and the unserved version
  among them), so each of §4's listed changes has a call that shows it; every HTTP request goes through `fixtureFetch`
  (a test with a request missing from the fixtures fails), the cwd and state folders are temporary, and the user's
  builds folder isn't read.
- **AC-W166 (the diff; WU-170).** On the old pin, `diff` right after `capture` is empty; a fixture change to one tool's
  reply shows as that call's difference; each normalization rule has a test showing what it hides and that a figure is
  not hidden.
- **AC-W167 (the export; WU-171).** On the old pin the export writes every section; two runs give the same bytes; the key
  changes with the commit, the sources and the schema; a stale export is regenerated after the handshake (the handshake
  not waiting on it) and in Jest's setup, and `pinCheck` reports it; a section made to fail is reported and the others
  written; with the exporter made to fail, the export-reading tools are disabled with a hint and the rest serve; the
  export's tests skip under `POB_SKIP_ENGINE=1`, and `CLAUDE.md`'s engine-tests caution says so.
- **AC-W168 (the export's checks; WU-171).** The shape checks pass on the old pin and each fails naming its section when
  a fixture breaks it (an unknown base name, an option the bridge writes removed, a config var in a plan that doesn't
  exist, a socketable field gone); the profile is committed and regenerates identically; the vocabulary diff of two
  fixture profiles lists a removed output key with where we use it.
- **AC-W169 (the readers; WU-172).** No file under `src/`, `skills/` or `scripts/` reads a PoB source path (`TreeData/`,
  `Data/`, `Modules/`, `GameVersions.lua`) but the readers §6 lists (a static test, its exemptions by name); the tree
  tools serve exactly the export's versions and refuse another by name; `analyze_build` takes the pin's latest;
  `TREE_JEWEL_SOCKETS` equals the profile's; the tests that parsed PoB source read the export through the helper.
- **AC-W170 (the scripts; WU-172).** `league-digest.mjs --reflag`, `rules-index.mjs candidates`, `check-run.mjs`'s base
  and unique rules and `overlay.mjs` give on the export what the corpus recorded from the source, but for §4's listed
  tree differences; with no export, `check-run.mjs` skips those rules with its stated line and the others stop naming
  the missing export.
- **AC-W171 (the tree policy; WU-173).** The 0_4 plan compiles on 0_4 (`compile_check`'s tree, `new_build`'s class check
  and first spec, `create_spec` and the lookups' node table at 0_4), its record's `versionNotes` naming 0_4 and the
  pin's latest without a flag; a 0_5 plan's record is unchanged; a plan naming an unserved version fails the compile
  check naming the versions served; `plan_from_build` on the 0_4 build gives today's result with "newest" and stays on
  0_4 with "keep". Engine tests.
- **AC-W172 (anchors; WU-174).** `pob-anchors.mjs check` passes on the maintained list and fails on a fixture with an
  unresolvable, ambiguous or misrendered anchor, naming each; every file on the history list carries its stamp, and no
  file is on both lists.
- **AC-W173 (tests' anchors; WU-174).** No test indexes a PoB file by a literal line number (a static test); the 22
  files use `pobAnchor`.
- **AC-W174 (the probes and fingerprints; WU-175).** Each shape probe passes on the old pin and fails on a fixture that
  breaks it; every mirror, Lua or TypeScript, the two upvalue reads and the `deflectChance` override have fingerprints,
  and a changed line inside one fails naming it and the file, as D-509's test does for patches.
- **AC-W175 (the ratchet; WU-175).** `pob-reads.json` equals the scanner's counts on `main`; adding a PoB global read to
  a module fails the static test, and passes with a reason entry; `_G.x` and `rawget(_G, 'x')` count.
- **AC-W176 (the test surface; WU-176).** Only the listed files name `__test_eval` in code (a static test); TestOps
  answers only under `POB_API_TEST_ACTIONS=1`.
- **AC-W177 (contract tests; WU-176).** Every action in `src/engine/schemas.ts`' list and every TestOps operation has a
  contract test on a synthetic build checking its reply's shape (a static test fails on one without); none asserts a
  calculated figure.
- **AC-W178 (the dialect; WU-177).** On the old pin, each fixture and its re-save give our readers the same model; the
  re-saves' key changes when a fixture does; the ignored-attribute list is written, and its difference from another
  list is what the report shows.
- **AC-W179 (the compatibility check; WU-177).** `pin-compat.mjs` on the old pin against itself reports nothing; against
  v0.23.0, staged with `fetch-pob.mjs`, it runs and reports each difference by fixture and loadout, the active weapon
  set and the groups included among the fields. That half fetches from GitHub, so it is a recorded run outside Jest
  (D-34), its output kept in WU-177's commit. The fixtures hold a build with a skill group bound to weapon set 2; the
  idempotence test names `slot` as its known miss.
- **AC-W180 (the procedure; WU-178).** `specSpine.test.ts` accepts the status line's milestone list, "declined",
  "deferred" and the three record statuses, and fails on a `U-<tag>` row without its file or, when done, without its
  four gates; the fold rule's three texts say the same; `CLAUDE.md`'s procedure names the script, the release-day step,
  the kinds of work and the gates by id, and no v0.24.0 or v0.25.0 break.
- **AC-W181 (the script; WU-178).** v0.23.1 → v0.23.1 runs every step, new ones included, with no judgment item outside
  the Windows baseline; v0.23.1 → v0.23.0 on a scratch branch runs every step and its report holds a section per new
  step; the script refuses while the gate lock is held; each run's time is recorded.
- **AC-W182 (M-31's acceptance; WU-179).** The corpus diff against WU-170's capture shows exactly §4's listed changes,
  each present; the re-capture is committed; the clean-clone check passed; the spine's M-31 rows read built and the
  status line names M-31 in its parenthesis.

### M-32

- **AC-W183 (v0.24.0; WU-180).** The scoring key was committed before the first agent started; the isolated repository
  holds none of the left-out files, no history, and the spine's held-back rows; `docs/upgrades/v0.24.0.md` holds the
  predictions (committed before the port's first agent started, by `shakedown/v0.24.0`'s commit order), the triage, the
  units and the coordinator's edits, each file's tag, each root cause's first finder, hours, tokens, judgment items and
  the tool-log check; its status is "not merged (shake-down)".
- **AC-W184 (v0.25.0; WU-181).** Its record holds the same, the carried questions asked and answered; the port's gate
  passes on its branch, the rule-changer index and the anchors included; each moved golden figure traced to a PoB bug
  has its patch and retirement test, or is listed for HG-40 as an exception; D-540's question was asked.
- **AC-W185 (the newer release; WU-182).** "Not run" when no newer release came or the user said no; otherwise its record
  holds the same as AC-W184 and v0.25.0's reads "not merged (shake-down)".
- **AC-W186 (the landing; WU-183).** `main` pins v0.25.0 or D-540's release, through squashed, signed commits, none of
  which pins v0.24.0; the shake-down branches are tagged; the landing record holds HG-12's grant, HG-40's table with the
  user's acceptance and HG-8's signing, covering everything since `main`'s pin; the gate passes; the corpus diff is read
  call by call in the record, each difference traced to a release change or a carried answer, and the re-capture is
  committed.
- **AC-W187 (the score; WU-184).** The scorer's report lists, per port, the root causes, what named each first, what the
  key has that the port missed and the reverse, and the measures against §3's targets; D-540's port, if any, is scored
  as held out.
- **AC-W188 (the decision; WU-185).** The replay's report marks each v0.15 → v0.16 change touched by the bridge as
  avoided, confined or unchanged, by a scorer who hadn't seen S-6's operations; the costed case states saving and cost
  in hours and tokens; HG-41's answer is recorded, and on a no M-33's rows read "declined".
- **AC-W189 (M-32's documents; WU-186).** The spine's pin rows name the landed pin; the upgrade-record table holds each
  record with its status; M-32's rows read built.

### M-33

- **AC-W190 (the ground rules; WU-187).** Node power's ranked output on the fixtures is unchanged when the iteration
  order is made explicit; the guard fails on a PoB object returned outside the zones; the shim-range test fails on an
  ended range.
- **AC-W191 (slice 1; WU-188).** The corpus diff is empty, the ratchet's counts outside `Engine/` fell, the boundary test
  passes for the modules moved, and `Session.loadXml`'s contract test shows the switched marks, the indices and manual
  level mode re-applied after a load.
- **AC-W192 (slice 2; WU-189).** As AC-W191's first three clauses, for slice 2's modules.
- **AC-W193 (slice 3; WU-190).** HG-42's answer is recorded before the slice starts; then as AC-W191's first three
  clauses; or the slice reads "deferred (HG-42 open)".
- **AC-W194 (M-33's documents; WU-191).** The ratchet's counts outside `Engine/` are zero, but the listed exceptions and
  a deferred slice's modules; the spine's M-33 rows read built or deferred.

### M-34

- **AC-W195 (the index; WU-192).** A verifier's sample of the port's rewritten entries is recorded with its findings
  resolved; every new family went through C-53; the carried questions left open are asked and their answers recorded.
- **AC-W196 (gaps and patterns; WU-193).** Every PG entry citing PoB resolves by anchor on the new pin; each entry PoB
  fixed says so with the release; `pob-gaps.md`'s and `pob-upstream.md`'s pin statements name the new pin.
- **AC-W197 (M-34's documents; WU-194).** The spine's M-34 rows read built.

### M-35

- **AC-W198 (the canary; WU-195).** On a fixture ref (a `file://` clone of `vendor/`'s checkout, so no test reaches the
  network), the canary runs every check, writes both report files under the state folder, and leaves the checkout
  unchanged: `git status` clean, `git -C vendor/PathOfBuilding-PoE2 status` clean, and `vendor/.pob-export/`'s hash
  the same before and after (`vendor/` is ignored by the checkout's git); starts its children with the safe env, and
  refuses to start while the gate lock is held; `CLAUDE.md` carries the read note.
- **AC-W199 (the host; WU-196).** The user's scheduled task ran once on `beta`; its report was read in a coordinator
  session and its findings recorded.
- **AC-W200 (the last unit; WU-197).** Every row of this amendment reads built, declined or deferred; the status line
  reads "Folded through amendment 17".

# Part VII. Migration, risks, gates and the user's choices

## 27. Migration and compatibility

- **The main checkout now** is on `design/pob-upgrades` with `vendor/` at v0.23.1, so the registered server works on the
  old pin. The stash keeps v0.25.0's pin values (unused: Phase 2 runs the script afresh) and the mise-free path, which
  WU-169 takes alone. `pin/v0.25.0` keeps the port draft and is never merged.
- **Plans.** No schema change. A plan keeps compiling on its own tree version (D-531); one naming a version the pin
  doesn't ship is refused by the compile check. Records written before M-31 stay readable; their `versionNotes` keep
  their old wording.
- **The tree tools** stop answering for a version PoB doesn't ship, by name; before, they answered with another version's
  graph. Their 0_5 graph loses nodes 30100 and 38813, which the engine never had.
- **Without LuaJIT** the export-reading tools are disabled with a hint, as the engine tools are today.
- **Run folders** resume as today; no skill revision changes.
- **PoB files** the server writes after M-32 carry v0.25.0's forms; PoB migrates older files itself on load
  [S-7 §1.4].
- **Rollback.** M-31's units each revert on their own, the corpus last. M-32's landing returns to v0.23.1 only as a
  whole. M-33's slices revert one by one. M-34 is documents and data; M-35 is a script and a scheduled task the user
  removes.

## 28. Risks

| Id | Risk | Rating | Mitigation |
|---|---|---|---|
| R-131 | The corpus can't be normalized well enough to diff, so parity is argued, not shown; PoB's layout-dependent figure (PG-116) moves under a refactor that changes nothing | medium | Only timings, paths, dates and ids are normalized, each rule tested (AC-W166); a moving figure is a finding, but a difference confined to PG-116's figures, shown by its probe to follow layout, is recorded and accepted at the user's word, not a stop-rule cause (§4); the gate and the golden tests stay beside it |
| R-132 | The export becomes the new thing that breaks at an upgrade | medium | Its own minimal boot; independent sections, reported, not fatal; the key check; the canary runs it weekly on `beta` |
| R-133 | The checks miss a class of change, as revision 0's compatibility check missed `slot` | medium | The held-out measures (D-540's release, the replay, the acceptance release) count the root causes a check named first |
| R-134 | The adapter decision is argued from contaminated evidence | medium | The replay of an interval no survey scored, by a scorer who hasn't seen the operation list; D-540's release |
| R-135 | Blind porting agents learn the breaks anyway | medium | The isolated repository: no history, the evidence and the amendment left out, the spine's rows held back, the procedure written without the breaks; every tool log checked; the coordinator's edits scored as its own |
| R-136 | Phase 2's weapon-set model change dominates and blurs the measure | low | Its files tagged "model" and counted apart |
| R-137 | A PoB release with 1.0's gems lands mid-M-32 | high | D-540: ported by the same procedure, under its own HG-11, and it becomes the first held-out measure |
| R-138 | v0.25.0's leech collapse or max-hit drops are PoB bugs [S-5 D] | medium | HG-40 with D-509: each figure traced to code first; a bug is patched with its retirement test before the golden value changes, or accepted by the user as a named exception |
| R-139 | Moving the readers to the export changes answers beyond §4's list | medium | The corpus diff fails on any unlisted difference (AC-W182) |
| R-140 | An anchor resolves to the wrong place (7% of cites re-located ambiguously by their text [S-6 S3 §3]) | low | `check` fails on an anchor that resolves twice; a function anchor is preferred |
| R-141 | The Windows baseline hides a new failure in a suite that already fails | low | Keyed by test name, not suite; a passing entry must be removed (AC-W163) |
| R-142 | Five milestones, one conditional, and the new fold forms leave the spine out of step | low | `specSpine.test.ts` learns the list form, "declined" and "deferred" (AC-W180) |
| R-143 | The content work (about 68 h of this upgrade) stays slow whatever the structure | high (accepted) | The procedure hands it to agents with reviewed output behind the user's gates; §3 states the limit |
| R-144 | The export can't be generated on a user's machine, so tools that were engine-free stop working | medium | They are disabled with a hint, not broken (U6); the clean-clone check proves setup on the platform M-31's gate runs on, and the other platform's setup is checked the first time a machine with it is at hand |

## 29. Operational guardrails and human-decision gates

- **HG-11:** answered for v0.25.0 (2026-12-12) and for v0.24.0 on a branch, never merged (choice G, U1). D-540's
  release, if any, needs its own.
- **HG-40, the golden figures, a standing gate** (D-536): the user accepts the table of moved figures, each traced,
  before `golden.test.ts`'s changed values reach `main`, at every upgrade (a port branch records them as they land); a
  PoB bug behind a figure is patched first (D-509) or accepted as a named exception.
- **HG-41, the adapter** (D-541): the user decides on the coordinator's costed case.
- **HG-42, the tool cut** (choice D, deferred): answered before M-33's slice 3; until then the slice is deferred.
- **HG-43, the canary's host** (D-544): the user creates the weekly scheduled task on this machine (approval choice E);
  WU-196 gives the task's settings and command.
- **HG-12, the grant for M-31's build:** the tree tools (`search_tree_nodes`, `find_path_to_node`, `get_nearby_nodes`,
  `compare_trees`, `analyze_build`) serving the export's versions, refusing another by name, and answering from the
  engine's 0_5 graph (nodes 30100 and 38813 leave their answers); `analyze_build`'s default; `add_item`'s jewel slots
  from the profile; the export-reading tools disabled with a hint when it can't be generated; `compile_plan` honouring a
  plan's tree version, refusing an unserved one, and its record's `versionNotes`; `plan_from_build`'s new "keep". Phase
  2's contract changes are granted in each upgrade record. M-33 changes no tool contract.
- **HG-8:** M-31, M-32's landing, each M-33 slice, M-34 and M-35 are signed onto `main` with the user.
- **Unchanged:** tests never touch the network (D-34); the corpus capture runs offline through `fixtureFetch`; the
  replay and the canary fetch only from GitHub, read-only, with no cookie; poe2db at the digest's pace; no request to
  pathofexile.com without the user's approval; trade one client at a time, announced; `vendor/` never modified; one
  full gate at a time, under the gate lock; builds in worktrees with signing off; no new dependency (HG-10); never
  `.env`; the user's builds folder untouched (the corpus and every fixture are committed copies); probes from a
  temporary cwd; only the session starts the engine (the exporter and `pin-compat.lua` are one-shot probes, not the
  engine).

## 30. Departures

From the design [design §5–§8]:
- **Phase 2's port units aren't listed here.** Blind triage agents propose them and the coordinator approves them; each
  upgrade record lists them and the coordinator's edits.
- **The upgrade record's full text lives in `docs/upgrades/`,** with a row in the spine, not in the spine itself: the
  spine is 3,829 lines, and a record carries predictions and triage.
- **The corpus runs outside the default gate,** as its own Jest project, at the acceptances, after each M-33 slice and
  at each upgrade: it boots the engine per call.
- **The rule-changer rewrite moves from Phase 3 into the port** (U4), so `main` stays green; M-34 keeps its review.
- **M-34 and M-35 don't wait for M-33** (the design ordered Phase 1b before Phases 3 and 4).
- **The canary runs three checks beyond the design's list** (the symbol probe, the fingerprints, the compatibility
  check), and keeps its clone and report in the state folder, outside the checkout.
- **The amendment can close before its acceptance release.** The design accepts itself on the next release nobody
  studied; that release's scoring is a standing duty of D-536, recorded in its upgrade record.
- **Not here:** the Windows failures themselves; Lookup and Coverage in TypeScript (choice E, after Phase 2); the
  campaign's 1.0 data; the tool cut (choice D); an upstream headless API, kept for later [design §4].

## 31. The user's answers, the choices at approval, and proceed-on assumptions

**The user's answers** (§1): A §3; B §8; C §6; D §19, HG-42; E §30; F §11; G §15; H §15, §16, §22; J §21; K §13; L
done; M §18; N §3. The review's: U1 §15; U2 §15; U3 §13; U4 §13, §20; U5 §8; U6 §6; U7 §17.

**The choices at approval,** answered by the user on 2026-12-12, each as recommended (lettered apart from the design's
choices above):
- **A. The corpus in the gate:** its own Jest project outside the default run, run at each acceptance and upgrade
  (§4). Not taken: an engine suite in every gate, adding its run time to each.
- **B. Where upgrade records live:** `docs/upgrades/<tag>.md` with a `U-<tag>` row in the spine (§13). Not taken: the
  whole record in the spine.
- **C. The test surface for choice F:** `TestOps.lua` under `POB_API_TEST_ACTIONS=1`, with two listed exceptions (§11).
  Not taken: keeping `__test_eval` and counting the tests' PoB reads in the ratchet only.
- **D. The order after M-32:** M-34 and M-35 start at the landing; M-33 waits for HG-41 and runs beside them. Not
  taken: the design's order, the adapter first.
- **E. The canary's host:** the user creates the Windows scheduled task (HG-43). Not taken: the coordinator creating
  it.

**The drafter's proceed-on assumptions** (each open to change at approval):
- names and places: `corpus.mjs`, `pob-export.lua`/`.mjs`, `vendor/.pob-export/` and `current.json`,
  `data/pob/export-profile.json`, `gate-lock.mjs`, its per-machine path and `IDEAL_UMBRELLA_GATE_LOCK`,
  `pnpm run gate`, `pob-anchors.mjs`, `pob-reads.lua`, `pob-mirrors.json`, `TestOps.lua`, `pin-compat.lua`/`.mjs`,
  `pob-canary.mjs`, `<stateDir>/canary/`, `docs/upgrades/` and `scoring-key.md`, the branch names `upgrade/<tag>` and
  the tags `shakedown/<tag>`;
- the corpus's call set and its normalization list;
- the export's sections, its regeneration after the handshake, the jewel sockets in the profile;
- the skills' scripts finding the export through `current.json`;
- the anchor grammar and the two lists;
- the compatibility state's fields, read the same way on any pin;
- the isolated repository's make-up, the held-back rows, and the tool-log check;
- the scoring key's sources and its tie rule;
- the replay's method (S-7's scripts, S-7 §1.6's scoring) and its blind scorer;
- the canary on `beta` with `POB_ALLOW_UNPINNED`, its report read when newer than the last upgrade record;
- no skill revision.

## 32. The light review and its resolution

The design behind this amendment had a full review (three lenses and a verifier, 61 findings, all but four folded
[S-8, "Not folded"]; its L3-7, a release-day paragraph, is §13's). Revision 0 of this amendment then had a light review
on 2026-12-12, at the user's "run the light review", about 0.79M subagent tokens:
- **L1, claims against the repository, both PoB trees, the records and the port draft:** 1 high, 7 medium, 12 low;
- **L2, the unit graph and the criteria's checkability:** 5 high, 15 medium, 10 low;
- **L3, the user's intent and the standing rules:** 2 high, 13 medium, 4 low.

A skeptical verifier re-derived every high and medium finding: 35 confirmed, 8 partly, none refuted. It found 25
clusters and 8 contradictions, re-graded four lows to medium, and named eight points all three lenses missed. Seven
clusters needed the user (U1 to U7, §1), answered as recommended.

**Folded, by cluster:**
- the blind agents (an isolated repository; the coordinator's edits scored as its own): §15, R-135;
- v0.24.0 off `main` (a squashed landing, tagged refs): §15, AC-W186;
- the merge graph (a separate landing unit, a third record status, "not run"): §13, §17, M-32's units;
- the corpus (a Jest project, re-captured at each landing, a 0_4 build, every listed change called, the scripts'
  outputs): §4, AC-W165 to AC-W166, AC-W182;
- the merge gate against M-34 (the port does the rewrite and the anchors): §13, §20;
- the ratchet (rises with a reason; TestOps an exception; the units' order): §10, §19, §25;
- the Windows gate inside the script, and the gate lock: §5, §14;
- the export outside the session (a one-shot child after the handshake; disabled with a hint; engine-tier tests; the
  clean-clone check): §6, M-31's gate, R-144;
- the tree-version sites (`newBuild()` at :2744; a bridge parameter; the unserved version; `versionNotes`): §2, §8;
- `plan_from_build` engine-free: §8;
- the renumbering's rows and slices, and D-525's notes: §22;
- the fold rule's three texts and its forms: §13, A.10;
- HG-12 per upgrade record, and D-509's patch-first route for golden figures: §13;
- the contract ids (C-46, the tree tools' rows, C-2, C-33): §7, §8, §23, §29;
- TestOps under `POB_API_TEST_ACTIONS`, the coverage test, 47 files: §11;
- the canary (outside the checkout, the safe env, a `file://` fixture, its added checks): §21, §30;
- the skills' scripts with no export: §7;
- the scoring key and "absorbed by M-31": Part I's preface, §15;
- the re-saves' producer and key, and the active weapon set in the state: §12, A.8;
- the 0_5 nodes' direction (they leave the tree tools' answers): §2, §4;
- the standing duty to score the acceptance release, and the elapsed time: §3, §13, §30;
- the lows: the counts and citations (47 files, S-7 §1.4, the bases, the 23 keys, the replay's wording, D-525, [S-6 S3
  §1], TypeScript mirrors, R-140's 7%, `rules-index.mjs`), the readers' test, the capture's timing, the ratchet step,
  the appendices, M-34's start, the v0.23.0 staging, the carried questions in M-34, the stash, and "never per edit".

**Not folded:** none of the confirmed findings. The verifier's note that `trade_generate_query` is a bridge action, not a
tool, is folded in §4's wording.

**The re-check of revision 1** (2026-12-12, at the user's word; one verifier, about 0.24M tokens) re-derived every line
citation, spine row, count and id range revision 1 cites, and all held. Of revision 0's 25 clusters, 22 had landed in
full and 3 in part. It found no high, 4 medium and 13 low, all folded in revision 2:
- **the mediums:** the gate lock moves to one path per machine, outside every checkout, re-entrant for a holder's
  children (§5, C-69, AC-W163); HG-12 and HG-40 gate what reaches `main`, and a port branch records its changes (§13,
  §29, A.7); the corpus gains the calls three listed changes lacked (§4, AC-W165); PoB's layout-dependent figure, PG-116,
  is recorded and accepted, not a parity failure (§4, R-131);
- **the lows:** the handoff file's fold text (§13, §22); the renumbering's fuller list and a fresh search (§22); the
  scoring key's sources (§15); R-144's platform; HG-43 against choice E; AC-W198's checks of `vendor/`; the stash's
  contents (§5, WU-169); the path tools' block and D-81 (§7, §23); WU-172 after WU-173 and WU-176 after WU-172 (§25);
  the isolated repository's commits, spine and toolchain, and every amendment passage held back (§15); D-537's
  tree-count line; the catch-all for citation lists (§9); AC-W167's `CLAUDE.md` clause and AC-W179's run outside Jest;
  and, from its notes, the weapon-set fixture the compatibility check needs (§12).

It judged a check of the touched lines enough, with no new review round.

# Appendix A. Formats

### A.1 A corpus entry

`tests/fixtures/corpus/<tool or script>/<n>.json`: `{ "call": {"tool", "args", "fixture"}, "reply": <the reply,
normalized>, "normalized": ["<rule>", …], "pin": "<tag>" }`. Node power's entries keep `timingMs` beside the reply,
outside the diff. The rules list names each rule applied to that reply.

### A.2 The export

`vendor/.pob-export/<key>/`: `meta.json`, `tree-<v>.json` per version, `bases.json`, `gems.json`, `skills.json`,
`uniques.json`, `socketables.json`, `config-options.json`, `misc.json`, `quests.json`, optionally `mods.json`; `key.json`
`{commit, sourcesSha1, schemaVersion}`; `report.json`, each section's status; `resaves/<fixturesSha1>/`, one re-saved
build per fixture (§12). `bases.json`: `{ "byKey": {<PoB's key>: {…}}, "byName": {<name>: [<key>, …]} }`.
`vendor/.pob-export/current.json`: `{ "key": "<key>" }`.

### A.3 The export's profile

`data/pob/export-profile.json`: `{ "pin": {tag, commit}, "schemaVersion", "sections": { <name>: { "count",
"keys": [<field names>], "schemaSha1" } }, "vocabulary": { "outputKeys": [...], "configVars": [...], "baseNames": [...],
"gemNames": [...] }, "jewelSockets": [<node id>, …] }`, sorted.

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

`tests/fixtures/pob-reads.json`: `{ "pin": "<tag>", "modules": { "<file>": { "globals": n, "_G": n } }, "reasons": [
{ "module", "count": "globals" | "_G", "from": n, "to": n, "why": "<one line>", "commit"?: "<sha>" } ] }`, sorted. Each
of `globals` and `_G` is compared on its own; a rise in either needs a reason entry.

### A.7 An upgrade record

`docs/upgrades/<tag>.md`: the header (from and to, branch, status: open, done, or not merged (shake-down)); **Gates**
(HG-11 with the user's words; HG-12's list; HG-40's table and acceptance; HG-8's commit; an unmerged record has HG-11
only, and lists the contract changes and moved golden figures its branch landed, for the landing record's grant and
table); **Predictions** (committed first); **The script's report** (summarized, by kind); **Triage** (clusters, units,
the coordinator's edits); **Measures** (files by tag, root causes by first finder, hours, tokens, judgment items, the
corpus diff read, the ratchet's rises, the elapsed time from tag to `main`); **Questions** (asked, answered, open);
**Spine rows updated**. The spine's table row: `| U-<tag> | <from> → <to> | <status> | docs/upgrades/<tag>.md |`.
`docs/upgrades/scoring-key.md`: one line per root cause, `<id> | <port: v0.24.0, v0.25.0 or either> | <cause> |
<source: port draft § or S-5 cluster> | <absorbed by M-31?>`.

### A.8 The compatibility state

Per fixture and loadout: `{ "weaponSet": <the active set PoB's calculation uses>, "groups": [ {label, enabled,
includedInCalc} ], "configConsumed": [...], "configPresent": [...], "customLines": [...], "specs": [ {title,
treeVersion, nodeCount} ], "slots": { <slot>: <item name or null> } }`.

### A.9 The canary's report

`<stateDir>/canary/report.json`: `{ "ref", "commit", "ranAt", "pin", "checks": { <check>: { "status", "items": [...] }
} }`; `report.md` the same for a reader, newest findings first.

### A.10 The status line's forms

- approved: "Folded through amendment 17 (approved; as built through 16)";
- during the build: "Folded through amendment 17 (approved; as built through 16 and amendment 17's M-31, M-32 and
  M-34)", listing each milestone built, declined or deferred, as "M-33 declined" or "M-33's slice 3 deferred (HG-42
  open)";
- a later amendment approved while this one is open: "Folded through amendment 18 (approved; as built through 16 and
  amendment 17's M-31 and M-32)";
- done: "Folded through amendment 17".
