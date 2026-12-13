# Spike S-6 — the engine layer: compiling by file, and the coupling map
Read at PoB2 v0.23.1 (7d6f530cbdab20389ff8bc6ba97a37ac27f74e41); its PoB citations are not maintained.
Date 2026-12-12. Two PoB2 pins: **old** = `v0.23.1` (`7d6f530`), **new** = `v0.25.0` (`9a094f8`). **[V]** = run or read
here, **[I]** = inference. PoB citations name their tree. Citations into `pob-api/`, `src/` and `tests/` are to this
repository as the spikes read it; those folders are unchanged since.

S-6 is the committed form of the two spikes `docs/design/2026-12-12-pob-upgrades.md` calls **[S1]** (compiling by file)
and **[S3]** (the coupling map and an adapter). Those are the design's names; they are not the stabilization spikes S-1
and S-3. Both were read-only on the repository, with engine probes on scratch copies of both trees and no network. The
full reports and raw outputs stay in the coordinator's session folder; the reusable scripts are in `S-6-probes/`.
Figures the design's review corrected (L1; the verifier's K2, K5, K7, K8) are marked **(revised)** beside the spike's
own. The last section lists them.

## Verdict

**[S1] Compiling by file: feasible with limits. A partial fix, not the cure for upgrade cost.**
- PoB kept its load promise. Six fixtures written by v0.23.1 load on v0.25.0 and compute exactly what the same content
  in v0.25.0's forms computes [V].
- A 96-line prototype writer reproduced a 3-stage compile's figures but one, given the bridge's normalized items [V].
- It moves only the content-building fifth of the compile: about 450 of `Compile.lua`'s 2,534 code lines. It would have
  avoided few of the 471 failures, which were in game data and PoB's calculation model.
- "Loads old files" means "migrates them to the new meaning". v0.25.0 dropped the meaning of a group's `slot`.
- **Only the item set's weapon flag is more stable as a file than set live (revised).** S1 also named custom modifiers
  and a spec's tree version. Both work live (K2).

**[S3] The coupling is wide, and mostly glue mixed into our own logic.**
- About **700 reads of PoB globals in 13 of the bridge's 14 modules (revised)**. 1,631 to 1,861 code lines (14 to 16%)
  touch PoB.
- 14 mirrors of PoB code, **9 of them drifted (revised)**. About 25 TS and script sites parse PoB source.
- An adapter (`pob-api/Engine/`, about **95 operations, revised**) plus a data exporter would have confined 186 of the
  471 failures (39.5%) and 18 of 27 code root causes (67%). A tree-version policy covers up to 168 more (35.7%).

## Part one: [S1] compiling by file

Question: can the compile write a whole PoB build XML in TypeScript and have PoB load it, so that PoB's promise to load
old files becomes our contract across upgrades?

### S1 §1. What a file can carry

A file carries the content: tree, items, toggles, pins, anoint, gems by name, Full DPS, Count, corruption, config,
custom modifiers, level, loadout titles, and the main and minion selections once their indices are known. The rest is
live work on the loaded build (checks, measures, breakdowns, node power), which reads `build.*` and `mainEnv` whoever
built them.

### S1 §2. Load and calculate time

`timing.lua`: 7 runs, medians in ms, manual level mode. "Flip" is the boss measure in place: set `enemyIsBoss` to
"Pinnacle", `BuildModList`, rebuild, as `with_config` does it. "Variant" loads the file with that `<Input>` added. The
machine was shared: single grenadator rebuilds ranged 165–515 ms [V].

| Fixture (`tests/fixtures/`) | Pin | Load | Rebuild | Variant load | Flip | Loadout switch | Export |
|---|---|---:|---:|---:|---:|---:|---:|
| `builds/grenadator.xml` (43 KB, 1 loadout) | old | 390 | 268 | 385 | 235 | 180 | 2 |
| | new | 621 | 281 | 635 | 257 | 636 | 3 |
| `file-run/builds/file/compiled-build.xml` (54 KB, 3) | old | 332 | 58 | 333 | 54 | 61 | 3 |
| | new | 323 | 78 | 348 | 68 | 68 | 3 |
| `pieces/compile-better-run/compiled-build.xml` (28 KB, 1) | old | 193 | 61 | 208 | 53 | 71 | 2 |
| | new | 211 | 96 | 319 | 67 | 46 | 3 |

Bridge boot 1.1 s (old), 2.5 s (new). A one-loadout file has one switch sample.
- A load is one calculation plus 115–340 ms of `Build:Init` (new pin). PoB has no incremental load, so a variant costs a
  full load.
- A flip costs a rebuild to measure and one to put back. The boss variant costs **1.1× to 2.2×** that (grenadator 635
  against 2 × 281 ms; file-run 348 against 2 × 78).
- One load per compile is cheap: 0.2–0.6 s, then `SetActiveLoadout` and a rebuild per stage. D-229's budget holds.

### S1 §3. Does the compatibility promise hold?

`compat.lua` ran six fixtures on v0.25.0 three ways: **(A)** the v0.23.1 file as written; **(B)** the same content
hand-rewritten in v0.25.0's forms (`weaponSet=`, `<CustomModifierBlock>`); **(C)** PoB's re-save of A, reloaded [V].

| Fixture (`tests/fixtures/`) | Legacy forms in it | A vs B | A vs C |
|---|---|---|---|
| `pieces/compile-better-run/compiled-build.xml` | `customMods` input, `useSecondWeaponSet="false"` | identical | identical |
| `builds/imported-ninja.xml` | `useSecondWeaponSet="true"` (loads as `weaponSet = 2`) | identical | identical |
| `builds/grenadator.xml` | granted group `source="Tree:11641"`, tree `0_5` | identical | identical |
| `builds/granted-supports.xml` | granted groups with supports | identical | identical |
| `file-run/builds/file/compiled-build.xml` | 3 loadouts, set-2 tags, `slot="Weapon 1 Swap"` groups | identical ×3 | identical ×3 |
| `builds/imported-character.xml` | `customMods`, 2 specs | identical | identical |

"Identical" is 0 differences in 19 figures (Life, ES, Mana, Spirit, DPS, EHP, resistances, attributes, defences,
movement speed) and in the state: tree version, allocated count, `weaponSet`, `env.weaponSet`, custom blocks, and each
group's source, gems and enabled flag. The re-save wrote no legacy form back.

**What it does not show (revised, K7).** A and C are both loaded by the new pin, so a form that pin reads differently
compares equal by construction. The file-run fixture's `slot="Weapon 1 Swap"` groups lost their set meaning on v0.25.0,
yet A vs C is empty for all three loadouts. The state compared does not include per-group set membership, and a text
diff would miss it too: `Save` still writes `slot`. Seeing a meaning change needs old-pin state against new-pin state.
A against its re-save is an idempotence test only.

**Migration rewrites content.** Compile-better's loadout `{b}` holds 17 groups on the old pin and 16 on the new. Plain
groups were adopted into `[Default Attack]`, `[Tree:11641]` and `[Item:13:Shrine Sceptre]` groups, and three Default
Attack groups appeared. PoB does this at calculation (`Modules/CalcSetup.lua:1929-1977`, `:800-812`, v0.25.0), so a
bridge-built build gets it too. A file is never a fixed point; reading PoB's interpretation back stays necessary.

**Save formats, v0.23.1 → v0.25.0** (each `Load`/`Save` diffed; cites v0.25.0). `Modules/Build.lua`: no format
change; output order is now sorted. `Classes/ItemsTab.lua`: `weaponSet` replaces `useSecondWeaponSet`, which is still
read (`loadWeaponSet`, `:85-87`). `Classes/SkillsTab.lua`: new `set1..set3`, absent meaning on; `slot` is kept as
"legacy slot data" and converted to nothing (`:311-322`). `Classes/ConfigTab.lua`: a `<CustomModifierBlock>` per set,
the old input migrated to one "Default" block (`:986-1000`); unknown inputs, such as removed options, kept silently.
`Classes/PassiveSpec.lua`: notes, variant overrides, `<WeaponSet3>`. Still read: trees `0_1`–`0_5`, the old
`enemyIsBoss` names. Dropped: the meaning of a plain group's `slot` (D-426), and PG-74's behaviour.

### S1 §4. Measures as files

- **Boss measure:** variant file against in-place flip, identical figures on all 3 files and both pins [V].
- **Set-2 measure** (`ws2.lua`, file-run `{b}`): variant = the loadout's `<ItemSet useSecondWeaponSet="true">`; flip =
  `useSecondWeaponSet = true` (old) or `weaponSet = 2` (new). Identical figures on both pins [V]. The old flip is
  **silently ignored** on v0.25.0, while the old file form still works. This is the one measured case where the file is
  the more stable contract.
- **Cost of the set-2 file (revised, K2):** flip 59/99 ms, file (load, select, rebuild) 473/828 ms, old/new. That is
  **4× to 8×** a flip (about 4× with the flip's put-back), +0.4–0.7 s per loadout. S1's 1.1–2.2× was the boss
  variant's.
- **Neither escapes the model change.** v0.25.0 takes the set from the main group (`env.weaponSet` falls back to
  `GetSocketGroupWeaponSet(mainSocketGroup)`, `Modules/CalcSetup.lua:1090`, v0.25.0). A set-2 measure must also pick a
  main group allowed on set 2.
- **The calls a load-then-measure design needs** held across the upgrade: `loadBuildFromXML`, the loadout calls, config
  inputs with `BuildModList`, group switches, `mainSocketGroup`, the rebuild calls and `mainOutput`. They are UI-level
  operations PoB's own GUI uses. The one that broke, `activeItemSet.useSecondWeaponSet`, is a model field.

**Custom modifiers and the tree version are not load-path matters (revised, K2).** v0.25.0 still applies a live
`input.customMods` under "Fallback for tests/headless" (`Classes/ConfigTab.lua:1280-1295`, v0.25.0), when no enabled
block has text (`:1256-1263`). The 67 failures came from our validator refusing the removed option (survey B F2). A
spec's tree version is a constructor argument: `construct('PassiveSpec', build, '0_5')` works live
(`scripts/check-construct.lua:55`). And any load reloads the whole build: `ConfigTabClass:Load` starts with
`self.configSets = { }` (`Classes/ConfigTab.lua:904-907`, v0.25.0).

### S1 §5. The prototype writer

`writer.mjs` (96 lines, **revised** from "about 110") writes a plan (schema 11) as one PoB2 file, a loadout per stage,
in either dialect: v023 (`useSecondWeaponSet`, group `slot`, `customMods` input) or v025 (`weaponSet`, `set1..3`,
blocks). Against the bridge-compiled `file-run` fixture, loadout by loadout (`proto.lua`) [V]:
- **With the plan's raw item texts:** TotalDPS 23.49 → 19.54, resistances and Evasion differ, and two granted groups are
  missing. The texts lack the base implicits the bridge adds (D-435) and PoB's default quality (`NormaliseQuality`).
- **With the bridge's normalized item texts** (`ITEMS_FROM`): every figure identical on the old pin except TotalEHP, and
  the same groups apart from item ids. On the new pin both dialects agree with each other, and with the fixture but EHP.
- **The EHP gap is large:** 2,428 against 2,815 (`{b}`); 2,896 and 2,894 against 4,308 (`{n}`, `{m}`). S1 put it down
  to the enemy reference hits that `withReferenceHits` (`src/plan/compiler.ts:880`) adds before the compile.
  **Probable, not tested (revised, L1-16).**

**Limits.** The writer needs from outside itself: the class and ascendancy ids of the plan's tree version (hardcoded
9/3); each item's normalized text, which needs PoB (`construct('Item')`, `NormaliseQuality`, `BuildRaw`,
`data.itemBases`: the calls that broke in cluster 9b); the main and minion skill indices; the companion's id. Best from
`compile_check`'s reply. It replaces `Compile.lua`'s content building (`:1661-2066`, 302 lines), most of the build helpers and
about half of `compile_stage` and `compile_finish`: about 450 lines. `compile_check` (1,126), the check inputs (367)
and `stage_checks` with the measures (385) stay. `BuildOps.lua` doesn't shrink: its calls also back the editing tools.
Estimate [I]: a TS writer of 500–800 lines (the inverse of `readBack.ts`'s `PobFile`), `compile_stage` refactored into
`measure_stage`, a `normalize_items` action, about 30 engine test files moved. Roughly 4–6 work units.

### S1 §6. What can't move to files

- **Node power:** a `GetMiscCalculator` call per candidate node, hundreds per question. A 0.2–0.6 s load each rules
  files out.
- **Trade query generation:** it drives `TradeQueryGenerator` internals (cluster 3, 51 failures).
- **Lookups, coverage, `compile_check`:** game-data reads. `compile_check` grows, since it must feed the writer.
- **Post-load reads:** `stage_checks`, `invalid_options` via `debug.getupvalue`, breakdowns, the group mapping.
- **Patches and parse fixes:** they correct PoB itself; PG-109 wraps `ItemsTab:Load/Save`, the load path.
- **The editing tools,** unless they too become "edit the XML and reload", at 115–340 ms per edit.

### S1 §7. Hazards on the load path

- **Auto level.** A file with `characterLevelAutoMode="true"` is calculated at its saved level (90), then PoB
  re-estimates the level from the tree (`Modules/Build.lua:1045-1048`, v0.25.0) and sets 12. The next rebuild gave Life
  543 instead of 1,582 (compile-better, old pin, `autolevel.lua`) [V]. Files for measuring use manual mode; only the
  deliverable gets auto mode (D-196). The bridge already compensates for its own loads (`keepLevel`).
- **State a load loses:** `mark_switched` (PG-106), the main and minion indices, the group mapping. Re-apply them.
- **A failed load.** A load after a raising load fails (survey B F6, `SyncLoadouts` → `RefreshBuildPlannerSets`). A
  design that leans on loads must fix F6 first.
- **Migration changes meaning:** the `slot` drop, Default Attack groups, adoption of plain copies, weapon-set flags
  reconciled on every `BuildOutput`. A load gives the new pin's meaning, not the file's.
- **A load never fails on bad content.** An unresolved gem, an unknown option or an ill-fitting off-hand loads silently.
  The preflight and post-load comparisons must carry all validation.

Of survey D's clusters, only 9a (custom modifiers, 67 tests) is a write-side break PoB's migration absorbs, and even
there `configInputs`' custom-mod handling (`Compile.lua:3301`) and the line parse (`:916-935`) need the new model. The
tree (135), trade (51), weapon sets (11), patches, data and groups are not helped; 9f (the failed load) gets worse [I].

### S1 open questions

1. **Deliverable:** the writer's XML, or PoB's re-save of it (`PlayerStat` lines, PoB's sorted format)?
2. **Dialect:** emit the newest form per feature, with a check that the oldest supported form loads the same?
3. **Tree version:** keep a plan's `versions.treeVersion` until it is migrated, or always take the newest?
4. **Measures:** only the weapon set as a variant file, or all config variants?
5. **Old forms:** should the upgrade load old fixtures, so a dropped form becomes a judgment item? (After K7, old-pin
   state against new-pin state.)
6. **Editing tools:** should `add_gem`, `add_item` and `set_tree_state` become "edit XML and reload"?
7. **Survey B's lever instead, or as well?** Shape probes and fingerprints would have caught F2, F3, F4 and F7 at
   upgrade step 3, at a fraction of the cost.

## Part two: [S3] the coupling map and an adapter

### S3 §1. Every PoB touch in `pob-api/`

- **The bytecode scan** (`bcscan.lua`) lists every global and constant-key access in `pob-api/API/*.lua` and
  `bootstrap.lua`: 12,131 records. Exact for globals [V].
- **A line classifier** (regex families per surface, strict and loose, strings and comments removed): **1,631 to 1,861
  of 11,535 code lines touch PoB (14 to 16%)**. Spot checks put the loose count's noise at about 25% [V].

**Global reads (revised, L1-10).** S3 gave 758. Recounted from the scan: **702 reads of PoB names in 13 of 14 modules**,
plus 56 `_G` reads, some PoB (`_G.main` 11, `_G.build` 11) and some not (`_G.utf8`, `_G.io`). By name: `build` 530,
`main` 36, `SkillType`/`SkillTypeName` 25, `copyTable` 17, `data` 16, `wipeGlobalCache`, `modLib` and `common` 9 each.
By module: BuildOps 304, Compile 138, NodePower 100, Lookup 32, Handlers 26, Coverage 26, Trade 22, Sets 19,
bootstrap 12, Overlay 12, Util 4, Patches 4, ParseFixes 3; Server none. Some go through `rawget`, as
`rawget(_G, 'latestTreeVersion')` (`BuildOps.lua:2895`) and `rawget(_G, 'data')` (`Handlers.lua:134`).

| Surface | Touch lines | Changed v0.23.1 → v0.25.0 | Broke us |
|---|---:|---|---|
| (i) Headless entry, `main`, Build | 132 | `HeadlessWrapper` restructured; `SyncLoadouts` refreshes the planner; latest tree `1_0` | F6 (3 tests); the policy failures |
| (ii) Calc API | 161 | `GetMiscCalculator` drops `unpack`; `skipEHP`; `BuildOutput` reconciles sets | not directly: the most stable |
| (iii) UI-tab internals | 482–494 | config blocks, a second `shown` wrapper, new gates; `weaponSet`, runes; `set1..3`, adoption | customMods 67, weapon sets 11, PG-54 22; two silent |
| (iv-a) Passive spec, tree | ~300 | `CountAllocNodes` 7th return, constructor, tree `1_0` | code held; tree data broke |
| (iv-b) Skill and gem records | ~550 | little | no |
| (iv-c) `Item` class | ~130 | class rewrite, base resolution, variant filters | Overlay, 8 test sites; F10 |
| (v) Data tables, libraries | 107 | `itemBases` keyed by id; rune schema; 3 options gone, 15 new | 9b 21, 9d 15, 9e 6, TS readers |
| (vi) Trade classes | 32 | `FinishQuery` passes a table, no wrapper | 51 tests |
| (vii) Patches, introspection | 22 + 2 modules | 5 fingerprints; PG-106 fixed upstream; `innerShown` one closure deeper | 12 tests; one silent |

Introspection: 4 method wraps, 1 parse-cache write (PG-103), 6 fingerprints, 2 `debug.getupvalue` reads
(`Compile.lua:2720`, `Overlay.lua:66`), and 1 unregistered swap of `calcs.deflectChance` (`Compile.lua:3071-3076`).
`construct()`'s style probe (`Util.lua:15-32`) survived untouched: the adapter pattern in miniature.

**Mirrors: 9 of 14 drifted (revised; S3 said 6 in its summary and 8 under its table, whose rows give 9).** Drifted:
the trade query wrapper (`Trade.lua:523-596`, 51 tests), the filter budget (`src/trade/prefit.ts`), `SHOW_GATES` and
`CONDITION_KEYS` (silently), custom-mod line stripping, unique loading, rune-list entries (a crash), the variant filter
(F10), PG-106's gem-count rule. Held: currencies, trade types, sort weights, dialog defaults, the arbiter evade figure.

Outside `pob-api/`:
- 50 test files hold about 350–400 lines of Lua that reach PoB through `__test_eval`.
- **Boot copies (revised, L1-18).** Of S3's six, two only check line order in `bootstrap.lua`, and
  `tests/integration/gen-golden-stat-fields.lua` was missed. `check-construct.lua`, `pob-internals.lua` and
  `gen-golden-stat-fields.lua` boot vanilla PoB on purpose and should stay independent of the bridge.
- `scripts/pob-internals.symbols.json` has 150 symbols in 12 groups (42 changed) but misses about 20 we read (`data.itemBases`,
  `SkillType`, `calcs.deflectChance`, …) and can't see a shape change. Four of the five worst breaks were shape changes:
  `itemBases` keys, the `customMods` option, the rune schema, the `innerShown` depth.

### S3 §2. TypeScript and scripts that read PoB source

| Reader | Parses | Broke at v0.25.0 |
|---|---|---|
| `src/services/treeService.ts:63-93` | `TreeData/<v>/tree.json` | **yes**: `1_0` ships only `tree.lua`; silent fallback to `0_5` |
| `src/services/fileReader.ts:89-127` | bases, gems, skills, uniques, `GameVersions.lua`, `ConfigOptions.lua` | **yes** (bases keys) |
| `src/services/leagueOverlay.ts:142-192` | base, rune and unique names | **yes** (bases keys) |
| `skills/game-knowledge/scripts/league-digest.mjs:561-590` | gems, bases, runes, tree versions | **yes** (`--reflag`) |
| `skills/game-knowledge/scripts/overlay.mjs:73` | `ModRunes.lua` | data changed |
| `skills/build-guide/scripts/check-run.mjs:7222-7240` | bases, uniques | **yes** (bases keys) |
| `skills/game-knowledge/scripts/rules-index.mjs:414+` | boots the engine | candidates bug |
| `scripts/pin-upgrade.mjs:576-581, 689-691` | newest `tree.json`, manifest | **yes** (missed `1_0`) |

Unbroken: the config-label regexes (`src/handlers/planHandlers.ts:334`, `src/services/readBack.ts:607`), code analysis
(`src/engine/pobSourceNames.ts:280-315`, D-336) and integrity (`src/engine/pinCheck.ts:154-197`,
`scripts/patch-fingerprints.mjs:181`). About 25 test files parse PoB data too. All but the integrity and code-analysis
readers could read an export made by PoB's own loaders (§6). Source readers that remain (L1-4): `pob-internals.lua`,
`gen-expected-mod-text.lua`, and any anchor resolver.

### S3 §3. Citations of PoB

Every `file:line` cite of PoB, re-located in the new tree by its old line's text [V]:

| Where | Files | Cites | Unchanged | Moved, same text | Changed or gone | Ambiguous |
|---|---:|---:|---:|---:|---:|---:|
| `pob-api/`, `src/` comments | 28 | 223 | 5 | 128 | 75 | 15 |
| `tests/` | 53 | 203 | 20 | 124 | 42 | 17 |
| `skills/` | 8 | 40 | 4 | 22 | 11 | 3 |
| `docs/build-guide/` | 63 | 830 | 70 | 535 | 170 | 53 |
| `docs/spec/`, `docs/design/`, `docs/stabilization/` | 19 | 250 | 13 | 134 | 87 | 16 |
| **Total** | **171** | **1,546** | **112 (7%)** | **943 (61%)** | **385 (25%)** | **104 (7%)** |

So 68% are a script's work and 25% need a reader. 22 test files index PoB by line (about 205 reads, mostly in 6 static
tests); 27 failed on this upgrade. **Maintained cites (revised, L1-17):** about 750 with the slice specs, not 640. The
rest is history, which needs only a pin stamp. S3 proposed anchors (a symbol, a data key or a quoted fragment) with a
script that renders the line numbers.

### S3 §4. Our logic against glue, per module

"Pure" is the share of function lines in functions touching no PoB symbol; "glue" the share in functions where 30% or
more of the lines touch PoB (strict classifier) [V].

| Module | Code lines | Touch lines | Pure % | Glue % | With a narrow engine interface [I] |
|---|---:|---:|---:|---:|---|
| Server | 99 | 0 | 100 | 0 | stays (transport) |
| Handlers | 520 | 42 | 63 | 7 | the load moves; the rest stays |
| Sets | 253 | 23 | 29 | 3 | almost all adapter ops |
| Overlay | 185 | 15–19 | 43 | 7 | adapter |
| ParseFixes + Patches | 96 + 207 | 14 + 18 | 9–27 | 0–23 | adapter internals |
| Trade | 627 | 70–78 | 36 | 6 | the generator driving (~350 lines) to the adapter |
| BuildOps | 2,310 | 590–623 | 6 | 28 | ~70% becomes the adapter; ~600 lines of tool logic stay |
| Compile | 2,534 | 419–454 | 18 | 15 | checks stay; build-up and measures call ops |
| NodePower | 2,272 | 230–358 | 13 | 4 | stays in Lua, on the adapter's tree and calc ops |
| Lookup | 1,660 | 139–153 | 32 | 7 | best TS candidate, over exported data |
| Coverage | 689 | 58–63 | 40 | 4 | TS candidate |

About 1,700 of 11,500 lines are glue, spread inside Compile, NodePower, Lookup and Coverage among our rules. So this
upgrade's fixes landed in 10 of 14 modules. S3's "about 640" glue lines in those four has no derivation (L1-21); their
touch lines are 846–1,028.

### S3 §5. The adapter

**Zones.** `pob-api/Engine/` (Session, Calc, Tree, Items, Skills, Config, Sets, Data, Trade, Patches, Compat) is the
only Lua allowed to name a PoB global, class, field or data table. Operations return plain tables in our model
(`TreeGraph`, `SpecState`, `ItemModel`, `SocketGroup`, `GemRef`, `ConfigOption`, `ConfigSet`, `CalcHandle`,
`TradeQuery`). Trees take an explicit version. Version shims live in `Compat`, by capability detection as `construct()`
does. Every upvalue read, wrap and override is a registered patch with a fingerprint.

**Interface: about 95 operations (revised, L1-12: S3's own group counts sum to 95, not 85).**

| Group | Ops | Covers | Replaces |
|---|---:|---|---|
| Session | 8 | boot, `loadXml` (resets tabs after a raising load), save, rebuild, versions, level, `withState` | 13 hand-rolled restores |
| Calc | 12 | output, calculator handles and `measure`, `withMainSkill`/`withConfig`/`withLevel`, power, breakdowns, `hitVsEnemy` | mirror 10 |
| Tree | 14 | `graph(version)`, specs, `specState`/`setSpec`, paths, `pointCounts`, attribute choices, `scratch` | latest-tree defaults |
| Items | 14 | parse, text, add, equipped, `validFor`, flasks, runes, `lineSelected`, ranges, spawn weights | mirror 13 |
| Skills | 14 | groups with `weaponSets {1,2,3}` and `kind`, gems, skill sets, `setMain`, `resolveGem`, `skillCount` | |
| Config | 10 | options (`conditional` from `^if%u` keys), sets, get/set, custom-mod blocks, `isShown`/`invalid` | mirrors 7, 8 |
| Loadouts | 3 | list, sync, select | |
| Data | 12 | gems, skills, `describe`, stat maps, bases, mods, uniques, minions, `parseMod`, `registerOverlay` | mirrors 11, 12 |
| Trade | 4 | `generateQuery`, `evaluate`, `dialogOptions`, `filterSafe` | mirrors 1–5 |
| Patches | 4 | apply, revert, applied, fingerprints | |

**Size (revised [I]).** S3 gave 2,500–3,200 Lua lines: 85 ops × 20–30 lines, plus 400–500 for model builders and
100–200 for shims. At 95 ops it is about 2,400–3,550. About 2,000 lines move from today's code (BuildOps' tool bodies
~1,500, Trade's generator driving ~350, the rest).

**At v0.25.0** about 15 ops would have changed (L1 counts 14), **2 of them M-sized, not 3 (revised)**:
`Data.registerOverlay` and `Skills.groups`. The others were XS or S: boot, `loadXml`, bases, custom mods, `isShown`,
`generateQuery`, `pointCounts`, the item-set weapon field, the patches' sha1s. Nothing above the adapter changes.

**Where it can't hold (K5).**
- **Node power needs PoB objects.** It reads `PassiveSpec`'s per-allocation fields (`.path` 26, `.modKey` 21,
  `.allocMode` 19, `.alloc` 14, `.depends` 8, …) on live and scratch specs (`NodePower.lua:885-895`). `TreeGraph` and
  `SpecState` have none of them, so it needs a zone inside `Engine/` (the review's `Engine/Power`).
- **Iteration order is a parity risk.** `run_pass` relies on `pairs(spec.nodes)` order, since `modKey` twins are cached
  first-measured (`NodePower.lua:625-640`). A plain-table copy of 4,914 keys iterated differently at 1,593 positions.
- `GemRef` "as a thin view over PoB's records" contradicts "never PoB objects".
- The bytecode test sees global names only. `_G.x`, `rawget(_G, …)` and a PoB object passed or returned get past it.

**What it would have confined**, by survey D's 471 failures:

| Category | Tests | Share |
|---|---:|---:|
| **A: confined** to adapter or exporter (trade 51, customMods 67, bases and runes 21, construct 9, patches 12, `tree.json` readers 21, failed load 3, ConfigTab scrape 2) | 186 | 39.5% |
| **P: tree-version policy**, not an adapter's; **up to 168 (revised, L1-15)**, as some also meet the id-keyed bases | 168 | 35.7% |
| **B: model change** (third weapon set, Default Attack groups, PG-54 fixed) | 36 | 7.6% |
| **C: not code** (golden values, game data, cites, the config baseline) | 79 | 16.8% |
| n/a | 2 | 0.4% |

By root cause, 18 of 27 (67%). The latest tree is hard-coded at **four sites, not three (revised)**:
`Compile.lua:1623`, `BuildOps.lua:2738` and `:2895`, `Lookup.lua:671-672`. In hours (S4's model, re-scored by the
review), most of the saving is the exporter, anchors and tree policy; the adapter alone is about 9% (design §3) [I].

### S3 §6. The data exporter

A Lua script writes JSON with PoB's own loaders after the fetch, and on both trees at an upgrade, so its diff is the
game-data part of the upgrade report. A TS loader with schemas replaces the regex readers.

| File | Content (PoB's loader) | Replaces |
|---|---|---|
| `meta.json` | `launch.versionNumber`, tag, commit, `treeVersionList`, latest tree | tree-version reads |
| `tree-<v>.json` | `main:LoadTree` → `PassiveTree`: nodes, links both ways, attribute options, recipes, classes | `treeService.ts`, `league-digest`, `rules-index`, ~7 tests |
| `bases.json` | type, tags, implicits, socket limit, buffs, requirements | `fileReader`, `leagueOverlay`, `check-run`, tests |
| `gems.json`, `skills.json` | `data.gems`, `data.skills` subset, call literals (D-336) | `fileReader`, tests |
| `uniques.json`, `socketables.json` | `data.uniques`, `main.uniqueDB`; `data.itemMods.Runes` | `leagueOverlay`, `overlay.mjs`, `check-run` |
| `config-options.json` | var, type, label, list, defaults, placeholder, gate keys | label readers, `planChecks`' scrape |
| `misc.json`, `quests.json` | `data.misc`, monster tables, `data.costs`; `QuestRewards` | `referenceData`, `planChecks` |
| `mods.json` (optional) | `data.itemMods.*` (tens of MB) | schema and pattern-library checks |

Its schemas are where shape probes belong: they would have flagged the `itemBases` keys, the `customMods` removal and
the rune fields at fetch time. About 10 MB per pin without mods. **Corrections (K8, revised):**
- **Bases by id.** v0.25.0 has 28 display names shared by two or more bases; `data.itemBasesByName[name]` is a list
  (`Modules/Data.lua:1164-1188`, v0.25.0). Export by id, with a name index of lists.
- **Gate keys, not visibility.** What a gate means is a ConfigTab closure over `mainEnv`
  (`Classes/ConfigTab.lua:610-631`, v0.25.0). `isShown` and `invalid` stay live, fingerprinted.
- **Its own minimal boot,** not through the adapter. Keyed by commit and a hash of its sources: `fetch-pob.mjs` does
  nothing on a clean checkout, so an export hooked only to the fetch goes stale.

### S3 open questions

1. **Tree-version policy:** compile 0.5 plans on `0_5`, which v0.25.0 still ships, or always on the newest tree?
2. **TS migration:** Lookup, Coverage and Compile's checks to TS later, or "adapter only"?
3. **The export's home:** `vendor/.pob-export/` (rebuilt, ignored), or committed per pin (about 10 MB)?
4. **Test reach-ins:** keep `__test_eval`, limit it to a test surface, or retire it?

S3's order: the bytecode ratchet and shape probes (cheap), the exporter, the explicit tree version, the adapter in
slices (Session, Config, Trade and Patches first; Skills last), anchors, then logic to TS. The design's revision 1 keeps
the order and makes the adapter conditional on held-out evidence.

## Corrections from the review

| Figure | In the spike | Corrected | Source |
|---|---|---|---|
| PoB global reads | 758 (S3); "in 7 modules" (design rev 0) | about 700 (702, plus 56 `_G`) in 13 of 14 modules | L1-10, recount |
| Mirrors drifted | 6 (S3 summary), 8 (S3 table) | 9 of 14 | L1-11 |
| Adapter operations | 85; 3 M-sized changes | about 95; 2 M-sized | L1-12 |
| Set-2 measure as a file | 1.1–2.2× (the boss figure) | 4–8× a flip, +0.4–0.7 s per loadout | L1-6, K2 |
| Compatibility check | the promise holds | both sides on the new pin: blind to the `slot` drop | L1-1, K7 |
| More stable as a file | weapon sets, custom modifiers, tree version | only the item-set weapon flag | L1-2, K2 |
| Prototype writer | about 110 lines; EHP gap from reference hits | 96 lines; the cause probable, untested | L1-16 |
| Latest-tree sites, policy share | three; 168 tests | four; up to 168 | L1-15 |
| Maintained cites | about 640 | about 750 with the slice specs | L1-17 |
| Boot copies | six | four real, one missed; three vanilla on purpose | L1-18 |
| Export bases, config | by name; visibility conditions | by id with a name index; gate keys | L1-7, L1-8, K8 |

## Evidence

Scripts in `S-6-probes/` (see its README): `run.mjs` and `lib.lua` (the runner), `timing.lua`, `autolevel.lua`,
`compat.lua`, `ws2.lua`, `writer.mjs` and `proto.lua` (S1), and `bcscan.lua` (S3). When copied, `bcscan.lua` reproduced
the spike's 12,131 records and `writer.mjs` its prototype files, byte for byte [V]. The classifiers, the citation
re-locator, the raw JSON and TSV outputs, the save-method diffs and both full reports stay in the coordinator's session
folder.
