<!-- Read at PoB2 v0.26.0 (3d6df1a6600976d50131baa5698e606f31e51db5); its PoB citations are not maintained. -->

# M-34's follow-ups: Grip of Kulemak and the uniques' model flags (F3)

The two rule-index follow-ups the user granted on 2026-12-17 (`m34-questions.md`):

- Grip of Kulemak missing from the rule-changer index (`m34-gaps-review.md`, open item 4);
- the uniques' `PoB models it` flags re-measured on v0.26.0 (`m34-rules-review.md`, Q2).

Both were done on `m34-followups`, off `main` at `d1931f85`, PoB2 v0.26.0, 2026-12-18.

## Grip of Kulemak

### The cause

The candidates pass never dropped the ring. Every `candidates --json` dump since v0.24.0 lists it: a Ring on Abyssal
Signet, with 93 lines on v0.24.0 and 108 on v0.25.0 and v0.26.0. What the pass got wrong was which lines it called the
ring's own.

PoB generates the ring in `Data/Uniques/Special/Generated.lua`:

- its implicit, "Inflict Abyssal Wasting on Hit";
- one variant per passage modifier (`PassageUnique*`), some of them hybrids that hold two lines;
- `Has Alt Variant`, `Two` and `Three`, so the item carries four variants at once;
- by default `Selected Variant: 1` and alt variants 2, 3 and 4.

The uniques pass labelled a line with its variants only when `Lookup.lineIsSelected` returned false, meaning PoB's
default selection leaves it out. A line of a selected variant therefore came out unlabelled, as if every Grip of
Kulemak had it. So the listing showed the ring with five fixed lines:

- the implicit;
- Amanamu's "double Power", "Hindered", "increased Magnitude" and "Infinite Duration".

Every other line was shown as one of about a hundred variants. That hides what the ring is (an implicit plus any four
of its passage modifiers), and nothing in the listing marked it as a generated, multi-variant item. The index's
authors had no block to start from, and none was written. `check --text` was misled in the same way: it uses an
item's unlabelled lines as its own lines for the penalty check.

The rule was general, not Grip's alone. It affected every unique whose default selection picks a variant that not
every variant shares. On v0.26.0 that is 25 uniques:

- generated ones: Grip of Kulemak, Heart of the Well, Loreweave, Prism of Belief;
- alt-variant ones: Mageblood, Against the Darkness;
- jewels chosen by variant: From Nothing, Flesh Crucible, Split Personality, Voices;
- the rest: Darkness Enthroned, Atziri's Splendour, Morior Invictus, Reverie, Death's Harp, Rite of Passage, Atziri's
  Disdain, The Vertex, Controlled Metamorphosis, Heroic Tragedy, Undying Hate, Guiding Palm, Sunsplinter, The Unborn
  Lich, Cursecarver.

From Nothing is the clearest case. PoB selects its "Everything (QoL Test Variant)" by default, so all 34 of its lines
were listed as fixed.

### The fix

`skills/game-knowledge/scripts/rules-index.mjs`:

- **The Lua driver** no longer decides the labels. For each line it dumps PoB's default selection (`selected`, from
  `Lookup.lineIsSelected`) and the line's variant indexes (`variantList`), beside the item's `variantNames`.
- **A new exported `uniqueLines(u)`** decides, called from `shapeCandidates`:
  - A line every current variant has is the item's own. A variant is current when its name isn't legacy ("Pre x.y",
    "(Pre x.y)", `isLegacyVariant`, also exported).
  - A line only some current variants have is labelled with their names, even when PoB selects it by default.
  - A line only legacy variants have is left out.
  - A line without a variant list that PoB's selection leaves out (another version's, or a rune-forged base's) is left
    out, as before (U-15).
- **The output is unchanged in shape:** `{ line }` or `{ line, variants }`, and `variantNames` is not passed on.

On v0.26.0 the fix changes 25 uniques' labels and nothing else. The 433 uniques keep the same lines, and the nodes,
keystones and gems are byte-identical. Grip of Kulemak now lists one line of its own (the implicit) and 107 labelled
ones.

**Tests:**

- `tests/unit/rulesIndex.test.ts`:
  - a Grip-shaped dump through `shapeCandidates`, covering a selected variant, two alt variants, a hybrid alt variant
    and an unselected variant;
  - `uniqueLines` with a fixed line, a "Current"-only line, legacy lines, another version's line and an every-variant
    line.
- `tests/integration/rulesIndexCandidates.test.ts`: on the pin, Grip of Kulemak's only unlabelled line is its implicit,
  and "double Power" carries its variant's name.

**Corpus:** the corpus's `rules-index/1.json` (`candidates --json`) will differ in those 25 uniques' labels. It needs
a re-capture with `node scripts/corpus.mjs capture`. That run takes the gate lock and was not done here.

### The entry added

Grip of Kulemak is a rule changer by amendment 8 §3's definition:

- its implicit makes your Hits inflict a debuff;
- its variants change what that debuff does (infinite duration, double Power, Hinder, Blind, no Critical Hits);
- other variants carry rules the index already indexes on other uniques: Armour against Elemental damage
  (Blackbraid), Deflection from Evasion (Briskwrap), damage taken from Mana before Life (Cloak of Defiance).

The block follows the index's precedent for uniques chosen by variant (From Nothing, Split Personality): one block that
quotes representative variant lines. Its families come from the existing vocabulary.

```
### Grip of Kulemak (Ring, level 1)
- Id: grip-of-kulemak
- Rule: Your Hits inflict Abyssal Wasting, and the ring's four variants, each one of its passage modifiers, can make Abyssal Wasting last indefinitely, double its targets' Power, Hinder or Blind them or stop their Critical Hits, or let Armour apply to Elemental damage, grant Deflection from Evasion, or take damage from Mana before Life.
- Lines: "Inflict Abyssal Wasting on Hit", "Targets affected by Abyssal Wasting in your Presence have double Power", "Targets affected by Abyssal Wasting you inflict are Hindered", "Abyssal Wasting you inflict has Infinite Duration", "Abyssal Wasting you inflict also prevents targets from dealing Critical Hits", "+(20-30)% of Armour also applies to Elemental Damage", "(10-14)% of Damage is taken from Mana before Life", "Targets affected by Abyssal Wasting you inflict are Blinded", "Gain Deflection Rating equal to (10-20)% of Evasion Rating"
- Creates: hinder, blind, deflection | Pays off on: armour, evasion, mana
- Penalties: none
- PoB models it: partly — a compile measures only part of what it adds
```

- **The level.** The generated text has no level requirement (`level 0` in the dump). The heading says level 1, as
  every other level-0 unique's does (Blackheart, Kalandra's Touch, Undying Hate and 28 more).
- **The flag.** Measured as below: 7 of 9 lines fully parsed. Unparsed: "double Power" and "Infinite Duration".
- **Penalties.** None. The ring's only line of its own is the implicit, and no quoted line states a penalty.
- **The join.** `pairs.md` gains Grip of Kulemak as a creator of `hinder`, `blind` and `deflection`, and as a payoff
  on `armour`, `evasion` and `mana`. It now has 249 lines.

**No other entry.** The other 24 relabelled uniques show the same lines as before, only labelled, so the fix brings no
rule line into view that the index's authors couldn't read. Nine of them already have blocks. The unindexed ones were
not re-judged here: Mageblood, Loreweave, Heart of the Well, Prism of Belief, Morior Invictus, Death's Harp, Rite of
Passage, Atziri's Disdain, Against the Darkness, Guiding Palm, Sunsplinter, The Unborn Lich and Cursecarver. Loreweave
was already named in WU-192 as a Guard source with no block.

**C-53.** No new family. Abyssal Wasting itself, and Power (which the "double Power" variant scales), fit no family.
Each is a single-item mechanic with no other indexed creator or payoff, so a family would pair nothing. The block names
both in its Rule. This is not a proposal.

## The uniques' model flags

### How they were measured

The measurement follows WU-192's nodes method and the definition in `uniques.md`'s head. `PoB models it` comes from
`check_model_coverage` on the quoted lines: `yes` when every line is fully parsed, `no` when none is, `partly`
otherwise.

1. **The code.** A snapshot of `main` at `d1931f85` (`git archive`), built in a temp folder with `tsc` and the
   worktree's `node_modules` and `vendor`. Four other agents were editing `pob-api/` in the worktree at the time, so
   their work in progress was kept out of the measure.
2. **The server.** That snapshot was spawned as a stdio MCP server from a temp cwd. Its env followed `spawnServer`'s:
   - temp `POB_DIRECTORY`, `XDG_STATE_HOME` and `POB_GUIDES_DIRECTORY`;
   - trade and poe.ninja disabled, and trade pointed at a dead address;
   - no cookie.

   The session's server wasn't used, and no request left the machine.
3. **The calls.** One `check_model_coverage` call per block, all 252 blocks (not only the 134 flagged `no` or
   `partly`). Each call's item text was:

   ```
   Rarity: UNIQUE
   <name>
   <base, from candidates --json>
   <the block's quoted lines, in the unique's own line order>
   ```

   The order lets the tool rejoin a line PoB splits, as it would on the item. A joined line counts once.
4. **The flag.** Computed from the tool's counts: `yes` when every entry is fully parsed, `no` when none is, `partly`
   otherwise.

### Result

| Was → measured | Blocks |
|---|---|
| yes → yes | 114 |
| partly → partly | 32 |
| no → no | 92 |
| partly → yes | 2 |
| no → partly | 4 |
| no → yes | 3 |
| yes → no | 4 (keystone lines, kept `yes`: below) |
| partly → no | 1 (keystone line, kept `partly`: below) |

**Keystone lines.** Five blocks moved only because a keystone-granting line came back "possibly unread": "Giant's
Blood", "Unwavering Stance", "Blood Magic", "Eldritch Battery" and "Vaal Pact". A sixth, Geofri's Sanctuary's "Zealot's
Oath", kept its block at `partly` (one of the 32 above):

- **Why.** PoB v0.26.0 parses a keystone's name into two mods (ModParser's `data.keystones` loop): the `Keystone`
  list mod and a flag `Condition:Have<Keystone>`. The tool reports the flag, `unread mods: Condition:HaveBloodMagic`,
  because nothing in PoB's calculation code names it.
- **The keystone applies.** The `Keystone` mod is read: CalcPerform's `mergeKeystones` adds the keystone's node mods
  for each one, and all six keystones are on the pinned tree.
- **A measurement confirms it.** On a blank Witch (snapshot server), Mana was 67 before Mask of the Sanguimancer
  ("Blood Magic") was equipped, and was no longer listed after.
- **The reading.** A keystone line is modelled. Treefingers, Ezomyte Peak, Mask of the Sanguimancer and Visage of
  Ayah stay `yes`. Atziri's Acuity stays `partly`: its Blood Loss line is partly parsed. Geofri's Sanctuary, `partly`
  before, becomes `yes`: its other two lines are fully parsed.

After the corrections, the 253 blocks (Grip of Kulemak included) are 124 `yes`, 37 `partly` and 92 `no`. Before, the
252 blocks were 118 `yes`, 35 `partly` and 99 `no`.

### The flags table

Every block whose flag changed, and the five keystone blocks the measure questioned. Every other block's measure
agreed with its flag.

| Unique | Was | Now | How measured (check_model_coverage on the quoted lines) |
|---|---|---|---|
| Choir of the Storm | partly | **yes** | 2 of 2 fully parsed |
| Cospri's Will | partly | **yes** | 1 of 1 fully parsed ("Withered you inflict has infinite Duration") |
| Geofri's Sanctuary | partly | **yes** | 2 fully parsed, "Zealot's Oath" possibly unread: a keystone line, modelled (above) |
| Decree of Loyalty | no | **partly** | 2 fully parsed; unparsed "Damage over Time cannot bypass your Energy Shield" |
| The Sunken Vessel | no | **partly** | "Convert All Armour to Evasion Rating" fully parsed; unparsed "Physical Damage of Enemies Hitting you is Unlucky" |
| Drillneck | no | **partly** | the two per-Pierce lines fully parsed; unparsed "Attack Projectiles Return if they Pierced at least 4 times" |
| Blood of the Warrior | no | **partly** | "No Inherent loss of Rage during effect" fully parsed; unparsed "Effect is not removed when Unreserved Life is Filled", "Gain 4 Rage when Hit by an Enemy during effect" |
| Tetzlapokal's Desire | no | **yes** | 1 of 1 fully parsed ("Life Recharges") |
| Calgyra's Arc | no | **yes** | 1 of 1 fully parsed ("Infinite Parry Range") |
| Collapsing Horizon | no | **yes** | 1 of 1 fully parsed ("Trigger skills refund half of Energy spent") |
| Treefingers | yes | yes | "Giant's Blood" possibly unread (`Condition:HaveGiant'sBlood`): a keystone line, modelled |
| Ezomyte Peak | yes | yes | "Unwavering Stance" possibly unread: a keystone line, modelled |
| Mask of the Sanguimancer | yes | yes | "Blood Magic" possibly unread: a keystone line, modelled, confirmed by measurement (Mana 67 → none) |
| Visage of Ayah | yes | yes | "Eldritch Battery" possibly unread: a keystone line, modelled |
| Atziri's Acuity | partly | partly | "…causes Blood Loss" partly parsed, "Vaal Pact" possibly unread (a keystone line, modelled) |
| Grip of Kulemak (new) | — | partly | 7 of 9 fully parsed; unparsed "…have double Power", "…has Infinite Duration" |

Ten flags were corrected: three `partly` → `yes` (Geofri's Sanctuary by the keystone reading), four `no` → `partly`
and three `no` → `yes`. None went down. The port re-measured only 2 of the 251 blocks (WU-192's Q2), so these flags
were set on earlier pins. Whether each line first parsed on v0.24.0, v0.25.0 or v0.26.0 wasn't measured.

**Not changed:**

- **Lines the tool rates "parsed to nothing"** but PoB applies through the item itself. These are Darkness
  Enthroned's and Atziri's Splendour's "gains bonuses from Socketed Items as though it was …" lines, and Kalandra's
  Touch's "Reflects opposite Ring". Their flags already agree with the tool, so they were left as measured.
- **Effect of prefixes.** The coverage tool's fix for the effect-of-prefixes line (a separate follow-up) touches no
  quoted line of `uniques.md`.

## Checks

- `rules-index.mjs check` and `check --text` (the new dump): "ok (140 [rule] nodes, 253 uniques, 82 gems)".
- `join --write`: 249 lines.
