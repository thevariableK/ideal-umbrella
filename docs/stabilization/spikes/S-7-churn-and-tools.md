# Spike S-7 — PoB2's churn history, and the tools the product uses
Read at PoB2 v0.23.1 (7d6f530cbdab20389ff8bc6ba97a37ac27f74e41); its PoB citations are not maintained.
Date 2026-12-12. PoB2 tags `v0.13.0` (`84ef615`) to `v0.25.0` (`9a094f8`): 16 tags, 15 release intervals. The pin
`v0.23.1` = `7d6f530`, `v0.24.0` = `473b801`, `dev` head `3a815eb`. The repository was read at `pin/v0.25.0` (`fc0f29f`)
plus its 4 uncommitted pin files. **[V]** = run or read here, **[I]** = inference.

**What this record is.** S-7 is the committed form of two read-only spikes, run on 2026-12-12 to inform
`docs/design/2026-12-12-pob-upgrades.md` (its choice L). The design calls them **[S4]** (PoB's churn, and the
architecture candidates scored) and **[S2]** (which tools the product uses). **Those names are not this folder's S-2
(the v0.23.1 pin) or S-4 (session-weighted search).** Part 1 is [S4], part 2 is [S2].

The design's review (L1, claims; the verifier's clusters K1, K4, K9, K11) corrected several figures. They are given
corrected here, each marked **Revised**. The raw outputs, surveys A to E of the v0.23.1 → v0.25.0 upgrade and the PoB
history clone stay in the coordinator's session folder. The reusable scripts are in `S-7-probes/`.

## Verdict

- **PoB churns in bursts at league launches.** The launch intervals (v0.16.0, v0.24.0, v0.25.0) hold more than half of
  every surface's function changes. [V]
- **Load compatibility holds for parsing, with one exception, and mostly for meaning.** No release stopped reading the
  attributes its older releases wrote. Every format change but a skill group's weapon-set membership shipped with PoB's
  own migration. The parsing exception: v0.23.0 stopped reading `Str:`/`Dex:`/`Int:` item lines. [V]
- **This upgrade had two halves.** The refactor half (v0.24.0: 19 groups, up to 52 h) sat on `dev` for 70 to 103 days.
  The launch half (v0.25.0: 13 groups, 70 h) landed 0 to 2 days before release. [V]
- **Most of the cost is not architectural.** About 68 of 148.5 h is content and judgment work that no candidate touches.
- **The candidates differ modestly.** XML-first (b) beats restructure-in-place (a) by about 8 h architectural plus 7.5 h
  that it drops rather than fixes. The adapter alone saves about 13.75 h (about 9%). (b) halves the exposure to future
  churn (31 against 60), but only by leaving five features with no home. [V] for the sums, [I] for the marks.
- **The tool cut is hygiene, not an upgrade lever.** The agent-facing surface is 36 tools. Cutting the other 50 removes
  20 of 51 bridge actions, about 3% of the Lua and 12 to 14% of the TypeScript. It does not touch the PoB coupling. [V]

---

# Part 1 — [S4] PoB2's churn, and the candidates scored

Sources: a blobless clone of PathOfBuilding-PoE2 (GitHub, read-only); sparse checkouts of `v0.24.0` and `dev`; the
repository's symbol probe run on both; read-only `gh` issue searches; surveys A to E.

## 1.1 Churn by surface, v0.13.0 → v0.25.0

Each cell counts the functions in that surface that changed, were added or were removed in the interval. Each top-level
Lua function is hashed after whitespace normalization, as the probe does. "·" = no change. [V]

| Surface | 14 | 15 | 16 | 17 | 17.1 | 18 | 19 | 20 | 21 | 21.1 | 22 | 23 | 23.1 | **24** | **25** | Intervals | Changes |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| (1) HeadlessWrapper and stubs (file-level) | · | · | 1 | · | 1 | · | · | · | · | · | 1 | · | · | **2** | · | 4 | 3 small edits, 1 restructure |
| (2) Save/Load functions (7 classes) | · | · | 8 | · | · | · | · | · | · | · | 2 | · | · | **11** | **7** | 4 | 28 |
| (3) Calc entry points (`BuildOutput`, `GetMiscCalculator`, Calcs.lua) | · | · | · | · | · | · | · | 1 | 1 | · | 8 | · | · | **10** | 3 | 5 | 23 |
| (4) UI-tab internals the bridge pokes | 1 | 1 | 17 | 1 | · | 2 | 2 | 1 | · | · | 6 | 3 | · | **13** | 5 | 11 | 52 |
| (5a) `Item` | 2 | 4 | 7 | 2 | · | 5 | · | 6 | 5 | 1 | 4 | 7 | · | **24** | 11 | 12 | 78 |
| (5b) `PassiveSpec` | 3 | · | 11 | 2 | · | · | · | 2 | 1 | · | 7 | · | · | **20** | 14 | 8 | 60 |
| (7) Trade classes (`TradeQuery*`, `TradeHelpers`) | 2 | 1 | 43 | · | · | 15 | · | 10 | 2 | 11 | 17 | 2 | 1 | **38** | 1 | 12 | 143 |
| (8) Class system (`new`, `newClass`, …) | · | · | · | · | · | · | · | · | · | · | · | · | · | **7** | · | 1 | 7 (one rewrite) |
| The bridge's probed methods | 6 | 5 | 20 | 3 | · | 6 | 2 | 6 | 3 | 4 | 12 | 4 | 1 | **27** | 11 | 14 | 110 |

- **Churn comes in bursts.** The launch intervals hold 53 to 100% of each surface's changes: Save/Load 26/28 (93%),
  `PassiveSpec` 45/60 (75%), UI tabs 35/52 (67%), trade 82/143 (57%), `Item` 42/78 (54%), the class system 7/7.
  **Revised (L1-14):** S4 said 40 to 70%. The correct reading is "more than half".
- **Most churned:** trade (12 intervals, 143 changes), `Item` (12), the UI tabs (11). By file: ItemsTab 2,707 lines
  changed, Item 2,448, CalcSetup 1,457, TradeQuery 1,462, TradeQueryGenerator 1,436, Build 1,381.
- **Quietest:** the class system (one rewrite, v0.24.0, #2414; survey B dated it 0.25, wrongly), HeadlessWrapper (three
  2-to-3-line edits, then v0.24.0 moved 174 lines of stubs into the 553-line `_SimpleGraphic.def.lua`) and Save/Load
  (additive on the read side, §1.4).

## 1.2 Data formats, interval by interval

From file contents at each tag (`datachurn.mjs`). [V]

| Data surface | Changes across the 15 intervals |
|---|---|
| `Data/Bases/*.lua` | Name-keyed until v0.24.0. **Re-keyed by metadata id at v0.25.0.** The module wrapper became `return function(itemBases)` at v0.24.0. The field set only gained `name` (v0.25.0). |
| `TreeData/<v>/` | A new version at both launches: 0_5 at v0.16.0, 1_0 at v0.25.0. **Both times the newest version shipped `tree.lua` only.** 0_5 got its `tree.json` one release later; 1_0 has none yet. Tree files changed in 10 intervals. No version was ever deleted. |
| `Data/Gems.lua` | The entry count changed in 6 intervals. The key style (metadata id) and the field set held. On `dev`, the 1.0 export adds 277 gems and `additionalStatSet4/5`. |
| `Data/ModRunes.lua` | The field set changed 3 times: `tradeHashes` (0.16), `isSocketBound` (0.22), and at 0.24 `rank` became `levelReq`, plus `limit`, `localMod`, `canSocketIn*` and `bonded`. |
| `ConfigOptions.lua` names | Changed in 9 intervals, with **removals** in 5: `flameStacks` (0.16), `barkskinStacks` and `BlockedPast10Sec` (0.22), `buffFortification` (0.23), `customMods` (0.24), `doomBlastSource` and `curseOverlaps` (0.25). New gate keys twice: `ifGemFamily` (0.16), `ifPlayerFlag`/`ifMinionFlag` (0.24). |
| Item text from `BuildRaw` | New lines at 0.21, 0.24 (version and variant-group lines) and 0.25 (`Base Type Id:`). None removed. |

## 1.3 The release pattern

- **0.16 to 0.23.1: 11 releases**, v0.16.0 (2026-05-30) to v0.23.1 (07-28). Then nothing until v0.24.0 (12-08) and
  v0.25.0 (12-11). [V] **Revised (L1-14):** the design's revision 0 said nine. The 0_5 tree was committed on 05-29, a
  day before v0.16.0.
- **Commits per interval:** 177 into v0.16.0 (the 0.5 launch), 117 into v0.24.0 (mostly August and September), 67 in
  the 3 days to v0.25.0, 7 to 74 for the others.
- **In-league releases ship `dev` almost at once:** in 12 of 15 intervals the median commit was 0 to 1 days old at
  release, the oldest 7 days at most (v0.23.0's median: 14). **Off-season, `dev` runs months ahead:** v0.16.0's p90
  commit was 100 days old (median 8), v0.24.0's median 100 days.

## 1.4 Load compatibility: it holds for parsing, with one exception, and mostly for meaning

- **No release stopped reading what its older releases wrote.** The attributes and elements read by the seven Load
  functions (`loadattrs.mjs`) show 0 removals and additions at 0.9, 0.13, 0.16, 0.24 (`set1`/`set2`, `<RuneSlot>`,
  `<CustomModifierBlock>`, `<Notes>`) and 0.25 (`weaponSet`, `set3`, `<VariantOverride>`). [V] **Revised (L1-9):** 8
  tags were sampled from v0.1.0 to v0.13.0, then every tag to v0.25.0 and `dev`. Item text and `<Input>` names are not
  counted.
- `liveTargetVersion` has been `"0_1"` since v0.1.0, so PoB2 never forced a build through the conversion popup. Old tree
  versions stay. PoB keeps a 0_5 build on 0_5 and offers "Convert" (survey A's probe, v0.25.0). [V]
- **Migrations shipped in the same release as each format change** (lines on v0.25.0) [V]: `loadWeaponSet`
  (`useSecondWeaponSet` → `weaponSet`, v0.25.0, #2684; `ItemsTab.lua:85-87`); the legacy `customMods` →
  `CustomModifierBlock` migration (v0.24.0, #2439; `ConfigTab.lua:988-1000`); `set3` defaulting (v0.25.0;
  `SkillsTab.lua:311-321`); `migrateLegacySlotSupports` (v0.24.0, #2498; `CalcSetup.lua:1929-1980`);
  `ResolveBaseCandidate`/`Base Type Id` for same-name bases (v0.25.0, #2652); on `dev`, `RenamedBases_1_0.lua`.
- **The exceptions** [V]:
  - **A skill group's weapon-set membership.** The group's `slot` is kept but no longer decides its set (v0.24.0).
    Only its supports migrate. **Revised (L1-9):** S4 called every format change migrated. This one is not.
  - **Parsing lost one thing.** v0.23.0 (#2323) stopped reading pasted `Str:`/`Dex:`/`Int:` requirement lines.
  - Removed config options are dropped silently (§1.2). Open #2275: decimal mod ranges reset on reload. The first
    export → load → export round trip is not idempotent on v0.25.0 (survey B).
  - On `dev`, #2741 overwrote `TreeData/0_5/tree.lua` with the 1.0 export, so 0.5 builds lost most passives. It was
    reverted within about 12 hours (`63297b17`) and never released.
- **Issues searched** (`gh issue list --search`, all states, 11 queries): none reports an older release's file failing
  to load because of a format change. [V]

## 1.5 The v0.24.0 replay

The repository's probe (`scripts/pob-internals.lua`, 150 symbols) ran on a sparse copy of v0.24.0, with every state
folder in scratch dirs. It exited 0. Compared with the pin-upgrade report's v0.23.1 and v0.25.0 probes [V]:

| Symbol changes, v0.23.1 → v0.25.0 | Count |
|---|---:|
| All | 42 |
| Only in v0.23.1 → v0.24.0 | 29 |
| In both intervals (ItemsTab Load/Save, `ProcessSocketGroup`, `BuildAllDependsAndPaths`, `SwitchAttributeNode`, Item `ParseRaw`/`BuildRaw`) | 7 |
| Only in v0.24.0 → v0.25.0 (`getMiscCalculator`, `IsItemValidForSlot`, `AllocNode`, `CountAllocNodes`, `ImportFromNodeList` ×2) | 6 |

So **36 of the 42 symbol changes were already at v0.24.0.**

**Breaks present at v0.24.0** (a grep of both trees): the custom-modifier blocks (M1), `new()`'s extra-argument error
(K1), the stubs file (H1), `FinishQuery`'s table form (Q1), the weapon-set reconciliation and Default Attack (W2, P5,
W3), PG-106's fix (P2), ImportTab's planner refresh (E1), `innerShown` (C2), `ifPlayerFlag` (C3), the rune schema (B3),
versioned variants (E2), the Ward outputs, and the bases module returning a function. **Not until v0.25.0:** the 1_0
tree (T1–T4), `loadWeaponSet`/`set3` (W1, W4), the bases' re-key (B1, B2), the config adds and removals (C1) and the
leech rework (part of N1). [V]

By test count, about 175 of the 471 failures have their root at v0.24.0 and about 241 at v0.25.0 (the tree is 212). The
rest are mixed. By effort, v0.24.0 is the bigger architectural share: 19 independent internals changes. [V]
**Revised (K4):** v0.24.0 is a slice of the same jump, not an independent sample. A port of v0.24.0 and v0.25.0 after a
design built from them is not a held-out test.

## 1.6 The scoring method and the scored candidates

**The candidates:** (a) restructure in place (an adapter, a data exporter, anchor citations); (b) an XML-first engine
layer (write a whole build in a fixed dialect and let PoB migrate it; internals only for node power and trade); (c) (b)
plus a tool set cut to the skills' use.

**Method.** Survey D's 471 new failures fall into 39 break groups covering 468 of them (3 are not the pin's or
unclassified). The tests come from survey D's clusters, with cascades assigned to their root. Effort comes from surveys
B, C and E: XS 0.5 h, S 2 h, M 6 h, L 16 h. Lead is days on `dev` before release, from `git log -S` on the range. Each
group is marked per candidate: **A** avoided, **C** confined to one module (counted at half cost), **D** avoided only by
dropping a feature or fix (counted at 0), **U** unchanged. `S-7-probes/score.mjs` holds the table and re-scores it. The
marks are S4's judgment. [I]

| # | Break group | Tests | h | Rel. | Lead (d) | Kind | (a) | (b), (c) |
|---|---|---:|---:|---|---:|---|---|---|
| T1 | Compile builds every stage on `latestTreeVersion`: 0_5 plans checked on 1_0 | 212 | 6 | 0.25 | 1 | arch | C | A |
| T2 | TS and scripts read `tree.json`; 1_0 ships `tree.lua` only | 0¹ | 6 | 0.25 | 1 | arch | A | A |
| T3 | pin-upgrade's `newestTree` counts only `tree.json` dirs | 0 | 0.5 | 0.25 | 1 | arch | A | A |
| K1 | `new()` refuses extra args (class-system rewrite) | 9 | 2 | 0.24 | 103 | arch | C | A |
| H1 | HeadlessWrapper restructure, stubs moved | 0 | 2 | 0.24 | 103 | arch | C | C |
| Q1 | `FinishQuery` returns a table without `{query, sort}` | 51 | 2 | 0.24 | 101 | arch | C | C |
| W1 | Item sets: `useSecondWeaponSet` → `weaponSet` | 4 | 2 | 0.25 | 0 | arch | C | A |
| W2 | Skill groups: per-set flags `set1..3` replace `slot` | 7 | 16 | 0.24 (+set3 0.25) | 89 | arch | U | U |
| W4 | Tree `<WeaponSet3>`, points rule, warning texts | 0 | 2 | 0.25 | 0 | arch | C | C |
| P1 | Five patch fingerprints changed | 6 | 1 | 0.24 | 100 | arch | C | D |
| P2 | PG-106 fixed upstream (#2411): retire, re-scope | 2 | 2 | 0.24 | 103 | arch | U | D |
| P3 | PG-114 test fixtures | 3 | 2 | 0.24 | 70 | arch | U | D |
| M1 | `customMods` → per-set `CustomModifierBlock` | 67 | 6 | 0.24 | 102 | arch | C | A |
| B1 | `data.itemBases` keyed by metadata id (bridge) | 5 | 2 | 0.25 | 2 | arch | C | A |
| B2 | TS and script regex readers of `Data/Bases` | 11 | 4 | 0.25 | 2 | arch | C | C |
| B3 | Rune schema: overlay socketables crash | 2 | 6 | 0.24 | 98 | arch | C | D |
| D3 | League digest `--reflag` | 0 | 3 | 0.25 | 1 | arch | A | A |
| C2 | `invalid_options` upvalue read finds nothing | 0 | 0.5 | 0.24 | 102 | arch | C | A² |
| C3 | New gate keys `ifPlayerFlag`/`ifMinionFlag` | 0 | 0.5 | 0.24 | 99 | arch | A | A |
| C4 | Static test scrapes ConfigTab code lines | 0 | 0.5 | 0.24 | 102 | arch | A | A |
| E1 | A load after a raising load fails | 3 | 1 | 0.24 | 103 | arch | C | C |
| E2 | Coverage line selector skips versioned variants | 0 | 0.5 | 0.24 | 90 | arch | C | C |
| E4 | `getMiscCalculator`: override cache, `skipEHP` | 0 | 0.5 | both | – | arch | C | C |
| N2 | `file:line` cites that only moved | 18 | 8 | both | – | arch | A | A |

¹ Counted under T1, or not test-visible. ² Rebuilt from option data in the exporter. **Revised (L1-8):** the export
holds only the gate keys, and what a gate means is ConfigTab code, so C2 is C for (b), not A (+0.25 h).

**Unchanged (U) in every candidate**, with hours and tests (`score.mjs` has their release and lead):
- **Content and judgment (12):** T4, fixtures and plans on 0_5 ids (128 gone, 390 renamed), 16 h (0¹); D2, the
  rule-changer rewrite, 24 h (0¹); N1, golden figures, 6 h (10); N3, changed cites, PG re-judgments, 4 h (9); N4, pin
  statements, 4 h; D1, game data, 3 h (15); Q2, trade parity, 2 h; W3, PG-74's retirement, 2 h; P4, PG-54 fixed, 2 h
  (9); B4, 1.0 rune values, 2 h (3); C1, config options, 2 h (6); D4, the overlay sidecar, 0.5 h.
- **Architectural but untouched (4):** W2 (above); P5, Default Attack per weapon, 2 h (13); W5, the non-idempotent
  round trip, 2 h (3); E3, new item-text lines, 1 h.

**Totals:** 39 groups, 148.5 h, 468 tests. Architecture-addressable 27 groups, 81 h, 416 tests. Content or judgment 12
groups, 67.5 h, 52 tests. By release: v0.24.0 19 groups, 52 h, 175 tests; v0.25.0 13 groups, 70 h, 241 tests; both 7
groups, 26.5 h, 52 tests. [V]

| | Avoided | Confined | Dropped (D) | Unchanged | Residual (C at ½) |
|---|---:|---:|---:|---:|---:|
| **(a)** in place | 18.5 h (18 tests) | 37.5 h (370) | – | 92.5 h | **111.25 h (75%)** |
| **(b)** XML-first | 37 h (315) | 12 h (65) | 11 h (13) | 88.5 h | **94.5 h (64%)**; 100 h if the dropped items are rebuilt |
| **(c)** (b) + tool cut | as (b) | | | | as (b) |

What the numbers say:
- **About 68 h is content and judgment that no candidate touches:** the rule-changer rewrite (24 h), 1.0 fixtures and
  node continuity (16 h), the golden figures, PG re-judgments, option baselines, retiring PG-54 and PG-74.
- **The one large architectural item, per-skill weapon sets (W2, 16 h), is a model change.** It hits every candidate.
- **(b)'s edge over (a) is 16.75 h:** 8 h from the four groups S4 named (T1 3, M1 3, W1 1, B1 1), 7.5 h from dropping
  features or fixes (P1 0.5, P2 2, P3 2, B3 3) and 1.25 h other (K1 1, C2 0.25). **Revised (L1-3, K11):** S4 gave "17 h
  from four groups". About half the edge is dropped work, not a gain.
- **(a)'s avoided 18.5 h is not the adapter:** the exporter (T2, D3, C3, C4: 10 h), the `newestTree` script fix (T3,
  0.5 h) and anchor citations (N2, 8 h).
- **The adapter alone saves about 13.75 h, about 9%.** (a)'s confined 37.5 h less T1 (the tree policy) and B2 (the
  exporter's readers) leaves 27.5 h, worth 13.75 h at half cost. P1 and H1 are confined already (`Patches.lua`,
  `bootstrap.lua`), so its marginal saving is about 12.25 h (8%); its ceiling, at no cost per confined fix, 27.5 h
  (18.5%). The design as chosen, (a) plus the tree policy (T1 to avoided, +3 h), saves about 40.5 h; the adapter is a
  third of it. **Revised (K1):** S4 did not separate the adapter's share.
- **(c) gains nothing measurable on this upgrade:** the tools it cuts broke almost nothing. **Revised (L1-13):** S4 said
  the skills and agents name "15 of the 86 tools", with nearly every failing suite behind them. Part 2 counts 23 tools
  a skill or stage tells an agent to call, and 36 agent-facing. S4's 15 omits skill-called tools such as
  `search_tree_nodes`, `list_gems`, `get_passive_upgrades` and `suggest_supports`.

**(b) as stated leaves five things with no home:** league overlay injection (uniques and runes PoB lacks);
`check_model_coverage` (Item internals); `lookup_game_data` (calcLib, StatDescriber); the `invalid_options` callout; and
node power's `PassiveSpec:AllocNode`/`BuildAllDependsAndPaths` besides `GetMiscCalculator`. They become exporter code or
are dropped. (b) also leans harder on the load/export round trip, where W5's non-idempotence and W2's flag rewriting
live. [I]

## 1.7 The exposure index

The sum of "intervals touched" (§1.1) over the surfaces each candidate leans on: full dependence 1, partial ½. [I]

| Surface (intervals /15) | (a) | (b) | (c) |
|---|---|---|---|
| (1) headless 4 | 1 | 1 | 1 |
| (2) save/load 4 (reads additive, low risk) | ½ (SaveDB export, PG-109 wraps) | ¼ (write side, when adopting new fields) | ¼ |
| (3) calc entry 5 | 1 | 1 (node power) | 1 |
| (4) UI-tab internals 11 | 1 (in the adapter) | 0 | 0 |
| (5a) `Item` 12 (text parsing is shared by all; not counted) | 1 (adapter) | 0 | 0 |
| (5b) `PassiveSpec` 8 | 1 | ½ (node power) | ½ |
| (6) data semantics ≈5 (bases key, rune fields, option removals, tree versions) | 1 (exporter) | 1 (exporter) | 1 |
| (7) trade 12 | 1 | 1 | 1 (`find_upgrades` and others are used) |
| (8) class system 1 | 1 | 0 | 0 |
| **Exposure index** | **≈60** | **≈31** | **≈31** |

(b) halves the exposure by leaving the two busiest model surfaces, `Item` and the UI tabs. Trade, the most churned
surface of all, stays in every candidate. **Revised (K11):** the chosen design is (a) plus the tree policy, so its
exposure stays at about 60. (b)'s 31 holds only while the five features above have no home; housing them brings back
`Item` and UI-tab exposure.

## 1.8 PoB's `dev` and `beta`, and whether a canary would warn early

- **`dev` one day after v0.25.0:** 33 commits ahead (29 PRs), 542 files, +216k/−100k lines, mostly the 1.0 data export
  (#2725): `Gems.lua` 971 → 1,248 entries, 22 `Data/Bases` files renamed for 1.0, 4 new config options, a `coin` item
  type. Code on the surfaces is +517/−54 lines in 21 files; HeadlessWrapper, the stubs, Common, Build and Calcs are
  untouched. The probe finds 5 of 150 symbols changed (`IsItemValidForSlot`, `BuildAllDependsAndPaths`,
  `ImportFromNodeList` ×2, `Item:ParseRaw`). The next release will mainly be a data upgrade. [V]
- **Lead times for this upgrade** [V]:
  - **Every v0.24.0 break group** (19 groups, up to 52 h, 175 tests) was on `dev` **70 to 103 days before release**:
    the class-system rewrite (#2414, Aug 27), custom-mod blocks (#2439), `FinishQuery` (#2447), the rune schema (#1991),
    per-skill weapon sets and Default Attack (#2498, Sep 10), PG-106's fix (#2411), ImportTab's refresh (#2432).
  - **Every v0.25.0 break group** (13 groups, 70 h, 241 tests) landed **0 to 2 days before release**: the 1.0 tree
    (#2699, Dec 10), the bases' re-key (#2652, Dec 9), the third weapon set (#2684, Dec 11), new config options (#2706,
    Dec 11), the leech rework (#2626, Dec 10).
  - The 0_5 tree did the same at the 0.5 launch: committed May 29, released May 30.
- **Verdict.** A canary would have warned about three months early for **up to 52 h** of the refactor half, and hardly
  at all for launch content. **Revised (L1-22, K4, K9):** S4 said 52 h. W2's 16 h includes the third weapon set, which
  landed at release (#2684, 0 days), so 52 h is an upper bound. Launch content (a tree, base renames, options) comes in
  the last days before a league: a 2 to 3 day crunch unless the architecture absorbs it. [I]
- **`dev` is noisy, so a canary should be advisory** [V]:
  - **#2529:** a weapon-set regression made 7% of a 1,438-build corpus fail with "mainOutput is nil" for about three
    weeks. #2543 fixed it before the release.
  - **#2741:** the 0_5 tree was overwritten for about 12 hours (§1.4).
  - #2548: bot-ported commits brought `?.`/`+=` syntax. Closed as invalid: PoB's LuaJIT accepts it, and so does ours.
- **`beta` is the better target.** PoB force-pushes `beta` from `dev` weekly, on Tuesdays since `a646ef9b` ("so they
  don't deploy in the middle of a league launch"). It is a weekly snapshot that PoB's own beta users run. [V] D-508
  allows the upgrade script only on release tags, so a canary needs its own entry point (K9). [V]

## 1.9 Open questions and limits

- **The function hash is a text heuristic.** It counts a cosmetic edit as a change and misses changes in data tables
  and closures. File-level numstat and the probe back it up. [V]
- **The marks and sizes are arguable.** The effort figures are the surveys' rough sizes, and the A/C/D/U marks are
  S4's. `score.mjs` re-scores any change to them.
- **Only one off-season burst with a long `dev` lead (v0.24.0) falls in the range.** v0.16.0, the other burst, was
  mostly late commits (p90 100 days, median 8). Whether the next refactor gives the same warning is open.
- **The candidates were scored on the upgrade they were designed from.** A held-out measure is open: the next release,
  or a backward replay of an unsurveyed interval such as v0.15 → v0.16 (K4).
- **Whether nearly every failing suite sits behind the agent-facing tools** was not checked against survey D (L1-13).
- The 212 tests of T1 include 21 `tree.json` readers and 23 anoint tests. Some of them would also meet the re-keyed
  bases once the tree question is gone, so the tree policy's share is an upper bound (L1-15). [V]

---

# Part 2 — [S2] Which of the 86 tools the product uses

Read-only audit of the repository at `pin/v0.25.0` (`fc0f29f`). No engine, no network. Agent-facing references were
matched as the bare name and as `mcp__ideal-umbrella__<name>` in `skills/` (text and scripts), `agents/`, `bin/`,
`hooks/`, `.claude-plugin/` and `docs/build-guide/run-settings.example.json`. The call graphs are regex-based; the
load-bearing findings were checked by hand. [V]

## 2.1 The classes

| Class | Tools | Handler entry lines (TS) | Schema + router lines | Test files naming one (their lines) |
|---|---:|---:|---:|---|
| **core**: a skill, stage reference or runner rule tells an agent to call it | 23 | 1,645 | 1,005 | 153 (63,078) |
| **used-by-agents**: in the coordinator's `tools:` line and the run-settings allow list, but no stage instructs a call | 13 | 408 | 211 | 42 (22,973) |
| **unused**: added by this project, named by no skill or agent | 3 | 138 | 87 | 18 (8,293) |
| **legacy**: inherited from the fork (`2190b85`), named by no skill or agent | 47 | 1,886 | 1,080 | 60 (29,451) |
| **Total** | **86** | 4,077 | 2,383 | 276 files (92,889 lines) |

Test files overlap between classes. **50 of the 86 tools (58%) are named by no skill, agent, runner rule, `bin/`
script, hook or allow list:** 47 from the fork, and 3 added here (`import_build`; `set_gem_corruption`, WU-25;
`set_tree_state`, WU-36). [V]

## 2.2 The minimal set: 36 tools

The agent-facing surface is exactly 36 tools: the coordinator's `tools:` line (`agents/build-guide-coordinator.md:4`,
33 tools), plus `list_builds` and `plan_from_build` for the runner, plus `lua_save_build`, which `checkpoints.md:214`
names for the user. The researcher and verifier hold 5 lookup tools; the writer holds none. The run-settings example
allow-lists 29. `bin/` and the hooks name no tool. [V]

- **Core (23):** `compile_plan`, `guide_run`, `plan_from_build`, `list_builds`, `lookup_game_data`,
  `check_model_coverage`, `search_tree_nodes`, `list_gems`, `get_classes`, `get_node_power`, `get_passive_upgrades`,
  `suggest_supports`, `find_path_to_node`, `get_nearby_nodes`, `lua_get_stats`, `manage_sets`, `find_upgrades`,
  `trade_query_options`, `get_item_price`, `search_trade_items`, `search_stats`, `get_leagues`, `get_currency_rates`.
- **Agent reads (13):** `lua_get_build_info`, `lua_get_tree`, `get_equipped_items`, `get_skill_setup`,
  `analyze_skills`, `get_config`, `analyze_defenses`, `validate_build`, `get_build_issues`, `list_specs`,
  `list_item_sets`, `encode_build_code`, `lua_save_build`.

**Variants.** A strict 23 (core only) saves only about 240 more exclusive Lua lines and about 600 TS lines; the 13
reads are cheap reads over actions the compiler uses anyway. The three test loaders (`lua_load_build`, `lua_new_build`,
`set_character_level`) can sit behind an off-by-default `dev` tool group, like `trade`/`ninja` in `toolMeta.ts`. [I]

## 2.3 What the cut deletes, per layer

| Layer | Deletable | Share |
|---|---|---|
| Bridge actions | 20 of 51 (every one a mutation) | 39% of the action table |
| Lua bridge lines | ≈489 of 15,042 (`Handlers.lua` 116, `BuildOps.lua` 373) | **≈3%** |
| TS `src/` lines | ≈4,800–5,400 of 38,839 | **≈12–14%** |
| Test lines | ≈2,500–3,000 of 92,889 deleted; ≈2,500–3,600 more reworked | ≈3% deleted, ≈6–7% touched |
| Tool contract surface (schemas, README rows, hygiene and disposition fixtures) | 50 of 86 | 58% |

- **The TS saving:** handler entry functions 2,024 lines, schema and router entries 1,167, helpers reached only from
  dropped handlers 1,000 to 1,700, bridge wrappers about 100, reply schemas 150 to 200. The product layers (`plan/`,
  `trade/`, `advice/`) lose nothing. [V]
- **Removal costs:** the spine's tool contracts, the README table, `toolSet.test.ts`, the tool-hygiene sweep, the
  disposition fixture and its test. Interactive users lose build editing, snapshots, config presets, watching and the
  leveling planner. [V]

## 2.4 Why the Lua saving is small

Every dead action is a mutation, and **the compiler calls the same `BuildOps` functions directly**: `compile_stage` →
`BuildOps.add_item_text` (`Compile.lua:1110,1776,1822`), the spec functions (`:1760-1763`), `set_tree` (`:1787`),
`set_flask_active` (`:1839`), `create_socket_group` (`:1890`), `add_gem` (`:1896`), `set_gem_corruption` (`:1905`),
`set_main_selection` (`:1997`) and `set_config` (`:2045,2052`). Verified line by line. [V]

- The dead actions' closure reaches 1,725 Lua lines, and **1,236 are shared with the compiler**.
- What dies: the 5-to-13-line wrappers in `Handlers.lua` (116 lines) and 373 lines of `BuildOps`:
  `update_tree_delta`/`apply_delta` and helpers ≈162, `set_gem_level` 34, `set_gem_quality` 37, `remove_skill` 25,
  `remove_gem` 31, `set_socket_group_enabled` 24, `set_gem_enabled` 28, `delete_spec` 21, `select_item_set` 11.
- **The upgrade-fragile Lua is the product's own code.** Reach by action group (overlapping): compile 3,999 lines (2,742
  exclusive), `node_power` 2,425 (2,381), the lookups 2,804 (2,715), trade 572, plain reads 704, dead mutations 1,725
  (489 exclusive). On the TS side, 21 modules (≈16,800 lines) are typed against `src/engine/schemas.ts`, mostly
  product (`plan/compiler.ts`, `plan/record.ts`, `plan/checks/`, `trade/`). A smaller tool surface shrinks neither. [V]

## 2.5 The hidden test cost

2,950 of about 3,500 test cases name no tool: they test the compiler, the checks and the run scripts directly. [V]

- **82 cases (1,930 lines) name only dropped tools,** 99 (2,403) if the loaders count as tools under test. The biggest:
  `treeState.test.ts` (352 lines), `buildFiles` (168), `gemCorruption` (149), `engineItemsSkills` (126).
- **55 to 89 mixed cases (2,541–3,598 lines)** use a dropped tool as setup for a kept one.
- **The hidden cost: `lua_load_build` is the build loader in 43 test files,** `set_character_level` in 13 and
  `lua_new_build` in 11. All three are legacy, but their actions (`load_build_xml`, `set_level`, `new_build`) are
  session infrastructure that stays (`src/engine/session.ts:802,865,977`). Cutting them means a test-only tool group or
  rewritten setups.
- Whole test files that go: about 630 lines. The engine weight each upgrade re-runs sits in the core class:
  `compile_plan` (69 files), `guide_run` (62), `get_node_power` (24), `lookup_game_data` (21).

## 2.6 Limits

- **"Used-by-agents" means granted, not observed.** Whether the coordinator calls those 13 could be measured from past
  runs' transcripts in the guides folder, which is off limits.
- Line counts are `wc -l` with comments. Lua and TS reach come from regex call graphs: ±10%.
- The fork's tool list at `2190b85` had 95 tools; 16 of today's are new since then.
- The audit read `pin/v0.25.0` at `fc0f29f`. The counts move with any tool added or removed since.

---

## Probes

`S-7-probes/`, with its README: `churn.mjs`, `surfaces.mjs`, `datachurn.mjs`, `loadattrs.mjs`, `runprobe.mjs` and
`score.mjs` (part 1); `count.mjs`, `tests.mjs` and `classes.json` (part 2). Paths are arguments. The PoB clone and the
large outputs are not committed.
