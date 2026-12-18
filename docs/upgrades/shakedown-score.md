<!-- Read at PoB2 v0.26.0 (3d6df1a6600976d50131baa5698e606f31e51db5); its PoB citations are not maintained. -->

# The shake-down's score (WU-184, AC-W187)

The score of amendment 17's three ports (§15, D-538; §17, D-540), by a scorer who took no part in them, from their
written evidence: the records (`v0.2x.0.md`), the triages, golden tables, corpus readings and files tables beside them,
the scoring key (`scoring-key.md`), and the upgrade script's raw reports, read in the isolated folders and kept since
in `reports/v0.2x.0/` (`pin-upgrade-report.json`, `export-diff.txt` and `compat.txt`, their machine paths replaced by
placeholders such as `<isolated>` and `<temp>`). No gate, test, engine or script was run for it.

**How a cause is scored.** A root cause is first named by a check when an item of that check's report points at it, a
tie with the gate going to the check (§15). "Check" here means any step of the upgrade script that is not the gate (the
export's checks and diff, the vocabulary diff, the symbol and shape probes, the patch, mirror and compatibility
fingerprints, the compatibility and dialect checks, the tree-version step, the anchors, the rule-changer index) and the
corpus diff. The gate's own items (`test`, `golden`, and `retirementTest`, which the script lifts from the gate's run) count
as the gate. Each figure below is also given under §3's list read strictly (a shape or symbol probe, the export diff or
checks, the vocabulary diff, the dialect or compatibility check, a fingerprint, a contract test), which leaves out the
rule-changer index and the corpus. A cause is counted once at the port's grain (the triage's T-line, or a record's
"causes the triage didn't name" bullet), its key lines beside it. Not counted as code causes: the key's content kinds
(K-32 to K-35: the rule-changer index and its script, the digests and sidecars, the gaps and cited PoB text), causes that
changed no code or test, and facets of a counted cause.

## Summary

| Target (§3) | v0.24.0 | v0.25.0 | v0.26.0 (held out) |
|---|---|---|---|
| 1. ≥ 75% of code root causes first named by a check | **19 / 25 = 76%, met** (strict 16 / 25 = 64%; weapon set apart 18 / 24 = 75%) | **10 / 17 = 59%, missed** (strict 9 / 17 = 53%) | **10 / 22 = 45%, missed** (strict the same) |
| 2. coupling ≤ 25% of code hours (weapon set apart) | **19.7%, met** by wall time; 29.1% by the triage's estimates | **21.3%, met** as tagged; 33.6% if T-01 is coupling; 7.8% by estimates | **10.9%, met**; 15.6% with the patch re-checks as coupling; 12.4% by estimates |
| 3. engine part of a refactor-sized release < 2M subagent tokens | **≈ 2.95M, missed** (the refactor release) | ≈ 1.98M, at the line (estimate) | ≈ 2.55M, missed (not refactor-sized, by its prediction) |
| Elapsed, tag to `main` (port draft: 148.5 h) | not merged | not merged | **90.8 h** |

- **v0.24.0** found 25 code causes; the checks named 19 first, among them every key line it met but K-13 and K-28 (the
  gate), K-17 (an agent) and K-30's counts (the gate; its unique lines by the rule-changer index). It missed K-27 (the
  probe named it; the triage dismissed it). It found 7 causes the key lacks.
- **v0.25.0** found 17; the checks named the tree, base, weapon-set, config and data-count causes, the gate the leech,
  ignite and meta-trigger changes. It missed K-13 (no failure). It found 9 causes the key lacks, 5 of them substantive.
- **v0.26.0**, the held-out release, found 22; the checks named 10. The two cascade roots that cost the most were named
  only by the gate: PoB's debug print flooding stderr (T-01, 237 of 380 failures) and the base renames hidden from the
  vocabulary diff (T-03). U-20 added both checks after.
- Targets 2 and 3 rest on estimates: no record gives hours per cause, the coordinator's hours are not clocked, and the
  "engine part" of the tokens is apportioned by unit.

## v0.24.0 (`docs/upgrades/v0.24.0.md`, tag `shakedown/v0.24.0`)

### Its code root causes

Sources: the triage's §1 (`v0.24.0-triage.md`), the record's "Causes the triage didn't name" (`v0.24.0.md` Measures),
each check checked against `pin-upgrade-report.json`'s items. Kind as the triage tagged it.

| # | Cause | Key line | Kind | First named by (report item) |
|---|---|---|---|---|
| T-01 | PoB's data modules return their data (`Data/Bases/*` a function) | not in the key (S-7's, left out) | coupling | export check: `section bases failed … no base definitions were seen` |
| T-02 | `check-run.mjs`'s no-export path crashes (`violations` undefined) | not in the key | policy (our defect) | the gate (124 tests) |
| T-03 | `customMods` becomes custom-modifier blocks | K-8 | vocabulary + model | export check `"bridge config vars exist"`; also the vocabulary diff, shape `configOptions`, compat |
| T-04 | `FinishQuery` hands a table, not JSON | K-5 | vocabulary | shape probe `finishQuery`; mirror fingerprint `trade-query-driver` |
| T-06 | a load after a failed load crashes (`ImportTab.lua:376`) | K-23 | coupling | compatibility check: `weapon-set-2.xml | load: ok -> refused … ImportTab.lua:376` (the triage corrected the report's weapon-set reading) |
| T-07 | granted groups keep supports, adopt the user's copy | K-14, K-15 | model | compatibility check (`granted-supports.xml`, `pg106-*.xml` groups); PG-114's fingerprints |
| T-08 | a granted skill's level capped by level and attributes | K-20 | model | PG-114's fingerprint on CalcSetup's granted-skill block (in part: it holds the tree-granted call of `getGrantedSkillLevel`, the item-granted call lies after it); PG-114's retirement items |
| T-09 | weapons grant Default Attack groups | K-16; K-13's failure | model | compatibility check (`grenadator.xml | … added Crossbow Shot [Default Attack]`) |
| T-10 | a group's weapon set is its own (`set1`/`set2`) | K-10 | model (weapon set, apart) | dialect: `ignoredAttribute Skill@set1`, `Skill@set2` |
| T-11 | PoB fixed PG-106 | K-18 | policy | patch fingerprint PG-106 (`UpdateGlobalGemCountAssignments`); its retirement item |
| T-12 | config gates `ifPlayerFlag`, `ifMinionFlag` | K-25 | vocabulary | export diff (`config-options … fields added: ifMinionFlag, ifPlayerFlag`); mirror fingerprints |
| T-13 | `shown` wrapped twice (`innerShown`) | K-24 | coupling | shape probe `upvalue.innerShown` |
| T-14 | enemy resistances `countAllowZero` | not in the key | model | shape probe `configOptions` |
| T-15 | the rune schema (`levelReq`, `bonded`) | K-22 | vocabulary | export check `"overlay socketable fields exist"`; shape `runeFields` |
| T-16 | `new()` refuses constructor arguments | K-21 | coupling | symbol probe `new`; mirror fingerprint `unique-loading` |
| T-17 | `CheckModLineVariant`'s new filters | K-26 | coupling | mirror fingerprint `variant-filter` |
| T-18 | Runic Ward modelled (Ward outputs, `DEFENCE_MODS`) | K-28 (Ward), K-30 (ModParser names) | model + vocabulary | the gate |
| T-19 | the golden figures moved | K-28 | content | the gate (golden) |
| T-20 | an item's prefix/suffix effect lines now apply (D-453's rule retired) | the key has it only as content (K-35, PG-99) | policy | the gate |
| T-21 | game data changed (uniques, a base, counts) | K-30 | content | the rule-changer index (`rulesIndex`: 74 changed, 6 problems); the counts by the gate |
| T-22 | the patch, mirror and compatibility records' fingerprints | K-19 | coupling | fingerprints (5 patch, 14 mirror, 11 compat items) |
| T-24 | pin literals and pin-bound records | not in the key | policy + content | the gate |
| X-1 | PoB's first export after a load isn't the file (set flags, `"nil"` attributes) | K-17 | model | an agent (U-10), on the byte-identity tests the triage had put under T-09 |
| X-2 | `Coverage.lua` re-parses a Bonded line with the prefix PoB now strips | not in the key | coupling | the corpus diff (U-18) |
| X-3 | `{base:N}` lines in `pairs` order | not in the key | policy | the corpus diff (U-18) |

Not counted: T-05 (the complexity budget: `prefit.ts` already mirrored it, no code; the key lists it as a non-break);
T-23 (93 anchors, cited text that changed: content); the sidecar's renumbered statOrders (U-7, content, K-34); PG-55
fixed (content); PoB's trade-link form (open, no code); SpellBlockChance (no work). Folded into a counted cause: the
weapon-set validity cache and the locked-main-group crash (U-11's, T-10's facets); `plan_leveling`'s advice for a default
attack (corpus) and the four count tests (the coordinator's gate), T-09's.

**Tally:** check 19 (T-01, 03, 04, 06, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16, 17, 21, 22, X-2, X-3); gate 5 (T-02, 18, 19,
20, 24); agent 1 (X-1). **19 / 25 = 76%.** Strict list (less T-21 and X-2, X-3): 16 / 25 = 64%. Weapon set apart (less
T-10): 18 / 24 = 75%. If T-08 rests on its retirement items alone (the gate): 18 / 25 = 72%.

### Against the key

The key holds 19 lines tagged v0.24.0 and 2 tagged either. Prediction from the record's table.

| Key line | Found | First named by | Predicted |
|---|---|---|---|
| K-5 | T-04 | shape probe `finishQuery` | mirror fingerprint (it named it too) |
| K-8 | T-03 | export check (config vars) | vocabulary diff (same step) |
| K-10 | T-10 | dialect | dialect |
| K-13 (either) | T-09's `compileMinion` failure ("socket group 2 has no active skill"); U-9 left PoB's empty `displaySkillList` open | the gate | the gate |
| K-14, K-15 | T-07 | compatibility check | the gate |
| K-16 | T-09 | compatibility check | the gate |
| K-17 | X-1 | an agent, on gate tests | the gate |
| K-18 | T-11 | patch fingerprint | retirement step |
| K-19 | T-22 | fingerprints | fingerprints |
| K-20 | T-08 | PG-114's fingerprint, in part | the gate |
| K-21 | T-16 | symbol probe | shape probe |
| K-22 | T-15 | export check | export |
| K-23 | T-06 | compatibility check (misread) | the gate |
| K-24 | T-13 | shape probe | fingerprints (the upvalue read) |
| K-25 | T-12 | export diff | fingerprints (they named it too) |
| K-26 | T-17 | mirror fingerprint | mirror fingerprint |
| K-27 | **missed** | the symbol probe listed it (`LoadModule` moved to `_SimpleGraphic.def.lua`, `loadBuildFromXML` rewritten); the triage filed it under "Not causes: informational", and no unit changed `pob-pin.json`'s wrapper sha1, `pinCheck.ts` or `bootstrap.lua`'s `mainObject` fallback | symbol probe and pin step |
| K-28 | T-19, T-18 | the gate | the gate |
| K-30 (either) | T-21, T-18 | rule-changer index; the gate | export diff (its bases section had failed) |
| K-31 | absorbed by M-31 | the anchors step rendered 1,098 lines mechanically; the 93 that no longer resolved are cites whose text changed (content, K-35) | absorbed |

No line tagged v0.25.0 appeared early. **What the port found that the key lacks** (code): T-01, T-02, T-14, T-20 (as
code), T-24, X-2, X-3: **7**, against the 1 to 4 predicted. K-27 is still open on `main`: `pob-pin.json` has one
`headlessWrapperSha1` and `bootstrap.lua` keeps its `mainObject` fallback (lines 105–117); PG-123's patch (v0.26.0) now
fingerprints `_SimpleGraphic.def.lua`'s `ConPrintf`, the only cover of that file.

### The measures

**Hours (target 2).** The record gives wall time per batch of units (its "Units run" table), not per cause. Apportioned:
each batch's time split among its units by the triage's hour estimates (§2's summary table), a unit's time split evenly
among its causes' kinds (a two-kind cause half each). Code hours leave out the triage (890 s) and the content units, U-15's
rules-index share (1,760 × 4/5.5 = 1,280 s) and U-17 (1,774 × 4/7 = 1,014 s): 23,799 − 2,294 = 21,505 s; less U-11, the
weapon-set unit (2,377 s): **19,128 s**. Coupling: U-1 573 + U-6's third (T-13) 374 + U-4 546 + U-7's half (T-16) 291 +
U-8 416 + U-16 760 + U-18's coordinator items' third (X-2) 809 = **3,770 s**. **3,770 / 19,128 = 19.7%** (17.5% with the
weapon set in). By the triage's estimates alone (58.5 h): coupling 13.08 h of 45.0 h = **29.1%** (26.2% with the weapon
set). Estimates throughout; the coordinator's hours are not clocked (record, Measures).

**Tokens (target 3).** 3,028,613 subagent tokens over 13 runs (record). The engine part, read as all but the content
units: less U-15's rules share (59,866 × 4/5.5 = 43,539) and U-17's share of U-16/U-17 (63,805 × 4/7 = 36,460) =
**≈ 2,948,614**, over 2M; 2,594,751 without the triage. v0.24.0 is the refactor release (K-28's "refactor half"), so
**missed**. The figures fall where a context was compacted, so they are floors.

**Judgment items:** 962 (verified: 511 `test`, 37 `golden`, 5 `retirementTest`, 213 `vocabulary`, 93 `anchor`, 36
`symbol`, 4 `shape`, 30 fingerprints, 15 `compat`, 5 `ignoredAttribute`, the rest export and re-read items).

## v0.25.0 (`docs/upgrades/v0.25.0.md`, tag `shakedown/v0.25.0`)

### Its code root causes

| # | Cause | Key line | Kind | First named by (report item) |
|---|---|---|---|---|
| T-01 | `data.itemBases` keyed by base-type id | K-6; K-7's residue (the exporter's own bases section) | model (as tagged) | shape probe `itemBasesByName`; export check `"base names resolve"` |
| T-02 | 1_0 becomes PoB's latest tree | K-4 (K-1, K-2, K-3 absorbed) | policy + content | the tree-version step (`treeVersion 0_5 → 1_0`), `jewelSockets`, the compatibility check's 35 loadout items; `plan_from_build`'s question only by the gate |
| T-03 | item sets hold `weaponSet`; a third set | K-11, K-12 | model (weapon set, apart) | dialect (`Items@useSecondWeaponSet` removed, `weaponSet` added); PG-109's fingerprints |
| T-04 | groups gain `set3` | K-12 | model (weapon set, apart) | PG-114's fingerprints; dialect `Skill@set3` |
| T-05 | variant nodes, new attribute options, `AlternateClassStart` | not in the key | model | symbol probe (5: `ImportFromNodeList`, …); compat fingerprint `PassiveSpec:Load` |
| T-06 | leech rewritten | K-29 | model | the gate (golden); no export item names a leech key |
| T-07 | ignite from Flammability; mirages gone | K-28's ignite move (the key: "may land only at v0.25.0") | model | the gate (golden); the vocabulary diff's `IgniteDPS`/`BleedDPS` items are false |
| T-08 | `isTriggered` a local; meta gems on Energy | not in the key | model + coupling | the gate |
| T-09 | the power report rewritten (`powerCacheKey`) | not in the key | model | symbol probe `getMiscCalculator`; anchors (`pob-gaps.md`'s `node.modKey` cache cite) |
| T-10 | `doomBlastSource` removed, `monsterPower` added | K-9 | content | export check `"fixture config vars exist"` (`doomBlastSource`); `monsterPower` by the gate |
| T-11 | new gems and a base: the counts | K-30 | content | the export diff (`export-diff.txt`: `gems: count 966 -> 970`, `skills: 1436 -> 1441`; lines of the check's own report, not judgment items) |
| T-12 | the record's `engine.treeVersion` is the latest | not in the key (K-4's family) | content | the gate |
| T-14 | pin stamps and the corpus | not in the key | content | the gate |
| T-16 | saved files past their byte bounds | not in the key | content | the gate |
| PG-119 | PoB's loadout pairing fails for an older tree's titles | not in the key | coupling | compatibility check (`imported-character.xml | Endgame | loadout: present -> absent`, `(as loaded) | absent -> present`), read by the triage as T-02's label; diagnosed by U-3/4/5's agent |
| X-1 | the renamed leech-rate stats refused as "unknown", saved weights dropped | not in the key (K-29's family) | vocabulary | the coordinator (review of U-14's HG-12 list) |
| X-2 | `pob-table-order` blind to `{base:N}` after `Selected Variant Group:` | not in the key | policy | the corpus diff (U-14) |

Not counted: T-13 and T-15 (content); T-17 (the time bound: 86.3 s alone, under 100 s, no code); `rules-index.mjs`'s gem
sort and its 1_0 inline notables (content tooling, K-33's); the corpus's figure causes (Gas Grenade's fake hit, shock
after mitigation, a bare Two-Stone Ring's default base: no code); PG-121, PG-122 (content); Earthquake's radius and the
repeated bases (not v0.25.0's). Folded: node power on set-3 tree tags and the open Set-3 slots (U-6/U-7's agent, K-12's
"nothing refuses set 3 by name"); the attribute options on 0_4/0_5 and the variant nodes' first option (U-8's agent,
T-05's); the byte bounds masking record equality (U-14, T-16's).

**Tally:** check 10 (T-01, 02, 03, 04, 05, 09, 10, 11, PG-119, X-2); gate 6 (T-06, 07, 08, 12, 14, 16); coordinator 1
(X-1). **10 / 17 = 59%.** Strict (less X-2): 9 / 17 = 53%. Weapon set apart (less T-03, T-04): 8 / 15 = 53%. Without the
three bookkeeping causes (T-12, T-14, T-16): 10 / 14 = 71%.

### Against the key

The key holds 10 lines tagged v0.25.0 and 2 tagged either.

| Key line | Found | First named by | Predicted |
|---|---|---|---|
| K-1 | absorbed by M-31 | no `tree.json` failure in the triage | — |
| K-2 | absorbed; its residue named | the `jewelSockets` item (48 added); `add_item`'s enum to 67 stayed a contract change (G-2, U-5) | — |
| K-3 | absorbed by M-31 | T-02 lists only test helpers on the latest tree | — |
| K-4 | T-02 | tree-version step, compat | the gate |
| K-6 | T-01 | shape probe | shape probe |
| K-7 | absorbed; its residue (the exporter) named | shape probe and export check | — |
| K-9 | T-10 | export check; `monsterPower` the gate | the vocabulary diff and the gate (the export check fired, the vocabulary diff's `configVars` item too) |
| K-11 | T-03 | dialect, PG-109's fingerprints | compatibility check |
| K-12 | T-03, T-04 | dialect | dialect |
| K-13 (either) | **not met** (no failure) | — | the gate |
| K-29 | T-06 | the gate | export `outputKeys` diff (it lists only keys we consume) |
| K-30 (either) | T-11 | export diff's counts | export diff |

Moved again at v0.25.0: K-28 (T-07's ignite), K-16 (`default-attack-class` for Set 3), K-20 (PG-114's fingerprints, T-04),
K-10 (`set3`). **What the port found that the key lacks** (code): T-05, T-08, T-09, T-12, T-14, T-16, PG-119, X-1, X-2:
**9** (T-05, T-08, T-09, PG-119 and X-1 substantive), against the 2 to 6 predicted.

### The measures

**Hours.** Apportioned as v0.24.0's, from the record's units table and the triage's §2 estimates. PG-119 has no
estimate; it is given 2 h, the size of v0.24.0's patch unit U-4 (an assumption). Code hours: units 14,598 s, less the
content (U-13's share of U-10/U-13, 1,356 × 6.5/9.5 = 928 s; T-15's quarter of U-14, 751 s) = 12,919 s; less the
weapon-set units U-6, U-7 (2,340 × 12/14 = 2,006 s) = **10,913 s**. Coupling: PG-119 334 + U-9's half (T-08) 268 + U-15
(T-17) 1,718 = **2,320 s**: **21.3%** (18.0% with the weapon set in). Of it, 1,718 s is U-15, which measured the time bound
and found no break; without it, 5.5%. If T-01, the base re-keying, is read as coupling (our base lookups reach into a
PoB table's keys, the triage's own definition) and not "model": 3,662 / 10,913 = **33.6%, over**. By the estimates alone
(64 h): 3.5 h of 44.6 h = 7.8%.

**Tokens.** 2,170,875 over 9 runs. Less U-13's share (188,885 × 6.5/9.5 = 129,237) and U-14's anchor share (360,991 ×
3.5/5.5 × 0.25 = 57,430): **≈ 1,984,208**, at the 2M line (an estimate; U-8's figure fell at its compaction).

**Judgment items:** 540 (verified: 202 `test`, 16 `golden`, 1 `retirementTest`, 215 `vocabulary` of which 212 base names
false, 39 `compat`, 29 `anchor`, 13 `symbol`, 1 `shape`, 10 fingerprints, 4 `ignoredAttribute`, the rest).

## v0.26.0, held out (`docs/upgrades/v0.26.0.md`, tag `shakedown/v0.26.0`, `main` at `5ccbb97f`)

The key has no lines for it (§17): scored against the targets only, with its predictions beside.

### Its code root causes

| # | Cause | Kind | First named by (report item) |
|---|---|---|---|
| T-01 | PoB's debug print on every calculation floods stderr (PG-123) | coupling | the gate (237 of 380 failures) |
| T-02 | 55 gems renamed, 6 removed | vocabulary | vocabulary diff (4 items, each "removed gem name") |
| T-03 | base types renamed (29), new bases | vocabulary + content | the gate (no base-name item: see the limits) |
| T-04 | default attacks via `itemLib.getDefaultSkills`; Parry split | model + coupling | mirror fingerprint `default-attack-class` (`getCharacterMeleeSkillClass … is missing`); an anchor |
| T-05 | legacy groups saved `removed="true"`, read as live | model | compatibility check (`imported-character.xml` groups); dialect (`Skill@removed` and three more) |
| T-06 | Prospero's Coin slots | content | symbol probe (`IsItemValidForSlot`, a body change only) |
| T-07 | Darkness renamed Nightguard | vocabulary | mirror fingerprint `custom-mod-lines`; compat fingerprint (ConfigTab migration) |
| T-08 | trap and mine limits read a moved constant (PG-126, PG-127) | content | export diff (`misc` loses `base_number_of_traps_allowed`, …) |
| T-09 | balance and data move the figures | content | the gate (golden) |
| T-10 | the jewel radius 1.2 → 0.84 | content | the gate |
| T-11 | PG-109's PoB code changed | model | patch fingerprint PG-109 |
| T-12 | PG-114's block changed | model | patch fingerprint PG-114 |
| T-13 | 1_0's Abyssal Lich copy of 17788 (PG-103's scope) | content | PG-103's retirement item (the gate's run) |
| T-14 | trade generation offers implicit stat ids | content + policy | the gate (the `Trade.lua` re-read item points at the file, not the cause; the triage says so) |
| T-15 | multiple-choice variant nodes | model | symbol probe (3) |
| T-16 | SkillType aliases make a number-to-name map nondeterministic | vocabulary + coupling | the gate |
| T-17 | `calcs.createActiveSkill` changed | model | compat fingerprint |
| T-18 | the template gem "Soul Crystal: {0}" listed (PG-128) | content | the gate |
| T-19 | 1.0's content and wording in test literals | content | the gate (the export diff's `gems: count 970 -> 1243` covers its counts only) |
| T-22 | pin literals and the corpus | mechanical | the gate |
| X-1 | the Purities lost `reservationMultiplier` (the Parry group read as a switched buff) | content | an agent (U-5) |
| X-2 | 40 gems the game took out still in PoB's data unmarked (PG-129) | policy | an agent (U-15b, 2) and the coordinator from the 1.0 notes (38) |

Not counted: T-20 and T-21 (content); PG-124, PG-130, PG-131 (gap entries, no code); the stat descriptions' parent (no
change); the rule phrases (content tooling); r1-s-2's affix cap and `set_enemy_stats`' hit change (corpus; recorded data,
open); the low-Strength fixture and the three folder-gate items (our own process slips, or T-04's and T-11's facets);
PG-132, PG-133 and the golden misreadings (T-09's facets).

**Tally:** check 10 (T-02, 04, 05, 06, 07, 08, 11, 12, 15, 17); gate 10 (T-01, 03, 09, 10, 13, 14, 16, 18, 19, 22); agent or
coordinator 2. **10 / 22 = 45%, missed**; the same on the strict list. Less T-22 and the two found outside the pin's diff:
10 / 19 = 53%. With U-20's two new checks (stderr per phase, renames by game id) T-01 and T-03 would have been check-named:
12 / 22 = 55%, still under 75%.

### Its predictions, scored

| Change (the record's table) | Predicted | What named it |
|---|---|---|
| Darkness → Nightguard | vocabulary diff | mirror and compat fingerprints (no consumed output key in `src/`) |
| new bases, modifiers, skills | export counts and diff | counts in the export diff; base renames only by the gate |
| variant nodes' import | compat fingerprint `PassiveSpecClass:Load` | the symbol probe |
| 1.0's passive wording | rule-changer candidates | yes (433 changed) |
| trade categories, trap crafting | mirror fingerprints | no: every trade mirror unchanged (U-12); the gate (T-14) |
| mod rolls with runes (#2762) | PG-109's fingerprint | yes |
| base attack time, Twister | the gate's golden step | yes (Boneshatter in the records) |
| support-granted corruption level | the gate | not met |
| Bone Shrapnel, Frozen Spite in Full DPS | the corpus | not named in the record |
| Guard, Withering, Decay | export config diff and the gate | config options 572 → 577 in the export diff; Guard names by the gate (T-19) |

Unpredicted: T-01, T-02's scale, T-04, T-05, T-06, T-08, T-10, T-16, T-18 and the record's 9 later causes, against "1 to 4".

### The measures

**Hours.** Apportioned as above; U-15b has no triage estimate and is given U-15's 1.5 h (an assumption); U-20 (the
script's fixes, 1,274 s of its batch) is tooling, left out. Code hours: units 25,926 s less content (U-17 2,178; U-16's
half, T-20 and the gaps, 1,304) and U-20 (1,274) = **21,171 s**. Coupling: U-1 977 + its follow-up 120 + U-2's half 326 +
U-5's half 880 = **2,303 s: 10.9%**. The triage tags the patch and pin-compat re-checks (U-11, U-14) "model", where
v0.24.0's tagged them coupling (T-22); read as coupling: 3,306 / 21,171 = **15.6%**. By the estimates alone (71.5 h):
12.4%. **Met** on every reading.

**Tokens.** 3,085,335 over 14 runs (the rows add to it). Less U-17 (190,182), U-16's half (139,311) and U-20's half of its
row (208,024): **≈ 2,547,818**. The record's prediction called it "a smaller release than v0.25.0", not refactor-sized;
over 2M all the same.

**Elapsed time.** The tag `v0.26.0` is lightweight; its commit `3d6df1a` is dated 2026-12-14T02:12:06−06:00
(08:12 UTC; `git for-each-ref` in `vendor/PathOfBuilding-PoE2`); the record says "tagged 2026-12-14". The landing,
`git log -1 --format=%cI 5ccbb97f`: 2026-12-17T19:58:41−07:00 (02:58 UTC on the 18th). **90 h 47 min (90.8 h)**, 61% of the
port draft's 148.5 h. Of it, 38.6 h before the script started (2026-12-15 15:47 −07:00; the HG-11 came at v0.25.0's
"ready to merge") and 52.2 h from the script to `main`, with a weekly usage limit and two question rounds inside. The
148.5 h is the port draft's work estimate, not an elapsed time, so the two compare loosely.

**Judgment items:** 448 (verified: 380 `test`, 3 `golden`, 8 `retirementTest`, 4 `vocabulary`, 26 `anchor`, 7 `symbol`,
6 fingerprints, 3 `compat`, 4 `ignoredAttribute`, 1 `exportFields`, 2 re-reads, the rules index and digests).

## What the checks missed, as a class

Each cause no check named first, with the check that could have:

**Engine behaviour outside the reply.**
- v0.26.0 T-01, the stderr flood: a count of PoB's output per phase on both trees. U-20 built it (`stderrFindings`).
- v0.25.0 T-17, the time bound (no break, but a 1,718 s unit): the same per-phase measure, with time.

**Names compared the wrong way.**
- v0.26.0 T-02 (4 of 55 found) and T-03 (none): compare gems by game id and read PoB's `data.renamedBases`; the export's
  aliasing of old base names hid the renames from the name diff. U-20 built both.
- v0.25.0 X-1, the renamed leech-rate stats: a vocabulary list of the stat ids we accept as weights (`data.powerStatList`).
- v0.25.0 T-06's output keys and v0.24.0 T-18's Ward keys: add the golden key list (`golden-stat-fields.json`, AC-F24)
  and the custom-defence lists (`DEFENCE_MODS`, `LEFT_OUT`) as consumed vocabulary, so a removed or new key is an item.
- v0.25.0 T-07: the false `IgniteDPS`/`BleedDPS` removals: the export's static `output_keys()` scan misses keys PoB
  writes dynamically.
- v0.26.0 T-16: run the export twice in the script and diff (the gate's "same bytes on two runs" case caught it); or a
  shape probe that SkillType's values are unique.

**PoB globals and data values.**
- v0.25.0 T-08, `isTriggered` gone local: the probe's symbols list the bridge's guarded PoB globals (U-9 built it).
- v0.26.0 T-10 (`PassiveTreeJewelDistanceMultiplier` 1.2 → 0.84), X-1 (the Purities' `reservationMultiplier`) and T-14
  (the trade stat ids): the export diff reports fields added and removed, not values; a value diff of the constants and
  gem fields we read, and a diff of PoB's `TradeSiteStats` ids against our recorded catalogue, would name them.
- v0.26.0 T-18, a template gem with `{0}`: a shape probe over the gem names.
- v0.25.0 T-10's `monsterPower`: an export check for a new option with a placeholder state that the config baseline lacks.

**Re-saves and their effects.**
- v0.24.0 X-1 (K-17), the first export not the file's: a second re-save in the compatibility check, compared with the first.
- v0.25.0 T-16 and v0.26.0's bounds: the re-saves' byte sizes on both pins, reported.

**Our own latent defects and test design.**
- v0.24.0 T-02, `check-run`'s no-export path: a contract test of that path, before any upgrade.
- v0.24.0 T-20 (PG-99): a "still present" probe for each gap entry with no patch, as D-509's retirement tests give patches.
- v0.24.0 T-24, v0.25.0 T-12 and T-14, v0.26.0 T-22: the pin literals: the script already writes two tests' values; a
  scan for the old pin's tag in tests and records would list the rest.

**Figures (the gate by design).** v0.24.0 T-19, v0.25.0 T-06 and T-07, v0.26.0 T-09: the golden figures are HG-40's, and
the gate is their finder; no check is proposed.

**Named by a check, read wrongly.** The checks pointed at the cause and the triage misread it: v0.24.0 T-06 (a weapon-set
file), K-27 (filed as informational), v0.25.0 PG-119 (read as a label), v0.26.0's Parry group (the Purities, X-1). A triage
rule to read every compatibility item against the fixture's own content, and to settle each symbol a file outside
`HeadlessWrapper.lua` now holds, would catch these.

**Outside the pin's diff.** v0.26.0 X-2 (PG-129): the game removed gems PoB still lists; only the game's notes name it
(M-34's content).

## The limits of the score

**Not verifiable here.**
- The hours. No record gives time per cause; all shares above are apportioned by the triages' estimates and are estimates.
  The coordinator's hours are not clocked in any record. v0.26.0's first U-3/U-4/U-8 run (cut off by the usage limit) is
  unmeasured; its PG-133/U-20/U-19 row is the agent's clock (2,548 s) where the harness counted 1,238 s.
- The tokens. Each record notes they fall at a compaction (v0.24.0's U-18 runs, v0.25.0's U-8 and U-14 follow-up, v0.26.0's
  U-3/U-4/U-8): floors. The "engine part" is my reading (all but content and tooling), split by unit.
- The kinds. They are each triage's tags, and the triages tag alike causes differently: a PoB table re-keyed is
  "coupling" at v0.24.0 (T-01) and "model" at v0.25.0 (T-01); fingerprint re-checks are "coupling" at v0.24.0 (T-22) and
  "model" at v0.26.0 (T-11, T-12, T-17). Target 2's figures move with them (v0.25.0: 21.3% or 33.6%).
- The agents' findings past the report items (PG-119's diagnosis, U-6's countAllowZero reading, U-4's 29 renames, the
  golden attributions) are taken from the records; no engine was run to confirm them.
- Whether K-27 still breaks anything: the gate passes without its fix; I read only that the coverage it names is absent.

**Where the records disagree with each other or with the reports.**
- K-13: v0.25.0's record (Predictions and Measures) says it "did not appear at v0.24.0". v0.24.0's triage T-09 places
  `compileMinion`'s "socket group 2 has no active skill" failure under the default attacks, and U-9's row leaves PoB's
  empty `displaySkillList` for a disabled main group open: it did appear, attributed to T-09.
- v0.25.0's record says v0.24.0's port found "about 11" causes the key lacks; the 11 are its record's bullets, which
  include facets of key lines (K-17, K-10, K-16) and causes with no code. At the code grain it is 7.
- K-30 at v0.25.0: the record scores it "the export's counts, as predicted"; the counts are lines of `export-diff.txt`, not
  judgment items of `pin-upgrade-report.json`. Scored as the export diff under §15's "an item of that check's report";
  under the judgment list alone it would be the gate (9 / 17 = 53%).
- v0.26.0's triage (and the record's "What the script got wrong") say the vocabulary check "doesn't check base names". It
  does: v0.25.0's report holds 212 `baseNames` items. At v0.26.0 no base name was flagged because the export already
  aliased the old names (U-4's report).
- v0.26.0's triage counts 45 base renames; U-4 found 29 (the record says so).
- v0.24.0's record gives the triage's tokens as 353,864 (triage paragraph) and 353,863 (hours); its total, 3,028,613,
  matches the second.
- v0.25.0's triage was scored not blind (it read the main checkout's `CLAUDE.md`); the first finders above come from the
  report's items, so the attribution stands. v0.26.0's U-17 wrote a file one folder above its repository and listed the
  isolated folders' names (its own report); it read no content, and its unit is content.

**Form.** v0.25.0's record, HG-12's U-14 follow-up bullet, holds literal `` `n `` sequences where line breaks were meant.
v0.26.0's record has two "## Spine rows updated" headings, the first holding only D-540's check.
