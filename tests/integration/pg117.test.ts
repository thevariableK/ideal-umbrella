/**
 * PG-117 (T-06 of the v0.24.0 upgrade; D-509; engine): a load after a load PoB raised on.
 *
 * Build:Init makes its import tab before its tree, items and skills tabs (`pob:Modules/Build.lua#"self.importTab = new("ImportTab")"`[:523]),
 * and the import tab's constructor fills its build-planner export dropdowns from the build's tabs
 * (`pob:Classes/ImportTab.lua#ImportTabClass:RefreshBuildPlannerSets`[:494-531]), so it reads the previous build's. After a load PoB raised
 * on, one of them holds an empty list, `SetSel(1)` calls the dropdown's select function with no entry
 * (`pob:Classes/DropDownControl.lua#DropDownClass:SetSel`[:166-175]), and every later load raises in the import tab. The PG-117 entry of
 * `pob-api/API/Patches.lua` skips the refresh when a list would be empty; the load's SyncLoadouts fills the dropdowns
 * from the new build.
 *
 * The raising load is the protocol test's (`tests/integration/protocol.lua.test.ts`, AC-E6): a spec with classId 999,
 * which PoB's PassiveSpec refuses. The load after it is `weapon-set-2.xml`, the fixture the compatibility check
 * reported refused on v0.24.0 because it followed a refused fixture.
 */
import fs from 'fs';
import path from 'path';
import { it, expect, beforeAll, afterAll } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startLuaLineClient, type LuaLineClient } from '../helpers/luaLineClient';

const FIXTURES = path.resolve(__dirname, '..', 'fixtures', 'builds');
const ENGINE_TIMEOUT = 180_000;

const GOLDEN = fs.readFileSync(path.join(FIXTURES, 'grenadator.xml'), 'utf8');
const WEAPON_SET_2 = fs.readFileSync(path.join(FIXTURES, 'weapon-set-2.xml'), 'utf8');
const RAISING_XML =
  '<?xml version="1.0" encoding="UTF-8"?><PathOfBuilding2><Build level="1" targetVersion="0_1"/>' +
  '<Tree activeSpec="1"><Spec treeVersion="0_5" classId="999" ascendClassId="0" nodes=""/></Tree></PathOfBuilding2>';

interface Reply {
  ok: boolean;
  code?: string;
  error?: string;
}

engineDescribe('PG-117: a load after a load PoB raised on (D-509)', () => {
  let engine: LuaLineClient;

  const evalLua = async <T>(code: string): Promise<T> => {
    const reply = await engine.request('__test_eval', { code }, { timeoutMs: 120_000 });
    expect({ ok: reply.ok, error: reply.error }).toEqual({ ok: true, error: undefined });
    return reply.result as T;
  };

  const load = async (name: string, xml: string): Promise<Reply> =>
    (await engine.request('load_build_xml', { xml, name }, { timeoutMs: 120_000 })) as Reply;

  /** A good load, then the raising one, which fails in PoB's PassiveSpec. */
  const raise = async (): Promise<void> => {
    expect(await load('Golden', GOLDEN)).toMatchObject({ ok: true });
    const failed = await load('BadClass', RAISING_XML);
    expect(failed).toMatchObject({ ok: false, code: 'LOAD_FAILED' });
    expect(failed.error).toContain('PassiveSpec.lua');
  };

  beforeAll(async () => {
    engine = await startLuaLineClient({ testActions: true });
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await engine?.close();
  });

  it(
    'bootstrap applies PG-117, and weapon-set-2.xml loads after a load PoB raised on, both its loadouts listed',
    async () => {
      expect(await evalLua<string[]>(`return require('API.Patches').applied()`)).toContain('PG-117');
      await raise();
      expect(await load('weapon-set-2.xml', WEAPON_SET_2)).toEqual(expect.objectContaining({ ok: true }));
      const state = await evalLua<{ name: string; specs: number; planner: number[] }>(`
        local c = build.importTab.controls
        return { name = build.buildName, specs = #build.treeTab.specList,
          planner = { #c.buildPlannerSpec.list, #c.buildPlannerSkillSet.list, #c.buildPlannerItemSet.list } }`);
      // The load's SyncLoadouts filled the export dropdowns from the new build's own sets.
      expect(state.name).toBe('weapon-set-2.xml');
      expect(state.specs).toBeGreaterThan(0);
      expect(state.planner.every((n) => n > 0)).toBe(true);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "with the wrap reverted, a load after a load PoB raised on fails in PoB's import tab (if this fails, PoB no longer reads an empty build-planner list after a failed load: remove PG-117's entry from pob-api/API/Patches.lua)",
    async () => {
      await raise();
      expect(await evalLua<boolean>(`return require('API.Patches').revert('PG-117')`)).toBe(true);
      let after: Reply;
      try {
        after = await load('weapon-set-2.xml', WEAPON_SET_2);
      } finally {
        await evalLua(`require('API.Patches').apply('PG-117') return true`);
      }
      expect(after).toMatchObject({ ok: false, code: 'LOAD_FAILED' });
      expect(after.error).toContain('ImportTab.lua');
    },
    ENGINE_TIMEOUT,
  );

  it(
    'with the wrap applied again, the engine recovers: the next load of the golden build succeeds',
    async () => {
      expect(await load('GoldenAgain', GOLDEN)).toMatchObject({ ok: true });
      expect(await evalLua<string>(`return build.buildName`)).toBe('GoldenAgain');
    },
    ENGINE_TIMEOUT,
  );
});
