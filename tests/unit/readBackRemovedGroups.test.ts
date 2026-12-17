/**
 * U-6 (the v0.26.0 upgrade, T-05, D-4): a `<Skill removed="true">` is a group PoB sets aside, out of its group list
 * (`pob:Classes/SkillsTab.lua#"self.skillSets[skillSetId].removedSocketGroupList[key] = socketGroup"`). The read-back
 * reads it apart from the groups, so the groups keep PoB's numbers, and names a group set aside in one file only as
 * group 0; the build summary leaves it out of its skill list and counts it.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, expect, it } from '@jest/globals';
import { compareBuilds, parsePobXml, type ReadBackNames } from '../../src/services/readBack';
import { BuildService } from '../../src/services/buildService';

const names: ReadBackNames = { node: () => null, configLabel: (input) => input };
const head = { file: 'edited.xml', base: 'base.xml', baseSha1: 'x' };

const FIREBALL = '<Skill enabled="true" label=""><Gem nameSpec="Fireball" skillId="FireballPlayer" level="20" quality="0" enabled="true"/></Skill>';
const REMOVED =
  '<Skill removed="true" removedSource="Tree:11641" removedSlot="" removedSkillId="SummonInfernalHoundPlayer" enabled="true" label="">' +
  '<Gem nameSpec="Precision I" skillId="SupportPrecisionPlayer" level="1" quality="0" enabled="true"/></Skill>';

function file(skills: string[]): string {
  return [
    '<PathOfBuilding2>',
    '<Build level="80" className="Witch" ascendClassName="Infernalist" mainSocketGroup="1"/>',
    '<Tree activeSpec="1"><Spec title="Endgame" treeVersion="0_5" nodes="" classId="1" ascendClassId="1"/></Tree>',
    '<Items activeItemSet="1"><ItemSet id="1" title="Endgame"/></Items>',
    `<Skills activeSkillSet="1"><SkillSet id="1" title="Endgame">${skills.join('')}</SkillSet></Skills>`,
    '<Config activeConfigSet="1"><ConfigSet id="1" title="Endgame"/></Config>',
    '</PathOfBuilding2>',
  ].join('\n');
}

describe('U-6: a group PoB sets aside (removed="true")', () => {
  it('parsePobXml reads it apart from the groups, with its key and its supports', () => {
    const [set] = parsePobXml(file([REMOVED, FIREBALL])).skillSets;
    expect(set.groups.map((g) => g.gems[0].name)).toEqual(['Fireball']);
    expect(set.removed).toEqual([
      expect.objectContaining({ source: 'Tree:11641', slot: '', skillId: 'SummonInfernalHoundPlayer', gems: [expect.objectContaining({ name: 'Precision I' })] }),
    ]);
  });

  it('the read-back names a group set aside in one file only as group 0, and the groups keep their numbers', () => {
    const base = parsePobXml(file([FIREBALL]));
    const edited = parsePobXml(file([REMOVED, FIREBALL]));
    const [loadout] = compareBuilds(base, edited, names, head).loadouts;
    expect(loadout.gems).toEqual([
      { group: 0, skill: 'SummonInfernalHoundPlayer', changes: ['set aside by PoB: SummonInfernalHoundPlayer (from Tree:11641), supports kept: Precision I'] },
    ]);
    const [back] = compareBuilds(edited, base, names, head).loadouts;
    expect(back.gems).toEqual([
      { group: 0, skill: 'SummonInfernalHoundPlayer', changes: ['no longer set aside by PoB: SummonInfernalHoundPlayer (from Tree:11641), supports kept: Precision I'] },
    ]);
    expect(compareBuilds(edited, edited, names, head).loadouts).toEqual([]);
  });

  it('the build summary leaves it out of the skill list and counts it', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pob2-removed-'));
    try {
      fs.writeFileSync(path.join(dir, 'b.xml'), file([REMOVED, FIREBALL]));
      const service = new BuildService(dir);
      const summary = service.generateBuildSummary(await service.readBuild('b.xml'));
      expect(summary).toContain('Fireball (20/0)');
      expect(summary).not.toContain('Precision I');
      expect(summary).toContain('(1 group set aside by PoB, removed="true": not part of the build)');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
