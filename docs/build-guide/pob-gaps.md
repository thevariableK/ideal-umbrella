# PoB gaps and bugs

This is a running list of what our pinned Path of Building gets wrong or doesn't model. The pin is
PathOfBuilding-PoE2 v0.26.0 (`3d6df1a`, for game 1.0; newest passive tree 1_0, our fixtures stay on 0_5), under
`vendor/PathOfBuilding-PoE2/src/`. Entries before the v0.24.0 upgrade were found on v0.23.1, for game 0.5.4; the
v0.24.0 upgrade re-checked the ones its changes reached, closed those v0.24.0 fixed (PG-54, PG-55, PG-74, PG-99,
PG-106) and added PG-117 and PG-118. The v0.25.0 upgrade did the same: it closed PG-111 (fixed by v0.25.0) and PG-112
(ours, fixed with it) and added PG-119 to PG-122. The v0.26.0 upgrade, for game 1.0, did the same: it closed PG-53
(retired by 1.0's Muster rework, which v0.26.0 models) and added PG-123 to PG-133. M-34 (WU-193, 2026-12-17) re-read
every entry that states a PoB behaviour on v0.26.0, by PoB's code and data and the retirement tests
(`docs/upgrades/m34-gaps-review.md` lists each verdict): it closed PG-1, PG-2, PG-28, PG-51 and PG-70 (fixed by PoB),
re-worded the entries the 1.0 data changed, and added PG-134 and PG-135.

**Who reads it.** The verification phase uses it when it labels how far PoB follows each link of a candidate
build. The coverage checker could also flag entries from it (idea I14). It is also a starting point for
upstream bug reports: `pob-upstream.md` says which entries upstream already has as an issue, a PR or a fix on `dev`.

**How to add an entry.** Add one entry per gap as it's found, cite PoB by anchor, never by line alone (D-532;
`scripts/pob-anchors.mjs` states the form and the rules), and say which build showed it.
Started 2026-10-10 from the reference-build studies (`reference-builds.md`, `worklog.md`).

**Kinds:**

- **bug:** PoB applies a rule wrongly.
- **half:** PoB applies a mechanic's penalty but not its benefit, which is the most misleading kind.
- **gap:** PoB doesn't model the mechanic, so it shows zero or a default.
- **data:** game data is missing, out of range or stale.
- **ours:** our bridge or lookup, not PoB.

**Status:**

- **confirmed:** I read the code at the cited line.
- **reported:** an agent or an earlier document cited it, and it hasn't been re-checked.
- **closed:** suspected, then found to match the game; kept so the question isn't asked again.

All `ModCache.lua` lines cited below as unparsed were re-checked on 2026-10-10 (`{nil,…}`). So were all the
skill stats cited as unmapped: no entry in `Data/SkillStatMap.lua`, in any skill's own `statMap`, or in
`Modules/`.

**Workarounds:**

- **Count:** the skill group's Count multiplies its Full DPS.
- **custom mod:** a hand-calculated result typed in as a custom modifier.
- **config:** a config option stands in for the mechanic.
- **hand calc:** worked outside PoB.
- **type it:** paste or type the item's text.

## Bugs and half-modelled mechanics

- **PG-1, Gem Studded gives one colour on a tie.** closed: fixed by PoB v0.26.0 (M-34, WU-193, read in code).
  - **Was:** through v0.25.0 the "most numerous colour" was an if/elseif: red won any tie it was in, and green beat
    blue, so a 17/17/17 balance got only Red. Seen in perra's Gemling builds and the Arc Totems, Ballista and Grenades
    Gemlings (the Mobalytics review).
  - **Why it's closed:** v0.26.0 takes the largest count and sets each colour that equals it
    (`pob:Modules/CalcSetup.lua#"local mostNumerousSupportCount = m_max("`[:2747]), so a tie gives every tied colour;
    v0.25.0's tree still had the if/elseif. `check_model_coverage`'s `support colour tie` flag (AC-K56, C-38) reports a
    PoB behaviour that is gone, and goes with this entry: a code change, listed in the M-34 review.
- **PG-2, a skill granted by a support takes the support gem's level.** closed: fixed by PoB v0.24.0 (PR #2521, merged
  to dev on 2026-09-29, after v0.23.1; M-34, WU-193, read in v0.25.0's and v0.26.0's code).
  - **Was:** v0.23.1 built the granted effect with the support gem's level. In Infernal Cry Gemling, Paquate's Pact's
    Twisted Pact computed at about level 3, where the creator showed level 39 (about 400× more base damage).
  - **Why it's closed:** "Active skills granted by support gems inherit the level of the skill that support applied
    to" (`pob:Modules/CalcActiveSkill.lua#"local supportGrantedInheritedLevel"`[:457]): the granted skill takes the supported
    skill's level, less that skill's corruption level since v0.26.0 (issue #2584's point). `check_model_coverage`'s
    `level from support` flag (AC-K54, C-38) goes with this entry: a code change, listed in the M-34 review.
- **PG-3, Muster counts minion types by granted effect.** bug (possible), confirmed in code; re-read on v0.26.0.
  - **Where:** `pob:Modules/CalcPerform.lua#"local minionTypeId = activeSkill.activeEffect.grantedEffect.id"`[:1608-1616] counts persistent minion skills by `grantedEffect.id`,
    and since v0.26.0 the undead ones apart (`PersistentUndeadMinionTypes`), the count Muster now reads.
    Every spectre counts as one type, Summon Spectre being one skill typed undead. The game says "different type of
    Undead Reviving Minion" since 1.0 (Content Update 1.0.0, https://pathofexile2.com/community/post/683: "Muster: …
    It instead now grants Supported Undead Minions deal 7% more Damage for each different type of Undead Reviving
    Minion you have summoned."), so Supporting Fire, which isn't undead, no longer counts for Muster.
  - **Seen in:** Supporting Fire Tactician, Varashta.
- **PG-4, Mirage Archer never produces mirages.** half, confirmed earlier; re-read on v0.26.0 (M-34), still a gap.
  - **Where:** `skill_can_own_mirage_archers` appears only at `pob:Data/SkillStatMap.lua#"["skill_can_own_mirage_archers"]"`[:417], and no gem has it.
    Since 1.0 the support is a meta gem, Projected Mirage (`pob:Data/Skills/act_dex.lua#"skills["MetaMirageArcherPlayer"] = {"`[:4911]:
    "While active, dodge rolling will Trigger a Mirage that uses Socketed Projectile Attacks"), with a hidden spawn
    skill (`pob:Data/Skills/act_dex.lua#"skills["MirageArcherSpawnPlayer"] = {"`[:5145]); it isn't one of the meta gems
    `metaGemConfigs` rates (PG-9), and nothing in `Modules/` reads a mirage.
  - **Effect:** on 0.5, PoB showed one player Snipe at the support's 30% less damage, instead of about 6 mirages; on
    1.0 the socketed attacks compute as the player's, with no mirage.
  - **Seen in:** Mirage Sniper; the Run n Gun Witchhunter and the Grenades Gemling (the Mobalytics review).
  - **Workaround:** Count = mirages up at once.
- **PG-5, Kaom's Madness.** half, confirmed in code (M-34: `base_number_of_additional_fissures` has no map; its
  penalties do).
  - **Effect:** the +3 fissures aren't mapped, but the penalties apply.
  - **Seen in:** Glacial Bolt; the Shield Wall Smith, on Ahn's Citadel (PG-60).
  - **Workaround:** Count.
- **PG-6, Spell Cascade.** half, confirmed in code (M-34: `support_spell_cascade_number_of_cascades_per_side` has no
  map; the 30% less does).
  - **Effect:** its 30% less damage applies, but the extra cascades don't.
  - **Seen in:** Enervating Nova.
  - **Workaround:** Count 1–3, by how many novas hit one target.
- **PG-7, Glory gates aren't modelled.** gap (optimistic), confirmed earlier.
  - **Where:** no file in `Modules/` mentions Glory. "Glory generation" lines are unparsed
    (`pob:Data/ModCache.lua#"c["15% increased Glory generation"]"`[:2681]). Re-read on v0.26.0: unchanged.
  - **Effect:** a Glory-gated skill (Hammer of the Gods, Starborn Onslaught, Walking Calamity) computes as if
    spammable.
  - **Seen in:** the Autobomber Shaman's Apocalypse (the Mobalytics review).
  - **Workaround:** hand calc the usage rate.
- **PG-8, a lucky roll is averaged as if the roll were uniform.** gap, reported.
  - **Where:** `pob:Modules/CalcOffence.lua#damageTypeHitAvgLucky`[:4442] uses min/3 + 2·max/3. With Esh's min-or-max rolls
    (`lightning_damage_roll_always_min_or_max`, unmapped), a lucky hit lands at the max 75% of the time, not
    67%.
  - **Effect:** about 7% low at 48% lucky.
  - **Seen in:** Enervating Nova.
- **PG-51, PoB's own copy of a tree-granted summon is level 1, with no supports.** closed: fixed by PoB v0.24.0
  (M-34, WU-193, read in code; first found on v0.23.1, `studies/2026-10-16-minion-skill-spike.md`, A4).
  - **Why it's closed:** since v0.24.0 a passive's granted skill takes the highest level the character's level allows,
    up to the gem's natural maximum (`pob:Modules/CalcSetup.lua#"grantedSkill.level = getGrantedSkillLevel(gemData, gemData.naturalMaxLevel, build.characterLevel)"`[:1950];
    the v0.24.0 triage's T-08 read the same call), not the line's `level=1`, the rule the user accepted for an item's
    granted skill (D-539: "Yes, capped like that"); and its group keeps its supports (PG-54's retirement).
  - **Was, on v0.23.1:** allocating a node whose line grants a summon ("Grants Skill: Navira, the Last Mirage", node 32705,
    parsed at `level=1`, `pob:Data/ModCache.lua#"c["Grants Skill: Navira,"`[:8370]) made PoB add a group for it at the end of the socket
    groups as they stood at that calculation (before the plan's groups when the compile calculates before building
    them; D-382 finds the plan's groups wherever it lands), at the mod's level, and empty its gem list to the active
    gem on every calculation (the block is now `pob:Modules/CalcSetup.lua#"for _, grantedSkill in"`[:1946-1985], and where it wiped the list it now
    sets only the granted gem, `pob:Modules/CalcSetup.lua#"activeGemInstance.triggerChance"`[:2049-2050]).
  - **Effect, then:** Navira's Fracturing measured 9.6 DPS from PoB's copy, against 1,027 from a socketed level-20
    group with four supports. Seen in Varashta; the baseline guide's PoB modelled a socketed group, with supports by
    D-359's estimate.
- **PG-54, loading a PoB drops the supports in a granted skill's group.** closed: retired by PoB v0.24.0 (the
  v0.24.0 upgrade, U-9, 2026-12-13; the user's answer to the triage's §3 item 4). The load side of PG-51.
  - **Was:** v0.23.1 rebuilt every granted group, a passive's (`Tree:<node>`) or an item's skill, from its grant on every
    calculation: a matched group's gem list was wiped back to the granted gem, and a group whose granted gem's level
    differed from the grant was removed for a new one. A file that held supports in such a group lost them silently on
    load (Varashta: Navira's PoB held supports in Navira's and Kelari's granted groups and in its sceptre's Purity of Ice
    group), and every tool reply that loaded a build file named the dropped gems (D-398, `load_build_xml`'s
    `droppedSupports`).
  - **Why it's retired:** v0.24.0 keeps a granted group's gems after the granted one, matching it by its source and slot
    whatever its saved level (`pob:Modules/CalcSetup.lua#"-- Keep the user's group, including its settings"`); it makes a
    plain group whose first gem is the granted skill, at the grant's level, that skill's group, with its supports; and it
    sets aside a group whose grant is gone, supports and settings included, in its skill set
    (`pob:Modules/CalcSetup.lua#cacheGrantedSkillGroupState`, saved as `<Skill removed="true">`), restoring it when the
    grant returns. Nothing is dropped, so D-398's warning and `droppedSupports` are retired with this entry
    (`tests/integration/grantedGroupSupports.test.ts` shows PoB keeping them). The compiler now writes a plan's copy of
    a granted skill so PoB makes it that skill's group, with its supports (`pob-api/API/Compile.lua`'s plan_group).

- **PG-71, socketed supports are counted across both weapon sets.** bug, confirmed in code and in game (the user's
  test on Gem Studded, 2026-10-19).
  - **Where:** `pob:Modules/CalcSetup.lua#"-- This needs to be done"`[:2692-2696], PoB's own comment: "Currently PoB2 doesn't associate weapon skill
    supports with the actual weapon sets so it ends up counting all support gems when it should only take into
    account the active weapon set". The loop after it (`pob:Modules/CalcSetup.lua#"local slotSupportGemSocketsCount"`[:2697-2722]) counts every enabled group's supports by
    colour, whichever weapon set its slot is in, into the `RedSupportGems`, `GreenSupportGems` and
    `BlueSupportGems` multipliers (`pob:Modules/CalcSetup.lua#"env.modDB.multipliers.RedSupportGems ="`[:2723-2725]).
  - **Effect:** the game counts only the active weapon set's socketed supports (the user checked Gem Studded's
    "most numerous colour" on their Gemling), so PoB overstates Gem Studded, and any modifier that counts socketed
    supports, on a build with a skill in weapon set 2.
  - **Seen in:** the weapon-set review (work-log 2026-10-19). The [hotg] study's "Gem Studded counts every set's
    supports" predates the game's 0.5.5 fix to the inactive set.
  - **Workaround:** hand calc the active set's support count, and type the difference in as a custom mod.
- **PG-72, Avatar of Fire drops gained cold and lightning.** closed: PoB matches the game (the user's ruling,
  2026-10-23, amendment 9 §24.1).
  - **Where:** the keystone's "Deal no Non-Fire Damage" sets `DealNoPhysical`, `DealNoLightning`, `DealNoCold` and
    `DealNoChaos` (`pob:Modules/ModParser.lua#"["deal no non%-fire damage""`[:2471]); `canDeal` reads them (`pob:Modules/CalcOffence.lua#"local canDeal = { }"`[:2592-2595]), and a
    hit sums only the types it can deal, after conversion and gain (`pob:Modules/CalcOffence.lua#"if skillFlags.hit and canDeal[damageType"`[:4388]). So cold or lightning gained as extra is
    lost, while flat cold or lightning converted to fire stays.
  - **The question:** at the open-clear run's verification gate (2026-10-19) the user ruled that gained cold and
    lightning convert to fire before the keystone applies, and build r1-b-3 carried that as custom modifiers. The
    user withdrew the ruling on 2026-10-23 ("after doing more research that turns out not to be the case"), and the
    creator's video agrees with PoB (`studies/2026-10-23-spud-warcryer-comparison.md` §5). The library's damage-order
    rule records it (`references/patterns.md`, How to read an entry).
  - **Workaround:** none needed; a build under Avatar of Fire rolls gained fire, not gained cold or lightning.
- **PG-74, an item's granted skill takes the supports of every group in its slot.** closed: retired by PoB v0.24.0
  (the v0.24.0 upgrade, U-9, 2026-12-13; the user's answer to the triage's §3 item 10).
  - **Was:** on v0.23.1 PoB gave an item-granted group (one with a `source`) every support filed under its slot, from
    every other group socketed there ("if skill granted by unique item, go through all support groups in slot"), while a
    plain group's own supports stayed its own. In the game a skill gem's supports support it alone, so a group socketed
    in a weapon slot overstated that weapon's granted skill: WU-102's probe, a Hardwood Spear beside a group of Rapid
    Assault and Brutality I in `Weapon 1`, raised Spear Throw's TotalDPS from 2.66 to 3.15 (amendment 9 §24.2, WU-102's
    fix round, 2026-10-23). The compiler put a group on a weapon set in that set's slot whose item granted no skill
    (`groupWeaponSlot`), and V1's `weapon-skill-supports` named the overstated skill when both of the set's slots held a
    granting item.
  - **Why it's retired:** v0.24.0 removed that loop, so a granted skill takes only its own group's supports, besides a
    cross-linked slot's (`pob:Modules/CalcSetup.lua#"-- then add supports from crossLinked socketGroups"`). The same
    release ties a group to a weapon set by the group's own set setting, not its slot (its `set1`/`set2`, and since
    v0.25.0 `set3`: `pob:Classes/SkillsTab.lua#SkillsTabClass:GetSocketGroupWeaponSet`), and moves the supports of a plain group socketed
    in a granting item's slot into that item's granted group, clearing the slot
    (`pob:Modules/CalcSetup.lua#migrateLegacySlotSupports`). So the compiler sockets a plan group in no slot, and the slot
    pick and `weapon-skill-supports` are gone with this entry. A group's curses then take no slot weight in PoB's curse
    priority (`pob:Modules/CalcPerform.lua#"local slotPriority ="`), as a group on both sets never did.

## Gaps: triggers and engines (the build's damage engine is invisible)

- **PG-9, seven energy-based meta gems aren't modelled.** gap, confirmed; narrowed by PoB v0.25.0 (the v0.25.0
  upgrade, U-9, 2026-12-14).
  - **Where:** since v0.25.0 PoB rates the skills socketed in a meta gem by the gem's Energy when its hidden support is a
    key of `pob:Modules/CalcTriggers.lua#"local metaGemConfigs = {"`[:391-420]: Cast on Critical, Fire Spell on Hit, Thundergod's Wrath, Cast on
    Elemental Ailment, Elemental Invocation, Cast on Block, Curse on Block, Cast on Dodge and Cast on Charm Use, the
    Energy of a hit scaled by the enemy's Power (the config `monsterPower`, 20 by default). Any other meta gem's skills
    it calculates as self-cast, "<name> is not supported yet" (`pob:Modules/CalcTriggers.lua#calcs.triggers`). Before v0.25.0 nothing
    in `Modules/` modelled Energy: the only trigger config, "cast on critical strike", was a PoE1 leftover.
  - **Affects:** Cast on Minion Death, Cast on Melee Kill, Cast on Melee Stun, Spellslinger, Barrier Invocation,
    Reaper's Invocation and Feral Invocation, which `check_model_coverage` flags `energy not modelled`.
  - **Ours, not PoB's:** the boss measure lists a triggered entry apart and doesn't sum it, whatever rate PoB gives it
    (D-447; the user's option (a) for the triage's G-9): taking PoB's Energy rate into the boss figure is a design
    question for an amendment.
  - **Seen in:** Oracle Entangle, Widowhail Spark, Earthshatter, Bone Cage, The Eraser; the Plant Oracle and the
    Storm Wave Invoker (Cast on Critical), the Glacial Lance Ritualist (Cast on Charm Use).
- **PG-10, the Concussive Runes shockwave doesn't exist in PoB.** gap, confirmed.
  - **Where:** `pob:Data/Gems.lua#"additionalGrantedEffectId1 = "ConcussiveRunesPlayer""`[:21762] grants `ConcussiveRunesPlayer`, which has no `skills[...]` entry.
    `support_trigger_pummel_on_heavy_stun` is unmapped.
  - **Seen in:** Flicker Monk, Ancestral Cry Titan.
- **PG-11, Archon of Undeath isn't modelled.** gap, confirmed.
  - **Where:** absent from `Modules/`. Its proc line (`pob:Data/ModCache.lua#"c["15% chance to gain Archon"`[:2546]) and Dominion's no-recovery line
    (`pob:Data/ModCache.lua#"c["Archon Buffs have"`[:6527]) are unparsed.
  - **Seen in:** Supporting Fire, Varashta.
  - **Workaround:** Count (about 2.5 for a command limited by its cooldown).
- **PG-12, crossbow reload triggers.** gap, confirmed.
  - **Where:**
    - Double Vision's "When you reload, triggers Gemini Surge…" is unparsed (`pob:Data/ModCache.lua#"c["When you Reload, triggers Gemini Surge to alternately"]"`[:10405]; re-read on v0.26.0, its wording
      "When you Reload").
    - Double Barrel III's `crossbow_reload_on_heavy_stun` is unmapped.
  - **Seen in:** Crossbow Titan; the Run n Gun Witchhunter's reload items (Ratha's Assault, Arjun's Medal).
  - **Workaround:** hand calc: surge hit × bolts per second.
- **PG-13, Ancestral Cry's Volcanic Steps rate.** gap, confirmed.
  - **Where:** `ancestral_cry_triggers_shockwave_every_X_units_travelled` is unmapped
    (`pob:Data/Skills/act_str.lua#"{ "ancestral_cry_triggers_shockwave_every_X_units_travelled""`[:103]).
  - **Workaround:** Count = movement speed ÷ 12.
- **PG-14, Trickster's Shard mimics.** gap, confirmed.
  - **Where:** `skill_used_by_fractured_mimic_spell_damage_+%_final` and
    `support_tricksters_shard_maximum_active_mimics` are unmapped (`pob:Data/Skills/other.lua#"{ "skill_used_by_fractured_mimic_spell_damage_+%_final""`[:19378], `pob:Data/Skills/other.lua#"{ "support_tricksters_shard_maximum_active_mimics""`[:19452]).
  - **Workaround:** Count.
- **PG-15, Now and Again's repeat chance.** gap, confirmed.
  - **Where:** "Repeatable Spells have 20% chance to Repeat" is unparsed (`pob:Data/ModCache.lua#"c["Repeatable Spells have 20%"`[:9764]; re-read on v0.26.0: 1_0's node reads "Repeat an
    additional time", still unparsed).
  - **Workaround:** Count ×1.2.
- **PG-16, the Primal Bounty chain.** gap, confirmed.
  - **Where:**
    - `multishot_empowered_projectile_speed_+%` is unmapped;
    - the extra-projectile count isn't in the data;
    - The Mhacha's Gift is unparsed (`pob:Data/ModCache.lua#"c["Dodging can expend up to 3 Owl Feathers, granting Primal Bounty 100% more Empowerment effect per additional Feather expended Gain"`[:7284]; re-read
      on v0.26.0: 1_0's node expends up to 3 Feathers, 0_5's 2, both unparsed).
  - **Seen in:** Twister Spirit Walker.
- **PG-17, Midnight Zenith's petals and crystals.** gap, confirmed in code (M-34: the stats of Eventide's granted skill,
  `MidnightStarPlayer`, for petals and crystals have no map).
  - **Effect:** nothing models petal gain or crystal creation, and the shatter bonus has no number.
  - **Seen in:** Eventide Petals.
  - **Workaround:** Count = crystals shattered per second.
- **PG-18, Accelerated Growth's Overgrown explosion.** gap, confirmed in code (M-34: its trigger stats have no map).
  - **Seen in:** Oracle Entangle.
- **PG-19, Melting Maelstrom's mana nova.** gap, confirmed.
  - **Where:** "Every 3 seconds during Effect, deal 100% of Mana spent…" is unparsed (`pob:Data/ModCache.lua#"c["Every 3 seconds during Effect, deal 100% of Mana spent in those seconds as Chaos Damage to Enemies within 3 metres""`[:7488]).
  - **Seen in:** Maelstrom Shaman.
- **PG-20, Corpsewade's movement trigger.** gap, re-read on v0.26.0 (M-34, code): narrowed, the rate is still missing.
  - **Where:** since v0.25.0 at the latest PoB parses the boots' line
    (`pob:Data/ModCache.lua#"c["Trigger Decompose every 1.2 metres travelled"]"`[:10248]) and swaps in Corpsewade's own
    Decompose, typed Triggered and InbuiltTrigger
    (`pob:Data/Skills/act_int.lua#"skills["CorpsewadeCorpseCloudPlayer"] = {"`[:5208]), so it is no longer a self-cast. Its rate stat,
    `trigger_on_X_units_travelled`, has no map, so nothing gives it a use rate from movement.
  - **Effect:** on 0.5 PoB treated Decompose as a self-cast; now its rate isn't modelled.
  - **Seen in:** Maelstrom Shaman.
- **PG-21, copies and spreads.** gap, confirmed in code (M-34: Tornado Shot's copy stats and Contagion's spread stats
  have no map).
  - **Effect:** Tornado Shot's copies count as zero. Contagion's spread isn't modelled.
  - **Seen in:** Stormcaller, The Eraser.

## Gaps: damage and defence stats

- **PG-22, Verglas.** gap, confirmed.
  - **Where:** `support_crystalshatter_buff_damage_%_gained_as_extra_cold_per_2000_crystal_life` is unmapped
    (`pob:Data/Skills/sup_int.lua#"{ "support_crystalshatter_buff_damage_%_gained_as_extra_cold_per_2000_crystal_life""`[:8793]).
  - **Seen in:** Earthshatter, Stormcaller.
  - **Workaround:** custom mod "X% of Damage as Extra Cold" with X = crystal life ÷ 2000.
- **PG-23, Earthshatter's more damage per spike.** gap, confirmed.
  - **Where:** `earthshatter_damage_+%_final_per_spike` is unmapped (`pob:Data/Skills/act_str.lua#"{ "earthshatter_damage_+%_final_per_spike""`[:4309]).
- **PG-24, aftershock chance is mapped but never read.** gap, confirmed.
  - **Where:** `AftershockChance` (`pob:Data/SkillStatMap.lua#"mod("AftershockChance""`[:2875]) appears nowhere in `Modules/`.
  - **Workaround:** Count.
- **PG-25, Kelari's Deception's per-use ramp.** gap, confirmed.
  - **Where:** `djinn_damage_+%_final_per_teleport_in_sequence` is unmapped (`pob:Data/Skills/minion.lua#skills.ExplosiveTeleportSandDjinn.statSets.1.constantStats>"{ "djinn_damage_+%_final_per_teleport_in_sequence""`[:2814]).
  - **Workaround:** custom "more" at the expected step.
- **PG-26, Enervating Nova's edge-distance bonus.** gap, confirmed.
  - **Where:** `new_shock_nova_distance_based_damage_+%_final` is unmapped.
- **PG-27, Selfless Remnants and The Hollow Mask relay remnants to allies.** gap, narrowed by PoB v0.25.0 at the latest
  (M-34, read in code): the support is modelled, The Hollow Mask isn't.
  - **Where:** Selfless Remnants' `remnants_affect_allies_in_presence_instead` (`pob:Data/Skills/sup_str.lua#""remnants_affect_allies_in_presence_instead""`[:6962]) now maps to
    `RemnantsAffectAllies` (`pob:Data/SkillStatMap.lua#"flag("RemnantsAffectAllies")"`[:3302]), which PoB's remnant
    effects read (`pob:Modules/CalcPerform.lua#"local affectsAllies = skillModList:Flag(skillCfg, "RemnantsAffectAllies")"`[:102]). The
    Hollow Mask line, "as well as you", is still unparsed (`pob:Data/ModCache.lua#"c["Remnants you create affect Allies in your Presence as well as you when collected""`[:9722]).
  - **Workaround:** the custom mod "Allies in your Presence Gain N% of Damage as Extra Chaos Damage"
    (`pob:Data/ModCache.lua#"c["Allies in your Presence Gain 15%"`[:6418]), with Count = the number of minions.
- **PG-28, Scouring Flame's support stat.** closed: fixed by PoB v0.25.0 at the latest (M-34, read in v0.25.0's and
  v0.26.0's code).
  - **Was:** the support's ignite stat had no map, so the ignite read about 2.25× low (The Eraser).
  - **Why it's closed:** `support_scouring_flame_ignite_effect_+%_final` maps to `AilmentMagnitude` MORE for ignites in
    the skill's own map (`pob:Data/Skills/other.lua#skills.SupportScouringFlamePlayer.statSets.1.statMap`[:15807]); only an
    art-variation stat has none.
- **PG-29, Stormcaller's arrow count and Barrage's charge retention.** gap, partly confirmed (M-34: Barrage's
  `charge_skip_consume_chance_%` has no map; Stormcaller's arrow stat wasn't found by name).
  - **Effect:** neither multiplies DPS.
- **PG-30, Arctic Armour's armour per stage.** gap, confirmed.
  - **Where:** `arctic_armour_armour_granted_+%_per_stage` is unmapped (`pob:Data/Skills/act_int.lua#"{ "arctic_armour_armour_granted_+%_per_stage""`[:300]).
  - **Effect:** armour is under-reported, and so is anything scaled from it (Refraction III's exposure).
- **PG-31, Gemling quality effects.** gap, confirmed earlier.
  - **Where:** 47 of the 244 `altQualityStats` were unmapped on v0.23.1, including Hammer of the Gods' Glory stat
    (`chance_to_not_consume_glory_%`). Recounted in M-34: 93 of 332 on v0.26.0 (54 of 268 on v0.25.0), the Glory stat
    still among them.

## Gaps: conditions, states and item lines

- **PG-32, "Your Hits are Crushing Blows" (Titan's Crushing Impacts).** gap, confirmed (`pob:Data/ModCache.lua#"c["Your Hits are Crushing"`[:10640]).
  - **Workaround:** config "Is the enemy Heavy Stunned?".
- **PG-33, chill-shatter** (Polcirkeln, Loreweave). gap, confirmed (`pob:Data/ModCache.lua#"c["Enemies Chilled by your Hits can be Shattered as though Frozen""`[:7333]). Seen in the Shaman Bear
  (the Mobalytics review).
- **PG-34, Spirit of the Wolf** (Rite of Passage). gap, confirmed (`pob:Data/ModCache.lua#"c["Possessed by Spirit Of The Wolf for 20 seconds"`[:9356]).
- **PG-35, The Taming's multiple ground surfaces.** gap, confirmed; re-read on v0.26.0. Since 1.0 The Taming no longer
  counts a Wind Skill as boosted by all three grounds; it has "Wind Skills which can be boosted by Elemental Ground
  Surfaces have:" a 25–50% chance for each of Ignited, Shocked and Chilled Ground (Content Update 1.0.0,
  https://pathofexile2.com/community/post/683, "Rebalanced Unique item: The Taming"). Its lines are unparsed
  (`pob:Data/ModCache.lua#"c["Wind Skills which can be boosted by Elemental Ground Surfaces have: 38% chance"`[:10431]).
  - **Workaround:** hand calc: a ground box ticked boosts every use, so weigh the boosted and unboosted figures by the
    item's chance.
- **PG-36, Way of the Stonefist's glove transform.** gap, confirmed (`pob:Data/ModCache.lua#"c["Gloves you equip have their Base Type transformed to Fists of Stone while equipped, and""`[:8085]).
  - **Workaround:** type the transformed mods.
- **PG-37, other unparsed lines:**
  - Thaumaturgical Dynamism (`pob:Data/ModCache.lua#"c["Grants Thaumaturgical"`[:8414]);
  - Magnum Opus's charm effect per empty slot (`pob:Data/ModCache.lua#"c["Charms applied to you have 100%"`[:6944]);
  - Eventide's crystal life per cold resistance (`pob:Data/ModCache.lua#"c["Ice Crystals have 3% reduced"`[:8554]);
  - Puppet Master stacks (`pob:Data/ModCache.lua#"c["15% Surpassing Chance to gain a Puppet Master"`[:2526], empty parse).

  All gaps, confirmed.

  Reported by the Mobalytics review's coverage checks (2026-10-18), confirmed in `Data/ModCache.lua` in M-34 on
  v0.26.0: The Natural Order's four lines, unparsed (the Beast Master); Trampletoe's overkill splash, partly parsed and
  so dropped (the Autobomber); Mind Phylacteries, unparsed on both trees (20% on 1_0, 25% on 0_5; the Glacial Lance
  Ritualist).
- **PG-38, Empowering Remnants.** gap, confirmed (`pob:Data/ModCache.lua#"c["15% chance for Remnants"`[:2531]): parsed with text left over, so it isn't
  applied (`pob:Classes/Item.lua#"if not modLine.extra and"`[:2945]).
- **PG-39, more unparsed item lines.** gap, reported in the first study; confirmed in `Data/ModCache.lua` in M-34 on
  v0.26.0:
  - Cadiro's Gambit's arrow line, unparsed;
  - Opportunity's lines, unparsed;
  - Everlasting Glory's "Skills have a 15% chance to not consume Glory", parsed to nothing with text left over;
  - Fury of the King's Glory line ("Skills which require Glory generate…"), unparsed.
- **PG-40, a minion's command is never checked against the passive that grants it.** gap (optimistic),
  confirmed (`studies/2026-10-16-minion-skill-spike.md`, A4).
  - **Where:** a passive's "Grants Skill: <command>" line parses to nothing (`pob:Data/ModCache.lua#"c["Grants Skill: Kelari's Deception""`[:8221] Kelari's
    Deception, `pob:Data/ModCache.lua#"c["Grants Skill: Navira's Fracturing""`[:8367] Navira's Fracturing; `{nil,nil}`), because `grantedExtraSkill`
    (`pob:Modules/ModParser.lua#grantedExtraSkill`[:2225-2232]) finds no gem of that name. The command comes from the djinn's skill list
    instead, which `calcs.createMinionSkills` builds from the minion's static data whatever the tree holds
    (`pob:Modules/CalcActiveSkill.lua#calcs.createMinionSkills`[:1167-1185]).
  - **Effect:** PoB computes the command with or without its passive: Navira's Fracturing measured 1,027 DPS with
    node 10561 unallocated. The unparsed line loses nothing, so it isn't a modelling gap.
  - **Seen in:** Varashta.
  - **Workaround:** none for the numbers; V1's `not-granted` reports a stage that uses the command without its
    passive (D-380).
- **PG-52, At your Command adds nothing.** gap (pessimistic), confirmed in code (the Varashta run, 2026-10-17).
  - **Where:** the Disciple of Varashta notable's line, "Minions deal 10% increased Damage with Command Skills for
    each different type of Persistent Minion in your Presence", parses to a minion modifier whose multiplier
    `PersistentMinionTypes` has no `actor = "parent"` (`pob:Data/ModCache.lua#"c["Minions deal 10% increased Damage with"`[:9003]). PoB sets that multiplier only on
    the player's mod list (`pob:Modules/CalcPerform.lua#"if activeSkill.activeEffect.grantedEffect and activeSkill.skillTypes[SkillType.Minion"`[:1607-1611]), so on the minion it is 0. Muster reads its
    own count, since v0.26.0 the undead types' (`PersistentUndeadMinionTypes`, PG-3), with `actor = "parent"` and gets it
    (`pob:Data/Skills/sup_int.lua#"actor = "parent", var = "PersistentUndeadMinionTypes""`[:7350]). Re-read on v0.26.0: unchanged.
  - **Effect:** PoB measures a command skill without the bonus, 10% per persistent minion type.
  - **Seen in:** Varashta: Navira's Fracturing with Skeletal Warrior, Skeletal Arsonist and Navira.
  - **Workaround:** a `config.customMods` stand-in for the bonus at the stage's type count, with its reason
    (D-293), as the run's plan did.
- **PG-53, Muster counts minions that don't revive.** closed: retired by the game's 1.0 Muster rework and PoB v0.26.0
  (the v0.26.0 upgrade, U-16, 2026-12-16). Was: gap (optimistic), confirmed in code (the Varashta run, 2026-10-17).
  - **Was:** Muster said "more Damage the more different kinds of Reviving Minions you have summoned", but PoB's
    count took every active skill with the Minion and Persistent skill types, Navira, the Last Mirage, which can't be
    damaged, and Cast on Minion Death, a meta skill typed Minion and Persistent, among them. Muster's more multiplier
    ran one or two types high.
  - **Why it's retired:** since 1.0 Muster supports undead minions and counts "each different type of Undead Reviving
    Minion" (Content Update 1.0.0, https://pathofexile2.com/community/post/683), and v0.26.0 gives it that count: its
    supported skills must be typed undead (`pob:Data/Skills/sup_int.lua#skills.SupportMusterPlayer.requireSkillTypes`[:7336]), and it reads
    `PersistentUndeadMinionTypes`, which counts only a persistent minion skill typed `CreatesUndeadMinion` (PG-3).
    Neither Navira (`pob:Data/Skills/other.lua#skills.SummonWaterDjinnPlayer.skillTypes`[:12400]) nor Cast on Minion Death
    (`pob:Data/Skills/act_int.lua#skills.MetaCastOnMinionDeathPlayer.skillTypes`[:2771]) is.
  - **What stays (a note):** both still count in `PersistentMinionTypes`, which only the "for each different type of
    Persistent Minion in your Presence" lines read (At your Command, PG-52). Navira is a persistent minion; Cast on
    Minion Death isn't, so a stand-in for PG-52 at PoB's count runs one type high with it.
- **PG-55, a "Runic Ward:" line isn't read, so the item's text doesn't read back the same.** closed: retired by PoB
  v0.24.0 (the v0.24.0 upgrade, U-18, 2026-12-14). Was: bug, confirmed in code and on the probe (the M-19 fix batch,
  2026-10-18; D-399).
  - **Was:** PoB 0.23's item reader took a "Ward:" line but not "Runic Ward:". On a Runeforged rare whose "Runic
    Ward:" line sits before a socketed rune, PoB's own save re-parses the item
    (`pob:Classes/ItemsTab.lua#ItemsTabClass:Save>"item:BuildAndParseRaw("`[:1376] through `BuildAndParseRaw`, `pob:Classes/Item.lua#ItemClass:BuildAndParseRaw`[:2297]) into text that read back
    with one more socket and one more rune, and the item's Runic Ward wasn't counted. In PoB every save added a socket
    and a rune's bonuses, and each parse was slower than the last; before D-399 our session's snapshot after each change
    did the same, so a heavy build's changes took minutes and its figures drifted. Seen in the Varashta comparison
    (Navira's PoB holds such an item; its figures measured after changes may hold extra rune bonuses, the comparison's
    §8).
  - **Why it's retired:** v0.24.0 reads both lines (`pob:Classes/Item.lua#"or specName == "Runic Ward" then"`[:910]).
    Probed in U-18 with PoB's own load and save, without the bridge (`scripts/pin-compat.lua`'s re-save), three times
    over `tests/fixtures/builds/runic-ward-gloves.xml`: on v0.24.0 the gloves read back the same each time ("Runic Ward:
    52", "Sockets: S", one Greater Storm Rune) and the saved build's Ward is 52; on v0.23.1 the same probe wrote a
    "Ward: 52" line beside the item's old text and one more socket and rune per save (S, S S, S S S), with no Ward stat.
    D-399's export, which leaves the re-parse out, stays: it is the save's text without a release's reading of it.
- **PG-56, PoB has no rare monster modifiers, and no way to give a companion one.** gap, confirmed in code
  (amendment 8, D-402, 2026-10-18).
  - **Where:** a companion is only a monster id in the build's beast library: `<BeastCompanion id="…">`, read and
    written by `pob:Modules/Build.lua#"elseif child.elem == "BeastCompanion""`[:1162-1164] and `pob:Modules/Build.lua#"for _, id in ipairs(self.beastList"`[:1202-1203]. A Companion skill takes its minion list from that
    library (`pob:Modules/CalcActiveSkill.lua#"elseif activeGrantedEffect.minionList and activeGrantedEffect.name:match("`[:958-959]), and the minion's figures come from its monster's entry in
    `Data/Spectres.lua` (611 monsters on v0.26.0, 619 on v0.23.1; the first at `pob:Data/Spectres.lua#"minions["Metadata/Monsters/LeagueAbyss/Lightless/Cocoon3Spectre""`[:11-56]): life, resistances, `companionReservation`, its skills
    and its own base `modList`, with no field for a rare modifier. Nothing in the pin's `Data/` lists rare monster
    modifiers. The character import matches a "Companion:" gem to a monster by name and reservation only
    (`pob:Classes/ImportTab.lua#"if typeLine:sub(1, 10"`[:1249-1267]).
  - **Effect:** a tamed beast keeps up to four of its monster modifiers (the Tame Beast gem's text), and none of them
    reaches PoB: neither a stat such as Hasted's speed nor a ground such as Trail of Ice's Chilled Ground.
  - **Seen in:** Varashta: Navira's guide tames a beast with Frozen Ground Trail for the Chilled Ground that Navira's
    Fracturing consumes; its PoB has no beast.
  - **Workaround:** each modifier's row in `data/monsters/monster-mods.md` says how a plan models it: `stats` as
    custom modifiers, `condition` as a config entry, `none` stated on the card (D-402).
- **PG-73, a unique tame's tablet modifier has no line in the pin.** gap, confirmed in code (amendment 9, D-428).
  - **Where:** a tablet can give unique monsters an extra rare modifier: "Unique Monsters have # additional Rare
    Modifier", stat `map_unique_monster_num_additional_modifiers`. The pin holds it only as text: its stat
    description (`pob:Data/StatDescriptions/stat_descriptions.lua#"text="Unique Monsters have {0} additional Rare Modifier""`[:203927-203940]), the trade site's stat list
    (`pob:Data/TradeSiteStats.lua#"["id"] = "explicit.stat_3371085671""`[:18032-18033], `pob:Data/TradeSiteStats.lua#"["id"] = "enchant.stat_3371085671""`[:37556-37557]) and a scalability entry (`pob:Data/ModScalability.lua#"["Unique Monsters have # additional Rare Modifier""`[:14831-14832]). No
    modifier, base or unique in the pin's `Data/` grants it (it holds no tablet item: its other "tablet" lines are
    stat texts, such as "Tablets found in Area"), and nothing under `Modules/` or `Classes/` reads the stat. A
    companion's figures come only from its species' entry in `Data/Spectres.lua` (Mighty Silverfist at `pob:Data/Spectres.lua#"name = "Mighty Silverfist""`[:23705];
    PG-56).
  - **Effect:** the Beast Master guide tames Mighty Silverfist, a unique ape, carrying a tablet's extra modifier,
    Extra Crits (300% increased Critical Hit Chance) first, then Enraged or an Extra-x Damage; none of it reaches
    PoB, whose figure for the beast lacks the modifier.
  - **Seen in:** the Beast Master (`studies/2026-10-18-mob-captainlance9-beast-master.md` §4, §8, §9).
  - **Workaround:** as PG-56's: name the modifier's row of `data/monsters/monster-mods.md` in the plan's
    `companion.mods` (Extra Crits is a `stats` row, written as a custom modifier) and say on the card that a tablet
    supplies it (untested on a unique species).

## Found in the Mobalytics review (2026-10-18)

The review's 17 studies (`studies/2026-10-18-mob-*.md`, each one's §9) ran `check_model_coverage` on the lines
their builds rely on; the user approved logging these on 2026-10-19. "Reported (coverage)" means coverage called
the line unmapped or "possibly unmodelled" and no one has read the code; three entries were checked in code.

- **PG-57, Herald of Ice's shatter explosion.** gap, confirmed in code.
  - **Where:** the gem's `display_herald_of_ice_behaviour` maps to `Condition:EnemiesExplode`
    (`pob:Data/Skills/act_int.lua#"flag("Condition:EnemiesExplode""`[:12350]), which no file under `Modules/` or `Classes/` reads.
  - **Effect:** the explosion, how most of the review's attack builds clear, adds nothing to PoB's figures.
  - **Seen in:** the Shaman Bear, the Wolfman Oracle, the Glacial Lance Ritualist.
  - **Workaround:** hand calc.
- **PG-58, Lunar Blessing's damage gained as cold and its per-Rage duration.** gap, confirmed in code (M-34: the stats
  have no map).
  - **Effect:** the wolf build's biggest damage buff, 59% of damage as extra cold, may be missing from PoB's figure.
  - **Seen in:** the Wolfman Oracle.
  - **Workaround:** a custom mod for the gain (untested).
- **PG-59, Bhatair's Vengeance's buff.** gap, confirmed in code (M-34: the buff's stats have no map).
  - **Seen in:** the Shaman Bear.
  - **Workaround:** a custom mod, 1% extra cold per 2 Rage (the study's stand-in, untested).
- **PG-60, Shield Wall's detonation.** half, confirmed in code (M-34: the detonation's and the limit's stats have no
  map).
  - **Effect:** Shield Wall's 100% more when your skill shatters it, the 80% less when enemies break it within 0.5 s,
    and the wall limit are possibly unmodelled. Ahn's Citadel's fissure and Kaom's Madness's 3 extra fissures are
    too, while Kaom's penalties parse, so PoB charges the cost without the gain (PG-5).
  - **Seen in:** the Shield Wall Smith.
- **PG-61, Contagion's ramp,** 100% more per spread, up to 300%. gap, confirmed in code (M-34: the ramp's stat has no
  map). PG-21 is the spread.
  - **Seen in:** the ED Contagion Lich.
- **PG-62, Eldritch Empowerment.** half, re-read on v0.26.0 (M-34, code): still half.
  - **Effect:** the 30% more parses (on 1_0 to an Eldritch Empowerment flag, gated by the config "Are you
    Sacrificing?", `pob:Modules/ConfigOptions.lua#"{ var = "eldritchEmpowermentSacrifice""`[:234]); the sacrifice line
    parses only in part and the recharge line not at all, so PoB shows the damage without the energy shield drain.
  - **Seen in:** the ED Contagion Lich.
- **PG-63, plant Overgrowth.** gap, confirmed in code; re-read on v0.26.0 (M-34): 1.0 keys the plant bonuses to Wet,
  and they are still unmapped.
  - **Where:** on 0.5, "overgr" appeared in no file under `Modules/`, in `Data/SkillStatMap.lua` or in any skill's
    own `statMap`, only in gem descriptions. On v0.26.0 Thrashing Vines' `plant_skill_damage_+%_final_when_wet`
    (`pob:Data/Skills/act_str.lua#skills.ThrashingVinesPlayer.statSets.1>"{ "plant_skill_damage_+%_final_when_wet", 50 }"`[:19202]; Vine Arrow has it too) and Entangle's
    `entangle_vines_additional_number_of_vines_allowed_when_wet`
    (`pob:Data/Skills/act_str.lua#"{ "entangle_vines_additional_number_of_vines_allowed_when_wet""`[:4766]) have no map. Sigil of
    Power's per-stage damage parses; its stage gain doesn't (coverage).
  - **Effect:** Thrashing Vines' 50% more damage and area and Entangle's extra vines on Wet (on 0.5, Overgrown)
    plants are missing.
  - **Seen in:** the Plant Oracle.
  - **Workaround:** a custom mod for the more damage; config or a custom mod for Sigil of Power's stages.
- **PG-64, Toxic Growth's stored poison and Gas Arrow's cloud.** gap, confirmed in code (M-34: their stats have no
  map).
  - **Effect:** the poison the pustules store, and the cloud's limit and radius growth, are possibly unmodelled.
  - **Seen in:** the Poison Pathfinder.
- **PG-65, Herald of Plague's spread and Herald of Blood's explosion.** gap and bug, confirmed in code (2026-11-06,
  corrected: it said "possibly unmodelled"); the bug half fixed by PoB v0.25.0 at the latest (M-34, read in v0.25.0's
  and v0.26.0's code), the gaps stand.
  - **Fixed:** the explosion's `baseFlags` are now `nonWeaponAttack` and `area`
    (`pob:Data/Skills/act_str.lua#skills.HeraldOfBloodPlayer.statSets.2.baseFlags`[:7632-7635]), so the Attack and Area mod flags
    reach it. What follows is the entry as found on v0.23.1, its flags part now history.
  - **Where:** Herald of Plague's spread becomes `PoisonProlifRange` (`pob:Data/Skills/act_dex.lua#"mod("PoisonProlifRange""`[:3447]), which no file
    under `Modules/` or `Classes/` reads; its Hinder chance has no map. Herald of Blood's explosion is computed: it is
    the gem's second stat set, "Explosion", with its own base physical damage and a 1.5 m radius
    (`pob:Data/Skills/act_str.lua#skills.HeraldOfBloodPlayer.statSets.2>"label = "Explosion""`[:7628-7699]). Its `baseFlags` are empty (`pob:Data/Skills/act_str.lua#skills.HeraldOfBloodPlayer.statSets.2.baseFlags`[:7632]), where Herald of Ice's explosion has
    `attack` and `area` (`pob:Data/Skills/act_int.lua#skills.HeraldOfIcePlayer.statSets.2>"label = "Explosion""`[:12407-12412]), so PoB gives it neither the Attack nor the Area mod
    flag (`pob:Modules/CalcActiveSkill.lua#"statSets[activeEffect.statSetCalcs.index]"`[:179-180], `pob:Modules/CalcActiveSkill.lua#"if skillFlags.attack or skillFlags.nonWeaponAttack"`[:607-624]). Its share of the enemy's Blood Loss
    (`skill_herald_bleeding_enemies_explode_for_%_blood_loss_as_unscalable_physical_damage`, `pob:Data/Skills/act_str.lua#skills.HeraldOfBloodPlayer.statSets.2.stats>"skill_herald_bleeding_enemies_explode"`[:7644]) has no map.
  - **Effect:** the explosion reads its base hit only. Attack-only and area-damage modifiers miss it: "increased Area
    of Effect for Attacks", "increased Attack Area Damage", "increased Attack Damage" and "increased Area Damage". Plain
    area modifiers and supports such as Magnified Area reach it. The Blood Loss share, which grows with the bleeding
    the build stacks, is missing (PG-50). Herald of Plague's spread adds nothing.
  - **Seen in:** the Poison Pathfinder; issue #2573 for the explosion's area and damage.
  - **Workaround:** hand calc.
  - **Upstream:** issue #2573, the attack and area modifiers only; the explosion's flags were unchanged on `dev` on
    2026-11-06 and are fixed in v0.25.0's tree (the tracker not re-read: M-34 made no network request).
- **PG-66, Storm Lance's detonation.** gap, confirmed in code (M-34: the detonation's and the limit's stats have no
  map).
  - **Effect:** the 16-bolt detonation and both spear skills' limit of 3 are "possibly unmodelled; check config".
  - **Seen in:** the Lightning Spear Amazon.
- **PG-67, Elemental Surge and Predatory Instinct's reveal.** gap, reported (coverage); re-read on the 1_0 tree
  (M-34, `Data/ModCache.lua`): still a gap.
  - **Effect:** Elemental Surge's trigger is unparsed: on 1_0 its three lines, "When you Consume a Charge, Trigger
    Elemental Surge to gain 1 Fire Surge" and its Cold and Lightning twins (0_5: three Lightning Surges). Predatory
    Instinct's more damage parses (25% on 1_0, 50% on 0_5), but the reveal of an Open Weakness that it needs doesn't
    (`pob:Data/ModCache.lua#"c["Reveal Weaknesses against Rare and Unique enemies"]"`[:9773]).
  - **Seen in:** the Lightning Spear Amazon, the Glacial Lance Ritualist.
- **PG-68, totem count.** gap, confirmed in code (M-34).
  - **Effect:** Spell Totem's and Mortar Cannon's totem stats are unmapped. PoB's hit DPS counts one totem: only
    ailment stacks are multiplied by the active totem count (`DotCanStackAsTotems`), so a build with several totems
    up reads one totem's hits.
  - **Seen in:** the Arc Totems Gemling, the Ballista.
  - **Workaround:** Count = totems up at once.
- **PG-69, minion lines.** gap, confirmed in code (M-34: Raging Spirits' `skill_raging_spirits_max_per_action`,
  Sacrificial Lamb's and Wildshards II's stats have no map).
  - **Effect:** Raging Spirits' summons per cast and its two-per-cast cap, Minion Splash and Sacrificial Lamb (no
    stat map) aren't modelled; Wildshards II's extra projectiles are possibly unmodelled.
  - **Seen in:** both Minion Infernalists.
- **PG-70, "active in both weapon sets" is never read.** closed: fixed by PoB v0.25.0 at the latest (M-34, read in
  v0.25.0's and v0.26.0's code).
  - **Why it's closed:** the stat now maps to `reservesInAllWeaponSets`
    (`pob:Data/SkillStatMap.lua#"skill("reservesInAllWeaponSets", true)"`[:205]): such a skill reserves in whichever set is
    active (`pob:Modules/CalcDefence.lua#"local activeInWeaponSet = activeSkill.actor == actor or activeSkill.skillData.reservesInAllWeaponSets"`[:197]),
    and its group is put on both sets (`pob:Classes/SkillsTab.lua#"socketGroup.forcedBoth = true"`[:1504]); any other skill
    reserves only in its own set's calculation.
  - **Was, on v0.23.1:** `display_skill_reserves_in_all_weapon_sets` sits on four skills, Blink, Convalescence, Sacrifice and
    Eternal Rage (`pob:Data/Skills/act_int.lua#skills.BlinkReservationPlayer.statSets.1.stats>""display_skill_reserves_in_all_weapon_sets""`[:1257], `pob:Data/Skills/act_int.lua#skills.ConvalescencePlayer.statSets.1.stats>""display_skill_reserves_in_all_weapon_sets""`[:4147], `pob:Data/Skills/act_int.lua#skills.SacrificePlayer.statSets.1.stats>""display_skill_reserves_in_all_weapon_sets""`[:17846]; `pob:Data/Skills/act_str.lua#""display_skill_reserves_in_all_weapon_sets""`[:4902]), and no file
    under `Modules/` or `Classes/`, nor `Data/SkillStatMap.lua`, read it.
  - **Effect, then:** PoB couldn't tell a buff active in both sets from one on set 2 alone. The Wolfman guide says Savage Fury
    on set 2 alone reserves no Spirit; PoB presumably counts it (an inference).
  - **Seen in:** the Wolfman Oracle.

## Found in the boss studies (2026-10-25)

The two boss studies (`studies/2026-10-25-boss-damage.md` and `2026-10-25-boss-estimate.md`) measured 30 published
league starters against a Pinnacle boss and estimated what PoB misses. Amendment 11's boss estimate (§9b) corrects
these by hand. "Reported (study)" means a study agent found it while measuring and no one has read the code for it;
the meta gems' trigger rates are PG-9's, the dropped supports in a granted skill's group PG-54's, and Verglas PG-22's.

- **PG-75, rates PoB takes from attack or cast speed.** gap, reported (study); its cited code re-read unchanged on
  v0.26.0 (M-34).
  - **Effect:** Falling Thunder is rated at attack speed, not once per charge cycle; Perfect Strike by its release
    alone; Flicker Strike's chain ignores Excise's cooldown. A cooldown skill's `Speed` is its cooldown cap and its
    `Time` is `1 / Speed`, so neither is a use's time (`pob:Modules/CalcOffence.lua#"if globalOutput.Cooldown"`[:3174-3178], `pob:Modules/CalcOffence.lua#"skillModList:ReplaceMod("Multiplier:BoltsReloadedPastEightSeconds""`[:3215-3222]).
  - **Seen in:** the Hollowed One Amazon, Ronarray's Hollow Palm Monk, Alkaizer's melee Gemling, Facebreaker's
    Flicker Strike.
  - **Workaround:** the boss estimate's rotation share and burst-over-its-cycle corrections.
- **PG-76, procs per step, per metre or per hit.** gap, reported (study); re-read on v0.26.0 (M-34): the step and
  per-metre stats still have no map (PG-13, PG-20).
  - **Effect:** steps per metre walked (Ancestral Cry, Volcanic Steps, Stomping Ground), Forge Hammer's fissure procs
    (up to 5 a second), Walking Calamity's meteors (every 0.15 s) and bells struck by other skills (Tempest Bell,
    Hollow Focus) are rated at a hand-cast speed or not at all.
  - **Seen in:** Woolie's Firebringer, Balrog's Bear Smith, Ronarray's Rampage Bear, the Martial Artists.
  - **Workaround:** the boss estimate's procs correction.
- **PG-77, copies and hits PoB counts once.** gap, reported (study); re-read on v0.26.0 (M-34): hit DPS still counts
  one totem (PG-68).
  - **Effect:** PoB rates one of several totems, one grenade per throw, none of Cluster Grenade's mini grenades, one
    pillar per cast, one lodged spear and one projectile of a volley that all land on a boss.
  - **Seen in:** the Arc and Grim Pillars totem builds, both grenade builds, the LazyExile Amazon, Falling Thunder.
  - **Workaround:** a group's `count` for copies acting at once; the boss estimate's landing correction for hits.
- **PG-78, buffs with no stat map.** gap, reported (study); re-read on v0.26.0 (M-34, code): narrowed. Mana Tempest's
  gain as lightning is mapped since v0.25.0 at the latest
  (`pob:Data/SkillStatMap.lua#"["non_skill_base_all_damage_%_to_gain_as_lightning_with_spells_from_buff"]"`[:1280]); the
  rest still has no map. Elemental Armament III is now Elemental Confluence
  (`pob:Data/Skills/sup_str.lua#"skills["SupportElementalArmamentPlayerThree"] = {"`[:3198]).
  - **Effect (as found):** Elemental Armament III, Mana Tempest's gain as lightning, Rend's gain as lightning (disabling Rend
    changes nothing, a toggle probe), Walking Calamity's gain as fire, Ice-Tipped Arrows' physical-to-cold
    conversion and Verglas's gain per Frost Wall crystal's life (PG-22) add nothing; the Unbound and Empowered config
    options have no effect.
  - **Seen in:** Woolie's Wolfman, the totem builds, Alkaizer's Martial Artist, the Twister builds.
  - **Workaround:** the boss estimate's buff correction, from the buff's text.
- **PG-79, Bonestorm's spike count.** gap, confirmed in code (M-34: no config option sets the stage).
  - **Effect:** no config option sets `Multiplier:BonestormStage`, so its stage multiplier reads 0 and PoB rates one
    spike per 0.3 s minimum channel.
  - **Seen in:** DEADRABB1T's Plants Lich.
- **PG-80, ailments added or stored by another skill.** gap, confirmed in code (M-34: Oil Grenade's and Plague
  Bearer's stats have no map).
  - **Effect:** Oil Grenade's "adds 150% of this Attack's Fire Damage … to the Ignite" and Plague Bearer's stored
    poison add nothing; Decompose's share of a consumed corpse's life uses PoB's default monster, not the build's own
    corpses.
  - **Seen in:** Fubgun's Flameblast Oil Grenade, Skadoosh's Decompose Pathfinder.
- **PG-81, monster skills carry no cooldowns.** gap, reported (study); narrowed on v0.26.0 (M-34, data): 68 of the 260
  monster skills in `Data/Skills/spectre.lua` carry a cooldown, but Mighty Silverfist's (`EAAQuadrillaBoss…`,
  `pob:Data/Spectres.lua#"name = "Mighty Silverfist""`) have no entry in `Data/Skills/` at all.
  - **Effect:** a companion's slam or special may have no rate in PoB's data, so how often it fires is a judgment.
  - **Seen in:** CaptainLance9's Beast Master.
- **PG-82, figures our tools don't expose.** ours, reported (study).
  - **Effect:** `lua_get_stats` gives no ignite stack potential, maximum power or frenzy charges, ailment chance or
    a Frost Wall crystal's life, so a hand estimate derives them from game data.
  - **From the defence study (2026-10-26):** amendment 12 (D-460) adds to `lua_get_stats`' defence category the
    chances not to be hit and to take damage, evade by hit kind, deflection's effect, the hits to die, the stun
    threshold and self-stun chance, and a companion's life. Three defence figures PoB has no single output for stay
    unexposed: the damage-from-mana-first share, a barrier's size and the physical-taken-as table. The defence study
    estimated a barrier from the max hit its group adds.

## Found in the defence study (2026-10-26)

The defence study (`studies/2026-10-26-defence-layers.md`) took the toughness study's 30 published league starters
apart one defence layer at a time, and the sizing study (`studies/2026-10-26-sizing.md`) measured amendment 12's open
candidates on the same builds; amendment 12 logs what they found (D-462). The kinds and statuses are the studies'
candidate list's, except PG-91's and PG-100's, which amendment 12 sets (§17); every `file:line` below was checked
against the pin on 2026-10-28. "Reported (coverage)" means
`check_model_coverage` flagged the line; "video study" and "video frame" mean a study of a creator's video read the
code or showed the figure. PG-85 (plain block against spells) was dropped, since the user trusts PoB's block reading
(2026-10-26), and its number is skipped.

- **PG-83, Virtuous Barrier's motes aren't lost to hits.** gap, confirmed in code; re-read on v0.26.0 (M-34): still no
  config option for lost motes.
  - **Where:** PoB counts the buff's motes of each attribute from a base of 3, plus 1 for each socketed skill gem
    that requires the attribute (2 when it requires no other) (`pob:Modules/CalcSetup.lua#virtuousMoteSkillCount`[:1901], `pob:Modules/CalcSetup.lua#"if gemInstance.gemData and not virtuousMoteSkillCounted[gemInstance"`[:2359-2373]), into the
    multipliers its life, defence and regeneration lines read (`pob:Modules/CalcSetup.lua#"env.virtuousMoteSkillCount ="`[:2687-2690]). The skill loses a random mote whenever
    the character is hit (`pob:Data/Skills/other.lua#skills.VirtuousBarrierPlayer.description`[:19863]), and no config option sets how many are lost.
  - **Effect:** the buff reads at full motes.
  - **Seen in:** five Gemlings in the defence study, ×1.01–1.68 EHP (the animeprincess Twister ×1.68).
  - **Workaround:** treat the figure as an upper bound.
- **PG-84, Pyromantic Pact's mana replacement is unparsed.** gap, reported (coverage); changed by 1.0 (M-34, read on
  the 1_0 tree): still a gap, in another form.
  - **On 1_0:** the notable gives "Gain 5% of Damage as Extra Fire Damage" and "Grants Skill: Pyromantic Pact"
    (`pob:TreeData/1_0/tree.lua#nodes.34419.stats`[:89279-89282]), a skill (`pob:Data/Skills/other.lua#"skills["PyromanticPactPlayer"] = {"`[:32678])
    whose extra mana cost of maximum mana and extra fire damage per 100 current mana have no map. The mana-replacement
    lines below are 0_5's, still unparsed (no ModParser pattern).
  - **Effect:** the Infernalist notable's line replacing maximum mana with Infernal Flame, and its line that burns the
    character when the flame fills, read as nothing, so PoB keeps a mana pool the character doesn't have. Node power
    then offers Mind over Matter at +88.6% EHP a point, a false lead.
  - **Seen in:** Ignatius's Comet Infernalist.
  - **Workaround:** a custom line removing the mana, checked by coverage.
- **PG-86, curses ignore their monster-level cap.** gap, reported (video study; code grep).
  - **Where:** `skill_curses_cannot_apply_to_targets_above_level` is a per-level stat of the curse skills (Despair,
    Elemental Weakness, Enfeeble, Temporal Chains and Vulnerability among them), and no file under `Modules/` or
    `Classes/`, nor `Data/SkillStatMap.lua`, reads it. Elemental Weakness can't curse a monster above level 76 at gem
    level 16, or above 78 at 17, and has no cap from 18 (`pob:Data/Skills/act_int.lua#"[16] = { 8800, 28, -55, 76"`[:6272-6274]; re-read on
    v0.26.0, which lengthened the curse's duration and left the caps).
  - **Effect:** below gem level 18 a curse counts in PoB against a monster it can't curse in areas 79 and 82; below
    14, in area 69 too. The same cap, also unread, is on Frost Bomb's exposure (`pob:Data/Skills/act_int.lua#""frost_bomb_exposure_does_not_apply_to_enemies_of_level_higher_than_X""`[:9653]) and
    Thunderstorm's Wet (`pob:Data/Skills/act_str.lua#""thunderstorm_wet_debuff_cannot_apply_to_targets_above_level""`[:19600]), on the same schedule by gem level (the sizing study; Frost
    Bomb's reads 100 from 18, above any monster). Amendment 12's V1 check `curse-level-cap` (D-455) names such a gem
    on a schema-8 plan.
  - **Seen in:** none of the 30: the 10 that curse use gem levels 18–21 (the sizing study).
  - **Workaround:** gem level 18 or higher for areas 79 and 82.
- **PG-87, a gain keyed to one type reads it after gear conversions.** bug (possible), reported (video frame).
  - **Where:** a "gain as extra" from one damage type takes that type's damage left after its conversions to other
    types, plus what was converted into it (`pob:Modules/CalcOffence.lua#calcGainedDamage>"for _, otherType"`[:166-176]).
  - **Effect:** Tul's Stillness (cold damage gained as extra chaos, `pob:Data/Skills/sup_dex.lua#"{ "non_skill_base_cold_damage_%_to_gain_as_chaos""`[:5600]) under Original
    Sin (all elemental damage converted to chaos, `pob:Data/Uniques/ring.lua#"100% of Elemental Damage"`[:261]) reads 0 extra chaos.
  - **Workaround:** a custom line.
- **PG-88, a same-type conversion counts in the over-100% scaling.** bug (possible), reported (video frame). Rare.
  - **Where:** the sum that scales a damage type's conversions down when they pass 100% runs over every type, the
    type itself included, so a conversion to its own type counts in it (`pob:Modules/CalcOffence.lua#processDamageConversion>"for _, toType in"`[:79-106]).
- **PG-89, Yoke of Suffering counts Path of Exile 1 ailments.** bug, reported (code read in the video study); confirmed
  in code on v0.26.0 (M-34: the parser still lists eight conditions, Frozen, Chilled, Ignited, Shocked, Scorched,
  Brittle, Sapped and Electrocuted).
  - **Where:** the amulet's "increased Damage for each Elemental Ailment type among your Ailments" line
    (`pob:Data/Uniques/amulet.lua#"{variant:2}Enemies take"`[:308]) parses to one bonus per enemy condition, eight of them
    (`pob:Modules/ModParser.lua#"["enemies take (%d+)%% increased damage for each elemental"`[:3891-3900]), Path of Exile 1's Scorched, Brittle and Sapped among them, against the four
    elemental ailments of PoB's own list (`pob:Modules/Data.lua#data.elementalAilmentTypeList`[:421]: Ignite, Chill, Freeze, Shock).
  - **Workaround:** tick only the ailments the build applies.
- **PG-90, our enemies resist every element alike.** ours, confirmed.
  - **Where:** the map measure's enemy is PoB's "not a boss" (`data/enemies/map-monsters.json#pob-enemy-is-boss`),
    whose resistances PoB leaves at 0% (`pob:Modules/ConfigOptions.lua#"local defaultResist = """`[:2034-2038]); the boss measure sets only
    `enemyIsBoss` to `Pinnacle`, whose fire, cold and lightning resistances are all 50% (`pob:Modules/ConfigOptions.lua#"elseif val == "Pinnacle" then"`[:2103-2120]).
  - **Effect:** a line keyed to the enemy's lowest resistance (Sacred Flame's, `pob:Data/Uniques/sceptre.lua#"Enemies in your Presence"`[:112]) reads
    nothing, and penetration reads nothing on the map figure. Amendment 12's resisting figure (D-454) is its pair.
- **PG-91, the Arbiter verdict credits curses at map strength.** ours, closed (fixed by amendment 12 §4, D-449).
  - **Where:** the verdict read the stage's own max hits, measured against map monsters, where a curse counts at full
    effect; PoB halves a curse's effect on a Pinnacle boss (`pob:Modules/ConfigOptions.lua#"elseif val == "Pinnacle" then"`[:2103-2107]).
  - **Effect:** without Enfeeble the three casters' worst Arbiter ratios rise from 0.33, 0.39 and 0.41 to 0.50, 0.59
    and 0.60; at half strength, by the defence study's estimate, about 0.42, 0.49 and 0.52, so no verdict flips.
  - **Seen in:** the three Enfeeble casters: the Arc Gemling, the Grim Pillars Oracle, Ignatius's Stormweaver.
  - **Fixed:** since amendment 12 the verdict reads the max hits of the Pinnacle pass, curses at half effect (D-449).
- **PG-92, stun chance constants may be stale.** data, reported (video study); the cited constants re-read unchanged on
  v0.26.0 (M-34).
  - **Where:** PoB's chance to be stunned is 2 × the hit ÷ the stun threshold, dropped to 0 under 20%
    (`pob:Modules/Data.lua#"MinStunChanceNeeded ="`[:294-295], `pob:Modules/CalcDefence.lua#"local baseStunChance"`[:2809-2810]), while the player constants in the pin's game
    data, 44 and 15 (`pob:Data/Misc.lua#"["LightStunMinimumChancePlayer""`[:48-49]), suggest another scale and floor.
  - **Effect:** low priority: neither gate figure reads stun.
- **PG-93, Immaculate Adherence's Divinity lines are unparsed.** gap, reported (coverage); confirmed in
  `Data/ModCache.lua` on v0.26.0 (M-34).
  - **Effect:** the amulet's Divinity lines read as nothing; its damage-from-mana-first line is read.
- **PG-94, common defence lines PoB doesn't parse.** gap, reported (coverage across the 30 builds); Nascent Hope's,
  Lavianga's and Olroth's lines confirmed unparsed in `Data/ModCache.lua` (M-34, v0.26.0).
  - **Effect:** each build has 2 to 23 defence lines PoB doesn't fully parse (median 9.5). The commonest, by the
    builds that carry them: Nascent Hope's recharge on use (13), Ghost Dance's two lines (12), Lavianga's Spirits'
    constant effect (12), reduced slowing potency (10), Olroth's Resolve's guard (4) and Blade Catcher's armour
    against critical hits (3).
- **PG-95, Tailwind's deflection line is never read.** bug (possible), confirmed in code.
  - **Where:** PoB gives 1% increased deflection effect per Tailwind stack (`pob:Modules/CalcSetup.lua#"modDB:NewMod("DeflectEffect""`[:1024]), but the
    prevented share adds up only flat changes (`pob:Modules/CalcDefence.lua#output.DeflectEffect`[:1570]), so the increase is never read. PoB's
    own Tailwind tooltip (`pob:Modules/ConfigOptions.lua#"{ var = "multiplierTailwind""`[:962]) doesn't list the line, so whether the game has it is
    unknown.
  - **Seen in:** none of the 30.
- **PG-96, the hits-to-die count switches method when no chance layer is left.** bug (possible), measured (the
  defence study).
  - **Where:** with no damage-chance layer left (block, deflection or a chance to avoid damage), PoB takes its plain
    hits-to-die count instead of the scaled one (`pob:Modules/CalcDefence.lua#output.NumberOfMitigatedDamagingHits`[:3318]). With a companion taking a share of
    each hit, the plain count sits about 3.5% above the scaled one.
  - **Effect:** knocking out a build's last such layer reads too small: Snoobae's Twister's deflection read ×1.05,
    where the formula and the reading without its companion give ×1.09. A recoup line forces the scaled count and
    hides the switch (the Beast Master).
  - **Seen in:** Snoobae's Twister; the Beast Master.
  - **Workaround:** measure such a layer by its prevented share at two non-zero values, not by removing it.
- **PG-97, deflection doesn't cut ailment damage.** gap, reported (the user).
  - **Where:** PoB sizes the enemy's ignite and poison on the player from the raw hit's damage
    (`pob:Modules/CalcDefence.lua#"output[damageType.."TakenDamage"] ="`[:2379], `pob:Modules/CalcDefence.lua#"for _, damageType in ipairs(ailment.sourceTypes"`[:4087-4094]) and applies resistance to the damage over time, but never
    deflection's prevented share.
  - **Effect:** a deflecting build's ailment damage reads high. Amendment 12's design gate shows deflection's average
    cut on such a build (D-449).
  - **Workaround:** scale the ailment figure by 1 − chance × prevented share by hand.
- **PG-98, enemy bleeding on the player is never modelled.** gap, confirmed in code.
  - **Where:** PoB lists bleeding among the enemy's ailments but never sets its chance above 0
    (`pob:Modules/CalcDefence.lua#enemyBleedChance`[:4001]), so a bleed's damage over time is never counted. Ignite needs an enemy critical
    hit chance over 10.1% or a set ignite chance (`pob:Modules/CalcDefence.lua#"local enemyCritThreshold"`[:4000-4006]), and poison a set poison chance (`pob:Modules/CalcDefence.lua#"enemyPoisonChance = enemyDB:Sum("`[:4010]).
  - **Effect:** our design enemy has neither, so our measurements count no ailment damage on the player at all.
- **PG-99, crafted jewel effect lines are unread.** closed: retired by PoB v0.24.0 (the v0.24.0 upgrade, U-15,
  2026-12-14; the user's answer to the triage's §3 item 9). Was: gap, reported (sizing study; coverage).
  - **Where:** on v0.23.1 the crafted "(40-60)% increased Effect of Prefixes" and "…of Suffixes" lines
    (`pob:Data/ModJewel.lua#"["CraftedJewelPrefixEffect""`[:384-385]) read as partly parsed, and nothing in `Classes/Item.lua` scaled an item's own
    affixes.
  - **Effect:** a jewel copied from the game carried the boosted values and read right; a jewel a compile crafted
    read unboosted. Amendment 12's jewel lines left the craft out (D-453).
  - **Why it's retired:** v0.24.0 reads "N% increased/reduced effect of prefixes/suffixes" (and "… modifier
    magnitudes") as a boost to the item's own lines (`pob:Classes/Item.lua#"increased/reduced effect of suffixes/prefixes"`[:1301])
    and applies it to each line marked `{prefix}` or `{suffix}` (`pob:Classes/Item.lua#"these aren't actual mod tags but do appear in mod magnitude mods"`[:1759]),
    when the item's text is crafted (`Crafted: true`) or an advanced copy (a `{range:…}` tag)
    (`pob:Classes/Item.lua#"if self.advancedCopy or self.crafted then"`[:1723]). Probed on v0.24.0: a Sapphire with
    `{prefix}{range:1}15% increased Spell Damage` and `{suffix}{range:1}50% increased Effect of Prefixes` reads 22%
    increased Spell Damage; the same two lines unmarked read 15%. `check_model_coverage` still calls the effect line
    "parsed to nothing" (it adds no modifier of its own); the boosted line shows the effect. D-453's rule that compiled
    jewels leave the craft out is retired with this entry: a jewel may carry it, its lines marked.
- **PG-100, a companion's share of deflected hits makes hits survived read high.** ours, confirmed (an
  approximation).
  - **Where:** PoB already puts a companion's share of deflected hits into its max hit, at PoB's own deflect chance
    (`pob:Modules/CalcDefence.lua#"-- from companions"`[:3129-3132]). Amendment 12's hits survived (D-449) then deflects the Arbiter's hit at the
    chance against the Arbiter, so it counts deflection partly twice and errs optimistic at the 80% floor.
  - **Seen in:** none of the 30; Forgotten Warden (`pob:Data/Uniques/body.lua#"(10-15)% of Damage from"`[:770]) is the only source of the line in the
    pinned data.
  - **Workaround:** when a build carries the line, the gate adds one note that its hits survived is optimistic
    (amendment 12 §4).

## Found in amendment 13 (2026-10-30)

Amendment 13 (`spec/amendment-13-tree-and-finishing-touches.md`, D-476) records two gaps its work found: the library's
"A second ailment type" names Bloodhound's Mark's stun build-up (§11), and the finishing touches leave timeless jewels
out (§14). The kinds and statuses are §17's; every `file:line` below was checked against the pin on 2026-10-30.

- **PG-101, Bloodhound's Mark's Heavy Stun build-up from Blood Loss isn't modelled.** gap, confirmed in code.
  - **Where:** the skill (`pob:Data/Skills/act_dex.lua#skills.BloodhoundsMarkPlayer`[:492-616]) maps one stat, the Heavy Stun build-up from Blood Loss
    a marked enemy needs for the Mark to activate when it dies (`pob:Data/Skills/act_dex.lua#skills.BloodhoundsMarkPlayer.statSets.1.statMap`[:552-556]), to an `ExplosionThreshold` nothing reads.
    Its build-up stat, "Marked target receives Heavy Stun buildup equal to {0}% of Blood Loss"
    (`pob:Data/StatDescriptions/Specific_Skill_Stat_Descriptions/bloodhounds_mark.lua#3.1.1.text`[:52]), 300% at base plus 2.5% a point
    of quality (`pob:Data/Skills/act_dex.lua#"{ "hunters_mark_%_of_phys_damage_over_time_as_build_up", 300"`[:566], `pob:Data/Skills/act_dex.lua#"{ "hunters_mark_%_of_phys_damage_over_time_as_build_up", 2.5"`[:501]), has no map in the skill, in `Data/SkillStatMap.lua` or in
    `Modules/`. PoB builds Heavy Stun from hits alone (`pob:Modules/CalcOffence.lua#"for _, ailment in ipairs({"Freeze""`[:5938-5956]).
  - **Effect:** in PoB the Mark adds no Heavy Stun build-up, so a bleed build's time to Heavy Stun a boss, which
    activates the Mark, reads from its hits alone.
  - **Seen in:** no reference build; the user named it as the library's bleed-to-stun example (2026-10-30).
- **PG-102, timeless jewels' seeds aren't read.** gap, confirmed in code.
  - **Where:** PoB parses a timeless jewel's seed and conqueror (`pob:Modules/ModParser.lua#"["remembrancing (%d+"`[:6333-6338]) and marks the
    passives in its radius conquered, but what the seed does to them is unfinished ("FIXME - continue implementing"),
    the notables' lookup commented out (`pob:Classes/PassiveSpec.lua#"-- If node is conquered"`[:1768-1811], "todo: update once we get seed data").
    The lookup it would call, `data.readLUT`, is set nowhere: `Modules/DataLegionLookUpTableHelper.lua` defines a
    local `readLUT` and returns it, but nothing loads that module (re-read on v0.26.0, M-34; the tree tab's timeless
    search calls `data.readLUT` too, `pob:Classes/TreeTab.lua#"local jewelDataTbl = data.readLUT("`[:2259]). The pin ships no seed
    tables (`Data/TimelessJewelData/` holds the legion passives, their trade ids and a node index only).
  - **Effect:** Heroic Tragedy and Undying Hate (`pob:Data/Uniques/jewel.lua#"Heroic Tragedy"`[:96], `pob:Data/Uniques/jewel.lua#"Undying Hate"`[:111]) leave every notable in their
    radius as the tree's own; only a keystone becomes the conqueror's (`pob:Classes/PassiveSpec.lua#"elseif node.type == "Keystone""`[:1893-1900]), and
    Undying Hate's small passives give Tribute (`pob:Classes/PassiveSpec.lua#"local legionNode = legionNodes[110"`[:1936-1946]). What a seed is bought for doesn't show.
  - **Seen in:** 10 of the 36 endgame guides of the finishing-touches study carry one (amendment 13 §2); amendment 13
    leaves them out of designs until a follow-up (§14).

## Found in amendment 14 (2026-11-02)

Amendment 14 (`spec/amendment-14-files-specs-and-repairs.md`, D-495) records three gaps the reviews of the open-spell
live test (2026-10-31) found: Crystalline Phylactery's line (§18), Event Horizon's cost line and Prism of Belief's
generated list (§20). Every `file:line` below was checked against the pin on 2026-11-02.

- **PG-103, Crystalline Phylactery's current wording is parsed only partly.** gap, confirmed in code.
  - **Where:** the Lich's jewel socket, node 17788, and its Abyssal Lich copy (on 0_5, and on 1_0 since v0.26.0,
    `pob:TreeData/1_0/tree.lua#nodes.17788.options`[:58781-58785]) say "100% increased Effect of bonuses
    gained from Socketed Jewel" (`pob:TreeData/0_5/tree.lua#nodes.17788.stats.2`[:58498]). PoB maps only the older wording, "Effect of the
    Socketed Jewel" (`pob:Modules/ModParser.lua#"["effect of socketed jewels""`[:895-897]), and reads this one as `LocalEffect` with a remainder
    (`pob:Data/ModCache.lua#"c["100% increased Effect of bonuses gained from Socketed Jewel""`[:2101]), so the node keeps none of it (`pob:Classes/PassiveTree.lua#node.extra`[:518], `pob:Classes/PassiveTree.lua#"if mod.list and not mod.extra"`[:535]), and the jewel's
    scale, which reads the node's `SocketedJewelEffect` (`pob:Modules/CalcSetup.lua#"if node and node.containJewelSocket"`[:1509-1512]), stays at 1.
  - **Effect:** a jewel in the Phylactery counts once, not twice: a Ruby's "20% increased Armour" reads 20% there, as
    in a main-tree socket, for a Lich and an Abyssal Lich.
  - **Seen in:** the open-spell live test's two Lich builds, where 17788 went out unmeasured (amendment 14 §2, the
    user's note 11).
  - **Fixed:** in our bridge, not in PoB: `pob-api/API/ParseFixes.lua` sets the line's parse to `SocketedJewelEffect
    INC 100` and re-processes the node and its switch copies (D-492), so the jewel counts twice.
    `tests/integration/parseFixes.test.ts` fails once PoB parses the line itself; the entry then goes.
- **PG-104, Event Horizon's cost line is parsed partly and dropped.** gap, confirmed in code.
  - **Where:** the notable (node 52191, `pob:TreeData/0_5/tree.lua#nodes.52191`[:123521-123544]) gives "53% increased Chaos Damage" and
    "Lose 3% of maximum Life and Energy Shield when you use a Chaos Skill" (`pob:TreeData/0_5/tree.lua#nodes.52191.stats.2`[:123542]). PoB reads the second as a flat
    `Life` loss with a remainder (`pob:Data/ModCache.lua#"c["Lose 3% of maximum"`[:8872]), so the node drops that line (`pob:Classes/PassiveTree.lua#node.extra`[:518],
    `pob:Classes/PassiveTree.lua#"if mod.list and not mod.extra"`[:535]) and keeps the first.
  - **Effect:** the chaos damage counts and the cost doesn't, so node power and the tree search see the notable as a
    free gain.
  - **Seen in:** the reviews of the open-spell live test (amendment 14 §21).
  - **Workaround:** the tree search's exclude list (D-490), or a custom modifier with its reason.
- **PG-105, Prism of Belief's generated list holds skills only items grant.** data, confirmed in code.
  - **Where:** PoB generates the jewel's variants from every gem that isn't a support, hidden or marked as an item's or
    the tree's skill (`pob:Data/Uniques/Special/Generated.lua#"local excludedGems ="`[:79-104], the test at `pob:Data/Uniques/Special/Generated.lua#"if not gemData.tags.support"`[:85]). Coiling Bolts has a gem entry
    (`pob:Data/Gems.lua#"["Metadata/Items/Gems/SkillGemCoilingBolts""`[:6421-6422]) and its skill no such mark (`pob:Data/Skills/act_int.lua#skills.CoilingBoltsPlayer`[:3519-3520]), but only Liminal
    Coil grants it (`pob:Data/Uniques/wand.lua#"Liminal Coil"`[:57-61]), so the list holds a variant the game never rolls. The other way
    round, Volatile Dead's skill is marked as an item's (`pob:Data/Skills/act_int.lua#skills.VolatileDeadPlayer`[:23090-23094]; Enezun's Charge grants
    it, `pob:Data/Uniques/wand.lua#"Enezun's Charge"`[:39-42]), so PoB lists no Volatile Dead variant although `pob:Data/Gems.lua#"["Metadata/Items/Gems/SkillGemVolatileDead""`[:135-136] has a
    gem for it.
  - **Effect:** a lookup or a design could take a "+(1-3) to Level of all Coiling Bolts Skills" Prism of Belief, which
    can't exist (the user's ruling: it rolls only gem skills).
  - **Seen in:** the open-spell live test (2026-10-31), its Coiling Bolts Lich.
  - **Workaround:** the lookup drops the skills `data/items/item-only-skills.json` lists from a generated unique's
    variants (D-494); the user adds names as they're found (R-84). Since v0.26.0 it also drops a template gem's variant
    (PG-128).

## Found in amendment 15 (2026-11-06)

From a character imported through poe.ninja and left unmodified (the user's "ResurrectForbidden", a level 100 Gemling
Legionnaire), read in the session; nothing copied. The user sees the first two on nearly every imported character.

- **PG-106, a support in a granted skill makes its group count against the skill slots.** closed: retired by PoB
  v0.24.0 (the v0.24.0 upgrade, U-9b, 2026-12-14; the user's answer to the triage's §3 item 8).
  - **Was:** v0.23.1's skills tab counted a group once any enabled gem in it was neither an item's nor the tree's,
    supports included, so a support gem placed in a granted skill counted the group. The user's character (10 gem groups
    on its 10 slots, its spear's Spear Throw with Frost Nexus and its sceptre's Purity of Ice with four supports) read 12
    and warned. The bridge recounted by the game's rule (D-509, D-510): `pob-api/API/Patches.lua`'s PG-106 entry wrapped
    `SkillsTabClass:UpdateGlobalGemCountAssignments` and counted a group when its first enabled active gem wasn't granted.
  - **Why it's retired:** v0.24.0 carries the upstream fix (PR #2411): a support no longer decides whether a group counts
    (`pob:Classes/SkillsTab.lua#"if not (grantedEffect and grantedEffect.support) then"`). Its rule counts a group once
    any enabled active gem in it isn't granted, where the recount read the first; the two differ only for a group whose
    granted active gem comes before an ungranted one, which the game counts too, so PoB's rule stands. The retirement
    test's "bug still present" case failed on v0.24.0 (PoB's own count of its fixture is 9, not 10), and the entry, its
    recount and that case were removed. The part of the wrap a switched group still needs is PG-118.
- **PG-107, an imported character has every skill turned on.** gap, confirmed in code.
  - **Where:** the importer makes each skill of the game's character data an enabled group of enabled gems
    (`pob:Classes/ImportTab.lua#gemInstance.enabled`[:1222], `pob:Classes/ImportTab.lua#"for _, skillData in pairs("`[:1296-1312]) and reads no on or off state.
  - **Effect:** Spirit is reserved for every buff the character has socketed, though the game runs only what its
    Spirit covers, and players toggle buffs by weapon set or as needed. The character's six buffs reserve 254
    (Trinity 100, Charge Regulation 40 with Clarity I's 10, Herald of Ice 30, Wind Dancer 30, Combat Frenzy 30, Ghost
    Dance 24) against 215 Spirit, and PoB warns that unreserved Spirit is negative. Each figure equals the gem's own
    cost, and no passive, jewel or item line on the character names Spirit or reservation beyond its sceptre.
  - **Workaround:** turn the buffs that are off in the game off in PoB.
- **PG-108, an imported character holds each granted skill twice.** bug, confirmed in code on v0.23.1; narrowed since
  v0.24.0 (M-34, read in code, not probed): the importer is unchanged, but a calculation now makes one plain copy at
  the grant's level the granted skill's group (`pob:Modules/CalcSetup.lua#"-- Keep the user's group, including its settings"`,
  PG-54), and a spear's Spear Throw is a weapon's default attack that the import maps. A copy at another level, and a
  second plain copy, still stand beside PoB's group.
  - **Where:** the game's skill list carries skills its items and passives grant, with any supports in them, and the
    importer adds each as a plain group (`pob:Classes/ImportTab.lua#"for _, skillData in pairs("`[:1296-1312]); PoB then adds its own group for each
    granted skill from the item or node.
  - **Effect:** the character holds Spear Throw three times plainly and twice from its spears, and Virtuous Barrier,
    Righteous Descent and Purity of Ice once each way. A plain copy with a support counts against the skill slots
    (PG-106). Whether a buff applies twice wasn't measured, except that the tree's level 1 Virtuous Barrier changed
    nothing when turned off, while the plain level 20 copy carried the defence.
  - **Workaround:** delete the plain copies without supports; move the supports of the others onto PoB's granted
    group.

## Checked from PoB2's tracker (2026-11-06)

Reports from `pob-upstream.md` §2, checked against the pin's code and, where a probe could show it, on the engine.

- **PG-109, a saved item's rolls move to other lines.** bug, confirmed by probe; re-read on v0.26.0 (below).
  - **Where:** a save writes each line's roll as a `<ModRange>`, numbered by position across the enchant, rune,
    implicit and explicit lines (`pob:Classes/ItemsTab.lua#"local id = #item.buffModLines"`[:1378-1402]), and a load sets each roll by the same count
    (`pob:Classes/ItemsTab.lua#"for _, list in ipairs{ item.buffModLines"`), so a roll lands on another line whenever the
    lists' order at the load differs from the save's. The load sets the roll after it reads the item's text, so it
    overrides the text's `{range:}`, and the next save writes the moved roll into the text
    (`pob:Classes/Item.lua#"line = "{range:" .. round("`[:2099]). Up to v0.25.0 the load skipped the rune lines, so each roll landed as many
    lines further down as the item had rune lines, and the last ones were dropped (a rune line PoB rebuilds from its
    `Rune:` line has no roll, `pob:Classes/Item.lua#modLine.rune`[:2329]: it writes no `<ModRange>` but still takes a number). v0.26.0's load
    counts the rune lines, so PoB's own save and load on one release agree. But PoB orders an item's explicit lines by
    their stat order (`pob:Classes/Item.lua#sortCraftedModLines`, `pob:Classes/Item.lua#"modLine.order = uniqueModStatOrder.exact[exactLine]"`), which is game data,
    and 1.0's data renumbered it: Liminal Coil's per-curse lines went from 9306 to 924
    (`pob:Data/ModItemExclusive.lua#UniqueSpellDamageAsExtraChaosPerCurse1`), ahead of its Spell Damage and Cast Speed. So a
    file an earlier release saved loads on v0.26.0 with its rolls on other lines, rune or none, wherever the new stat
    order reorders an item's ranged lines; a later release that renumbers the stat order again will do the same.
  - **Effect:** only a line written as a range moves. An imported character is safe, since its lines carry the game's
    numbers. Our compiled builds weren't, until the bridge's patch: plans write uniques with `{range:}` lines and a
    rune. The compile measured before it saved, so its record was right, but the file it wrote read differently once
    loaded: by the user in PoB, by `lua_load_build`, or, after the user saved it in PoB, by the read-back, which
    compares item lines and would have reported the moved rolls as the user's change. In the probe, the open-spell
    plan's corrupted Liminal Coil (two rune lines) read 9% Cast Speed and 29% per-curse gains; after one save and load,
    13% (the Coiling Bolts level's 0.95 roll) and 27%. On v0.26.0, PoB's own save and load of that wand keep its rolls,
    but its own load of the wand v0.25.0 saved (`tests/fixtures/builds/pg109-pob-copies.xml`) reads 92% Spell Damage,
    10% Cast Speed and 25% per curse.
  - **Seen in:** issue #2275 (a pasted helmet's +28 mana read +30 after reopening); the probe on the open-spell plan's
    items.
  - **Workaround:** corrected in the bridge (D-509, D-511). `pob-api/API/Patches.lua`'s PG-109 entry wraps
    `ItemsTabClass:Save`, which then drops the `<ModRange>` copies from every item, so every file the engine composes
    (the compile's, `lua_save_build`, `export_build` with notes, the snapshots) carries each roll once, in its text,
    and desktop PoB reads it right on its first open; and `ItemsTabClass:Load`, which drops them from every item whose
    text carries a `{range:` tag before PoB reads them, so every load, reload, temporary load and snapshot restore
    takes the rolls from the text. An item with no `{range:` tag (an older PoB's, its rolls only in `<ModRange>`)
    loads as before. `import_build {save_as}` writes a code's items by the load's rule. Its retirement test,
    `tests/integration/pg109.test.ts`, fails once a release keeps the rolls on their lines itself: since v0.26.0 its
    case is PoB's own load of the wand an earlier release saved (the v0.26.0 upgrade's U-11). What it can't
    cover: a file the user saves again in desktop PoB holds the copies again; since v0.26.0 the next open on the same
    release reads them right, but the first open on a release whose stat order reorders its lines moves the rolls. Only
    an upstream fix (the load preferring the text's `{range:}`) prevents that, though our engine still reads the file right.
  - **Upstream:** issue #2275 (open), no pull request. Its thread blames hybrid mods and doesn't name this cause.
    Unchanged on `dev` (checked 2026-11-06).
- **PG-110, an item on a base the pin lacks is dropped without a word.** data, confirmed by probe.
  - **Where:** since v0.25.0 the pin holds the Runeforged Wrapped, Long, Gothic, Crescent and Steelpoint and the
    Runemastered Long and Gothic Quarterstaffs (`pob:Data/Bases/staff.lua#"name = "Runeforged Wrapped Quarterstaff""`[:411-492]) beside the
    Warding Quarterstaff and its three Runemastered bases (`pob:Data/Bases/staff.lua#"name = "Warding Quarterstaff""`[:600-647]); a base a league
    adds before PoB does is still missing. A character import skips an item whose base isn't in the data, with only a
    console line (`pob:Classes/ImportTab.lua#"Unrecognised base in imported item"`[:1454], `pob:Classes/ImportTab.lua#"-- Add and equip the new item"`[:1641-1644]). A load keeps an item only when it has a base
    (`pob:Classes/ItemsTab.lua#ItemsTabClass:Load>"if item.base then"`[:1282-1289]), and the item set still points at the missing id.
  - **Effect:** the slot reads empty. In the probe on v0.24.0, Pillar of the Caged God saved on a Long Quarterstaff and
    renamed to a Runemastered Long Quarterstaff in the file loaded without an error, with Weapon 1 empty and one item
    fewer; v0.25.0 holds that base, so the probe's file now loads whole, and the same happens on any base the pin lacks.
    `get_build_issues` then states "Weapon 1: empty." as a fact (`src/advice/judge.ts:176-177`), and a skill that
    needs the weapon reads 0 DPS (the issue). An imported character is exposed. A compile isn't: PoB parses such a
    text with no base, and `compile_check` refuses it.
  - **Seen in:** issue #2582 (a Runemastered Long Quarterstaff; poe.ninja's PoB code for the character already lacks
    it).
  - **Workaround:** ask the player what the empty slot holds. Type the item on its plain base, which loses what the
    Runeforged or Runemastered base adds.
  - **Upstream:** issue #2582; PR #2583's quarterstaffs are in v0.25.0 (the issue's and the PR's state not re-checked
    at the v0.25.0 upgrade). Neither warns about an unknown base, which v0.25.0 still drops silently.
  - **Re-read on v0.26.0 (M-34, code):** still a gap. v0.26.0 adds 1.0's rename map, `Data/RenamedBases_1_0.lua`, and
    aliases each old base name to its new base (`pob:Modules/Data.lua#"for oldName, newName in pairs(data.renamedBases) do"`[:1292]), so a
    file or a character on a base 1.0 renamed loads; a base the data lacks under any name is still dropped silently.
- **PG-111, a base name the data defines more than once keeps only its last definition.** closed: fixed by PoB
  v0.25.0 (the v0.25.0 upgrade, U-2, 2026-12-14; the user's answer to the triage's §3 G-10).
  - **Was:** v0.24.0 keyed `data.itemBases` by a base's display name, so of the 19 names `Data/Bases/*.lua` defined
    more than once with different implicits each kept its last definition: a plan's bare "Two-Stone Ring" compiled with
    cold and lightning resistance and a bare "Shrine Sceptre" with Purity of Lightning, whatever the designer meant, and
    V1's `implicit-variant` stayed quiet. A text carrying its implicit line read right.
  - **Why it's closed:** v0.25.0 keys the bases by GGG's base-type id and keeps every definition of a name
    (`pob:Modules/Data.lua#"data.itemBasesByName = { }"`[:1189], its default `pob:Modules/Data.lua#data.getItemBase`[:1212]). An item
    resolves among them by its `Base Type Id:` line, which PoB writes for such a base
    (`pob:Classes/Item.lua#"t_insert(rawLines, "Base Type Id: " .. self.base.id)"`[:2025]), else by the implicit lines, level and attributes its
    text carries (`pob:Classes/Item.lua#ItemClass:ResolveBaseCandidate`[:1926]). The export, the bridge and the readers moved onto
    the by-name index (U-1, U-2).
  - **What stays (a note, not a gap):** a bare text carries no implicit line, so PoB resolves it to the definition with
    the fewest implicit lines, the first in its order on a tie (visible, then level, then id): at the pin a bare
    Two-Stone Ring reads Fire and Cold, a bare Shrine Sceptre Purity of Fire, a bare Tournament or Shrouded Mail Fire
    Resistance. The compile fills that pick's implicits (D-435) and V1's `implicit-variant` notes it (a note, not a
    finding), `picked` beside the others; the file reader names a text on such a base with neither a `Base Type Id:` nor an `Implicits:` line
    (`read.json`'s `doubleDefined`). Write the `Implicits:` line and the implicit when the item is another.
- **PG-112, node power gives a node the score of another with the same lines.** ours, closed: fixed with PoB v0.25.0
  (the v0.25.0 upgrade, U-12, 2026-12-14; the user's answer to the triage's §3 G-10).
  - **Was:** `pob-api/API/NodePower.lua` cached each node's measure by its `modKey`, the text of its lines, on purpose,
    to match PoB's own power pass, which did the same. A radius jewel's lines reach only the nodes in its radius
    (`pob:Modules/CalcSetup.lua#"-- Run first pass radius"`[:215-217], `pob:Modules/CalcSetup.lua#"-- Run second pass radius"`[:274-276]), and PoB scales small and notable passives apart, so nodes with the
    same `modKey` could measure differently, and the first one measured set the score for all: on the golden build,
    with lightning resistance put under its cap, two small passives outside its Time-Lost Diamond's radius (14572,
    35284) scored like their twins inside (+16.5 on the lightning max-hit stat, +140 EHP), though each alone adds
    nothing. `get_node_power`'s rows, the swap and rebuild searches' estimates and `get_passive_upgrades` at one point
    away read the cached figure; a path of two or more points and a swap were measured whole, so they were right.
  - **Why it's closed:** v0.25.0 keys PoB's own pass by the node's `modKey`, type, attribute flag, ascendancy, weapon set
    (`allocMode`) and each radius jewel of the main calculation whose radius holds it
    (`pob:Classes/CalcsTab.lua#powerCacheKey`[:559-567], PR #2559), and node power keys its measures the same way (`NodePower.lua`'s
    `power_key`, the registered mirror `power-cache-key`), so its figures still equal PoB's tree tab's. Nodes that
    measure alike still share.
- **PG-113, an imported character's main skill is the group with the most gems.** bug, confirmed in code.
  - **Where:** a first import, into a build with no skill groups (`pob:Classes/ImportTab.lua#mainSkillEmpty`[:1132]), picks the main group
    with `GuessMainSocketGroup`: the most gems, the first on a tie (`pob:Classes/ImportTab.lua#"if mainSkillEmpty then"`[:1395-1396], `pob:Classes/ImportTab.lua#"-- Return the index of"`[:1690-1701]), a PoE1 rule. A
    re-import keeps the player's choice (`pob:Classes/ImportTab.lua#"if state.isMainGroup"`[:1380-1387]). The file saves the main group (`pob:Modules/Build.lua#xml.attrib.mainSocketGroup`[:1196]) and a
    load reads it back (`pob:Modules/Build.lua#"self.mainSocketGroup = tonumber("`[:1154]), so a guess and a choice look the same.
  - **Effect:** in PoE2 every group can be fully linked, so the biggest is often a buff, a curse or a movement skill.
    On an imported character's file where the player never set it, every figure our tools read from PoB's main skill
    is that group's: `lua_load_build`'s summary DPS, `get_passive_upgrades`' DPS ranking, `get_node_power`'s DPS
    stats and `MainDamage`. Compiled builds aren't exposed: the compile sets the main group
    (`pob-api/API/Compile.lua:1843`).
  - **Seen in:** issue #2536.
  - **Workaround:** ask the player which skill does the damage, or compare the groups' DPS, and set it with
    `set_main_skill` before reading figures.
  - **Upstream:** issue #2536 (open, a feature request); PR #1401 (open) guesses by DPS across the groups.
- **PG-114, an item's quality doesn't reach the skill it grants.** bug, confirmed in code and by probe.
  - **Where:** an item's granted skills carry no quality (`pob:Classes/Item.lua#"self.grantedSkills ="`[:3033-3044]), and PoB creates the skill's
    group with quality 0 (`pob:Modules/CalcSetup.lua#"local activeGemInstance = group.gemList[1"`[:2028-2033]); a group a file saved keeps its saved value. The importer
    starts every gem at quality 0 and sets it only from a `Quality` property (`pob:Classes/ImportTab.lua#gemInstance.enabled`[:1222],
    `pob:Classes/ImportTab.lua#"elseif escapeGGGString("`[:1285-1286]). The game's rule (the user, 2026-11-08): a granted skill gains base quality only on a wand, a staff or
    a sceptre, and it is the item's own quality, raised with Arcanist's Etchers; a quarterstaff (PoB's staff bases with
    `subType = "Warstaff"`, `pob:Data/Bases/staff.lua#"name = "Wrapped Quarterstaff""`[:191-193]) passes none, and a skill another item or a passive grants
    has no quality of its own. Skill level and quality modifiers apply to every granted skill on top. From PoB v0.24.0 a granted
    skill's level is the highest whose level and Str/Dex/Int requirements the character meets
    (`pob:Modules/CalcSetup.lua#getGrantedSkillLevel`), which matches the game (the user, 2026-12-13); the quality is
    still 0, so this gap stands. A spear's Spear Throw is now a weapon's default attack (`source` "Default Attack",
    `pob:Data/CharacterMeleeSkills.lua#Spear`), not an item's grant, so no item's quality reaches it.
  - **Effect:** each Purity gives +0.4% to its resistance per 1% quality (`pob:Data/Skills/act_int.lua#"{ "base_skill_buff_fire_damage_resistance_%_to_apply""`[:16680], `pob:Data/Skills/act_int.lua#"{ "base_skill_buff_cold_damage_resistance_%_to_apply""`[:16801],
    `pob:Data/Skills/act_int.lua#"{ "base_skill_buff_lightning_damage_resistance_%_to_apply""`[:16922]), so a 20% Shrine Sceptre's aura reads 8 points of resistance low. Imported characters and compiled
    builds are both exposed. In both real cases every copy of a granted skill reads quality 0 beside its item's
    quality: ResurrectForbidden's Purity of Ice beside its quality 10 Shrine Sceptre, and CullTheConquerer's (imported
    with PoB2's own importer) Sigil of Power beside its quality 18 staff.
  - **Seen in:** issue #2575; both real cases (amendment 16 §8).
  - **Workaround:** corrected in the bridge (D-509, D-512). `pob-api/API/Patches.lua`'s PG-114 entry wraps
    `SkillsTabClass:ProcessSocketGroup`, which PoB's calculation setup calls on every granted group
    (`pob:Modules/CalcSetup.lua#"activeGemInstance.triggerChance"`[:2049-2052]): a group whose source item is a wand, a staff that isn't a quarterstaff, or a sceptre
    gets the item's quality, so an import's 0 and a value saved on the group don't stand; every other group keeps
    PoB's value. In both real cases PoB's own granted group then has its item's quality; the plain copies the import
    adds (PG-108) keep their 0. Its retirement test, `tests/integration/pg114.test.ts`,
    fails once a release gives the sceptre's Purity its quality itself. Its fixtures' Witch has no passives, so on
    v0.24.0 the test records PoB's capped levels: the sceptre's Purity of Ice at level 3, the wand's Chaos Bolt at 3 and
    5 with the wand's +2 (U-12). A plan's gem for a granted skill has quality 0,
    and from plan schema 11 `compile_check` refuses more (`docs/build-guide/plan-reference.md`).
  - **Upstream:** issue #2575 (open); PR #2577 (open) gives every item-granted skill its item's quality, wider than
    the game's rule, so re-check a quarterstaff's granted skill when a release carries it (a spear's Spear Throw is a
    default attack from v0.24.0, with no source item).

## Found in amendment 16 (2026-11-09)

Found by WU-161's gate verifier, compiling all 22 committed fixture plans before and after the unit (WL:7768–7778).
PG-115, the number amendment 16 kept for an item-only granted skill missing level and quality modifiers, stays unused:
its check didn't hold at M-29 (D-512). On v0.24.0 it still doesn't: the fixture wand's granted Chaos Bolt takes the wand's +2 levels
(PoB's capped level 3, then 5) and a quality modifier (`tests/integration/pg114.test.ts`, U-12).

- **PG-116, a skill's area figure moves with the engine's memory layout.** bug, confirmed by probe; its cause isn't
  located in code. Still present on v0.26.0: the v0.26.0 upgrade's corpus diff (U-19) differed only in fifteen-stage's
  radius, this entry.
  - **Where:** not found. The fifteen-stage fixture plan (`tests/fixtures/plans/fifteen-stage/plan.json`) compiled
    measure-only reads Earthquake Aftershock's `AreaOfEffectRadiusMetres` as 1.8 at one bridge commit and 2.4 to 2.7
    at the next, in 12 record fields, repeatably. The later code with one logging line added, its new code path never
    called, reads 1.8 again, and so does the earlier code started from another path. The figure follows how the
    engine's memory is laid out, not the change: most likely an iteration order in PoB (a `pairs` loop whose order
    depends on allocation), as a base's variant lines in a saved item's text reorder between processes, written by a
    `pairs` loop (`pob:Classes/Item.lua#"if baseLine.variantList or baseLine.versionList"`[:2198]; the same verifier's two titan-rake plans).
  - **Effect:** a compile's record can differ between two bridge versions in a figure the change doesn't touch, so a
    before-and-after comparison can blame the wrong change. Any bridge edit can move it, and no test pins this figure.
    The other 21 fixture plans gave equal records.
  - **Against the golden values:** the golden build's test (`tests/integration/golden.test.ts`, AC-F23) compares its
    109 recorded `<PlayerStat>` pairs as strings with the engine's, and its field list holds
    `AreaOfEffectRadiusMetres` (`tests/integration/golden-stat-fields.json`). The golden build has no Earthquake and
    its test passes, but a figure of this kind could move there the same way after a bridge edit or a pin upgrade
    (`CLAUDE.md`'s step 3). When a golden pair or a fixture's figure moves with no cause in the change, compile it
    again at the base, from a fresh engine, before updating the recorded value.
  - **Workaround:** recorded, not patched: a bridge patch (D-509) needs the cause found first. Compare such a figure
    across versions only after the base check above.
  - **Upstream:** not reported.

## Found in the v0.24.0 upgrade (2026-12-13)

Found by the upgrade's compatibility check and triage (T-06), on the pin v0.24.0.

- **PG-117, every load after a load PoB raised on fails in the import tab.** bug, confirmed by probe; new in v0.24.0.
  - **Where:** v0.24.0 added an "Export to in-game build planner" section to the import tab, whose constructor fills
    three dropdowns (passive tree, skill set, item set) from the build's tabs
    (`pob:Classes/ImportTab.lua#"self:RefreshBuildPlannerSets()"`[:389], `pob:Classes/ImportTab.lua#ImportTabClass:RefreshBuildPlannerSets`[:494-531]). `Build:Init` makes the import tab before the
    tree, items and skills tabs (`pob:Modules/Build.lua#"self.importTab = new("ImportTab")"`[:523]), so the constructor reads the previous build's tabs. When that
    build raised mid-load (a spec with an unknown class, in the probe), its tree tab's spec list is empty, `SetSel(1)` on
    the empty dropdown calls its select function with no entry (`pob:Classes/DropDownControl.lua#DropDownClass:SetSel`[:166-175]), and the select function's
    `value.key` raises. The tabs stay as they were, so every later load, a new blank build included, raises the same way.
  - **Effect:** one load PoB raised on left the engine unable to load anything until it restarted: every
    `load_build_xml` after it failed `LOAD_FAILED` (PoB's error, in the import tab: "attempt to index local 'value'
    (a nil value)"). The upgrade's compatibility check, which loads every fixture in one process, reported
    `weapon-set-2.xml` refused because it came
    after `tree-3_26.xml`, which PoB refuses on both pins.
  - **Seen in:** `tests/integration/protocol.lua.test.ts` (AC-E6's raising load, then the golden build), the compatibility
    check's `weapon-set-2.xml`.
  - **Workaround:** corrected in the bridge (D-509). `pob-api/API/Patches.lua`'s PG-117 entry wraps
    `ImportTabClass:RefreshBuildPlannerSets` and skips it when one of its three lists would be empty, as PoB's own guard
    skips it when a tab is missing; the load's last step refreshes the dropdowns from the new build's tabs
    (`pob:Modules/Build.lua#"self.importTab:RefreshBuildPlannerSets()"`[:735]). Its retirement test, `tests/integration/pg117.test.ts`, fails once a release
    stops reading an empty list there. The compatibility check (`scripts/pin-compat.lua`) runs PoB without the bridge's
    patches, so it drops a refused fixture's half-loaded tabs before the next fixture instead.
  - **Upstream:** not checked (no network in the unit that found it).

- **PG-118, a group switched off as needed doesn't count against the skill slots.** gap, confirmed in code; split from
  PG-106's wrap in the v0.24.0 upgrade (U-9b).
  - **Where:** PoB counts only enabled groups against the skill slots
    (`pob:Classes/SkillsTab.lua#"if socketGroup.enabled then"`), and has no state for a skill that is socketed but switched
    off as needed. The compile writes such a group, a plan group with `switched` (D-518), disabled, so PoB measures the
    build without it.
  - **Effect:** in the game a skill switched off still fills its slot; PoB without the patch counts one slot fewer per
    switched group and misses its skill-slot warning (`pob:Modules/CalcPerform.lua#"if gemName == "GemGroupCount" then"`),
    and V1's `skill-slots` (D-428) with it.
  - **Workaround:** corrected in the bridge (D-509, D-518). `pob-api/API/Patches.lua`'s PG-118 entry wraps
    `SkillsTabClass:UpdateGlobalGemCountAssignments`, keeps PoB's count and lineage bookkeeping, and adds each disabled
    group the compile marks switched (`Patches.SWITCHED`) that PoB's own rule would count were it enabled
    (`M.switched_group_count`). Its retirement test, `tests/integration/pg118.test.ts`, fails once a release counts a
    marked group itself.
  - **Upstream:** none; the mark is ours (PoB doesn't save it).

## Found in the v0.25.0 upgrade (2026-12-14)

Found by the upgrade's triage (G-13) and its units, on the pin v0.25.0.

- **PG-119, a file on an older tree lists none of its title-paired loadouts.** bug, confirmed by probe; reached by every
  0_5 file since v0.25.0 made 1_0 the latest tree.
  - **Where:** PoB lists a spec with no `{id}` link under its label, its title prefixed `[<tree>] ` when the spec isn't
    on the latest tree, and pairs it only with the item, skill and config sets whose title is that label
    (`pob:Modules/Build.lua#"t_insert(treeList, (spec.treeVersion ~= latestTreeVersion"`), while the sets hold the plain
    title; a type with one set joins every loadout. Its lookup of a loadout by that label finds the spec but no set of
    the types with several (`pob:Modules/Build.lua#buildMode:GetLoadoutByName`), and setting that loadout active sets
    a nil set.
  - **Effect:** a 0_5 file with several title-paired loadouts (the importer fixture's "Endgame" and "Leveling") listed
    no loadouts: `manage_sets` with `set_type` loadout listed none and could select none, and PoB's menu selected none.
  - **Seen in:** `tests/fixtures/builds/imported-character.xml`, by probe on the v0.25.0 pin.
  - **Workaround:** corrected in the bridge (D-509). `pob-api/API/Patches.lua`'s PG-119 entry wraps two methods of
    PoB's build mode: `SyncLoadouts`, after which `M.relist_loadouts` pairs those specs by their plain title as PoB pairs
    a spec on the latest tree, lists them under PoB's label and selects the active one by PoB's own rule; and
    `GetLoadoutByName`, which for such a label fills the sets PoB found none of from its lookup of the plain title, so a
    select by the label reaches the loadout's sets. Brace-linked loadouts are PoB's, unchanged. The read-back
    (`src/services/readBack.ts`'s `loadoutsOf`) already pairs by the plain title. Its retirement test,
    `tests/integration/pg119.test.ts`, fails once a release pairs an older tree's loadout by its title.
  - **Upstream:** not checked (no network in the unit that found it).

- **PG-120, the path tools don't leave the start a loaded 1_0 file's Path Seeker opens.** ours (a gap of our tools, not
  PoB's); found by reading PoB v0.25.0 (U-8, T-05), not reached by any fixture.
  - **Where:** PoB v0.25.0 paths from the start any allocated passive names with "Can Allocate Passive Skills from the
    <class>'s starting point" (`pob:Classes/PassiveSpec.lua#"for _, className in ipairs(node.modList:List(nil, "AlternateClassStart")) do"`),
    where it read only socketed jewels before. On the 1_0 tree Pathfinder's Path Seeker (16433) is a multiple-choice
    node whose options Path of the Sorceress (effect 12795) and Path of the Warrior (effect 57253) name a start. Our
    path tools leave only the class start, the ascendancy start and the starts socketed Split Personalities open
    (D-463, `get_tree`'s `jewelStarts`).
  - **Effect:** on a loaded 1_0 file holding Path Seeker on one of them, `find_path_to_node` and `get_nearby_nodes` path
    from the class start only, so a node PoB reaches from the opened start is shown farther than it is, or unreachable.
    The server never makes that choice itself (G-14: `lua_set_tree`, `update_tree_delta` and a plan refuse the node by
    name), so only a file made in PoB reaches it. On 0_5 the option is a node of its own (12795) that links the
    Sorceress start's exits, which the path tools already follow.
  - **Seen in:** no fixture (the fixtures stay on 0_5, G-1).
  - **Workaround:** none; `lua_get_tree` names the file's choice ("Path Seeker [16433]: Path of the Sorceress (effect
    12795)"), so the start it opens can be read from it. The amendment that designs 1_0's multiple-choice nodes (G-14)
    takes it in.
  - **Upstream:** not a PoB gap.

- **PG-121, the 1_0 tree has no anoint recipes, so nothing can be anointed on it and Megalomaniac has no lines.** data,
  confirmed by probe; new in v0.25.0.
  - **Where:** no node of `TreeData/1_0/tree.lua` carries a `recipe` (0_5: 874 notables do). PoB's anoint dialog lists
    the notables of the build's own tree that have one (`pob:Classes/NotableDBControl.lua#"return node.recipe and #node.recipe >= 1"`,
    opened on `self.build.spec.tree.nodes`), and generates Megalomaniac's variants from the notables with a recipe on the
    *latest* tree (`pob:Data/Uniques/Special/Generated.lua#"if node.isNotable == true and node.recipe then"`), so on
    v0.25.0 the dialog is empty on a 1_0 build and Megalomaniac is generated with no variant and no line on every build
    (`Implicits: 0`). One cause, the tree data's missing recipes: whether PoE 1.0 still anoints by three emotions is a
    game fact not checked here.
  - **Effect:** a plan on 1_0 with `items.anoint` is refused by `compile_check` with "notable … has no recipe of three
    Distilled Emotions, so no amulet can be anointed with it" (`pob-api/API/Compile.lua`'s `check_anoint`), for every
    notable; on 0_5 (our fixtures, G-1) anoints compile as before. An `Allocates <notable>` line already on an item still
    grants the notable on either tree, as PoB matches it by name, not by recipe
    (`pob:Classes/PassiveSpec.lua#"local function normalisePassiveName("`). `lookup_game_data` finds Megalomaniac with no
    line (`Implicits: 0`), and the rule-changer index dropped its block (U-13); a Megalomaniac's "Allocates …" lines are
    no variant PoB knows of.
  - **Seen in:** the v0.25.0 upgrade's triage (G-11) and U-13; by probe on the pin, 2026-12-15 (0 recipes on 1_0, 874
    notables with one on 0_5, Megalomaniac's generated text).
  - **Workaround:** keep a plan that anoints on 0_5 until the tree data has recipes; for a 1_0 design, name the notable
    in the guide and leave `items.anoint` out.
  - **Upstream:** not checked (no network in the unit that found it).

- **PG-122, PoB doesn't parse Price of Power's 1_0 wording.** gap, confirmed by probe; new in v0.25.0; re-read in code on
  v0.26.0.
  - **Where:** on the 1_0 tree Lich's Price of Power (2516) reads "Spells which do not already consume Power Charges
    consume a Power Charge if able to deal 40% more Damage" (`pob:TreeData/1_0/tree.lua#"Spells which do not already consume Power Charges consume a Power Charge"`);
    0_5's "Spells consume a Power Charge if able to deal 40% more Damage" parses as 40% more spell damage while a
    removable Power Charge is held (`pob:Modules/ModParser.lua#"["spells consume a power charge if able to deal (%d+)%% more damage"]"`; since v0.26.0
    PoB's mod cache no longer holds the 0_5 line, so it is parsed when the tree loads, by that pattern),
    and the new wording isn't: the cache holds it unparsed, no mod and the whole line left over
    (`pob:Data/ModCache.lua#"c["Spells which do not already consume Power Charges consume a Power Charge"`).
  - **Effect:** on a 1_0 build the node adds nothing to PoB's figures: no 40% more damage for a spell with a Power Charge
    to spend. `check_model_coverage` marks the line unmodelled, and the rule-changer index says "PoB models it: no"
    (`data/rules/nodes.md`, U-13). On 0_5 it is modelled as before.
  - **Seen in:** the v0.25.0 upgrade's rule-changer index (U-13); by probe on the pin, 2026-12-15.
  - **Workaround:** on 1_0, count the 40% more by hand for a spell that doesn't consume Power Charges itself, or add it
    as a custom modifier while a Power Charge is held.
  - **Upstream:** not checked (no network in the unit that found it).

## Found in the v0.26.0 upgrade (2026-12-15)

Found by the upgrade's triage (T-01) and its units, on the pin v0.26.0.

- **PG-123, PoB prints a debug line on every skill calculation.** bug, confirmed in code and by probe; new in v0.26.0.
  - **Where:** v0.26.0 left a debug print in `calcs.perform`'s loop over the active skills, beside its new count of
    persistent undead minion types
    (`pob:Modules/CalcPerform.lua#"ConPrintf("minionTypes: %d, undeadMinionTypes %d""`), so every calculation prints
    `minionTypes: <n>, undeadMinionTypes <n>` once per active skill. `ConPrintf` is the headless host's `print` of the
    formatted line (`pob:_SimpleGraphic.def.lua#ConPrintf`), which the bridge routes to stderr. It changes no figure.
  - **Effect:** on the golden build (`tests/fixtures/builds/grenadator.xml`) one load printed 1258 stderr lines
    (v0.25.0: 136), one `get_stats` 867 (0), one `get_node_power` 23 443 (0) and one trade query generation 22 798 (1).
    The server echoed each line to its own stderr, so one `get_node_power` wrote about 23 000 lines to the MCP log, and
    under the gate's parallel load Jest's buffering of those console calls starved the event loop: 237 engine tests
    timed out (the triage's T-01).
  - **Seen in:** every build with a skill; the v0.26.0 upgrade's gate, by probe on both pins.
  - **Workaround:** corrected in the bridge (D-509, the upgrade's D-1). `pob-api/API/Patches.lua`'s PG-123 entry wraps
    the global `ConPrintf` and drops a call whose format string is that print's (`Patches.DROPPED_FORMATS`), before PoB
    formats it; every other `ConPrintf` call is PoB's. PoB's own start prints the line three times before the patches
    apply. Beside it, the server no longer echoes engine stderr unless `POB_DEBUG=true`; it keeps the last 50 lines,
    which its start and exit errors quote (`src/pobLuaBridge.ts`). Its retirement test, `tests/integration/pg123.test.ts`,
    fails once a release no longer prints the line.
  - **Upstream:** not checked (no network in the unit that found it).

- **PG-124, PoB loads a saved Fire Penetration I, Cold Penetration or Lightning Penetration as no gem.** bug, confirmed
  in code; new in v0.26.0.
  - **Where:** 1.0 merged the three supports into Elemental Penetration, and v0.26.0's `Data/Gems.lua` writes its key
    four times, once per game id (`pob:Data/Gems.lua#"SupportGemFirePenetration","`, the cold and lightning ones after it,
    then `pob:Data/Gems.lua#"SupportGemElementalPenetration"`). A Lua table keeps a key's last value, so `data.gems`
    holds one Elemental Penetration, with the last game id, and `data.gemsByGameId` has no entry for the other three.
    PoB loads a saved gem by its game id (`pob:Classes/SkillsTab.lua#"data.gemsByGameId"`), so a gem saved with one of
    the three keeps only its name: no gem data, no support. (Skeletal Sniper's key is written twice the same way, on
    v0.25.0 too.)
  - **Effect:** a build saved before v0.26.0 with one of the three supports loads without it: its skill loses the
    penetration, and PoB's figures fall, with no message. The three names are no gem of the pin: `add_gem` and a plan
    refuse them, saying each can no longer be obtained and existing gems became Elemental Penetration, as the game's
    notes say (`pob-api/API/Util.lua`'s REPLACED_GEMS, the upgrade's D-9, confirmed by the user).
  - **Seen in:** the v0.26.0 upgrade's U-3, by reading both pins' `Data/Gems.lua`, 2026-12-16; no fixture holds one of
    the three.
  - **Workaround:** replace the gem with Elemental Penetration in PoB (or the plan) and save again. (Fire Penetration II,
    which ignores the target's Fire resistance, is no alternative: the game took it out at 1.0 too, PG-129.)
  - **Upstream:** not checked (no network in the unit that found it).

- **PG-125, PoB's migration of an old file's shield Parry sets the group's supports aside.** likely bug, confirmed in code
  and by the compatibility check; new in v0.26.0.
  - **Where:** before v0.26.0 a buckler's Parry was the item's granted skill, its group `source="Item:<id>:<name>"` in
    `Weapon 2`; v0.26.0 makes it the shield's default attack (`Default Attack`, from
    `pob:Modules/ItemTools.lua#"function itemLib.getDefaultSkills"`), and the calculation looks for the old group to
    carry over by the shield's `legacySource` (`pob:Modules/CalcSetup.lua#"legacySource = legacyItem and legacyItem.modSource,"`).
    But a plain group whose first gem is the same Parry, earlier in the list, is taken first: the loop over the groups
    keeps the first match (`legacyGroup = legacyGroup or socketGroup`), and a plain copy matches as a default attack's
    group on its weapon set. The old item group is then no item's grant, so PoB removes it and keeps its state, its
    supports without Parry, in the skill set's `removedSocketGroupList`
    (`pob:Modules/CalcSetup.lua#"-- Remove any socket groups that no longer have a matching item"`,
    `pob:Modules/CalcSetup.lua#isGrantedSkillGroupCustomized`), keyed by the old source, slot and skill. Nothing grants
    Parry from that source again, so the group is never restored. PoB saves it as
    `<Skill removed="true" removedSource= removedSlot= removedSkillId=>`, holding the supports alone.
  - **Effect:** a file saved before v0.26.0 with a plain Parry copy and the buckler's own Parry group with supports
    loads with the plain copy as the shield's Parry and the supports gone from the build: the imported-character
    fixture's Heft leaves its Parry, and PoB's figures for Parry lose it, with no message. Without the plain copy the
    old group itself is carried over, supports and all.
  - **Seen in:** `tests/fixtures/builds/imported-character.xml` (Parry + Heft on the Leather Buckler, and a plain Parry
    copy), by `node scripts/pin-compat.mjs check` from v0.25.0 to v0.26.0 and in its v0.26.0 re-save, 2026-12-16.
  - **Workaround:** none in the bridge (the upgrade's D-4: PoB's behaviour followed). Our readers read a removed group
    as set aside, not live (U-6): the compile read-back names it as group 0, the plan-from-build reader in `left`,
    `analyze_build`'s summary and the `pob://build/` resource count it after the skill list, and the compatibility
    check lists it (`removedGroups`). In PoB, add the supports back to the shield's Parry group, or remove
    the plain copy before loading the file in v0.26.0.
  - **Upstream:** not checked (agents send no requests; reporting it is the user's).

- **PG-126, PoB reads the trap limit from the wrong table, so every skill's active trap limit is 0.** bug, confirmed in
  code and by probe; new in v0.26.0.
  - **Where:** 1.0's `Data/Misc.lua` dropped the character constant `base_number_of_traps_allowed` (15 in v0.25.0), and
    the calculation's setup falls back to `data.characterConstants["TrapBaseLimit"]`
    (`pob:Modules/CalcSetup.lua#"modDB:NewMod("ActiveTrapLimit""`). But TrapBaseLimit, 5, is a game constant
    (`pob:Data/Misc.lua#"["TrapBaseLimit"]"`), in `data.gameConstants`, so the read is nil and the fallback's `or 0`
    gives the limit.
  - **Effect:** every skill's ActiveTrapLimit is 0 (v0.25.0: 15), and with it any figure PoB counts per trap placed
    ("you gain N% increased damage for each trap", `PerStat` ActiveTrapLimit), and the calculation tab's "Active Trap
    Limit" row. The compile records' `ActiveTrapLimit` output read 0 unpatched.
  - **Seen in:** every build; the v0.26.0 upgrade's export diff (T-08) and the Lich plan's compile record
    (`compileGrantedQuality`), by probe on both pins, 2026-12-16.
  - **Workaround:** corrected in the bridge (D-509, the upgrade's D-5, the user's answer: "Patch traps, mines a gap").
    `pob-api/API/Patches.lua`'s PG-126 entry gives `data.characterConstants` a metatable whose `__index` answers
    TrapBaseLimit, and only that key, with PoB's own `data.gameConstants.TrapBaseLimit`, so PoB's fallback reads 5. A
    walk over the table (the constants `lookup_game_data` lists, the data export) doesn't see it. Its retirement test,
    `tests/integration/pg126.test.ts`, fails once PoB reads the limit itself.
  - **Upstream:** not checked (agents send no requests; reporting it is the user's).

- **PG-127, PoB gives no mine limit, so every skill's active mine limit is 0.** gap, confirmed in code; new in v0.26.0.
  - **Where:** 1.0's `Data/Misc.lua` dropped `base_number_of_remote_mines_allowed` (15 in v0.25.0) with no replacement:
    no game or character constant names a mine limit, and the setup's read has no fallback
    (`pob:Modules/CalcSetup.lua#"modDB:NewMod("ActiveMineLimit""`). No skill of the pin's data carries
    `SkillType.RemoteMined` (v0.26.0's `Data/Skills/`, read 2026-12-16), though ModParser still parses mine lines.
  - **Effect:** every skill's ActiveMineLimit is 0 (v0.25.0: 15), and with it "you gain N% increased area of effect for
    each mine" (`PerStat` ActiveMineLimit). Whether mines exist in 1.0, and what their limit is, is not known (a game
    fact, the upgrade's D-5).
  - **Seen in:** every build; the v0.26.0 upgrade's export diff (T-08), 2026-12-16.
  - **Workaround:** none in the bridge (the user's answer to D-5: the mine limit follows PoB). For a mine build, add
    the limit as a custom modifier once the game's figure is known. `tests/integration/pg126.test.ts` holds a case
    that fails when PoB gives mines a limit again, to re-read this entry.
  - **Upstream:** not checked.

- **PG-128, Prism of Belief's generated list holds a template gem, "Soul Crystal: {0}".** data, confirmed in code and
  by probe; new in v0.26.0, in PG-105's family.
  - **Where:** v0.26.0's gem data holds a gem whose name is a template with a placeholder
    (`pob:Data/Gems.lua#"name = "Soul Crystal: {0}""`), with a skill marked neither an item's nor the tree's. PoB's
    generator renames two such templates, Spectre's and Companion's
    (`pob:Data/Uniques/Special/Generated.lua#"gemData.name = gemData.name:gsub("Spectre: {0}""`), but not this one, so
    Prism of Belief lists "Soul Crystal: {0}" as a variant, with the line "+(1-3) to Level of all Soul Crystal: {0}
    Skills", which PoB itself reads as "… Soul Crystal:  Skills", the placeholder cut out.
  - **Effect:** `lookup_game_data`'s Prism of Belief listed a variant no game item can roll, and its item text held a
    line that names no skill.
  - **Seen in:** the v0.26.0 upgrade's gate (lookupGameData AC-K87, T-18), 2026-12-16.
  - **Workaround:** the lookup drops a generated unique's variant whose name holds a placeholder (`{0}`), as it drops
    an item-only skill's (PG-105; the upgrade's D-7, `pob-api/API/Lookup.lua`'s `isTemplateName`), and renumbers the
    rest. `tests/integration/lookupGameData.test.ts`'s PG-128 case fails once PoB no longer lists the template, so the
    filter can go. Whether a Soul Crystal skill rolls on Prism of Belief under another name is not known (a game fact).
  - **Upstream:** not checked (agents send no requests).

- **PG-129, PoB still lists 40 gems the game took out at 1.0 without its legacy mark: Volatility, Fire Penetration II
  and 38 more.** data, confirmed in code and by the game's patch notes; new in v0.26.0.
  - **Where:** v0.26.0's gem data keeps the Volatility support (`pob:Data/Gems.lua#"SkillGemVolatilitySupport"`, its
    skill `pob:Data/Skills/sup_int.lua#skills.SupportVolatilityPlayer`), Fire Penetration II
    (`pob:Data/Gems.lua#"SkillGemFirePenetrationSupportTwo"`, `pob:Data/Skills/sup_str.lua#skills.SupportFirePenetrationPlayerTwo`)
    and the 38 below, and none of their skills carries `legacy = true`, the mark by which PoB's gem selector hides a gem
    the game no longer has (`pob:Classes/GemSelectControl.lua#"if gemData.grantedEffect.legacy"`). The game's notes for
    Content Update 1.0.0 (https://pathofexile2.com/community/post/683): "The Volatility buff is no longer obtainable. All
    sources of it have been removed, and support gems relating to it will be deleted upon logging in."; "Volatility: Can
    no longer be obtained, and existing items will be deleted upon logging in."; "Fire Penetration II: Can no longer be
    obtained."; and, each "Can no longer be obtained.": Refutation, Admixture, Alignment I, II and III, Armour Break II
    and III (whose line adds "Existing gems now grant the same benefit as Break Endurance, and now have the same family
    as Break Endurance."), Barbs III, Bleed I to IV, Blindside, Bounty II, Brutus' Brain, Catha's Brilliance,
    Commiserate, Crackling Barrier, Excise, Execrate, Incision, Overreach, Persistent Ground III, Pin II and III,
    Pinpoint Critical, Poison I, II and III, Practical Magic II, Reinforced Totems I and II, Remnant Potency III, Rending
    Apex, Syzygy, Upwelling I and II, Urgent Totems III. Each is the same gem key, name and game id in v0.25.0 and
    v0.26.0. PoB dropped Volatility's detonator, Catharsis, and Fire Penetration I (PG-124), but not these.
  - **Effect:** PoB offers all 40 as live gems: before this entry, `lookup_game_data` described them, `list_gems`
    listed them, `suggest_supports` could rank them, `add_gem` and a plan took them without a word, and the advice
    tools judged a build holding one as clean. The golden build (`tests/fixtures/builds/grenadator.xml`) holds three:
    Armour Break III, Persistent Ground III and Fire Penetration II.
  - **Seen in:** the v0.26.0 upgrade's U-15b, from the patch notes (read from a mirror at the user's request),
    2026-12-17. The user chose to mark the 38 too (U-15b's follow-up).
  - **Workaround:** the server treats all 40 as legacy gems (D-384): `pob-api/API/BuildOps.lua`'s `REMOVED_AT_1_0`
    lists them by gem key, each with its line of the notes, `is_legacy_gem` answers yes for them, and
    `legacy_gem_reason` says why ("the game deleted it at 1.0" for Volatility; "the game made it unobtainable at 1.0"
    for the rest, with "and existing copies grant the same benefit as Break Endurance" for Armour Break II and III; each
    ending "which PoB v0.26.0 does not mark (PG-129)"). So the lookups leave them out and name them apart
    (`leftOut.removedGems`), `suggest_supports` and the rule-changer candidates leave them out, `list_gems` flags them,
    `add_gem` and `setup_skill_with_gems` add them with that warning, the advice tools judge a build holding one
    (`get_rule_breaks`' `reason`), and `compile_check` refuses one in a plan unless its group is owned. They are not
    filtered from the gem data: a saved build that holds one still loads and calculates, as in PoB. Whether PoB's effect
    for Armour Break II and III (the gems' v0.25.0 effect, under the family Break Endurance) is the benefit the notes give
    existing copies is not checked (a game fact).
    `tests/integration/ruleBreaks.test.ts`'s PG-129 case fails once PoB drops or marks one, so its key can go.
  - **Not handled:** five more the notes name have their game id under a new name in v0.26.0 (Armour Break I, Inexorable
    Critical I and II, Projectile Acceleration III, Rapid Attacks III: U-3's renames), so they are not removals here, and
    Branching Fissures is no gem of either pin.
  - **Upstream:** not checked (agents send no requests).

- **PG-130, PoB's tooltip rates Flicker Strike's 1.0 line as unmodelled, though PoB models it.** bug, confirmed in
  code and by probe; new in v0.26.0.
  - **Where:** v0.26.0 describes Flicker Strike's two stats in one line, "Teleports and Strikes 2 additional times per
    Power Charge, with 185% more Attack Speed". PoB's describer maps a line to one stat
    (`pob:Modules/StatDescriber.lua#"lineMap[line] = stat"`), here `flicker_strike_repeat_attack_speed_+%_final`,
    which the skill's stat map leaves out. The skill reads the strikes stat
    (`pob:Data/Skills/act_int.lua#additionalStrikes`) and writes the 185% into its own figure
    (`pob:Data/Skills/act_int.lua#"local averageMore = (1 + additionalStrikes) / (1 + additionalStrikes / 3.85)"`).
  - **Effect:** PoB's gem tooltip shows the line red, and `check_model_coverage`, which follows that rule (AC-K13),
    rates it "possibly unmodelled; check config". Both parts are modelled; only the 185% is fixed in PoB's code, so a
    change to it reaches PoB only with a new release.
  - **Seen in:** the v0.26.0 upgrade's U-16 (modelCoverage's Flicker Strike case), 2026-12-16.
  - **Workaround:** read the line as modelled. `tests/integration/modelCoverage.test.ts`'s Flicker Strike case finds
    the line by its text.
  - **Upstream:** not checked (agents send no requests).

- **PG-131, PoB's unique data holds bare mod ids in place of lines: Dreadfist's and Redblade Banner's.** data,
  confirmed in code and by probe; new in v0.26.0.
  - **Where:** v0.26.0's unique text holds five lines that are a mod's id, not its text: Dreadfist's
    `UniqueCriticalsCannotConsumeImpale1` (`pob:Data/Uniques/gloves.lua#"UniqueCriticalsCannotConsumeImpale1"`), where
    v0.25.0 had "Critical Hits cannot Extract Impale"; Redblade Banner's `UniqueEnemiesInPresenceMonsterPower1`
    (`pob:Data/Uniques/shield.lua#"UniqueEnemiesInPresenceMonsterPower1"`), where v0.25.0 had "Enemies in your Presence
    count as having double Power"; The Fallen Formation's `UniqueMaximumValour1` and `UniqueValourAlwaysMaximum1`; and
    the "Pre 0.4.0" variant of Taryn's Shiver, `UniqueColdDamageOnWeapon1`. PoB parses none of them (its mod cache
    maps each to no mod), and its tooltip shows each as an unsupported line. The game's notes for Content Update 1.0.0
    (https://pathofexile2.com/community/post/683) explain two: "The Dreadfist Unique Gloves no longer have the Critical
    Hits cannot Extract Impale modifier, as that is now an automatic consequence of their Critical Hits inflict Impale
    modifier", and Redblade Banner was reworked ("Now grants Redblade Ferocity when your Warcry counts at least 20
    power. Redblade Ferocity is a buff that causes your Shield attacks to always Critically Hit, lasts 8 seconds, and
    cannot be refreshed while active."), a line v0.26.0 does not hold.
  - **Effect:** `lookup_game_data` and the rule-changer candidates list the ids as item lines, and
    `check_model_coverage` rates each "unparsed". Redblade Banner's v0.26.0 data has no line for either its old rule
    or its 1.0 rework, so PoB's Redblade Banner gives only its defences.
  - **Seen in:** the v0.26.0 upgrade's U-17 (the rule-changer index, step 7), 2026-12-16.
  - **Workaround:** none in the server; a line that is an id is ignored as PoB ignores it. The rule-changer index
    (`data/rules/uniques.md`) quotes only Dreadfist's "Critical Hits Impale" and has no Redblade Banner block. For a
    build around the 1.0 Redblade Banner, Redblade Ferocity is a hand calculation until PoB holds the line.
  - **Upstream:** not checked (agents send no requests).

- **PG-132, PoB doesn't parse the 1.0 Fox Idol's line, so other Idols in its Body Armour lose their Bonded modifiers.**
  half-modelled, confirmed in code and by probe; new in v0.26.0.
  - **Where:** v0.26.0's Fox Idol (`pob:Data/ModRunes.lua#"["Fox Idol"] = {"`) reads "Other Idols socketed in this item
    gain the benefits of their Bonded modifiers", where v0.25.0 read "Idols socketed in this item gain …". PoB's parser
    still holds only the old text (`pob:Modules/ModParser.lua#"["idols socketed in this item gain the benefits of their bonded modifiers"]"`),
    so the new line parses to nothing, and the item's flag `SocketedIdolsUseBondedModifiers`, which turns on every
    socketed Idol's Bonded modifier (`pob:Classes/Item.lua#ItemClass:GetActiveModListForSlotNum`), is never set. The game's notes
    for Content Update 1.0.0 (https://pathofexile2.com/community/post/683): "Fox Idol no longer grants the benefits of its
    own Bonded Modifier when socketed into Body Armour."
  - **Effect:** the Fox Idol's own Bonded modifier is off, as in the game, but so is every other Idol's in the same Body
    Armour, which the game grants. Restoring the old flag would not do: it turns on the Fox Idol's own Bonded modifier
    too. The golden build is not affected: its Body Armour holds the Fox Idol and a Soul Core, so its moved figures (Gem
    Quality 36 to 31, through Explosive Grenade's cooldown recovery and the regeneration skills) are the game's.
  - **Seen in:** the v0.26.0 upgrade's U-18 (the golden figures, HG-40), 2026-12-16.
  - **Workaround:** none in the server. A Body Armour with a Fox Idol and another Idol: add the other Idol's Bonded line
    to the item by hand.
  - **Upstream:** not checked (agents send no requests).

- **PG-133, PoB writes a heavy stun buildup for Boneshatter, though its data says it cannot cause one.** bug, confirmed
  in code and by U-18's records; new in v0.26.0.
  - **Where:** v0.26.0's Boneshatter (`pob:Data/Skills/act_str.lua#"skills["BoneshatterPlayer"] = {"`) carries the
    skill stat `cannot_heavy_stun` ("Cannot cause Stun Buildup" in PoB's stat descriptions) in both its stat sets,
    Initial Strike and Shockwave. v0.25.0's Initial Strike had `active_skill_hit_damage_stun_multiplier_+%_final` -100
    instead, which the stat map turns into 100% less heavy stun buildup, so a buildup of 0. `Data/SkillStatMap.lua` has
    no entry for `cannot_heavy_stun`, so the stat makes no mod. The map sets the flag `CannotHeavyStun` only for other
    stats (`pob:Data/SkillStatMap.lua#"["cannot_stun"] = {"` and `support_pin_buildup_pin_instead_of_stun`), and the
    calculation does read it: the buildup is written only for a skill without the flag `"Cannot" .. ailment`
    (`pob:Modules/CalcOffence.lua#"globalOutput[ailment .. "BuildupAvg"] = totalAvgPoiseBuildup"`). So a map entry
    `cannot_heavy_stun = { flag("CannotHeavyStun") }` would give 0.
  - **Other skills with the stat** (v0.26.0's `Data/Skills/`, read 2026-12-16): Wing Blast (`WingBlastPlayer`, both
    stat sets, Wing Blast and Shockwave) and Hollow Focus's Shockwave set (`HollowFocusPlayer`). In v0.25.0 Wing Blast's
    first set and Hollow Focus's Shockwave had the -100 stat; Boneshatter's and Wing Blast's Shockwave sets had
    neither, so v0.25.0 gave them a buildup too. No support or item line carries the stat.
  - **Effect:** HeavyStunBuildupAvg is above 0 for each of these stat sets (0 in v0.25.0 for the three that had the
    -100 stat). It is a displayed figure: no other figure reads it, the golden build has none of these skills, and no
    golden figure moves. The compile's records show it: the schema 6 and 7 ladders and two-stage-count, Boneshatter on
    a Wooden Club.
  - **Seen in:** the v0.26.0 upgrade's U-18 (the golden figures' table, the ladders' records), 2026-12-16.
  - **Workaround:** read a heavy stun buildup of these skills as 0. No patch: the coordinator's call, for a displayed
    figure with no golden effect. A stat-map entry, as above, would correct it.
  - **Upstream:** not checked (agents send no requests).

## Found in M-34's re-check (2026-12-17)

WU-193 (amendment 17 §20, AC-W196) re-read every entry on v0.26.0 and the landing's open items; two of those items are
PoB's. Both were read in code and data, not probed, and neither was checked upstream (no network request).

- **PG-134, a calculation for another skill empties a disabled main group's skill list.** bug, confirmed in code; seen
  on v0.24.0 (the v0.24.0 upgrade's U-10), unchanged on v0.26.0.
  - **Where:** PoB keeps a group's active skills for display in `displaySkillList`, which every MAIN-mode calculation
    on the group's weapon set rewrites (`pob:Modules/CalcSetup.lua#"group.displaySkillList = socketGroupSkillList"`[:2563]). A calculation
    builds a group's skills only when it is that calculation's main group or enabled. After the main calculation, PoB
    builds each other skill's cost in a MAIN-mode calculation of its own (`pob:Modules/Calcs.lua#"calcs.buildActiveSkill(env, mode, skill, uuid)"`[:531]),
    whose main group is that skill's group (`pob:Modules/Calcs.lua#"local skillOverride = socketGroup and getSocketGroupOverride("`[:481]). So when the main group is
    disabled and another skill on its set is built afterwards (a weapon's default attack is enough), the last
    calculation leaves the main group's list empty, though the main calculation holds its skills.
  - **Effect:** a reader of `displaySkillList` finds no active skill in the main group: PoB's own main-skill dropdown
    (`pob:Modules/Build.lua#"local displaySkillList = mainSocketGroup["displaySkillList"..suffix]"`) and, before U-10, our compile's
    minion selection ("socket group 2 has no active skill", `tests/integration/compileMinion.test.ts`'s disabled
    Pounce). The figures are unaffected.
  - **Workaround:** in the bridge since U-10: `pob-api/API/BuildOps.lua`'s `main_group_skills` reads the main
    calculation's skills of the main group and falls back to the list.
- **PG-135, the 1_0 tree's attribute passives lack the options Traveller's Wisdom unlocks.** data, confirmed in data;
  since v0.25.0 (the v0.25.0 upgrade's U-8 found it).
  - **Where:** Traveller's Wisdom (node 46454, a Pathfinder notable) says on both trees "Attribute Passive Skills can
    instead grant 5% increased Damage", "… 5% increased Armour, Evasion and Energy Shield" and "… 5% increased Cost
    Efficiency" (`pob:TreeData/1_0/tree.lua#nodes.46454.stats`[:112085-112087]). On 0_4 and 0_5 each attribute passive holds those
    three options beside Strength, Dexterity and Intelligence, each `unlockedBy` 46454
    (`pob:TreeData/0_5/tree.lua#nodes.722.options.4.unlockedBy`[:26466-26468]; 879 in 0_5's data), which PoB offers once the notable is
    allocated (`pob:Classes/PassiveSpec.lua#PassiveSpecClass:IsUnlockedAttributeForNodeId`). The 1_0 tree's 305 attribute passives hold only the
    three attributes (`pob:TreeData/1_0/tree.lua#nodes.722.options`[:27506-27531]) and no `unlockedBy`, so on 1_0 the notable unlocks
    nothing.
  - **Effect:** on the 1_0 tree a Pathfinder can't take Damage, Defences or Cost Efficiency on an attribute passive;
    PoB reads the notable as giving nothing. On 0_5, where our fixtures and plans stay, PoB offers them, and the bridge
    refuses them by name on every tree until an amendment designs the choice (`pob-api/API/BuildOps.lua`'s
    `attribute_option_refusal`, the v0.25.0 upgrade's U-8), so the gap changes nothing we write today; it matters once fixtures move to 1_0 or the choice is designed.
  - **Not verified:** whether the game's 1.0 attribute passives still offer the options. The notable's 1.0 text says
    they do, so this reads as a gap in PoB's 1_0 export, not a rule change.
  - **Workaround:** none on 1_0; a custom modifier for the chosen bonuses.

## Data: missing, out of range, or stale

- **PG-41, rolls above PoB's data range.** data, reported. Each has to be typed in:
  - Widowhail 280% against PoB's (150-250)% (`pob:Data/Uniques/bow.lua#"(150-250)% increased"`[:125]);
  - Chober Chaber +4 against +(2-3) (`pob:Data/Uniques/mace.lua#"{variant:3}+(2-3) to"`[:185]), likely a corruption;
  - Fireflower +6 against +(1-4), and Sunsplinter +4 against +(1-3).

  Re-read on v0.26.0 (M-34, data): the ranges are unchanged; Sunsplinter's is now a choice of variants at fixed
  levels 1, 2 and 3.
- **PG-42, mutated (Vaal) uniques aren't in the unique data.** data, reported. They import as mutated lines
  (`pob:Classes/Item.lua#possibleLineFlags`[:799]). Seen in the Mana Flare Shaman's Rathpith Globe.
- **PG-43, uniques missing from the data.** data, reported; re-read on v0.26.0 (M-34, data): mostly changed.
  - Loreweave: now generated by PoB (`pob:Data/Uniques/Special/Generated.lua#"local name = modName:match("^UniqueLoreweave(.+)$")"`[:260]),
    in v0.25.0's tree too.
  - The Runemastered Olrovasara (`pob:Data/Uniques/mace.lua#"Olrovasara"`[:81] has two variants): PoB now offers a
    unique's Runeforged and Runemastered bases as variants (`pob:Modules/ItemTools.lua#itemLib.addRuneforgingBaseVariants`[:191],
    the bases from `Data/VerisiumCrafts.lua`, "Runemastered Torment Club" among them).
  - Tasalio's per-stack lines: 1.0 made Tasalio a support gem, Tasalio's Rhythm, which has no per-stack stat; nothing
    is missing for 1.0.
- **PG-44, values that lag the live game.** data, reported; re-read on v0.26.0 (M-34, data):
  - The Mhacha's Gift: 3 feathers in game, 2 in PoB on 0.5; the 1_0 tree has 3, the game's, and 0_5 keeps 2 (PG-16);
  - Midnight Zenith's level requirement: 18 on screen, 55 in data on 0.5; v0.26.0's grant, level 11, requires 41
    (level 20: 90), not re-checked against the 1.0 game;
  - Dialla's Desire quality: 10% on screen in 0.4, 5% in PoB (possibly a patch change); still 5%.
- **PG-45, rate caps aren't in the data.** data, reported. Inner Turmoil's Volatility cap (one stack per
  0.1 s) has no number. Re-read on v0.26.0 (M-34, tree data): 1.0 removed Volatility and the notable with it (absent
  from the 1_0 tree; PG-129 is Volatility's gem); 0_5 keeps it unchanged, and PoB models no Volatility on either.

## Ours: our bridge and lookup

- **PG-46, the lookup is blind to Gemling quality effects.** ours, confirmed. `describeStatSet` passes only level
  and quality, and `qualityLines` reads only `qualityStats` (`pob-api/API/Lookup.lua`). Idea I5.
- **PG-47, the compiler never uses Count.** ours, confirmed. Every group is created with Full DPS off
  (`pob-api/API/Compile.lua:632`), and nothing sets `groupCount`. Amendment 3 changes this.
- **PG-48, the lookup's search is limited.** ours, confirmed earlier:
  - mechanic search is a substring match capped at 20–30 results;
  - it doesn't search item-base implicits (I7).
- **PG-49, coverage gives Mirage Archer a false all-clear.** ours, reported (I2).

## Earlier, from the design brief (2026-10-07)

- **PG-50, Blood Hunt's explosion** isn't modelled, and Blood Loss mods are dropped by the parser. Confirmed in M-34
  on v0.26.0 (Blood Hunt's stats have no map; the Blood Loss lines are unparsed or partly parsed);
  this motivated the build-guide workflow's "don't trust engine rankings alone" rule.
