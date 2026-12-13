# Spike S-5 — the PoB2 v0.25.0 pin: five surveys
Read at PoB2 v0.23.1 (7d6f530cbdab20389ff8bc6ba97a37ac27f74e41); its PoB citations are not maintained.
Date 2026-12-12, native Windows. Upgrade from `v0.23.1` (`7d6f530`) to `v0.25.0` (`9a094f8`, manifest 0.25.0), run with
`scripts/pin-upgrade.mjs` (D-508) on branch `pin/v0.25.0`. Five read-only surveys followed: A the passive tree, B the
bridge's PoB internals, C the patches and weapon sets, D the triage of the failing tests, E the committed data and
documents. Amendment 17's port draft (`fc0f29f` on `pin/v0.25.0`) and the design `docs/design/2026-12-12-pob-upgrades.md`
were built from them. **[V]** = run or read here, **[I]** = inference. "v0.23.1 `src/…`" and "v0.25.0 `src/…`" are PoB's
trees; other paths are ours, as on `pin/v0.25.0`. The upgrade's outputs sit in `vendor/.pin-upgrade/v0.25.0/` (ignored).

## Summary

- **v0.25.0 is 1.0's passive tree and 1.0's rune values on top of 0.5's gems, uniques and bases** (E). It also carries
  PoB's class-system rewrite, a new HeadlessWrapper and per-skill weapon sets. The first two were on PoB's `dev` at S-2
  [V]; the third weapon set landed at release (design §2) [I].
- The upgrade broke **471 tests** that pass on v0.23.1, in 86 suites, and stopped with **613 judgment items**. The
  reflag step failed. The script retired no patch. [V]
- One cause dominates: **the 1.0 tree.** PoB now defaults to `TreeData/1_0`, which ships `tree.lua` only. Our TS reads
  `tree.json`, and our compile ignores a plan's tree version. Tree-rooted failures: 212 of 471, cascades included. [V]
- Four more causes break whole features: trade query generation (F1), custom modifiers (F2), item bases keyed by
  metadata id (F3), and the weapon-set model. [V]
- What holds [V]: `construct()`, the bootstrap, ParseFixes (PG-103), the skill-slot refresh (D-428), PG-109 and PG-114,
  `trade_evaluate_items`, export (now byte-stable), lookups, coverage and `manage_sets` in the engine.
- PoB fixed PG-54/PG-74 (granted groups keep supports), PG-99 and PG-106 upstream. [V]

## What v0.25.0 is, as data (E §0, A §1)

| Area | v0.23.1 → v0.25.0 |
|---|---|
| Tree | `GameVersions.lua:11-13` adds `"1_0"`, now `latestTreeVersion`. 1_0 ships `tree.lua` only. 4,914 → 5,422 nodes, 1,623 → 2,046 groups. Classes 8 → 10: Duelist (Knight, Master at Arms), Shadow (Assassin, Infiltrator). Ascendancy starts 22 → 26; ascendancy entries 23 → 27 (Abyssal Lich has no start node of its own). Passive names 1,995 → 2,178. Jewel sockets 18 → 66, plus 17788 `containJewelSocket`. |
| 0_5 tree | Not frozen. v0.25.0's 0_5 `tree.lua` adds 30100 and 38813, renames 4 for spelling, changes 2 stats and 1 link. Its lines shift from 1409 on. |
| Gems | One new name in `Data/Gems.lua` (Empowered Sparks II). None of the 1.0 digest's 146 gems. |
| Uniques | The same 441 names. None of the 1.0 digest's 43. Many lines changed. |
| Bases | 8 new Runeforged/Runemastered quarterstaff and bow bases; 3 `Shrine Sceptre (…)` names gone; no 1.0 swords or daggers. **Keyed by GGG metadata id** (`Data/Bases/ring.lua:110-116`), with `data.itemBasesByName` and `data.getItemBase(name)` (`Modules/Data.lua:1158-1190`). |
| Socketables | `Data/ModRunes.lua` adds 18 (13 Jiquani's and 4 Atziri's soul cores, Vizoma), renames "Legacy of Edyrn's Tusks", and changes the lines of 464 of 569 shared slot entries (244 socketables): 1.0's values. New schema: `levelReq`, `limit`, `localMod`, `canSocketIn*`, `bonded` replace `rank`/`isSocketBound`. |
| Campaign | `Data/QuestRewards.lua` byte-identical: no Act 5/6 rows. |
| Config | Removed `customMods`, `doomBlastSource`, `curseOverlaps`. Added 15, among them `monsterPower` (placeholder 20). |

Megalomaniac has no lines at v0.25.0: it is generated from notables with a `recipe` (`Data/Uniques/Special/Generated.lua:107-127`),
and 1_0 has 0 `recipe=` fields against 875 in 0_5. Anoints of 1_0 notables (Unbending 1352, …) fail the same way. [V]

## The upgrade run

| Step | Result |
|---|---|
| stage | ok. Reported `treeVersion {old: "0_5", new: "0_5"}`: `pin-upgrade.mjs:576-591` counts only folders with a `tree.json`, so **1_0 was missed** and no tree-version item was raised (CLAUDE.md step 4). |
| probe | ok. 150 symbols, 42 changed. |
| fingerprints | ok. 4 patches, 6 fingerprints, 5 changed. Rereads: `pob-api/API/Trade.lua`, `scripts/check-construct.lua`. |
| pin, fetch | ok. Head `9a094f8`; HeadlessWrapper sha1 `68c13a90…`. |
| skillSlotMethod | ok: method and warning both found. |
| gate | ok as a step. First run: 276 suites, 4,730 tests, 523 failed. Retired none. |
| rulesIndex | ok. 193 changed candidates, 7 check problems. |
| reflag | **failed.** `league-digest.mjs --reflag conquerors-of-wraeclast` exits 1 on ENOENT for `TreeData\1_0\tree.json`. A second bug sits behind it (E §2). |

The run took 432 s. The working tree held an uncommitted `scripts/pin-upgrade.mjs` fix for running without mise. [V]

**613 judgment items, by kind:** test 514 (the Windows baseline's failures included), golden 43 (41 PlayerStat figures
and AC-F24 twice), symbol 42, retirementTest 6 (PG-114 ×3, PG-103, PG-106 ×2), fingerprint 5, reread 2, rulesIndex 1. [V]

## D: the 471 new failures

Population: gate run 2 (274 suites) plus gate run 3 (the NFR suites `compilePlanNfr` and `tradeQueryNfr`), against the
v0.23.1 Windows baseline (49 failing tests and 3 suites that fail to run: 52 entries, all still failing). 523 failing
entries, less those 52, give 471. Each sits in one cluster. [V]

| # | Cluster | Tests | Largest suites |
|---|---|---:|---|
| 1 | The 1.0 passive tree | 135 | researcherLookups 20, compileSchema8 15, nodePowerOpenSpell 13, nodePower 12 |
| 2 | `new()` called old-style | 9 | lookupGameData 6, baseImplicits 2, engineShapes 1 |
| 3 | Trade query generation (`dkjson.lua:420` strfind) | 51 | findUpgrades 36, trade.lua 4, findUpgradesLoadout 3 |
| 4 | Weapon sets | 11 | weaponSetSlots 4, weaponSetGroups 3, manageSets 2, toolFixesD460 2 |
| 5 | Patches and the parse fix | 12 | patchFingerprints 5, pg114 3, pg106 2, parseFixes 1, patches 1 |
| 6 | PoB's numbers moved | 10 | golden 3, engineTree 2, six suites with 1 |
| 7 | Cascades | 82 | planFromBuildReader 24, compileReadPlan 18, readPlanCompile 17, pricingPiece 15 |
| 8 | Static tests citing PoB lines or docs | 27 | pobGapsDefenceStudy 9, patternLibraryEngine 6, buildGuideAmendment13Docs 4 |
| 9a | `customMods` → `<CustomModifierBlock>` | 67 | compileBossMeasure 19, compileMeasures 16, compileCompanion 10, compileCount 10 |
| 9b | Item bases re-keyed, rune data shape | 21 | leagueOverlay 11, baseImplicits 3, socketTable 2 |
| 9c | Default Attack and granted groups | 22 | grantedGroupSupports 8, advice 3, compileGrantedQuality 3 |
| 9d | Game data content | 15 | lookupGameData 5, modelCoverage 5, v1CustomDefenceMods 2 |
| 9e | Config options and ConfigTab code | 6 | planChecks 6 |
| 9f | A load after a raising load | 1 | protocol.lua 1 |
| 9g | Not the pin (commit `e3c95ef`: `leagueDigest.test.ts:611` spawns without env) | 1 | testSpawnEnv 1 |
| – | Unclassified | 1 | compileMinion 1 |

- **Cascades:** 76 ENOENT on `plan.json` (plan_from_build stops at the tree question; root cluster 1), 1
  compilePlanNfr (cluster 1), 2 protocol.lua (9f), 3 compileGrantedQuality (9c). Tree-rooted in all: 212. [V]
- **Unclassified:** compileMinion's disabled Pounce group, "socket group 2 has no active skill". Either v0.25.0 builds no
  active skill for a disabled group, or Pounce's data changed. Not settled. Low-confidence placements: compileGrantedQuality
  ×3 (9c), toolFixesD460 ×2 (4), modelCoverage AC-K53 (9d), 34 trade tests inferred from `isError` (3),
  compileMovementTier's record-size bound (6).
- **B corrects cluster 2:** `construct()` holds. The failures come from test Lua that calls `new` directly. [V]

### Golden figures (`tests/integration/golden.test.ts`, `grenadator.xml`)

The last column is S-2's dev head (`bb52d6b`, 2026-10-03). **In October, PoB's dev head already gave TotalDPS
88,549.77 and ChaosResist 57, the same as v0.25.0.** [V]

| Stat | v0.23.1 | v0.25.0 | Change | D's reading | Dev head, Oct |
|---|---:|---:|---:|---|---:|
| AverageDamage = AverageBurstDamage | 148,612.3888 | 150,980.0006 | +1.59% | hit up: 1.0 skill/gem data; plausible | – |
| Speed | 0.5 | 0.51 | +2.00% | a new 2% speed source; source to name | 0.51 |
| Cooldown | 2 | 1.9608 | −1.96% | 2/1.02, the same source | 1.961 |
| TotalDPS | 85,452.1235 | 88,549.7704 | +3.63% | = hit × speed (1.0159 × 1.02) | 88,549.77 |
| WithBleedDPS / WithPoisonDPS | 85,757.0257 / 85,549.6922 | 88,860.7706 / 88,649.2904 | +3.62% | consistent | – |
| BleedDPS / PoisonDPS | 304.9022 / 97.5687 | 311.0002 / 99.5201 | +2.00% | follow speed | – |
| IgniteDPS | 18,635.1852 | 20,644.8145 | +10.78% | far over the hit: 1.0 ailment rules; check | – |
| TotalDotDPS / FullDotDPS | 19,037.6561 / 19,842.0186 | 21,055.3348 / 21,875.7846 | +10.60% / +10.25% | follow ignite | – |
| WithIgniteDPS | 104,087.3087 | 109,194.5849 | +4.91% | consistent | – |
| CombinedDPS | 104,489.7796 | 109,605.1052 | +4.90% | TotalDPS + ignite | 108,094.50 |
| FullDPS | 218,252.3852 | 228,303.8829 | +4.61% | consistent | 226,793.28 |
| ChaosResist | 55 | 57 | +2 points | no obvious source; mildly suspicious | 57 |
| ChaosMaximumHitTaken | 6,918 | 7,167 | +3.60% | follows ChaosResist | – |
| Fire/Cold/LightningMaximumHitTaken | 11,832 | 11,721 | −0.94% | resists 75% and Life 2,977 unchanged; suspicious | – |
| PhysicalMaximumHitTaken | 3,909 | 3,877 | −0.82% | Armour unchanged; suspicious | – |
| TotalEHP | 11,833.3728 | 11,798.2993 | −0.30% | follows the max hits | 11,798.30 |
| LifeLeechGainRate | 164.3304 | 4.4917 | −97.27% | leech rework; verify first | – |
| ManaLeechGainRate | 35.2176 | 2.9333 | −91.67% | leech rework | – |
| LifeRegenRecovery | 137.2 | 145.7 | +6.20% | 1.0 regen data; plausible | – |
| ManaRegenRecovery | 51.3 | 52.6 | +2.53% | plausible | – |
| ManaCost | 166.087 | 166 | −0.05% | cost now rounded; plausible | – |
| ManaPerSecondCost | 83.0435 | 84.66 | +1.95% | 166 × 0.51 | – |
| SpiritUnreserved | 13 | 15 | +15.38% | 2 Spirit of reservation (gem data) | 15 |
| SpiritUnreservedPercent | 9.6296 | 11.1111 | +15.38% | follows | – |

New outputs (11): Ward 105 (the build's own "Ward: 58" and "Ward: 47" item lines, now counted), WardRegenRecovery 5.3,
WardCost/WardPerSecondCost/WardPercentCost 0, Life/Mana/EnergyShieldLeechDuration 1, LifeLeechAmountTotal 7.9775,
ManaLeechAmountTotal 5.2098, EnergyShieldLeechAmountTotal 0. AC-F24's numeric output keys lost 23 (the leech
Instance/Instant/InstantRate/PerHit/Rate families, the MaxLeech rates, `WardRechargeDelay`). The saved PlayerStat list
grew 109 → 120, losing none. Life 2,977, Armour 10,008 and the elemental resists did not move. [V]

**Reading.** D: the DPS moves are one story (hit +1.6%, speed +2%, ignite +10.8%); Spirit and regen are ordinary 1.0
data. Verify before recording: the leech collapse, ChaosResist +2, and the max hits falling with Life, Armour and
resists unchanged. S-2's column adds: the hit, speed, ChaosResist, EHP and Spirit moves were on `dev` by October, so they
are deliberate refactor-half changes, not launch noise. CombinedDPS and FullDPS were still lower then, so the ignite
move landed later. [I]

## A: the passive tree

**`tree.lua` against `tree.json`.** PoB never reads `tree.json`, in either version: `PassiveTree` loads
`TreeData/<v>/tree.lua` (v0.23.1 `src/Classes/PassiveTree.lua:49,75`; v0.25.0 `:70,96`). Only our TS and two scripts
read `tree.json`. It was not even the engine's tree at v0.23.1: its 0_5 `tree.json` held two nodes the 0_5 `tree.lua`
lacked (30100 Movement Speed, 38813 Devotion to the King) and one different link (30233). On v0.25.0 the two 0_5 files
agree on every field we read. `tree.lua` is a pure table literal: no comments, long strings or expressions; only `\"`
and `\n` escapes; raw UTF-8. [V]

**The TS side.** `TreeService.hasLocalVersion` asks for `tree.json` (`src/services/treeService.ts:63-66`) and falls
back silently to the newest folder that has one, hard fallback `"0_5"` (`:69-90`, `:84`). So every request for 1_0 gets
0_5's graph, labelled 0_5: path tools, `search_tree_nodes` distances, read-back names (390 ids named wrongly), and
plan_from_build's "newest", which then leaves nothing out. `league-digest.mjs:587` and two tests crash on ENOENT
instead. `TREE_JEWEL_SOCKETS` (`src/server/toolSchemas.ts:28-41`) lists 19 sockets; PoB builds jewel slots from
`build.latestTree`, now 67. `analyze_build` still defaults to `"3_26"` (`treeService.ts:833-836`). [V]

**How the compile ignores the plan's tree version.** Every path that makes or checks a spec uses `latestTreeVersion`:
`compile_check` loads `main:LoadTree(latestTreeVersion)` (`pob-api/API/Compile.lua:1623`, reported at `:1650`);
`new_build` runs PoB's `newBuild()` (`pob-api/API/BuildOps.lua:2730-2745`), whose first spec is
`PassiveSpec(build, latestTreeVersion)` (v0.25.0 `src/Classes/TreeTab.lua:48`); `create_spec` does the same
(`BuildOps.lua:2895`). `versions.treeVersion` only feeds a version note (`src/plan/record.ts:1607-1619`). So 0_5 node
ids are checked against 1_0: "node 26725 (Jewel Socket) is not connected" because 26725 now hangs off 12276, not 57703.
Honouring it needs three sites: `compile_check`, `new_build` (re-init spec 1 at the version) and `create_spec(v)`; PoB
supports all three (v0.25.0 `src/Modules/Main.lua:348-356`, `src/Classes/PassiveSpec.lua:45-47,429-433`). [V]

**What PoB does.** A new build and a character import get 1_0. A saved `treeVersion="0_5"` build stays on 0_5, with no
prompt; the UI offers "Convert to 1_0" (v0.25.0 `TreeTab.lua:505-516, 568, 591-614`). Probe on `grenadator.xml`: loads
on 0_5 with 122 nodes, `showConvert=true`; PoB's convert leaves 45 on 1_0. Specs may mix versions; jewel slots always
come from the latest tree; game data is 1.0's whatever the tree. [V]

**Node continuity, 0_5 → 1_0** [V]:

| Measure | Count |
|---|---|
| Shared / gone / new ids | 4,786 / 128 / 636 |
| Gone by kind | 93 small, 19 notable, 15 ascendancy, 1 keystone |
| New by kind | 379 small, 101 notable, 90 ascendancy, 48 jewel, 12 attribute, 6 keystone |
| Shared: same name / name and stats / links / all three | 4,396 / 3,829 / 4,316 / 3,496 |
| Shared: same position (group, orbit, index) | 102 |
| Renamed shared ids | 390 (e.g. 151 Accuracy → Frenzy Charge Duration) |
| Notable and keystone names (1,225) | 1,136 keep their id, 3 moved, 86 gone |
| Alternate starts | 12795 Path of the Sorceress, 57253 Path of the Warrior on 0_5; none on 1_0 |
| Class and ascendancy starts | the same 6 class starts; existing ascendancy starts keep their ids |
| Jewel sockets | all 18 of 0_5 survive, many rewired (26725, 54127) |

**Fixtures.** 118 of 638 fixture files embed node ids; 189 name a tree version, all `0_5`. Build XMLs stay valid as
they are (PoB keeps their version). With a compile that honours `versions.treeVersion`, every plan fixture stays valid.
Without it: 15 plan fixtures pass on 1_0, 5 need a socket reroute (schema7-ladder, fifteen-stage, file-run ×2,
compile-better-run), and 5 need new 1_0 trees (titan-rake ×2, open-spell ×2, run-a-trees; the last relies on 12795). [V]

**Options for the TS tree.** A: parse `tree.lua` in JS (prototype ~40 lines, 1_0 in ~38 ms, 0 differences from
LuaJIT+dkjson; `TreeService` runs on it unchanged). B: convert with LuaJIT into a cache. C: ask the engine (breaks
C-43a's no-engine tools). D: commit a converted `tree.json`. **A recommended**, with versions from `GameVersions.lua`, a
named failure instead of the silent fallback, and the same reader in `league-digest.mjs` and `pin-upgrade.mjs`. Also:
regenerate `TREE_JEWEL_SOCKETS`; optionally skip `*.webp` (~6.1 MB of 1_0 art) in the sparse fetch. [V]/[I]

## B: the bridge's PoB internals

| # | Finding | Bites | Size | Decision? |
|---|---|---|---|---|
| F1 | `FinishQuery` hands its callback the inner query **as a table**, without `{query, sort, engine}` (v0.25.0 `TradeQueryGenerator.lua:966-994, 1133`; v0.23.1 `:963-1090`). `Trade.lua:564` decodes it as JSON. | `trade_generate_query`, `find_upgrades`, trade links | S | No; `blockedMods`, pseudo stats optional |
| F2 | The `customMods` option is gone; custom modifiers live in `configSet.customModsList` blocks (v0.25.0 `ConfigTab.lua:958-1000, 1256-1295`) | every compile with `config.customMods`; plan_from_build's reader | M | **Yes** |
| F3 | `data.itemBases` keyed by metadata id, not name | Overlay uniques, `Compile.lua:1222-1229` `item_exists`, tests, TS regex readers | S | No |
| F4 | Rune schema changed; Overlay's runes lack `levelReq`, so every item socketing one crashes (v0.25.0 `Item.lua:1767-1772`) | league overlay socketables | M | **Yes** (sidecar) |
| F5 | `Overlay.lua:181` calls `new('Item', raw, 'UNIQUE', true)` | overlay uniques | XS | No |
| F6 | A load after a load that raised fails at v0.25.0 `ImportTab.lua:376`, until restart: the new constructor's `RefreshBuildPlannerSets` reads the half-built tabs | protocol tests; production after any failed load | S | **Yes** |
| F7 | `invalid_options` finds nothing: ConfigTab wraps `shown` once more, so `innerShown` is one closure deeper (v0.25.0 `ConfigTab.lua:867-874`). Probe: 571 controls, 0 found. | V2's `unproduced-state` callout, silently | XS | No |
| F8 | Option gates gained `ifPlayerFlag`, `ifMinionFlag`; `Compile.lua:1263-1264` and `Lookup.lua:1603-1604` lack them | conditional options | XS | No |
| F9 | Options removed and added (see the data table) | baseline names `doomBlastSource`; V2 flags `monsterPower` on every stage | S | **Yes** |
| F10 | `Lookup.lineIsSelected` (`:867-871`) skips PoB's versioned/grouped variant filter | coverage over-reports 41 uniques | XS | No |
| F11 | PoB fixed PG-54: granted groups keep and apply their supports | D-398's "dropped" warnings never fire | S | **Yes** |
| F12 | `_SimpleGraphic.def.lua` (stubs, `LoadModule`, callbacks) is outside `manifest.xml` and unpinned; sha1 `39415077…` | pin integrity | S | Light |
| F13 | Test Lua calls `new(…, args)` (8 sites) and `data.itemBases[<name>]` (3) | tests | XS each | No |
| F14 | Dead `mainObject` fallback in `bootstrap.lua:103-120` (now `__mainObject__`); stale cites | none at runtime | XS | No |

- **The class system.** `new(className, extraArg)` raises on any extra argument; constructors are methods
  (`new("Item"):Item(raw, …)`, v0.25.0 `Modules/Common.lua:189-245`). `construct()` (`pob-api/API/Util.lua:15-32`)
  detects it and passes `check-construct.lua`. PoB has no old-style call left. [V]
- **HeadlessWrapper** is 78 lines; the stubs moved to `_SimpleGraphic.def.lua` and write globals `__callbackTable__` and
  `__mainObject__` (`== launch`). The print override, `disableDevAutoSave`, `GetTime() == 0` and the load path all hold.
  v0.25.0 uses `?.` syntax; LuaJIT `2460b3ff` accepts it. [V]
- **F1's fix**, verified by probe: wrap as `{ query = copyTable(q), sort = {['statgroup.0'] = 'desc'} }`. Body Armour
  and Ring 1 then gave weight groups of 30 and 33, in about 2 s each. `stats` now always holds weight, `and` and `not`
  groups; `MAX_FILTERS = 35` became a complexity budget of 200, and `gen.modWeights` is no longer truncated. [V]
- **Also:** the first save/load round trip isn't idempotent (weapon-set reconciliation); node power may be slower
  (no full-DPS cache under overrides); PoB's own pricing moved to GGG's Currency Exchange API (we don't call it). [V]
- **B recommends** shape probes in `scripts/pob-internals.lua` (base keys, options written, rune fields, upvalue reads)
  and D-509-style fingerprints on `debug.getupvalue` reads. [I]

## C: the patches and the weapon sets

| Entry | Bug fixed in v0.25.0? | Retirement case | Verdict | New sha1 (v0.25.0 lines) |
|---|---|---|---|---|
| PG-106 gem-group recount | **Yes** (#2411; `SkillsTab.lua:1890-1899`) | failed (PoB counts 9), but confounded: a plain copy is now adopted as the granted group | retire as a bug; keep the wrap as a D-518 entry for switched groups (decision) | `6d1b14b7…` (`SkillsTab.lua:1881-1926`) |
| PG-109 rune rolls | No | passes | keep | Load `639e88a6…` (`ItemsTab.lua:1223-1350`); Save `5d2bb31e…` (`:1352-1442`) |
| PG-114 granted skill quality | No (#2577 not in; `CalcSetup.lua:2017` still sets 0) | passes | keep; fix the test's fixtures | ProcessSocketGroup `65913fa6…` (`SkillsTab.lua:1318-1417`); CalcSetup `7fea0bb9…` (`CalcSetup.lua:1923-2034`) |
| PG-103 Crystalline Phylactery | No | passes | keep; fix one test (17788 has no switch copy on 1_0) | unchanged `21210f79…` (`ModCache.lua:1356` → `:1808`) |

All five `patchFingerprints` failures and the `patches.test.ts:53` failure are these stale sha1s (`Patches.lua:98, 152,
155, 223, 227`). PG-106's wrap still matters for D-518: PoB counts only enabled groups, and the case "a disabled switched
group counts" still passes. PoB's rule also differs at one edge (a granted active gem before an ungranted one). PG-114's
three failures are fixture shifts: item-granted skill levels are now capped by character level **and attributes**
(v0.25.0 `CalcSetup.lua:675-700`), and quarterstaves gain a Default Attack group. [V]

**PoB's new weapon-set model** (v0.25.0) [V]:
1. Item sets carry `weaponSet` 1..3; `useSecondWeaponSet` is only migrated on load (`ItemsTab.lua:85-87`), and writes to
   it are ignored. Weapon slots gain "Set 3" copies, live only with `AdditionalWeaponSet`, whose one source is Master at
   Arms's Manifold Master (`ModParser.lua:3250`). Trees gain `<WeaponSet3>`; set points cost `sum − max` (`Build.lua:1027-1034`).
2. Skill groups carry `set1`/`set2`/`set3` (nil = on). An ordinary group's `slot` is legacy; `slotEnabled` is gone.
3. The calculation's set follows the main group: `env.weaponSet = override.weaponSet or GetSocketGroupWeaponSet(mainGroup)`
   (`CalcSetup.lua:1090`). Every enabled group takes part; groups on another set apply their buffs to the main skill
   (`:760-787, 2550-2590`) and reserve only in their own set.
4. Every `BuildOutput` rewrites set flags to where a skill is valid (`CalcsTab.lua:510-514`, `SkillsTab.lua:1523-1575`).
5. PG-74 is fixed: a slotted plain group's supports migrate into the granted group, and its slot is cleared
   (`CalcSetup.lua:800-812, 2030-2039`). Every set's main hand grants Default Attacks; Spear Throw is one now.

Our side assumes the old model throughout: the compile puts groups on sets by `slot` (`Compile.lua:1712-1718,
1877-1893`) and measures set 2 by toggling the dead flag (`:2921-3018, 3206-3227`), so **every "set 2" measure silently
measures set 1**. NodePower sizes pools for two sets; `Sets.lua` and `BuildOps.lua:1368, 2312` read dead fields; the plan
schema, compiler, record, V1 and both file readers carry 1|2 shapes. The compile also loses a plan's granted-skill copy
(PG-108/D-512), which PoB now adopts as its own group. **Option B** (keep two sets, write `set<n>` flags, re-do the set-2
measure, refuse set 3; about two work units) is recommended now; **Option A** (three sets, plan schema 12; three to four
units) when a Master at Arms build is wanted. [V]/[I]

## E: data and documents

- **Rule-changer index** (D-401): candidates ascendancies 22 → 26, ascendancy notables 208 → 260, keystones 33 → 38,
  uniques 436 → 433, phrase-matched gems 195 → 197, unobtainable uniques 7 → 10. Of 193 changed: 52 new ascendancy
  notables, 6 new keystones, Dance with Death removed, 14 ids reworked under new names (Infernalist, Blood Mage and
  Acolyte of Chayula sections need rewriting). [V]
- **A candidates bug:** 9 nodes come out with no lines, because 1_0 marks choice notables `isMultipleChoiceVariant` with
  inline `options` (15 such nodes) and `rules-index.mjs:474-486` reads only 0_5's form. Fix before any rewrite. [V]
- **7 check problems:** Igniferis's Light Radius sign; Redflare Conduit and Sierran Inheritance swapped a −15% Cold
  Resistance line; Blessed Bonds and Merit of Service now unobtainable; Against the Darkness's garbled line now clean;
  Megalomaniac empty. [V]
- **Rewrite effort:** ~25 mechanical edits; ~100 node lines and ~15 blocks to write; ~45 to re-read; ~200–300k
  tokens. [I]
- **Reflag, second bug:** `league-digest.mjs:581` reads base names as `itemBases["<name>"]` keys, now metadata ids. With
  that regex, 35 runes-of-aldur items flip yes → no, all wrongly. The same regex is in `src/services/leagueOverlay.ts:142-160`,
  `src/services/fileReader.ts:96` and `check-run.mjs:7234`. [V]
- **A corrected reflag would give:** conquerors-of-wraeclast 5 of 211 in pin (Vizoma; the four new ascendancies),
  runes-of-aldur 302 of 324 (Edyrns Tusks → no), forbidden-rites 17 of 19 (the soul cores). Duelist and Shadow stay
  `[not in pin]`: the digest lists classes as ascendancies. 1.0's gems, uniques and new bases stay out of the pin. [V]
- **The CoW sidecar:** Vizoma retires; three stat orders of Legacy of Horns of Brynden moved; one line is no longer a rune
  line. `--reflag` doesn't rewrite it. `rune-slots.json`'s 0.5 corpus now matches 217 lines (test wants > 300). [V]
- **Data files:** `map-monsters.json` values identical, refs moved (`Misc.lua:7,9` → `:8,10`); `config-baseline.json`
  names `doomBlastSource`; `sockets.json`'s test parser hits the re-keying; `progress.json`, `areas.json`, `limits.json`,
  `ascendancy.json`, `gems.json`, the Arbiter and waystones are 0.5 facts the pin can't update. 32 of 37 `pob-data` refs
  hold, 5 moved with the same text. [V]
- **Citations re-located:** `pob-gaps.md` 146 (13 same, 94 moved, 24 changed or gone, 15 ambiguous); `patterns.md` 30
  (3, 19, 6, 1+1); the spine 40 (1, 17, 10, 2+10). Pin statements to update: `pob-gaps.md:3-4`, `pob-upstream.md:3-4`,
  the spine (D-107, D-140, A-12, HG-11, HG-15, R-25, constraints), `README.md:12, 259`. [V]
- **PG entries:** likely fixed upstream PG-99, 106, 110, 111, 55 (and PG-114, PG-103 by their tests, though C finds both
  still present); reworked nodes move PG-15, 16, 45, 67, 84; Megalomaniac is a new gap. [V]/[I]

## Open questions for the user

**A, the tree.**
1. Should a plan naming `0_5` compile on the 0_5 tree (a 0.5 tree with 1.0 data), or every plan on 1_0 as today?
2. On a 0_5 build, should plan_from_build's "newest" drop only missing nodes, also the ones 1_0 disconnects (PoB's
   convert keeps 45 of 122), or offer PoB's convert outright?
3. Re-author the large real-run fixtures (Titan Rake, open-spell, run A) on 1_0, keep them on 0_5, or retire them?
4. Should the static TS tree tools keep their own graph, or become engine-backed (against C-43a)?
5. Which tree versions should the TS side serve: every version in `treeVersionList`, or the latest plus 0_5?

**B, the bridge.**
1. Custom modifiers: one "Default" block (D-469's comment lines kept) or one titled block per reason? Should the plan
   reader take block titles as reasons?
2. Overlay sidecars: carry `levelReq`, `limit`, `canSocketIn*` and bonded lines (`schemaVersion: 2`), or default them in
   Overlay.lua, and to what?
3. Failed-load reset: in `load_build_xml`, or a D-509 patch of `ImportTab:RefreshBuildPlannerSets`?
4. `monsterPower`: list it in the baseline (with what rationale), set it in plans, or leave it a V2 finding? Confirm
   dropping `doomBlastSource`.
5. Retire PG-54 and D-398's "dropped" warning? Re-examine PG-51, PG-108 and PG-114 on the same basis?
6. Expose PoB's NOT filters (`blockedMods`) and pseudo-stat choices in `find_upgrades` and `trade_query_options`?
7. Pin `_SimpleGraphic.def.lua`'s sha1 in `pob-pin.json`?
8. Keep our currency conversion on poe.ninja, or plan a move to GGG's Currency Exchange API (needs approval)?

**C, patches and weapon sets.**
1. D-518 without PG-106: keep the switched-group count as a patch under a new gap number, or let V1 count them?
2. When a granted active gem precedes an ungranted one, does the group fill a skill slot in the game?
3. In 1.0, does a buff on weapon set 2 apply while set 1's skill is used, with its Spirit reserved only on set 2?
4. The third set: support it now (Option A) or refuse it (Option B)? Are Manifold Master builds in scope for 1.0?
5. Is capping an item-granted skill's level by character level and attributes the game's 1.0 rule?
6. `manage_sets`: keep `use_second_weapon_set`, or replace it with `weapon_set: 1..3`?
7. Should the compile stop writing granted-skill copies and write supports into PoB's own granted group?

**E, data and documents.**
1. What is v0.25.0's "engine data version" for D-107, and is a 1.0 guide acceptable while 1.0's gems and uniques exist
   only through the overlay?
2. Duelist and Shadow in the 1.0 digest: count class names as in the pin, or stop listing classes as ascendancies?
3. Legacy of Edyrns Tusks: accept "no longer in the pin", or add an apostrophe-blind match?
4. New vocabulary families for 1.0 mechanics (Nightguard, Glory, Covenants, stealth, Ready stance, Warband), or `none`?
5. Re-run "PoB models it" on every index entry, or only the changed ones?
6. Megalomaniac's block: delete it, or point it at a new PG entry?
7. `rune-slots.json`: keep the 0.5 corpus as evidence, or rebuild from 1.0?
8. Are the CoW poe2db pages saved, or may an agent re-fetch them at the digest's pace?
9. Campaign data for 1.0 (acts 5–6): this amendment or a later one?
10. The Arbiter of Divinity and the 0.5.5 waystones as endgame benchmarks under 1.0: keep or replace?
11. Upstream-fixed PG entries (PG-99, 106, 110, 111, 114, 55): retire, or keep as closed history?

D raised no question for the user.

## Probes

`S-5-probes/` keeps survey A's tree reader (`luaparse.mjs`), its LuaJIT reference (`tojson.lua`), the continuity
compare (`tree-continuity.mjs`, adapted to read `tree.lua` directly) and the load probe (`loadprobe.lua`). Each takes its
paths as arguments. The parser, the continuity compare and the load probe were re-run on 2026-12-12 and gave the
survey's numbers. Its README says how to run them.
