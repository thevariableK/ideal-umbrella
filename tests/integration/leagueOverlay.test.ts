/**
 * AC-W159 (WU-166, amendment 16 §19, D-523; C-66), the engine half: the league overlay.
 *
 * - **Lua-direct** (bootstrap step 5e, `pob-api/API/Overlay.lua`): the engine started with a sidecar list in
 *   `POB2_OVERLAY_SIDECARS` adds a socketable for every slot key of `data/league/rune-slots.json` and a unique; an item of
 *   each slot type parses with the overlay entry loaded and takes its line; an entry the pin already defines (a soul core
 *   and a unique of PoB's) is skipped, logged and left as PoB has it; the items tab's rune list holds the overlay's. PoB's
 *   state is read through TestOps' `item.overlay_state`.
 * - **Through the server** (`startSessionFixture`, its own temporary `deps.stateDir`): `guide_run {new_run}` names the
 *   league folder; a plan whose helmet holds an overlay soul core compiles before the sidecar exists with the item text's
 *   own rune line, and, once a sidecar appears in the league folder after the engine started, the engine restarts before
 *   the next compile and measures the soul core from the sidecar's line, the record's `overlay` naming it; the lookups
 *   mark the overlay's entries "not in PoB's release".
 *
 * The sidecars are written here, by hand, in Appendix A.11's form; their entries are invented, none poe2db's.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startLuaLineClient, type LuaLineClient } from '../helpers/luaLineClient';
import { startSessionFixture, type SessionFixture } from '../helpers/engineSession';
import type { CompileRecord } from '../../src/plan/record';
import { OVERLAY_LIMITS } from '../../src/services/leagueOverlay';
import { testOp } from '../helpers/testOps';

const REPO = path.resolve(__dirname, '..', '..');
const LICH = path.join(REPO, 'tests', 'fixtures', 'plans', 'm27-wu137', 'lich', 'plan.json');
const SLOTS = JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'league', 'rune-slots.json'), 'utf8')).labels as Record<string, string[]>;
const ENGINE_TIMEOUT = 600_000;
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Every PoB slot key the table maps a label to. */
const KEYS = [...new Set(Object.values(SLOTS).flat())].sort();
/** The pin's own statOrders for "+# to maximum Life" and "+#% to Chaos Resistance" (rune lines, Data/ModRunes.lua). */
const LIFE_ORDER = 887;
const CHAOS_ORDER = 1024;
const TEST_RUNE = 'Saltmarsh Test Rune';
/** A socketable with a Bonded line and a limit: PoB 0.24 keeps the Bonded lines apart (`bonded`). */
const BONDED_RUNE = 'Saltmarsh Bonded Rune';
const TEST_UNIQUE = 'Saltmarsh Loop';
const PIN_CORE = "Hayoxi's Soul Core of Heatproofing";
const CORE = "Brinewarden's Soul Core of Tides";
const BAD_CORE = "Brinewarden's Soul Core of Nets";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'league-overlay-'));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

function writeSidecar(file: string, sidecar: Json): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(sidecar, null, 2)}\n`);
  return file;
}

/** A sidecar with one socketable on every slot key, a unique on a pin base, and two entries the pin already defines. */
const ALL_SLOTS = writeSidecar(path.join(tmp, 'lua', 'saltmarsh-rites.overlay.json'), {
  schemaVersion: 1,
  league: 'Saltmarsh Rites',
  fetched: '2026-11-09',
  socketables: [
    { name: TEST_RUNE, type: 'Rune', rank: [20], socketBound: false, slots: KEYS.map((k) => ({ label: k, keys: [k], lines: ['+7 to maximum Life'], statOrder: [LIFE_ORDER] })) },
    { name: PIN_CORE, type: 'SoulCore', rank: [50], socketBound: false, slots: [{ label: 'Helmets', keys: ['helmet'], lines: ['+99 to maximum Life'], statOrder: [LIFE_ORDER] }] },
    { name: BONDED_RUNE, type: 'Rune', rank: [40], socketBound: true, limit: 1, limitId: 'SaltmarshLimit', slots: [{ label: 'Helmets', keys: ['helmet'], lines: ['+5% to Chaos Resistance', 'Bonded: +9 to maximum Life'], statOrder: [CHAOS_ORDER, LIFE_ORDER] }] },
    // Two malformed entries, each refused whole: a statOrder that isn't a number (it would break the rune list's sort,
    // outside the per-file pcall) and a type that isn't a string.
    { name: 'Bad Order Rune', type: 'Rune', rank: [1], socketBound: false, slots: [{ label: 'Helmets', keys: ['helmet'], lines: ['+1 to maximum Life'], statOrder: ['x'] }] },
    { name: 'Bad Type Rune', type: 5, rank: [1], socketBound: false, slots: [{ label: 'Helmets', keys: ['helmet'], lines: ['+1 to maximum Life'], statOrder: [LIFE_ORDER] }] },
    // And a rank that isn't a number (PoB reads rank[1] of every rune of a slot type).
    { name: 'Bad Rank Rune', type: 'Rune', rank: ['x'], socketBound: false, slots: [{ label: 'Helmets', keys: ['helmet'], lines: ['+1 to maximum Life'], statOrder: [LIFE_ORDER] }] },
    // And PoB 0.24's socketing fields of the wrong type: a limit that isn't a number from 1, a flag that isn't true or false.
    { name: 'Bad Limit Rune', type: 'Rune', rank: [1], socketBound: false, limit: 0, slots: [{ label: 'Helmets', keys: ['helmet'], lines: ['+1 to maximum Life'], statOrder: [LIFE_ORDER] }] },
    { name: 'Bad Flag Rune', type: 'Rune', rank: [1], socketBound: false, canSocketInJewellery: 'yes', slots: [{ label: 'Helmets', keys: ['helmet'], lines: ['+1 to maximum Life'], statOrder: [LIFE_ORDER] }] },
  ],
  uniques: [
    { name: TEST_UNIQUE, base: 'Gold Ring', level: 30, implicits: ['(6-15)% increased Rarity of Items found'], explicits: ['+(30-40) to maximum Life', '+(10-15)% to Cold Resistance'] },
    { name: 'Andvarius', base: 'Gold Ring', level: 1, implicits: [], explicits: ['+1 to maximum Life'] },
  ],
  skipped: [],
});

engineDescribe('AC-W159 (WU-166, D-523): the overlay, bootstrap step 5e (Lua-direct)', () => {
  let lua: LuaLineClient;
  let facts: Json;

  beforeAll(async () => {
    lua = await startLuaLineClient({ env: { POB2_OVERLAY_SIDECARS: JSON.stringify([ALL_SLOTS]) } });
    facts = await testOp<Json>(lua, 'item', 'overlay_state', { keys: KEYS, rune: TEST_RUNE, pinCore: PIN_CORE, unique: TEST_UNIQUE, bondedRune: BONDED_RUNE }, { timeoutMs: 300_000 });
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await lua?.close();
  });

  it('adds the socketable and the unique, and only those: the entries the pin already defines are skipped (retired) and logged', () => {
    expect(facts.added).toEqual([TEST_UNIQUE, TEST_RUNE, BONDED_RUNE].sort());
    expect(facts.isOverlay).toEqual({ rune: true, pinCore: false, andvarius: false });
    // PoB's own soul core and unique stay as PoB has them.
    expect(facts.pinCore).toBe('+40% of Armour also applies to Cold Damage');
    expect(facts.andvarius).toBe(1);
    expect(lua.stderr()).toContain(`[Overlay] ${PIN_CORE} is in PoB's release: skipped (retired)`);
    expect(lua.stderr()).toContain("[Overlay] Andvarius is in PoB's release: skipped (retired)");
  });

  it('an item of each slot type parses with the overlay entry loaded, PoB\'s own item of that type too, and takes the overlay\'s line', () => {
    const rows = facts.slots as Json[];
    // Every key has an item type. (Until PoB v0.26.0 the three idols labelled "Martial Weapon, Wand or Staff" had a key of
    // their own, "martial weapon wand or staff", which no item type has; v0.26.0 keys them "weapon".)
    const withBase = rows.filter((r) => r.base);
    expect(rows.filter((r) => !r.base).map((r) => r.key)).toEqual([]);
    expect(withBase.length).toBe(KEYS.length);
    for (const r of withBase) {
      expect({ key: r.key, plain: r.plain, parsed: r.parsed }).toEqual({ key: r.key, plain: true, parsed: true });
      // The rebuilt rune line is the overlay's (+7, once per key the item's types match), never the text's +1.
      expect({ key: r.key, lines: r.lines.every((l: string) => /^\+\d+ to maximum Life$/.test(l) && l !== '+1 to maximum Life'), some: r.lines.length > 0 }).toEqual({ key: r.key, lines: true, some: true });
      // The items tab's rune choices for the item are built (PoB 0.24 reads each entry's modLines) and offer the rune.
      expect({ key: r.key, offered: r.offered, error: r.offeredError }).toEqual({ key: r.key, offered: true, error: undefined });
    }
  });

  it("writes a socketable in PoB 0.24's shape: its Bonded lines apart, its rank as levelReq, its limit, and PoB's display lines in the rune list", () => {
    expect(facts.bonded).toEqual({
      lines: ['+5% to Chaos Resistance'],
      bonded: '+9 to maximum Life',
      bondedOrder: LIFE_ORDER,
      levelReq: 40,
      limit: 1,
      limitId: 'SaltmarshLimit',
      socketBound: true,
      display: ['+5% to Chaos Resistance', 'Bonded: +9 to maximum Life'],
    });
  });

  it('refuses an entry whose statOrder or rank is no number or whose type is no string, logged, and step 5e goes on to the others', () => {
    expect({ inData: facts.badInData, inList: facts.runeListBad, ordered: facts.runeListSorted }).toEqual({ inData: false, inList: false, ordered: true });
    expect(lua.stderr()).toContain('Bad Order Rune: the statOrder of "+1 to maximum Life" is not a number');
    expect(lua.stderr()).toContain('Bad Type Rune: its type is not a string');
    expect(lua.stderr()).toContain('Bad Rank Rune: its rank is not a number');
    expect(lua.stderr()).toContain('Bad Limit Rune: its limit is not a number');
    expect(lua.stderr()).toContain('Bad Flag Rune: its canSocketInJewellery is not true or false');
  });

  it("puts the socketable in the items tab's rune list, and the unique in PoB's unique database", () => {
    expect(facts.runeListHas).toBe(true);
    expect(facts.unique).toEqual({ base: 'Gold Ring', explicit: 2, implicit: 1 });
  });
});

const read = (file: string): Json => JSON.parse(fs.readFileSync(file, 'utf8')) as Json;

// The text's own rune line, +1%, is what PoB keeps for a rune it doesn't know; one it knows it rebuilds from its data.
const HELMET = ['Rarity: Rare', 'Brine Crown', 'Sorcerous Tiara', 'Sockets: S', `Rune: ${CORE}`, 'Implicits: 0', '{rune}+1% to Chaos Resistance', '+40 to maximum Energy Shield'].join('\n');
const GLOVES = ['Rarity: Rare', 'Brine Grip', 'Vaal Gloves', 'Sockets: S', `Rune: ${BAD_CORE}`, 'Implicits: 0', '{rune}+5% to Chaos Resistance', '+30 to maximum Energy Shield'].join('\n');
/** The sidecar that adds the helmet's soul core, +17% to Chaos Resistance. */
const CORE_SIDECAR = (league: string, file = 'saltmarsh-rites.overlay.json') =>
  writeSidecar(path.join(league, file), {
    schemaVersion: 1,
    league: 'Saltmarsh Rites',
    fetched: '2026-11-09',
    socketables: [
      { name: CORE, type: 'SoulCore', rank: [50], socketBound: false, slots: [{ label: 'Helmets', keys: ['helmet'], lines: ['+17% to Chaos Resistance'], statOrder: [CHAOS_ORDER] }] },
      // Refused by Overlay.lua (a statOrder that isn't a number), so the engine never loads it and no record names it.
      { name: BAD_CORE, type: 'SoulCore', rank: [50], socketBound: false, slots: [{ label: 'Gloves', keys: ['gloves'], lines: ['+5% to Chaos Resistance'], statOrder: ['x'] }] },
    ],
    uniques: [{ name: TEST_UNIQUE, base: 'Gold Ring', level: 30, implicits: ['(6-15)% increased Rarity of Items found'], explicits: ['+(30-40) to maximum Life'] }],
    skipped: [],
  });

/** The LICH fixture's stage with the helmet, compiled measure-only in a run folder of `f`; its record. */
async function compileHelmet(f: SessionFixture, slug: string): Promise<CompileRecord> {
  const plan = read(LICH);
  const s = plan.stages[0];
  s.items.slots = [...s.items.slots.filter((x: Json) => x.slot !== 'Helmet' && x.slot !== 'Gloves'), { slot: 'Helmet', text: HELMET }, { slot: 'Gloves', text: GLOVES }];
  plan.stages = [s];
  const made = await f.call('guide_run', { new_run: slug });
  if (made.isError) throw new Error(`guide_run failed: ${made.text}`);
  const abs = /^Created run folder (.+)$/m.exec(made.text)![1];
  const planPath = /^plan_path for this run: (\S+)$/m.exec(made.text)![1];
  fs.writeFileSync(path.join(f.guides, planPath), `${JSON.stringify(plan, null, 2)}\n`);
  const out = await f.call('compile_plan', { plan_path: planPath, measure_only: true });
  expect({ isError: out.isError, text: out.isError ? out.text : '' }).toEqual({ isError: false, text: '' });
  return read(path.join(abs, 'compile-record.json')) as unknown as CompileRecord;
}

engineDescribe('AC-W159 (WU-166, D-523): the overlay through the server, a sidecar in the league folder', () => {
  let f: SessionFixture;
  let league: string;
  const compile = (slug: string) => compileHelmet(f, slug);

  beforeAll(async () => {
    f = await startSessionFixture({ testActions: true });
    league = path.join(path.resolve(f.server.deps.stateDir), 'league');
  }, ENGINE_TIMEOUT);

  afterAll(async () => f?.close(), 60_000);

  it(
    "guide_run {new_run} names the league folder; a sidecar that appears there after the engine started is measured at the next compile, and the record's overlay names its item",
    async () => {
      const made = await f.call('guide_run', { new_run: 'overlay-check' });
      expect(made.text.split('\n')).toContain(`leagueFolder: ${league}`);
      // It exists once named, so ideal-umbrella-league-digest --running, which writes only an existing league folder, can.
      expect(fs.statSync(league).isDirectory()).toBe(true);
      // Before any sidecar: the engine starts with none, and the text's own rune line is what PoB measures.
      const before = await compile('overlay-before');
      const stage = Object.keys(before.stages)[0];
      const pid = f.session.enginePid();
      expect(pid).not.toBeNull();
      expect(before.stages[stage].overlay).toBeUndefined();
      // The sidecar appears while the engine runs.
      CORE_SIDECAR(league);
      const after = await compile('overlay-after');
      // The engine restarted to read it (bootstrap step 5e), and the soul core's line is the sidecar's: +17% for +1%.
      expect(f.session.enginePid()).not.toBe(pid);
      expect(before.stages[stage].outputs.ChaosResist).toBeLessThan(50);
      expect(after.stages[stage].outputs.ChaosResist - before.stages[stage].outputs.ChaosResist).toBe(16);
      // Only what the engine loaded: the refused gloves' core isn't named.
      expect(after.stages[stage].overlay).toEqual([CORE]);
    },
    ENGINE_TIMEOUT,
  );

  it('the lookups mark the overlay\'s entries "not in PoB\'s release": a unique, and a socketable\'s mod hit', async () => {
    const unique = await f.call('lookup_game_data', { mode: 'unique', query: TEST_UNIQUE });
    expect(unique.isError).toBe(false);
    expect(unique.text).toContain(`## ${TEST_UNIQUE} (Ring)`);
    expect(unique.text).toContain("Not in PoB's release: the league overlay adds it from poe2db's lines (D-523).");
    // The overlay's limits, once in the reply (§19: wherever an overlay item is shown).
    expect(unique.text.split(OVERLAY_LIMITS).length - 1).toBe(1);
    const mod = await f.call('lookup_game_data', { mode: 'mechanic', query: '+17% to Chaos Resistance', kind: 'mod' });
    expect(mod.isError).toBe(false);
    expect(mod.text).toContain(`[mod] ${CORE} (helmet) (Runes mods): +17% to Chaos Resistance (not in PoB's release: the league overlay's, from poe2db)`);
    expect(mod.text.split(OVERLAY_LIMITS).length - 1).toBe(1);
    // PoB's own soul core carries no mark.
    const pin = await f.call('lookup_game_data', { mode: 'mechanic', query: '+13% to Chaos Resistance', kind: 'mod' });
    expect(pin.text).toContain('(Runes mods): +13% to Chaos Resistance');
    expect(pin.text).not.toContain("not in PoB's release");
    expect(pin.text).not.toContain(OVERLAY_LIMITS);
  }, ENGINE_TIMEOUT);
});

engineDescribe('AC-W159 (WU-166, D-523): a changed sidecar list restarts the engine and keeps the build', () => {
  let f: SessionFixture;
  let league: string;
  let n = 0;
  /** A new sidecar in the league folder, holding a unique of its own. */
  const sidecarNow = () => {
    n += 1;
    return writeSidecar(path.join(league, `restart-${n}.overlay.json`), {
      schemaVersion: 1,
      league: 'Saltmarsh Rites',
      fetched: '2026-11-09',
      socketables: [],
      uniques: [{ name: `Brine Loop ${n}`, base: 'Gold Ring', level: 1, implicits: [], explicits: ['+(10-20) to maximum Life'] }],
      skipped: [],
    });
  };
  const level = async (): Promise<number> => {
    const { value } = await f.session.run({ tool: 'test:level', kind: 'read' }, async (ctx) => testOp<number>(ctx.client, 'build', 'character_level'));
    return value;
  };

  beforeAll(async () => {
    f = await startSessionFixture({ testActions: true });
    league = path.join(path.resolve(f.server.deps.stateDir), 'league');
    fs.mkdirSync(league, { recursive: true });
  }, ENGINE_TIMEOUT);

  afterAll(async () => f?.close(), 60_000);

  it(
    'an engine that holds only the build it started with (no snapshot, nothing changed) restarts afresh to read a new sidecar',
    async () => {
      // A lookup starts the engine: PoB's empty build, no load, no snapshot.
      expect((await f.call('lookup_game_data', { mode: 'unique', query: 'Andvarius' })).isError).toBe(false);
      const pid = f.session.enginePid();
      expect(pid).not.toBeNull();
      expect(f.session.loaded?.path).toBeNull();
      sidecarNow();
      const found = await f.call('lookup_game_data', { mode: 'unique', query: `Brine Loop ${n}` });
      expect(found.isError).toBe(false);
      expect(found.text).toContain(`## Brine Loop ${n} (Ring)`);
      expect(f.session.enginePid()).not.toBe(pid);
      expect(found.text).not.toContain('restored the build');
    },
    ENGINE_TIMEOUT,
  );

  it(
    'an unchanged sidecar list keeps the same engine across loads; a changed one restarts it, and lua_reload_build {} still reloads its file',
    async () => {
      expect((await f.call('lua_load_build', { build_name: 'grenadator' })).isError).toBe(false);
      const pid = f.session.enginePid();
      expect((await f.call('lua_load_build', { build_name: 'grenadator' })).isError).toBe(false);
      expect(f.session.enginePid()).toBe(pid);
      sidecarNow();
      const revision = f.session.revision;
      const reload = await f.call('lua_reload_build', {});
      expect({ isError: reload.isError, text: reload.isError ? reload.text : '' }).toEqual({ isError: false, text: '' });
      expect(reload.text).toContain("The league overlay's sidecars changed: the engine restarted to read them and restored the build");
      expect(f.session.enginePid()).not.toBe(pid);
      expect(f.session.loaded?.path).toBe('grenadator.xml');
      // The revision moves at the restart (the numbers may), then again for the reload.
      expect(f.session.revision).toBe(revision + 2);
      expect(f.session.isDirty()).toBe(false);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "a load that fails after a sidecar change keeps the build and its unsaved changes",
    async () => {
      expect((await f.call('set_character_level', { level: 77 })).isError).toBe(false);
      expect(f.session.isDirty()).toBe(true);
      const pid = f.session.enginePid();
      sidecarNow();
      const missing = await f.call('lua_load_build', { build_name: 'no-such-build' });
      expect(missing.isError).toBe(true);
      expect(f.session.enginePid()).not.toBe(pid);
      expect(f.session.loaded?.path).toBe('grenadator.xml');
      expect(f.session.isDirty()).toBe(true);
      expect(await level()).toBe(77);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'a lookup sees an entry of a sidecar written after the engine started, the build kept as it was',
    async () => {
      const pid = f.session.enginePid();
      const dirty = f.session.isDirty();
      const revision = f.session.revision;
      sidecarNow();
      const found = await f.call('lookup_game_data', { mode: 'unique', query: `Brine Loop ${n}` });
      expect(found.isError).toBe(false);
      expect(found.text).toContain(`## Brine Loop ${n} (Ring)`);
      expect(found.text).toContain("Not in PoB's release");
      expect(f.session.enginePid()).not.toBe(pid);
      expect(f.session.revision).toBe(revision + 1);
      expect(f.session.isDirty()).toBe(dirty);
      expect(f.session.loaded?.path).toBe('grenadator.xml');
      expect(await level()).toBe(77);
      // And no restart while the list stays as it is.
      const again = f.session.enginePid();
      expect((await f.call('lookup_game_data', { mode: 'unique', query: `Brine Loop ${n}` })).isError).toBe(false);
      expect(f.session.enginePid()).toBe(again);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "an engine not restarted (its build changed, with no snapshot to restore) keeps its sidecars, and the record's overlay names only what it loaded",
    async () => {
      // The build changed since the engine's spawn; a failed export leaves no snapshot (set here by hand).
      expect(f.session.revision).toBeGreaterThan(0);
      (f.session as unknown as { snapshot: unknown }).snapshot = null;
      const pid = f.session.enginePid();
      CORE_SIDECAR(league, 'core.overlay.json');
      const kept = await compileHelmet(f, 'overlay-kept');
      const stage = Object.keys(kept.stages)[0];
      // No restart: the engine never read the new sidecar, so the record names no overlay item, and the soul core's
      // line is the item text's own.
      expect(f.session.enginePid()).toBe(pid);
      expect(kept.stages[stage].overlay).toBeUndefined();
      // That compile left a snapshot, so the next call restarts and the engine reads the sidecar.
      const read2 = await compileHelmet(f, 'overlay-read');
      expect(f.session.enginePid()).not.toBe(pid);
      expect(read2.stages[stage].overlay).toEqual([CORE]);
      expect(read2.stages[stage].outputs.ChaosResist - kept.stages[stage].outputs.ChaosResist).toBe(16);
    },
    ENGINE_TIMEOUT,
  );
});

describe('the sidecar fixture (self-check)', () => {
  it('names a slot for every key of the table, each with its statOrder', () => {
    const sidecar = read(ALL_SLOTS);
    expect(sidecar.socketables[0].slots.map((s: Json) => s.keys[0])).toEqual(KEYS);
    for (const s of sidecar.socketables[0].slots) expect(s.statOrder.length).toBe(s.lines.length);
  });
});
