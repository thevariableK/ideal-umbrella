/**
 * Contract tests (D-534, C-72; AC-W177), the build's actions: the session, the build's file, its info, its level, its
 * config, its stats and its warnings. Each test names its action first (`<action>: …`), which is how
 * `tests/static/contractCoverage.test.ts` finds it; each checks the reply's shape against the action's schema and the
 * action's behaviour (a refusal on bad params that changes nothing, a read that changes nothing, a write that does) on a
 * small synthetic build made in the test. None asserts a calculated figure: values stay in the golden and
 * recorded-figure tests, so a content change in a PoB release doesn't read as a code break.
 */
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { BODY_TEXT, CONTRACT_TIMEOUT, RING_TEXT, startContractEngine, type ContractEngine } from '../helpers/contract';

engineDescribe('Contract: the build actions (D-534)', () => {
  let engine: ContractEngine;

  beforeAll(async () => {
    engine = await startContractEngine();
  }, CONTRACT_TIMEOUT);

  afterAll(async () => {
    await engine?.close();
  });

  const exportXml = async () => (await engine.call('export_build_xml')).xml as string;
  const info = async () => (await engine.call('get_build_info')).info;

  it('ping: replies pong, the same every time', async () => {
    const first = await engine.reply('ping');
    const second = await engine.reply('ping');
    expect(first.pong).toBe(true);
    expect(second.pong).toBe(true);
  }, CONTRACT_TIMEOUT);

  it('version: names PoB\'s version and the wire protocol 2.x, the same every time', async () => {
    const first = await engine.reply('version');
    expect(first.version.apiVersion).toMatch(/^2\./);
    expect(first.version.number).toMatch(/\S/);
    const second = await engine.reply('version');
    expect(second.version).toEqual(first.version);
  }, CONTRACT_TIMEOUT);

  it('new_build: starts a build of the class and ascendancy asked for; an unknown class or tree version changes nothing', async () => {
    const made = await engine.reply('new_build', { className: 'Ranger', ascendancy: 'Deadeye' });
    expect(made.result).toMatchObject({ className: 'Ranger', ascendClassName: 'Deadeye' });
    expect(await info()).toMatchObject({ className: 'Ranger', ascendClassName: 'Deadeye' });
    // Case is ignored.
    expect((await engine.reply('new_build', { className: 'warrior', ascendancy: 'titan' })).result).toMatchObject({ className: 'Warrior', ascendClassName: 'Titan' });
    await engine.call('add_item_text', { text: RING_TEXT, slotName: 'Ring 1' });
    const before = await exportXml();
    await engine.refused('new_build', { className: 'Nobody' }, /^unknown class "Nobody" \(classes: /);
    await engine.refused('new_build', { className: 'Warrior', ascendancy: 'Deadeye' }, /^unknown ascendancy "Deadeye" for Warrior/);
    await engine.refused('new_build', { className: 'Warrior', treeVersion: '9_9' }, /serves no passive tree version "9_9"/);
    expect(await exportXml()).toBe(before);
    // Without a class, a build all the same, of PoB's default class.
    const plain = await engine.reply('new_build', {});
    expect(typeof plain.result.className).toBe('string');
    expect((await info()).className).toBe(plain.result.className);
  }, CONTRACT_TIMEOUT);

  it('load_build_xml: loads an exported build back under the name given; a bad document is LOAD_FAILED and changes nothing', async () => {
    await engine.fresh('Sorceress', 'Stormweaver');
    await engine.call('add_item_text', { text: RING_TEXT, slotName: 'Ring 1' });
    const xml = await exportXml();
    await engine.fresh('Warrior', 'Titan');
    const loaded = await engine.reply('load_build_xml', { xml, name: 'Contract reload' });
    expect(loaded.result).toEqual({ name: 'Contract reload', droppedSupports: [] });
    expect(await info()).toMatchObject({ name: 'Contract reload', className: 'Sorceress', ascendClassName: 'Stormweaver' });
    const items = (await engine.call('get_items')).items as Array<{ slot: string; name?: string }>;
    expect(items.find((i) => i.slot === 'Ring 1')?.name).toMatch(/^Pandemonium Loop\b/);
    // Without a name, a default one.
    expect(typeof (await engine.reply('load_build_xml', { xml })).result.name).toBe('string');

    await engine.call('load_build_xml', { xml, name: 'Contract reload' });
    const before = await exportXml();
    for (const bad of [{ xml: '' }, { xml: 42 }, { xml: '<NotPoB/>' }, { xml: '<PathOfBuilding2><Build' }]) {
      const reply = await engine.refused('load_build_xml', bad, /\S/);
      expect(reply.code).toBe('LOAD_FAILED');
    }
    expect(await exportXml()).toBe(before);
    expect((await info()).name).toBe('Contract reload');
  }, CONTRACT_TIMEOUT);

  it('export_build_xml: a PathOfBuilding2 document of the build, and a read: two exports are the same', async () => {
    await engine.fresh('Monk', 'Invoker');
    await engine.call('add_item_text', { text: BODY_TEXT, slotName: 'Body Armour' });
    const first = await engine.reply('export_build_xml');
    expect(first.xml).toMatch(/<PathOfBuilding2>/);
    expect(first.xml).toMatch(/<Build\b[^>]*\bclassName="Monk"/);
    expect(first.xml).toContain('Rusted Cuirass');
    expect((await engine.reply('export_build_xml')).xml).toBe(first.xml);
  }, CONTRACT_TIMEOUT);

  it('get_build_info: the build\'s name, class, ascendancy, ids and tree version; a read', async () => {
    await engine.fresh('Mercenary', 'Witchhunter');
    const first = await engine.reply('get_build_info');
    expect(first.info).toMatchObject({ className: 'Mercenary', ascendClassName: 'Witchhunter' });
    expect(Number.isInteger(first.info.classId)).toBe(true);
    expect(Number.isInteger(first.info.ascendClassId)).toBe(true);
    expect(first.info.treeVersion).toMatch(/^\d+_\d+$/);
    const tree = (await engine.call('get_tree')).tree;
    expect([first.info.classId, first.info.ascendClassId, first.info.treeVersion]).toEqual([tree.classId, tree.ascendClassId, tree.treeVersion]);
    expect((await engine.reply('get_build_info')).info).toEqual(first.info);
  }, CONTRACT_TIMEOUT);

  it('get_classes: every class with its ascendancies by id, each one new_build accepts', async () => {
    const reply = await engine.reply('get_classes');
    const classes = reply.result.classes as Array<{ classId: number; name: string; ascendancies: Array<{ id: number; name: string }> }>;
    expect(classes.length).toBeGreaterThan(0);
    expect(classes.map((c) => c.classId)).toEqual([...classes.map((c) => c.classId)].sort((a, b) => a - b));
    expect(classes.find((c) => c.name === 'Warrior')?.ascendancies.map((a) => a.name)).toContain('Titan');
    const sample = classes.find((c) => c.ascendancies.length > 0)!;
    const made = await engine.call('new_build', { className: sample.name, ascendancy: sample.ascendancies[0].name });
    expect(made.result).toMatchObject({ className: sample.name, ascendClassName: sample.ascendancies[0].name });
    expect((await engine.reply('get_classes')).result).toEqual(reply.result);
  }, CONTRACT_TIMEOUT);

  it('set_level: sets the character level, manual unless autoMode; an out-of-range level or a bad flag changes nothing', async () => {
    await engine.fresh();
    const set = await engine.reply('set_level', { level: 37 });
    expect(Object.keys(set).sort()).toEqual(['id', 'ok']);
    expect((await info()).level).toBe(37);
    expect(await exportXml()).toMatch(/<Build\b[^>]*\bcharacterLevelAutoMode="false"/);
    await engine.reply('set_level', { level: 38, autoMode: true });
    expect(await exportXml()).toMatch(/<Build\b[^>]*\bcharacterLevelAutoMode="true"/);
    await engine.call('set_level', { level: 37 });
    await engine.refused('set_level', { level: 0 }, /^invalid level \(must be 1-100\)$/);
    await engine.refused('set_level', { level: 101 }, /^invalid level/);
    await engine.refused('set_level', { level: 'high' }, /^invalid level/);
    await engine.refused('set_level', {}, 'missing level');
    await engine.refused('set_level', { level: 50, autoMode: 'yes' }, 'autoMode');
    expect((await info()).level).toBe(37);
  }, CONTRACT_TIMEOUT);

  it('get_stats: the default fields as scalars with their meta, only the fields asked for, a breakdown on asking; a read', async () => {
    await engine.fresh();
    await engine.call('add_item_text', { text: RING_TEXT, slotName: 'Ring 1' });
    const all = await engine.reply('get_stats');
    const { _meta: meta, ...stats } = all.stats;
    expect(Object.keys(stats).length).toBeGreaterThan(0);
    for (const value of Object.values(stats)) expect(['number', 'string', 'boolean'].includes(typeof value) || value === null).toBe(true);
    expect(meta.treeVersion).toMatch(/^\d+_\d+$/);
    expect(Array.isArray(meta.omitted)).toBe(true);
    expect(all.breakdown).toBeUndefined();

    const some = await engine.reply('get_stats', { fields: ['Life', 'NotAnOutputField'] });
    expect(Object.keys(some.stats).sort()).toEqual(['Life', '_meta']);
    expect(Number.isFinite(some.stats.Life)).toBe(true);
    expect(some.stats.Life).toBe(all.stats.Life);
    expect((await engine.reply('get_stats')).stats).toEqual(all.stats);

    const { groupIndex } = await groupWithGemOf(engine);
    const broken = await engine.reply('get_stats', { fields: [], breakdown: { groupIndex, fields: ['TotalDPS'] } });
    expect(broken.breakdown).toBeDefined();
    await engine.refused('get_stats', { breakdown: { groupIndex: 99, fields: ['TotalDPS'] } }, /\S/);
    await engine.refused('get_stats', { breakdown: { groupIndex } }, 'breakdown.fields must be a list of output names');
  }, CONTRACT_TIMEOUT);

  it('calc_with: the fields asked for as numbers, with nodes added or removed only in the calculation', async () => {
    await engine.fresh();
    const before = (await engine.call('get_tree')).tree.nodes as number[];
    const plain = await engine.reply('calc_with', {});
    expect(Object.keys(plain.output).length).toBeGreaterThan(0);
    for (const value of Object.values(plain.output)) expect(value === null || Number.isFinite(value)).toBe(true);
    const asked = await engine.reply('calc_with', { fields: ['Life', 'NotAnOutputField'] });
    expect(Object.keys(asked.output)).toEqual(['Life']);
    // A node next to the start, added in the calculation only.
    const near = await nearbyNode(engine);
    const added = await engine.reply('calc_with', { addNodes: [near], fields: ['Life'] });
    expect(Number.isFinite(added.output.Life)).toBe(true);
    expect((await engine.call('get_tree')).tree.nodes).toEqual(before);
    // Ids that aren't nodes are ignored.
    expect((await engine.reply('calc_with', { addNodes: [-1], fields: ['Life'] })).output).toEqual(asked.output);
  }, CONTRACT_TIMEOUT);

  it('get_config: the enemy level, the options set, the defaults and every option key; a read', async () => {
    await engine.fresh();
    const first = await engine.reply('get_config');
    const options = first.config.options as Array<{ key: string; type: string; section: string }>;
    expect(options.length).toBeGreaterThan(0);
    expect(new Set(options.map((o) => o.key)).size).toBe(options.length);
    expect(options.map((o) => o.key)).toContain('enemyIsBoss');
    // An option is either set (input) or defaulted, never both.
    for (const key of Object.keys(first.config.input)) expect(first.config.defaults[key]).toBeUndefined();
    expect((await engine.reply('get_config')).config).toEqual(first.config);
  }, CONTRACT_TIMEOUT);

  it('set_config: sets the options given and replies with the config after; an unknown key or a bad value changes nothing', async () => {
    await engine.fresh();
    const set = await engine.reply('set_config', { enemyIsBoss: 'Pinnacle' });
    expect(set.config.input.enemyIsBoss).toBe('Pinnacle');
    expect((await engine.call('get_config')).config).toEqual(set.config);
    // A checkbox takes a boolean.
    const boolKey = (set.config.options as Array<{ key: string; type: string }>).find((o) => o.type === 'check')!.key;
    expect((await engine.reply('set_config', { [boolKey]: true })).config.input[boolKey]).toBe(true);
    const before = (await engine.call('get_config')).config;
    await engine.refused('set_config', { notAnOption: 1 }, /^unknown config option 'notAnOption'/);
    await engine.refused('set_config', { enemyisboss: 'Pinnacle' }, "did you mean 'enemyIsBoss'");
    await engine.refused('set_config', { enemyIsBoss: 'Pinnacle', notAnOption: 1 }, /unknown config option/);
    await engine.refused('set_config', { [boolKey]: 'maybe' }, /\S/);
    await engine.refused('set_config', {}, 'no config options given');
    expect((await engine.call('get_config')).config).toEqual(before);
  }, CONTRACT_TIMEOUT);

  it('get_warnings: PoB\'s warning lines as plain text, and a read that keeps the level and its auto mode', async () => {
    await engine.fresh();
    await engine.call('set_level', { level: 12, autoMode: true });
    const first = await engine.reply('get_warnings');
    for (const line of first.result.lines as string[]) expect(line).not.toMatch(/\^(\d|x[0-9A-Fa-f]{6})/);
    expect((await info()).level).toBe(12);
    expect(await exportXml()).toMatch(/<Build\b[^>]*\bcharacterLevelAutoMode="true"/);
    expect((await engine.reply('get_warnings')).result).toEqual(first.result);
  }, CONTRACT_TIMEOUT);

  it('get_rule_breaks: three lists, empty on a new build; a read', async () => {
    await engine.fresh();
    const first = await engine.reply('get_rule_breaks');
    expect(first.result).toMatchObject({ lockedNodes: [], legacyGems: [], unobtainableUniques: [] });
    const before = await exportXml();
    expect((await engine.reply('get_rule_breaks')).result).toEqual(first.result);
    expect(await exportXml()).toBe(before);
  }, CONTRACT_TIMEOUT);
});

/** A socket group with one active gem on the current build. */
async function groupWithGemOf(engine: ContractEngine): Promise<{ groupIndex: number }> {
  const group = await engine.call('create_socket_group', { label: 'contract' });
  await engine.call('add_gem', { groupIndex: group.socketGroup.index, gemName: 'Boneshatter' });
  return { groupIndex: group.socketGroup.index };
}

/** An unallocated node one point from the current allocation: the last step of a searched node's path. */
async function nearbyNode(engine: ContractEngine): Promise<number> {
  const reply = await engine.call('search_nodes', { keyword: 'Strength', maxResults: 20 });
  const node = (reply.results.nodes as Array<{ path?: number[] }>).find((n) => (n.path ?? []).length > 0);
  if (!node) throw new Error('no searched node has a path');
  return node.path![node.path!.length - 1];
}
