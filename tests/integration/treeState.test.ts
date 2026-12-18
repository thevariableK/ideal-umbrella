/**
 * Slice 01, L1 tree state (WU-36): AC-K31…AC-K38, in process and engine-required; AC-K35 also static.
 *
 * - AC-K31…AC-K34: `set_tree_state` (C-40) on the golden build: weapon-set tags, attribute choices, its
 *   all-or-nothing errors, and persistence through save and load.
 * - AC-K35, AC-K36: `add_item`'s tree-jewel slots (C-46): the enum, and socketing into the active spec.
 * - AC-K37, AC-K38: `update_tree_delta` (C-48, D-194): auto-path along PoB's own path, and the 8-point
 *   ascendancy cap. AC-K38's reply-field part is in `contract.test.ts`.
 * - AC-K73 (D-460, B8): an untagged add auto-paths through untagged nodes only, naming each auto-pathed node by name
 *   and id (AC-K37's line reads that form), and `find_path_to_node` follows the same rule.
 *
 * The real server runs in process (`startSessionFixture`: real `Client`, router, handlers, session, bridge
 * and luajit) over a private builds folder holding the golden build. Tool outputs are read through MCP;
 * independent checks are TestOps queries (`tree`, test actions on) and the engine's own export.
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { exportPobData } from '../helpers/export';
import { canonicalExport, startSessionFixture, type SessionFixture } from '../helpers/engineSession';
import type { EngineKind } from '../../src/engine/session';
import type { PoBLuaApiClient } from '../../src/pobLuaBridge';
import { ITEM_SLOTS, getLuaToolSchemas } from '../../src/server/toolSchemas';
import { testOp } from '../helpers/testOps';

const ENGINE_TIMEOUT = 240_000;
const FIXTURES = path.resolve(__dirname, '..', 'fixtures');
const JEWEL = fs.readFileSync(path.join(FIXTURES, 'items', 'jewel.txt'), 'utf8');
const RUBY_RING = fs.readFileSync(path.join(FIXTURES, 'items', 'ruby-ring.txt'), 'utf8');

/**
 * The pin's latest passive tree's jewel sockets (C-46): 67 on v0.25.0's 1_0 (0_5 had 19, every one of them among 1_0's;
 * the upgrade's G-2 grants the enum's growth).
 */
const LATEST_TREE_SOCKETS = 67;

/**
 * The 18 PoE2 equipment slots WU-11 settled (AC-E38), and the two Prospero's Coin slots PoB v0.26.0 added (U-7 of the
 * v0.26.0 upgrade, D-2): `ITEM_SLOTS` must stay exactly these (D-223).
 */
const WU11_ITEM_SLOTS = [
  'Weapon 1', 'Weapon 1 Swap', 'Weapon 2', 'Weapon 2 Swap',
  'Helmet', 'Body Armour', 'Gloves', 'Boots', 'Amulet', 'Ring 1', 'Ring 2', 'Ring 3', 'Belt',
  'Charm 1', 'Charm 2', 'Charm 3', 'Flask 1', 'Flask 2',
  "Prospero's Coin 1", "Prospero's Coin 2",
];

// ---------------------------------------------------------------------------------------------------
// Export readers (the active <Spec> only)

/** One attribute of an XML start tag, wherever it sits among the others. */
function attr(tag: string, name: string): string | undefined {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? m[1] : undefined;
}

/** A comma-separated id list as a sorted set of numbers. */
const idSet = (list: string | undefined): number[] =>
  [...new Set((list ?? '').split(',').map((s) => s.trim()).filter(Boolean).map(Number))].sort((a, b) => a - b);
const sorted = (ids: number[]) => [...ids].sort((a, b) => a - b);

/** The body of the active `<Spec>` (`<Tree activeSpec>`, 1-based). */
function activeSpecBody(xml: string): string {
  const tree = /<Tree\b[^>]*>/.exec(xml);
  expect(tree).not.toBeNull();
  const active = Number(attr(tree![0], 'activeSpec'));
  const specs = [...xml.matchAll(/<Spec\b[^>]*>([\s\S]*?)<\/Spec>/g)];
  expect(active).toBeGreaterThanOrEqual(1);
  expect(specs.length).toBeGreaterThanOrEqual(active);
  return specs[active - 1][1];
}

/** The active spec's `<WeaponSet<N> nodes>` lists, as `{N: sorted ids}`. */
function weaponSets(xml: string): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const m of activeSpecBody(xml).matchAll(/<WeaponSet(\d)\b[^>]*>/g)) out[m[1]] = idSet(attr(m[0], 'nodes'));
  return out;
}

/** The active spec's `<AttributeOverride>` node sets. */
function attributeOverride(xml: string): { str: number[]; dex: number[]; int: number[] } {
  const tags = [...activeSpecBody(xml).matchAll(/<AttributeOverride\b[^>]*>/g)].map((m) => m[0]);
  expect(tags.length).toBeLessThanOrEqual(1);
  const tag = tags[0] ?? '';
  return { str: idSet(attr(tag, 'strNodes')), dex: idSet(attr(tag, 'dexNodes')), int: idSet(attr(tag, 'intNodes')) };
}

/** The active spec's `<Socket nodeId itemId>` entries, as `{nodeId: itemId}`. */
function sockets(xml: string): Record<number, number> {
  const out: Record<number, number> = {};
  for (const m of activeSpecBody(xml).matchAll(/<Socket\b[^>]*>/g)) out[Number(attr(m[0], 'nodeId'))] = Number(attr(m[0], 'itemId'));
  return out;
}

/** `Str`, `Dex` and `Int` as `lua_get_stats` prints them (`<Stat>: <value>` lines). */
function attributesOf(text: string): { Str: number; Dex: number; Int: number } {
  const read = (stat: string) => {
    const m = new RegExp(`^${stat}: ([\\d.]+)$`, 'm').exec(text);
    expect({ stat, found: m !== null }).toEqual({ stat, found: true });
    return Number(m![1]);
  };
  return { Str: read('Str'), Dex: read('Dex'), Int: read('Int') };
}

engineDescribe('WU-36: L1 tree state on the engine (C-40, C-46, C-48)', () => {
  let f: SessionFixture;

  async function run<T>(kind: EngineKind, fn: (client: PoBLuaApiClient) => Promise<T>): Promise<T> {
    const { value } = await f.session.run({ tool: 'test:tree-state', kind }, (ctx) => fn(ctx.client));
    return value;
  }
  /** A TestOps `tree` query (independent of the tools under test). */
  async function tree<T>(query: string, args: Record<string, unknown> = {}): Promise<T> {
    return run('read', (client) => testOp<T>(client, 'tree', query, args));
  }
  const exportXml = () => run('read', (client) => client.exportBuildXml());
  const allocated = async () => sorted((await run('read', (client) => client.getTree())).nodes);
  async function stats(): Promise<{ Str: number; Dex: number; Int: number }> {
    const out = await f.call('lua_get_stats');
    expect(out.isError).toBe(false);
    return attributesOf(out.text);
  }

  /** The call fails naming each of `needles`, and leaves the canonical export and `revision` unchanged. */
  async function expectRefused(tool: string, args: Record<string, unknown>, needles: string[]): Promise<string> {
    const before = await canonicalExport(f.session);
    const revision = f.session.revision;
    const out = await f.call(tool, args);
    expect({ args, isError: out.isError }).toEqual({ args, isError: true });
    for (const needle of needles) expect(out.text).toContain(needle);
    expect(f.session.revision).toBe(revision);
    expect((await canonicalExport(f.session)) === before).toBe(true);
    return out.text;
  }

  beforeAll(async () => {
    f = await startSessionFixture({ testActions: true });
  }, ENGINE_TIMEOUT);

  beforeEach(async () => {
    const load = await f.call('lua_load_build', { build_name: 'grenadator.xml' });
    expect(load.isError).toBe(false);
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await f?.close();
  });

  /** AC-K31's change: leaves a, b on weapon set 1 and c on weapon set 2. */
  async function tagLeaves(): Promise<{ a: number; b: number; c: number; text: string }> {
    const leaves = await tree<number[]>('taggable_leaves');
    expect(leaves.length).toBeGreaterThanOrEqual(3);
    const [a, b, c] = leaves;
    const out = await f.call('set_tree_state', { weapon_set_nodes: { '1': [String(a), String(b)], '2': [String(c)] } });
    expect({ isError: out.isError, text: out.isError ? out.text : '' }).toEqual({ isError: false, text: '' });
    return { a, b, c, text: out.text };
  }

  /** AC-K32's change: attribute node n set to intelligence. */
  async function chooseIntelligence(): Promise<{ n: number; dn: string; text: string }> {
    const { id: n, dn } = await tree<{ id: number; dn: string }>('attribute_choice', { except: 'Intelligence' });
    expect(typeof n).toBe('number');
    const out = await f.call('set_tree_state', { attribute_choices: { [String(n)]: 'intelligence' } });
    expect({ isError: out.isError, text: out.isError ? out.text : '' }).toEqual({ isError: false, text: '' });
    return { n, dn, text: out.text };
  }

  it(
    'AC-K31: weapon_set_nodes {"1":[a,b],"2":[c]} on three golden leaves gives WeaponSet1 {a,b}, WeaponSet2 {c}, allocMode 1,1,2, the same allocation and Str/Dex/Int equal to lua_get_stats; a follow-up {"1":[a]} leaves only a tagged',
    async () => {
      const before = await allocated();
      expect(weaponSets(await exportXml())).toEqual({});
      const { a, b, c, text } = await tagLeaves();

      expect(weaponSets(await exportXml())).toEqual({ '1': sorted([a, b]), '2': [c] });
      const modes = (await tree<Array<{ allocMode?: number }>>('node_fields', { ids: [a, b, c], fields: ['allocMode'] })).map((n) => n.allocMode);
      expect(modes).toEqual([1, 1, 2]);
      expect(await allocated()).toEqual(before);

      // The output: the tags per weapon set, and Str/Dex/Int as lua_get_stats reports them.
      expect(text).toContain(`Weapon set 1 (2 nodes): ${sorted([a, b]).join(', ')}`);
      expect(text).toContain(`Weapon set 2 (1 node): ${c}`);
      const s = await stats();
      expect(text).toContain(`Attributes: Str ${s.Str}, Dex ${s.Dex}, Int ${s.Int}`);

      // weapon_set_nodes replaces every tag.
      const again = await f.call('set_tree_state', { weapon_set_nodes: { '1': [String(a)] } });
      expect(again.isError).toBe(false);
      expect(weaponSets(await exportXml())).toEqual({ '1': [a] });
      expect(await tree('tagged_nodes')).toEqual([{ id: a, mode: 1 }]);
      expect(await allocated()).toEqual(before);
      expect(again.text).toContain(`Weapon set 1 (1 node): ${a}`);
      expect(again.text).toContain('Weapon set 2 (0 nodes): none');
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K32: attribute_choices {n:"intelligence"} puts n in intNodes only, raises Int, lowers the old attribute, and keeps every other AttributeOverride entry',
    async () => {
      const before = attributeOverride(await exportXml());
      const statsBefore = await stats();
      const { n, dn, text } = await chooseIntelligence();
      expect(['Strength', 'Dexterity']).toContain(dn);

      const after = attributeOverride(await exportXml());
      expect(after.int).toContain(n);
      expect(after.str).not.toContain(n);
      expect(after.dex).not.toContain(n);
      // Every other entry is unchanged.
      const without = (ids: number[]) => ids.filter((id) => id !== n);
      expect({ str: without(after.str), dex: without(after.dex), int: without(after.int) }).toEqual({
        str: without(before.str),
        dex: without(before.dex),
        int: without(before.int),
      });

      const statsAfter = await stats();
      expect(statsAfter.Int).toBeGreaterThan(statsBefore.Int);
      const old = dn === 'Strength' ? 'Str' : 'Dex';
      expect(statsAfter[old]).toBeLessThan(statsBefore[old]);
      expect(text).toContain(`Attributes: Str ${statsAfter.Str}, Dex ${statsAfter.Dex}, Int ${statsAfter.Int}`);
      expect(text).toMatch(new RegExp(`^  Intelligence \\(\\d+\\): .*\\b${n}\\b`, 'm'));
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K33: each bad entry is isError naming the node, with the export and revision unchanged (unallocated in either argument, keystone, ascendancy node, socket, both lists, non-attribute, "wisdom", no argument, mixed valid and invalid, a tag that disconnects)',
    async () => {
      const [a] = await tree<number[]>('taggable_leaves');
      const { id: n } = await tree<{ id: number }>('attribute_choice', { except: 'Intelligence' });
      const unallocated = await tree<number>('first_unallocated', { kind: 'normal_adjacent' });
      const unallocatedAttribute = await tree<number>('first_unallocated', { kind: 'attribute' });
      const keystone = await tree<number>('first_allocated', { kind: 'keystone' });
      const ascendancy = await tree<number>('first_allocated', { kind: 'ascendancy' });
      const socket = await tree<number>('first_allocated', { kind: 'socket' });
      // A taggable travel node other untagged nodes connect through: tagging it would cut them off.
      const travel = await tree<number>('first_allocated', { kind: 'travel' });
      for (const id of [a, n, unallocated, unallocatedAttribute, keystone, ascendancy, socket, travel]) expect(typeof id).toBe('number');

      await expectRefused('set_tree_state', { weapon_set_nodes: { '1': [String(unallocated)] } }, [`node ${unallocated}`, 'not allocated']);
      await expectRefused(
        'set_tree_state',
        { attribute_choices: { [String(unallocatedAttribute)]: 'dexterity' } },
        [`node ${unallocatedAttribute}`, 'not allocated'],
      );
      await expectRefused('set_tree_state', { weapon_set_nodes: { '1': [String(keystone)] } }, [`node ${keystone}`, 'a keystone']);
      await expectRefused('set_tree_state', { weapon_set_nodes: { '2': [String(ascendancy)] } }, [`node ${ascendancy}`, 'an ascendancy node']);
      await expectRefused('set_tree_state', { weapon_set_nodes: { '1': [String(socket)] } }, [`node ${socket}`, 'a jewel socket']);
      await expectRefused('set_tree_state', { weapon_set_nodes: { '1': [String(a)], '2': [String(a)] } }, [`node ${a}`, 'both']);
      await expectRefused('set_tree_state', { attribute_choices: { [String(a)]: 'strength' } }, [`node ${a}`, 'not an attribute node']);
      await expectRefused('set_tree_state', { attribute_choices: { [String(n)]: 'wisdom' } }, [`node ${n}`, 'wisdom']);
      await expectRefused('set_tree_state', {}, ['weapon_set_nodes', 'attribute_choices']);
      // A valid entry beside an invalid one changes nothing either (all-or-nothing).
      const mixed = await expectRefused(
        'set_tree_state',
        { weapon_set_nodes: { '1': [String(a), String(keystone)] }, attribute_choices: { [String(n)]: 'intelligence' } },
        [`node ${keystone}`],
      );
      expect(mixed).not.toContain(`node ${a} `);
      // Any change to the allocated set: the engine puts the spec back.
      await expectRefused('set_tree_state', { weapon_set_nodes: { '1': [String(travel)] } }, ['would no longer be allocated']);
      expect(await tree('tagged_nodes')).toEqual([]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K34: after AC-K31 and AC-K32, lua_save_build then lua_load_build keep the WeaponSetN and AttributeOverride node lists equal as sets',
    async () => {
      const { a, b, c } = await tagLeaves();
      const { n } = await chooseIntelligence();
      const xml = await exportXml();
      const tags = weaponSets(xml);
      const choices = attributeOverride(xml);
      expect(tags).toEqual({ '1': sorted([a, b]), '2': [c] });
      expect(choices.int).toContain(n);

      const saved = await f.call('lua_save_build', { build_name: 'k34-tree-state' });
      expect(saved.isError).toBe(false);
      const file = fs.readFileSync(path.join(f.builds, 'k34-tree-state.xml'), 'utf8');
      expect(weaponSets(file)).toEqual(tags);
      expect(attributeOverride(file)).toEqual(choices);

      const loaded = await f.call('lua_load_build', { build_name: 'k34-tree-state.xml' });
      expect(loaded.isError).toBe(false);
      const reloaded = await exportXml();
      expect(weaponSets(reloaded)).toEqual(tags);
      expect(attributeOverride(reloaded)).toEqual(choices);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K35: add_item lists ITEM_SLOTS then Jewel <id>, ascending, for exactly the latest tree\'s sockets a Lua query finds (67)',
    async () => {
      const ids = await tree<number[]>('tree_sockets');
      expect(ids).toHaveLength(LATEST_TREE_SOCKETS);
      const listed = (await f.server.client.listTools()).tools.find((t) => t.name === 'add_item');
      const values = (listed!.inputSchema as { properties: Record<string, { enum?: string[] }> }).properties.slot_name.enum;
      expect(values).toEqual([...WU11_ITEM_SLOTS, ...ids.map((id) => `Jewel ${id}`)]);
      // Each listed socket is a slot PoB's ItemsTab made (`Jewel <id>`).
      const missing = await tree<number[]>('missing_jewel_slots', { ids });
      expect(missing).toEqual([]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K36: add_item of the jewel into an allocated, empty socket adds <Socket nodeId itemId> to the active spec; a new spec\'s <Sockets> lacks it; the ruby ring into a jewel slot is isError with nothing changed',
    async () => {
      // The nearest unallocated socket, allocated through update_tree_delta (the golden build's two
      // allocated sockets hold jewels).
      const s = await tree<number>('nearest_open_socket');
      const delta = await f.call('update_tree_delta', { add_nodes: [String(s)] });
      expect(delta.isError).toBe(false);
      const state = await tree<{ alloc: boolean; jewel: number }>('socket_state', { id: s });
      expect(state).toEqual({ alloc: true, jewel: 0 });
      expect(sockets(await exportXml())[s]).toBeUndefined();

      const added = await f.call('add_item', { item_text: JEWEL, slot_name: `Jewel ${s}` });
      expect({ isError: added.isError, text: added.isError ? added.text : '' }).toEqual({ isError: false, text: '' });
      // PoB names a rare by its name and base ("Rune Glimmer, Ruby").
      expect(added.text).toMatch(new RegExp(`Rune Glimmer[^\\n]* → Jewel ${s}$`, 'm'));
      const xml = await exportXml();
      const itemId = sockets(xml)[s];
      expect(itemId).toBeGreaterThan(0);
      const item = new RegExp(`<Item id="${itemId}"[^>]*>([\\s\\S]*?)</Item>`).exec(xml);
      expect(item?.[1]).toContain('Rune Glimmer');
      expect(item?.[1]).toContain('Ruby');

      // A new spec has its own sockets.
      const created = await f.call('create_spec', { title: 'K36 fresh spec' });
      expect(created.isError).toBe(false);
      const selected = await f.call('select_spec', { index: 2 });
      expect(selected.isError).toBe(false);
      expect(sockets(await exportXml())[s]).toBeUndefined();

      // A non-jewel never goes into a jewel slot.
      await expectRefused('add_item', { item_text: RUBY_RING, slot_name: `Jewel ${s}` }, ['Pandemonium Loop', `Jewel ${s}`]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K37: update_tree_delta allocates a pathDist ≥ 3 notable\'s whole pre-call path and reports Auto-pathed <pathDist − 1> node(s), each by name and id; a pathDist 1 node adds exactly one node with no auto-path',
    async () => {
      const far = await tree<{ id: number; pathDist: number; path: number[] }>('far_notable');
      expect(far.pathDist).toBeGreaterThanOrEqual(3);
      expect(far.path).toContain(far.id);
      expect(far.path).toHaveLength(far.pathDist);

      const before = await allocated();
      const out = await f.call('update_tree_delta', { add_nodes: [String(far.id)] });
      expect(out.isError).toBe(false);
      // D-460 (B8): the line names each auto-pathed node, ids ascending, by PoB's name for it once allocated.
      const pathed = sorted(far.path.filter((id) => id !== far.id));
      expect(pathed).toHaveLength(far.pathDist - 1);
      const names = Object.fromEntries(
        (await tree<Array<{ dn: string }>>('node_fields', { ids: pathed, fields: ['dn'] })).map((n, i) => [String(pathed[i]), n.dn]),
      ) as Record<string, string>;
      expect(out.text).toContain(
        `Auto-pathed ${far.pathDist - 1} node(s): ${pathed.map((id) => `${names[String(id)]} [${id}]`).join(', ')}`,
      );
      expect(await allocated()).toEqual(sorted([...new Set([...before, ...far.path])]));

      const near = await tree<number>('first_unallocated', { kind: 'adjacent' });
      const mid = await allocated();
      const one = await f.call('update_tree_delta', { add_nodes: [String(near)] });
      expect(one.isError).toBe(false);
      expect(one.text).not.toContain('Auto-pathed');
      expect(await allocated()).toEqual(sorted([...mid, near]));
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K38: on a new Warrior/Titan build, update_tree_delta with the 8 Titan notables in name order allocates the first, fills the budget to exactly 8 Titan nodes (start excluded) and lists every notable left out after BLOCKED:',
    async () => {
      const created = await f.call('lua_new_build', { class_name: 'Warrior', ascendancy: 'Titan' });
      expect(created.isError).toBe(false);
      const notables = await tree<Array<{ id: number; name: string }>>('ascendancy_notables', { ascendancy: 'Titan' });
      expect(notables).toHaveLength(8);

      const out = await f.call('update_tree_delta', { add_nodes: notables.map((n) => String(n.id)) });
      expect(out.isError).toBe(false);
      const titan = await tree<number[]>('allocated_ascendancy', { ascendancy: 'Titan' });
      // The notables cost more than 8 points together, so the budget is filled: exactly 8, never more.
      expect(titan).toHaveLength(8);
      expect(titan).toContain(notables[0].id);

      const leftOut = notables.filter((n) => !titan.includes(n.id)).map((n) => n.id);
      expect(leftOut.length).toBeGreaterThan(0);
      const blocked = /BLOCKED:[^\n]*\(IDs: ([\d, ]+)\)/.exec(out.text);
      expect(blocked).not.toBeNull();
      expect(sorted(blocked![1].split(',').map((s) => Number(s.trim())))).toEqual(sorted(leftOut));
    },
    ENGINE_TIMEOUT,
  );

  // WU-36 review fixes (C-48): existing tags and choices survive an add; one re-import; the cap's count.

  it(
    'C-48: an add that only a path through a weapon-set branch reaches fails naming the node and the branch, with the export and revision unchanged; an add elsewhere keeps every tag and attribute choice',
    async () => {
      // The reviewer's case, D-460 (B8) amended: notable 55 is a dead end whose one neighbour, 13030, ends its 8-node
      // path. The 7 path nodes before it are allocated and tagged weapon set 1, its 4 attribute nodes set to
      // Intelligence, so only a path through the branch reaches 55. (A node with an untagged path, as 40918 has,
      // now auto-paths through untagged nodes instead: the B8 tests below.)
      const pre = await tree<{ pathDist: number; path: number[]; attributes: number[]; links: number[] }>('path_facts', { id: 55 });
      expect(pre.pathDist).toBe(8);
      expect(pre.links).toEqual([13030]);
      expect(pre.attributes).toHaveLength(4);
      const branch = sorted(pre.path);
      expect(branch).toHaveLength(7);
      expect(branch).toContain(13030);
      expect((await f.call('update_tree_delta', { add_nodes: ['13030'] })).isError).toBe(false);
      const tagged = await f.call('set_tree_state', {
        weapon_set_nodes: { '1': branch.map(String) },
        attribute_choices: Object.fromEntries(pre.attributes.map((id) => [String(id), 'intelligence'])),
      });
      expect({ isError: tagged.isError, text: tagged.isError ? tagged.text : '' }).toEqual({ isError: false, text: '' });
      const root = await tree<{ alloc: boolean; pathDist: number; rootMode: number; untagged: boolean }>('root_facts', { id: 55 });
      expect(root).toEqual({ alloc: false, pathDist: 1, rootMode: 1, untagged: false });
      const xml = await exportXml();
      expect(weaponSets(xml)).toEqual({ '1': branch });
      const choices = attributeOverride(xml);
      for (const id of pre.attributes) expect(choices.int).toContain(id);
      const intBefore = (await stats()).Int;

      const text = await expectRefused('update_tree_delta', { add_nodes: ['55'] }, ['node 55', 'set_tree_state']);
      // The refusal names the branch nodes the add would untag.
      const named = branch.filter((id) => text.includes(`${id} (`));
      expect(named.length).toBeGreaterThan(0);
      expect((await stats()).Int).toBe(intBefore);

      // An add whose path doesn't touch the branch goes ahead, and every node allocated before it keeps
      // its tag and its attribute choice.
      const before = await allocated();
      const elsewhere = await tree<number>('first_unallocated', { kind: 'notable_untagged_root' });
      const added = await f.call('update_tree_delta', { add_nodes: [String(elsewhere)] });
      expect(added.isError).toBe(false);
      const after = await exportXml();
      expect(weaponSets(after)).toEqual({ '1': branch });
      const kept = attributeOverride(after);
      const wasAllocated = (id: number) => before.includes(id);
      expect({
        str: kept.str.filter(wasAllocated),
        dex: kept.dex.filter(wasAllocated),
        int: kept.int.filter(wasAllocated),
      }).toEqual({
        str: choices.str.filter(wasAllocated),
        dex: choices.dex.filter(wasAllocated),
        int: choices.int.filter(wasAllocated),
      });
      expect((await allocated()).length).toBeGreaterThan(before.length);
    },
    ENGINE_TIMEOUT,
  );

  /**
   * Tag the detour case's `a` (TestOps `tree.detour`) to weapon set 1 and check PoB's shortest path to `t` now runs
   * through it (pathDist 1).
   */
  async function tagDetour(): Promise<{ a: number; t: number; us: number[] }> {
    const d = await tree<{ a: number; t: number; us: number[] } | null>('detour');
    expect(d).not.toBeNull();
    const tagged = await f.call('set_tree_state', { weapon_set_nodes: { '1': [String(d!.a)] } });
    expect({ isError: tagged.isError, text: tagged.isError ? tagged.text : '' }).toEqual({ isError: false, text: '' });
    const pob = await tree<{ pathDist: number; root: number; rootMode: number; path: number[] }>('node_path', { id: d!.t });
    expect(pob).toEqual({ pathDist: 1, root: d!.a, rootMode: 1, path: [d!.t] });
    return d!;
  }

  /** find_path_to_node's allocation order, as node ids, and its total cost. */
  function pathOf(text: string): { ids: number[]; cost: number } {
    const cost = Number(/^Total Cost: (\d+) passive points$/m.exec(text)![1]);
    const ids = [...text.matchAll(/^(?:  \d+\. |→ TARGET: ).*\[(\d+)\]$/gm)].map((m) => Number(m[1]));
    return { ids, cost };
  }

  it(
    'AC-K73 (B8): update_tree_delta adding an untagged node whose shortest path runs through an allocated weapon-set node allocates it along untagged nodes, with no refusal, and names each auto-pathed node with its id',
    async () => {
      const d = await tagDetour();
      const before = await allocated();
      const out = await f.call('update_tree_delta', { add_nodes: [String(d.t)] });
      expect({ isError: out.isError, text: out.isError ? out.text : '' }).toEqual({ isError: false, text: '' });

      // One more point than PoB's path through the tag: the target and one untagged neighbour of the tree.
      const after = await allocated();
      const added = after.filter((id) => !before.includes(id));
      expect(added).toHaveLength(2);
      expect(added).toContain(d.t);
      const u = added.find((id) => id !== d.t)!;
      expect(d.us).toContain(u);
      expect(before.every((id) => after.includes(id))).toBe(true);
      // The tag stays, and the new nodes are untagged.
      expect(weaponSets(await exportXml())).toEqual({ '1': [d.a] });
      expect(await tree('tagged_nodes')).toEqual([{ id: d.a, mode: 1 }]);

      const name = (await tree<Array<{ dn: string }>>('node_fields', { ids: [u], fields: ['dn'] }))[0].dn;
      expect(out.text).toContain(`Auto-pathed 1 node(s): ${name} [${u}]`);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K73 (B8): find_path_to_node to the same node returns a path through untagged nodes only, from the engine\'s build and from a saved file; untagged, it is the 1-point path',
    async () => {
      const untagged = await tree<{ a: number; t: number; us: number[] } | null>('detour');
      const plain = await f.call('find_path_to_node', { target_node_id: String(untagged!.t) });
      expect(plain.isError).toBe(false);
      expect(pathOf(plain.text)).toEqual({ ids: [untagged!.t], cost: 1 });

      const d = await tagDetour();
      // A 2-point path through one of the target's untagged neighbours, never through the tagged node (the
      // neighbour taken depends on the search's order when there are several).
      const throughUntagged = (text: string) => {
        const p = pathOf(text);
        expect(p.cost).toBe(2);
        expect(p.ids).toHaveLength(2);
        expect(p.ids[1]).toBe(d.t);
        expect(d.us).toContain(p.ids[0]);
        expect(p.ids).not.toContain(d.a);
      };
      const engine = await f.call('find_path_to_node', { target_node_id: String(d.t) });
      expect(engine.isError).toBe(false);
      throughUntagged(engine.text);

      const saved = await f.call('lua_save_build', { build_name: 'b8-tagged' });
      expect(saved.isError).toBe(false);
      const file = await f.call('find_path_to_node', { build_name: 'b8-tagged.xml', target_node_id: String(d.t) });
      expect(file.isError).toBe(false);
      expect(file.text).toContain('Build: b8-tagged.xml');
      throughUntagged(file.text);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'C-48: removing 38570 and adding 17303 on golden equals one re-import of (current − remove + add), 122 nodes',
    async () => {
      // The expectation: PoB's own import of that node list (tags and choices kept) on a throwaway spec.
      const expected = (
        await tree<{ alloc: number[] }>('scratch_spec', { remove: [38570], add: [17303], tags: true, removedTags: true, overrides: true })
      ).alloc;
      expect(expected).toHaveLength(122);
      expect(expected).toContain(17303);
      expect(expected).not.toContain(38570);

      const out = await f.call('update_tree_delta', { remove_nodes: ['38570'], add_nodes: ['17303'] });
      expect(out.isError).toBe(false);
      expect(await allocated()).toEqual(expected);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "C-48: a no-op delta's tree.ascendancyPointsUsed equals PassiveSpec:CountAllocNodes() on golden (6)",
    async () => {
      const counted = (await tree<{ used: number }>('ascendancy_points')).used;
      expect(counted).toBe(6);
      const reply = await run('mutate', (client) => client.updateTreeDelta({ addNodes: [], removeNodes: [] }));
      expect(reply.tree.ascendancyPointsUsed).toBe(counted);
      expect(reply.autoPathedNodes).toEqual([]);
      expect(reply.skippedAscendancyNodes).toEqual([]);
    },
    ENGINE_TIMEOUT,
  );
});

describe('AC-K35: add_item slot enum (static)', () => {
  it('AC-K35: add_item\'s enum is ITEM_SLOTS followed by the latest tree\'s 67 Jewel <id> slots, ascending; ITEM_SLOTS and the AC-E38 enums are unchanged (D-223)', () => {
    const schemas = getLuaToolSchemas() as Array<{ name: string; inputSchema: { properties: Record<string, { enum?: string[] }> } }>;
    const values = schemas.find((s) => s.name === 'add_item')!.inputSchema.properties.slot_name.enum!;
    expect([...ITEM_SLOTS]).toEqual(WU11_ITEM_SLOTS);
    expect(values.slice(0, WU11_ITEM_SLOTS.length)).toEqual(WU11_ITEM_SLOTS);
    const jewels = values.slice(WU11_ITEM_SLOTS.length);
    expect(jewels).toHaveLength(LATEST_TREE_SOCKETS);
    for (const slot of jewels) expect(slot).toMatch(/^Jewel \d+$/);
    const ids = jewels.map((slot) => Number(slot.slice('Jewel '.length)));
    expect(ids).toEqual(sorted([...new Set(ids)]));
    // The shared slot enums (create_socket_group, setup_skill_with_gems) gain no jewel slot.
    for (const tool of ['create_socket_group', 'setup_skill_with_gems']) {
      const shared = schemas.find((s) => s.name === tool)!.inputSchema.properties.slot.enum!;
      expect([...shared].sort()).toEqual([...WU11_ITEM_SLOTS].sort());
    }
  });
});

// ---------------------------------------------------------------------------------------------------
// AC-K80 (WU-129, D-463): the path tools from Split Personality's start

/**
 * Split Personality from the pinned unique data (the PoB data export's jewels, D-530), with `variant` (a class name)
 * selected, as PoB writes a unique's variant (`Selected Variant: <n>`).
 */
function splitPersonality(variant: string): string {
  const unique = exportPobData().uniques().jewel.find((u) => u.name === 'Split Personality');
  expect(unique).toBeDefined();
  // Its text after the name: the base, then the variants and the lines.
  const lines = unique!.text.split('\n').map((l) => l.trim()).filter(Boolean).slice(1);
  const variants = lines.filter((l) => l.startsWith('Variant: ')).map((l) => l.slice('Variant: '.length));
  const index = variants.indexOf(variant) + 1;
  expect(index).toBeGreaterThan(0);
  const at = lines.findIndex((l) => !l.startsWith('Variant: ') && l !== lines[0]);
  return ['Rarity: UNIQUE', 'Split Personality', ...lines.slice(0, at), `Selected Variant: ${index}`, ...lines.slice(at)].join('\n');
}

engineDescribe("AC-K80 (D-463): the path tools leave the start a socketed Split Personality opens", () => {
  let f: SessionFixture;

  beforeAll(async () => {
    f = await startSessionFixture({ testActions: true });
  }, ENGINE_TIMEOUT);
  afterAll(async () => {
    await f?.close();
  });

  async function tree<T>(query: string, args: Record<string, unknown> = {}): Promise<T> {
    const { value } = await f.session.run({ tool: 'test:split-query', kind: 'read' }, async (ctx) => testOp<T>(ctx.client, 'tree', query, args));
    return value;
  }
  const allocated = async () => sorted(await tree<number[]>('allocated_ids'));
  function pathOf(text: string): { ids: number[]; cost: number } {
    const cost = Number(/^Total Cost: (\d+) passive points$/m.exec(text)![1]);
    const ids = [...text.matchAll(/^(?:  \d+\. |→ TARGET: ).*\[(\d+)\]$/gm)].map((m) => Number(m[1]));
    return { ids, cost };
  }

  it(
    'AC-K80: find_path_to_node, get_nearby_nodes and update_tree_delta leave the Warrior start a Warrior Split Personality opens, for a node nearer it than any other open start; only while its socket is reached without that start',
    async () => {
      expect((await f.call('lua_new_build', { class_name: 'Sorceress' })).isError).toBe(false);
      const l = await tree<{ mine: number; warrior: number; exits: number[]; socket: number; target: number; targetName: string; targetFromWarrior: number }>('jewel_start_layout', { className: 'Warrior' });
      expect(l.warrior).not.toBe(l.mine);
      // The socket nearest the Sorceress start, allocated with its path from her start.
      const pathed = await f.call('update_tree_delta', { add_nodes: [String(l.socket)] });
      expect(pathed.isError).toBe(false);
      expect(await allocated()).toContain(l.socket);
      // The target is nearer the Warrior start than any open start of this tree.
      const fromTree = await tree<number>('distance_from_allocated', { id: l.target });
      expect(l.targetFromWarrior).toBeLessThan(fromTree);

      // No jewel: the path runs from the Sorceress tree.
      const before = await f.call('find_path_to_node', { target_node_id: String(l.target) });
      expect(before.isError).toBe(false);
      expect(pathOf(before.text).cost).toBe(fromTree);
      expect(l.exits).not.toContain(pathOf(before.text).ids[0]);
      expect(before.text).not.toContain('Open start from a jewel');

      // Split Personality (Warrior) in the socket: its start is open, and the path leaves it.
      const socketed = await f.call('add_item', { item_text: splitPersonality('Warrior'), slot_name: `Jewel ${l.socket}` });
      expect({ isError: socketed.isError, text: socketed.isError ? socketed.text : '' }).toEqual({ isError: false, text: '' });
      const out = await f.call('find_path_to_node', { target_node_id: String(l.target) });
      expect(out.isError).toBe(false);
      expect(out.text).toContain(`Open start from a jewel: the Warrior start (node ${l.warrior}), by the jewel in socket ${l.socket}.`);
      const p = pathOf(out.text);
      expect(p.cost).toBe(l.targetFromWarrior);
      expect(l.exits).toContain(p.ids[0]);
      expect(p.ids[p.ids.length - 1]).toBe(l.target);
      expect(p.ids).not.toContain(l.warrior);

      const nearby = await f.call('get_nearby_nodes', { max_distance: l.targetFromWarrior, filter: l.targetName });
      expect(nearby.isError).toBe(false);
      expect(nearby.text).toContain(`Open start from a jewel: the Warrior start (node ${l.warrior}), by the jewel in socket ${l.socket}.`);
      expect(nearby.text).toMatch(new RegExp(`\\*\\*Distance ${l.targetFromWarrior}\\*\\* \\(\\d+ nodes\\):\\n(- .*\\n.*\\n)*- ${l.targetName} \\[${l.target}\\]`));

      // The rule: only while the socket is reached from the class start without the jewel's start. With her path to
      // the socket cut (a path node tagged to weapon set 1, which an untagged socket can't path through), it closes.
      const cut = await tree<number>('tag_socket_neighbour', { socket: l.socket });
      const closed = await f.call('find_path_to_node', { target_node_id: String(l.target) });
      await tree('set_alloc_mode', { id: cut, mode: 0 });
      expect(closed.text).not.toContain('Open start from a jewel');
      expect(l.exits).not.toContain(pathOf(closed.text).ids[0]);

      // update_tree_delta's auto-path (PoB's own pathing) leaves it too.
      const tree0 = await allocated();
      const delta = await f.call('update_tree_delta', { add_nodes: [String(l.target)] });
      expect(delta.isError).toBe(false);
      const added = (await allocated()).filter((id) => !tree0.includes(id));
      expect(added).toContain(l.target);
      expect(added).toHaveLength(l.targetFromWarrior);
      expect(added.some((id) => l.exits.includes(id))).toBe(true);
      expect(added).not.toContain(l.warrior);
    },
    ENGINE_TIMEOUT,
  );

  it('AC-K80: a variant naming the class\'s own start opens nothing new: the path tools name no jewel start', async () => {
    expect((await f.call('lua_new_build', { class_name: 'Sorceress' })).isError).toBe(false);
    const l = await tree<{ socket: number; target: number }>('jewel_start_layout', { className: 'Warrior' });
    expect((await f.call('update_tree_delta', { add_nodes: [String(l.socket)] })).isError).toBe(false);
    const socketed = await f.call('add_item', { item_text: splitPersonality('Sorceress'), slot_name: `Jewel ${l.socket}` });
    expect(socketed.isError).toBe(false);
    const { value: shown } = await f.session.run({ tool: 'test:split-tree', kind: 'read' }, (ctx) => ctx.client.getTree());
    expect(shown.jewelStarts).toEqual([]);
    const out = await f.call('find_path_to_node', { target_node_id: String(l.target) });
    expect(out.isError).toBe(false);
    expect(out.text).not.toContain('Open start from a jewel');
  }, ENGINE_TIMEOUT);
});
