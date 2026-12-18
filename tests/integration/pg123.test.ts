/**
 * PG-123 (D-509; the v0.26.0 upgrade's D-1; engine, Lua-direct): PoB's `minionTypes:` debug print, dropped in the bridge.
 *
 * PoB v0.26.0 prints a line from calcs.perform's loop over the active skills
 * (`pob:Modules/CalcPerform.lua#"ConPrintf("minionTypes: %d, undeadMinionTypes %d""`), one per active skill per
 * calculation, through its host's global ConPrintf (`pob:_SimpleGraphic.def.lua#ConPrintf`), which bootstrap routes to
 * stderr. `pob-api/API/Patches.lua`'s PG-123 entry wraps that global and drops a call by its format string, before PoB
 * formats it; every other ConPrintf call is PoB's. PoB's own start prints the line three times before bootstrap applies the
 * patches (step 5d, after the wrapper's OnInit, whose blank build is calculated), so the stderr read starts at the banner.
 *
 * Every count is of the lines PoB hands to `print` while the engine recalculates the golden build
 * (`tests/fixtures/builds/grenadator.xml`), read by swapping the global `print` that ConPrintf calls for the length of
 * one calculation.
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
/** PoB's print, by the opening words of its format. */
const PRINT = 'minionTypes: ';

interface Printed {
  /** The lines that open with PoB's print. */
  minionTypes: number;
  /** Every other line, in order. */
  other: string[];
}

/** Runs `body` with the global `print` swapped for a counter, and returns what PoB printed. */
const PRINTED = (body: string) => `
  local out = { minionTypes = 0, other = {} }
  local pobPrint = print
  print = function(...)
    local line = tostring((...))
    if line:sub(1, ${PRINT.length}) == ${JSON.stringify(PRINT)} then
      out.minionTypes = out.minionTypes + 1
    else
      out.other[#out.other + 1] = line
    end
  end
  local ok, err = pcall(function() ${body} end)
  print = pobPrint
  if not ok then error(err, 0) end
  return out`;

/** One recalculation of the loaded build, as every tool's read runs one. */
const CALCULATE = PRINTED('build.calcsTab:BuildOutput()');

engineDescribe("PG-123 (D-509): PoB v0.26.0's minionTypes: print, dropped before it is formatted", () => {
  let engine: LuaLineClient;
  /** The length of the engine's stderr at its banner: PoB's start, before the patches apply, is before it. */
  let startup = 0;

  const evalLua = async <T>(code: string): Promise<T> => {
    const reply = await engine.request('__test_eval', { code }, { timeoutMs: 120_000 });
    expect({ ok: reply.ok, error: reply.error }).toEqual({ ok: true, error: undefined });
    return reply.result as T;
  };

  beforeAll(async () => {
    engine = await startLuaLineClient({ testActions: true });
    startup = engine.stderr().length;
    const reply = await engine.request('load_build_xml', { xml: XML, name: FILE }, { timeoutMs: 120_000 });
    expect({ ok: reply.ok, error: reply.error }).toEqual({ ok: true, error: undefined });
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await engine?.close();
  });

  it(
    'bootstrap applies PG-123: after the banner, a load and a get_stats of the golden build write no minionTypes: line to stderr, and a calculation prints none',
    async () => {
      expect(await evalLua<string[]>(`return require('API.Patches').applied()`)).toContain('PG-123');
      const stats = await engine.request('get_stats', {}, { timeoutMs: 120_000 });
      expect(stats.ok).toBe(true);
      expect(engine.stderr().slice(startup)).not.toContain(PRINT);
      expect((await evalLua<Printed>(CALCULATE)).minionTypes).toBe(0);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "the wrap drops ConPrintf by that format only: another format, or that text as an argument, is PoB's",
    async () => {
      const printed = await evalLua<Printed>(PRINTED(`
        ConPrintf('minionTypes: %d, undeadMinionTypes %d', 1, 2)
        ConPrintf('pg123 probe %d', 7)
        ConPrintf('%s', 'minionTypes: 3, undeadMinionTypes 4')`));
      expect(printed).toEqual({ minionTypes: 1, other: ['pg123 probe 7'] });
    },
    ENGINE_TIMEOUT,
  );

  describe('with the patch reverted', () => {
    let pobOwn: number | undefined;

    it(
      "reverts PG-123, recalculates the golden build with PoB's own ConPrintf, and applies the patch again",
      async () => {
        try {
          expect(await evalLua<boolean>(`return require('API.Patches').revert('PG-123')`)).toBe(true);
          pobOwn = (await evalLua<Printed>(CALCULATE)).minionTypes;
        } finally {
          await evalLua(`require('API.Patches').apply('PG-123') return true`);
        }
        expect(await evalLua<string[]>(`return require('API.Patches').applied()`)).toContain('PG-123');
        expect((await evalLua<Printed>(CALCULATE)).minionTypes).toBe(0);
      },
      ENGINE_TIMEOUT,
    );

    it(
      "with the patch reverted, PoB's own calculation of the golden build prints its minionTypes: line (if this fails, PoB no longer prints it: remove PG-123's entry from pob-api/API/Patches.lua)",
      () => {
        // Unset only when the case before failed, which carries the setup error (D-509): this case asserts the bug alone.
        if (pobOwn === undefined) return;
        expect(pobOwn).toBeGreaterThan(0);
      },
    );
  });
});
