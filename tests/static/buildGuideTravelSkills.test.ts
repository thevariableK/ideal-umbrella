/**
 * WU-102 (amendment 9 §24.2; D-426, D-427, C-56): the text half of AC-W81 and the contracts' documentation.
 *
 * - `skills/build-guide/references/stages/R1a.md` searches travel skills by type through `list_gems`' `skill_type`, in a paragraph of its
 *   own, beside WU-100's and WU-101's paragraphs, which stay;
 * - `list_gems`' schema has `skill_type`, and its description says so; `compile_plan`'s description names a group's
 *   weapon set;
 * - `docs/build-guide/plan-reference.md` documents `weaponSet`, the record's `skillOutputsSet2` and the clear measure's
 *   `travel`, and V1's `empty-weapon-set`;
 * - the fix round: the clause on a stage measured with set 2 active (N2), which U-11 (PoB v0.24.0's weapon set per group)
 *   rewrites: a group on set 1 alone keeps set 1's figures there. Its slot rule, V1's `weapon-skill-supports` and
 *   PG-74 are retired by the v0.24.0 upgrade (U-9): plan-reference.md says a plan group is socketed in no slot, and
 *   `docs/build-guide/pob-gaps.md` holds PG-74 closed, with why.
 */
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from '@jest/globals';
import { getLuaToolSchemas, getTradeToolSchemas } from '../../src/server/toolSchemas';
import { citedIn } from '../helpers/pobAnchor';

const REPO = path.resolve(__dirname, '..', '..');
const read = (...p: string[]) => fs.readFileSync(path.join(REPO, ...p), 'utf8');
/** Text with every run of whitespace one space, so a pinned phrase may wrap. */
const folded = (s: string) => s.replace(/\s+/g, ' ');

describe('AC-W81: R1a searches travel skills by type (D-427)', () => {
  const r1a = folded(read('skills', 'build-guide', 'references', 'stages', 'R1a.md'));

  it('names the list_gems call with skill_type "Travel", and says a gem tag is not a skill type', () => {
    expect(r1a).toContain('**Travel skills, by skill type** (D-427).');
    expect(r1a).toContain('`mcp__ideal-umbrella__list_gems {skill_type: "Travel"}` lists every gem whose skill has the Travel type');
    expect(r1a).toMatch(/A gem tag \(`warcry`, `travel`\) isn't a skill type: tags go in `tag`\./);
    expect(r1a).toMatch(/an unknown name fails and lists them/);
    expect(r1a).toContain('(`measures.clearSpeed.travel`)');
  });

  it("keeps WU-100's and WU-101's paragraphs", () => {
    expect(r1a).toContain("**PoB's source, for how it computes only** (D-425).");
    expect(r1a).toContain('- **Weapon sets** (D-426): every card\'s identity has the line `Weapon sets:`');
    expect(r1a).toContain('`mcp__ideal-umbrella__lookup_game_data {mode: "base", slot: <item type>, level?}`');
  });
});

describe("the tools' descriptions (C-56, §24.2)", () => {
  type Tool = { name: string; description: string; inputSchema: unknown };
  const tools: Record<string, Tool> = Object.fromEntries((getLuaToolSchemas() as Tool[]).map((t) => [t.name, t]));

  it('list_gems takes skill_type, a string, and its description says what it keeps', () => {
    const props = (tools.list_gems.inputSchema as { properties: Record<string, { type: string; description: string }> }).properties;
    expect(props.skill_type.type).toBe('string');
    expect(props.skill_type.description).toMatch(/PoB skill type, by name, case ignored/);
    expect(props.skill_type.description).toMatch(/an unknown name fails and lists PoB's skill types/);
    expect(tools.list_gems.description).toMatch(/skill_type lists the gems whose skill has one of PoB's skill types, such as 'Travel'/);
    expect(tools.list_gems.description.length).toBeLessThanOrEqual(2048);
  });

  it("compile_plan's description names a group's weapon set", () => {
    expect(tools.compile_plan.description).toContain("its skill groups each on weapon set 1, 2 or both (a group's weaponSet)");
    expect(tools.compile_plan.description.length).toBeLessThanOrEqual(2048);
  });

  it("AC-K86 (WU-138): compile_plan's and find_upgrades' descriptions stay within AC-F15's 2,048 characters with amendment 14's inputs, which their parameter schemas describe", () => {
    const trade: Record<string, Tool & { inputSchema: { properties: Record<string, { description?: string }> } }> = Object.fromEntries(
      (getTradeToolSchemas() as Array<Tool & { inputSchema: { properties: Record<string, { description?: string }> } }>).map((t) => [t.name, t]),
    );
    const compile = tools.compile_plan as Tool & { inputSchema: { properties: Record<string, { description?: string }> } };
    expect(compile.description.length).toBeLessThanOrEqual(2048);
    expect(trade.find_upgrades.description.length).toBeLessThanOrEqual(2048);
    for (const k of ['read_back', 'adopt', 'notes_path', 'trade_links']) {
      expect({ k, described: (compile.inputSchema.properties[k]?.description ?? '').length > 0 }).toEqual({ k, described: true });
    }
    expect(trade.find_upgrades.inputSchema.properties.link_only?.description).toMatch(/send no trade request/);
  });
});

describe('plan-reference.md documents the weapon set, skillOutputsSet2, travel and empty-weapon-set (D-426, D-427)', () => {
  const ref = folded(read('docs', 'build-guide', 'plan-reference.md'));

  it('the field row, the version note, the slots and the record key', () => {
    // U-11 (the v0.24.0 upgrade): `"both"` joined `1` and `2`.
    expect(ref).toMatch(/\| `stages\[\]\.skills\.groups\[\]\.weaponSet` \| `1`, `2` or `"both"` \| no \| The weapon set the group is on/);
    expect(ref).toContain("(M-22, D-426) a group's weapon set, `weaponSet` (`stages[].skills.groups[]`)");
    expect(ref).toContain('so the compiler sockets a plan group in no slot');
    expect(ref).toContain('the record gains `stages.<id>.skillOutputsSet2` beside `skillOutputs`');
    expect(ref).toContain('keyed as `skillOutputs` is');
    expect(ref).toContain("V1 reports a group on a set whose weapon slots are both empty as `empty-weapon-set`");
    // WU-101's sentence that a plan's group names no slot is revised.
    expect(ref).not.toContain("A plan's group names no slot");
  });

  it("U-9: PG-74's slot rule and weapon-skill-supports are retired; the curse priority with no slot, and a stage measured with set 2 active (N2)", () => {
    expect(ref).not.toContain('weapon-skill-supports`, naming');
    expect(ref).toContain('PG-74, and the slot rule and V1\'s `weapon-skill-supports` that worked around it, are retired');
    // The cites are anchors (D-532); each names the line the text says it does: the rendered line is the anchor check's
    // (C-70), never a literal here (U-14 of the v0.25.0 upgrade).
    expect(ref).toMatch(/\(`pob:Modules\/CalcPerform\.lua#"local slotPriority ="`\[:\d+\]: 1000 in a main hand, 4000 in an off-hand, nothing with no slot\)/);
    // PoB v0.25.0 weighs a set's slot by its base slot (`baseWeaponSlotName`), so a swap slot weighs as its hand.
    expect(citedIn(ref, 'Modules/CalcPerform.lua', '"local slotPriority ="').body).toContain('data.cursePriority[baseWeaponSlotName(slot)]');
    expect(citedIn(ref, 'Modules/CalcSetup.lua', 'migrateLegacySlotSupports').body).toContain('legacyGroup.gemList');
    // U-11: PoB v0.24.0 calculates a group on one set on that set, so N2's clause now says what a set-1 group keeps.
    expect(ref).toContain('On a stage measured on set 2 it is `skillOutputs` itself, where a group on set 1 alone keeps set 1\'s figures');
    expect(ref).toContain('a clear group with `weaponSet: 2` is read from `skillOutputsSet2`');
  });

  it("the clear measure's travel", () => {
    expect(ref).toContain('**`clearSpeed.travel`** (D-427) is the stage\'s travel skill, beside the movement speed: `{group, skill, usesPerSecond}`');
    expect(ref).toContain('It is `null` when the stage has no such skill.');
  });
});

describe('U-9: PG-74 in pob-gaps.md, closed by PoB v0.24.0', () => {
  const gaps = folded(read('docs', 'build-guide', 'pob-gaps.md'));

  it('says it is retired, what it was and why, citing the code that retires it', () => {
    // The entry alone, so another entry's cite doesn't decide this one's.
    const at = gaps.indexOf('- **PG-74,');
    const entry = gaps.slice(at, gaps.indexOf(' - **PG-', at + 1));
    expect(entry).toContain("- **PG-74, an item's granted skill takes the supports of every group in its slot.** closed: retired by PoB v0.24.0");
    // Its cites, as anchors (D-532), and what each cited line holds.
    const cites: Array<[string, string, string]> = [
      ['Modules/CalcSetup.lua', '"-- then add supports from crossLinked socketGroups"', 'crossLinked'],
      // PoB v0.25.0 reads the group's own set by number (set1, set2 or its third set's set3).
      ['Classes/SkillsTab.lua', 'SkillsTabClass:GetSocketGroupWeaponSet', 'socketGroup["set" .. activeSet]'],
      ['Modules/CalcSetup.lua', 'migrateLegacySlotSupports', 'legacyGroup.gemList'],
    ];
    for (const [file, anchor, holds] of cites) {
      expect({ file, anchor, holds: citedIn(entry, file, anchor).body.includes(holds) }).toEqual({ file, anchor, holds: true });
    }
    expect(entry).toContain('the slot pick and `weapon-skill-supports` are gone with this entry');
  });
});
