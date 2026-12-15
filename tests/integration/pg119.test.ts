/**
 * PG-119 (D-509; the v0.25.0 upgrade, G-13; engine, Lua-direct): a file whose specs are on an older tree lists its
 * title-paired loadouts.
 *
 * PoB lists a spec with no `{id}` link under its label, "[<tree>] <title>" when the spec isn't on the latest tree, and
 * pairs it with the item, skill and config sets of that label (`pob:Modules/Build.lua#"t_insert(treeList, (spec.treeVersion ~= latestTreeVersion"`),
 * while the sets hold the plain title. Since v0.25.0 made 1_0 the latest tree, a 0_5 file with more than one set of a
 * type lists none of its title-paired loadouts, and PoB's lookup of the label finds the spec but none of its sets
 * (`pob:Modules/Build.lua#buildMode:GetLoadoutByName`). `pob-api/API/Patches.lua`'s PG-119 entry pairs those specs by
 * their plain title, listed under PoB's label, and fills the sets of the label's lookup from the plain title's.
 *
 * The fixture is the importer's, `tests/fixtures/builds/imported-character.xml`: two specs on tree 0_5, "Endgame" and
 * "Leveling", each with an item, a skill and a config set of the same title, Endgame active. Every list is the engine's
 * `manage_sets` (`pob-api/API/Sets.lua`), which reads PoB's own synced loadout menu.
 */
import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startLuaLineClient, type LuaLineClient } from '../helpers/luaLineClient';

const REPO = path.resolve(__dirname, '..', '..');
const FILE = 'imported-character.xml';
const XML = fs.readFileSync(path.join(REPO, 'tests', 'fixtures', 'builds', FILE), 'utf8');
const ENGINE_TIMEOUT = 180_000;

interface Loadout {
  name: string;
  active: boolean;
  specId?: number;
  itemSetId?: number;
  skillSetId?: number;
  configSetId?: number;
}

/** The active spec and sets, and the loadout menu's selected row, as PoB holds them. */
const ACTIVE = `
  local control = build.controls.buildLoadouts
  return {
    spec = build.treeTab.activeSpec,
    itemSet = build.itemsTab.activeItemSetId,
    skillSet = build.skillsTab.activeSkillSetId,
    configSet = build.configTab.activeConfigSetId,
    selected = control.list[control.selIndex],
  }`;

engineDescribe("PG-119 (D-509): an older tree's title-paired loadouts, listed and selected under PoB's label", () => {
  let engine: LuaLineClient;

  const evalLua = async <T>(code: string): Promise<T> => {
    const reply = await engine.request('__test_eval', { code }, { timeoutMs: 120_000 });
    expect({ ok: reply.ok, error: reply.error }).toEqual({ ok: true, error: undefined });
    return reply.result as T;
  };

  const load = async (): Promise<void> => {
    const reply = await engine.request('load_build_xml', { xml: XML, name: FILE }, { timeoutMs: 120_000 });
    expect({ ok: reply.ok, error: reply.error }).toEqual({ ok: true, error: undefined });
  };

  const loadouts = async (params: Record<string, unknown> = { action: 'list' }): Promise<Loadout[]> => {
    const reply = await engine.request('manage_sets', { setType: 'loadout', ...params }, { timeoutMs: 120_000 });
    expect({ ok: reply.ok, error: reply.error }).toEqual({ ok: true, error: undefined });
    return (reply.result as { loadouts: Loadout[] }).loadouts;
  };

  beforeAll(async () => {
    engine = await startLuaLineClient({ testActions: true });
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await engine?.close();
  });

  it(
    "bootstrap applies PG-119: both 0_5 loadouts are listed under PoB's label with their own sets, Endgame active and selected",
    async () => {
      expect(await evalLua<string[]>(`return require('API.Patches').applied()`)).toContain('PG-119');
      await load();
      expect(await evalLua<string>(`return latestTreeVersion`)).toBe('1_0');
      expect(await loadouts()).toEqual([
        { name: '[0_5] Endgame', active: true, specId: 1, itemSetId: 1, skillSetId: 1, configSetId: 1 },
        { name: '[0_5] Leveling', active: false, specId: 2, itemSetId: 2, skillSetId: 2, configSetId: 2 },
      ]);
      expect(await evalLua(ACTIVE)).toEqual({ spec: 1, itemSet: 1, skillSet: 1, configSet: 1, selected: '[0_5] Endgame' });
    },
    ENGINE_TIMEOUT,
  );

  it(
    "a select by PoB's label reaches the loadout's spec and sets, and back",
    async () => {
      await load();
      const leveling = await loadouts({ action: 'select', title: '[0_5] Leveling' });
      expect(leveling.filter((l) => l.active).map((l) => l.name)).toEqual(['[0_5] Leveling']);
      expect(await evalLua(ACTIVE)).toEqual({ spec: 2, itemSet: 2, skillSet: 2, configSet: 2, selected: '[0_5] Leveling' });
      // The plain title is no loadout name: the menu lists PoB's label.
      const plain = await engine.request('manage_sets', { setType: 'loadout', action: 'select', title: 'Endgame' }, { timeoutMs: 120_000 });
      expect(plain.ok).toBe(false);
      expect(String(plain.error)).toContain('no loadout named "Endgame"');
      const endgame = await loadouts({ action: 'select', title: '[0_5] Endgame' });
      expect(endgame.filter((l) => l.active).map((l) => l.name)).toEqual(['[0_5] Endgame']);
      expect(await evalLua(ACTIVE)).toEqual({ spec: 1, itemSet: 1, skillSet: 1, configSet: 1, selected: '[0_5] Endgame' });
    },
    ENGINE_TIMEOUT,
  );

  it(
    "a brace-linked loadout stays PoB's: with the specs and sets linked {1} and {2}, PoB's own names and pairing",
    async () => {
      await load();
      await evalLua(`
        local function link(list, order, title, tag)
          for _, id in ipairs(order) do
            if (list[id].title or 'Default') == title then list[id].title = title .. ' ' .. tag end
          end
        end
        for _, spec in ipairs(build.treeTab.specList) do
          spec.title = spec.title .. (spec.title == 'Endgame' and ' {1}' or ' {2}')
        end
        for _, pair in ipairs({ { 'Endgame', '{1}' }, { 'Leveling', '{2}' } }) do
          link(build.itemsTab.itemSets, build.itemsTab.itemSetOrderList, pair[1], pair[2])
          link(build.skillsTab.skillSets, build.skillsTab.skillSetOrderList, pair[1], pair[2])
          link(build.configTab.configSets, build.configTab.configSetOrderList, pair[1], pair[2])
        end
        return true`);
      expect((await loadouts()).map((l) => [l.name, l.specId, l.itemSetId])).toEqual([
        ['Endgame {1}', 1, 1],
        ['Leveling {2}', 2, 2],
      ]);
    },
    ENGINE_TIMEOUT,
  );

  describe('with the patch reverted', () => {
    let pobOwn: string[] | undefined;

    it(
      "reverts PG-119, reads PoB's own loadout list of imported-character.xml, and applies the patch again",
      async () => {
        expect(await evalLua<string[]>(`return require('API.Patches').applied()`)).toContain('PG-119');
        try {
          expect(await evalLua<boolean>(`return require('API.Patches').revert('PG-119')`)).toBe(true);
          await load();
          pobOwn = (await loadouts()).map((l) => l.name);
        } finally {
          await evalLua(`require('API.Patches').apply('PG-119') return true`);
        }
        expect(await evalLua<string[]>(`return require('API.Patches').applied()`)).toContain('PG-119');
        expect((await loadouts()).map((l) => l.name)).toEqual(['[0_5] Endgame', '[0_5] Leveling']);
      },
      ENGINE_TIMEOUT,
    );

    it(
      "with the patch reverted, PoB's own loadout list of imported-character.xml, two title-paired loadouts on tree 0_5, holds neither (if this fails, PoB pairs an older tree's loadout by its title: remove PG-119's entry from pob-api/API/Patches.lua)",
      () => {
        // Unset only when the case before failed, which carries the setup error (D-509): this case asserts the bug alone.
        if (pobOwn === undefined) return;
        expect(pobOwn).not.toContain('[0_5] Endgame');
        expect(pobOwn).not.toContain('[0_5] Leveling');
        expect(pobOwn).not.toContain('Endgame');
        expect(pobOwn).not.toContain('Leveling');
      },
    );
  });
});
