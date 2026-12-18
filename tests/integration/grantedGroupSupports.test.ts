/**
 * U-9 (the v0.24.0 upgrade): PoB keeps the supports a file holds in a granted skill's socket group, so D-398's load
 * warning and `load_build_xml`'s `droppedSupports` are retired (the user's answer to the triage's §3 item 4). In process
 * and engine-required.
 *
 * PoB v0.23.1 rebuilt a granted skill's group (a passive's or an item's) from its grant on every calculation, dropping
 * the supports a file kept there; M-19 (D-398) named them on every load. From v0.24.0 PoB keeps a granted group's gems
 * after the granted one (`pob:Modules/CalcSetup.lua#"-- Keep the user's group, including its settings"`), matches the
 * group by its source and slot whatever its saved level, and sets aside a group whose grant is gone, with its supports,
 * in its skill set (saved as a `<Skill removed="true">`, `pob:Modules/CalcSetup.lua#cacheGrantedSkillGroupState`), to
 * restore it when the grant returns. So no load drops a support, and no tool path says it did.
 *
 * The fixture `granted-supports.xml` is written from the game data: a Mercenary with the Gemling Legionnaire passive
 * Essence of Virtue (node 11641, "Grants Skill: Virtuous Barrier", through node 34882), whose granted group holds
 * Virtuous Barrier with Precision I and Clarity I; a Stoic Sceptre ("Grants Skill: Level 10 Discipline") in Weapon 1,
 * whose granted group holds Discipline with Precision II and Clarity II; and a socketed Flash Grenade group with Heft.
 * The independent check is PoB's own state (TestOps `skills.groups`) and its saved file.
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { GOLDEN_XML, startSessionFixture, writeBuild, type SessionFixture } from '../helpers/engineSession';
import { encodePobCode } from '../../src/utils/buildCode';
import { testOp } from '../helpers/testOps';

const ENGINE_TIMEOUT = 240_000;
const FIXTURE = fs.readFileSync(path.resolve(__dirname, '..', 'fixtures', 'builds', 'granted-supports.xml'), 'utf8');
/** The fixture with the passive's granted gem at level 20 against the grant's 1. */
const FIXTURE_LEVEL_20 = FIXTURE.replace(
  'variantId="AscendancyGemlingVirtuousBarrier" level="1"',
  'variantId="AscendancyGemlingVirtuousBarrier" level="20"',
);
/** The fixture without Essence of Virtue allocated: nothing grants Virtuous Barrier. */
const FIXTURE_UNALLOCATED = FIXTURE.replace('nodes="34882,11641"', 'nodes="34882"');

/** PoB's granted groups in the fixture, each with the supports the file holds in it. */
const KEPT = {
  'Tree:11641': ['Virtuous Barrier', 'Precision I', 'Clarity I'],
  'Item:1:Stoic Sceptre': ['Discipline', 'Precision II', 'Clarity II'],
};

/** Any line of D-398's retired warning. */
function droppedLines(text: string): string[] {
  return text.split('\n').filter((line) => /PoB dropped /.test(line));
}

engineDescribe("U-9: PoB v0.24.0 keeps a granted group's supports, so no load names dropped supports (D-398 retired)", () => {
  let f: SessionFixture;

  beforeAll(async () => {
    expect(FIXTURE_LEVEL_20).not.toBe(FIXTURE);
    expect(FIXTURE_UNALLOCATED).not.toBe(FIXTURE);
    f = await startSessionFixture({
      testActions: true,
      files: {
        'grenadator.xml': GOLDEN_XML,
        'granted-supports.xml': FIXTURE,
        'granted-copy.xml': FIXTURE,
        'granted-supports-l20.xml': FIXTURE_LEVEL_20,
        'granted-unallocated.xml': FIXTURE_UNALLOCATED,
        'changing.xml': GOLDEN_XML,
      },
    });
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await f?.close();
  });

  /** The engine's granted groups (source → their gems' names), as PoB holds them. */
  async function grantedGroups(): Promise<Record<string, string[]>> {
    const { value } = await f.session.run({ tool: 'test:granted-group', kind: 'read' }, async (ctx) => {
      const state = await testOp<{ groups: Array<{ source?: string; gems: Array<{ name?: string; nameSpec?: string }> }> }>(
        ctx.client,
        'skills',
        'groups',
      );
      const out: Record<string, string[]> = {};
      for (const g of state.groups) if (g.source) out[g.source] = g.gems.map((gem) => gem.name ?? gem.nameSpec ?? '?');
      return out;
    });
    return value;
  }

  /** The engine's build as PoB saves it. */
  async function savedXml(): Promise<string> {
    const { value } = await f.session.run({ tool: 'test:granted-export', kind: 'read' }, async (ctx) => ctx.client.exportBuildXml());
    return String(value);
  }

  it(
    'lua_load_build of a file whose granted groups hold supports: no warning line, and PoB holds each group with its supports',
    async () => {
      const load = await f.call('lua_load_build', { build_name: 'granted-supports.xml' });
      expect(load.isError).toBe(false);
      expect(droppedLines(load.text)).toEqual([]);
      expect(await grantedGroups()).toEqual(KEPT);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "a granted gem saved at another level than the grant's: PoB matches the group by its source and keeps its supports",
    async () => {
      const load = await f.call('lua_load_build', { build_name: 'granted-supports-l20.xml' });
      expect(load.isError).toBe(false);
      expect(droppedLines(load.text)).toEqual([]);
      expect((await grantedGroups())['Tree:11641']).toEqual(KEPT['Tree:11641']);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "a group whose passive isn't allocated is set aside with its supports, saved as removed, not dropped",
    async () => {
      const load = await f.call('lua_load_build', { build_name: 'granted-unallocated.xml' });
      expect(load.isError).toBe(false);
      expect(droppedLines(load.text)).toEqual([]);
      expect(await grantedGroups()).toEqual({ 'Item:1:Stoic Sceptre': KEPT['Item:1:Stoic Sceptre'] });
      const removed = /<Skill [^>]*removed="true"[^>]*>([\s\S]*?)<\/Skill>/.exec(await savedXml());
      expect(removed).not.toBeNull();
      expect(removed![0]).toMatch(/removedSource="Tree:11641"/);
      expect([...removed![1].matchAll(/nameSpec="([^"]*)"/g)].map((m) => m[1])).toEqual(['Precision I', 'Clarity I']);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'no other tool path that loads a file names dropped supports: a reload, an import, a reload after a change on disk, analyze_build and compare_builds',
    async () => {
      await f.call('lua_load_build', { build_name: 'granted-supports.xml' });
      const reload = await f.call('lua_reload_build', {});
      expect(reload.isError).toBe(false);
      expect(droppedLines(reload.text)).toEqual([]);

      const imported = await f.call('import_build', { source: encodePobCode(FIXTURE) });
      expect(imported.isError).toBe(false);
      expect(droppedLines(imported.text)).toEqual([]);

      await f.call('lua_load_build', { build_name: 'changing.xml' });
      writeBuild(path.join(f.builds, 'changing.xml'), FIXTURE);
      const read = await f.call('lua_get_build_info', {});
      expect(read.isError).toBe(false);
      expect(read.text).toContain('Reloaded changing.xml');
      expect(droppedLines(read.text)).toEqual([]);

      await f.call('lua_load_build', { build_name: 'grenadator.xml' });
      const analysis = await f.call('analyze_build', { build_name: 'granted-supports.xml' });
      expect(analysis.isError).toBe(false);
      expect(droppedLines(analysis.text)).toEqual([]);
      const comparison = await f.call('compare_builds', { build1: 'granted-supports.xml', build2: 'granted-copy.xml' });
      expect(comparison.isError).toBe(false);
      expect(droppedLines(comparison.text)).toEqual([]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "the golden build: its passive's granted group holds no support, as before",
    async () => {
      const load = await f.call('lua_load_build', { build_name: 'grenadator.xml' });
      expect(load.isError).toBe(false);
      expect((await grantedGroups())['Tree:11641']).toEqual(['Virtuous Barrier']);
    },
    ENGINE_TIMEOUT,
  );
});
