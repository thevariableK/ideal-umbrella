# Gems: the rule changers

The rule-changer index's gem file (amendment 8, D-401), written from the pinned Path of Building 2 (v0.26.0) game
text. One block per gem whose text changes how a standard mechanic works, among the gems whose text holds a
rule-change phrase (`rules-index.mjs candidates`); gems PoB marks legacy are left out. Grep it by mechanic or
family; never read it whole.

A block: the heading names the gem, its kind (support, skill, spirit or meta gem) and its tier (0 where PoB's
data gives none, as for Lineage supports and skills a passive or an item grants); `Rule` says the
rule it changes; `Lines` quotes the lines that change it; `Creates` and `Pays off on` use `vocabulary.md`'s
families; `Penalties` quotes its explicit penalty lines; `PoB models it` comes from `check_model_coverage` on the
gem as a whole (`yes` every line it checks fully parsed and no flag, `no` none fully parsed or no line to check,
`partly` between).

### Abyssal Apparition (skill gem, tier 0)
- Id: abyssal-apparition
- Rule: Casting a damaging Spell consumes a Power Charge to trigger an Abyssal Apparition that casts the same Spell for you.
- Lines: "Consume a Power Charge when you cast a damaging Spell to trigger an Abyssal Apparition who will also cast that same Spell for you. Does not work with Channelling Spells, Spells with a Cooldown, Triggered Spells, Spells granted by items, or Spells which already consume a Power Charge. This Skill is not directly Supportable."
- Creates: none | Pays off on: power-charge
- Penalties: "Spells cast by Apparition deal 50% less Damage"
- PoB models it: no

### Adhesive Grenades I (support gem, tier 2)
- Id: adhesive-grenades-i
- Rule: Supported Grenades don't bounce; they stop where they first land.
- Lines: "Supports Grenade Skills. Grenades from Supported Skills do not bounce, instead halting movement where they initially land."
- Creates: none | Pays off on: none
- Penalties: none
- PoB models it: no

### Adhesive Grenades II (support gem, tier 3)
- Id: adhesive-grenades-ii
- Rule: Supported Grenades don't bounce; they stop where they first land, and deal more damage the longer they stay halted.
- Lines: "Supports Grenade Skills. Grenades from Supported Skills do not bounce, instead halting movement where they initially land, and deal more damage the longer they've been halted."
- Creates: none | Pays off on: none
- Penalties: none
- PoB models it: partly

### Ahn's Citadel (support gem, tier 0)
- Id: ahns-citadel
- Rule: Supported wall skills create their walls along a Fissure instead of a line.
- Lines: "Walls from Supported Skills are created along a Fissure instead"
- Creates: none | Pays off on: none
- Penalties: none
- PoB models it: no

### Artillery Ballista (skill gem, tier 7)
- Id: artillery-ballista
- Rule: Modifiers to the number of Projectiles add Hits per salvo instead.
- Lines: "Hits 4 times per salvo Modifiers to number of Projectiles fired instead apply to number of Hits per salvo"
- Creates: none | Pays off on: projectile
- Penalties: none
- PoB models it: partly

### Astral Projection (support gem, tier 3)
- Id: astral-projection
- Rule: Supported Nova skills happen at the targeted location instead of around you.
- Lines: "Supported Skills Cast at the targeted location instead of around you"
- Creates: none | Pays off on: none
- Penalties: none
- PoB models it: yes

### Atalui's Bloodletting (support gem, tier 0)
- Id: ataluis-bloodletting
- Rule: Supported skills pay part of their Mana cost in Life and gain part of that Life cost as extra Physical damage.
- Lines: "Supports any Skill, turning a portion of its Mana cost into a Life cost. Supported Skills also Gain a portion of their Life cost as extra Physical damage. Cannot Support Skills which reserve Spirit."
- Creates: damage-conversion | Pays off on: life
- Penalties: none
- PoB models it: yes

### Atziri's Communion (support gem, tier 0)
- Id: atziris-communion
- Rule: Supported Persistent skills reserve Life instead of Spirit.
- Lines: "Supports Persistent Skills, making them Reserve Life instead of Spirit. Cannot Support Skills which create Minions."
- Creates: none | Pays off on: life
- Penalties: none
- PoB models it: yes

### Ballistics (support gem, tier 0)
- Id: ballistics
- Rule: Increases and reductions to Projectile speed also apply to the supported skills' Projectile damage.
- Lines: "Increases and reductions to Projectile speed also apply to Projectile Damage with Supported Skills"
- Creates: none | Pays off on: projectile
- Penalties: none
- PoB models it: yes

### Battershout (support gem, tier 1)
- Id: battershout
- Rule: Supported Warcries consume Fully Broken Armour to set off Physical explosions, but can't Break Armour themselves.
- Lines: "Supports Warcry Skills. Supported Skills Consume Fully Broken Armour to trigger Physical damage explosions on targets within their range but cannot themselves Break Armour. "
- Creates: area | Pays off on: armour-break
- Penalties: "Supported Skills cannot Break Armour"
- PoB models it: partly

### Black Powder Blitz (spirit gem, tier 0)
- Id: black-powder-blitz
- Rule: Replaces your Dodge Roll with an explosive leap that Blinds and Ignites enemies where you left.
- Lines: "Replaces your dodge roll with an explosive-assisted leap, firing off a round from your prosthetic cannon leg that Blinds and Ignites enemies in the area you escape from. The explosion will cause any Grenades in its area of effect to also explode.", "Always Ignites"
- Creates: ignite, blind | Pays off on: on-dodge
- Penalties: none
- PoB models it: partly

### Breachlord's Amalgam (support gem, tier 0)
- Id: breachlords-amalgam
- Rule: Supported Projectile skills gain a cooldown, and their Projectiles Return, Piercing on the way.
- Lines: "Supports Lightning or Cold Skills you use yourself which fire Projectiles and do not already have Cooldowns, adding a Cooldown and making the Projectiles return, piercing through targets as they do so."
- Creates: projectile | Pays off on: none
- Penalties: none
- PoB models it: partly

### Burst Nova (support gem, tier 4)
- Id: burst-nova
- Rule: Supported Projectile skills fire extra Projectiles in a circle, for less damage and a cooldown.
- Lines: "Supports Projectile Skills, making them fire extra Projectiles in a circle, at the cost of damage and gaining a Cooldown. Does not Support Skills which rain down Projectiles from above. Cannot Support Skills which already have a Cooldown."
- Creates: projectile | Pays off on: none
- Penalties: "Supported Skills deal 50% less Damage"
- PoB models it: partly

### Chaotic Freeze (support gem, tier 3)
- Id: chaotic-freeze
- Rule: Targets taking damage over time from the supported Spells' Debuffs build Freeze from Chaos damage Hits of any source.
- Lines: "Supports Spells that deal non-Ailment Chaos damage over time. targets taking damage over time from Debuffs caused by Supported Skills will suffer Freeze build up from Chaos damage Hits from any source. Cannot Support Skills used by Minions."
- Creates: freeze | Pays off on: none
- Penalties: none
- PoB models it: yes

### Cirel's Cultivation (support gem, tier 0)
- Id: cirels-cultivation
- Rule: You can have only one of the supported Totem, which grows stronger with each allied Totem near it.
- Lines: "Supports Skills which create Totems, preventing you from having more than one of that Totem but granting significant benefits for Supported Totems based how many allied Totems are near them. Does not Support Skills used by Minions.", "Supported Skills can only have one active Totem"
- Creates: none | Pays off on: totem
- Penalties: "Supported Skills can only have one active Totem"
- PoB models it: no

### Combat Frenzy (spirit gem, tier 8)
- Id: combat-frenzy
- Rule: Freezing, Electrocuting or Pinning an enemy grants a Frenzy Charge, at most once every few seconds.
- Lines: "While active, grants you a Frenzy Charge when you Freeze, Electrocute or Pin an enemy. This can only occur once every few seconds."
- Creates: frenzy-charge | Pays off on: freeze, electrocute, pin
- Penalties: none
- PoB models it: partly

### Creeping Chill (support gem, tier 1)
- Id: creeping-chill
- Rule: Ice Crystals from the supported skill consume a Power Charge to create Chilled Ground, which Chills from the Crystal's Life.
- Lines: "Supports any Skill that creates Ice Crystals, causing that Skill to consume a Power Charge if possible to create Chilled Ground around the Crystal. Cannot Support Skills that already consume Power Charges.", "Created Chilled Ground Chills as though dealing damage equal to 100% of the Ice Crystal's maximum Life"
- Creates: chilled-ground | Pays off on: power-charge
- Penalties: none
- PoB models it: partly

### Crystalline Shards (support gem, tier 1)
- Id: crystalline-shards
- Rule: Explosions of Ice Crystals from the supported skill Impale, with Cold damage counted as Physical.
- Lines: "Supports Skills which create Ice Crystals. Damaging Explosions caused by Ice Crystals from Supported Skills will Impale targets.", "Ice Crystals created by Supported Skills can Impale with Cold Damage as though it was Physical"
- Creates: none | Pays off on: none
- Penalties: "Supported Skills cannot Extract Impale"
- PoB models it: no

### Delayed Reaction (support gem, tier 4)
- Id: delayed-reaction
- Rule: Supported Hazards can trigger only when created or when their duration ends, and deal more damage.
- Lines: "Supports Skills which create Hazards, causing those Hazards to only be able to trigger immediately after creation or at the end of their duration. Created Hazards have significantly lowered duration, and deal more damage."
- Creates: none | Pays off on: none
- Penalties: none
- PoB models it: partly

### Einhar's Beastrite (support gem, tier 0)
- Id: einhars-beastrite
- Rule: Supported Strikes' Killing Blows on Rare monsters grant you two of their Modifiers for 300 seconds, but the Strikes can damage only enemies on Low Life.
- Lines: "Supports Melee Strike Skills, causing them to steal a Modifier from Rare monsters they kill for a lengthy duration, but preventing them from damaging targets that are not on Low Life. Cannot Support Skills used by Minions.", "Killing Blows from Supported Strike Skills against Rare monsters grant two of their Modifiers for 300 seconds"
- Creates: none | Pays off on: on-kill
- Penalties: "Supported Skills can only Damage Low Life Enemies"
- PoB models it: no

### Elemental Discharge (support gem, tier 3)
- Id: elemental-discharge
- Rule: Supported Spells consume Elemental Ailments on Hit to trigger a Discharge of the matching Elements.
- Lines: "Supports any Spell that Hits, causing it to Consume Elemental Ailments on hit to trigger an Elemental Discharge. Cannot Support Skills used by Minions or Skills which already Consume Elemental Ailments.", "Only deals Damage of Elements matching Consumed Ailments Deals no Damage of other Damage Types"
- Creates: none | Pays off on: ignite, chill, freeze, shock, electrocute
- Penalties: "Supported Skills Cannot inflict Freeze, Shock or Ignite"
- PoB models it: partly

### Embitter (support gem, tier 2)
- Id: embitter
- Rule: Any extra damage the supported skills would gain as another type is gained as extra Cold damage instead.
- Lines: "If Supported Skills would gain extra Damage of any Type other than Cold, they gain extra Cold Damage instead"
- Creates: damage-conversion | Pays off on: none
- Penalties: none
- PoB models it: yes

### Enraged Warcry I (support gem, tier 4)
- Id: enraged-warcry-i
- Rule: Supported Warcries spend Rage instead of an Endurance Charge to bypass their cooldown.
- Lines: "Supported Warcries spend 20 Rage to bypass their Cooldown, instead of an Endurance Charge"
- Creates: none | Pays off on: rage, cooldown
- Penalties: none
- PoB models it: no

### Enraged Warcry II (support gem, tier 5)
- Id: enraged-warcry-ii
- Rule: Supported Warcries spend Rage instead of an Endurance Charge to bypass their cooldown.
- Lines: "Supported Warcries spend 15 Rage to bypass their Cooldown, instead of an Endurance Charge"
- Creates: none | Pays off on: rage, cooldown
- Penalties: none
- PoB models it: no

### Esh's Prowess (support gem, tier 0)
- Id: eshs-prowess
- Rule: Supported Lightning skills roll only the minimum or the maximum of their Lightning damage.
- Lines: "Supported Skills only roll the minimum or maximum Damage value for Lightning Damage"
- Creates: luck | Pays off on: none
- Penalties: none
- PoB models it: partly

### Extraction (support gem, tier 3)
- Id: extraction
- Rule: Supported Spells you cast yourself sacrifice part of your Life when used, for extra Chaos damage.
- Lines: "Supports Spells you cast yourself which cause Damaging Hits. Using Supported Spells will cause you to Sacrifice a portion of your Life on use, gaining extra Chaos damage in exchange."
- Creates: damage-conversion | Pays off on: life
- Penalties: none
- PoB models it: partly

### Flame Pillar (support gem, tier 0)
- Id: flame-pillar
- Rule: Supported skills consume Ignite on Hit to raise pillars of flame, but can't Ignite themselves.
- Lines: "Supports any Skill you use yourself which Hits. Supported Skills Consume Ignite on Hit to create pillars of flame, but cannot themselves inflict Ignite. Cannot Support Skills which already Consume Ignite, or Skills used by Minions."
- Creates: none | Pays off on: ignite
- Penalties: "Supported Skills cannot Ignite"
- PoB models it: partly

### Fortress I (support gem, tier 1)
- Id: fortress-i
- Rule: Supported wall skills create their walls in a circle instead of a line, for less Hit damage.
- Lines: "Walls from Supported Skills are created in a Circle instead"
- Creates: none | Pays off on: none
- Penalties: "Supported Skills deal 40% less damage with Hits"
- PoB models it: partly

### Fortress II (support gem, tier 3)
- Id: fortress-ii
- Rule: Supported wall skills create their walls in a circle instead of a line, for less Hit damage.
- Lines: "Walls from Supported Skills are created in a Circle instead"
- Creates: none | Pays off on: none
- Penalties: "Supported Skills deal 30% less damage with Hits"
- PoB models it: partly

### Guatelitzi's Ablation (support gem, tier 0)
- Id: guatelitzis-ablation
- Rule: Supported Offerings Sacrifice a quarter of your Life on use, grant you a Power Charge every 4 seconds while their spikes persist, and when one dies you Regenerate Life and Mana for as long as it was alive.
- Lines: "Supported Skills Sacrifice 25% of Life on use", "Offerings from Supported Skills grant you a Power Charge every 4 seconds", "When an Offering from Supported Skills dies, Regenerate 5% of your Life and Mana per second, for as long as that Offering was alive"
- Creates: power-charge, recovery | Pays off on: life, duration
- Penalties: "Supported Skills Sacrifice 25% of Life on use"
- PoB models it: no

### Heightened Accuracy II (support gem, tier 3)
- Id: heightened-accuracy-ii
- Rule: Supported Attacks never miss enemies on Full Life.
- Lines: "Supported Skills Always Hit Enemies on full Life"
- Creates: accuracy | Pays off on: none
- Penalties: none
- PoB models it: partly

### Hit and Run (support gem, tier 4)
- Id: hit-and-run
- Rule: The supported Attack can be used only after you move a certain distance, with much more Skill Speed.
- Lines: "Supports Attack Skills you use yourself. Supported Skills can only be used after you have moved a certain distance, but have massively increased Skill Speed. Cannot Support Skills which have a Cooldown or an existing Usage Condition."
- Creates: none | Pays off on: moving
- Penalties: none
- PoB models it: partly

### Infernal Legion I (support gem, tier 2)
- Id: infernal-legion-i
- Rule: Supported Minions Ignite themselves and nearby enemies, the Ignite based on the Minion's Life.
- Lines: "Supports Skills which create damageable Minions, causing them and targets near them to Ignite. The damage of the Ignite is based on the Life of the Supported Minion.", "Minions from Supported Skills Ignite Enemies within a radius of 1.5 metres as though dealing Base Fire Damage equal to 10% of Minion's Maximum Life"
- Creates: ignite | Pays off on: none
- Penalties: none
- PoB models it: partly

### Infernal Legion II (support gem, tier 5)
- Id: infernal-legion-ii
- Rule: Supported Minions Ignite themselves and nearby enemies, the Ignite based on the Minion's Life.
- Lines: "Supports Skills which create damageable Minions, causing them and targets near them to Ignite. The damage of the Ignite is based on the Life of the Supported Minion.", "Minions from Supported Skills Ignite Enemies within a radius of 2 metres as though dealing Base Fire Damage equal to 10% of Minion's Maximum Life"
- Creates: ignite | Pays off on: none
- Penalties: none
- PoB models it: partly

### Innocence's Ambition (support gem, tier 0)
- Id: innocences-ambition
- Rule: The first Projectiles of supported skills always Pierce Ignited enemies, but the skills can't Ignite themselves.
- Lines: "Supports Projectiles Skills. Initial Projectiles created by Supported Skills will always Pierce Ignited targets, but Supported Skills cannot inflict Ignite themselves."
- Creates: projectile | Pays off on: ignite
- Penalties: "Supported Skills cannot Ignite"
- PoB models it: partly

### Lifetap (support gem, tier 2)
- Id: lifetap
- Rule: Supported skills cost Life instead of Mana.
- Lines: "Supports any Skill, turning its Mana cost into a Life cost. Cannot Support Skills which reserve Spirit."
- Creates: none | Pays off on: life
- Penalties: none
- PoB models it: yes

### Malady (support gem, tier 0)
- Id: malady
- Rule: Supported skills swap their base chances: base Poison chance sets the Bleeding chance and base Bleeding chance the Poison chance.
- Lines: "Chance to inflict Bleeding with Supported Skills is calculated from their base chance to Poison instead", "Chance to Poison with Supported Skills is calculated from their base chance to inflict Bleeding instead"
- Creates: bleed, poison | Pays off on: none
- Penalties: none
- PoB models it: no

### Minion Pact I (support gem, tier 1)
- Id: minion-pact-i
- Rule: Supported skills drain Life from one of your Minions when used, for more damage.
- Lines: "Supports damaging Skills you use yourself, draining the life from one of your Minions on use in order to boost the Skill's damage. Only takes effect if you have a Minion with enough Life to drain the full amount."
- Creates: none | Pays off on: none
- Penalties: none
- PoB models it: yes

### Minion Pact II (support gem, tier 4)
- Id: minion-pact-ii
- Rule: Supported skills drain Life from one of your Minions when used, for more damage.
- Lines: "Supports damaging Skills you use yourself, draining the life from one of your Minions on use in order to boost the Skill's damage. Only takes effect if you have a Minion with enough Life to drain the full amount."
- Creates: none | Pays off on: none
- Penalties: none
- PoB models it: yes

### Momentum (support gem, tier 2)
- Id: momentum
- Rule: Supported skills deal more damage if you move far enough while using them.
- Lines: "Supports any damaging Skill that you use yourself, causing it to deal more damage if you move a sufficient distance while using the Skill. Teleportation does not count towards the distance travelled."
- Creates: none | Pays off on: moving
- Penalties: none
- PoB models it: yes

### Nova Projectiles (support gem, tier 2)
- Id: nova-projectiles
- Rule: Supported Projectile skills fire their Projectiles in a circle.
- Lines: "Supports Projectile Skills, making them fire Projectiles in a circle. Does not Support Skills which rain down Projectiles from above."
- Creates: projectile | Pays off on: none
- Penalties: none
- PoB models it: no

### Oisin's Oath (support gem, tier 0)
- Id: oisins-oath
- Rule: Mana Leech from supported skills recovers from Elemental damage instead of Physical.
- Lines: "Mana Leech from Supported Skills recovers based on Elemental Damage Types instead of Physical Damage"
- Creates: leech | Pays off on: none
- Penalties: none
- PoB models it: yes

### Perpetual Charge (support gem, tier 1)
- Id: perpetual-charge
- Rule: Supported skills that consume Charges may keep each Charge while still gaining its benefit.
- Lines: "Supported Skills have 25% chance to not remove Charges but still count as consuming them"
- Creates: none | Pays off on: endurance-charge, frenzy-charge, power-charge
- Penalties: none
- PoB models it: no

### Persistent Ground II (support gem, tier 5)
- Id: persistent-ground-ii
- Rule: Ground Surfaces from supported skills last much longer and end only when their duration expires.
- Lines: "Supports Skills which create Ground Surfaces, causing created Surfaces to last much longer and only end when their duration expires."
- Creates: none | Pays off on: chilled-ground, shocked-ground, ignited-ground, other-ground
- Penalties: none
- PoB models it: no

### Pin (support gem, tier 1)
- Id: pin
- Rule: Supported skills' Physical damage Pins, their Stun buildup modifiers apply to Pin buildup instead, and they can't Stun.
- Lines: "Modifiers to Stun Buildup for Supported Skills instead apply to Pin Buildup Supported Skills cannot cause Stun Buildup", "Physical Damage from Supported Skill is Pinning"
- Creates: pin | Pays off on: stun
- Penalties: "Modifiers to Stun Buildup for Supported Skills instead apply to Pin Buildup Supported Skills cannot cause Stun Buildup"
- PoB models it: partly

### Pinnacle of Power (skill gem, tier 0)
- Id: pinnacle-of-power
- Rule: Consumes all Power Charges for Elemental damage and the ability to inflict Elemental Ailments with other damage types.
- Lines: "Consume all Power Charges to master the elements, gaining Elemental Damage and the ability to apply Elemental Ailments with other damage types. Can only be used while you have maximum Power Charges."
- Creates: ignite, chill, freeze, shock | Pays off on: power-charge
- Penalties: none
- PoB models it: partly

### Powered by Verisium (skill gem, tier 0)
- Id: powered-by-verisium
- Rule: Spends Ward to make Verisium Infusions, which can be used in place of any Elemental Infusion.
- Lines: "Spends Ward to generate Verisium Infusions, which can be used in place of any Elemental Infusions."
- Creates: infusion | Pays off on: ward
- Penalties: none
- PoB models it: no

### Rageforged II (support gem, tier 5)
- Id: rageforged-ii
- Rule: Supported skills spend Rage for more damage, sometimes without spending it.
- Lines: "Supports any damaging Skill that you use or Trigger yourself, causing it to spend Rage to deal more damage, with a chance to skip spending Rage while still benefitting as though it had. If you don't have enough Rage to spend, the damage bonus will not apply."
- Creates: none | Pays off on: rage
- Penalties: none
- PoB models it: partly

### Ratha's Assault (support gem, tier 0)
- Id: rathas-assault
- Rule: Supported Crossbow Ammunition skills can't reload normally; they load bolts when you Dodge Roll.
- Lines: "Supports Crossbow Ammunition Skills, causing them to load multiple extra bolts and Attack faster. Supported Skills cannot Reload normally, instead loading bolts when you Dodge Roll."
- Creates: none | Pays off on: on-dodge
- Penalties: "Supported Crossbow Ammunition Skills cannot Reload"
- PoB models it: no

### Retaliate II (support gem, tier 4)
- Id: retaliate-ii
- Rule: Supported Melee Attacks Stun as though they dealt more damage the fuller your own Stun bar is.
- Lines: "Hits from Supported Skills Stun Enemies as though dealing more Damage equivalent to the current percentage of your Stun Bar"
- Creates: stun | Pays off on: none
- Penalties: none
- PoB models it: no

### Sacrifice (spirit gem, tier 14)
- Id: sacrifice
- Rule: Your undead Reviving Minions can be used in place of Corpses, but they Revive more slowly.
- Lines: "Skills can use your Undead Reviving Minions in place of Corpses Minions Revive 40% more slowly"
- Creates: corpse | Pays off on: minion-revive
- Penalties: "Skills can use your Undead Reviving Minions in place of Corpses Minions Revive 40% more slowly"
- PoB models it: yes

### Sacrificial Lamb II (support gem, tier 3)
- Id: sacrificial-lamb-ii
- Rule: Minions from the supported skill always count as Detonatable, and your skills that target Minions pick them first.
- Lines: "Supports Skills which create Minions, causing your Skills which can target Minions to prioritise targeting Minions from the Supported Skill before your other Minions where possible, as well as causing them to always be considered Detonatable.", "Minions created by Supported Skills are always considered to be Detonatable"
- Creates: minion-death | Pays off on: none
- Penalties: none
- PoB models it: no

### Selfless Remnants (support gem, tier 5)
- Id: selfless-remnants
- Rule: Remnants from supported skills affect allies in your Presence instead of you.
- Lines: "Remnants from Supported Skills affect Allies in your Presence instead of you when collected"
- Creates: none | Pays off on: remnant
- Penalties: none
- PoB models it: yes

### Seraph's Heart (support gem, tier 0)
- Id: seraphs-heart
- Rule: While the supported Persistent Buff is active, enemies may calculate their Hits as though your Resistances were 90%.
- Lines: "Supports Persistent Buff Skills, providing a chance for targets to calculate their Hits as though your Resistances were 90% while the Skill is active."
- Creates: none | Pays off on: none
- Penalties: none
- PoB models it: no

### Shard Scavenger (spirit gem, tier 8)
- Id: shard-scavenger
- Rule: Consuming Freeze, Shock, Ignite or Fully Broken Armour reloads your Crossbow, restores a Grenade cooldown use and briefly stops Crossbow Attacks from spending bolts.
- Lines: "While active, Consuming Freeze, Shock, Ignite, or Fully Broken Armour on an enemy Reloads your Crossbow, restores one cooldown use for your Grenades and grants a Buff causing Crossbow Attacks to not consume bolts for a duration. This can only occur once every few seconds."
- Creates: none | Pays off on: freeze, shock, ignite, armour-break
- Penalties: none
- PoB models it: yes

### Sin's Lament (support gem, tier 0)
- Id: sins-lament
- Rule: Projectiles of supported skills always Fork when the first one Hits a Frozen enemy, but the skills can't build Freeze.
- Lines: "Supports Skills which can fire Projectiles. Projectiles from Supported Skills always Fork when the initial Projectile Hits a Frozen target, but Supported Skills cannot build up Freeze themselves."
- Creates: projectile | Pays off on: freeze
- Penalties: "Supported Skills cannot cause Freeze buildup"
- PoB models it: partly

### Spar (support gem, tier 0)
- Id: spar
- Rule: Supported Melee Attacks Stun as though they dealt more damage the fuller your own Stun bar is.
- Lines: "Hits from Supported Skills Stun Enemies as though dealing more Damage equivalent to the current percentage of your Stun Bar"
- Creates: stun | Pays off on: none
- Penalties: none
- PoB models it: no

### Splinter Totem I (support gem, tier 3)
- Id: splinter-totem-i
- Rule: You can have only one of the supported Totem, but it splinters into weaker copies after each Attack or Spell.
- Lines: "Supports Skills which create Totems, preventing having more than one active Totem but causing that Totem to splinter into smaller versions of itself after it uses an Attack or Spell, with each Totem becoming less effective. Each splintered Totem can further splinter, up to a maximum. Does not Support Skills used by Minions. Only one Totem can be splintering at a time.", "Supported Skills can only have one active Totem"
- Creates: totem | Pays off on: none
- Penalties: "Supported Skills can only have one active Totem", "Totems created by Supported Skills have 20% less area of effect for each time they have splintered", "Totems created by Supported Skills deal 20% less damage for each time they have splintered"
- PoB models it: no

### Splinter Totem II (support gem, tier 5)
- Id: splinter-totem-ii
- Rule: You can have only one of the supported Totem, but it splinters into weaker copies after each Attack or Spell.
- Lines: "Supports Skills which create Totems, preventing having more than one active Totem but causing that Totem to splinter into smaller versions of itself after it uses an Attack or Spell, with each Totem becoming less effective. Each splintered Totem can further splinter, up to a maximum. Does not Support Skills used by Minions. Only one Totem can be splintering at a time.", "Supported Skills can only have one active Totem"
- Creates: totem | Pays off on: none
- Penalties: "Supported Skills can only have one active Totem", "Totems created by Supported Skills have 15% less area of effect for each time they have splintered", "Totems created by Supported Skills deal 15% less damage for each time they have splintered"
- PoB models it: no

### Stormchain (support gem, tier 0)
- Id: stormchain
- Rule: Supported skills always Chain when they first Hit a Shocked enemy, but can't Shock.
- Lines: "Supports Projectile Skills and Skills which can Chain. Supported Skills always Chain when initially Hitting a Shocked target, but cannot themselves inflict Shock. Does not Support Skills which cannot Chain."
- Creates: projectile | Pays off on: shock
- Penalties: "Supported Skills Cannot inflict Shock"
- PoB models it: partly

### Tame Beast (spirit gem, tier 7)
- Id: tame-beast
- Rule: A Rare Beast you defeat while it is engulfed is captured, and the gem then summons it as a Reviving Companion.
- Lines: "Conjure Azmeri wisps to engulf a Rare Beast for a duration, Hindering them. If you defeat the Beast while it is engulfed in wisps, it will be captured by this gem, transforming the gem to instead allow you to summon the Beast as a Reviving Companion."
- Creates: companion | Pays off on: none
- Penalties: none
- PoB models it: partly

### Uhtred's Augury (support gem, tier 0)
- Id: uhtreds-augury
- Rule: The supported skill gains levels only while exactly two other Support Gems support it.
- Lines: "Supports Skills which have levels, granting them many additional levels as long as exactly two other Support Gems are Supporting the Skill."
- Creates: none | Pays off on: support-gem
- Penalties: none
- PoB models it: yes

### Uhtred's Exodus (support gem, tier 0)
- Id: uhtreds-exodus
- Rule: The supported skill gains many levels only while no other Support Gem supports it.
- Lines: "Supports Skills which have levels, granting them many additional levels as long as no other Support Gems are Supporting the Skill."
- Creates: none | Pays off on: support-gem
- Penalties: none
- PoB models it: yes

### Uhtred's Omen (support gem, tier 0)
- Id: uhtreds-omen
- Rule: The supported skill gains levels only while exactly one other Support Gem supports it.
- Lines: "Supports Skills which have levels, granting them many additional levels as long as exactly one other Support Gem is Supporting the Skill."
- Creates: none | Pays off on: support-gem
- Penalties: none
- PoB models it: yes

### Wild Protector (spirit gem, tier 0)
- Id: wild-protector
- Rule: The Bear Spirit doesn't count toward your Companion limit.
- Lines: "Call upon a Bear Spirit Companion to maul your foes. The Bear Spirit leaps at enemies to Maim them, Leeches Life with its slam, and periodically roars to Intimidate enemies. The Bear Spirit does not count toward your Companion limit."
- Creates: companion, minion-count | Pays off on: none
- Penalties: none
- PoB models it: no

### Garukhan's Resolve (support gem, tier 0)
- Id: garukhans-resolve
- Rule: Supported Attacks need 12 Combo to use and their Critical Hit chance is capped at 50%, but it Bifurcates: PoB rolls it twice.
- Lines: "Maximum Critical Hit chance with Supported Skills is 50%", "Attack Critical Hit Chance with Supported Skills Bifurcates"
- Creates: crit | Pays off on: combo
- Penalties: "Maximum Critical Hit chance with Supported Skills is 50%"
- PoB models it: partly

### Brambleslam (support gem, tier 5)
- Id: brambleslam
- Rule: The Brambles of supported Slams scale with Thorns: increases and reductions to Thorns damage apply to their Hit damage.
- Lines: "Increases and reductions to Thorns Damage apply to Hit Damage with this skill"
- Creates: none | Pays off on: thorns
- Penalties: "80% less damage if destroyed within 0.5 seconds by something other than you"
- PoB models it: partly

### Caltrops (support gem, tier 3)
- Id: caltrops
- Rule: Supported Ranged Spear Attacks leave Caltrops, whose Hit damage scales with increases and reductions to Thorns damage.
- Lines: "Projectiles from Supported Skills Trigger Caltrops when they reach the end of their flight", "Increases and reductions to Thorns Damage apply to Hit Damage with this skill"
- Creates: none | Pays off on: thorns
- Penalties: none
- PoB models it: partly

### Last Gasp (support gem, tier 1)
- Id: last-gasp
- Rule: Supported Reviving Minions fight on when fatally wounded, dying 4 seconds after their Life reaches zero.
- Lines: "Supports Skills that create Reviving Minions, causing those Minions to fight on when they are fatally wounded, dying after a short delay.", "Minions from Supported Skills die 4 seconds after their Life is reduced to 0"
- Creates: none | Pays off on: minion-death
- Penalties: none
- PoB models it: no

### Tecrod's Revenge (support gem, tier 0)
- Id: tecrods-revenge
- Rule: Supported Reviving Minions fight on for 20 seconds when fatally wounded, with Soul Eater and more Attack and Cast Speed.
- Lines: "Minions from Supported Skills die 20 seconds after their Life is reduced to 0", "Minions from Supported Skills gain Soul Eater when their Life is reduced to 0", "Minions from Supported Skills gain 40% increased Attack and Cast Speed when their Life is reduced to 0"
- Creates: none | Pays off on: minion-death
- Penalties: none
- PoB models it: no

### Alchemist's Boon (spirit gem, tier 4)
- Id: alchemists-boon
- Rule: Recovery from your Flasks also applies, in part, to allies in your Presence.
- Lines: "While active, grants you Flask charges passively and causes Life and Mana recovery from your Flasks to also apply to Allies in your Presence.", "34% of recovery from your Flasks is also granted to Allies in your Presence"
- Creates: none | Pays off on: flask
- Penalties: none
- PoB models it: partly

### Refraction I (support gem, tier 2)
- Id: refraction-i
- Rule: Allies in the supported Banner's Aura gain Refractive Plating: Deflection Rating from Evasion, and part of their Armour applies to Elemental Hits.
- Lines: "Refractive Plating grants Deflection Rating equal to 15% of Evasion Rating", "Refractive Plating causes 20% of Armour to apply to Elemental Hit Damage taken"
- Creates: deflection | Pays off on: armour, evasion
- Penalties: none
- PoB models it: yes

### Refraction II (support gem, tier 3)
- Id: refraction-ii
- Rule: Allies in the supported Banner's Aura gain Refractive Plating: Deflection Rating from Evasion, and part of their Armour applies to Elemental Hits.
- Lines: "Refractive Plating grants Deflection Rating equal to 20% of Evasion Rating", "Refractive Plating causes 30% of Armour to apply to Elemental Hit Damage taken"
- Creates: deflection | Pays off on: armour, evasion
- Penalties: none
- PoB models it: yes

### Vilenta's Propulsion (support gem, tier 0)
- Id: vilentas-propulsion
- Rule: Three quarters of the increases and reductions to Cast Speed also apply to the supported Spells' Projectile speed.
- Lines: "75% of increases and reductions to Cast speed also apply to Projectile Speed for Supported Skills"
- Creates: none | Pays off on: cast-speed
- Penalties: none
- PoB models it: yes

### Calculated Traps (support gem, tier 4)
- Id: calculated-traps
- Rule: Supported Traps can't be Triggered by enemies; Detonator skills detonate them instead, for more Trap damage.
- Lines: "Supported Traps cannot be Triggered by Enemies", "Supported Traps can be Detonated by Detonator skills"
- Creates: none | Pays off on: none
- Penalties: none
- PoB models it: partly

### Dark Torture (support gem, tier 5)
- Id: dark-torture
- Rule: Supported Melee Attacks spend Darkness to count as Attacking from Stealth.
- Lines: "Supported Skills spend 30 Darkness if possible to count as Attacking from Stealth"
- Creates: none | Pays off on: darkness
- Penalties: "Supported Skills have 30% less effect of Darkness"
- PoB models it: no

### Sevira's Malice (support gem, tier 0)
- Id: seviras-malice
- Rule: Supported skills consume Freeze on the target to inflict Corrupted Blood from the damage dealt, but can't build Freeze themselves.
- Lines: "Supported Skills Consume Freeze on enemies to inflict Corrupted Blood equal to 60% of Damage dealt", "Hit Damage from Supported Skills does not remove Corrupted Blood"
- Creates: none | Pays off on: freeze
- Penalties: "Supported Skills cannot cause Freeze buildup"
- PoB models it: partly

### Blood Sacrifice (skill gem, tier 0)
- Id: blood-sacrifice
- Rule: Sacrificing Life grants Blood Sacrament: your Attack Hits always inflict Bleeding and enemies in your Presence gain Corrupted Blood.
- Lines: "Sacrifice a portion of your Life to gain Blood Sacrament, causing your Attack Hits to always inflict Bleeding and enemies in your Presence to gain Corrupted Blood. Duration is extended based on Life sacrificed."
- Creates: bleed | Pays off on: life
- Penalties: none
- PoB models it: no

### Feasting Blade (spirit gem, tier 0)
- Id: feasting-blade
- Rule: While active, Leech doesn't restore your Life but builds Blood Tithe, which becomes Blood Harvest once you have enough.
- Lines: "Gain Blood Tithe instead of recovering life from Leech"
- Creates: stacking-buff | Pays off on: leech
- Penalties: "While active, Leech cannot restore your life but instead accumulates Blood Tithe. Once you have Tithed enough, you lose all Blood Tithe to gain Blood Harvest for a duration."
- PoB models it: partly

### Eclipse (skill gem, tier 13)
- Id: eclipse
- Rule: At maximum Glory, every Attack counts as used from Stealth and your Shades don't expire, while your Darkness drains ever faster.
- Lines: "Attacks count as being used from Stealth and expending maximum Darkness Shades' durations are paused After the first 3 seconds, drains 7.3 Darkness per second, increasing by 100% each second"
- Creates: none | Pays off on: glory, darkness
- Penalties: "80% less Darkness gained while active"
- PoB models it: no

### Summon Squire (spirit gem, tier 0)
- Id: summon-squire
- Rule: The Squire is a Reviving Companion you equip in the Skills Panel; it uses its socketed skills, and increases to its maximum Life apply to its Toughness instead.
- Lines: "Summon a Reviving Companion to aid you in combat. Your Squire can be given equipment in the Skills Panel and will use socketed Skills.", "Increases and Reductions to Squire's maximum Life instead apply to Toughness"
- Creates: companion | Pays off on: none
- Penalties: "Can only use Non-Talisman Melee Martial Weapons Can only use Melee Attacks, Warcries and Marks Cannot use Skills granted by Equipment"
- PoB models it: no

### Keeper of the Flame (spirit gem, tier 0)
- Id: keeper-of-the-flame
- Rule: The Keeper is a Reviving Companion that uses your socketed Quarterstaff skills, and its socketed Attacks cost no Mana.
- Lines: "Summon a Reviving Companion to aid you in combat. The Keeper will use socketed Quarterstaff Skills.", "Socketed Attacks do not cost Mana"
- Creates: companion | Pays off on: none
- Penalties: none
- PoB models it: no
