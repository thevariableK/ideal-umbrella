/**
 * Contract tests (D-534, C-72; AC-W177), the tree and set actions: the allocation, the node search, the passive specs,
 * the item, skill and config sets and loadouts, and node power. Each test names its action first (`<action>: …`), which
 * is how `tests/static/contractCoverage.test.ts` finds it; each checks the reply's shape against the action's schema and
 * the action's behaviour (a refusal on bad params that changes nothing, a read that changes nothing, a write that does)
 * on a small synthetic build made in the test. None asserts a calculated figure.
 */
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { CONTRACT_TIMEOUT, groupWithGem, startContractEngine, type ContractEngine } from '../helpers/contract';
import type { Json } from '../helpers/luaLineClient';

engineDescribe('Contract: the tree and set actions (D-534)', () => {
  let engine: ContractEngine;

  beforeAll(async () => {
    engine = await startContractEngine();
  }, CONTRACT_TIMEOUT);

  afterAll(async () => {
    await engine?.close();
  });

  const exportXml = async () => (await engine.call('export_build_xml')).xml as string;
  const tree = async () => (await engine.call('get_tree')).tree;
  const specs = async () => (await engine.call('list_specs')).result;

  /** A main-tree node `steps` points from the allocation and its path (search_nodes' `path`, the node first). */
  const reachable = async (keyword = 'Strength'): Promise<{ id: number; path: number[] }> => {
    const reply = await engine.call('search_nodes', { keyword, maxResults: 50 });
    const node = (reply.results.nodes as Json[]).find((n) => !n.allocated && n.ascendancyName === undefined && (n.path ?? []).length >= 2);
    if (!node) throw new Error(`no reachable node matches ${keyword}`);
    return { id: node.id, path: node.path };
  };

  // ---------------------------------------------------------------------------------------------------------------
  // The allocation

  it('get_tree: the active spec\'s class, ascendancy, tree version and allocated nodes; a read', async () => {
    await engine.fresh('Witch', 'Infernalist');
    const first = await engine.reply('get_tree');
    expect(first.tree).toMatchObject({ className: 'Witch', ascendClassName: 'Infernalist', jewelStarts: [] });
    expect(first.tree.treeVersion).toMatch(/^\d+_\d+$/);
    expect(Array.isArray(first.tree.nodes)).toBe(true);
    const info = (await engine.call('get_build_info')).info;
    expect([first.tree.classId, first.tree.ascendClassId]).toEqual([info.classId, info.ascendClassId]);
    expect((await engine.reply('get_tree')).tree).toEqual(first.tree);
  }, CONTRACT_TIMEOUT);

  it('set_tree: allocates the nodes given and replies with the tree; a connected allocation round-trips', async () => {
    await engine.fresh();
    const start = await tree();
    const { id, path } = await reachable();
    const nodes = [...start.nodes, ...path];
    const set = await engine.reply('set_tree', { classId: start.classId, ascendClassId: start.ascendClassId, nodes, treeVersion: start.treeVersion });
    expect([...set.tree.nodes].sort((a: number, b: number) => a - b)).toEqual([...new Set(nodes)].sort((a, b) => a - b));
    expect(set.tree.nodes).toContain(id);
    expect((await tree()).nodes).toEqual(set.tree.nodes);
    // The same allocation again changes nothing.
    const again = await engine.reply('set_tree', { classId: start.classId, ascendClassId: start.ascendClassId, nodes: set.tree.nodes, treeVersion: start.treeVersion });
    expect(again.tree).toEqual(set.tree);
    // Back to the start's allocation.
    const back = await engine.reply('set_tree', { classId: start.classId, ascendClassId: start.ascendClassId, nodes: start.nodes });
    expect(back.tree.nodes).toEqual(start.nodes);
  }, CONTRACT_TIMEOUT);

  it('set_tree: with weaponSets or attributeChoices it is all-or-nothing: a bad node, set or choice changes nothing', async () => {
    await engine.fresh();
    const start = await tree();
    const { id, path } = await reachable();
    await engine.call('set_tree', { classId: start.classId, ascendClassId: start.ascendClassId, nodes: [...start.nodes, ...path] });
    const before = await exportXml();
    const base = { classId: start.classId, ascendClassId: start.ascendClassId, nodes: [...start.nodes, ...path] };
    await engine.refused('set_tree', { ...base, attributeChoices: { [String(id)]: 'strength' } }, `node ${id}`);
    await engine.refused('set_tree', { ...base, attributeChoices: 'strength' }, 'attributeChoices must map node ids to strength, dexterity or intelligence');
    await engine.refused('set_tree', { ...base, weaponSets: 'both' }, 'weaponSets must map node ids to weapon set 1 or 2');
    await engine.refused('set_tree', { ...base, weaponSets: { [String(id)]: 3 } }, `node ${id}`);
    await engine.refused('set_tree', { ...base, weaponSets: { '1': 1 } }, /not a passive tree node|not allocated/);
    expect(await exportXml()).toBe(before);
  }, CONTRACT_TIMEOUT);

  it('update_tree_delta: adds a node with its path and removes it, replying with the tree and what it pathed or skipped', async () => {
    await engine.fresh();
    const start = await tree();
    const { id, path } = await reachable();
    const added = await engine.reply('update_tree_delta', { addNodes: [id] });
    expect(added.tree.nodes).toContain(id);
    expect([...added.autoPathedNodes].sort()).toEqual(path.filter((n) => n !== id).sort());
    expect(added.autoPathedNames).toHaveLength(added.autoPathedNodes.length);
    expect(added.skippedAscendancyNodes).toEqual([]);
    expect(added.tree.ascendancyPointsUsed).toBe(0);
    expect((await tree()).nodes).toEqual(added.tree.nodes);
    // Adding it again changes nothing.
    const again = await engine.reply('update_tree_delta', { addNodes: [id] });
    expect(again.tree.nodes).toEqual(added.tree.nodes);
    expect(again.autoPathedNodes).toEqual([]);
    // Removing the whole path gives back the start.
    const removed = await engine.reply('update_tree_delta', { removeNodes: path });
    expect(removed.tree.nodes).toEqual(start.nodes);
    // An empty delta and ids that aren't nodes change nothing.
    expect((await engine.reply('update_tree_delta', { addNodes: [], removeNodes: [] })).tree.nodes).toEqual(start.nodes);
    expect((await engine.reply('update_tree_delta', { addNodes: [-5] })).tree.nodes).toEqual(start.nodes);
  }, CONTRACT_TIMEOUT);

  it('search_nodes: the nodes matching, sorted and cut to maxResults with the total; by ascendancy; a bad query is refused', async () => {
    await engine.fresh();
    const found = await engine.reply('search_nodes', { keyword: 'life', maxResults: 5 });
    const nodes = found.results.nodes as Json[];
    expect(nodes.length).toBeGreaterThan(0);
    expect(nodes.length).toBeLessThanOrEqual(5);
    expect(found.results.count).toBe(nodes.length);
    expect(found.results.total).toBeGreaterThanOrEqual(found.results.count);
    for (const n of nodes) expect(`${n.name}\n${(n.stats as string[]).join('\n')}`.toLowerCase()).toContain('life');
    const titan = await engine.reply('search_nodes', { ascendancy: 'Titan', maxResults: 100 });
    expect((titan.results.nodes as Json[]).length).toBeGreaterThan(0);
    for (const n of titan.results.nodes as Json[]) expect(n.ascendancyName).toBe('Titan');
    const keystones = await engine.reply('search_nodes', { keyword: 'a', nodeType: 'keystone', maxResults: 3 });
    for (const n of keystones.results.nodes as Json[]) expect(n.type).toBe('keystone');
    expect((await engine.reply('search_nodes', { keyword: 'life', maxResults: 5 })).results).toEqual(found.results);
    await engine.refused('search_nodes', { ascendancy: 'Nobody' }, /^unknown ascendancy "Nobody"; valid ascendancies: /);
    await engine.refused('search_nodes', {}, 'missing or invalid keyword');
  }, CONTRACT_TIMEOUT);

  // ---------------------------------------------------------------------------------------------------------------
  // Passive specs

  it('list_specs: every spec with its title, version, class and points, exactly one active; a read', async () => {
    await engine.fresh();
    const first = await engine.reply('list_specs');
    const list = first.result.specs as Json[];
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ index: 1, className: 'Warrior', ascendClassName: 'Titan', active: true });
    expect(list[0].treeVersion).toMatch(/^\d+_\d+$/);
    expect(first.result.activeSpec).toBe(1);
    expect((await engine.reply('list_specs')).result).toEqual(first.result);
  }, CONTRACT_TIMEOUT);

  it('create_spec: appends a spec of the build\'s class, active only on asking, or a copy; a bad tree version or source changes nothing', async () => {
    await engine.fresh();
    const made = await engine.reply('create_spec', { title: 'Second' });
    expect(made.result).toEqual({ index: 2, title: 'Second', activated: false });
    let listed = await specs();
    expect(listed.activeSpec).toBe(1);
    expect(listed.specs[1]).toMatchObject({ index: 2, title: 'Second', className: 'Warrior', ascendClassName: 'Titan', active: false });
    const copy = await engine.reply('create_spec', { copyFrom: 1, activate: true });
    expect(copy.result).toMatchObject({ index: 3, activated: true });
    listed = await specs();
    expect(listed.activeSpec).toBe(3);
    expect(listed.specs[2].treeVersion).toBe(listed.specs[0].treeVersion);
    await engine.refused('create_spec', { treeVersion: '9_9' }, /serves no passive tree version "9_9"/);
    await engine.refused('create_spec', { copyFrom: 9 }, 'copyFrom spec not found at index 9');
    await engine.refused('create_spec', { copyFrom: 1, treeVersion: listed.specs[0].treeVersion }, 'a copy keeps the copied spec\'s tree version');
    expect((await specs()).specs).toHaveLength(3);
  }, CONTRACT_TIMEOUT);

  it('select_spec: makes the spec active and replies with it; an unknown index changes nothing', async () => {
    await engine.fresh();
    await engine.call('create_spec', { title: 'Other' });
    const selected = await engine.reply('select_spec', { index: 2 });
    expect(selected.result).toEqual({ activeSpec: 2, title: 'Other' });
    expect((await specs()).activeSpec).toBe(2);
    await engine.refused('select_spec', { index: 7 }, 'spec not found at index 7');
    await engine.refused('select_spec', {}, 'missing index');
    expect((await specs()).activeSpec).toBe(2);
  }, CONTRACT_TIMEOUT);

  it('delete_spec: removes the spec and keeps one active; the last spec or an unknown index is refused', async () => {
    await engine.fresh();
    await engine.call('create_spec', { title: 'Other', activate: true });
    const deleted = await engine.reply('delete_spec', { index: 1 });
    expect(deleted.result).toEqual({ deleted: 1, activeSpec: 1, remaining: 1 });
    expect((await specs()).specs.map((s: Json) => s.title)).toEqual(['Other']);
    await engine.refused('delete_spec', { index: 1 }, 'cannot delete the last spec');
    await engine.refused('delete_spec', { index: 4 }, 'spec not found at index 4');
    await engine.refused('delete_spec', {}, 'missing index');
    expect((await specs()).specs).toHaveLength(1);
  }, CONTRACT_TIMEOUT);

  it('rename_spec: retitles the spec; a missing title or an unknown index changes nothing', async () => {
    await engine.fresh();
    const renamed = await engine.reply('rename_spec', { index: 1, title: 'Renamed' });
    expect(renamed.result).toEqual({ index: 1, title: 'Renamed' });
    expect((await specs()).specs[0].title).toBe('Renamed');
    await engine.refused('rename_spec', { index: 1, title: '' }, 'missing title');
    await engine.refused('rename_spec', { index: 3, title: 'x' }, 'spec not found at index 3');
    await engine.refused('rename_spec', { title: 'x' }, 'missing index');
    expect((await specs()).specs[0].title).toBe('Renamed');
  }, CONTRACT_TIMEOUT);

  // ---------------------------------------------------------------------------------------------------------------
  // Sets and loadouts

  it('manage_sets: lists, creates, copies, renames and selects each set type, and loadouts; bad params change nothing', async () => {
    await engine.fresh();
    for (const setType of ['item', 'skill', 'config']) {
      const listed = await engine.reply('manage_sets', { setType, action: 'list' });
      expect(listed.result.setType).toBe(setType);
      const count = (listed.result.sets as Json[]).length;
      expect(count).toBeGreaterThan(0);
      const created = await engine.reply('manage_sets', { setType, action: 'create', title: 'Made {2}' });
      expect(created.result.sets).toHaveLength(count + 1);
      const target = created.result.targetId as number;
      const copied = await engine.reply('manage_sets', { setType, action: 'copy', id: target });
      expect(copied.result.sets).toHaveLength(count + 2);
      const renamed = await engine.reply('manage_sets', { setType, action: 'rename', id: target, title: 'Renamed {2}' });
      expect(renamed.result.targetId).toBe(target);
      const selected = await engine.reply('manage_sets', { setType, action: 'select', id: target });
      expect(selected.result.activeId).toBe(target);
      expect((await engine.reply('manage_sets', { setType, action: 'list' })).result.activeId).toBe(target);
    }
    const skill = await engine.reply('manage_sets', { setType: 'skill', action: 'list' });
    expect(Number.isInteger(skill.result.mainSocketGroup)).toBe(true);
    await engine.call('create_spec', { title: 'Renamed {2}' });
    const loadouts = await engine.reply('manage_sets', { setType: 'loadout', action: 'list' });
    expect(loadouts.result.sets).toEqual([]);
    const names = (loadouts.result.loadouts as Json[]).map((l) => l.name);
    expect(names).toContain('Renamed {2}');
    const chosen = await engine.reply('manage_sets', { setType: 'loadout', action: 'select', title: 'Renamed {2}' });
    expect(chosen.result.targetName).toBe('Renamed {2}');

    const before = await exportXml();
    await engine.refused('manage_sets', { setType: 'gem', action: 'list' }, "setType must be 'item', 'skill', 'config' or 'loadout'");
    await engine.refused('manage_sets', { setType: 'item', action: 'burn' }, 'action must be');
    await engine.refused('manage_sets', { setType: 'item', action: 'create' }, 'create needs a title');
    await engine.refused('manage_sets', { setType: 'item', action: 'select', id: 99 }, 'does not exist');
    await engine.refused('manage_sets', { setType: 'loadout', action: 'create', title: 'X {9}' }, 'a loadout takes only the actions list and select');
    await engine.refused('manage_sets', { setType: 'skill', action: 'create', title: 'X', useSecondWeaponSet: true }, 'useSecondWeaponSet applies only to item sets');
    expect(await exportXml()).toBe(before);
  }, CONTRACT_TIMEOUT);

  // ---------------------------------------------------------------------------------------------------------------
  // Node power

  it('node_power: the power of nearby nodes for the stats asked for, or the upgrade candidates; it leaves the build as it was', async () => {
    await engine.fresh();
    await groupWithGem(engine);
    const before = await exportXml();
    const power = await engine.reply('node_power', { stats: ['Life', 'TotalEHP'], maxDistance: 2, limit: 3 });
    expect(power.result).toMatchObject({ maxDistance: 2 });
    expect((power.result.stats as Json[]).length).toBe(2);
    expect(Number.isInteger(power.result.measuredNodes)).toBe(true);
    expect(await exportXml()).toBe(before);

    const upgrades = await engine.reply('node_power', { upgrades: { fields: ['Life'] }, maxDistance: 1 });
    expect(upgrades.result.maxDistance).toBe(1);
    const candidates = upgrades.result.candidates as Json[];
    expect(candidates.length).toBeGreaterThan(0);
    for (const c of candidates) expect(c.distance).toBeLessThanOrEqual(1);
    expect(await exportXml()).toBe(before);

    await engine.refused('node_power', { stats: ['NotAStat'] }, /^unknown power stat "NotAStat"/);
    // U-14: PoB v0.25.0 renamed the leech stats; an old id (case ignored, as every stat name is) names its new one.
    await engine.refused('node_power', { stats: ['lifeleechrate'] }, /^LifeLeechRate is LifeLeechRateTotal since PoB v0\.25\.0$/);
    await engine.refused('node_power', { stats: ['MinionEnergyShieldLeechRate'] }, 'MinionEnergyShieldLeechRate is MinionEnergyShieldLeechRateTotal since PoB v0.25.0');
    await engine.refused('node_power', { stats: [] }, 'stats must name 1 to 3 stats');
    await engine.refused('node_power', { stats: ['Life', 'Life'] }, 'is named twice');
    await engine.refused('node_power', { upgrades: { fields: [] } }, 'upgrades.fields must list output fields');
    await engine.refused('node_power', { stats: ['Life'], maxDistance: -1 }, 'maxDistance must be a whole number');
    expect(await exportXml()).toBe(before);
  }, CONTRACT_TIMEOUT);
});
