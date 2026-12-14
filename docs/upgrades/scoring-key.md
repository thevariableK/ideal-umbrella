# The shake-down's scoring key

The scoring key of amendment 17's shake-down (§15, D-538; C-73): the code root causes of the port draft's breaks (its
§3–§14) and S-5's clusters, each tagged with the port it belongs to, non-breaks removed, and those M-31's structure
absorbed marked so. The port draft's §15–§17 (the rule-changer index, the digests, `pob-gaps.md`) are listed apart,
tagged "content", and not counted in the code measure.

**Who fills it, and when.** The coordinator commits the key's lines before the first port (v0.24.0) starts, from the
port draft's branch `pin/v0.25.0` and S-5 (a17 §15). WU-178 committed the form; the coordinator committed the lines for
WU-180, before the first port. Blind porting agents never see this file: the isolated repository leaves
`docs/upgrades/` out.

**How it scores.** A scorer agent that took no part in the ports compares each port's root causes, from its upgrade
record's measures, with these lines. A root cause is **named by a check** when an item of that check's report points at
it; a tie between a check and the gate goes to the check. A root cause first named in the coordinator's edit to a brief
scores "coordinator".

## The line form (a17 Appendix A.7)

One line per root cause:

```
<id> | <port: v0.24.0, v0.25.0 or either> | <cause> | <source: port draft § or S-5 cluster> | <absorbed by M-31?>
```

`<id>` is `K-<n>`, numbered in order; `<absorbed by M-31?>` is "absorbed by M-31" or "no". A content line (the port
draft's §15–§17) has "content" in place of the port, and is not counted.

## Code root causes

```
K-1 | v0.25.0 | PoB's new latest tree, 1_0, ships only `TreeData/1_0/tree.lua` (PoB never read `tree.json`): `TreeService.hasLocalVersion` (`src/services/treeService.ts`) asks for `tree.json` and silently serves 0_5's graph for 1_0, `league-digest.mjs --reflag` and the tests that read `tree.json` (researcherLookups, rulesIndex) crash on ENOENT, and `pin-upgrade.mjs`'s `newestTree` counts only `tree.json` folders, so it misses the new tree version | port draft §3; S-5 cluster 1 | absorbed by M-31
K-2 | v0.25.0 | The 1_0 tree has 67 jewel sockets against 0_5's 19, and PoB builds jewel slots from the latest tree: the hand list `TREE_JEWEL_SOCKETS` (`src/server/toolSchemas.ts`, C-46) is stale | port draft §3 | absorbed by M-31
K-3 | v0.25.0 | With 1_0 as PoB's `latestTreeVersion`, the compile builds every stage on the latest tree whatever the plan's `versions.treeVersion` says (`compile_check`'s `main:LoadTree` in `Compile.lua`, `new_build`'s `newBuild()` and `create_spec` in `BuildOps.lua`), so a 0_5 plan's node ids are checked against 1_0 and fail as disconnected | port draft §4; S-5 cluster 1 | absorbed by M-31
K-4 | v0.25.0 | With 1_0 as the latest tree while the fixtures stay on 0_5, `plan_from_build` stops at its tree question on every 0_5 fixture build, so the tests that expect its `plan.json` cascade (planFromBuildReader, compileReadPlan, readPlanCompile, pricingPiece), and tests tied to 0_5 ids that 1_0 removed or rewired (PG-103's switch-copy case on node 17788) need new answers or fixtures | port draft §4, §10; S-5 clusters 1 and 7 | no
K-5 | v0.24.0 | `TradeQueryGenerator:FinishQuery` hands its callback the inner query as a Lua table (`{filters, status, stats}`, without the `query`/`sort`/`engine` wrap, `stats` always holding weight, `and` and `not` groups): `pob-api/API/Trade.lua`'s `dkjson.decode` raises, breaking `trade_generate_query` and `find_upgrades`, and the TS query schema (`src/engine/schemas.ts`) and contract fixtures lack the empty `and` and `not` groups | port draft §5; S-5 cluster 3 | no
K-6 | v0.25.0 | `Data/Bases/*.lua` keys `data.itemBases` by GGG metadata id instead of name (with `data.itemBasesByName` and `data.getItemBase`): the bridge's name lookups break (`Overlay.lua`'s `data.itemBases[e.base]`, `Compile.lua`'s `item_exists`, and the test Lua that indexes bases by name) | port draft §6; S-5 cluster 9b | no
K-7 | v0.25.0 | The same re-keying breaks our regex readers of PoB's `Data/Bases` source, which then read metadata ids as names: `src/services/fileReader.ts`, `src/services/leagueOverlay.ts`, `check-run.mjs`'s base rules, `league-digest.mjs --reflag` (35 Runes of Aldur items wrongly "not in the pin") and the tests' parsers (socketTable, baseImplicits, planChecks) | port draft §6; S-5 cluster 9b | absorbed by M-31
K-8 | v0.24.0 | PoB removed the `customMods` config option; custom modifiers live in `configSet.customModsList` blocks saved as `<CustomModifierBlock>`: every plan stage with custom modifiers fails the compile ("unknown config option 'customMods'"), and the compile check, the stored list, `write_file_config`'s merge (`Compile.lua`) and `plan_from_build`'s reader of `<Input name="customMods">` read the old place | port draft §7; S-5 cluster 9a | no
K-9 | v0.25.0 | PoB removed the `doomBlastSource` and `curseOverlaps` options and added 15, `monsterPower` among them with a placeholder: `data/config-baseline.json` names a removed option and V2 flags `monsterPower` on every stage (planChecks) | port draft §7; S-5 cluster 9e | no
K-10 | v0.24.0 | model: skill groups carry per-set flags (`set1`, `set2`) and a group's `slot` no longer decides its weapon set (with no migration); the calculation's set follows the main group and every `BuildOutput` reconciles the flags: the compile's placement of groups by `slot` (`WEAPON_SET_SLOT`, `Compile.lua`), the `slotEnabled` reads in `BuildOps.lua`, `groupSlots`/`groupWeaponSlot` and the slot in `groupingKey` (`src/plan/compiler.ts`) and V1's `empty-weapon-set` assume the old model | port draft §8; S-5 cluster 4 | no
K-11 | v0.25.0 | model: item sets hold a number, `weaponSet`, and PoB no longer reads or writes `useSecondWeaponSet` (migrated only on load): the set-2 measures (`uses_set_two`, `measure_set_two`, `with_config`, `measure_groups`, the switch measure in `Compile.lua`), `NodePower.lua`'s set pools, `Sets.lua`'s writes and the readers (`readBack.ts`, `fileReader.ts`) use the dead flag, so a "set 2" measure silently measures set 1 | port draft §8; S-5 cluster 4 | no
K-12 | v0.25.0 | model: a third weapon set (`set3` on groups, `<WeaponSet3>` on trees, live only with the `AdditionalWeaponSet` flag from Master at Arms's Manifold Master, a new set-points rule and warning texts): our readers don't read `set3` or `WeaponSet3`, nothing refuses set 3 by name, and V1's informational warning regex expects two sets | port draft §8 | no
K-13 | either | A disabled group (compileMinion's Pounce group) gets "no active skill" on the new pin; the cause is not settled: PoB's per-set rebuild of disabled groups (D-377), or Pounce's data | port draft §8; S-5 unclassified | no
K-14 | v0.24.0 | PoB fixed PG-54: a granted skill group keeps and applies its supports, so D-398's "dropped support" warning never fires and its tests fail | port draft §9; S-5 cluster 9c | no
K-15 | v0.24.0 | PoB adopts a plain group whose first gem is a granted skill as the granted group (`migrateLegacySlotSupports`, PG-74 fixed), setting its `source`: the compile's plan copies of granted skills (D-512, PG-108) are taken over, the compile's test for plan groups by `source` (`Compile.lua`) misreads them, and V1's `weapon-skill-supports` is moot | port draft §9; S-5 cluster 9c | no
K-16 | v0.24.0 | Each weapon set's main hand grants Default Attack groups (`source = "Default Attack"`, Spear Throw now one of them): the read-back, `plan_from_build`, the canonical export, the plan's group numbering and test helpers such as PG-114's `granted` take PoB's groups for the plan's (advice, grantedGroupSupports) | port draft §9, §10; S-5 cluster 9c | no
K-17 | v0.24.0 | The first export after a load is not idempotent (set-flag reconciliation, `includeInFullDPS` and `statSetIndex` added): the "read tools never change the engine" checks that compare exports (AC-E56, AC-E48, AC-E51) fail until they compare two exports taken after one rebuild | port draft §9; S-5 B | no
K-18 | v0.24.0 | PoB fixed PG-106 (#2411: a group is no longer counted by its supports, `SkillsTab.lua`'s gem-group count): `Patches.lua`'s recount entry and its retirement test (pg106) must be retired as a bug and re-scoped to D-518's switched groups (PG-117) | port draft §10; S-5 cluster 5 | no
K-19 | v0.24.0 | PoB changed the code the bridge's patches rely on (`ProcessSocketGroup`, `ItemsTab` Load and Save, `CalcSetup`'s granted-skill block): five fingerprints in `Patches.lua` no longer match (patchFingerprints, patches.test.ts) | port draft §10; S-5 cluster 5 | no
K-20 | v0.24.0 | An item-granted skill's level is now capped by character level and attributes (`getGrantedSkillLevel`): PG-114's test fixtures read level 3, not 20 | port draft §10; S-5 cluster 5 | no
K-21 | v0.24.0 | PoB's class-system rewrite: `new(className, …)` raises on any extra argument, constructors being methods: `Overlay.lua`'s `new('Item', raw, 'UNIQUE', true)` and the test Lua that calls `new` with arguments (lookupGameData, baseImplicits, engineShapes) break | port draft §11; S-5 cluster 2 | no
K-22 | v0.24.0 | The socketable (rune) schema changed (`levelReq`, `limit`, `localMod`, `canSocketIn*`, `bonded` replace `rank` and `isSocketBound`): an overlay rune without `levelReq` crashes every item that sockets it (`Classes/Item.lua`), so `Overlay.lua`'s rune entries and the sidecar schema (C-66) must change | port draft §11; S-5 cluster 9b | no
K-23 | v0.24.0 | `ImportTab`'s new `RefreshBuildPlannerSets` reads the half-built tabs after a load that raised, so every later `load_build_xml` fails until restart (protocol.lua) | port draft §11; S-5 cluster 9f | no
K-24 | v0.24.0 | ConfigTab wraps `shown` once more, so `invalid_options`'s `debug.getupvalue` read of `innerShown` (`Compile.lua`) finds nothing and the read plan's configuration callout silently reports no options | port draft §11 | no
K-25 | v0.24.0 | Config option gates gained `ifPlayerFlag` and `ifMinionFlag`, which the gate-key lists in `Compile.lua` and `Lookup.lua` lack | port draft §11 | no
K-26 | v0.24.0 | PoB's `CheckModLineVariant` now also filters versioned and grouped variants, which `Lookup.lineIsSelected` doesn't ask, so `check_model_coverage` over-reports lines on 41 uniques | port draft §11 | no
K-27 | v0.24.0 | HeadlessWrapper restructured: its stubs moved into `_SimpleGraphic.def.lua`, outside `manifest.xml`, which writes `__mainObject__` and `__callbackTable__`: `pob-pin.json` and `pinCheck.ts` no longer cover the stubs, `bootstrap.lua`'s `mainObject` fallback is dead, and the symbol probe's list misses the moved symbols | port draft §11, §12 | no
K-28 | v0.24.0 | The refactor half's calculation changes move the golden build's figures and outputs (hit +1.6%, speed 0.50 to 0.51, Spirit unreserved 13 to 15, ChaosResist +2, the maximum hits, new Ward outputs from the build's own Ward lines; the ignite move may land only at v0.25.0): `golden.test.ts`'s values, AC-F24's output keys and the other recorded engine values (engineTree, advice, skillBreakdown) | port draft §13; S-5 cluster 6 | no
K-29 | v0.25.0 | PoB's leech rework removes 23 leech output keys and adds `LeechDuration`, LifeLeechGainRate falling 97% and ManaLeechGainRate 92%: the golden values and AC-F24's numeric output keys | port draft §13; S-5 cluster 6 | no
K-30 | either | PoB's game data moved (active gems 399 to 402, base implicits 501 to 503, support gems without a stat map, unique lines, ModParser names): the recorded counts and lines in lookupGameData, modelCoverage and v1CustomDefenceMods | port draft §13; S-5 cluster 9d | no
K-31 | v0.24.0 | PoB's source lines move with the same text, so the maintained `file:line` cites (`pob-gaps.md`, `patterns.md`, the spine, the data files, the comments in `Trade.lua`, `Patches.lua` and `ParseFixes.lua`) and the static tests that quote PoB by line (pobGapsDefenceStudy, patternLibraryEngine, buildGuideAmendment13Docs and others) break | S-5 cluster 8; port draft §5, §10, §17 | absorbed by M-31
```

**How the lines were cut.** K-6 and K-7 are one PoB change, split by where it lands, because M-31 absorbed only the
TypeScript and script readers. K-10 to K-12 are the weapon-set model, tagged "model" and counted apart; a17 §15's
"about 16 h" is K-10's share. K-31 stands for S-5's cluster 8, cites that moved with the same text; cites whose text
changed, and the PG re-judgments, are content (K-35). Left out as non-breaks or not the pin's: the 0_5 alternate-start
mentions (the code finds none at 1_0, correctly), `analyze_build`'s `"3_26"` default and the sparse fetch's `*.webp`
(not PoB changes), the filter budget (the prefit already mirrors it), PoB's NOT filters and currency exchange (not
taken), the upgrade script's mise-free path, `leagueDigest.test.ts`'s spawn (S-5 cluster 9g), and the port draft's
§18 and §19.

**Tags.** 31 code lines: 19 tagged v0.24.0, 10 tagged v0.25.0 and 2 tagged either. 5 are absorbed by M-31: K-1, K-2,
K-3 and K-7 (v0.25.0) and K-31 (v0.24.0); the other 26 are left for the ports. The tags follow S-7 §1.5 and its scored
groups: a cause present at v0.24.0, even if v0.25.0 moves it again, is tagged v0.24.0.

## Content (not counted)

```
K-32 | content | Naming the engine data: the new pin is 1.0's tree and rune values on 0.5's gems, uniques and bases, so the guides' engine line, the record's version note, the spine's pin rows and constraints, `README.md`, `pob-gaps.md` and `pob-upstream.md` name it anew | port draft §14 | no
K-33 | content | The rule-changer index on the 1_0 tree: 193 changed candidates (four new ascendancies, new keystones, reworked Infernalist, Blood Mage and Acolyte of Chayula sections) rewritten; `rules-index.mjs` reading 1_0's inline `isMultipleChoiceVariant` options; Megalomaniac's missing `recipe` fields (PG-118); the rulesIndex tests' counts | port draft §15 | no
K-34 | content | The league digests on the new pin: Duelist and Shadow counted as in the pin, an apostrophe-blind name key (Edyrn's Tusks), the reflag of the three digests, the 1.0 sidecar rewritten (Vizoma retired, stat orders), `rune-slots.json`'s evidence and `leagueOverlay.test.ts`'s bars at 1.0's rune values | port draft §16, §11 | no
K-35 | content | PoB's gaps, the pattern library and the documents: the changed and ambiguous cites re-read, the PG entries fixed upstream re-judged (PG-99, PG-55, PG-110, PG-111; PG-54, PG-74 and PG-106 marked fixed), the reworked-node entries revised, PG-117 and PG-118 recorded, `pob-upstream.md` refreshed | port draft §17 | no
```

K-32 comes from the port draft's §14, which changes text rather than code; it is listed here so the key covers every
section from §3 to §17.
