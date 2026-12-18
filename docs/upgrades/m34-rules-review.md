<!-- Read at PoB2 v0.26.0 (3d6df1a6600976d50131baa5698e606f31e51db5); its PoB citations are not maintained. -->

# M-34: the rule-changer index's review (WU-192)

Amendment 8 §3 step 4 (D-401) for the landing of v0.24.0 to v0.26.0 (amendment 17 §20, D-543, AC-W195): an
independent verifier reads a sample of the port's rewritten entries against the game text. Read on `m34` at
`3033e166`, PoB2 v0.26.0, game 1.0's data, 2026-12-17.

## Method

1. **The changed entries.** `git show <rev>:data/rules/<file>` for `7f2949e` (`main` before the landing, v0.23.1) and
   `5ccbb97f` (the landing), parsed by entry: a block of `gems.md` or `uniques.md` keyed by its `Id`, a line of
   `nodes.md` keyed by its node id (so a rename under the same id is a change), a line of `pairs.md` keyed by its family
   and creator. An entry is added, deleted, or changed when its text differs at all. The per-port split comes from the
   tags `shakedown/v0.24.0` and `shakedown/v0.25.0`.
2. **The sample,** from the added and changed entries only, stratified by file: gems 10, uniques 10, nodes 12, pairs 4
   (36 in all). Within a file, the population is sorted in the new file's order. The sample takes every k-th entry,
   k = floor(N / n), starting at index floor(k / 2).
3. **The game text.** Each entry was read against three sources:
   - PoB v0.26.0's text, through `rules-index.mjs candidates --json` (run from a temporary folder);
   - poe2db.tw where PoB's text could differ from the game's 1.0 text (9 pages, listed at the end);
   - its `PoB models it` flag, re-measured with `check_model_coverage` on the session's server (`main` at `3033e166`,
     the same pin).
4. **Two checks beyond the sample,** run because of what the sample found:
   - every `[rule]` node's flag re-measured (all 140);
   - every quoted line that appears in two or more entries, compared for its families.

## The changed entries

| File | Before (v0.23.1) | After (landing) | Added | Changed | Deleted |
|---|---|---|---|---|---|
| `gems.md` | 82 | 81 | 14 | 41 | 15 |
| `uniques.md` | 253 | 251 | 3 | 57 | 5 |
| `nodes.md` (all lines) | 241 | 298 | 58 | 43 | 1 |
| `pairs.md` (lines) | 238 | 248 | 27 | 150 | 17 |

By port:

- **v0.24.0:** uniques +1, ~4, -3 and one node.
- **v0.25.0** (U-13): the nodes; 4 new ascendancies, 6 new keystones and Dance with Death gone.
- **v0.26.0** (U-17 and its follow-ups): the gems (+14, ~41, -15) and uniques +2, ~55, -1.

Pairs follow their entries.

- **Gems added:** Ballistics, Burst Nova, Innocence's Ambition, Nova Projectiles, Pin, Sin's Lament, Calculated Traps,
  Dark Torture, Sevira's Malice, Blood Sacrifice, Feasting Blade, Eclipse, Summon Squire, Keeper of the Flame.
  - Burst Nova, Nova Projectiles and Pin are 1.0's renames of Nova Projectiles II, Nova Projectiles I and Pin I.
- **Gems deleted:** Burning Inscription, Cackling Companions, Catha's Brilliance, Catharsis, Flamepierce, Freezefork,
  Jagged Ground II, Nova Projectiles I, Nova Projectiles II, Persistent Ground III, Pin I, Pin II, Pin III, Wolf Pack,
  Projectile Acceleration III.
- **Uniques added:** Blackheart, Atziri's Contempt, Matsya.
- **Uniques deleted:** Blessed Bonds, Merit of Service, Redblade Banner (PG-131), Against the Darkness, Megalomaniac
  (PG-121).
- **Nodes added:**
  - the Master at Arms (28), Knight (7), Assassin (8) and Infiltrator (8) notables;
  - Devotion to the King (Ritualist);
  - the keystones Arcane Archery, Embrace the Night, Emergency Aid, Indomitable Will, Trarthan Ingenuity and Withering
    Disintegration.
- **Node deleted:** Dance with Death.
- **Gems changed (41):** Adhesive Grenades I and II, Astral Projection, Atalui's Bloodletting, Battershout,
  Breachlord's Amalgam, Chaotic Freeze, Creeping Chill, Crystalline Shards, Delayed Reaction, Einhar's Beastrite,
  Elemental Discharge, Extraction, Flame Pillar, Fortress II, Hit and Run, Infernal Legion I and II, Lifetap, Minion
  Pact I and II, Momentum, Persistent Ground II, Pinnacle of Power, Rageforged II, Ratha's Assault, Sacrifice, Selfless
  Remnants, Seraph's Heart, Shard Scavenger, Splinter Totem I and II, Stormchain, Uhtred's Augury, Exodus and Omen,
  Garukhan's Resolve, Caltrops, Last Gasp, Tecrod's Revenge, Alchemist's Boon.
- **Uniques changed (57):** Igniferis, Immaculate Adherence, Bijouborne, Bristleboar, Cloak of Defiance, Couture of
  Crimson, Geofri's Sanctuary, Pragmatism, Redflare Conduit, Reverie, Sacrosanctum, Sierran Inheritance, Silks of
  Veneration, The Auspex, The Coming Calamity, Yriel's Fostering, Beetlebite, Decree of Flight, Death Articulated,
  Dreadfist, Empire's Grasp, Essentia Sanguis, Leopold's Applause, Nightscale, Corona of the Red Sun, Heatshiver,
  Indigon, Mind of the Council, The Bringer of Rain, Blackflame, Cracklecreep, Glowswarm, The Taming, Bloodbarrier,
  Calgyra's Arc, Chernobog's Pillar, Feathered Fortress, Window to Paradise, Rathpith Globe, Arakaali's Gift, Olroth's
  Resolve, Uhtred's Chalice, Lioneye's Glare, Rampart Raptor, Redemption, The Last Lament, Nebuloch, Olrovasara, Marohi
  Erqi, Spire of Ire, Splinter of Lorrata, Tangletongue, Collapsing Horizon, The Burden of Shadows, The Searing Touch,
  Enezun's Charge, Runeseeker's Call.
- **Nodes changed (43, 14 of them renames under their ids):** 18348, 36564, 24039, 46644, 18158, 10694, 34419, 13174,
  26282, 65518, 52703, 2516, 30, 61991, 40, 42275, 52068, 47097, 40915, 10987, 25653, 64591, 7979, 55796, 42441,
  27773, 4367, 765, 18280, 62804, 10371, 65173, 23587, 7621, 59759, 34817, 18826, 41076, 3781, 52374, 55048, 14540,
  33369.

## The sample

36 entries: **31 right, 5 wrong.** None of the five is a wrong rule; they are a missing detail, a missed `[rule]`, a
family's direction and a flag.

| # | Entry | File | Kind | Verdict | Evidence |
|---|---|---|---|---|---|
| 1 | Astral Projection | gems | changed | right | "Supported Skills Cast at the targeted location instead of around you"; model yes (1/1 parsed) |
| 2 | Burst Nova | gems | added | right | "fire 6 additional Projectiles", "in a circle", "deal 50% less Damage"; model partly (`projectiles_nova` unmapped) |
| 3 | Einhar's Beastrite | gems | changed | **wrong** | Rule said "steal a modifier"; the stat line (PoB and poe2db) reads "Killing Blows from Supported Strike Skills against Rare monsters grant two of their Modifiers for 300 seconds". Fixed |
| 4 | Hit and Run | gems | changed | right | "usable after you have moved 10 metres", "40% more Skill Speed"; model partly |
| 5 | Minion Pact I | gems | changed | right | "remove 100% of your maximum Life from a nearby Minion on use to deal 30% more damage"; model yes |
| 6 | Pin | gems | added | **wrong** | Rule and Lines left out the gem's main line, "Physical Damage from Supported Skill is Pinning" (PoB and poe2db). Fixed |
| 7 | Selfless Remnants | gems | changed | right | "Remnants … affect Allies in your Presence instead of you when collected"; model yes |
| 8 | Splinter Totem II | gems | changed | right | "can only have one active Totem", "splinter after performing 1 action", up to 2 times; model no (all five stats unmapped) |
| 9 | Garukhan's Resolve | gems | changed | right | "Maximum Critical Hit chance … is 50%", "… Bifurcates", "require 12 Combo"; PoB's `BifurcateCrit` rolls the chance twice; model partly |
| 10 | Calculated Traps | gems | added | right | "cannot be Triggered by Enemies", "can be Detonated by Detonator skills", "15% more Trap Damage"; model partly |
| 11 | Bristleboar | uniques | changed | right | 1.0 raises the crit Rage to "Gain 30 Rage when Critically Hit"; model partly (that line unparsed) |
| 12 | Reverie | uniques | changed | right | "(60-70)% less Life Flask Recovery" (was 40-60); model no (the four rule lines unparsed) |
| 13 | Yriel's Fostering | uniques | changed | right | level 52 → 54; "You can have two Companions of different types" unparsed: no |
| 14 | Essentia Sanguis | uniques | changed | right | level → 54; "Life Leech is Converted to Energy Shield Leech" parsed: yes |
| 15 | Mind of the Council | uniques | changed | right | level 65 → 61; both lines parsed: yes |
| 16 | The Taming | uniques | changed | right | 1.0's "(25-50)% chance to count as being boosted by Ignited/Shocked/Chilled Ground"; the four lines unparsed: no |
| 17 | Rathpith Globe | uniques | changed | right | 1.0's "Non-Channelling Skills … Spell Critical Hit Chance / Spell Damage per 100 maximum Life"; the damage line unparsed: partly |
| 18 | Redemption | uniques | changed | right | "every (1-2) time" (was 2-3); the two Rhythm lines unparsed: partly |
| 19 | Splinter of Lorrata | uniques | changed | right | 1.0 replaces "Any number of Poisons" with "Poison inflicted with this weapon is Necrotic" (unparsed): partly |
| 20 | Matsya | uniques | added | **wrong** | "Freeze you inflict can be Consumed +1 times before being removed" was tagged `Creates: freeze`; the line needs a Freeze to exist, and One with Winter (54987), with the same line, is `pays off on: freeze`. Fixed to `Pays off on: freeze` |
| 21 | Infernal Covenant (18158) | nodes | changed | right | the three "Option Surrender to …: Grants Skill: Covenant of …" |
| 22 | Gathering Winds (30) | nodes | changed | right | 1.0's line is only "Gain Tailwind on Skill use" |
| 23 | From the Ashes (29066) | nodes | added | right | "Ignites you inflict spread to other Enemies that / stay within 1.5 metres for 0.5 seconds"; unparsed: no |
| 24 | One with Winter (54987) | nodes | added | right | the Freeze line above; unparsed: no |
| 25 | Weapon Mastery: Bombardment (18378) | nodes | added | **wrong** | not marked `[rule]`, though "Targets can be affected by +1 of your Poisons at the same time" is the rule Overwhelming Toxicity (29074) is marked for; PoB parses both to `PoisonCanStack`, so your Poisons don't stack without it. The sentence also read "50% additional chance to Chain" (poe2db, PoB) as "50% more". Fixed: `[rule]`, `pays off on: poison, projectile`, partly (1 of 3 lines parsed) |
| 26 | Esteemed Mentor (52006) | nodes | added | right | "Grants Skill: Summon Squire" |
| 27 | Into the Shadows (11312) | nodes | added | **wrong** | flag `no`; `check_model_coverage` parses "Grants Skill: Into The Shadows" and none of the options: partly by the file's own definition. Fixed |
| 28 | Perfect Crime (1226) | nodes | added | right | "20% of Damage from Hits is taken from your nearest Shade's Life before you", "Grants Skill: Scapegoat" |
| 29 | Warcaller's Bellow (47097) | nodes | changed | right | 1.0's "Warcries do not expend their Cooldown when used" (was "ignore"); partly (that line unparsed) |
| 30 | The Catha's Guidance (27773) | nodes | changed | right | "Gain a Vivid Wisp when Vivid Stampede ends", "Stags deal 20% more damage / 20% more Shock Magnitude per leap" |
| 31 | I am the Blizzard... (23587) | nodes | changed | right | "Gain 15% of Damage as Extra Cold Damage" (was 10%), "On Freezing Enemies create Chilled Ground"; yes |
| 32 | Arcane Archery (55208) | nodes | added | right | "You can equip a Wand while wielding a Bow", "50% less bonuses gained from Equipped Wand"; yes |
| 33 | chill: Pinnacle of Power | pairs | changed | right | Inner Turmoil left the list because node 18826 is 1.0's Order of the Keepers ("Grants Skill: Keeper of the Flame"), which pays off on no chill |
| 34 | energy-shield: Geofri's Sanctuary | pairs | changed | right | gains Target: Cadigan's Forge, which pays off on Energy Shield ("+2 to maximum Runic Ward per 5 Energy Shield on Equipped Body Armour") |
| 35 | leech: Oisin's Oath | pairs | changed | right | gains Defensive Styles (Abundance: "Life Leech can Overflow maximum Life"), Feasting Blade ("Gain Blood Tithe instead of recovering life from Leech") and Sanguine Tides; each pays off on leech |
| 36 | recovery: Kingsguard | pairs | changed | right | loses Olroth's Resolve, whose 1.0 block pays off on `ward` ("Regenerate … Runic Ward", "Gain Guard equal to Current Runic Ward") |

All ten unique flags and all ten gem flags agree with `check_model_coverage`.

The rate: 5 of 32 entries (the pairs had no error) is 16%. Projected onto the 184 added and changed entries not
sampled, that is about 25 more slips of the same kinds. The two checks below caught the systematic ones.

## The checks beyond the sample

- **Every `[rule]` node's flag** (140, with `check_model_coverage`): the port re-measured gems and uniques at v0.26.0,
  but not the nodes (U-17: "nodes unchanged"). The newer pins parse lines the old ones didn't. Five flags were wrong
  and are fixed:

  | Node | Was | Now | Why |
  |---|---|---|---|
  | Sanguine Tides (52703) | partly | yes | both lines fully parsed |
  | Runic Meridians (39552) | no | partly | the first line fully parsed, the socket lines parsed to nothing |
  | Wisdom of the Maji (42253) | no | yes | "Gain the benefits of Bonded modifiers on Runes and Idols" fully parsed |
  | Resolute Technique (44017) | partly | yes | both lines fully parsed |
  | Withering Disintegration (59451) | no | yes | both lines fully parsed |

  Two flags were left as they are. Path Seeker (16433, yes) and Traditions of Combat (34566, partly) differ from the
  tool only by their option labels: the tool lists "Path of the Sorceress" as an unparsed line, and shows Traditions'
  header line without its options.
- **Same line, different families:** a quoted line in two entries with opposite directions.
  - Matsya against One with Winter (fixed above).
  - Cracklecreep and The Searing Touch against From the Ashes: all three carry the identical ignite-spread line. The two
    uniques had `Creates: ignite`, the node `pays off on: ignite`. A spread needs an Ignite to exist, so the uniques
    are fixed to `Pays off on: ignite`. This sets the convention: an entry that extends an ailment you must already
    inflict (spreads it, or lets it be consumed again) pays off on that ailment.
  - The other shared lines differ only by the entries' other lines.
- **Snakebite** (Gloves, level 33) had no block, before or after the landing. It holds the same rule as Bombardment and
  Overwhelming Toxicity ("Targets can be affected by +1 of your Poisons at the same time", fully parsed). Added:
  `Pays off on: poison`, model yes.

## Findings and their fixes

Each fix is in `data/rules/`, and `pairs.md` is re-joined (`join --write`). After the fixes, `rules-index.mjs check`
and `check --text` both report "ok (140 [rule] nodes, 252 uniques, 82 gems)".

1. **Einhar's Beastrite** (`gems.md`): the Rule now says two Modifiers for 300 seconds, and the stat line is quoted.
2. **Pin** (`gems.md`): the Rule now says the gem's Physical damage Pins, and "Physical Damage from Supported Skill is
   Pinning" is quoted.
3. **Matsya** (`uniques.md`): `Creates: freeze` becomes `Pays off on: freeze`.
4. **Weapon Mastery: Bombardment** (`nodes.md`): now `[rule]`, `pays off on: poison, projectile`, partly; "50%
   additional chance to Chain".
5. **Into the Shadows** (`nodes.md`): the flag `no` becomes partly.
6. **Five node flags** (`nodes.md`): the table above.
7. **Cracklecreep and The Searing Touch** (`uniques.md`): `Creates: ignite` becomes `Pays off on: ignite`.
8. **Snakebite** (`uniques.md`): a new block.
9. **Guatelitzi's Ablation** (`gems.md`): a new block (below).

The re-join moves the pair lines of the changed families (freeze, ignite, poison, projectile, power-charge, recovery,
life). It adds Guatelitzi's Ablation as a power-charge and a recovery creator, and Snakebite and Bombardment as poison
payoffs.

## Questions

None from the game text: every sampled line matched PoB v0.26.0. Where poe2db was read, its 1.0 text matched PoB's
too.

Three points are judgment, not game text. Each is put as a question with a recommendation.

- **Q1. The ailment-extension convention** (finding 7 and Matsya): should an entry that spreads an ailment, or lets it
  be consumed again, pay off on it rather than create it? **Recommendation: yes, as fixed.** The pair then reads "you
  need an Ignite source for this ring", which is the useful lead. The alternative, creates, would pair these entries
  with every Ignite payoff although they make no Ignite.
- **Q2. Re-measure the uniques' flags?** The port re-measured only 2 of 251 uniques' flags at v0.26.0. The sample's 10
  were all right, but the nodes show that parsing moved between pins. **Recommendation: yes, in a later unit.** That is
  one `check_model_coverage` call per unique (252 calls), at no request cost; or, cheaper, re-measure only the 134
  blocks flagged `no` or `partly`, the ones a newer pin's parser can raise.
- **Q3. Warcaller's Bellow and Deidbell `creates: area`:** a corpse explosion makes area damage but no area of effect
  (the vocabulary's `area`). The tag is unchanged since v0.23.1 and the two entries agree. **Recommendation: leave it.**
  Neither pairs with an area payoff it could mislead: the only one is Leave No Trace, an Infiltrator notable.

## New families (C-53)

The proposals as put to the user. All three were added at the user's answer; see "The user's answers".

- **`guard`:** "Guard: a temporary buffer that takes damage before Life, and what grants it or sets its maximum."
  - Needed by Decree of Flight ("Gain Guard equal to (10-20)% of missing Energy Shield … when you Dodge Roll",
    "Maximum amount of Guard is based on maximum Energy Shield instead"), Glowswarm ("Using a Mana Flask grants Guard
    …"), Olroth's Resolve, Duality and Traditions of Combat's Karui Artefacts. Righteous Bastion (not `[rule]`),
    Loreweave (no block), Fortifying Cry and Kalguuran Standard grant it too.
  - Each indexed entry now carries no Guard tag; 1.0's Knight makes Guard a build axis.
  - **Recommendation: add.** It is the clearest gap: five indexed entries create it or set its maximum.
- **`parry`:** "Parry and the Parried debuff: its range, duration, magnitude and what consumes it."
  - Needed by Calgyra's Arc ("Infinite Parry Range") and Nocturne ("Parried enemies take more Spell Damage instead of
    more Attack Damage"), both `none | none` now. It would also serve Weapon Mastery: Determination and Kaltenhalt, and
    Frenzied Riposte, which consumes the debuff, if it ever becomes a candidate.
  - **Recommendation: add.** The alternative, `block`, is wrong: Parry is its own skill and debuff, and the payoffs
    read the debuff.
- **`darkness`:** "Darkness and Stealth: Darkness gained, spent or drained, and Attacking from Stealth."
  - Needed by Dark Torture ("spend 30 Darkness if possible to count as Attacking from Stealth", `none | none` now),
    Eclipse ("Attacks count as being used from Stealth and expending maximum Darkness", which builds Glory "by gaining
    Darkness") and Into the Shadows (Stealth). Dark Fortune and Weapon Mastery: Malice are not `[rule]`, but give it.
  - **Recommendation: add.** It is 1.0's Assassin resource. Keep Nightguard (Embrace the Night, which replaces Spirit)
    out of it, since its definition would differ.
- **Considered and not proposed:** Wind skills "counted as boosted" by Elemental Ground (Berek's Grip, Pass and
  Respite, The Taming). Using the ground families would be wrong, and a `wind` family would join four entries with no
  payoff.

## The user's answers

Given 2026-12-17, through the coordinator.

- **C-53: add `guard`, `parry` and `darkness`,** as proposed. Each is one bullet in `data/rules/vocabulary.md`, with
  the definition above:
  - `guard` and `darkness` under Resources;
  - `parry` under Ailments and debuffs.

  The entries tagged:

  | Family | Entry | File | Tag |
  |---|---|---|---|
  | `guard` | Decree of Flight | uniques | `Creates: guard` (it grants Guard on Dodge Roll and sets its maximum from Energy Shield) |
  | `guard` | Glowswarm | uniques | `Creates: guard` |
  | `guard` | Olroth's Resolve | uniques | `Creates: guard` |
  | `guard` | Duality | uniques | `Creates: guard` |
  | `guard` | Traditions of Combat (34566) | nodes | `creates: ignite, leech, guard` (the Karui option's Mana Flask line) |
  | `parry` | Calgyra's Arc | uniques | `Pays off on: parry` ("Infinite Parry Range") |
  | `parry` | Nocturne | uniques | `Pays off on: parry` (the Parried debuff's effect) |
  | `parry` | Kaltenhalt | uniques | `Pays off on: stun, parry`. Not in the proposal, but its two rule lines are Parry's ("… for Parry", "100% of Parry Physical Damage Converted to Cold Damage"). |
  | `darkness` | Dark Torture | gems | `Pays off on: darkness` (spends Darkness to attack as from Stealth) |
  | `darkness` | Eclipse | gems | `Pays off on: glory, darkness` (drains Darkness; Attacks count as from Stealth) |
  | `darkness` | Into the Shadows (11312) | nodes | `creates: deflection, darkness` (its skill enters Stealth) |

  - **Not tagged:** the entries without a `[rule]` line or block:
    - Righteous Bastion, Loreweave, Fortifying Cry, Kalguuran Standard (Guard);
    - Weapon Mastery: Determination (Parry);
    - Dark Fortune, Weapon Mastery: Malice (Darkness).

    Feathered Fortress keeps `block`: its line covers every blocking skill, not Parry alone.
  - **The join.** `pairs.md` gains one `darkness` block: Into the Shadows → Dark Torture, Eclipse. `guard` and `parry`
    have creators or payoffs only, so neither has a pair yet.
  - **The checks.** `check`, `check --text` and `join --write` give "ok (140 [rule] nodes, 252 uniques, 82 gems)".
- **Q1: yes.** An entry that spreads an ailment, or lets it be consumed again, pays off on it. The changes to Matsya,
  Cracklecreep and The Searing Touch stand.
- **Q2: yes, in a later unit.** The uniques' model flags are re-measured there, not in WU-192.
- **Q3: leave them.** Warcaller's Bellow and Deidbell keep `creates: area`.
- **Armour Break II and III.** The v0.26.0 record's note "PoB's data still holds the v0.25.0 effect" (U-15b's row) has a
  dated "(corrected at M-34, WU-192, 2026-12-17: …)" note beside it. The record's own text is unchanged.

## The landing's open items

**The five rule candidates without a block:**

| Candidate | Recommendation | Why |
|---|---|---|
| Guatelitzi's Ablation (Lineage support) | **a rule changer: added** | Offerings become a cost and a charge engine: "Supported Skills Sacrifice 25% of Life on use", "Offerings from Supported Skills grant you a Power Charge every 4 seconds", "When an Offering from Supported Skills dies, Regenerate 5% of your Life and Mana per second, for as long as that Offering was alive" (PoB and poe2db identical). The index's own precedent is the support that "Sacrifice[s] a portion of your Life on use" for extra Chaos damage. Block: `Creates: power-charge, recovery`, `Pays off on: life, duration`, penalty the Sacrifice line, model no (all three stats unmapped). No new family needed |
| Moment of Vulnerability (Oracle's granted spell) | **not a rule changer** | A spell whose own effect is a proxy: "98% of damage dealt to temporal visages is also dealt to the original targets", visages from enemies "Primed for Stun, Electrocution, or Freeze". It changes no standard mechanic. It matched "as long as" only in its description. Converging Paths (4197) already lists it as a granted skill |
| Open Wound II (support) | **not a rule changer** | A scaling debuff: "Targets take 15% increased Physical Damage while they are Bleeding from Supported Skills", "15% increased Bleeding Duration". "as long as" only in the description |
| Pain Offering (minion skill) | **not a rule changer** | A numeric aura: "Aura grants Minions 29% increased Attack and Cast Speed / 58% increased damage", "Spike duration is 6 seconds"; skewering a Skeleton is how every Offering works. "as long as" only in the description |
| Deliberation (support) | **not a rule changer** | A numeric trade: "Supported Skills deal 20% more Damage", "30% more Movement Speed penalty while using Supported Skills" (poe2db identical). It matched "in exchange" in its description |

**Armour Break II and III's "Break Endurance" benefit:**

- **What the game says.** poe2db (1.0) gives Armour Break, II and III the category Break Endurance and the one stat
  "10% Surpassing Chance to gain an Endurance Charge per Power of enemies Fully Armour Broken by Supported Skills". II
  and III keep their old description ("causing those Hits to Break Armour based on a portion of Physical damage
  dealt…"). Break Endurance itself (`SupportGemBreakEndurance`, tier 2) has the same stat, with the description "a
  chance based on the target's Power to grant an Endurance Charge when Fully Breaking target Armour".
- **What PoB v0.26.0 holds.** The same: II and III (`sup_str.lua`'s `SupportArmourBreakPlayerTwo` and `…Three`) carry
  only `surpassing_chance_%_to_gain_endurance_charge_per_monster_power_on_full_armour_break` = 10, family
  `BreakEndurance`, with the old description. v0.25.0's II carried `armour_break_physical_damage_%_dealt_as_armour_break`
  15 and `chance_to_gain_endurance_charge_on_armour_break_%` 15, family `ArmourBreak`.
  - So the v0.26.0 record's note "PoB's data still holds the v0.25.0 effect" is wrong for the stats; only the
    description is old, as it is in the game's own data.
  - PG-129's "not checked (a game fact)" is now checked: PoB's effect is the benefit the notes give.
  - PG-129 is WU-193's (`pob-gaps.md`) and is not changed here. The record has a dated correction note at the user's
    answer (see "The user's answers").
- **Found on the way.** PoB v0.26.0 has no gem Break Endurance (`lookup_game_data` finds none, and
  `SupportGemBreakEndurance` is in no data file). PoB's "Armour Break" (`SupportGemSplinter`, U-3's rename of Armour
  Break I) carries Break Endurance's description and stat. The 1.0 notes call Armour Break I unobtainable too. This is
  a possible PoB gap for WU-193.
- **Should the index carry it? No.**
  - II and III are legacy by D-384, and amendment 8 §3 leaves legacy gems out.
  - The benefit is a charge generator with a numeric chance. It changes no rule and matches no rule phrase, as Break
    Endurance's own text doesn't.

## poe2db requests

9 requests, serial, at least 4 s apart, no cookie, all HTTP 200, none repeated:

- `https://poe2db.tw/us/Armour_Break_II`
- `Break_Endurance`
- `Einhars_Beastrite`
- `Guatelitzis_Ablation`
- `Armour_Break`
- `Matsya`
- `Pin`
- `Master_at_Arms`
- `Deliberation`

No other site was contacted.
