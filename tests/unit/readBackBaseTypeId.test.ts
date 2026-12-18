/**
 * U-2 (the v0.25.0 upgrade, T-01): the read-back reads PoB v0.25.0's `Base Type Id:` line, which PoB writes in an item's
 * text for a base name it holds more than once, as neither a mod nor the user's change; a change of base still shows,
 * in the implicit line it brings.
 */
import { describe, expect, it } from '@jest/globals';
import { compareBuilds, parsePobXml, type ReadBackNames } from '../../src/services/readBack';

const names: ReadBackNames = { node: () => null, configLabel: (input) => input };

function file(ring: string[]): string {
  return [
    '<PathOfBuilding2>',
    '<Build level="80" className="Warrior" ascendClassName="Titan" mainSocketGroup="1"/>',
    '<Tree activeSpec="1"><Spec title="Endgame" treeVersion="0_5" nodes="" classId="1" ascendClassId="1"/></Tree>',
    '<Items activeItemSet="1">',
    `<Item id="1">\n${ring.join('\n')}\n</Item>`,
    '<ItemSet id="1" title="Endgame"><Slot name="Ring 1" itemId="1"/></ItemSet>',
    '</Items>',
    '<Skills activeSkillSet="1"><SkillSet id="1" title="Endgame"/></Skills>',
    '<Config activeConfigSet="1"><ConfigSet id="1" title="Endgame"/></Config>',
    '</PathOfBuilding2>',
  ].join('\n');
}

const ring = (id: string | null, implicit: string): string[] => [
  'Rarity: RARE',
  'Gale Loop',
  'Two-Stone Ring',
  ...(id === null ? [] : [`Base Type Id: Metadata/Items/Rings/${id}`]),
  'Implicits: 1',
  implicit,
  '+(10-20) to maximum Life',
];
const head = { file: 'edited.xml', base: 'base.xml', baseSha1: 'x' };

describe("U-2: the read-back and PoB's Base Type Id: line", () => {
  it('a Base Type Id: line PoB added on a re-save is no change', () => {
    const base = parsePobXml(file(ring(null, '+(12-16)% to Fire and Cold Resistances')));
    const edited = parsePobXml(file(ring('FourRing13a', '+(12-16)% to Fire and Cold Resistances')));
    expect(compareBuilds(base, edited, names, head).loadouts).toEqual([]);
  });

  it('another base of the name shows as its implicit line, not as its id', () => {
    const base = parsePobXml(file(ring('FourRing13a', '+(12-16)% to Fire and Cold Resistances')));
    const edited = parsePobXml(file(ring('FourRing13c', '+(12-16)% to Cold and Lightning Resistances')));
    const [loadout] = compareBuilds(base, edited, names, head).loadouts;
    expect(loadout.items).toEqual([
      { slot: 'Ring 1', removed: ['+(12-16)% to Fire and Cold Resistances'], added: ['+(12-16)% to Cold and Lightning Resistances'] },
    ]);
  });
});
