/**
 * Contract tests (D-534, C-72; AC-W177), the items and skills actions: items and item sets, flasks, socket groups,
 * gems and the gem and support lists. Each test names its action first (`<action>: …`), which is how
 * `tests/static/contractCoverage.test.ts` finds it; each checks the reply's shape against the action's schema and the
 * action's behaviour (a refusal on bad params that changes nothing, a read that changes nothing, a write that does) on a
 * small synthetic build made in the test. None asserts a calculated figure.
 */
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import {
  BODY_TEXT,
  CONTRACT_TIMEOUT,
  FLASK_TEXT,
  RING_TEXT,
  groupWithGem,
  skillGroups,
  startContractEngine,
  type ContractEngine,
} from '../helpers/contract';
import type { Json } from '../helpers/luaLineClient';

engineDescribe('Contract: the items and skills actions (D-534)', () => {
  let engine: ContractEngine;

  beforeAll(async () => {
    engine = await startContractEngine();
  }, CONTRACT_TIMEOUT);

  afterAll(async () => {
    await engine?.close();
  });

  const exportXml = async () => (await engine.call('export_build_xml')).xml as string;
  const items = async () => (await engine.call('get_items')).items as Json[];
  const slot = async (name: string) => (await items()).find((i) => i.slot === name);
  const group = async (index: number) => (await skillGroups(engine)).find((g) => g.index === index)!;

  // ---------------------------------------------------------------------------------------------------------------
  // Items

  it('get_items: every slot once, with its item when one is equipped; a read', async () => {
    await engine.fresh();
    const empty = await engine.reply('get_items');
    const list = empty.items as Json[];
    expect(list.length).toBeGreaterThan(0);
    expect(new Set(list.map((i) => i.slot)).size).toBe(list.length);
    for (const entry of list) expect(entry.id === 0 ? entry.name : typeof entry.name).toBe(entry.id === 0 ? undefined : 'string');
    // Flask and charm slots carry `active`, other slots don't.
    for (const entry of list) expect({ slot: entry.slot, active: typeof entry.active }).toEqual({ slot: entry.slot, active: /^(Flask|Charm) \d+$/.test(entry.slot) ? 'boolean' : 'undefined' });

    await engine.call('add_item_text', { text: RING_TEXT, slotName: 'Ring 1' });
    const after = await engine.reply('get_items');
    expect((after.items as Json[]).find((i) => i.slot === 'Ring 1')).toMatchObject({ baseName: 'Ruby Ring', rarity: 'RARE', inactive: false, shown: true });
    expect((await engine.reply('get_items')).items).toEqual(after.items);
  }, CONTRACT_TIMEOUT);

  it('add_item_text: adds and equips an item in the slot named; validateOnly, a bad slot or bad text changes nothing', async () => {
    await engine.fresh();
    const added = await engine.reply('add_item_text', { text: RING_TEXT, slotName: 'Ring 1' });
    expect(added.item).toMatchObject({ slot: 'Ring 1' });
    expect(added.item.id).toBeGreaterThan(0);
    expect(added.item.name).toMatch(/^Pandemonium Loop\b/);
    expect((await slot('Ring 1'))?.id).toBe(added.item.id);
    // Without a slot, PoB's auto-equip picks an empty one it fits.
    const auto = await engine.reply('add_item_text', { text: BODY_TEXT });
    expect(auto.item.slot).toBe('Body Armour');

    const before = await exportXml();
    const checked = await engine.reply('add_item_text', { text: RING_TEXT, slotName: 'Ring 2', validateOnly: true });
    expect(checked.item).toMatchObject({ id: 0, slot: 'Ring 2' });
    await engine.refused('add_item_text', { text: RING_TEXT, slotName: 'Ring 9' }, 'unknown item slot: Ring 9');
    await engine.refused('add_item_text', { text: RING_TEXT, slotName: 'Helmet' }, /cannot be equipped in Helmet$/);
    await engine.refused('add_item_text', { text: '' }, 'item text cannot be empty');
    await engine.refused('add_item_text', {}, 'missing text');
    await engine.refused('add_item_text', { text: 'Rarity: Normal\nNot A Base At All' }, /\S/);
    expect(await exportXml()).toBe(before);
  }, CONTRACT_TIMEOUT);

  it('set_flask_active: turns an equipped flask on and off; a slot that is no flask or holds none changes nothing', async () => {
    await engine.fresh();
    await engine.call('add_item_text', { text: FLASK_TEXT, slotName: 'Flask 1' });
    const on = await engine.reply('set_flask_active', { slot: 'Flask 1', active: true });
    expect(Object.keys(on).sort()).toEqual(['id', 'ok']);
    expect((await slot('Flask 1'))?.active).toBe(true);
    await engine.reply('set_flask_active', { index: 1, active: false });
    expect((await slot('Flask 1'))?.active).toBe(false);
    await engine.call('set_flask_active', { slot: 'Flask 1', active: true });

    const before = await exportXml();
    await engine.refused('set_flask_active', { slot: 'Helmet', active: true }, 'not a flask or charm slot: Helmet');
    await engine.refused('set_flask_active', { slot: 'Flask 2', active: true }, 'no item equipped in Flask 2');
    await engine.refused('set_flask_active', { index: 0, active: true }, 'invalid flask index');
    await engine.refused('set_flask_active', { active: true }, 'missing slot');
    expect(await exportXml()).toBe(before);
    expect((await slot('Flask 1'))?.active).toBe(true);
  }, CONTRACT_TIMEOUT);

  it('list_item_sets: the item sets with exactly one active, the active id among them; a read', async () => {
    await engine.fresh();
    const first = await engine.reply('list_item_sets');
    const sets = first.result.itemSets as Json[];
    expect(sets.length).toBeGreaterThan(0);
    expect(sets.filter((s) => s.active).map((s) => s.id)).toEqual([first.result.activeItemSet]);
    await engine.call('manage_sets', { setType: 'item', action: 'create', title: 'Second {2}' });
    const second = await engine.reply('list_item_sets');
    expect(second.result.itemSets).toHaveLength(sets.length + 1);
    expect((await engine.reply('list_item_sets')).result).toEqual(second.result);
  }, CONTRACT_TIMEOUT);

  it('select_item_set: makes the set active, its items the equipped ones; an unknown id changes nothing', async () => {
    await engine.fresh();
    await engine.call('add_item_text', { text: RING_TEXT, slotName: 'Ring 1' });
    const created = await engine.call('manage_sets', { setType: 'item', action: 'create', title: 'Bare {2}' });
    const target = created.result.targetId as number;
    const first = (await engine.call('list_item_sets')).result.activeItemSet as number;
    const selected = await engine.reply('select_item_set', { id: target });
    expect(selected.result).toMatchObject({ activeItemSet: target, title: 'Bare {2}' });
    expect((await engine.call('list_item_sets')).result.activeItemSet).toBe(target);
    expect((await slot('Ring 1'))?.id).toBe(0);
    await engine.reply('select_item_set', { id: first });
    expect((await slot('Ring 1'))?.name).toMatch(/^Pandemonium Loop\b/);

    await engine.refused('select_item_set', { id: 999 }, 'item set not found: 999');
    await engine.refused('select_item_set', {}, 'missing id');
    expect((await engine.call('list_item_sets')).result.activeItemSet).toBe(first);
  }, CONTRACT_TIMEOUT);

  // ---------------------------------------------------------------------------------------------------------------
  // Socket groups and gems

  it('get_skills: the socket groups with their gems and counts, and the main group; a read', async () => {
    await engine.fresh();
    const { groupIndex } = await groupWithGem(engine, 'Boneshatter');
    const first = await engine.reply('get_skills');
    const made = (first.skills.groups as Json[]).find((g) => g.index === groupIndex)!;
    expect(made).toMatchObject({ label: 'contract', activeCount: 1, supportCount: 0, skills: ['Boneshatter'] });
    expect(made.gems).toEqual([expect.objectContaining({ index: 1, name: 'Boneshatter', isSupport: false, enabled: true, known: true })]);
    expect((await engine.reply('get_skills')).skills).toEqual(first.skills);
  }, CONTRACT_TIMEOUT);

  it('set_main_selection: makes the group the main one and replies with the skills; an unknown group changes nothing', async () => {
    await engine.fresh();
    const a = await groupWithGem(engine, 'Boneshatter', 'a');
    const b = await groupWithGem(engine, 'Rolling Slam', 'b');
    const selected = await engine.reply('set_main_selection', { mainSocketGroup: b.groupIndex, mainActiveSkill: 1 });
    expect(selected.skills.mainSocketGroup).toBe(b.groupIndex);
    expect(selected.statSet).toBeUndefined();
    expect(selected.minion).toBeUndefined();
    expect((await engine.call('get_skills')).skills).toEqual(selected.skills);
    const withStatSet = await engine.reply('set_main_selection', { mainSocketGroup: a.groupIndex, statSet: 1 });
    expect(withStatSet.statSet).toMatchObject({ index: 1, skill: 'Boneshatter' });

    const before = (await engine.call('get_skills')).skills;
    await engine.refused('set_main_selection', { mainSocketGroup: 99 }, /\S/);
    await engine.refused('set_main_selection', { mainSocketGroup: a.groupIndex, minionStatSet: 1 }, 'needs minionSkill');
    await engine.refused('set_main_selection', { mainSocketGroup: a.groupIndex, minionSkill: 'Leap Slam' }, 'has no summon');
    expect((await engine.call('get_skills')).skills).toEqual(before);
  }, CONTRACT_TIMEOUT);

  it('create_socket_group: appends a group with the label, Full DPS flag and Count given; a bad Count changes nothing', async () => {
    await engine.fresh();
    const count = (await skillGroups(engine)).length;
    const made = await engine.reply('create_socket_group', { label: 'first' });
    expect(made.socketGroup).toMatchObject({ index: count + 1, label: 'first', includeInFullDPS: false });
    expect(made.socketGroup.groupCount).toBeUndefined();
    const counted = await engine.reply('create_socket_group', { label: 'second', includeInFullDPS: true, groupCount: 2 });
    expect(counted.socketGroup).toMatchObject({ index: count + 2, includeInFullDPS: true, groupCount: 2 });
    expect((await group(count + 2)).label).toBe('second');
    await engine.refused('create_socket_group', { groupCount: 0 }, 'groupCount must be a whole number of at least 1');
    await engine.refused('create_socket_group', { groupCount: 1.5 }, 'groupCount');
    expect(await skillGroups(engine)).toHaveLength(count + 2);
  }, CONTRACT_TIMEOUT);

  it('add_gem: appends the gem to the group; validateOnly, an unknown gem or group changes nothing', async () => {
    await engine.fresh();
    const made = await engine.call('create_socket_group', { label: 'gems' });
    const groupIndex = made.socketGroup.index as number;
    const added = await engine.reply('add_gem', { groupIndex, gemName: 'Boneshatter' });
    expect(added.gem).toMatchObject({ gemIndex: 1, name: 'Boneshatter' });
    const second = await engine.reply('add_gem', { groupIndex, gemName: 'Rolling Slam', level: 5 });
    expect(second.gem.gemIndex).toBe(2);
    expect((await group(groupIndex)).gems.map((g: Json) => g.name)).toEqual(['Boneshatter', 'Rolling Slam']);

    const checked = await engine.reply('add_gem', { gemName: 'Boneshatter', validateOnly: true });
    expect(checked.gem).toMatchObject({ gemIndex: 0, name: 'Boneshatter' });
    await engine.refused('add_gem', { groupIndex, gemName: 'Not A Gem At All' }, /^unknown gem "Not A Gem At All"/);
    await engine.refused('add_gem', { groupIndex: 99, gemName: 'Boneshatter' }, 'socket group not found at index 99');
    await engine.refused('add_gem', { groupIndex, gemName: '' }, 'missing gem name');
    await engine.refused('add_gem', { gemName: 'Boneshatter' }, 'missing groupIndex or gemName');
    expect((await group(groupIndex)).gems).toHaveLength(2);
  }, CONTRACT_TIMEOUT);

  it('set_gem_level: sets the gem\'s level; a level out of range or an unknown gem changes nothing', async () => {
    await engine.fresh();
    const { groupIndex, gemIndex } = await groupWithGem(engine);
    const set = await engine.reply('set_gem_level', { groupIndex, gemIndex, level: 7 });
    expect(Object.keys(set).sort()).toEqual(['id', 'ok']);
    expect((await group(groupIndex)).gems[0].level).toBe(7);
    await engine.refused('set_gem_level', { groupIndex, gemIndex, level: 0 }, 'invalid level (must be 1-40)');
    await engine.refused('set_gem_level', { groupIndex, gemIndex, level: 41 }, 'invalid level');
    await engine.refused('set_gem_level', { groupIndex, gemIndex: 9, level: 3 }, 'gem not found');
    await engine.refused('set_gem_level', { groupIndex: 99, gemIndex, level: 3 }, 'socket group not found');
    await engine.refused('set_gem_level', { groupIndex, gemIndex }, 'missing groupIndex, gemIndex, or level');
    expect((await group(groupIndex)).gems[0].level).toBe(7);
  }, CONTRACT_TIMEOUT);

  it('set_gem_quality: sets the gem\'s quality; a quality out of range or an unknown gem changes nothing', async () => {
    await engine.fresh();
    const { groupIndex, gemIndex } = await groupWithGem(engine);
    const set = await engine.reply('set_gem_quality', { groupIndex, gemIndex, quality: 12 });
    expect(Object.keys(set).sort()).toEqual(['id', 'ok']);
    expect((await group(groupIndex)).gems[0].quality).toBe(12);
    await engine.refused('set_gem_quality', { groupIndex, gemIndex, quality: 24 }, 'invalid quality (must be 0-23)');
    await engine.refused('set_gem_quality', { groupIndex, gemIndex, quality: -1 }, 'invalid quality');
    await engine.refused('set_gem_quality', { groupIndex, gemIndex: 9, quality: 3 }, 'gem not found');
    await engine.refused('set_gem_quality', { groupIndex, gemIndex }, 'missing groupIndex, gemIndex, or quality');
    expect((await group(groupIndex)).gems[0].quality).toBe(12);
  }, CONTRACT_TIMEOUT);

  it('set_gem_corruption: sets the state on one gem, a group\'s active gems or the build\'s, never a support; a bad state changes nothing', async () => {
    await engine.fresh();
    const { groupIndex, gemIndex } = await groupWithGem(engine);
    const support = await supportFor(engine, groupIndex);
    const supportIndex = (await engine.call('add_gem', { groupIndex, gemName: support })).gem.gemIndex as number;
    const one = await engine.reply('set_gem_corruption', { groupIndex, gemIndex, state: 'corrupted' });
    expect(one.result).toEqual({ state: 'corrupted', gems: [{ groupIndex, gemIndex, name: 'Boneshatter' }] });
    const grouped = await engine.reply('set_gem_corruption', { groupIndex, state: 'plus_one_level' });
    expect(grouped.result.gems).toEqual([{ groupIndex, gemIndex, name: 'Boneshatter' }]);
    const other = await groupWithGem(engine, 'Rolling Slam', 'other');
    const all = await engine.reply('set_gem_corruption', { state: 'not_corrupted' });
    expect((all.result.gems as Json[]).map((g) => g.name).sort()).toEqual(['Boneshatter', 'Rolling Slam']);
    expect((all.result.gems as Json[]).map((g) => g.groupIndex).sort()).toEqual([groupIndex, other.groupIndex].sort());

    const before = await exportXml();
    await engine.refused('set_gem_corruption', { groupIndex, gemIndex: supportIndex, state: 'corrupted' }, "support gems can't be corrupted");
    await engine.refused('set_gem_corruption', { groupIndex, gemIndex, state: 'shiny' }, /^invalid state "shiny"/);
    await engine.refused('set_gem_corruption', { gemIndex, state: 'corrupted' }, 'gemIndex needs groupIndex');
    await engine.refused('set_gem_corruption', { groupIndex: 99, state: 'corrupted' }, 'socket group not found');
    expect(await exportXml()).toBe(before);
  }, CONTRACT_TIMEOUT);

  it('remove_skill: removes the group, the later ones moving up; an unknown group changes nothing', async () => {
    await engine.fresh();
    const a = await groupWithGem(engine, 'Boneshatter', 'a');
    await groupWithGem(engine, 'Rolling Slam', 'b');
    const count = (await skillGroups(engine)).length;
    const removed = await engine.reply('remove_skill', { groupIndex: a.groupIndex });
    expect(Object.keys(removed).sort()).toEqual(['id', 'ok']);
    const after = await skillGroups(engine);
    expect(after).toHaveLength(count - 1);
    expect(after.map((g) => g.label)).not.toContain('a');
    expect(after.find((g) => g.label === 'b')?.index).toBe(a.groupIndex);
    await engine.refused('remove_skill', { groupIndex: 99 }, 'socket group not found');
    await engine.refused('remove_skill', {}, 'missing groupIndex');
    expect(await skillGroups(engine)).toHaveLength(count - 1);
  }, CONTRACT_TIMEOUT);

  it('remove_gem: removes the gem from its group; an unknown gem changes nothing', async () => {
    await engine.fresh();
    const { groupIndex } = await groupWithGem(engine, 'Boneshatter');
    await engine.call('add_gem', { groupIndex, gemName: 'Rolling Slam' });
    const removed = await engine.reply('remove_gem', { groupIndex, gemIndex: 1 });
    expect(Object.keys(removed).sort()).toEqual(['id', 'ok']);
    expect((await group(groupIndex)).gems.map((g: Json) => g.name)).toEqual(['Rolling Slam']);
    await engine.refused('remove_gem', { groupIndex, gemIndex: 5 }, 'gem not found');
    await engine.refused('remove_gem', { groupIndex: 99, gemIndex: 1 }, 'socket group not found');
    await engine.refused('remove_gem', { groupIndex }, 'missing groupIndex or gemIndex');
    expect((await group(groupIndex)).gems).toHaveLength(1);
  }, CONTRACT_TIMEOUT);

  it('set_socket_group_enabled: turns the group off and on and replies with it; an unknown group changes nothing', async () => {
    await engine.fresh();
    const { groupIndex } = await groupWithGem(engine);
    const off = await engine.reply('set_socket_group_enabled', { groupIndex, enabled: false });
    expect(off.result).toEqual({ groupIndex, label: 'contract', enabled: false });
    expect((await group(groupIndex)).enabled).toBe(false);
    const on = await engine.reply('set_socket_group_enabled', { groupIndex, enabled: true });
    expect(on.result.enabled).toBe(true);
    expect((await group(groupIndex)).enabled).toBe(true);
    await engine.refused('set_socket_group_enabled', { groupIndex: 99, enabled: false }, 'socket group not found at index 99');
    await engine.refused('set_socket_group_enabled', { enabled: false }, 'missing groupIndex');
    expect((await group(groupIndex)).enabled).toBe(true);
  }, CONTRACT_TIMEOUT);

  it('set_gem_enabled: turns the gem off and on; an unknown gem changes nothing', async () => {
    await engine.fresh();
    const { groupIndex, gemIndex } = await groupWithGem(engine);
    const off = await engine.reply('set_gem_enabled', { groupIndex, gemIndex, enabled: false });
    expect(Object.keys(off).sort()).toEqual(['id', 'ok']);
    expect((await group(groupIndex)).gems[0].enabled).toBe(false);
    await engine.reply('set_gem_enabled', { groupIndex, gemIndex, enabled: true });
    expect((await group(groupIndex)).gems[0].enabled).toBe(true);
    await engine.refused('set_gem_enabled', { groupIndex, gemIndex: 9, enabled: false }, 'gem not found');
    await engine.refused('set_gem_enabled', { groupIndex: 99, gemIndex, enabled: false }, 'socket group not found');
    await engine.refused('set_gem_enabled', { enabled: false }, 'missing groupIndex or gemIndex');
    expect((await group(groupIndex)).gems[0].enabled).toBe(true);
  }, CONTRACT_TIMEOUT);

  // ---------------------------------------------------------------------------------------------------------------
  // Gem lists

  it('list_gems: the gems of the kind and search asked for, at most maxResults, with the total before the cut', async () => {
    await engine.fresh();
    const supports = await engine.reply('list_gems', { type: 'support', maxResults: 5 });
    const gems = supports.result.gems as Json[];
    expect(gems.length).toBeGreaterThan(0);
    expect(gems.length).toBeLessThanOrEqual(5);
    expect(supports.result.count).toBe(gems.length);
    expect(supports.result.total).toBeGreaterThanOrEqual(supports.result.count);
    for (const g of gems) expect(g.kind).toBe('support');
    const searched = await engine.reply('list_gems', { type: 'active', search: 'bone', maxResults: 50 });
    expect((searched.result.gems as Json[]).map((g) => g.name)).toContain('Boneshatter');
    for (const g of searched.result.gems as Json[]) expect(g.kind).toBe('active');
    const none = await engine.reply('list_gems', { search: 'zzzz no gem has this', maxResults: 5 });
    expect(none.result).toMatchObject({ gems: [], count: 0, total: 0 });
    await engine.refused('list_gems', { skillType: 'NotASkillType' }, /^unknown skill type "NotASkillType"/);
    expect((await engine.reply('list_gems', { type: 'support', maxResults: 5 })).result).toEqual(supports.result);
  }, CONTRACT_TIMEOUT);

  it('list_support_candidates: the supports that can support the group, not its own; measured on asking; an unknown group is refused', async () => {
    await engine.fresh();
    const { groupIndex } = await groupWithGem(engine);
    const listed = await engine.reply('list_support_candidates', { groupIndex });
    expect(listed.result).toMatchObject({ groupIndex, label: 'contract', activeSkills: ['Boneshatter'] });
    const candidates = listed.result.candidates as Json[];
    expect(candidates.length).toBeGreaterThan(0);
    expect(listed.result.measured).toBeUndefined();
    for (const c of candidates) expect(c.value).toBeUndefined();

    const support = candidates[0].name as string;
    await engine.call('add_gem', { groupIndex, gemName: support });
    const after = await engine.reply('list_support_candidates', { groupIndex });
    expect((after.result.candidates as Json[]).map((c) => c.name)).not.toContain(support);
    // `socketed` lists the group's own supports.
    expect(after.result.socketed).toEqual([expect.objectContaining({ gemIndex: 2, name: support, supportsActive: true })]);

    const before = await exportXml();
    const measured = await engine.reply('list_support_candidates', { groupIndex, measure: true });
    expect(measured.result.measured).toMatchObject({ groupIndex });
    expect(typeof measured.result.measured.stat).toBe('string');
    for (const c of measured.result.candidates as Json[]) expect(c.error !== undefined || c.value === null || Number.isFinite(c.value)).toBe(true);
    expect(await exportXml()).toBe(before);
    await engine.refused('list_support_candidates', { groupIndex: 99 }, /^socket group 99 not found/);
  }, CONTRACT_TIMEOUT);
});

/** A support gem the group's active skill can take (list_support_candidates' first). */
async function supportFor(engine: ContractEngine, groupIndex: number): Promise<string> {
  const reply = await engine.call('list_support_candidates', { groupIndex });
  return (reply.result.candidates as Json[])[0].name as string;
}
