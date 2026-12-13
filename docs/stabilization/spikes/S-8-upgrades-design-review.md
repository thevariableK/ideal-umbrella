# Spike S-8: independent review of the cheap-upgrades design, revision 0
Read at PoB2 v0.23.1 (7d6f530cbdab20389ff8bc6ba97a37ac27f74e41); its PoB citations are not maintained.
Date: 2026-12-12. Subject: `docs/design/2026-12-12-pob-upgrades.md`, revision 0 (324 lines). Revision 1, the
committed file, folds this review (its §10). Read-only on the repository, both PoB trees (v0.23.1 and v0.25.0) and the
spikes' raw outputs. No Jest, no network. One engine-free LuaJIT probe, kept in `S-8-probes/`.

Names: [S1]–[S4] and [A]–[E] are the design's spikes and surveys, not this folder's S-1…S-4; their condensed records
are S-5 to S-7 (S-7 holds [S2] and [S4]). "a17" is amendment 17's port draft
(`docs/build-guide/spec/amendment-17-the-1.0-pin.md`, `fc0f29f` on `pin/v0.25.0`). "Spine" is `docs/spec/README.md`.
`V` is `vendor/PathOfBuilding-PoE2/src` at v0.25.0. The review's working files stay in the coordinator's session folder.

## Summary

No high or medium finding was wrong on its main point. Revision 0 had the right direction (keep PoB, restructure in
place, the tree-version policy), but the wrong order and the wrong checks:
- **It built the costliest piece first.** The adapter was all of Phase 1, yet buys about 13.75 h of a ~40.5 h saving.
- **It could not show parity:** the Windows gate fails before any change, and no oracle of tool replies existed.
- **It measured itself on its training data:** Phase 2 ported the releases the adapter was designed against.
- **Two checks were blind.** The compatibility check called the `slot` meaning change identical; nothing covered our
  TypeScript readers of PoB's saved files.
- **Its boundary rule was unenforceable.** Node power needs live `PassiveSpec` objects; the static test sees globals.
- **The canary and the playbook broke standing rules:** D-508's script on a branch, HG-12's per-amendment grant gone.
- **"Content through PoB's load path" held for one field of three.**

Revision 1's answers: a Phase 0 oracle; data and checks first (1a); the adapter (1b) only on held-out evidence; the file
dialect and an old-pin-against-new-pin state check; an `Engine/Power` zone and a `_G`-aware ratchet; the canary as its
own choice amending D-508; the procedure as a spine D-row with a per-release upgrade record.

## Method and cost

- **L1, claims:** each factual claim against the code, both PoB trees, the PoB history clone and the raw outputs.
- **L2, soundness:** whether the design reaches its goal, and whether its plan is sound.
- **L3, intent and rules:** the user's words, the spine's rules and gates, the native-Windows environment.
- **V, the verifier:** re-derived every high and medium finding from the sources, opening every citation. It clustered
  them (K1–K12), named the contradictions (X1–X6) and re-graded the lows.

Cost: about 0.74M subagent tokens for the three lenses and the verifier.

| Lens | High | Medium | Low | All |
|---|---:|---:|---:|---:|
| L1 claims | 2 | 7 | 13 | 22 |
| L2 soundness | 5 | 14 | 3 | 22 |
| L3 intent and rules | 3 | 8 | 6 | 17 |
| **All** | **10** | **29** | **22** | **61** |

L3's header says 7 lows, but its body has 6 (L3-12 to L3-17). The numbered total is 61; revision 1 said 62 until this record's commit corrected it.

| Verifier | High (10) | Medium (29) | All |
|---|---:|---:|---:|
| Confirmed | 9 | 23 | **32** |
| Partly | 1 (L3-1) | 6 (L1-8, L1-9, L2-12, L2-15, L2-19, L3-8) | **7** |
| Refuted | 0 | 0 | **0** |

A partly verdict means a side argument overreached (L3-1's D-263), revision 0 already covered part of the point (L1-9,
L2-15), or the fix went further than the evidence (L2-19, L3-8).

## The clusters

| | Cluster | Members (lows in brackets) | Folded in rev 1 |
|---|---|---|---|
| K1 | The adapter buys the smallest share, built whole and first | L2-1 H, L2-10, L2-17, L2-18, L3-10 (L1-12, L1-21) | §3, §5.6, §6, §9, A, D |
| K2 | "Content through PoB's load path" holds for one field | L1-2 H, L2-8, L1-6, L1-9 partly | §2, §3, §4, §5.6 |
| K3 | Parity can't pass on Windows and has no oracle | L2-3 H, L3-3 H, L2-16 (L2-20) | §5.1, §6 |
| K4 | Phase 2 measures on its training data, no pass mark | L2-2 H, L2-11, L3-7, L2-12 partly (L1-22) | §5.5, §6, §9, M, N |
| K5 | The plain-table door can't hold node power; the test can't see a leak | L2-4 H (L1-19, L2-20) | §5.5, §5.6 |
| K6 | Our TS readers of PoB's saved-file dialect | L2-5 H | §5.5 |
| K7 | The compatibility check can't see a meaning change | L1-1 H, L2-6 | §5.5, §5.2 |
| K8 | The exporter: failures, keys, data against code | L2-7, L1-7, L1-8 partly, L1-4, L2-9 (L3-17, L1-20) | §5.2, C |
| K9 | The canary conflicts with D-508, not feasible as written | L3-1 H partly, L1-5, L2-13, L2-14 (L1-22) | §5.6, §5.8, J |
| K10 | The playbook drops amendment-borne gates, no home in the spine | L3-2 H, L2-15 partly, L3-4, L3-5, L3-6, L3-9 (L3-12, L3-13, L3-17) | status, §5.4, §5.7, G, H, K |
| K11 | The alternatives, and the design's own churn exposure | L1-3, L2-19 partly, L3-8 partly | §3, §4 |
| K12 | The evidence base and the numbers | L3-11 (L3-14, L1-10, L1-11, L1-13 to L1-17) | §1–§3, L |

Every cluster's verdict is confirmed; the partly members are marked. Each section below gives the key evidence, then
the fix as revision 1 folds it.

### K1. The adapter's share of the saving

- Re-scored from S4's `score.mjs`, a confined fix at half cost. Revision 0's (a) avoided 18.5 h (T2 6, T3 0.5, D3 3,
  C3 0.5, C4 0.5, N2 8): the exporter 10 h, the `newestTree` script fix 0.5 h, the anchors 8 h. None is the adapter.
- It confined 37.5 h. Less T1 (the tree policy) and B2 (the exporter's TS readers), **27.5 h is the adapter's, worth
  13.75 h, 9.3% of 148.5 h.** P1 (Patches.lua, D-509) and H1 (bootstrap) are confined already, so the margin is about
  12.25 h (8%). Even at zero cost per confined fix the ceiling is 27.5 h (18.5%).
- The design saves about 40.5 h in all. The adapter is about a third of it, and most of revision 0's Phase 1 at 6M–10M
  tokens: more than a17's direct port (M-31, 5M–8M).
- S3 §7 had ordered it the other way: ratchet and shape probes, exporter, tree version, then the adapter in slices.
- Revision 0 had no risks section (a17 had R-131 on), left test rewrites, corpus, workflows and canary host out of §7,
  and kept choice D open while the Items and Skills slices would wrap the 20 actions the cut removes.

**Folded:** Phase 1a (data and checks) then a decision point, with payback within about three upgrades, then 1b (the
adapter by slice, S3 §7's order) (§6). A risks table and stop rule, a17's port the fallback (§9). Choice D settled
before the Items and Skills slices, built last (§5.6, D).

### K2. The load path

- **Item set's weapon flag: the file is more stable.** `loadWeaponSet` (`V/Classes/ItemsTab.lua:85-87`) migrates
  `useSecondWeaponSet`; a live `useSecondWeaponSet = true` is ignored (S1 §4.1). S1's only such case.
- **Custom modifiers still apply live.** `ConfigTab:BuildModList` keeps a "Fallback for tests/headless" for
  `input.customMods` (`V/Classes/ConfigTab.lua:1280-1295`), only while no enabled block has text (`:1256-1263`). The 67
  failures were our own validator refusing the removed option ([B] F2). A live op must write `customModsList`.
- **A spec's tree version is a constructor argument:** `construct('PassiveSpec', build, '0_5')`
  (`scripts/check-construct.lua:55`).
- **A group's weapon sets were the least stable as a file:** `slot` (D-426) lost its meaning with no migration
  (S1 §3.3–3.4, `V/Classes/SkillsTab.lua:312-322`).
- **Any load is a whole-build reload.** `ConfigTabClass:Load` starts with `self.configSets = { }`
  (`V/Classes/ConfigTab.lua:904-907`): the auto-level re-estimate, F6, the switched marks and indices to re-apply.
- **1.1–2.2× is the boss variant's cost.** The set-2 measure as a file is 473/828 ms against a 59/99 ms flip (S1 §4.1):
  about 8× a flip, 4× with its put-back, +0.4 to 0.7 s per loadout.
- L1-9 partly: §2 already listed `slot`. The defects were "each format change came with a migration", the
  `Str:`/`Dex:`/`Int:` removal filed under "parsing holds", and "only ever grown" resting on 8 sampled early tags.

**Folded:** live operations with feature detection by default; the file form for the item-set flag in measures, and
optionally one load per compile, never per edit; `Session.loadXml` tested for the state a reload loses (§5.6). §2's
migration sentence and §4's load-path sentence corrected; S1's hybrid kept for later (§4).

### K3. Parity on Windows, and no oracle

- The v0.23.1 Windows baseline has 49 failing tests and 3 suites that fail to run. Among them: `pinUpgrade` (19), which
  §5.5 changes; `leagueOverlay` (4 unit, 1 static), a reader the exporter moves; `readme`; `compilePlan`.
- a17's fix is D-541 (`windows-baseline.json`, `gate-compare.mjs`; a17 lines 590–607). Demoting a17 dropped it.
- `tests/fixtures/tool-calls.json` records only `expect: ok/error`. No reply corpus existed.
- Choice F, the export readers and the anchors rewrite tests in the same phase: a parity proof by them is circular.
- v0.23.1's `treeVersionList` ends at `0_5` (`GameVersions.lua:10`), as do all 156 fixture `treeVersion`s. The tree
  policy would never run at parity.

**Folded:** Phase 0 (§5.1): a characterization corpus on v0.23.1 (tool replies, compile records, node power's ranking
and timing, trade query JSON, export XML), D-541 carried, a 0_4 plan fixture, the no-mise fix on `main`. Phase 1a passes
on an empty corpus diff but choice B's changes and a gate equal to the baseline; test rewrites land after (§6).

### K4. Phase 2 and its training data

- S3 §5.1 principle 4 names shims for exactly this upgrade: constructor style, bases by name, the custom-mod model, the
  weapon-set field, the rune schema, `CountAllocNodes`' arity, `innerShown`. S3 §5.3 lists the 15 ops that change; S4 §7
  has 36 of 42 symbol changes known at v0.24.0. Porting those after Phase 1 is not a held-out test.
- The targets were qualitative ("a short list", "mostly agent work"), "model change" undefined, and §7 compared a
  measured cost with M-31's estimate.
- L2-12 partly: value contracts "on the golden build" fail for content reasons (cluster 6, 9d), but revision 0's wording
  allowed shape-only contracts. A spec gap, not a defect.

**Folded:** Phase 2 is a shake-down on a branch, v0.24.0 never merged, with predictions written first, blind porting
agents, a17's break list as the scorer's key, and no pre-built shims (§6). The adapter decision rests on a backward
replay of v0.15 → v0.16 (M). Acceptance is the next unseen release against N's targets: 75% of root causes named by a
check, coupling work at most 25% of code hours, under 2M tokens. Contract tests check shape and behaviour on small
synthetic builds (§5.5). Stop rule in §9.

### K5. Node power and the boundary rule

- `NodePower.lua` reads `PassiveSpec`'s per-allocation fields: `.path` 26, `.modKey` 21, `.allocMode` 19, `.alloc` 14,
  `.depends` 8, `.pathDist` 3, `.pathRoot` 3, `.unlockConstraint` 2, `.intuitiveLeapLikesAffecting` 2, on live specs
  and on scratch specs from `construct` + `ImportFromNodeList` (`pob-api/API/NodePower.lua:885-895`). S3's `TreeGraph`
  and `SpecState` have none of them.
- `run_pass` relies on `pairs(spec.nodes)` running in PowerBuilder's order, since `modKey` twins are cached
  first-measured (`NodePower.lua:625-640`). V's probe (`S-8-probes/order.lua`, re-run here with the checkout's LuaJIT
  2.1, same counts): over 4,914 integer keys in 1..65535, a plain copy made in the original's `pairs` order iterated
  differently at 1,593 positions; a sorted-insert copy at 1,706.
- S3 kept `GemRef` "as a thin view over PoB's records", against "never PoB objects".
- `bcscan` sees GGETs only. `rawget(_G, 'latestTreeVersion')` (`pob-api/API/BuildOps.lua:2895`) and `_G.build`
  (`Lookup.lua:670`) pass a ban without `_G`, and an object passed in or out is invisible.

**Folded (§5.5, §5.6):** no PoB global or `_G` read outside `Engine/`; PoB objects only in listed zones, `Engine/Power`
holding node power's search and the tree checks; the iteration order a tested contract before anything moves; a
test-mode guard on PoB class metatables in results; the ratchet counts `_G.x` and `rawget(_G, …)`.

### K6. The saved-file dialect

`readBack.ts` reads only `useSecondWeaponSet` (`:56`, `:206`), `WeaponSet1/2` (`:182`) and `customMods` (`:505`).
`fileReader.ts` takes a group's set from `slot` (`:794`) and the swap set from `useSecondWeaponSet` (`:855`). A
v0.25.0-saved file is misread: `set1..3` ignored, and with `weaponSet="2"` the other set wrong. a17 fixed this instance;
nothing would catch the next. S4 scores E3 and W5 U for every candidate. Overstated: Save/Load changed in 4 of 15
intervals, not at "every format change", and the reads are additive.

**Folded (§5.5):** the file dialect. PoB's re-save of each fixture kept beside the export, a test parsing both dialects
with our readers, and a report of every attribute PoB's `Save` writes that our readers ignore.

### K7. The compatibility check

Both sides, the old file and PoB's re-save, load on the new pin, so a meaning change compares equal by construction.
S1's `compat-new.json` result 4 (`file-run`) has `AvsC` empty for all three loadouts, while the fixture holds
`slot="Weapon 1 Swap"` groups (lines 221, 267, 288, 334). S1's `compat.lua` never compared set membership. A text diff
misses it too: Save still writes `slot`, and removed config inputs are kept and re-saved silently.

**Folded (§5.5, §5.2):** state on the old pin against state on the new pin, per fixture and loadout (group membership
and enabled flags, consumed against present config inputs, custom blocks, tree version, slot holdings; no figures). A
shape check that every config var in fixtures, baselines and plans exists: it would have named `doomBlastSource`. The
old form stays as an idempotence test, `slot` its known miss.

### K8. The exporter

- `scripts/fetch-pob.mjs` exits early on a clean checkout of the pin (lines 8–11): a fetch-only hook goes stale.
- Revision 0 booted the exporter through the adapter, the part that breaks at an upgrade.
- v0.25.0 has 28 display names shared by several bases. `data.itemBasesByName[name]` is a list
  (`V/Modules/Data.lua:1164-1188`), and the Ruby Ring's key is `"Metadata/Items/Rings/FourRing3"`
  (`V/Data/Bases/ring.lua:29`). The anchor example `ring.lua#"Ruby Ring"` named a removed key form.
- L1-8 partly: gate keys are data, but their meaning is a closure over `mainEnv` (`V/Classes/ConfigTab.lua:610-631`).
  The real defect is S4 scoring C2 "A" for (b); it is C (0.25 h).
- Source readers remain: `scripts/pob-internals.lua`, `scripts/gen-expected-mod-text.lua:26-28`,
  `src/handlers/planHandlers.ts:334`, and the anchor resolver and fingerprints the design adds.
- Vocabularies cross the door: the leech rework removed 23 `mainOutput` keys; `dev` ships `Data/RenamedBases_1_0.lua`.
- The full export is about 10 MB per pin without mods, not "a few MB".

**Folded (§5.2, C):** a minimal boot of its own, like the vanilla probes; a key of the pin's commit, the exporter's
source hash and `schemaVersion`, checked at server start, in Jest's global setup and by `pinCheck`; independent
sections; sorted keys and a byte-identity test; bases by id with a name index of lists; options with gate keys; the
remaining source readers listed; a vocabulary inventory diffed per export, migrated through PoB's rename maps (§5.7).
V's key also hashed `Engine/`; revision 1 drops that, as the exporter no longer boots through it.

### K9. The canary

- D-508 (spine:2534) allows the script only on a `v<n>.<n>.<n>` tag, "after the user decides to upgrade (HG-11)".
  `scripts/pin-upgrade.mjs:69` (`RELEASE_TAG`) and `:1037` enforce it; the script rewrites `vendor/` (`:786`) and
  `pob-pin.json`.
- `fetch-pob.mjs`'s staging mode takes `<tag> <commit> <dest>` and checks the tag; `beta` is force-pushed weekly.
- On Windows the gate runs without `nice` (`pin-upgrade.mjs:169`), for about 400 s (432 s, gate 397 s).
- Shims "so `main` works on the pin and `beta`" add branches the pin-only tests never run, with no retirement rule.
  `dev` carried regressions that never shipped (#2529, #2741).
- W2's 16 h includes set 3, which landed at release (#2684): "52 h three months early" is an upper bound.

**Folded (§5.8, J, §5.6):** its own choice, amending D-508. Its own entry point on a scratch clone at a recorded commit:
probes, export, dialect check and contract tests only; never `vendor/`, `pob-pin.json` or the repository; under the
gate lock; a fixed report file. Findings are a work list; code lands on a release or the user's say-so. Weekly, local by
default. Each shim names its pin range, and a static test fails one past it. "Up to 52 h".

### K10. The playbook and the gates

- HG-12 is granted per amendment ("each approved amendment grants its own build's", spine:242–243); a17's grant (lines
  881–893) shows this upgrade changed tool contracts.
- §5.7's gated list omitted HG-11, HG-12, HG-8 and HG-10. Its precedent, HG-40, exists only in a17's unapproved draft.
- The fold rule assumes amendments of one or two milestones (spine:97–110).
- D-506 (spine:2532) gives slot 17 to review, discovery and research; revision 0 took it silently.
- Pinning v0.24.0 is a new HG-11 decision (spine:2660); the user decided v0.25.0.
- a17 §28's open questions (F, I, C, E, K, L, M) lost their asker once a17 was demoted.
- Amendments 8–16's sections bind until folded (spine:70–73), so they can't be stamped history.
- L2-15 partly: "recomputed after a re-check" is D-509's own order; the gap is that the re-check had no owner.
- L3-17: revision 0 gated a patch's retirement on the user, stricter than D-508's automatic retirement, unsaid.

**Folded (§5.7, K, G, H, §5.4, status):** the procedure is a spine D-row; each release's upgrade record carries HG-11,
HG-12, the golden gate, HG-8 and the spine-row updates, under an extended fold rule and `specSpine.test.ts`. Kept gates
listed by id. Fingerprint re-checks are agents' reviewed work. D-508's automatic retirement kept, reported. G asked as
an HG-11 question. D-506's 17 and 18 become 18 and 19; a17's questions carried with when each is asked. Amendments 8–16
stay maintained. The status line reads "accepted in direction", and revision 1 went back to the user.

### K11. The alternatives

(b)'s edge over (a), re-scored, is 16.75 h: 8 h from the four groups revision 0 named (T1 3, M1 3, W1 1, B1 1), 7.5 h
from dropped features or fixes (P1 0.5, P2 2, P3 2, B3 3), 1.25 h other (K1 1, C2 0.25). Exposure is 60 for (a), 31
for (b) (S4 §3); the chosen design stays near 60 and never said so. v0.24.0 is a slice of the same jump, not a second
sample. L2-19 and L3-8 partly: (b)'s 31 leaves five things homeless (overlay injection, `check_model_coverage`,
`lookup_game_data`, the config callout, node power's `PassiveSpec` needs); S1's hybrid "would have avoided few of the
471 failures"; TS trade queries give up parity with PoB's generator; forking falls mainly on semantic breaks; skipping
in-league releases runs against "quickly".

**Folded (§3, §4):** exposure of about 60 stated; (b)'s edge restated as about 8 h plus 7.5 h dropped; S1's hybrid,
choice E and an upstream headless API kept for later, each costed when its evidence arrives. (b) not reopened.

### K12. The evidence base

Every figure rested on uncommitted session files; the precedent is committed spikes. L1's corrections, spot-checked by
V and applied in revision 1 §1–§3: about 95 ops (not 85), 9 drifted mirrors (not 8), 11 releases, "more than half",
"up to 168", about 700 reads in 13 of 14 modules, the 7%/61%/25% citation split, about 10 MB. **Folded** as choice L:
records S-5 to S-8, numbered past S-1…S-4 (L3-14).

## Contradictions between the lenses

| | Between | Resolution | Rev 1 |
|---|---|---|---|
| X1 | L3-8, L2-19 ((b)'s lower exposure) and L1-2, L1-3, L2-1 (its small load-path gains) | Different (b)s: S4's 31 drops five features. Don't reopen (b) or make it the fallback; state the design's ~60, lower it where cheap | §3, §4 |
| X2 | L2-1 (decide 1b after an upgrade with 1a) and L2-2 (known upgrades can't measure the design) | Measure 1a on the shake-down for cost only. Decide 1b on held-out evidence: the v0.15 → v0.16 replay, then the canary or next release | §6, M |
| X3 | L2-2's blind port and choice H (a17 as checklist), L3-6 (carry a17's questions) | Separate the uses: a17's questions asked on schedule; its break list the scorer's key, held back | §6, H |
| X4 | L3-17 (stricter than D-508) and L3-2, L2-15 (too loose) | Cite D-508, D-509, HG-11 and HG-12 as they are; change a rule only by saying so | §5.7 |
| X5 | L3-1 (local, per D-263) and L2-13 (local or cloud) | D-263 doesn't forbid a scheduled check. A cloud task clones off-machine, so it is the user's call; local by default | §5.8, J |
| X6 | L3's "§5.3 sound" and L2-16 (defers work, never runs at parity) | Both hold. "No forced migration", not 168 tests saved; a 0_4 fixture and a refresh rule per launch | §5.1, §5.3 |

## Side claims refuted or cut back

| Claim | From | Verifier |
|---|---|---|
| D-263 bars a scheduled canary | L3-1 | Refuted. D-263 (spine:2289) is about headless `claude -p` runs as pipeline tests; it bears only on running the canary as an agent session |
| The canary breaks HG-11's letter | L3-1 | No: HG-11 governs `pob-pin.json`, which the canary never changes. Code for `beta` on `main` conflicts with its purpose |
| A LuaJIT static test is a POSIX dependency (D-506) | L3-3 | Refuted. LuaJIT runs on Windows (`tools\luajit`); it is an engine dependency (`POB_SKIP_ENGINE`) |
| The upgrade script needs mise and `nice` | L3-3 | Already fixed in the uncommitted `pin-upgrade.mjs` diff (`:169`, `:177-179`) |
| The dialect breaks the main input "at every format change" | L2-5 | Overstated: Save/Load changed in 4 of 15 intervals; the reads are additive |

## Claims checked and found correct (L1)

| Area | Held |
|---|---|
| The upgrade | 471 new failures; 613 judgment items; 39 groups, 148.5 h, 67.5 h content; S3's 186 (39.5%) and 168 (35.7%) of 471 |
| Scoring | (a) 18.5 h avoided, 37.5 h confined; (b) 37 h avoided (L1 wrote 37.5; S4's table and `score.mjs` give 37), 11 h dropped; exposure 60 and 31, all re-summed |
| Churn | §2's table matches S4 §1 row for row; refactor half 19 groups, 52 h, 70–103 days on `dev`; launch half 13 groups, 70 h; 36 of 42 symbol changes at v0.24.0; the class system changed once |
| PoB history | `beta` force-pushed weekly from `dev` (`beta.yml` cron, Tuesdays since a646ef9b); #2741's 0_5 overwrite (d6633d64) reverted in about 12 h (63297b17) |
| Tree versions | None deleted: 0_1 to 0_5 in both pins, 1_0 ships `tree.lua` only. 0_5 unchanged in effect against v0.23.1's `tree.json`: 4,914 nodes, none gone or added, 2 stat-order and 4 name differences, no link changes (its `tree.lua` gains 30100 and 38813, which that `tree.json` already had: S-5) |
| Migrations | `loadWeaponSet` (`ItemsTab.lua:85-87`) and the legacy `customMods` migration (`ConfigTab.lua:989-1000`) exist; S1's six-fixture A/B/C parity holds |
| S1 | Compile.lua 2,534 code lines, pob-api 11,535; about 450 replaced; loads 0.2–0.6 s |
| Coupling | 2 `debug.getupvalue` reads (`Compile.lua:2720`, `Overlay.lua:66`); `latestTreeVersion` drives the compile (`Compile.lua:1623`); 50 test files, ~350–400 lines of PoB Lua; ~25 TS and script source reads; 1,546 cites in 171 files |
| Tools | 86 tools; the coordinator's 33; S2's 20 of 51 actions, ~3% of the Lua, 12–14% of the TS |
| a17 | Choice B in the draft (line 177); M-31 5M–8M, M-32 1.5M–3M; 1,017 lines |
| Script | "No mise" already in the uncommitted `pin-upgrade.mjs` diff |

L3 found sound: the header's quotes; choice D open with all 86 tools kept; rejecting an own calculation engine; §5.3
matching a17's choice B; no component touching the builds folder, `.env`, pathofexile.com or poe.ninja's closed API.

## The low findings

Raised to medium by the verifier:
- **L1-18:** `check-construct.lua`, `pob-internals.lua` and `gen-golden-stat-fields.lua` boot vanilla PoB on purpose, as
  upgrade-time probes; one adapter helper would remove that independence when it's needed. Two of S3's six boot
  "copies" only check line order in `bootstrap.lua`. Folded: §5.2, the probes boot on their own.
- **L1-19** (into K5): the GGET ban misses `rawget(_G, …)` and `_G.x`. Folded: §5.5's ratchet.
- **L3-15 with L2-21:** choice F must let D-509's retirement tests run unpatched code and `patchFingerprints` read
  source; `bootstrap.lua` and `ParseFixes.lua` sit outside `Engine/`. Folded: §5.6's listed exceptions, choice F.
- L3-17's first point is L2-7(a), already medium (K8).

The rest stayed low, all folded:
- **Numbers (§1–§3, §5.2):** L1-10 (~700 GGETs in 13 of 14 modules; 14–16% is touch lines), L1-11 (9 mirrors drifted),
  L1-12 (~95 ops), L1-13 ("the 15 they use most" is in neither spike), L1-14 (11 releases; launches hold 53–100%),
  L1-15 (168 an upper bound; `Lookup.lua:671-672` a fourth latest-tree site), L1-17 (7/61/25%; slice specs maintained,
  ~750 cites), L1-20 (~10 MB), L1-21 ("640 lines of glue" underived; S3 has 846–1,028; dropped).
- **Claims:** L1-16 (S1's parity needed the bridge's items; the EHP cause untested), L1-22 ("up to 52 h"), L2-22 (tool
  counts, `Loadouts` against `Sets`, the `deflectChance` swap now fingerprinted in §5.5).
- **Plan and form:** L2-20 (node-power timing in the corpus), L3-12 (status line), L3-13 (J and K split out of A;
  alternatives stated), L3-14 (spike numbering), L3-16 (risks, §9), L3-17 (export trigger; retirement as D-508 has it).

## Not folded, or folded in part

- D-263 and the POSIX claim: refuted (above). A trade-decoupling option (L2-19) and skipping in-league releases (L3-8):
  not taken, per K11.
- L3-7's release-day paragraph is left to the amendment.

Found by this record and folded into revision 1 in the same commit: L1-14's start date (§1 read 2026-05-29, the 0_5
tree commit; the first release is 05-30); the finding count (62 → 61) and L3's lows (7 → 6); a17's choice M (wait for
the 1.0 gems, R-131) and L3-5's "the newest release at that time" as Phase 2's last step, now in choice H's carried
list; L3-4's status-line forms for more than two milestones, now in choice H with `specSpine.test.ts`.
