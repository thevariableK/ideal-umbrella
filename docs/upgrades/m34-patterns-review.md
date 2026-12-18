<!-- Read at PoB2 v0.26.0 (3d6df1a6600976d50131baa5698e606f31e51db5); its PoB citations are not maintained. -->

# M-34: the pattern library and game knowledge's references on the 1.0 tree (WU-193)

The other half of WU-193 (amendment 17 §20, D-543): game knowledge's three references,
`skills/game-knowledge/references/patterns.md`, `lookups.md` and `source-markers.md`, re-read against PoB2 v0.26.0
(`3d6df1a`, game 1.0's data, newest tree `1_0`), and the landing's four open items that M-34 carries. Read on `m34` at
`3033e166`, 2026-12-17.

## Method

1. **Every name.** Each file was folded to one line, so names split across line breaks count, and every gem, skill,
   unique, base, socketable, class, ascendancy and tree node it names was looked up in the PoB data export for the pin
   (`vendor/.pob-export/3d6df1a66009-af147c4da753-s6/`): `gems.json` with `skills.json` (a gem is legacy when PoB marks
   it or when `pob-api/API/BuildOps.lua`'s `REMOVED_AT_1_0` lists it, PG-129), `uniques.json`, `bases.json`,
   `socketables.json`, and both trees, `tree-0_5.json` and `tree-1_0.json`. patterns.md names 395 of them.
2. **Every game fact the text gives as the pin's** ("pin", a figure, a level range, a cooldown, a node's line): read in
   v0.26.0's `src/` (`Data/Skills/*.lua`, `Data/Uniques/*.lua`, `Data/ModItem.lua`, `Data/ModVeiled.lua`,
   `Data/Spectres.lua`, `TreeData/1_0/tree.lua`) and compared with v0.25.0's (game 0.5's last data, the
   `vendor/.pin-upgrade/v0.25.0/pob/src/` tree). The affix ranges by item class come from each mod's `weightKey` and
   `weightVal` (a weight of 0 can't roll).
3. **Every "how PoB follows it" line**: its PG ids read in `docs/build-guide/pob-gaps.md` as it stands in the worktree
   (the PoB-gaps half of WU-193 is editing it at the same time: PG-1 and PG-2 are closed there, PG-16 re-read, PG-44 and
   PG-84 still open as written).
4. **The study figures** (a guide's DPS share, a run's measured cut, a creator's count) are the studies' and are not
   re-measured; an example whose mechanism 1.0 removed or changed is marked or replaced, the figure kept as the
   study's.
5. The word cap: patterns.md is 16,977 words after the changes (`LIBRARY_WORD_CAP` 17,000; 16,998 before).

## What changed

### patterns.md (16,998 → 16,977 words)

| Where | Was | Now | Evidence (v0.26.0 against v0.25.0) |
| --- | --- | --- | --- |
| How to read an entry | "the pin is 0.5.4" | "the pin is 1.0.0 (PoB v0.26.0)" | the pin |
| Minions kit, Levels | a focus's +1–2 "only from the 'of Amanamu' suffix" | "only from Amanamu's prefix and suffix" | `ModVeiled.lua`: `AbyssModFocusAmanamuSuffixGlobalMinionSkillLevels` and the new `AbyssModFocusAmanamuPrefixGlobalMinionSkillLevels`, +1 each; sceptre +4, amulet +3, helmet +2 unchanged (the sceptre's is a prefix now) |
| Minions kit, Campaign | the Skeletal Sniper's Gas Arrow "ignited by the wall" | "ignited by the wall before 1.0" | `minion.lua` `GasShotSkeletonSniperMinion`: 0.5's cloud detonated "if hit by a Detonator skill or if an Ignited enemy touches it"; 1.0's only "if hit by a Detonator Skill", and Flame Wall has no Detonator type |
| Companions kit | Mighty Silverfist "25% base crit" | "15% base crit" | `Spectres.lua`: `critChance = 25` → `15` |
| Companions kit, Levers | The Catha's Balance | The Mórrigan's Balance | `1_0` node 765, the same line ("Companions gain added Attack damage equal to 60% of your main hand Weapon's damage") |
| Spells kit | "+5–6 on a staff, +4 on a wand, +3 on an amulet, +2 on a focus" | "+4–5 on a staff, +3–4 on a wand, +3 on an amulet, +1 on a focus" | `ModItem.lua`: 1.0 moved the spell levels from suffixes to prefixes; staff all-spell +4 (Sorceror's), one element +5; wand +3 and +4; focus +1 (Mage's, was +2); amulet +3 unchanged. Read "+4–5" as all spells–one element |
| Attacks kit, Crit cap | Garukhan's Resolve "caps … at 50%, bifurcated, and can't support Cooldown, Triggered or Persistent skills" | adds "needs 12 Combo" | `sup_dex.lua` `SupportGarukhansResolvePlayer`: `support_combo_finisher_required_number_of_combo_stacks` 12; the cap and the exclusions hold |
| Spears kit, Amazon | Predatory Instinct "50% more" | "25% more" | `1_0` node 55796 |
| Spears kit, Amazon | Dance with Death "on the 0_5 tree only, gone from 1_0" | "gone in 1.0" | words only (U-14's fact kept) |
| Automated loops, Levers; Saturated type count, Examples | Rising Tempest's 12% "per element used recently" | "per element used in 8 seconds" | `sup_int.lua`: "for each Elemental Type of Skills used in the past 8 seconds" (0.5: "used Recently") |
| Routine action, Examples | "Double Barrel III reloads on heavy stun" | "Double Barrel III (Auto Reload since 1.0) reloads on heavy stun" | `sup_str.lua`: Double Barrel III now only loads an extra bolt; the new Auto Reload support carries `crossbow_reload_on_heavy_stun` |
| Builder that can't spend, Examples | "Pin II keeps the surges from taking the heavy stuns" | "Pin (II before 1.0) keeps …" | Pin II is legacy (PG-129); Pin itself still makes its skill "unable to Stun" |
| Forced-condition engine, Examples | Beidat's Will "reserves 25% of life" | "33%" | `1_0` node 46644 (the spirit per 25 life holds) |
| Forced condition, Examples | Coward's Legacy and Beidat's Will "hold life at 75%" | "hold life below 75%" | 33% reserved leaves 67%, still under Coward's Legacy's 75% |
| Charge-type converter, Examples | "Resonance with Armour Break III" | "Armour Break (III before 1.0)" | Armour Break III is legacy (PG-129); Armour Break (the old I key) now grants the Endurance Charge on fully breaking armour; Resonance unchanged (`1_0` node 25520) |
| Stat-to-damage bridge, Cautions | Primal Bounty not modelled (PG-16), "The Mhacha's Gift lags the game (PG-44)" | "Primal Bounty, and The Mhacha's Gift are not modelled (PG-16)" | `1_0`'s node expends up to 3 feathers, as the game; it is unparsed on both trees (PG-16's re-read). PG-44's "3 in game, 2 in PoB" holds for `0_5` only |
| Scale the scaler, Examples | Runeseeker's Call's "200% increased effect of Socketed Runes" | adds "(100% since 1.0)" | `Uniques/wand.lua`; the study's 1,620 mana is 0.5's |
| Socket amplifier, Examples | "Runeseeker's Call triples runes" | adds "(doubles since 1.0)" | the same |
| A proxy presses the button, Examples | Mortar Cannon "for 100% increased grenade cooldown recovery" | "for 200% increased cooldown recovery, the grenade's cooldown added to the cannon's" | `act_str.lua` `SupportMortarCannonPlayer`: `base_cooldown_speed_+%` 200 and `skill_base_cooldown_is_added_to_mortar_cannon`; 50% less damage and attack speed hold, and the exclusions (Meta, HasUsageCondition, Triggered, Persistent) |
| Count events, Examples | "Pinpoint Critical" | "Pinpoint Critical (legacy)" | PG-129 |
| Stacking rate caps, Examples | "(Acolyte of Chayula's notable on the 0_5 tree; the 1_0 tree has no Volatility node)" | "(a 0.5 notable, gone in 1.0)" | words only; the shape is reported below |
| Moving while using skills, Search | eight `TreeData/0_5/tree.lua` cites; Running Assault "30% less" | the same nodes on `TreeData/1_0/tree.lua`; Running Assault "40% less"; Gem Studded's cite `nodes.30996.stats.1` | `1_0` node 61991; the other seven nodes hold the same lines; `1_0` writes Gem Studded's four lines as one stat |
| A second ailment type, Search | "Blood Barbs, elemental to bleeding" (`0_5` node 26282) | "Wildwood Persistence, elemental to bleeding" (`1_0` node 62804, stats 1) | `1_0`'s Blood Barbs only grants Exsanguinate; the Ritualist's Wildwood Persistence holds "Elemental Damage also Contributes to Bleeding Magnitude" |
| Level-carrier host, PoB | "not modelled (PG-2): set the support's level by hand (untested)" | "modelled: the granted skill takes the supported skill's level (PG-2, closed)" | `Modules/CalcActiveSkill.lua`, `supportGrantedInheritedLevel`; PG-2 closed (fixed by PoB v0.24.0) |
| Level-carrier host, Examples | Twisted Pact "about 3 in PoB" | "about 3 in PoB v0.23.1" | the same |
| Quality as a stat line, PoB | "Gem Studded ties give one colour (PG-1)" | dropped | `Modules/CalcSetup.lua`: `mostNumerousSupportCount = m_max(…)` sets every tied colour; PG-1 closed |
| Filler to satisfy a count, PoB and Cautions | "Gem Studded ties wrongly (PG-1)"; "in PoB a 17/17/17 balance gets Red only." | dropped | the same |
| Tag audit, Cautions | "Excise adds the Cooldown type" | "Excise (legacy) added the Cooldown type" | PG-129 |
| Drawback cancellation, Examples | "Blindside's lost Blind" | "Blindside's (legacy) lost Blind" | PG-129 |
| Support moved to gear, Examples | "replaced Bleed I" | "replaced Bleed I (legacy)" | PG-129 |
| A tamed rare beast, Examples | "kept alive by Brutus' Brain" | "Brutus' Brain (legacy)" | PG-129 |
| Harmless self-trigger, Examples | "(Inner Turmoil on the 0_5 tree only: the 1_0 tree has no Volatility node; Catharsis left the pin at v0.26.0)" | "(neither is in 1.0)" | words only; the shape is reported below |
| Mana as a hit pool, Cautions | "PoB doesn't parse Pyromantic Pact (PG-84), so node power offers … a mana pool it doesn't have" | "On 0.5 PoB didn't parse …, offered …, didn't have" | `1_0` node 34419: Pyromantic Pact is now "Gain 5% of Damage as Extra Fire Damage" and a granted skill whose spells cost more mana by maximum mana and deal extra fire by current mana (`other.lua`), so 1.0's Infernalist keeps a mana pool |
| Blind as defence, Cautions | "Blindside stops the supported skill from blinding." | dropped | Blindside is legacy (PG-129); no 1.0 support stops a skill blinding |
| Resistance below zero, Examples | "ours ran Fire Penetration II" | "Fire Penetration II (legacy)" | PG-129 |
| Proxy multiplier, Search | "Snipe lists Mirage Archer" | "Snipe lists Projected Mirage" | the gem lookup's `Usable by:` (lookups.md already says so, U-16) |
| Sources | `[pob-gaps]` "pin v0.23.1" | "pin v0.26.0" | pob-gaps.md's header |

### lookups.md

| Where | Was | Now | Evidence |
| --- | --- | --- | --- |
| Cost, Spirit and cooldown by gem level, Examples | Flameblast's `1: Cost 5.62 Mana per second; Cooldown 10 s (1 use)` | Flameblast's `1: Cost 5.62 Mana per second`; Frost Wall's `1: Cost 7 Mana; Cooldown 3 s (1 use)` | 1.0 removed Flameblast's cooldown (`act_int.lua`: level 1 `ManaPerMinute = 337`, no `cooldown`); Frost Wall level 1 `cooldown = 3, storedUses = 1, cost = { Mana = 7 }`, the gem `tests/integration/researcherLookups.test.ts` already uses for the cooldown row |

### source-markers.md

No change: its only game facts are example patch labels (`0.5.4`, `0.5.5`) in footnote examples, which a source's own
patch fills, and which the fixtures share.

## Each example, checked

The verdict is **holds** (the name exists in v0.26.0, live, and the line still does what the text says), **changed**
(fixed above), **study** (a study's figure or observation, kept as the study's), or **0.5** (marked as 0.5's).

**Standard kits.**
- Minions: Rattling Sceptre (100 Spirit, its Skeletal Warrior), Muster, Feeding Frenzy II, Danse Macabre (30%/30%),
  Sacrificial Lamb (6 m), Loyalty (10%), Pain Offering, Archon of Undeath, Enfolding Dawn (+100 Spirit), Bones of Ullr
  (20–30%), Beidat's Will, Vaal Guard grenadier and Powered Zealot spectres, Wildshards II, Pierce III, Minion Splash
  II, Infernal Hound, Raging Spirits, Spirit +50 amulet / +61 body / sceptre 65%: holds. Focus levels and Gas Arrow:
  changed. Muster and At your Command on the `0_5` cite: holds (the same lines on `1_0`).
- Companions: The Natural Order, Bear Spirit, Haste Aura (20%/10%, 5 m), Idol of Ralakesh, Idolatry, Sylvan's Effigy:
  holds. Silverfist's crit and The Mórrigan's Balance: changed.
- Spells: Astral Projection, Spell Cascade, Now and Again, Magnified and Concentrated Area, Temporal Chains, Blasphemy,
  Elemental Weakness, Cast on Critical, Arc, Mind over Matter, Eldritch Battery, Chiming Staff's Sigil of Power:
  holds. Pinpoint Critical: already "(legacy)". Levels: changed.
- Attacks: Herald of Ash/Ice/Thunder, Berserk, Rigwald's Ferocity (set 1 +30% speed and −15% damage; set 2 +30%
  damage and −10% speed): holds. Garukhan's Resolve: changed.
- Bows, Crossbows: Lightning Arrow, Lightning Rods, Explosive Grenade (5 s, 3 uses), Grenadier, Demolitionist (4% per
  type in 8 s), Multishot II, Double Barrel II, Ratha's Assault, Arjun's Medal, +5 projectile levels on a crossbow,
  Permafrost Bolts, Fragmentation Rounds, Shockburst Shards (U-3's rename), Stormblast Bolts, Emergency Reload,
  Projected Mirage: holds.
- Spears: +4 projectile and +4 melee levels, Eternal Rage, Wind Dancer, Critical Strike, Elemental Surge: holds.
  Predatory Instinct: changed. Dance with Death: 0.5 (U-14).
- Damage over time: Contagion (100% more per spread, to 300%), Dark Effigy, Toxic Growth, Escalating Poison, Building
  Toxins, Snakebite, Overwhelming Toxicity, Deadly Poison II (100% more magnitude, 30% less hit damage), Crimson
  Assault (aggravated, 1 s, 50% more; the `0_5` cite holds on `1_0`), Swift Affliction, Herald of Blood: holds.
  Brutality: already "(before 1.0)".
- Totems: Spell Totem and Ancestral Warrior Totem (three charges), Ancestral Bond (doubled limit, 75 Spirit, the `0_5`
  cite holds), Dominus' Grasp, Mortar Cannon in the kit, an Ulaman crossbow prefix: holds. Urgent Totems III: already
  "(legacy)". Hardy and Reinforced Totems: Reinforced Totems I and II are legacy (PG-129), but the line reports guides
  that skip them; left.
- Warcries: Warcaller's Bellow (25% corpse explosions; 1.0's line is "Warcries do not expend their Cooldown when used"
  for 0.5's "Ignore Warcry Cooldowns", which the kit's "ignore cooldowns" still paraphrases), Deidbell (10%), Seismic
  Cry, Avatar of Fire, Xoph's Blood, Renly's Training, Chernobog's Pillar, Battershout, Escalation (20%; the `0_5`
  cite holds), Blood Magic, Hammer of the Gods, Shield Wall: holds.
- Automated loops: Entangle, Apocalypse (0.75 s, 12 s, 100 Glory), Trampletoe: holds. Rising Tempest: changed.

**The families.** Every example's names exist in v0.26.0 and are live, except those listed here:
- Legacy since 1.0 (PG-129), each now marked or dropped: Pin II, Armour Break III, Pinpoint Critical, Excise,
  Blindside (twice), Bleed I, Brutus' Brain, Fire Penetration II, Urgent Totems III (already marked). **Poison III**,
  in two cautions (Guaranteed crit, then crit damage; A second ailment type), is left unmarked: both
  quote amendment 13 §2's measured cut, and `tests/static/patternLibraryEngine.test.ts` pins the second line exactly;
  the lesson (a piece moved alone loses its partner) holds for any gem.
- Gone from `1_0`, already marked 0.5 by U-14: Dance with Death, Inner Turmoil; Catharsis left the pin (D-9).
- Mechanisms 1.0 changed, now changed above: Double Barrel III, Mortar Cannon, Runeseeker's Call (twice), Beidat's Will
  (twice), Blood Barbs, Rising Tempest (twice), Pyromantic Pact, The Mhacha's Gift, Running Assault, Gem Studded's tie
  (twice), the support-granted level (PG-2).
- Checked and holding, with the figures the text gives: Widowhail's quiver line (150–250%, the 280% is the study's
  roll, PG-41), Lifetap, Atalui's, Wildsurge Incantation, Minion Pact I and II, Trenchtimbre, Primal Bounty, Hyrri's
  Ire, Verglas, Uruk's Smelting, Esh's Prowess, Sacrosanctum, Doryani's Prototype (−200 floor), Spiny Talisman (11%
  crit), Black Scythe Training, Explosive Concoction (a gem now), Powered by Verisium, Thrashing Vines and Entangle's
  Overgrown, Compound Fracture (U-3), Bloodhound's Mark (300% of Blood Loss), Blistering Bond, Plaguefinger, Vestige of
  Darkness, Yoke of Suffering (15–20%), Trinity (100 Spirit), Harness the Elements, The Taming, Herald of Thunder,
  Lunar Blessing, Furious Slam (10 Rage), Shield Wall (100% more, 80% less, first 0.5 s), Supercritical (20% less crit
  chance), Nebuloch (U-16's text), Deliberation (30%/20%), Mobility (25% less), the boots' "of Ulaman" suffix (6–10%),
  Arc's 70% penalty, Pyromancer and Flurry (fire- and cold-skill reducers, one node each on `1_0`), Echoing Cry,
  Zerphi's Infamy, Ballistics, Subjugation, Malignant Growth, Surprise Attack and Blinding Potency (the Blind search:
  Surprise Attack now blinds only targets on full life, Blinding Potency raises Blind effect; both still Blind gems),
  Pocket Sand, Mind over Matter (50% less mana recovery), the three infusion-limit notables and Infused Limits (the
  same on `1_0`; Bank the resource's `0_5` cite holds), Navira's Fracturing's node 10561, Constricting Command,
  Coward's Legacy, Exposing Cry, Potent Exposure.
- New on `1_0` and not named (no change made, for a later pass): the Master at Arms' Weapon Mastery: Pinpoint (20%
  less movement penalty), Bond of the Cat (5%), Catlike Agility (3%), and Battle Dance (5% *increased* penalty, a
  drawback to cancel).

**Cites left on `TreeData/0_5/tree.lua`** (the line is the same on `1_0`; re-anchoring is optional, and the tests pin
two of them): Muster and At your Command (Minions kit), Crimson Assault (Damage over time kit,
`patternLibraryEngine.test.ts` pins the line), Ancestral Bond (Totems kit), Warcaller's Bellow and Escalation
(Warcries kit), the infusion-limit passives (Bank the resource).

**lookups.md.** Every named example holds on v0.26.0: Herald of Ash (`1–20: Spirit 30`), Blood Hunt's stat set 2
explosion, Bloodhound's Mark's Blood Explosion, Ailith's Chimes and Culmination II, Navira's Fracturing node 10561,
the Absent Amulet, Greater Essence of Haste (Bow, Crossbow, TrapTool), Essence of Delirium, the boots' Life tiers
(T1 140–159, T3 100–119, U-16), `BaseMaximumRage` 30, Arcane Surge on Crit (Kurgal's suffix), Powered by Verisium,
Projected Mirage for Snipe. Flameblast: changed. Two lines left for a decision (below): R-22's percentages and the
"Legacy means not in the game" paragraph.

## Shapes with no current 1.0 example (reported, not deleted)

1. **Harmless self-trigger** ("cancel an event's damage to you, then cause it on purpose"). Its one example is
   Volatility with Inner Turmoil and Catharsis: 1.0 deleted the Volatility buff and its sources ("The Volatility buff is
   no longer obtainable. All sources of it have been removed", Content Update 1.0.0), `1_0` has no Inner Turmoil, and
   Catharsis left the pin. Searching for a replacement: no `1_0` node or v0.26.0 unique holds "Take no Damage from" a
   self-caused event, and the Search line's `mechanic "detonate" (gem)` finds detonators, not a harmless self-hit.
2. **Stacking rate caps** ("a ramp gains per hit and may cap stacks per second"). Its one example is Inner Turmoil's
   one stack per 0.1 s (PG-45), gone with the node. The shape is general (any per-hit ramp with a rate cap), but no
   1.0 source with a stated rate cap was found, and PG-45 names only Inner Turmoil.

## The landing's open items

### 1. r1-s-2's Voltaic Staff over 1.0's affix cap

**Found.** The recorded plan (`tests/fixtures/plans/open-spell/r1-s-2/plan.json`, Weapon 1) holds "+5 to Level of all
Lightning Spell Skills", "110% increased Spell Damage" and "18% increased Cast Speed". On 1.0's data:
- the +5 is a prefix now (`ModItem.lua`: Storming +4 at item level 55, Thunderous +5 at 78; 0.5's suffix, +(5–6) at
  55 and +7 at 81, has staff weight 0), so at the run's item level 69 the best is +4, the defect the corpus records
  (`docs/upgrades/v0.26.0-corpus.md` row 15, `docs/upgrades/v0.26.0.md` U-19);
- **"110% increased Spell Damage" has no 1.0 staff mod at all**: every "increased Spell Damage" mod has staff weight 0
  in v0.26.0, and 1.0 staves roll "(20–23)% … (88–99)% more Spell Damage" prefixes instead. The affix-cap check
  (D-485) doesn't flag the line: it caps lines some mod on the base writes, and says nothing of a line none writes.

**Recommendation:** leave the recorded run as recorded (a 0.5 plan; the landing's default), with this second line
added to the v0.26.0 record beside row 15. Whether the affix-cap check should also flag a line no mod on the base can
write is a separate tool question (a V1 finding's scope, so a contract under HG-12), for a later unit, not M-34.

### 2. The three idols whose 0.5 label said "Martial Weapon, Wand or Staff"

**Found.** Idol of the Sycophant, Idol of the Martyr and Idol of the Pharisee (`data/league/runes-of-aldur.md`,
"Martial Weapon, Wand or Staff: …" and "Sceptres: …"). PoB v0.26.0's `Data/ModRunes.lua` gives each the same line
under four keys, `weapon`, `wand`, `staff` and `sceptre` (the last with the Sceptres line), and PoB applies a socketed
line when its key matches either of the item's two types (`Classes/Item.lua`, `GetSocketedAugmentTypes`: a wand or
staff is `caster` and `wand` or `staff`), so in PoB a wand or staff takes the martial line. poe2db.tw still labels all
three "Martial Weapon, Wand or Staff" with the same lines (fetched 2026-12-17, below). Our
`data/league/rune-slots.json` maps that label to `["weapon"]` alone (U-17: "a wand or staff loses the three idols'
martial line").

**Recommendation:** map "Martial Weapon, Wand or Staff" to `["weapon", "wand", "staff"]` in
`data/league/rune-slots.json`, as "Wand or Staff" already maps to `["wand", "staff"]`, and correct U-17's sentence in
the v0.26.0 record. A game fact, agreeing with PoB and poe2db; not in this unit's files.

### 3. Character runes: read, not listed or planned

**Found.** PoB v0.26.0 has character rune slots (`characterRuneSlotList`: Helmet, Body Armour twice, Gloves, Boots),
written and read as `Items/ItemSet/RuneSlot`. Our bridge keeps them in a file it loads and saves
(`data/pob/ignored-attributes.json` lists the attribute as one our tools don't read), but no reader lists them
(`get_equipped_items`), a plan has no field for them, and `plan_from_build` then `compile_plan` drops them (the
v0.24.0 record and the spine note the gap).

**Recommendation:** a feature gap for a later amendment (list them in `get_equipped_items` and `plan_from_build`, a
plan field, `compile_plan` writes them), each a tool contract change under HG-12. M-34 changes no tool; the guide
pipeline notes a build's character runes as "not planned" until then.

### 4. Does PoB v0.26.0 have 1.0's new gems and uniques? (feeds question G)

**Counts,** against the 1.0 league digest `data/league/conquerors-of-wraeclast.md` (poe2db's 1.0 lists, re-flagged on
v0.26.0 on 2026-12-15):

| Kind | In the digest | In PoB v0.26.0 | In v0.25.0 |
| --- | --- | --- | --- |
| Gems | 146 (90 Support, 40 Attack, 7 Buff, 6 Spell, 2 Warcry, 1 Trap) | 146, each with its skill data | 0 |
| Uniques | 43 | 0 | 0 |
| Items | 16 | 12 (eleven Legacy soul cores and the Soul Core of Vizoma); the 4 missing are quest items (Crimson Copper, Sevira's First, Second and Third Signet) | — |
| Ascendancies | 4 (Master at Arms, Knight, Assassin, Infiltrator; the digest's other two entries, Duelist and Shadow, are classes) | 4 | — |

Over the whole data: `Data/Gems.lua` grew from 970 entries (v0.25.0) to 1,243 (279 new keys, 6 gone, 55 renamed
under the same key). `Data/Uniques/` holds the same 433 unique names in v0.25.0 and v0.26.0 (none added, none gone;
the export lists 443 with variants, as at v0.23.1): PoB changed existing uniques' values for 1.0 (Runeseeker's Call,
Beidat's Will's node aside) but added none of 1.0's.

**So question G's premise has changed:** a 1.0 guide can use 1.0's gems, which the pin models; it can't use 1.0's 43
new uniques, which the pin doesn't have (the digest flags each `[not in pin]`).

## Questions for the user, each with a recommendation

1. **The two shapes with no 1.0 example** (Harmless self-trigger, Stacking rate caps): keep them as 0.5's, marked, or
   drop them? Recommended: keep both, as marked now; a shape outlives its example, the word cost is small (about 110
   words together), and a later study can give each a 1.0 example. Drop Harmless self-trigger only if a 1.0 study finds
   no way to cancel self-damage at all.
2. **r1-s-2's Voltaic Staff:** leave the recorded run as recorded, noting that its "110% increased Spell Damage" has no
   1.0 staff mod either? Recommended: yes; the affix-cap check's blind spot (a line no mod on the base writes) goes to a
   later unit as a V1 question.
3. **The three idols' martial line on a wand or staff:** map "Martial Weapon, Wand or Staff" to weapon, wand and staff
   in `data/league/rune-slots.json`? Recommended: yes; PoB v0.26.0 and poe2db agree that a wand or staff takes it.
4. **Character runes:** leave them unlisted and unplanned until a later amendment? Recommended: yes, a later amendment
   with its own contracts (HG-12); a guide says a build's character runes aren't planned.
5. **Question G, restated:** PoB v0.26.0 has all 146 of 1.0's new gems and none of its 43 new uniques. May a 1.0 guide
   go ahead with 1.0's gems, and without 1.0's new uniques? Recommended: yes; plan with the gems as any other, and
   name a 1.0 unique only as an unmodelled alternative (`[not in pin]`), never in the plan, until a PoB release adds
   them.

## For other files (not edited here)

- **The tests** that pin the text this review changed: `tests/static/amendment15Layout.test.ts` (AC-W120, the edits to
  reverse) and `tests/static/patternLibraryEngine.test.ts` (AC-W74's Filler fields, AC-W101's Blood Barbs cite, AC-W109's
  tree). The patch is in the hand-back; patched copies of the two files, run against this worktree, pass
  every case but the Windows baseline's AC-W114, and AC-W120's reversal gives the HEAD text exactly.
- **`docs/build-guide/pob-gaps.md`:** PG-84's "replacing maximum mana with Infernal Flame" is 0.5's (1.0's Pyromantic
  Pact keeps mana); PG-44's Mhacha line is 0.5's (`1_0` and the game agree on 3); PG-45 names only Inner Turmoil, gone
  from `1_0`; PG-12's "Double Barrel III's `crossbow_reload_on_heavy_stun`" is now on Auto Reload (`sup_str.lua`),
  still unmapped.
- **`data/league/rune-slots.json`** and the v0.26.0 record's U-17 sentence: item 2 above.
- **`skills/game-knowledge/SKILL.md` and lookups.md's "Legacy means not in the game":** both say "a gem PoB marks
  legacy"; since PG-129 the lookups and `compile_plan` also refuse the 40 gems the game removed at 1.0 that PoB doesn't
  mark (`BuildOps.is_legacy_gem`). A clause naming PG-129 belongs in both, with
  `tests/static/buildGuidePipeline.test.ts`'s AC-W69 regexes, which pin the sentence; left unchanged here.
- **lookups.md's R-22** ("PoB ignores a line on about 13% of unique mods, 30% of keystones and 32% of ascendancy
  notables") is a 0.5-era measure; re-measuring it on v0.26.0 is a separate study.

## Requests made

poe2db.tw only, three requests, serial, at least 4 s apart, no cookie, each answered on the first try (2026-12-17):
`https://poe2db.tw/us/Idol_of_the_Sycophant`, `https://poe2db.tw/us/Idol_of_the_Martyr`,
`https://poe2db.tw/us/Idol_of_the_Pharisee`. No other site.
