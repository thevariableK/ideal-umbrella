/**
 * PG-118 (D-518, D-509; the v0.24.0 upgrade, U-9b; engine, Lua-direct): the bridge's count of a switched group, and PoB's
 * own count of the skill slots, which retired PG-106 (AC-W134's fixtures).
 *
 * PoB v0.24.0 counts an enabled group against the skill slots once any enabled gem in it that isn't a support is granted
 * by neither an item nor the tree (`pob:Classes/SkillsTab.lua#"if not (grantedEffect and grantedEffect.support) then"`),
 * so a support in a granted skill no longer counts its group, and PG-106's recount retired. PoB counts only enabled groups
 * (`pob:Classes/SkillsTab.lua#"if socketGroup.enabled then"`), while a group the compile writes disabled because the plan
 * switches it as needed (`Patches.SWITCHED`, D-518) still fills its slot in the game: `pob-api/API/Patches.lua`'s PG-118
 * entry adds the marked groups to PoB's count.
 *
 * The fixtures (`tests/fixtures/builds/pg106-*.xml`) are written from the pinned game data, in PG-108's shape: a Witch
 * holding a Shrine Sceptre, "Grants Skill: Level 20 Purity of Ice" (`pob:Data/Bases/sceptre.lua#"req = { level = 21, int = 40, },"`),
 * whose skill PoB marks `fromItem` (`pob:Data/Skills/act_int.lua#skills.PurityOfIcePlayer.fromItem`); beside it nine plain
 * one-gem groups and a plain Purity of Ice copy carrying Clarity I, as an import writes one
 * (`pob:Classes/ImportTab.lua#"for _, skillData in pairs("`). v0.24.0 makes that copy the sceptre's granted group, its
 * support kept (`pob:Modules/CalcSetup.lua#"-- Keep the user's group, including its settings"`). `pg106-switched.xml` adds
 * a tenth plain group, Shield Charge, disabled. The skill slots are PoB's 9
 * (`pob:Modules/CalcSetup.lua#"modDB:NewMod("SkillSlots""`). Every count is PoB's own
 * `GlobalGemAssignments.GemGroupCount` and every warning PoB's own line, read through the engine's `get_warnings` (which
 * refreshes the count as every calculation does, D-428).
 */
import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startLuaLineClient, type LuaLineClient } from '../helpers/luaLineClient';

const REPO = path.resolve(__dirname, '..', '..');
const FIXTURES = path.join(REPO, 'tests', 'fixtures', 'builds');
const ENGINE_TIMEOUT = 180_000;

const fixture = (name: string) => fs.readFileSync(path.join(FIXTURES, name), 'utf8');

/** PoB's skill-slot warning (`pob:Modules/Build.lua#"InsertIfNew(self.controls.warnings.lines, "You have too many gem groups"`), by its opening words. */
const SLOT_WARNING = 'You have too many gem groups allocated.';

interface Count {
  allowed: number;
  groups: number;
  /** PoB's lineage bookkeeping for the copy's support. */
  clarity: number | false;
  /** Each group as PoB holds it: its label, its source, whether it's enabled, and its enabled gems' names. */
  list: Array<{ label: string; source: string | false; enabled: boolean; gems: string[] }>;
}

/** Marks the group labelled `label` switched, as the compile marks a group it writes disabled (D-518). */
const MARK = (label: string) => `
  local Patches = require('API.Patches')
  local marked = 0
  for _, g in ipairs(build.skillsTab.socketGroupList) do
    if g.label == ${JSON.stringify(label)} then g[Patches.SWITCHED] = true marked = marked + 1 end
  end
  return marked`;

/** PoB's skill slots, its group count, its lineage count of the copy's support, and its groups. */
const COUNT = `
  local list = {}
  for _, g in ipairs(build.skillsTab.socketGroupList) do
    local gems = {}
    for _, gem in ipairs(g.gemList) do
      if gem.enabled then gems[#gems + 1] = gem.gemData and gem.gemData.name or gem.nameSpec end
    end
    list[#list + 1] = { label = g.label or '', source = g.source or false, enabled = g.enabled == true, gems = gems }
  end
  return {
    allowed = build.calcsTab.mainEnv.modDB:Sum('BASE', nil, 'SkillSlots'),
    groups = GlobalGemAssignments.GemGroupCount,
    clarity = GlobalGemAssignments['Clarity I'] and GlobalGemAssignments['Clarity I'].count or false,
    list = list,
  }`;

engineDescribe("PG-118 (D-518): a switched group's skill slot, over PoB's own count (PG-106 retired by v0.24.0)", () => {
  let engine: LuaLineClient;

  const evalLua = async <T>(code: string): Promise<T> => {
    const reply = await engine.request('__test_eval', { code }, { timeoutMs: 120_000 });
    expect({ ok: reply.ok, error: reply.error }).toEqual({ ok: true, error: undefined });
    return reply.result as T;
  };

  const load = async (file: string, xml: string = fixture(file)): Promise<void> => {
    const reply = await engine.request('load_build_xml', { xml, name: file }, { timeoutMs: 120_000 });
    expect({ file, ok: reply.ok, error: reply.error }).toEqual({ file, ok: true, error: undefined });
  };

  /** PoB's warning lines, through the engine's own read (the count runs in its refresh). */
  const warnings = async (): Promise<string[]> => {
    const reply = await engine.request('get_warnings', {}, { timeoutMs: 120_000 });
    expect({ ok: reply.ok, error: reply.error }).toEqual({ ok: true, error: undefined });
    return (reply.result as { lines: string[] }).lines;
  };

  /** PoB's warnings, read through the engine (its refresh recounts), then PoB's count. */
  const measure = async (): Promise<{ count: Count; slotWarnings: string[] }> => {
    const lines = await warnings();
    const count = await evalLua<Count>(COUNT);
    return { count, slotWarnings: lines.filter((l) => l.startsWith(SLOT_WARNING)) };
  };

  beforeAll(async () => {
    engine = await startLuaLineClient({ testActions: true });
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await engine?.close();
  });

  it(
    "PG-106 retired: nine plain groups and a Purity of Ice copy with a support, PoB's own count is 9 against its 9 slots, the copy being the sceptre's group with its support",
    async () => {
      expect(await evalLua<string[]>(`return require('API.Patches').applied()`)).not.toContain('PG-106');
      await load('pg106-purity-copy.xml');
      const { count, slotWarnings } = await measure();
      expect(count.list.filter((g) => !g.source && g.gems.length === 1).map((g) => g.label)).toHaveLength(9);
      // v0.24.0 adopts the copy as the sceptre's granted group: one group, its source the sceptre, Clarity I kept.
      expect(count.list.filter((g) => g.source).map((g) => ({ label: g.label, source: /^Item:1:Shrine Sceptre$/.test(String(g.source)), gems: g.gems })))
        .toEqual([{ label: 'Purity of Ice copy', source: true, gems: ['Purity of Ice', 'Clarity I'] }]);
      expect({ allowed: count.allowed, groups: count.groups, slotWarnings }).toEqual({ allowed: 9, groups: 9, slotWarnings: [] });
      expect(count.clarity).toBe(1);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "a group whose only gem PoB can't resolve (a gem id the pin lacks) counts, by PoB's own count: 10 with the nine plain groups",
    async () => {
      // The first fixture with the Purity copy replaced by a group holding one gem the pinned data doesn't have, as a
      // file a newer PoB saved would hold.
      const xml = fixture('pg106-purity-copy.xml').replace(
        /\t\t\t<Skill label="Purity of Ice copy"[\s\S]*?<\/Skill>\n/,
        '\t\t\t<Skill label="Unknown" enabled="true" includeInFullDPS="false" mainActiveSkill="1" mainActiveSkillCalcs="1">\n' +
          '\t\t\t\t<Gem gemId="Metadata/Items/Gems/SkillGemNotInThePin" nameSpec="Not In The Pin" level="1" quality="0" enabled="true"/>\n' +
          '\t\t\t</Skill>\n',
      );
      expect(xml).toContain('label="Unknown"');
      expect(xml).not.toContain('Purity of Ice copy');
      await load('pg106-unknown-gem.xml', xml);
      const { count } = await measure();
      const unknown = await evalLua<{ gems: number; resolved: boolean }>(`
        for _, g in ipairs(build.skillsTab.socketGroupList) do
          if g.label == 'Unknown' then
            local gem = g.gemList[1]
            return { gems = #g.gemList, resolved = (gem.gemData or gem.grantedEffect) ~= nil }
          end
        end`);
      expect(unknown).toEqual({ gems: 1, resolved: false });
      expect(count.groups).toBe(10);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'with a tenth plain group disabled and marked switched, the count is 10 and PoB warns past its 9 slots; unmarked, the disabled group counts nothing',
    async () => {
      await load('pg106-switched.xml');
      const unmarked = await measure();
      expect(unmarked.count.list.filter((g) => g.label === 'Switched').map((g) => g.enabled)).toEqual([false]);
      expect({ groups: unmarked.count.groups, slotWarnings: unmarked.slotWarnings }).toEqual({ groups: 9, slotWarnings: [] });

      // The mark's name, fixed for the compile to set (WU-161).
      expect(await evalLua<string>(`return require('API.Patches').SWITCHED`)).toBe('pob2Switched');
      expect(await evalLua<number>(MARK('Switched'))).toBe(1);
      const marked = await measure();
      expect(marked.count.groups).toBe(10);
      expect(marked.slotWarnings).toEqual([`${SLOT_WARNING} Max allowed is 9. You have 10 non-item/non-granted gem groups allocated.`]);
    },
    ENGINE_TIMEOUT,
  );

  describe('with the patch reverted', () => {
    let pobOwn: number | undefined;

    it(
      "reverts PG-118, reads PoB's own count with the disabled group marked switched, and applies the patch again",
      async () => {
        expect(await evalLua<string[]>(`return require('API.Patches').applied()`)).toContain('PG-118');
        try {
          expect(await evalLua<boolean>(`return require('API.Patches').revert('PG-118')`)).toBe(true);
          await load('pg106-switched.xml');
          expect(await evalLua<number>(MARK('Switched'))).toBe(1);
          pobOwn = (await measure()).count.groups;
        } finally {
          await evalLua(`require('API.Patches').apply('PG-118') return true`);
        }
        expect(await evalLua<string[]>(`return require('API.Patches').applied()`)).toContain('PG-118');
        expect((await measure()).count.groups).toBe(10);
      },
      ENGINE_TIMEOUT,
    );

    it(
      "with the patch reverted, PoB's own count with the disabled group marked switched is 9 (if this fails, PoB counts a switched group itself: remove PG-118's entry from pob-api/API/Patches.lua)",
      () => {
        // Unset only when the case before failed, which carries the setup error (D-509): this case asserts the bug alone.
        if (pobOwn === undefined) return;
        expect(pobOwn).toBe(9);
      },
    );
  });
});
