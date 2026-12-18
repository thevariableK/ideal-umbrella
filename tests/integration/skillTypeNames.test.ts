/**
 * The v0.26.0 upgrade's U-2 (T-16; engine, Lua-direct): PoB's SkillType numbers as names, one name per number on every
 * run.
 *
 * PoB v0.26.0 renamed five skill types for 1.0 and kept each old name beside the new one, with the same value
 * (`pob:Data/Global.lua#"-- Renamed in 1.0, sharing the value of the old name"`), so inverting SkillType by `pairs` names
 * such a value by hash order, which LuaJIT seeds per process; PoB's own inversion, SkillTypeName, does
 * (`pob:Data/Global.lua#"SkillTypeName[v] = k"`). `pob-api/API/Util.lua`'s `skill_type_names` names it by its 1.0 name
 * (`SKILL_TYPES_RENAMED`), else by the first name in byte order; the compile's skill types, `lookup_game_data`, TestOps and
 * the data export read it.
 */
import { spawnSync } from 'child_process';
import path from 'path';
import { it, expect, beforeAll, afterAll } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startLuaLineClient, type LuaLineClient } from '../helpers/luaLineClient';
import { testOp } from '../helpers/testOps';
import { resolvePobApiDir } from '../../src/engine/pobPath';

const ENGINE_TIMEOUT = 180_000;

interface Names {
  shared: Array<{ value: number; names: string[]; chosen: string }>;
  renamed: Array<{ name: string; inPoB: boolean }>;
}

/** Runs Util.skill_type_names over `table` (a Lua table constructor) in a fresh luajit, and returns its JSON. */
function invert(table: string): Record<string, string> {
  const api = resolvePobApiDir().split(path.sep).join('/');
  const code = [
    `package.path = '${api}/?.lua;' .. package.path`,
    `local names = require('API.Util').skill_type_names(${table})`,
    'local keys = {}',
    'for k in pairs(names) do keys[#keys + 1] = k end',
    'table.sort(keys)',
    'local parts = {}',
    'for _, k in ipairs(keys) do parts[#parts + 1] = string.format("%q:%q", tostring(k), names[k]) end',
    'io.write("{" .. table.concat(parts, ",") .. "}")',
  ].join('\n');
  // An explicit env (AC-F28): luajit needs only PATH, as pobInternals' probe does.
  const env: NodeJS.ProcessEnv = { PATH: process.env.PATH, HOME: process.env.HOME, LANG: 'C' };
  const r = spawnSync(process.env.POB_CMD || 'luajit', ['-e', code], { env, encoding: 'utf8', timeout: 30_000 });
  expect({ status: r.status, stderr: r.stderr }).toEqual({ status: 0, stderr: '' });
  return JSON.parse(r.stdout) as Record<string, string>;
}

engineDescribe("U-2 (T-16): PoB's skill types named the same on every run", () => {
  let engine: LuaLineClient;

  beforeAll(async () => {
    engine = await startLuaLineClient({ testActions: true });
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await engine?.close();
  });

  it(
    "the pin's shared values are 1.0's five renames, each named by its 1.0 name",
    async () => {
      const { shared } = await testOp<Names>(engine, 'data', 'skill_type_names');
      expect(shared).toEqual([
        { value: 7, names: ['Damage', 'Hit'], chosen: 'Hit' },
        { value: 10, names: ['RequiresShield', 'ShieldSkill'], chosen: 'ShieldSkill' },
        { value: 21, names: ['MeleeSingleTarget', 'Strike'], chosen: 'Strike' },
        { value: 32, names: ['Triggers', 'TriggersOtherSkill'], chosen: 'TriggersOtherSkill' },
        { value: 33, names: ['Trapped', 'TriggeredByTrap'], chosen: 'TriggeredByTrap' },
      ]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "each value PoB names twice has exactly one name in Util.SKILL_TYPES_RENAMED, and each listed name is PoB's and shares its value (if this fails, PoB renamed or dropped a skill type: update SKILL_TYPES_RENAMED in pob-api/API/Util.lua)",
    async () => {
      const { shared, renamed } = await testOp<Names>(engine, 'data', 'skill_type_names');
      const listed = new Set(renamed.map((r) => r.name));
      for (const s of shared) {
        expect({ value: s.value, listed: s.names.filter((n) => listed.has(n)) }).toEqual({ value: s.value, listed: [s.chosen] });
      }
      const inShared = new Set(shared.flatMap((s) => s.names));
      for (const r of renamed) expect({ name: r.name, inPoB: r.inPoB, shared: inShared.has(r.name) }).toEqual({ name: r.name, inPoB: true, shared: true });
    },
    ENGINE_TIMEOUT,
  );
});

engineDescribe('U-2 (T-16): Util.skill_type_names over a table of its own, in fresh luajit processes', () => {
  it('a 1.0 name wins its value, any other shared value takes the first name in byte order, and five fresh processes agree', () => {
    const table = "{ Damage = 7, Hit = 7, Zeta = 9, Alpha = 9, Mid = 9, Attack = 1, [5] = 'not a name' }";
    const runs = Array.from({ length: 5 }, () => invert(table));
    expect(runs[0]).toEqual({ 1: 'Attack', 7: 'Hit', 9: 'Alpha' });
    for (const run of runs) expect(run).toEqual(runs[0]);
  });
});
