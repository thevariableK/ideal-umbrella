# M-34's questions and the user's answers (WU-192, WU-193; D-539, D-543)

M-34 asked the questions the shake-down left open. They are amendment 17 §16's carried questions that no port met, and
the landing's open lists, which the user carried to M-34 on 2026-12-17. The coordinator put them to the user on
2026-12-17, each with a recommendation drawn from the three reviews:
- [`m34-rules-review.md`](m34-rules-review.md), the rule-changer index's sample (WU-192);
- [`m34-gaps-review.md`](m34-gaps-review.md), PoB's gaps on v0.26.0 (WU-193);
- [`m34-patterns-review.md`](m34-patterns-review.md), the pattern library and the references (WU-193).

Each answer below is the user's choice, as asked.

## C-53: new mechanic families

"guard (Recommended), parry (Recommended), darkness (Recommended)": all three join `data/rules/vocabulary.md`.

| Family | What it covers | Entries tagged |
|---|---|---|
| `guard` | Guard, a temporary buffer taken before Life, and what grants it or sets its maximum | Decree of Flight, Glowswarm, Olroth's Resolve, Duality, Traditions of Combat's Karui option |
| `parry` | Parry and the Parried debuff: its range, duration, magnitude and what consumes it | Calgyra's Arc, Nocturne, and Kaltenhalt (both its rule lines are Parry's) |
| `darkness` | Darkness and Stealth: Darkness gained, spent or drained, and Attacking from Stealth (Nightguard kept out) | Dark Torture, Eclipse, Into the Shadows |

The tagging is recorded in `m34-rules-review.md`.

## HG-12: the two coverage flags PoB's fixes made moot

"Retire both (Recommended)". PoB v0.26.0 fixed what two of `check_model_coverage`'s flags warn about:
- `support colour tie`: Gem Studded now sets every tied colour (PG-1, closed);
- `level from support`: a support's granted skill now takes the supported skill's level (PG-2, closed).

Both flags are retired with AC-K54, AC-K56 and their tests. This is a C-38 contract change, granted here, and it is
built in a follow-up unit after M-34. M-34 itself changes no tool (D-543).

## The port draft's G, J and L

- **G, a 1.0 guide on the pin:** "Yes, gems in, uniques out (Recommended)".
  - PoB v0.26.0 has all 146 of 1.0's new gems, each with skill data, but none of its 43 new uniques.
  - A 1.0 guide plans with 1.0's gems. It names a new 1.0 unique only as an unmodelled `[not in pin]` alternative,
    never in the plan.
  - D-107's naming: the engine data is PoB2 v0.26.0's, game 1.0.
- **J and L:** "Both to a later amendment (Recommended)".
  - J, the trade extras: PoB's NOT filters, pseudo stats, GGG's Currency Exchange API.
  - L, the campaign's 1.0 data: Acts 5 and 6, the Arbiter of Divinity, the waystone table, the uncut gem levels.
  - Both are recorded as open scope for a future amendment. Nothing is built for them, and the pin can't supply L's
    data.

## The game facts

| Question | Answer | What follows |
|---|---|---|
| In 1.0, does a buff socketed on weapon set 2 apply while set 1's skill is used, its Spirit reserved only while set 2 is out? | "Not sure: follow PoB (Recommended)" | PoB's model stands: each group is measured on its own set |
| Does a group whose item-granted gem precedes an ungranted active gem take a skill slot? | "Not sure: follow PoB (Recommended)" | PoB's count and its skill-slot warning stand (D-428) |
| In 1.0, can a Pathfinder with Traveller's Wisdom take the Damage, Defences and Cost Efficiency attribute options, absent from PoB's 1_0 tree? | "Not sure: PoB data gap (Recommended)" | PG-135; the options stay refused by name until the fixtures move to 1_0 |

## The smaller items

"Accept all (Recommended)", each as recommended:
1. **The family direction:** an index entry that spreads or re-consumes an ailment pays off on it, not creates it
   (Matsya, Cracklecreep, The Searing Touch).
2. **The uniques' model flags:** re-measured in a later unit. The port re-measured 2 of 252.
3. **Corpse explosions:** Warcaller's Bellow and Deidbell keep their `area` tag.
4. **The pattern shapes with no 1.0 example:** Harmless self-trigger and Stacking rate caps stay, each example marked
   as 0.5's.
5. **r1-s-2's Voltaic Staff:** stays as recorded, with a note in `docs/upgrades/v0.26.0.md`. Two of its lines are
   impossible on 1.0: "+5 to Level of all Lightning Spell Skills" now needs item level 78, and no 1.0 staff mod writes
   "110% increased Spell Damage".
6. **The three idols** (Sycophant, Martyr, Pharisee): "Martial Weapon, Wand or Staff" now maps to weapon, wand and
   staff in `data/league/rune-slots.json`, as PoB v0.26.0's `ModRunes.lua` keys the line.
7. **Character runes:** they stay unlisted and unplanned until a later amendment with its own contracts.
8. **A plan's granted-skill copy at a level PoB won't use:** `compile_check` notes it (not a refusal), in a follow-up
   unit.
9. **An enemy's negative base resistance:** still accepted for the four resistances, as PoB accepts it; the question is
   closed.

## The rest of D-539's carried questions (asked at WU-194, 2026-12-17)

**S-5's other questions** (`docs/stabilization/spikes/S-5-pin-v0.25.0-surveys.md`, "Open questions for the user"), each placed:
- **Answered by the ports' questions:** A1 and A3 (v0.25.0: "Keep 0_5, refuse 1_0 choices"); B1 (v0.24.0: one "Default"
  block); B4 (v0.25.0: `monsterPower` 20, `doomBlastSource` dropped); B5, C1 and C7 (v0.24.0: "Retire as recommended");
  C2 and C3 (above: follow PoB); C4 and C6 (v0.25.0: two sets, set 3 refused, `use_second_weapon_set` kept); C5 (v0.24.0:
  capped like that).
- **Settled by what was built:** B2 (the overlay sidecar's fields, D-523 as amended at the landing); B3 (the failed-load
  reset, v0.24.0's T-06); B7 (`_SimpleGraphic.def.lua` pinned, K-27's fix, `3033e166`).
- **J's:** B6 and B8 go with J to a later amendment.
- **A2, A4 and A5** (plan_from_build's "newest" on a 0_5 build; the static tree tools' own graph or the engine's; the
  tree versions the TS side serves): "To a later amendment (Recommended)". They are open design scope with J and L,
  and D-531's policy stands meanwhile.

**The 1.0 sidecar's poe2db pages:** settled by procedure, not asked. The 1.0 digest
(`data/league/conquerors-of-wraeclast.md`) is committed, and its pages are fetched again at the digest's pace when
needed (D-400, D-497: no approval needed).

**From the landing's lists:**
- **Meta gems' Energy in the build-guide texts:** "Reword now, design later (Recommended)". A follow-up unit rewords
  the texts: PoB rates Energy for 9 meta gems, and the boss measure doesn't use it yet. Using it is a later amendment.
- **Whether pathofexile.com still takes the server's `?q=` trade links:** "Leave it open (Recommended)". No request
  is made; it stays open until the user next uses the trade tools.

## Follow-ups after M-34 (granted here, built outside M-34, which changes no tool)

All built 2026-12-18 on the branch `m34-followups` (F1 to F5; the work-log's entry of that date):

- **PG-1 and PG-2:** the two coverage flags retired (HG-12, above). F1.
- **The coverage tool's "parsed to nothing" on the effect-of-prefixes line:** reported as modelled, with a note
  (`m34-gaps-review.md`). F1: PoB's own record of such lines, `item.modMagnitudeMods`, decides it.
- **`compile_check`'s note** on a granted-skill copy's level (item 8). F2: the V1 note `granted-level`.
- **Grip of Kulemak missing from the rule index:** a bug in `rules-index.mjs`'s uniques pass (`m34-gaps-review.md`). F3: 25 generated or variant-chosen uniques' own lines were mislabelled; fixed generally, Grip of Kulemak indexed (`m34-followups-rules.md`).
- **The four mirrors outside D-533's registry,** found by WU-185's replay. F4: 23 mirrors registered.
- **The uniques' model flags re-measured** (item 2). F3: all 252, 10 corrected.
- **The build-guide texts on meta gems' Energy reworded** (above). F5, with the run log's design display.
