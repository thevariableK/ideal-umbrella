/**
 * U-18: a weapon set's default attack as the build's main skill. PoB v0.24.0 adds each weapon set's default attacks as
 * groups of their own (`Default Attack`, U-10), and pg114-spear's main group is its spear's default attack, Spear Stab.
 * plan_leveling gives no advice to cut it from an uncut gem, and each
 * tool that names the main skill marks it as a default attack (export_build_summary, get_skill_setup, manage_sets).
 * The golden build, whose main skill is a gem, keeps the gem advice and no mark.
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { GOLDEN_XML, startSessionFixture, type SessionFixture } from '../helpers/engineSession';

const SPEAR_XML = fs.readFileSync(path.resolve(__dirname, '..', 'fixtures', 'builds', 'pg114-spear.xml'), 'utf8');
const ENGINE_TIMEOUT = 180_000;
const MARK = 'Default attack: added by PoB for the weapon in Weapon 1, not a socketed gem';

engineDescribe('U-18: a default attack as the main skill (pg114-spear)', () => {
  let f: SessionFixture;

  async function ok(tool: string, args: Record<string, unknown> = {}): Promise<string> {
    const out = await f.call(tool, args);
    expect({ tool, isError: out.isError, text: out.isError ? out.text : '' }).toEqual({ tool, isError: false, text: '' });
    return out.text;
  }

  beforeAll(async () => {
    f = await startSessionFixture({ files: { 'pg114-spear.xml': SPEAR_XML, 'grenadator.xml': GOLDEN_XML } });
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await f?.close();
  });

  it(
    'pg114-spear: get_skill_setup marks the main group as the spear\'s default attack, Spear Stab',
    async () => {
      await ok('lua_load_build', { build_name: 'pg114-spear.xml' });
      const setup = await ok('get_skill_setup');
      const main = setup.split('**Group ').find((s) => /^\d+ \(MAIN\)\*\*/.test(s)) ?? '';
      expect(main).toContain(MARK);
      expect(main).toMatch(/Active Skills: Spear Stab\n/);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'pg114-spear: plan_leveling gives no advice to cut Spear Stab from an uncut gem nor support direction for it; it says Spear Stab is the weapon\'s default attack and how to get gem advice',
    async () => {
      await ok('lua_load_build', { build_name: 'pg114-spear.xml' });
      const guide = await ok('plan_leveling');
      expect(guide).toMatch(/^\*\*Main Skill:\*\* Spear Stab \(default attack\)/m);
      expect(guide).not.toMatch(/cut \*\*Spear Stab\*\* from an uncut/);
      expect(guide).not.toMatch(/Support direction for Spear Stab/);
      expect(guide).not.toMatch(/^- Before then/m);
      const early = guide.split('## Early Leveling\n')[1].split('\n## ')[0];
      expect(early).toBe(
        `- **Spear Stab** is not a skill gem. ${MARK}, so there is no uncut gem to cut it from.\n` +
          '- For gem and support direction, give `main_skill` the skill gem you level with, or make that gem\'s group the main skill (`set_main_skill`).\n',
      );
    },
    ENGINE_TIMEOUT,
  );

  it(
    'pg114-spear: export_build_summary and manage_sets\' skill set listing mark the main skill as a default attack',
    async () => {
      await ok('lua_load_build', { build_name: 'pg114-spear.xml' });
      const summary = await ok('export_build_summary');
      expect(summary).toContain(`## Main Skill\n\n**Main:** Spear Stab\n\n_${MARK}._\n\n`);
      const sets = await ok('manage_sets', { set_type: 'skill', action: 'list' });
      expect(sets).toMatch(new RegExp(`active skills: Spear Stab \\(${MARK}\\)`));
    },
    ENGINE_TIMEOUT,
  );

  it(
    'the golden build, whose main skill is a gem: plan_leveling keeps the cut advice, and no tool marks its main skill as a default attack',
    async () => {
      await ok('lua_load_build', { build_name: 'grenadator.xml' });
      const guide = await ok('plan_leveling');
      const main = /^\*\*Main Skill:\*\* ([^_\n]+?)(?: _\(|\n)/m.exec(guide)?.[1] ?? '';
      expect(main).not.toBe('');
      expect(main).not.toMatch(/default attack/);
      expect(guide).toContain(`PoE2 lets you cut **${main}** from an uncut skill gem early`);
      expect(guide).not.toMatch(/is not a skill gem/);
      const summary = await ok('export_build_summary');
      expect(summary.split('## Main Skill')[1]).not.toMatch(/Default attack/);
      const sets = await ok('manage_sets', { set_type: 'skill', action: 'list' });
      expect(sets).not.toMatch(/Default attack/);
    },
    ENGINE_TIMEOUT,
  );
});
