/**
 * TestOps' contract tests (D-534, C-72, amendment 17 §11; AC-W176's engine half and AC-W177's TestOps half).
 *
 * TestOps (`pob-api/API/TestOps.lua`) is the test-only surface: the action `__test_ops` {op, query, args?}, registered
 * only under `POB_API_TEST_ACTIONS=1`. Each op (`TEST_OPS`, `src/engine/schemas.ts`) has a contract test here, named
 * `testops.<op>: ...` inside the describe `TestOps contract`, which checks its replies' shapes and behaviour on small
 * synthetic builds (a new build, an item from text, a group made by a tool action), never a calculated figure: the
 * figures stay in the golden and recorded-figure tests.
 *
 * Lua-direct, through `tests/helpers/luaLineClient.ts`; engine-required.
 */
import { it, expect, beforeAll, afterAll } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startLuaLineClient, type LuaLineClient } from '../helpers/luaLineClient';
import { TEST_OPS, testOpsShapes } from '../../src/engine/schemas';
import { testOp, testOpQueries } from '../helpers/testOps';

const ENGINE_TIMEOUT = 180_000;

engineDescribe('AC-W176 (D-534): TestOps answers only under POB_API_TEST_ACTIONS=1', () => {
  let on: LuaLineClient;
  let off: LuaLineClient;

  beforeAll(async () => {
    [on, off] = await Promise.all([startLuaLineClient({ testActions: true }), startLuaLineClient({ testActions: false })]);
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await Promise.all([on?.close(), off?.close()]);
  });

  it(
    'AC-W176: with the flag every op answers its query list; without it __test_ops is UNKNOWN_ACTION for every op, with no result, and the engine keeps answering',
    async () => {
      for (const op of TEST_OPS) {
        const names = await testOpQueries(on, op);
        expect({ op, list: Array.isArray(names) }).toEqual({ op, list: true });
        const reply = await off.request('__test_ops', { op, list: true }, { id: 31 });
        expect(reply).toMatchObject({ id: 31, ok: false, code: 'UNKNOWN_ACTION' });
        expect(reply).not.toHaveProperty('result');
        const query = await off.request('__test_ops', { op, query: names[0] ?? 'x', args: {} }, { id: 32 });
        expect(query).toMatchObject({ id: 32, ok: false, code: 'UNKNOWN_ACTION' });
      }
      expect(await off.request('ping', {}, { id: 33 })).toMatchObject({ id: 33, ok: true, pong: true });
    },
    ENGINE_TIMEOUT,
  );

  it('AC-W176: a query that raises fails the request with EXCEPTION, and the engine keeps answering', async () => {
    const reply = await on.request('__test_ops', { op: 'tree', query: 'node_fields', args: { ids: [-1], fields: ['dn'] } });
    expect(reply).toMatchObject({ ok: false, code: 'EXCEPTION' });
    expect(await on.request('ping', {})).toMatchObject({ ok: true, pong: true });
  }, ENGINE_TIMEOUT);

  it('AC-W176: an unknown op, and an unknown query of a known op, fail (FAILED) naming the known ones', async () => {
    const op = await on.request('__test_ops', { op: 'nosuch', query: 'x' });
    expect(op).toMatchObject({ ok: false, code: 'FAILED' });
    expect(op.error).toContain(`operations: ${[...TEST_OPS].sort().join(', ')}`);
    for (const name of TEST_OPS) {
      const reply = await on.request('__test_ops', { op: name, query: 'zzNoSuchQuery' });
      expect(reply).toMatchObject({ ok: false, code: 'FAILED' });
      expect(reply.error).toContain(`unknown ${name} query zzNoSuchQuery; queries: `);
    }
  }, ENGINE_TIMEOUT);
});

/** The synthetic build: a new Warrior/Titan, one Normal body armour, one socket group of one gem. */
const ARMOUR = 'Rarity: Normal\nIron Cuirass';
const GEM = 'Rolling Slam';

engineDescribe('TestOps contract', () => {
  let engine: LuaLineClient;

  /** A query's value, checked against its shape in `testOpsShapes`; the shape's issues fail the test. */
  async function shaped<T>(key: keyof typeof testOpsShapes, args: Record<string, unknown> = {}): Promise<T> {
    const [op, query] = key.split('.') as [(typeof TEST_OPS)[number], string];
    const value = await testOp<T>(engine, op, query, args);
    const parsed = testOpsShapes[key].safeParse(value);
    expect({ key, issues: parsed.success ? [] : parsed.error.issues }).toEqual({ key, issues: [] });
    return value;
  }

  beforeAll(async () => {
    engine = await startLuaLineClient({ testActions: true });
    const steps: Array<[string, Record<string, unknown>]> = [
      ['new_build', { className: 'Warrior', ascendancy: 'Titan' }],
      ['add_item_text', { text: ARMOUR }],
      ['create_socket_group', { label: 'contract' }],
    ];
    for (const [action, params] of steps) {
      const reply = await engine.request(action, params, { timeoutMs: 120_000 });
      expect({ action, ok: reply.ok, error: reply.error }).toEqual({ action, ok: true, error: undefined });
    }
    const gem = await engine.request('add_gem', { groupIndex: 1, gemName: GEM }, { timeoutMs: 120_000 });
    expect({ ok: gem.ok, error: gem.error }).toEqual({ ok: true, error: undefined });
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await engine?.close();
  });

  it(
    'testops.build: level_state and set_titles read the new build (one tree, item, skill and config set each); a refresh keeps the shape; config_set_input reads the active set',
    async () => {
      const level = await shaped<{ level: number; auto: boolean }>('build.level_state');
      expect(Number.isInteger(level.level)).toBe(true);
      await shaped('build.level_state', { refresh: true });
      const titles = await shaped<{ tree: unknown[]; item: unknown[]; skill: unknown[]; config: unknown[] }>('build.set_titles');
      expect([titles.tree.length, titles.item.length, titles.skill.length, titles.config.length]).toEqual([1, 1, 1, 1]);
      await shaped('build.config_set_input');
      expect(await testOpQueries(engine, 'build')).toEqual(expect.arrayContaining(['config_set_input', 'level_state', 'set_titles']));
    },
    ENGINE_TIMEOUT,
  );

  it(
    "testops.data: base reads a known base and nothing for an unknown name; gems_named finds the group's gem once, as no support",
    async () => {
      const base = await shaped<{ type: string }>('data.base', { name: 'Iron Cuirass' });
      expect(base.type).toBe('Body Armour');
      expect(await testOp(engine, 'data', 'base', { name: 'Zzqx No Such Base' })).toBeUndefined();
      const gems = await shaped<Array<{ id: string; support: boolean }>>('data.gems_named', { name: GEM });
      expect(gems).toHaveLength(1);
      expect(gems[0].support).toBe(false);
      expect(await testOp(engine, 'data', 'gems_named', { name: 'Zzqx No Such Gem' })).toEqual([]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'testops.item: facts builds an item from text (its base and rarity, its lines) without adding it to the build; count counts the items tab',
    async () => {
      const facts = await shaped<{ base: string; rarity: string; explicits: unknown[] }>('item.facts', { text: ARMOUR });
      expect({ base: facts.base, rarity: facts.rarity }).toEqual({ base: 'Iron Cuirass', rarity: 'NORMAL' });
      const before = await shaped<number>('item.count');
      expect(before).toBeGreaterThanOrEqual(1);
      // Building an item from text adds nothing to the build.
      expect(await testOp(engine, 'item', 'count')).toBe(before);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "testops.skills: groups reads the group a tool action made (its label, its one gem), and group_gem_count agrees",
    async () => {
      const state = await shaped<{ groups: Array<{ index: number; label?: string; gemCount: number; gems: Array<{ name?: string }> }> }>('skills.groups');
      const group = state.groups.find((g) => g.label === 'contract');
      expect(group).toBeDefined();
      expect({ gemCount: group!.gemCount, names: group!.gems.map((g) => g.name) }).toEqual({ gemCount: 1, names: [GEM] });
      expect(await shaped<number>('skills.group_gem_count', { group: group!.index })).toBe(1);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'testops.tree: allocated_ids, node_fields and leaf_nodes read the new spec: its allocated nodes, their fields by id, and at most n leaves among them',
    async () => {
      const ids = await shaped<number[]>('tree.allocated_ids');
      expect(ids.length).toBeGreaterThan(0);
      const rows = await shaped<Array<Record<string, unknown>>>('tree.node_fields', { ids, fields: ['id', 'type'] });
      expect(rows.map((r) => r.id)).toEqual(ids);
      const leaves = await shaped<number[]>('tree.leaf_nodes', { n: 3 });
      expect(leaves.length).toBeLessThanOrEqual(3);
      for (const id of leaves) expect(ids).toContain(id);
    },
    ENGINE_TIMEOUT,
  );
});
