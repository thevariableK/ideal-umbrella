<!-- Read at PoB2 v0.16.0 (22028e355f447575b1f547fb81e8e53986176031); its PoB citations are not maintained. -->
# The replay of PoB2 v0.15.0 → v0.16.0, scored for the adapter (D-541, WU-185, AC-W188)

The question (amendment 17 §18): would the adapter of §19 (M-33) have made this upgrade cheaper? The interval is the
0.5 launch, which no survey had scored against the bridge. A scorer who had not seen S-6's operation list marked it. The
adapter was taken as §19 states it and nothing more: `pob-api/Engine/` (Session, Calc, Tree, Items, Skills, Config,
Loadouts, Data, Trade, Patches, Compat, Power) is the only Lua that names PoB; `Engine/Power` holds node power's search
and the compile's tree checks on live `PassiveSpec` fields; live operations with feature detection are the default; and
`bootstrap.lua`, `ParseFixes.lua`, TestOps, the exporter and `pin-compat.lua` stay outside. The method and the effort
sizes are S-7 §1.6's: XS 0.5 h, S 2 h, M 6 h, L 16 h; **A** avoided, **C** confined to one `Engine/` module (counted at
half), **U** unchanged.

## 1. The interval

| | Tag | Commit | Date |
|---|---|---|---|
| From | `v0.15.0` | `3e1b71c92dc5f7c295031700746a418558117b06` | 2026-01-14 |
| To | `v0.16.0` | `22028e355f447575b1f547fb81e8e53986176031` | 2026-05-30 |

177 commits. The source was a blobless clone from GitHub (`PathOfBuildingCommunity/PathOfBuilding-PoE2`), read-only, in
a temp folder, deleted afterwards. The bridge was read at `main` `e1840d45` (pin v0.26.0).

## 2. The scripts and their counts

All were run from a temp cwd against the clone.

- **`S-7-probes/churn.mjs`:** 29 of its 31 surface files changed (+5,413 −2,082 lines). There were **197 function
  changes**: 134 changed, 60 added and 3 removed. 8 are class constructors, which leaves 189 named functions. The largest
  were ItemsTab (+652 −162), CalcOffence (+520 −157), Build (+465 −246), TradeQuery (+439 −252), ModParser (+405 −222),
  Item (+307 −131), SkillsTab (+274 −70) and the new TradeHelpers (+536).
- **`S-7-probes/datachurn.mjs`**, at v0.16.0:
  - The bases are unchanged: name-keyed, varargs module.
  - A new tree, `0_5`, ships `tree.lua` only. `treeVersionList` gains `"0_5"`.
  - Gems go from 901 to 873.
  - Rune names stay at 123.
  - Config vars go from 527 to 535: 9 added, and `flameStacks` removed.
  - One new gate key, `ifGemFamily`.
  - No `BuildRaw` marker changed.
- **Supplementary probes** (scratch Lua and Node, run with the repository's LuaJIT on the two tags' files):
  - **Rune fields:** `Data/ModRunes.lua` gains `tradeHashes` on all 259 rune slots. `datachurn.mjs`'s field regex reads
    only 2 to 3 tab indents, and the 0.16 file uses 4, so the script misses this change. S-7 §1.2's "tradeHashes (0.16)"
    is right.
  - **Gems** (`Data/Gems.lua` by id): 30 gone (supports such as Break Endurance, Dazing Cry, Flammability, Leverage and
    Rally), 2 new and 1 renamed. The field set is unchanged.
  - **Trees** (`0_4/tree.lua` → `0_5/tree.lua`, both at v0.16.0): 4,701 → 4,844 nodes. 4,613 keep their id and name, 67
    are renamed, 21 are gone and 164 are new. The node fields gain `aliasPassiveSocket` and `noRadius` and lose
    `applyToArmour` and `recipe`. **Anoint recipes go from 818 to 0.** The tree gains `spriteCoords`.
  - **Fingerprints:** every fingerprint in `scripts/pob-mirrors.json`, `API/Patches.lua` and `API/ParseFixes.lua` was cut
    on both tags with `scripts/patch-fingerprints.mjs`'s `cutFingerprint`. These differ:
    - mirrors: `config-show-gates` and `config-condition-keys` (the gate block gains `ifGemFamily`),
      `trade-currencies`, `trade-dialog-defaults` (`RequestQuery`), `override-deflectChance` (`calcs.deflectChance`,
      and `DeflectionChanceCap` appears), `trade-types` (appears) and `custom-mod-lines`'s `CreateConfigSet` anchor
      (appears);
    - patches: PG-109 (ItemsTab `Load` and `Save`) and PG-118 (`UpdateGlobalGemCountAssignments`), with PG-119's
      `GetLoadoutByName` appearing;
    - ParseFixes: PG-103's ModCache line (appears).

    The rest are unchanged, or absent on both tags because they cite later code.
  - **Name search:** each of the 189 function names was searched for (`:name`, `.name`, `name(` or `'name'`, comments
    excluded) in `pob-api/`, `src/`, `scripts/` and `skills/game-knowledge/scripts/`. **59 have a hit; 130 have none**
    and are counted, not scored. Of the 59, 4 are name collisions: `calcs.defence` (TS words), `copyFile` (our own
    `buildFileWriter.ts`) and ImportTab's `Load` and `Save` (the hits are other classes'; the bridge never calls
    ImportTab). **55 functions are touched.** Two more are touched through other routes: `ItemClass:ParseRaw` through
    `new('Item', raw)`, and `TradeQueryGeneratorClass:RequestQuery` through the `trade-dialog-defaults` mirror.

## 3. The touched changes and the bridge files

**Touched, and no port work on either side** (absorbed live today, or an optional argument PoB added):
- `SetActiveItemSet`, `SetActiveSkillSet`, `SetActiveConfigSet` and `TreeTab:SetActiveSpec` gain an optional
  `deferSync` (`API/Sets.lua`, `API/BuildOps.lua:3394-3602`).
- `UpdateSockets`, `SetDisplayItem` and `CraftItem` (`BuildOps.lua:2257`, TestOps).
- `IsItemValidForSlot` now also accepts jewels in the new gear sockets (`BuildOps.lua:2163`, `Compile.lua:1943`,
  `Coverage.lua:884`).
- `ItemClass:ParseRaw`, `BuildRaw` and `BuildModList` are called live (`BuildOps.lua:614-722`, `Compile.lua:1490`,
  `NodePower.lua:367`).
- `UpdateGlobalGemCountAssignments`: the count rule changed, and the bridge calls PoB's own (`BuildOps.lua:32`).
- `buildMode:SyncLoadouts` adds `loadoutsList`, and the menu's "New Loadout" row becomes "Manage". `Sets.lua:216-224`
  drops every `^7^7` row by prefix.
- `buildMode:OnFrame`, `main:OnFrame` and `RefreshStatList` go through `runCallback` (`bootstrap.lua`).
- `calcs.initEnv` keeps its signature, so `BuildOps.with_weapon_set` (`BuildOps.lua:1551-1580`) wraps it unchanged.
- `itemLib.applyRange` and `modLib.parseMod` are used live (`Coverage.lua:464-485`, `Overlay.lua:184`); the moved
  coverage figures are content.
- `StartQuery` and `FinishQuery`'s callback: the `trade-query-driver` fingerprints are the same on both tags.
  `FetchResultBlock`'s callback gains an optional third argument (`Trade.lua:686`).
- `CalcsTabClass:PowerBuilder` (TestOps only).
- The Load and Save functions of five classes: the file format gains attributes only. The TS readers and `pin-compat`
  ignore unknown attributes.
- `PassiveSpecClass:Load` (legacy class-id map, stale-jewel filter) and `PassiveTree`'s classes, re-keyed by
  `integerId`. The bridge iterates `tree.classes` with `pairs` (`Compile.lua:316`, `BuildOps.lua:3315`), and the
  exporter writes `integerId` (`scripts/pob-export.lua:405-413`).
- HeadlessWrapper's `GetVirtualScreenSize` comes with PoB's own wrapper.
- `ImportTab` moves to OAuth (`main.api`), and trade requests send a bearer token instead of `POESESSID`. The bridge
  sends no PoB HTTP; trade goes through `src/trade/`.
- The rune schema's `tradeHashes`: the overlay's socketables (`Overlay.lua:149`) lack it at 0.16's shape. At 0.16 only
  `InitMods` (which loads the shipped `Data/QueryMods.lua`, so it never reaches an overlay rune) and the Compare tab's
  `findTradeHash` read it, so nothing the bridge runs breaks.

**Touched, as features PoB added that the bridge adopted later** (adoption is product work, which the upgrade did not
force; not scored):
- the loadout methods `GetLoadoutByName` and `SetActiveLoadout` (`Sets.lua`, `NodePower.lua:293-358`,
  `Compile.lua:3604-3658`);
- the gear jewel sockets (`toolSchemas.ts:1650`, `Trade.lua:82`);
- gem corruption as a tool (`set_gem_corruption`, `BuildOps.lua:2667-2759`; D-471, `Compile.lua:2071`);
- `TradeHelpers.getTradeCategory` (`Trade.lua:323`, `Trade.lua:819`);
- `CopyAnointsAndAugments` and the augment and anoint behaviours (`Trade.lua:711-749`);
- the trade types as a parameter;
- `itemLib.isZeroValueLine` (`Coverage.lua:468`).

The forced part of each of these is in the groups below.

**Touched, with port work:** the groups of §4.

## 4. The break groups

| # | Group | Bridge files | Size, h | Mark | What in §19 decides it |
|---|---|---|---|---|---|
| R1 | Set creation changes meaning. `New{Item,Skill,Config}Set` now registers the set in the order list and sets `modFlag`; the old `New*Set` becomes `Create*Set`. A bridge that registered the set itself would now list it twice. `Copy*Set` and `Rename*Set` become methods. | `API/Sets.lua:47-58` (`KINDS`), the create, copy and rename actions | S, 2. Three kinds, one rule, and the set tests. | **C** | Set CRUD is one `Engine/Loadouts` operation family. Today it is also one file. |
| R2 | The weighted-search driver against the 0.16 generator. `FinishQuery`'s status reads `self.tradeTypes[self.tradeTypeIndex]` (nil unless the driver sets it). The dialog adds `includeMirrored`, whose default is on. `options.account` writes the price filter. `FinishQuery`'s sort gains a `meanStatDiff` tie-break, so D-55's canonical order needs re-checking. `currencyTable` renames "Relative" and "Annulment Orb". The category logic moves out of `StartQuery` into `TradeHelpers`. | `API/Trade.lua:36-49`, `54`, `548-628`, `819` | M, 6. Five parity points, each read against the dialog, and a `find_upgrades` corpus re-run. | **C** | The driver is `Engine/Trade`. Today it is also one file (S-7 marked Q1 the same way). |
| R3 | The deflection cap moves into `data.misc.DeflectionChanceCap` (95), and the formula changes. The deflected pass replaced `calcs.deflectChance` and relied on PoB's hard cap of 100. Now it reads 95, returns nil, and falls back to the formula without a word. | `API/Compile.lua:3300-3320` (`deflected_pass`) | S, 2. Lift the cap, then re-check the G9 spike's figure. | **C** | It is an override of `calcs`: `Engine/Calc`. The `override-deflectChance` fingerprint names it on both sides. |
| R4 | The new gate key `ifGemFamily`. | `API/Compile.lua:1299-1301` (`SHOW_GATES`), `API/Lookup.lua:1659-1662` (`CONDITION_KEYS`) | XS, 0.5 | **C** | Both lists become one in `Engine/Config`. This is the only C group whose fix spans two bridge files today. A live operation that took every `if…` key of `ConfigOptions` would make it A. |
| R5 | `BuildModList` drops zero-value lines (`isZeroValueLine`), so coverage's line status must drop them too. | `API/Coverage.lua:464-470` | XS, 0.5 | **C** | Item internals: `Engine/Items` (slice 3, deferred while HG-42 is open). |
| R6 | Patch fingerprints change: PG-109 (ItemsTab `Load` and `Save`) and PG-118 (`UpdateGlobalGemCountAssignments`), with PG-119's anchor appearing. | `API/Patches.lua:140-145`, `337-339`, `465-470` | XS, 0.5 | **C** | `Engine/Patches`. It is confined already today, as S-7 said of P1. These bugs postdate 0.16, so the group is counterfactual. |
| U1 | **The weapon-set pathing rule.** 0.16 splits the tree into separate graphs per allocation mode (`PassiveSpec:CanPathThroughAllocMode`, `GetAllocationPath`, `GetEffectiveAllocationPath`, `pathRoot`). A normal add through a weapon-set branch now re-tags that branch, and `FindStartFromNode` and `BuildAllDependsAndPaths` filter by mode. The bridge mirrors the rule in four places, none of them in the mirror registry. | `API/BuildOps.lua:132-170` (jewel starts) and `990-1060` (tree delta, C-48's retag refusal); `API/Compile.lua:698-705` (tree checks); `API/NodePower.lua:733-790` and `1061-1064` (connectivity, candidates); `src/services/treeService.ts:487-512` (D-460) | L, 16. A model change in four copies (two Lua modules, Lua and TS), with a tool contract (C-48, HG-12). | **U** | The rule spans `Engine/Tree` (the tree delta) and `Engine/Power` (node power, the compile's checks), and §19 keeps `PassiveSpec`'s `path`, `depends` and `allocMode` crossing in Power's zone. The TS copy is outside `Engine/`. |
| U2 | The gem-level model. A max-level gem's +1 moves from `level` into `gemInstance.corruptLevel`: `ProcessGemLevel` under `awakenedMaximum` returns the natural maximum and sets `skillsTab.defaultCorruptionLevel`. | `API/BuildOps.lua:2875` (support candidates), `API/Compile.lua` (plan gem levels), `src/services/fileReader.ts`, `readBack.ts` | S, 2 | **U** | A model change across Skills, the compile and the TS readers. |
| U3 | Trade constants mirrored in TS. The currency labels are renamed (tool text, HG-12). `escapeGGGString` gains a `<tag>{text}` rule, which the TS port in `src/trade/modLines.ts:11,51` copies, unregistered; `tests/fixtures/trade2/expected-mod-text.json` is regenerated by `scripts/gen-expected-mod-text.lua`. | `src/trade/findUpgrades.ts`, `src/server/toolSchemas.ts`, `src/trade/modLines.ts` | S, 2 | **U** | TypeScript, outside `Engine/`. |
| U4 | Trade parity: `ProcessMod` now matches by trade hash, so the weights and the trade2 fixtures move. | `tests/fixtures/trade2/` and the trade tests | S, 2 | **U** | Content (S-7's Q2). |
| U5 | Fixtures and plans on 0_4 ids: 67 nodes renamed, 21 gone and 164 new on 0_5, with the class ids re-keyed. | `tests/fixtures/plans/`, `builds/` and the test literals | M, 6. Far less than 1.0's 128 gone and 390 renamed (S-7's T4, 16 h). | **U** | Content and test literals. |
| U6 | Game data: 30 gems gone. The weapon types are renamed ("One Handed Mace" → "One Hand Mace", and so on) in data the league overlay names. | `data/league/*.overlay.json`, `data/league/rune-slots.json`, fixtures | S, 2 | **U** | Game data and vocabulary. M-31's vocabulary list names them; it doesn't edit them. |
| U7 | Golden figures. 0.5 reworked the calculations: CalcOffence +520 −157, CalcDefence +215 −180, CalcPerform +214 −59, the deflection formula, ancestral boost. | `tests/integration/golden.test.ts` (HG-40) | M, 6 | **U** | Content (S-7's N1). |
| U8 | 0_5 ships no anoint recipes (818 → 0), so the compile's anoint check refuses every anoint on 0_5. This is a PoB data gap; recipes return in later releases. | `API/Compile.lua:1386-1390`, the plan record's anoint | S, 2. A PG entry and the check's message. | **U** | A game fact and a judgment. |
| U9 | Config options: `flameStacks` removed, 9 added. | The option baselines and tests | XS, 0.5 | **U** | Content (S-7's C1). |
| U10 | New item-text lines: `Sanctified`, `Sockets: J …`, the `{unscalable}` prefix, and advanced-copy `{ … }` lines parsed. | The TS item readers, `pin-compat` re-saves | XS, 0.5 | **U** | Outside `Engine/` (S-7's E3). |
| U11 | The rule-changer rewrite on 0.5's data. | `data/rules/`, `skills/game-knowledge/scripts/rules-index.mjs` | L, 16 | **U** | Content (S-7's D2, 24 h on 1.0). |
| U12 | Anchors that no longer resolve where 0.16 rewrote a cited function (`ProcessMod`, `getAnoint`, `NewItemSet`), and the PG re-judgments. | The maintained texts | S, 2. An estimate; not run (§6). | **U** | Judgment (S-7's N3). |
| U13 | Pin statements and the upgrade record. | The spine, the README, the record | S, 2 | **U** | Documents (S-7's N4). |

**Avoided by M-31** (in place on both sides of the comparison, so not credited to the adapter):

| # | Group | Size, h | What avoids it |
|---|---|---|---|
| M1 | The compile builds on `latestTreeVersion`, so 0_4 plans would be checked on 0_5. | M, 6 | The tree policy (D-531). S-7's T1 shape. |
| M2 | TS and the scripts read `tree.json`; 0_5 ships `tree.lua` only. | M, 6 | The export and the readers (D-529, D-530). S-7's T2. |
| M3 | The upgrade script's `newestTree` counts only `tree.json` folders. | XS, 0.5 | The script's fix. S-7's T3. |
| M4 | `file:line` cites that only moved: ItemsTab +652, Build +465, TradeQuery +439 and others. | M, 6 | Anchor citations (D-532). S-7's N2. |
| M5 | The league digests re-flagged. | S, 2 | The upgrade script's step 7. S-7's D3. |

## 5. Totals, and the adapter's saving

| | Groups | Hours |
|---|---:|---:|
| Avoided by the adapter (A) | 0 | 0 |
| Confined to one `Engine/` module (C) | 6 | 11.5 (5.75 at half) |
| Unchanged (U) | 13 | 59 |
| **The interval's touched work, M-31 in place** (A + C + U) | 19 | **70.5** |
| Avoided by M-31, apart | 5 | 20.5 |
| The interval's gross (as S-7 counts it) | 24 | 91 |

**The adapter's saving: 5.75 h**, all of it from the half credit on confined groups. That is **8.2% of the touched work
(70.5 h) and 6.3% of the gross (91 h)**. Without R6, which is confined already today (S-7's convention for P1 and H1),
the marginal saving is 5.5 h. Its ceiling, if a confined fix cost nothing, is 11.5 h (16% of 70.5 h).

**Beside S-7 §1.6 (v0.24.0/v0.25.0):** the adapter alone saved about 13.75 h of 148.5 h, about 9% (marginal 12.25 h).
Here it saves 5.75 h of 91 h, about 6%. The two readings agree: the adapter's share is single-digit, and most of an
upgrade's work is content and model change, which no layer absorbs. On this interval no group is A.

**What decides the result:**
1. **U1, the weapon-set pathing rule (16 h, U).** This interval's largest architectural item is a model change. It is
   mirrored in two `Engine/` modules (Tree and Power) and in TS, and §19 keeps `PassiveSpec`'s per-allocation fields
   crossing in Power's zone. The adapter would leave it as it is. If a second scorer counted its Lua part (about 10 of
   the 16 h) as one Tree/Power unit and so C, the saving would rise by about 5 h.
2. **R2, the trade driver (6 h, C).** This is half the confined hours. It is one file today (`Trade.lua`), so its 3 h
   credit is S-7's convention: a narrow module with contract tests is cheaper to fix. It is not a spread the adapter
   gathers.
3. **The content groups U5, U7 and U11 (28 h, U).** They set the denominator. The launch's new tree, calculations and
   rule changers cost what they cost on either side.

**The rule's arithmetic (for the coordinator's costed case):** at about 5.75 h an upgrade, about three upgrades return
about 17 h. That figure is set against M-33's cost of 4M to 6M tokens (§24) and its hours. Under the strict reading in
§6 it is about 0.75 h.

## 6. Limits, and where a second scorer might differ

- **What the text-heuristic churn misses (S-7 §1.9):**
  - It splits top-level functions only, so changes inside local tables and closures are missed. Examples:
    `currencyTable`, `tradeCategoryNames` ("One Handed" → "One Hand"), `legacyClassIdMap`, the `addJewelSockets`
    closures and the `controls` callbacks in `RequestQuery`. I found these through the fingerprint cut and by reading
    the diffs.
  - It misses data shape inside data files. `datachurn.mjs`'s rune regex misses 4-tab fields (`tradeHashes`), and it
    does not compare trees or gem ids. I probed those by hand (§2).
  - The name search misses indirect calls (`ParseRaw` through `new('Item')`) and code reached only through the mirror
    registry (`RequestQuery`), so I added both by hand. It also over-counts: 4 name collisions.
- **The direction of the replay:** this is a backward replay. The bridge as it is today (built for v0.26) was read against
  a 0.15→0.16 diff. Where today's code uses something 0.16 added, I counted adopting it as feature work, not port cost
  (§3). Where today's code mirrors a 0.16 rule (U1, R5, U3's `escapeGGGString`), I counted the change as what a bridge
  written at 0.15 would have had to follow. A scorer who counted adoption as upgrade work would add hours to both sides,
  and mostly to U: the corruption tool, gear jewel sockets and the trade behaviours are tool contracts, in TS.
- **The C credit:** five of the six C groups (R1, R2, R3, R5, R6) are confined to one bridge file already today. Their
  credit is S-7's convention: the half cost models a small module behind contract tests. It does not model any
  gathering. A strict scorer, crediting C only where today's fix spans more than one file (R4), would get a saving of
  0.25 h. A generous one, also taking U1's Lua part as C, would get about 10.75 h. The range is about 0.25 h to 11 h,
  around 5.75 h.
- **The sizes are judgment:** U1 at L (versus M), U11 at L (no candidate list was run on 0.5's data), U5 at M and U12 at
  S were estimated, not measured. The anchor check was not run on v0.16: today's citations name v0.26 code, so the run
  would measure the ten releases back, not this interval.
- **R6 is counterfactual:** PG-109, PG-118 and PG-119 are bugs of later releases. I kept the group because S-7 scored
  its P1 the same way.
- **R4 could be A:** a live operation that took every `if…` key would absorb it. S-7 marked its like group (C3) A,
  crediting the exporter, but today's Lua still keeps two hand lists.
- **Unregistered mirrors found** (a note for D-533's registry; the fingerprints would not have named these changes):
  - the weapon-set pathing rule (U1's four places);
  - `src/trade/modLines.ts`'s port of `escapeGGGString`;
  - `src/services/tradeQueryBuilder.ts`'s `CATEGORY_MAP`, which copies `getTradeCategory`'s ids;
  - `Coverage.lua`'s zero-value rule.
- **Not run:** the engine was not run on either tag. Whether `main:Init`'s new `PoEAPI` object needs anything headless
  was read, not tested.

## 7. The costed case (the coordinator's, D-541's rule)

§1 to §6 are the blind scorer's. This section is the coordinator's. It sets the replay beside the other two pieces of
D-541's evidence and applies the rule: go ahead only if the saving repays M-33's cost within about three upgrades. I
checked two of the deciding claims against the code: the weapon-set pathing rule is copied in `Compile.lua`,
`NodePower.lua` (its `allocMode` key) and `src/services/treeService.ts` (`weaponSetNodes`), and the trade driver is one
file.

**The evidence of the saving.**

| Source | The adapter's share | Per upgrade |
|---|---|---|
| This replay, v0.15 → v0.16 (held out, blind) | 5.75 h of 70.5 h touched, **8.2%** (range 0.25 h to 11 h) | ≈ 5.75 h on S-7's sizes |
| S-7 §1.6, v0.24 / v0.25 (survey D) | 13.75 h of 148.5 h, **9.3%** | ≈ 6.9 h a release |
| The shake-down's coupling, `shakedown-score.md` (all coupling, the adapter's ceiling) | 19.7% / 21.3% / 10.9% of code hours | 1.05 h / 0.64 h / 0.64 h of agent time |

The coupling row is a ceiling, not an estimate. It counts every coupling hour, as if the adapter removed all of it,
whereas the replay and S-7 both credit the adapter with only half of a confined group. v0.26.0's row is D-540's held-out
release, and it is the lowest.

**In tokens.** Each port's engine part was ≈ 2.95M, ≈ 1.98M and ≈ 2.55M (the score's target 3), ≈ 2.49M on average.
- **The replay's share:** 8.2% of that is **≈ 0.20M a release**. The strict reading gives ≈ 0.01M and the generous one
  ≈ 0.38M.
- **The coupling ceiling:** 19.7% × 2.95M, 21.3% × 1.98M and 10.9% × 2.55M give 0.58M, 0.42M and 0.28M, ≈ **0.43M a
  release**.

**In hours.** v0.26.0's 3,085,335 tokens took 28,684 s of agent time, ≈ 0.39M tokens an hour. At that rate the replay's
saving is ≈ 0.5 h of agent time a release, and the coupling ceiling ≈ 1.1 h. The coordinator's and the user's hours are
not clocked in any record (the score's limits). Both are spent mostly on the gates (HG-11, HG-12, HG-40, HG-8), which
the adapter does not touch.

**The cost.** M-33, its build alone, is **4M to 6M tokens** (§24 of amendment 17), ≈ 10 h to 16 h of agent time at the
same rate. On top of that come:
- five units;
- three user-signed slices, each held to an empty corpus diff;
- HG-42 asked before slice 3;
- the parity risk S-7 and the design review name: node power's iteration order.

**The rule.**

| Reading | Saving over three upgrades | Against 4M to 6M | Upgrades to repay |
|---|---:|---|---:|
| The replay, central | ≈ 0.6M | 10% to 15% | ≈ 20 to 30 |
| The replay, generous | ≈ 1.1M | 19% to 29% | ≈ 11 to 16 |
| The coupling ceiling (all coupling removed) | ≈ 1.3M | 21% to 32% | ≈ 9 to 14 |

No reading repays the cost within three upgrades, not even the ceiling, which credits the adapter with more than any
scorer did. At three or four PoB2 releases a year, the central reading repays in five to ten years. The reasons the
saving is small are in this replay and the score:
- The cost of an upgrade lies in content, model changes and test literals, all of which the adapter leaves unchanged
  (59 h of the 70.5 h here).
- M-31's checks already avoid 20.5 h of this interval, and they are in place either way.
- What is left as coupling is mostly already confined to one file (R1, R2, R3, R5, R6).

**The recommendation: no.** Mark M-33 "declined", and let the ratchet and the fingerprints hold the line, as D-541
provides.

**A smaller follow-up.** The scorer found four mirrors outside D-533's registry: the weapon-set pathing rule (four
places), `modLines.ts`'s `escapeGGGString`, `tradeQueryBuilder.ts`'s `CATEGORY_MAP`, and Coverage's zero-value rule.
Registering them costs well under one unit. It would make the fingerprints name a change the adapter would only have
confined.

**HG-41's answer.** The user, 2026-12-17: "Decline M-33". M-33 is declined: its rows in the spine read "declined",
and the ratchet and the fingerprints hold the line (D-541). The four unregistered mirrors are left for a later registry
unit, not this milestone.
