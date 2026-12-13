# Cheap PoB2 upgrades: design
Read at PoB2 v0.23.1 (7d6f530cbdab20389ff8bc6ba97a37ac27f74e41); its PoB citations are not maintained.
**Status: ACCEPTED in direction, revision 1, 2026-12-12.**
- **Revision 0.** The user took §8's recommendations ("go with your recommendations, run the review"): A, B, C and E to
  I. D, the tool cut, had no recommendation and stays open, so all 86 tools stay.
- **Revision 1** folds the independent review (§10): three lenses, 61 findings, one skeptical verifier, 32 confirmed, 7
  partly confirmed, none refuted. The review changed the design's structure:
  - the data and checks come first;
  - the adapter becomes conditional, decided on evidence held out from its design;
  - the canary and the upgrade procedure are reworked to keep every gate.
  So choices A, C, F, G and H changed, and J to N were new. They went back to the user (§8, each marked).
- **Answered the same day.** The user took the recommendation on A, C, F, G, H and J to N:
  - G is the HG-11 decision to pin v0.24.0 on a branch, never merged, on the way to v0.25.0;
  - J's canary is local and weekly.
  On D the user answered "decide later": all 86 tools stay until it is settled, before the adapter's Items and Skills
  slices.

**Accepted in direction.** Choice L's records are committed (S-5 to S-8, §11). Amendment 17,
`../build-guide/spec/amendment-17-cheap-upgrades.md`, turns this design into decisions, work units and criteria.

This design is direction, not spec. Once accepted, it becomes amendment 17 (§8 H): decisions, work units and tests.

**Where it comes from:**
- **The user's direction** (2026-12-12):
  - "PoB updates for every season, about every 3 months, we need to be able to quickly bring in those changes. lets
    consider all options for how to do that better, including full rewrites of the project."
  - "Timing is not a consideration, the tool is not in usage right now so we can spend the time to do it right."
  - "Run the spikes". Then: "go with your recommendations, run the review".
- **The upgrade from v0.23.1 to v0.25.0** (HG-11, the same day). It broke 471 tests and stopped with 613 judgment items.
  Amendment 17's draft (`../build-guide/spec/amendment-17-the-1.0-pin.md`, commit `fc0f29f` on `pin/v0.25.0`) plans that
  port directly, from five surveys [A–E].
- **Four spikes** [S1 compiling by file, S2 tool usage, S3 the coupling map and an adapter, S4 PoB's churn and the
  candidates scored]. They were read-only on the repository, with engine probes on scratch copies of both PoB trees.
- **The review** [L1 claims, L2 soundness, L3 intent and rules, V the verifier].

The surveys, spikes and review are committed as condensed records, S-5 to S-8 (choice L, §11).

## 1. The problem

PoB2 releases in bursts around each league launch:
- 0.16 to 0.23.1: 11 releases between 2026-05-30 and 07-28;
- then nothing until 0.24.0 (12-08) and 0.25.0 (12-11).

The release that changes the most lands as the league starts. We have never upgraded cheaply.

S4 groups this upgrade's 471 failures into 39 groups worth about 148.5 hours, using the surveys' sizes. The cost splits
three ways:

| Kind | Hours | Examples |
|---|---:|---|
| **Content and judgment**, which no architecture removes | ~68 | the rule-changer rewrite (24 h); 1.0 fixtures and node continuity (16 h); the golden figures; PG re-judgments; option baselines; retiring PG-54 and PG-74 |
| **PoB changed its model** | ~16 | weapon sets per skill and a third set |
| **How we couple to PoB** | ~65 | TS reading `tree.json`; the compile ignoring the plan's tree version; regexes over `Data/Bases`; mirrored trade internals; `new()` callers; config-tab upvalues; patch fingerprints; line-number citations; our readers of PoB's saved files |

The coupling is spread wide [S3, L1]:
- **Lua.** About 700 reads of PoB globals sit in 13 of the bridge's 14 modules. Glue is mixed into our own logic, so
  this upgrade's fixes landed in 10 of 14 modules.
- **Mirrors.** 14 places copy PoB code or constants by hand, and 9 of them drifted.
- **TypeScript and scripts** parse PoB source at about 25 sites, and about 25 test files do the same.
- **Tests.** 50 test files embed Lua that reaches into PoB.
- **Citations.** 1,546 `file:line` citations of PoB sit in 171 files. 7% were unchanged, 61% moved with the same text,
  and 25% changed or are gone.

The tool surface is not the problem [S2, S4]. The skills name 36 of the 86 tools, and the failing suites sit behind
those. The other tools broke almost nothing.

## 2. What PoB's history says [S4]

Each column counts the release intervals, of 15 (v0.13 → v0.25), in which that surface changed:

| Surface | Intervals changed | Bridge exposure today |
|---|---:|---|
| Trade classes | 12 | Trade.lua mirrors the dialog and query generation |
| `Item` | 12 | everywhere items are built, normalized or checked |
| UI-tab internals (ConfigTab, SkillsTab, ItemsTab) | 11 | BuildOps, Compile, Sets, config callouts |
| `PassiveSpec` | 8 | tree writes, node power |
| Calc entry points (`BuildOutput`, `GetMiscCalculator`) | 5 | every measure |
| Save and Load functions | 4 | export, PG-109, our file readers |
| HeadlessWrapper | 4 | bootstrap |
| The class system | 1 | `construct()` |

What follows from it:
- **Churn comes in bursts at launches.** The launch intervals hold more than half of every surface's changes.
- **Load compatibility holds for parsing, and mostly for meaning.**
  - The attributes PoB's Load functions read have only grown in the tags sampled, and no tree version was ever deleted.
  - Every format change we hit came with PoB's own migration in the same release (`loadWeaponSet`, the legacy
    `customMods`, `migrateLegacySlotSupports`, `ResolveBaseCandidate`), except one. A skill group's weapon-set membership
    (`slot`) lost its meaning with no migration.
  - Parsing did lose one thing: v0.23.0 stopped reading `Str:`/`Dex:`/`Int:` item lines.
  - Removed config options are dropped silently.
- **The upgrade had two halves.**
  - **The refactor half: v0.24.0's 19 break groups, up to 52 h.** It sat on PoB's `dev` branch 70 to 103 days before
    release. "Up to", because the third weapon set's share of the weapon-set group landed at release.
  - **The launch half: v0.25.0's 13 groups, 70 h.** It landed 0 to 2 days before release.
  - v0.24.0 is a slice of the same jump, not an independent sample.
- **`dev` is noisy.** A weapon-set regression broke 7% of builds for about three weeks (#2529), and the 0_5 tree was
  overwritten for about 12 hours (#2741). PoB's `beta` branch is pushed from `dev` weekly.

## 3. What the spikes measured

**[S1] Compiling by file is feasible with limits.**
- Six files written by v0.23.1 loaded on v0.25.0 gave identical figures as written, hand-rewritten in v0.25.0's forms,
  and as PoB re-saved them.
- A load takes 0.2 to 0.6 s.
- A 96-line prototype writer reproduced a 3-stage compile's figures but one, using the bridge's normalized item texts.
- **The limits:**
  - It replaces about 450 of `Compile.lua`'s 2,534 code lines, and would have avoided few of the 471 failures.
  - Only one field is more stable as a file than set live: the item set's weapon flag [L1-2, V K2]. Custom modifiers
    still apply on a live build, and a spec's tree version is a constructor argument. A group's file form, `slot`, was the
    least stable of all.
  - A weapon-set measure done as a file costs 4 to 8 times an in-place flip, about +0.4 to 0.7 s per loadout.
  - Any load is a whole-build reload: `ConfigTab:Load` resets the config sets.

**[S3] The coupling map.**
- An adapter plus a data exporter would have confined about 40% of the failures and 67% of the code root causes.
- The tree-version policy covers up to 36% (168 tests). That is an upper bound, since some of those also meet the
  re-keyed bases.
- The proposed adapter is `pob-api/Engine/`: about 95 operations, about 2,400 to 3,550 lines (S3 sized 85 operations at 2,500 to 3,200), mostly moved from
  today's code.

**[S4, re-scored by V] Where the saving comes from.** Against this upgrade's 148.5 h:
- **The exporter, the anchors and the script fix avoid about 18.5 h.**
- **The tree-version policy avoids about 3 h and confines more.**
- **The adapter alone saves about 13.75 h, about 9%.** Its ceiling is 18.5% even if a confined fix cost nothing. Two of
  its groups are already confined today (Patches.lua, bootstrap).
- **The whole design** (restructure in place plus the tree policy) saves about 40.5 h. The adapter is about a third of
  that, and it was most of revision 0's Phase 1.
- **Exposure to future churn** (the churn counts of the surfaces leaned on) is about 60 for this design. The XML-first
  candidate scores 31, but only by leaving five features with no home [V X1].

**[S2] The tool cut is hygiene, not an upgrade lever.** Cutting to the 36 named tools would remove 20 of 51 bridge
actions, about 3% of the Lua and 12 to 14% of the TypeScript.

## 4. Options rejected, and options kept for later

**Rejected:**
- **Our own calculation engine.** PoB is a community-maintained model of thousands of mechanics. We would always lag it
  by more than any upgrade costs. It only makes sense if PoB were abandoned.
- **Forking PoB with the bridge in-tree.** This upgrade's breaks were semantic: a table instead of JSON, a renamed
  config option, a new weapon-set model. A rebase wouldn't flag them.
- **The XML-first engine layer, as a whole.** Its edge over this design is about 8 h from four groups, plus 7.5 h that it
  drops rather than fixes: the PG-106 and PG-114 patches and the overlay's socketables. Its load-path gains hold for one
  field (§3). This design takes the one part that matters, the tree-version policy.
- **A server rewritten around a cut tool set.** No upgrade gain [S4]. The cut itself is choice D.

**Kept for later, each costed when its evidence arrives:**
- **One load per compile** (S1's hybrid): the compile writes the content as one file, loads it once, and measures in
  place. It is worth it only if Phase 2 shows the compile's content writes still breaking.
- **Lookup and Coverage in TypeScript over the export** (choice E). This is what would lower the design's exposure
  below about 60.
- **An upstream headless API.** Ask PoB's maintainers to own a headless entry point tested in their CI. They are moving
  that way (the stubs file, `loadBuildFromJSON`). Our patches go upstream as PRs anyway (D-509's policy).

## 5. The design

The order follows where the saving is: the data and the checks first, the adapter only if evidence says it pays.

### 5.1 Phase 0: a fixed oracle

On v0.23.1, before any code moves:
- **A characterization corpus**, normalized for timings and ids:
  - every kept tool's reply over the fixture builds;
  - every compile record;
  - node power's ranked output, with its timing;
  - the trade query JSON;
  - the export XML.
- **The Windows baseline, carried from the port draft (its D-541; D-528 in amendment 17):** `tests/fixtures/windows-baseline.json` and
  `scripts/gate-compare.mjs`. On native Windows a phase's gate passes when the only failures are the baseline's, keyed by
  test name.
- **A 0_4 plan fixture**, so the tree-version policy runs at parity.
- **The upgrade script's no-mise fix**, from `pin/v0.25.0`'s uncommitted diff, committed to `main` with its tests.

### 5.2 The data exporter

A Lua script writes JSON with PoB's own loaders [S3 §6, V K8]:
- version info and the tree versions;
- the passive tree, one file per version;
- item bases **by metadata id, with a name index of lists** (28 names are shared by several bases);
- gems and skills, uniques, socketables (the rune fields included);
- config options **with their gate keys**;
- misc constants and quest rewards.

It is about 10 MB per pin.

How it stays trustworthy:
- **It boots on its own minimal path,** not through any adapter, so it works at an upgrade before the bridge does. The
  same holds for the upgrade-time probes: `check-construct.lua`, `pob-internals.lua`, `gen-golden-stat-fields.lua`.
- **Its key is the pin's commit, plus a hash of the exporter's sources, plus its `schemaVersion`.** The key is checked
  at server start, in Jest's global setup and by `pinCheck`, and a stale export is regenerated. Hooking it to the fetch
  alone would leave it stale, because `fetch-pob.mjs` does nothing on a clean checkout.
- **Sections are independent.** At an upgrade a section that fails is reported, not fatal.
- **Output is deterministic:** sorted keys, and a byte-identity test.
- **Shape checks:**
  - every base name resolves;
  - every config var the bridge writes exists;
  - the rune fields;
  - every config var used in fixtures, baselines and plans exists. That would have named `doomBlastSource`.
- **A vocabulary inventory** lists what we consume of PoB's names: output keys, config vars, base and gem names. It is
  diffed against each new export. The leech rework removed 23 output keys; `dev` ships `RenamedBases_1_0.lua`.
- **A diff of two pins' exports is the game-data report.** It feeds the rule-changer candidates, the digests' reflag
  and the overlay's retirement.

What reads it: the tree service, `fileReader`, `leagueOverlay`, `readBack`, `planHandlers` (labels), the skills'
scripts and the tests that parse PoB source.

What keeps reading PoB source, by design:
- `pinCheck` and `patch-fingerprints` (integrity);
- `pobSourceNames` and `gen-expected-mod-text.lua` (code analysis);
- the probes above;
- the anchor resolver (§5.4).

Choice C says where the output lives.

### 5.3 The tree-version policy

- A plan keeps its own tree version, and the compile honours it in every place that takes the latest tree: four sites,
  including `Lookup.lua:671`.
- New designs start on the pin's latest tree. `plan_from_build`'s "newest" works as PoB's own convert, and "keep" stays
  on the file's version.
- It means **no forced migration** at a launch. It defers work rather than removing it. So at each launch the playbook
  refreshes a set of fixtures onto the new tree (§5.7).
- Choice B.

### 5.4 Citations by anchor

- **Maintained text cites PoB by anchor:** a function (`Classes/ItemsTab.lua#ItemsTabClass:Load`), a data id, or a
  quoted fragment. A script renders and checks the line numbers against the pin.
  - Maintained text includes the slice specs, and amendments 8 to 16, whose sections stay binding until their slices
    are folded (the spine, §0).
- **History is stamped** with the pin it read and no longer re-checked: the worklog, the studies, and the amendments
  already folded.
- **Tests** that quote PoB use the same anchors.

### 5.5 The upgrade checks

**Shape probes** [S3, B §6]. Each is a judgment item when it fails:
- `data.itemBases`' key shape;
- the config options the bridge writes;
- the rune fields;
- `FinishQuery`'s callback;
- each `debug.getupvalue` read resolving.

**Fingerprints** on the 2 upvalue reads, the 14 mirrors and the `deflectChance` override, as D-509 gives patches. A
changed fingerprint means re-check, with the PoB diff and a reading recorded, then update. Never only update.

**A ratchet on PoB reads.**
- The bytecode scanner [S3] counts PoB global reads per module, `_G.x` and `rawget(_G, …)` included.
- The counts are committed and may only go down.
- It holds the line before any adapter exists, and measures one if it comes.

**The file dialect** [V K6, K7]. This is a component revision 0 lacked.
- **Our readers of PoB's saved files** (`readBack.ts`, `fileReader.ts`) misread whatever a new PoB writes, as v0.25.0's
  `weaponSet`, `set1..3`, `<CustomModifierBlock>` and `Base Type Id` showed.
  - At an upgrade, PoB's re-save of each committed fixture is kept beside the export.
  - A test parses both dialects with our readers and compares the models.
  - The report lists every attribute or element PoB's `Save` writes that our readers ignore.
- **The compatibility check compares state on the old pin with state on the new pin,** per fixture and loadout. It
  covers:
  - group weapon-set membership and enabled flags;
  - config inputs consumed against those present;
  - custom-modifier blocks, the tree version and slot holdings.
  Figures are left out.
  - Revision 0's check compared a file with PoB's re-save, both on the new pin. It could not see a meaning change: it
    showed the `slot` case as identical [L1-1].
  - That form stays only as an idempotence test, with `slot` named as its known miss.

**Contract tests** for whatever the bridge exposes. They check shape and behaviour on small synthetic builds. Values
stay in the golden and recorded-figure tests, so a content change doesn't read as a code break.

### 5.6 The adapter (Phase 1b, only on a yes at the decision point)

If the decision point (§6) says it pays, `pob-api/Engine/` is built slice by slice in S3 §7's order:
- Session, Config, Trade and Patches first;
- Items and Skills last, after choice D.

Each slice lands green against the corpus and lowers the ratchet. Its rules:
- **The boundary.** No PoB global or `_G` read outside `Engine/`.
- **PoB objects** cross only in listed zones. `Engine/Power` holds node power's search and the compile's tree checks,
  which need `PassiveSpec`'s per-allocation fields (`path`, `depends`, `modKey`, `allocMode`).
  - Node power's iteration order is made an explicit, tested contract before anything moves. A plain-table copy changes
    `pairs` order at about a third of positions, and so which `modKey` twin is measured first [V K5].
- **A test-mode guard** walks each operation's result and fails on a PoB class metatable.
- **Live operations with feature detection are the default.**
  - The file form is used for the item-set weapon flag in measures, at its measured cost.
  - It may be used for one load per compile, if that option is taken (§4), never per edit.
  - Every load re-applies the state a reload loses: the switched marks, the main and minion indices, manual level mode.
    `Session.loadXml` has a contract test for it.
- **Each compatibility shim names its pin range.** A static test fails on a shim whose range has ended, so shims don't
  pile up.
- **What stays outside `Engine/`:**
  - `bootstrap.lua` and `ParseFixes.lua`, as a listed exception;
  - D-509's retirement tests, which must run the pin's own unpatched code;
  - the vanilla probes (§5.2).

### 5.7 The upgrade procedure

**A spine decision, a D-row; `CLAUDE.md` describes it.**
- Each release gets an **upgrade record** in the spine carrying its:
  - HG-11 decision;
  - HG-12 grant;
  - golden-figure gate;
  - HG-8 signing;
  - spine-row updates.
- The fold rule and `tests/static/specSpine.test.ts` extend to upgrade records.
- An amendment is needed only for a new design question. This upgrade's examples are three weapon sets and the
  tree-version policy.

**The kinds of work:**
- **Mechanical:**
  - the reflag;
  - re-rendered anchors;
  - the export, its diff and the vocabulary diff;
  - D-508's steps, with its automatic retirement of a patch whose "bug still present" case fails, reported.
- **By agents, reviewed:**
  - triage of the gate's failures by cluster;
  - the rule-changer candidates (amendment 8 §3);
  - the fixtures refreshed onto a new tree;
  - each changed fingerprint re-checked with its PoB diff;
  - the vocabulary migrated through PoB's rename maps.
- **Gated by the user, by id:**
  - HG-11 (the pin);
  - HG-12 (tool contracts);
  - the golden figures (a standing gate, as amendment 17's HG-40);
  - HG-8 (signing);
  - HG-10 (dependencies);
  - a new vocabulary family (C-53);
  - a game fact.

The procedure cites the standing rules as they are. It changes one only by saying so.

### 5.8 A canary on PoB's `beta` (choice J)

It **amends D-508**, which allows the upgrade script only on release tags.
- **Its own entry point,** a `--canary <ref>` mode or a separate script:
  - it runs on its own scratch clone at a recorded commit;
  - it runs the shape probes, the export and its diffs, the dialect check and the contract tests only;
  - it never touches `vendor/`, `pob-pin.json` or the repository;
  - it takes the gate lock;
  - it writes its report to a fixed file the next coordinator session reads.
- **Its findings are a pre-triaged work list,** not code on `main`. Code lands when a change shows in a release, or on
  the user's say-so.
- **It runs weekly,** after `beta`'s push. The host is a local scheduled script by default. A cloud task would clone the
  repository off the machine, so it is the user's call.
- **For this upgrade** it would have shown up to 52 h of work about three months early. The launch half still arrives
  with the release.

### 5.9 What stays as it is

- The plan schema, the skills and pipeline, the knowledge in `data/` and `skills/`, and the tool contracts the skills
  call.
- Node power stays in Lua.
- All 86 tools, until choice D.

## 6. Sequence and acceptance

1. **Phase 0, the oracle (§5.1).** Its condensed records are committed (choice L).
2. **Phase 1a, the data and the checks:** the exporter and its readers, the tree-version policy, the anchors, the shape
   probes, fingerprints and ratchet, the file dialect, and the upgrade procedure's D-row.
   - **Acceptance:** the corpus diff is empty, except for choice B's listed changes. The gate equals the Windows baseline.
     The test rewrites land after the code moves, in their own commits.
3. **Phase 2, the shake-down.** Port v0.24.0, then v0.25.0, on a branch (choice G). v0.24.0 is never merged.
   - **Predictions first:** before each port, the coordinator writes down which checks will flag what, and the expected
     cost.
   - **Blind agents:** the porting agents get the procedure and the upgrade report only. Amendment 17's break list is the
     scorer's key, held back from them.
   - **No pre-built shims:** Phase 1a adds no shim for a v0.24.0 or v0.25.0 change. Those shims are Phase 2 work, and they
     are counted.
   - **Measured:**
     - every file changed, tagged model, vocabulary, content, policy or coupling;
     - the share of code root causes first named by a check (shape probe, export diff, dialect, fingerprint, contract)
       rather than by the gate;
     - tokens and wall time;
     - judgment items.
   - v0.25.0 merges to `main` at the end, with its HG-8 signing.
4. **The decision point: the adapter.** It rests on held-out evidence, not on the upgrades the design was built from:
   - a backward replay of an unsurveyed interval, v0.15 → v0.16 (the 0.5 launch), runnable now (choice M);
   - the coupling-tagged hours from Phase 2 that the adapter's modules would have held.
   It goes ahead only if its expected saving per upgrade repays its cost within about three upgrades. The cost is
   stated in hours and tokens. Otherwise it stops there, and the ratchet and fingerprints hold the line.
5. **Phase 1b, the adapter, only on a yes (§5.6).** It is accepted by the same corpus diff, with the ratchet's counts
   lowered.
6. **Phase 3, the 1.0 content:** amendment 17's M-32 (the rule-changer index, `pob-gaps.md`, the pattern library), and
   its open questions asked (§8 H).
7. **Phase 4, the canary, if chosen (§5.8).**

**The acceptance of the whole design is the next release we haven't seen,** measured as in Phase 2 against targets set
now (choice N):
- at least 75% of code root causes first named by a check, not the gate;
- coupling-tagged work at most 25% of the code hours;
- the engine part of a refactor-sized release under 2M subagent tokens.

This design does not promise a one-day launch. About 68 hours of this upgrade's 149 were content and judgment. The
procedure moves that work to agents, with the user's gates. It does not remove it.

## 7. Costs

Estimates in the harness's subagent token counts. The spikes cost about 1M, the review about 0.75M.

| Phase | Work | Tokens |
|---|---|---|
| 0 | the corpus, the baseline, the records | 0.5M to 1M |
| 1a | exporter, policy, anchors (~750 maintained citations, the slice specs included), checks, dialect, procedure | 3M to 5M |
| 2 | two upgrades, the weapon-set model change (~16 h) included | 4M to 7M |
| Decision point | the replay | about 0.5M |
| 1b, if yes | the adapter's slices | 4M to 6M |
| 3 | as amendment 17's M-32 | 1.5M to 3M |
| 4 | the canary | about 0.5M |

## 8. The choices for the user

Marked: **[changed]** since revision 0, or **[new]**.

- **A [changed]. The design (§5):**
  - Recommended: the data and the checks first (exporter, tree policy, anchors, shape probes, fingerprints, ratchet,
    file dialect, procedure), a shake-down on v0.24.0 and v0.25.0, then the adapter only if held-out evidence says it
    pays.
  - Revision 0 built the adapter first and whole.
- **B. The tree-version policy (§5.3).** Plans keep their own version. Unchanged, now described as "no forced migration".
- **C [changed]. The exporter's output:**
  - Recommended: generated beside `vendor/` (ignored), keyed and regenerated as §5.2 says, with a small committed
    profile of each pin (counts, keys and schema hashes) so each upgrade's diff is reviewable.
  - The alternative is committing the full export: about 10 MB per pin, not "a few MB" as revision 0 said.
- **D. The tool cut.** The user: decide later. All 86 tools stay. It is settled before the adapter's Items and Skills
  slices, if the adapter is built.
- **E. Lookup and Coverage in TypeScript:** later, after Phase 2's measurements. Unchanged.
- **F [changed]. Tests' Lua access to PoB:**
  - Recommended: only through the bridge's exposed surface, with listed exceptions: D-509's retirement tests run the
    pin's own code, `patchFingerprints` reads source, and the vanilla probes boot on their own.
- **G [changed, an HG-11 question].** Recommended: may Phase 2 pin v0.24.0 on a branch (never merged) on the way to
  v0.25.0? Your decision covered v0.25.0 only.
- **H [changed]. Amendment 17 and the roadmap:**
  - This design becomes amendment 17. D-506's 17 (review, discovery and research) and 18 (the server in the plugin)
    become 18 and 19.
  - The port draft's break list becomes Phase 2's scoring key, held from the porting agents.
  - Its open questions are carried and asked where Phase 2 or 3 reaches them:
    - the four game facts (cross-set buffs; granted-skill levels capped by attributes; the granted-gem slot rule; what
      `monsterPower` means);
    - the 1.0 sidecar's poe2db pages;
    - its C (weapon sets), D (custom modifiers), E (what PoB fixed), G (naming the engine data), J (trade extras) and
      L (campaign data);
    - its M: whether to wait for a PoB release that carries 1.0's gems (its R-131). Phase 2's last step ports to
      the newest release at that time, under its own HG-11 decision, if one has come out.
  - Its numbering of decisions and units is dropped; the new amendment takes the ids from D-526.
  - The spine's fold rule gains status-line forms for an amendment built in more than two milestones, one per phase
    (`tests/static/specSpine.test.ts` with it).
- **I. Review:** done (§10).
- **J [new]. The canary (§5.8):** yes, weekly, local, as its own entry point amending D-508. Recommended. The
  alternative is no canary, keeping only the checks at release.
- **K [new]. The upgrade procedure as a spine D-row** with a per-release upgrade record (§5.7). Recommended.
- **L [new]. Commit the evidence:** condensed records of the surveys, spikes and review (findings, tables, probe
  scripts) as `docs/stabilization/spikes/S-5…S-8`, before the amendment is drafted. Recommended.
- **M [new]. The held-out test for the adapter:** a backward replay of v0.15 → v0.16 (GitHub only, read-only).
  Recommended.
- **N [new]. The targets (§6):**
  - 75% of root causes named by a check;
  - coupling work at most 25% of code hours;
  - under 2M tokens for a refactor-sized release's engine part.
  Recommended as starting values; yours to tune.

## 9. Risks

| Risk | Rating | Mitigation |
|---|---|---|
| The corpus can't be normalized well enough to diff, so parity is argued, not shown | medium | Normalize timings and ids only; a figure that moves is a finding; the gate and golden tests stay beside it |
| The exporter becomes the new thing that breaks at an upgrade | medium | Its own minimal boot, independent sections, reported not fatal; its key check |
| The checks miss a class of change, as revision 0's compatibility check missed `slot` | medium | The held-out replay and the next release measure exactly this, through the share of root causes a check named first |
| The adapter decision is argued from contaminated evidence | medium | The replay of v0.15 → v0.16 and the next release, not the surveyed upgrade |
| Phase 2's weapon-set model change dominates and blurs the measurement | low | Its files are tagged "model" and counted apart |
| The canary's report goes unread, or tempts code for unreleased PoB onto `main` | low | A fixed report file read at session start; code lands only for a released change or by the user's say-so |
| The ~68 h of content work stays slow whatever the structure | high (accepted) | The procedure hands it to agents with reviewed output and the user's gates. The design states this limit |

**The stop rule:** if Phase 1a's acceptance fails twice on the same cause, or Phase 2's measurement misses the targets
badly, the coordinator stops and brings the evidence to the user. The direct port (amendment 17's draft) stays
executable as the fallback.

## 10. The review and its resolution

Three lenses read revision 0:
- **L1, claims against the code:** 2 high, 7 medium, 13 low.
- **L2, soundness:** 5 high, 14 medium, 3 low.
- **L3, intent and rules:** 3 high, 8 medium, 6 low (its header said 7).

A skeptical verifier checked every high and medium finding against the repository, both PoB trees and the spikes' raw
outputs: 32 confirmed, 7 partly confirmed, none refuted. It found 12 clusters and 6 contradictions, and raised 3 lows to
medium. Cost: about 0.74M subagent tokens.

**Folded:**
- **K1** (the adapter's share): §3, §5.6, §6's decision point, choice A.
- **K2** (the load path): §3, §4, §5.6.
- **K3** (parity on Windows, no oracle): §5.1, §6.
- **K4** (Phase 2 against its own training data): §6, choice N.
- **K5** (node power and the boundary rule): §5.6.
- **K6 and K7** (the file dialect, the compatibility check): §5.5.
- **K8** (the exporter): §5.2, choice C.
- **K9** (the canary): §5.8, choice J.
- **K10** (the procedure and the gates): §5.7, choices G, H and K.
- **K11** (the alternatives): §3, §4.
- **K12** (the evidence and the numbers): §1 to §3, choice L.

**The contradictions, as resolved:**
- X1: the XML-first candidate is not reopened; the design's own exposure is stated.
- X2: the adapter decision rests on held-out evidence.
- X3: amendment 17's questions are carried; its break list is held back from the porting agents.
- X4: the procedure cites the standing rules as they are.
- X5: the canary's host is the user's, defaulting to local.
- X6: the tree policy is described as no forced migration, with a 0_4 fixture.

**Not folded:**
- D-263 as a bar to a scheduled canary: refuted by the verifier. D-263 concerns headless pipeline runs as tests.
- L3-3's claim that a LuaJIT static test is a POSIX dependency: refuted. LuaJIT runs on Windows.

## 11. Sources

- The condensed records (choice L), in `docs/stabilization/spikes/`, each with its probe scripts in a `-probes/` folder
  beside it. The bracketed names above are this note's own, not the older spikes S-1 to S-4:
  - [A–E], the five surveys of the v0.25.0 pin: `S-5-pin-v0.25.0-surveys.md`;
  - [S1] compiling by file and [S3] the coupling map: `S-6-engine-layer.md`;
  - [S2] the tool cut and [S4] PoB's churn by surface: `S-7-churn-and-tools.md`;
  - [L1–L3, V], the review and its verifier: `S-8-upgrades-design-review.md`.
- The full survey, spike and review outputs, with their raw data, stayed in the coordinator's session folder; the records
  keep every number this note cites and say where they condensed.
- Amendment 17's draft (`fc0f29f`) and its judgment list, `vendor/.pin-upgrade/v0.25.0/pin-upgrade-report.json` (not
  committed).
