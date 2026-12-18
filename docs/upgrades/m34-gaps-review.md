<!-- Read at PoB2 v0.26.0 (3d6df1a6600976d50131baa5698e606f31e51db5); its PoB citations are not maintained. -->
# M-34: the PoB gaps list on v0.26.0

WU-193's half for `docs/build-guide/pob-gaps.md` and `docs/build-guide/pob-upstream.md` (amendment 17 §20, D-543,
AC-W196), 2026-12-17, in the `m34` worktree on PoB2 v0.26.0 (`3d6df1a`, game 1.0). Every entry that states a PoB
behaviour was re-read against v0.26.0's code or data (`vendor/PathOfBuilding-PoE2/src/`, with v0.25.0's tree from
`vendor/.pin-upgrade/v0.25.0/` for "since when"), or by the retirement tests and the upgrade's corpus diff. No probe was
started and no network request was made, so "upstream" means what v0.26.0's code holds, not the tracker's state.

**Counts:** fixed by PoB: 5; still a gap: 90; changed, re-worded: 18; ours, not a PoB behaviour: 10; closed before M-34: 8; new in M-34: 2 (133 entries before M-34, numbers 85 and 115 unused, and two new).

"Fixed by PoB" entries are closed in `pob-gaps.md`, each with the release and how it was read. "Changed, re-worded"
entries are still gaps (or half) whose wording the 1.0 data or a release changed. "Still a gap" includes entries whose
status was only raised from "reported" to "confirmed" by this read. The amendment's named entries: PG-99, PG-106,
PG-111 and PG-55 were already closed by their upgrades and hold; PG-110 is still a gap (re-worded); PG-15, PG-16,
PG-45, PG-67 and PG-84 were re-read on the 1_0 tree (PG-45, PG-67 and PG-84 re-worded); Megalomaniac's empty unique is
PG-121 (v0.25.0's), confirmed (1_0 has no anoint recipes), so no new entry.

## Every entry

| Entry | Verdict | How checked (on v0.26.0) |
| --- | --- | --- |
| PG-1 | fixed by PoB | v0.26.0: `mostNumerousSupportCount` sets every tied colour (CalcSetup); v0.25.0 still had the if/elseif |
| PG-2 | fixed by PoB | v0.24.0 (PR #2521, merged to dev 2026-09-29): `supportGrantedInheritedLevel` (CalcActiveSkill), read in v0.25.0 and v0.26.0 |
| PG-3 | still a gap | re-read on v0.26.0 by the upgrade (U-16); unchanged since |
| PG-4 | changed, re-worded | code: 1.0 made it the meta gem Projected Mirage; no gem has `skill_can_own_mirage_archers`, not in `metaGemConfigs` |
| PG-5 | still a gap | code: `base_number_of_additional_fissures` has no map; penalties mapped |
| PG-6 | still a gap | code: `support_spell_cascade_number_of_cascades_per_side` has no map |
| PG-7 | still a gap | code: no file in `Modules/` mentions Glory; line unparsed (ModCache) |
| PG-8 | still a gap | code: `damageTypeHitAvgLucky` unchanged; Esh's stat unmapped |
| PG-9 | still a gap | code: `metaGemConfigs` the same nine keys as v0.25.0; the seven unmodelled |
| PG-10 | still a gap | code: `ConcussiveRunesPlayer` has no skill entry; stat unmapped |
| PG-11 | still a gap | ModCache: both lines unparsed; nothing in `Modules/` |
| PG-12 | still a gap | ModCache and stat map (U-16 re-anchored) |
| PG-13 | still a gap | stat map: unmapped |
| PG-14 | still a gap | stat map: both stats unmapped |
| PG-15 | still a gap | ModCache: 0_5 and 1_0 wordings unparsed (1_0's Echo line too) |
| PG-16 | still a gap | ModCache and tree data: 1_0 expends 3, 0_5 2, both unparsed |
| PG-17 | still a gap | stat map: `MidnightStarPlayer`'s petal and crystal stats unmapped (status raised to confirmed) |
| PG-18 | still a gap | stat map: trigger stats unmapped (status raised to confirmed) |
| PG-19 | still a gap | ModCache: unparsed |
| PG-20 | changed, re-worded | code: the line parses (`ExtraSkillVariant`), Decompose is Triggered; `trigger_on_X_units_travelled` unmapped |
| PG-21 | still a gap | stat map: copy and spread stats unmapped |
| PG-22 | still a gap | stat map: unmapped |
| PG-23 | still a gap | stat map: unmapped |
| PG-24 | still a gap | code: `AftershockChance` read nowhere |
| PG-25 | still a gap | stat map: unmapped |
| PG-26 | still a gap | stat map: unmapped |
| PG-27 | changed, re-worded | code: Selfless Remnants maps to `RemnantsAffectAllies` (read by CalcPerform, CalcOffence, CalcActiveSkill); Hollow Mask unparsed |
| PG-28 | fixed by PoB | v0.25.0 at the latest: the skill's own map gives `AilmentMagnitude` MORE |
| PG-29 | still a gap | stat map: Barrage's stat unmapped; Stormcaller's not found by name |
| PG-30 | still a gap | stat map: unmapped |
| PG-31 | changed, re-worded | recount: 93 of 332 `altQualityStats` unmapped (v0.25.0: 54 of 268) |
| PG-32 | still a gap | ModCache: unparsed |
| PG-33 | still a gap | ModCache: unparsed |
| PG-34 | still a gap | ModCache: unparsed |
| PG-35 | still a gap | re-read on v0.26.0 by the upgrade (U-16) |
| PG-36 | still a gap | ModCache: unparsed |
| PG-37 | still a gap | ModCache: all cited lines unparsed or partly parsed; the three coverage-reported ones confirmed |
| PG-38 | still a gap | ModCache: parsed with text left over |
| PG-39 | still a gap | ModCache: four lines unparsed or parsed with leftover (status raised to confirmed) |
| PG-40 | still a gap | ModCache: "Grants Skill" command lines `{nil,nil}`; `createMinionSkills` unchanged |
| PG-41 | changed, re-worded | data: ranges unchanged; Sunsplinter now fixed-level variants |
| PG-42 | still a gap | code: `possibleLineFlags` unchanged; no mutated uniques in the data |
| PG-43 | changed, re-worded | data: Loreweave generated; Runemastered bases offered as variants; Tasalio now a gem |
| PG-44 | changed, re-worded | data: Mhacha's Gift 3 on 1_0, 2 on 0_5; Midnight Zenith's grant 11 needs 41; Dialla's 5% |
| PG-45 | changed, re-worded | tree data: Inner Turmoil absent from 1_0 (1.0 removed Volatility); 0_5 unchanged |
| PG-46 | ours, not a PoB behaviour | our lookup |
| PG-47 | ours, not a PoB behaviour | our compiler |
| PG-48 | ours, not a PoB behaviour | our lookup |
| PG-49 | ours, not a PoB behaviour | our coverage |
| PG-50 | still a gap | stat map and ModCache: Blood Hunt unmapped, Blood Loss lines unparsed or partly parsed |
| PG-51 | fixed by PoB | v0.24.0: a tree grant's level from `getGrantedSkillLevel` (naturalMaxLevel, character level); supports kept (PG-54) |
| PG-52 | still a gap | code: the multiplier still has no `actor = "parent"` (U-16 re-cited) |
| PG-53 | closed before M-34 | closed by the v0.26.0 upgrade (U-16) |
| PG-54 | closed before M-34 | closed by the v0.24.0 upgrade |
| PG-55 | closed before M-34 | closed by the v0.24.0 upgrade |
| PG-56 | still a gap | code: nothing reads `tamedBeastProperties`; Spectres.lua now 611 monsters (count re-worded) |
| PG-57 | still a gap | code: `Condition:EnemiesExplode` read nowhere |
| PG-58 | still a gap | stat map: unmapped (status raised to confirmed) |
| PG-59 | still a gap | stat map: unmapped (status raised to confirmed) |
| PG-60 | still a gap | stat map: unmapped (status raised to confirmed) |
| PG-61 | still a gap | stat map: unmapped (status raised to confirmed) |
| PG-62 | changed, re-worded | ModCache and ConfigOptions: on 1_0 the 30% more is a flag behind "Are you Sacrificing?"; sacrifice line partly parsed, recharge unparsed |
| PG-63 | changed, re-worded | stat map: 1.0 keys the plant bonuses to Wet; `..._when_wet` stats unmapped |
| PG-64 | still a gap | stat map: unmapped (status raised to confirmed) |
| PG-65 | changed, re-worded | code: the explosion's flags fixed (`nonWeaponAttack`, `area`), v0.25.0 at the latest; Blood Loss share and `PoisonProlifRange` still unread |
| PG-66 | still a gap | stat map: unmapped (status raised to confirmed) |
| PG-67 | changed, re-worded | ModCache, 1_0 tree: Elemental Surge's three 1_0 lines unparsed; reveal line unparsed |
| PG-68 | still a gap | code: hit DPS not multiplied by the totem count; only ailment stacks (`DotCanStackAsTotems`) |
| PG-69 | still a gap | stat map: unmapped (status raised to confirmed) |
| PG-70 | fixed by PoB | v0.25.0 at the latest: `reservesInAllWeaponSets` read by CalcDefence and SkillsTab |
| PG-71 | still a gap | code: the same comment and loop |
| PG-72 | closed before M-34 | closed earlier (PoB matches the game) |
| PG-73 | still a gap | data: the stat is text only; nothing reads it |
| PG-74 | closed before M-34 | closed by the v0.24.0 upgrade |
| PG-75 | still a gap | code: the cited cooldown lines unchanged |
| PG-76 | still a gap | stat map: step and per-metre stats unmapped |
| PG-77 | still a gap | code: hit DPS counts one totem |
| PG-78 | changed, re-worded | stat map: Mana Tempest's gain now mapped; the rest unmapped; Elemental Armament III renamed Elemental Confluence |
| PG-79 | still a gap | ConfigOptions: no option sets `BonestormStage` |
| PG-80 | still a gap | stat map: unmapped |
| PG-81 | changed, re-worded | data: 68 of 260 spectre skills carry a cooldown; Mighty Silverfist's skills have no entry |
| PG-82 | ours, not a PoB behaviour | our tools |
| PG-83 | still a gap | ConfigOptions: no option for lost motes |
| PG-84 | changed, re-worded | 1_0 tree: Pyromantic Pact a granted skill whose stats are unmapped; 0_5's lines unparsed |
| PG-86 | still a gap | re-read on v0.26.0 by the upgrade (U-16) |
| PG-87 | still a gap | code: `calcGainedDamage` unchanged |
| PG-88 | still a gap | code: `processDamageConversion` unchanged |
| PG-89 | still a gap | code: the parser's eight conditions (status raised to confirmed) |
| PG-90 | ours, not a PoB behaviour | ours |
| PG-91 | ours, not a PoB behaviour | ours, closed by amendment 12 |
| PG-92 | still a gap | data: Misc constants 15 and 44 unchanged |
| PG-93 | still a gap | ModCache: Divinity lines unparsed (status raised to confirmed) |
| PG-94 | still a gap | ModCache: Nascent Hope, Lavianga, Olroth lines unparsed |
| PG-95 | still a gap | code: `DeflectEffect` INC still unread |
| PG-96 | still a gap | code: cited line unchanged |
| PG-97 | still a gap | code: unchanged |
| PG-98 | still a gap | code: unchanged |
| PG-99 | closed before M-34 | closed by the v0.24.0 upgrade |
| PG-100 | ours, not a PoB behaviour | ours |
| PG-101 | still a gap | code: unchanged (the skill lost its Trappable and Mineable types) |
| PG-102 | changed, re-worded | code: `DataLegionLookUpTableHelper.lua` defines `readLUT` but nothing loads it; `data.readLUT` set nowhere |
| PG-103 | still a gap | test: `parseFixes.test.ts`'s retirement case passes on v0.26.0 |
| PG-104 | still a gap | ModCache and tree data: the same on 1_0 (node 52191) |
| PG-105 | still a gap | code: the generator's exclusion unchanged |
| PG-106 | closed before M-34 | closed by the v0.24.0 upgrade |
| PG-107 | still a gap | code: the importer unchanged |
| PG-108 | changed, re-worded | code: importer unchanged; since v0.24.0 a plain copy at the grant's level becomes PoB's granted group (not probed) |
| PG-109 | still a gap | test: `pg109.test.ts` passes on v0.26.0 |
| PG-110 | changed, re-worded | code: unknown bases still dropped silently; 1.0's renamed bases now aliased (`RenamedBases_1_0`) |
| PG-111 | closed before M-34 | closed by the v0.25.0 upgrade |
| PG-112 | ours, not a PoB behaviour | ours, closed by the v0.25.0 upgrade |
| PG-113 | still a gap | code: the importer unchanged |
| PG-114 | still a gap | test: `pg114.test.ts` passes on v0.26.0 |
| PG-116 | still a gap | the v0.26.0 upgrade's corpus diff (U-19) differs only in this entry's radius |
| PG-117 | still a gap | test: `pg117.test.ts` passes |
| PG-118 | still a gap | test: `pg118.test.ts` passes |
| PG-119 | still a gap | test: `pg119.test.ts` passes |
| PG-120 | ours, not a PoB behaviour | ours (our path tools) |
| PG-121 | still a gap | tree data: 1_0 has 0 `recipe=` (0_5: 875); Megalomaniac reads "Implicits: 0" |
| PG-122 | still a gap | re-read in code on v0.26.0 by the upgrade |
| PG-123 | still a gap | test: `pg123.test.ts` passes |
| PG-124 | still a gap | found on this pin by the v0.26.0 upgrade |
| PG-125 | still a gap | found on this pin by the v0.26.0 upgrade |
| PG-126 | still a gap | test: `pg126.test.ts` passes |
| PG-127 | still a gap | found on this pin by the v0.26.0 upgrade |
| PG-128 | still a gap | test: `lookupGameData.test.ts`'s PG-128 case passes |
| PG-129 | still a gap | test: `ruleBreaks.test.ts`'s PG-129 case passes (all 40 still unmarked) |
| PG-130 | still a gap | found on this pin by the v0.26.0 upgrade |
| PG-131 | still a gap | found on this pin by the v0.26.0 upgrade |
| PG-132 | still a gap | found on this pin by the v0.26.0 upgrade |
| PG-133 | still a gap | found on this pin by the v0.26.0 upgrade |
| PG-134 | new in M-34 | code: CalcSetup's `displaySkillList` and Calcs' per-skill MAIN calculations |
| PG-135 | new in M-34 | tree data: 1_0's 305 attribute passives hold no `unlockedBy` options |

## Upstream (`pob-upstream.md`)

The intro now names v0.26.0 (`3d6df1a`, game 1.0) and says how M-34 read it. Each §1 row has an "On v0.26.0 (M-34)"
note:

- **Shipped:** PG-2 (#2521, v0.24.0); PG-54, PG-55, PG-74, PG-99, PG-106 (v0.24.0, already recorded); PG-110's
  quarterstaffs (#2583) and PG-111, PG-112's cache key (#2559) in v0.25.0; PG-65's explosion flags (#2573, v0.25.0 at
  the latest); PG-78's Mana Tempest (#2552, v0.25.0 at the latest); PG-9 in part (v0.25.0's Energy for nine meta gems).
- **Still absent in the pin's code:** PG-7 (#1436), PG-8 (#2433), PG-22 (#2389/#2390), PG-24, PG-31's rest, PG-32
  (#2554), PG-34 (#2443), PG-36 (#2350), PG-39 (#2416), PG-56 (#2147), PG-71, PG-77, PG-80, PG-87, PG-102, PG-105,
  PG-107, PG-109's stat-order cause, PG-110's silent drop, PG-113, PG-114.
- **Moot in its old form:** PG-84 on the 1_0 tree (now a granted skill); #2505's 0.5.5 data (the pin carries 1.0's);
  #1541's Volatility on 1_0.
- §2 spot checks: #2344 still unparsed; #2406 probably fixed (runeforging variants), not probed; #493 still unparsed;
  #2560 partly fixed (the per-pierce lines parse, "Return if they Pierced at least" doesn't). §4 not re-read. §5: every
  item merged before the snapshot shipped with v0.24.0 (by merge date).
- The tracker states (open, merged, closed) were not re-read: that needs a `gh` query, a network request this unit
  didn't make.

## New entries

- **PG-134, a calculation for another skill empties a disabled main group's skill list** (bug, confirmed in code).
  `Modules/CalcSetup.lua:2562-2565` rewrites `group.displaySkillList` in every MAIN-mode calculation on the group's
  weapon set, and a group's skills are built only when it is that calculation's main group or enabled
  (`CalcSetup.lua:2515`). `calcs.buildOutput` then builds each other skill's cost in a MAIN-mode calculation whose main
  group is that skill's (`Modules/Calcs.lua:531`, `:481`, `getSocketGroupOverride` `:255`). A disabled main group
  beside a default attack on its set ends with an empty list. The landing's open item; the bridge's U-10 workaround
  (`pob-api/API/BuildOps.lua:1835-1851`, `main_group_skills`) stands. Not probed; `compileMinion.test.ts`'s disabled
  Pounce is the case U-10 met.
- **PG-135, the 1_0 tree's attribute passives lack the options Traveller's Wisdom unlocks** (data, confirmed in data).
  Node 46454's text on 1_0 still says attribute passives "can instead grant" Damage, Defences and Cost Efficiency
  (`TreeData/1_0/tree.lua:112085-112087`), but 1_0's 305 attribute passives hold only Strength, Dexterity and
  Intelligence and no `unlockedBy` (0 in 1_0's data; 879 in 0_4's and 0_5's, e.g. node 722 at
  `TreeData/0_5/tree.lua:26466`). The landing's open item; reads as a gap in PoB's 1_0 export.

## The landing's open items

1. **Volatility and Fire Penetration II.** A PoB data gap, already **PG-129** (the v0.26.0 upgrade; the user's "Mark all
   38 legacy"). `ruleBreaks.test.ts`'s PG-129 case passes on v0.26.0: all 40 gems are still listed without the legacy
   mark, and the bridge's `REMOVED_AT_1_0` (`pob-api/API/BuildOps.lua`) marks them. No new entry. Recommendation: none;
   the retirement case says when PoB catches up.
2. **An enemy's base resistance below zero.** Not a gap. On v0.26.0 the four base resistances are `countAllowZero`
   options (`Modules/ConfigOptions.lua:2211-2220`), and PoB gives every `countAllowZero` option the integer's control,
   which takes a minus sign (`Classes/ConfigTab.lua:315`, `"^%-%d"`), so PoB takes a negative base resistance. The
   bridge takes it for the four resistances only (`pob-api/API/BuildOps.lua:1326-1334`, `NEGATIVE_ALLOWED`; refusal at
   `:1360`) and refuses a negative value for every other `countAllowZero` option, whose field also takes a minus in PoB
   (a negative stack count, which no rule gives). Recommendation: keep the bridge as it is, and close the question; it is
   the user's only if they want a game fact on whether a monster's base resistance can be negative (question 2 below).
3. **The new attribute options.** A PoB data gap: **PG-135**. Recommendation: keep the bridge's refusal by name
   (tree-independent, the v0.25.0 upgrade's U-8) until an amendment designs the choice; the gap matters only once
   fixtures or plans move to 1_0. A game fact for the user (question 3).
4. **Grip of Kulemak's hybrid variants unindexed.** Ours, not PoB's: PoB generates the ring with every passage mod as a
   variant, a hybrid variant holding several lines (`Data/Uniques/Special/Generated.lua:172-208`), and the export
   carries it; the rule-changer index (`data/rules/uniques.md`) has no Grip of Kulemak. The cause is in the index's
   uniques pass or its candidate rules (`skills/game-knowledge/scripts/rules-index.mjs:514-545`), not located here.
   Recommendation: WU-192's rules agent takes it (outside this unit's files).
5. **`check_model_coverage`'s "parsed to nothing" on the effect-of-prefixes line.** Ours. PoB caches "50% increased
   Effect of Prefixes" as `{{},nil}` (an empty list, nothing left over) because `Classes/Item.lua` applies it to the
   item's own lines marked `{prefix}`/`{suffix}` (the item's mod-magnitude pass, `Item.lua:1301`, `:1723`, `:1759`).
   `pob-api/API/Coverage.lua:291-296` (`M.classify`) returns `parsed to nothing` for any empty list with no remainder.
   Recommendation: a later unit has `M.classify` (or the item pass that calls it) report an item line PoB applies to the
   item's own lines as modelled, with a note naming the lines it scales, and adds a case to `modelCoverage.test.ts`. A
   contract wording change only (HG-12 if the status set changes).
6. **PoB's empty `displaySkillList` beside a default attack.** A PoB bug: **PG-134**. Recommendation: keep U-10's
   workaround; no code change.
7. **A plan's level-20 copy of a granted skill compiled at PoB's cap without a note.** Ours. PoB makes a plain copy the
   granted skill's group when its level matches the grant's (`CalcSetup.lua:1962-1975`) and then sets the gem to the
   grant's level, capped at each calculation by character level and attributes for an item's grant
   (`CalcSetup.lua:2255-2265`, `getGrantedSkillLevel`) or by character level for a passive's (`:1950`). The compile
   reports a granted copy (`pob-api/API/Compile.lua:1719-1731`, `granted_copies`: stage, group, skill, by) and refuses a
   quality on it (D-512, `:1550-1710`), but says nothing about its level, so a plan's gem level on such a copy is
   silently replaced. Recommendation: `compile_check` notes (not refuses) each granted copy whose plan level differs from
   the level PoB gives it, naming both; the user's D-539 answer ("Yes, capped like that") makes PoB's level the right
   one, so a note, not a defect (question 4).

## Code changes the closures need (not made here)

1. **PG-1 closed: retire `check_model_coverage`'s `support colour tie` flag (AC-K56).** `pob-api/API/Coverage.lua:70-71`
   (the doc), `:98` (`COLOUR_TIE`), `:101` (`M.FLAGS`), `:433-440` (the flag); `src/engine/schemas.ts:1251`;
   `tests/integration/contract.test.ts:280`, `:486`; `tests/integration/modelCoverage.test.ts:1210-1240` (AC-K56);
   `pob-api/API/TestOps/Tree.lua:53-57` (the census the AC-K56 test reads);
   `docs/build-guide/spec/01-server-tools.md:474`, `:486`, `:1477-1482`; `skills/game-knowledge/references/lookups.md:160`
   (the other agent's file); and `tests/static/patternLibraryEngine.test.ts:215`, which expects `patterns.md`'s text
   "Gem Studded ties wrongly (PG-1)", so it changes with that line. A C-38 contract change (HG-12).
2. **PG-2 closed: retire the `level from support` flag (AC-K54).** `pob-api/API/Coverage.lua:66`, `:96`
   (`SUPPORT_LEVEL`), `:101`, `:725` (the flag); `src/engine/schemas.ts:1249`; `tests/integration/contract.test.ts:278`;
   `tests/integration/modelCoverage.test.ts:1099-1125`, `:1310` (AC-K54); `docs/build-guide/spec/01-server-tools.md:472`,
   `:486`, `:1449-1456`; `skills/game-knowledge/references/lookups.md:157` (the other agent's). `patterns.md:1013` already
   reads "PG-2, closed". A C-38 contract change (HG-12).
3. **PG-28, PG-51, PG-70 closed:** no code cites them; `skills/game-knowledge/references/patterns.md:1198` cites PG-70
   as never read (the other agent's file).
4. **Not a closure:** the landing's items 5 and 7 above are our own bugs, each a later unit's change.

## Questions for the user

1. **Retire the two coverage flags?** PoB v0.26.0 fixed both behaviours they warn about: Gem Studded now gives every
   tied colour (PG-1), and a support's granted skill takes the supported skill's level (PG-2, since v0.24.0). Retire
   `check_model_coverage`'s `support colour tie` and `level from support` flags, with AC-K54 and AC-K56 and their
   tests, as a C-38 contract change under HG-12? Recommended: yes, retire both.
2. **An enemy's base resistance below zero (game fact).** PoB v0.26.0 still accepts a negative enemy base resistance, and
   so does `set_config`, for the four resistances only. Can a monster's base resistance be below zero in the game, or
   should we keep accepting it either way? Recommended: keep accepting it, as PoB does, and close the question.
3. **Traveller's Wisdom on the 1.0 tree (game fact).** PoB's 1_0 tree gives attribute passives no Damage, Defences or
   Cost Efficiency option, though Traveller's Wisdom's 1.0 text says they can grant them. In the game at 1.0, can a
   Pathfinder with Traveller's Wisdom still take those options? Recommended: treat it as PoB's data gap (PG-135) and
   change nothing until our fixtures move to 1_0.
4. **A granted skill's level in a plan.** When a plan gives a granted skill's gem a level PoB doesn't use (a level-20
   copy of an item's skill on a low-level character), should `compile_check` note it or refuse it? Recommended: a note
   naming PoB's level, since PoB's cap is the game's (D-539).

## Checks run

- `node scripts/pob-anchors.mjs check` after the edits: "1612 anchors in 608 maintained files, 119 history files: ok"
  (1578 before; this file's stamp keeps it out of the check).
- The retirement tests on v0.26.0 (Jest, from the worktree): `pg109`, `pg114`, `pg117`, `pg118`, `pg119`, `pg123`,
  `pg126`, `parseFixes`, `grantedGroupSupports`, `ruleBreaks` (10 suites, 61 tests passed), and
  `lookupGameData.test.ts`'s PG-128 case (passed): every "bug still present" case holds.
- `node node_modules/jest/bin/jest.js tests/static`: 1,383 passed, 9 failed, `runSettingsExample` not running. The
  Windows baseline's AC-W114, AC-W159 and AC-G4, and five in `patternLibraryEngine.test.ts` (AC-W74, AC-W101 ×2,
  AC-W109 ×2) and one in `amendment15Layout.test.ts` (AC-W120), all six reading
  `skills/game-knowledge/references/patterns.md`, which the patterns agent is editing in this worktree (AC-W74 receives
  "modelled, but Muster counts by granted effect (PG-3).", its PG-1 clause dropped). Every test that reads
  `pob-gaps.md` passes (`pobGapsDefenceStudy` and nine others, 554 tests).
