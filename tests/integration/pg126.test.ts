/**
 * PG-126 (D-509; the v0.26.0 upgrade's D-5; engine, Lua-direct): PoB's trap limit, read from the table that holds it.
 *
 * PoB v0.26.0's data dropped the character constant the active trap limit read, and the calculation falls back to
 * `data.characterConstants["TrapBaseLimit"]` (`pob:Modules/CalcSetup.lua#"modDB:NewMod("ActiveTrapLimit""`), but
 * TrapBaseLimit is a game constant (`pob:Data/Misc.lua#"["TrapBaseLimit"]"`), so every skill's ActiveTrapLimit is 0.
 * `pob-api/API/Patches.lua`'s PG-126 entry answers that one key of `data.characterConstants` with PoB's own
 * `data.gameConstants.TrapBaseLimit` (5), through the table's metatable. The mine limit stays PoB's 0 (PG-127, a gap:
 * 1.0's data has no mine constant, `pob:Modules/CalcSetup.lua#"modDB:NewMod("ActiveMineLimit""`).
 *
 * Every figure is of the golden build (`tests/fixtures/builds/grenadator.xml`), its main skill's output after one
 * recalculation, as every tool's read runs one.
 */
import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startLuaLineClient, type LuaLineClient } from '../helpers/luaLineClient';

const REPO = path.resolve(__dirname, '..', '..');
const FILE = 'grenadator.xml';
const XML = fs.readFileSync(path.join(REPO, 'tests', 'fixtures', 'builds', FILE), 'utf8');
const ENGINE_TIMEOUT = 180_000;

interface Limits {
  trap: number | null;
  mine: number | null;
}

/** One recalculation of the loaded build, then its main skill's two limits. */
const LIMITS = `
  build.calcsTab:BuildOutput()
  local out = build.calcsTab.mainOutput
  return { trap = out.ActiveTrapLimit, mine = out.ActiveMineLimit }`;

engineDescribe("PG-126 (D-509): PoB v0.26.0's trap limit, read from data.gameConstants", () => {
  let engine: LuaLineClient;

  const evalLua = async <T>(code: string): Promise<T> => {
    const reply = await engine.request('__test_eval', { code }, { timeoutMs: 120_000 });
    expect({ ok: reply.ok, error: reply.error }).toEqual({ ok: true, error: undefined });
    return reply.result as T;
  };

  beforeAll(async () => {
    engine = await startLuaLineClient({ testActions: true });
    const reply = await engine.request('load_build_xml', { xml: XML, name: FILE }, { timeoutMs: 120_000 });
    expect({ ok: reply.ok, error: reply.error }).toEqual({ ok: true, error: undefined });
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await engine?.close();
  });

  it(
    "bootstrap applies PG-126: the golden build's main skill reads PoB's data.gameConstants.TrapBaseLimit, 5, as its active trap limit",
    async () => {
      expect(await evalLua<string[]>(`return require('API.Patches').applied()`)).toContain('PG-126');
      expect(await evalLua<number>(`return data.gameConstants.TrapBaseLimit`)).toBe(5);
      expect((await evalLua<Limits>(LIMITS)).trap).toBe(5);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "PG-127: the active mine limit stays PoB's, 0 (if this fails, PoB gives mines a limit again: re-read PG-127 in docs/build-guide/pob-gaps.md)",
    async () => {
      expect((await evalLua<Limits>(LIMITS)).mine).toBe(0);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "the patch answers TrapBaseLimit alone, and a walk over data.characterConstants (lookup_game_data's constants, the data export) doesn't see it",
    async () => {
      const seen = await evalLua<{ raw: boolean; walked: boolean; other: boolean }>(`
        local walked = false
        for k in pairs(data.characterConstants) do if k == 'TrapBaseLimit' then walked = true end end
        return {
          raw = rawget(data.characterConstants, 'TrapBaseLimit') ~= nil,
          walked = walked,
          other = data.characterConstants.pg126_probe_key ~= nil,
        }`);
      expect(seen).toEqual({ raw: false, walked: false, other: false });
    },
    ENGINE_TIMEOUT,
  );

  describe('with the patch reverted', () => {
    let pobOwn: Limits | undefined;

    it(
      "reverts PG-126, recalculates the golden build with PoB's own constants, and applies the patch again",
      async () => {
        try {
          expect(await evalLua<boolean>(`return require('API.Patches').revert('PG-126')`)).toBe(true);
          expect(await evalLua<boolean>(`return getmetatable(data.characterConstants) == nil`)).toBe(true);
          pobOwn = await evalLua<Limits>(LIMITS);
        } finally {
          await evalLua(`require('API.Patches').apply('PG-126') return true`);
        }
        expect(await evalLua<string[]>(`return require('API.Patches').applied()`)).toContain('PG-126');
        expect((await evalLua<Limits>(LIMITS)).trap).toBe(5);
      },
      ENGINE_TIMEOUT,
    );

    it(
      "with the patch reverted, PoB's own active trap limit of the golden build's main skill is 0 (if this fails, PoB reads the trap limit itself: remove PG-126's entry from pob-api/API/Patches.lua)",
      () => {
        // Unset only when the case before failed, which carries the setup error (D-509): this case asserts the bug alone.
        if (pobOwn === undefined) return;
        expect(pobOwn.trap).toBe(0);
      },
    );
  });
});
