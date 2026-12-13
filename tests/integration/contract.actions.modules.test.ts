/**
 * Contract tests (D-534, C-72; AC-W177), the actions of the bridge's merged modules: trade (`API/Trade.lua`), the game
 * data lookup (`API/Lookup.lua`), coverage (`API/Coverage.lua`) and the plan compiler (`API/Compile.lua`). Each test
 * names its action first (`<action>: …`), which is how `tests/static/contractCoverage.test.ts` finds it; each checks the
 * reply's shape against the action's schema and the action's behaviour (a refusal on bad params that changes nothing, a
 * read that changes nothing, a write that does) on a small synthetic build made in the test. None asserts a calculated
 * figure. The trade actions read committed trade2 fixtures only; no test here touches the network (D-34).
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { BODY_TEXT, CONTRACT_TIMEOUT, RING_TEXT, startContractEngine, type ContractEngine } from '../helpers/contract';
import type { Json } from '../helpers/luaLineClient';
import { pobSourceScan } from '../../src/engine/pobSourceNames';
import { resolvePobSrc } from '../../src/engine/pobPath';
import { validatePlan } from '../../src/plan/schema';
import { checkStageOf, groupSets, stageParams } from '../../src/plan/compiler';
import { OFFENSE_STAT_FIELDS } from '../../src/handlers/luaHandlers';
import { ITEM_SLOTS } from '../../src/server/toolSchemas';

const FIXTURES = path.resolve(__dirname, '..', 'fixtures');

/** Two committed trade2 `/fetch` entries, verbatim (no network). */
const FETCHED = (
  JSON.parse(fs.readFileSync(path.join(FIXTURES, 'trade2', 'fetch-weighted-session.response.json'), 'utf8')) as { result: Json[] }
).result.slice(0, 2);

/** The two-stage fixture plan: a Warrior/Titan, its stage 1 small. */
const TWO_STAGE = (() => {
  const v = validatePlan(fs.readFileSync(path.join(FIXTURES, 'plans', 'two-stage', 'plan.json'), 'utf8'));
  if (!v.ok) throw new Error(`the two-stage fixture is invalid: ${JSON.stringify(v.errors)}`);
  return v.plan;
})();

/** `compile_stage`'s params for the fixture's stage 1, built as the compiler builds them. */
function stageOneParams(): Json {
  const grouped = groupSets(TWO_STAGE.stages);
  const stage = TWO_STAGE.stages[0];
  const title = (kind: 'item' | 'skill' | 'config') => grouped[kind].groups[grouped[kind].groupOf.get(stage.id)!].title;
  return stageParams(stage, true, { item: { title: title('item') }, skill: { title: title('skill') }, config: { title: title('config') } }, OFFENSE_STAT_FIELDS) as unknown as Json;
}

engineDescribe('Contract: the module actions (D-534)', () => {
  let engine: ContractEngine;

  beforeAll(async () => {
    engine = await startContractEngine();
  }, CONTRACT_TIMEOUT);

  afterAll(async () => {
    await engine?.close();
  });

  const exportXml = async () => (await engine.call('export_build_xml')).xml as string;

  /** A Warrior with a body armour and a ring, the build the trade actions read. */
  const geared = async () => {
    await engine.fresh();
    await engine.call('add_item_text', { text: BODY_TEXT, slotName: 'Body Armour' });
    await engine.call('add_item_text', { text: RING_TEXT, slotName: 'Ring 1' });
  };

  // ---------------------------------------------------------------------------------------------------------------
  // Trade

  it('trade_query_options: the slot\'s sort stats, default weights and choices; an unsupported slot says why; a read', async () => {
    await geared();
    const before = await exportXml();
    const body = await engine.reply('trade_query_options', { slot: 'Body Armour' });
    expect(body.result).toMatchObject({ slot: 'Body Armour', supported: true });
    expect((body.result.sortStats as Json[]).length).toBeGreaterThan(0);
    expect((body.result.defaultWeights as Json[]).length).toBeGreaterThan(0);
    const sortStats = new Set((body.result.sortStats as Json[]).map((s) => s.stat));
    for (const w of body.result.defaultWeights as Json[]) expect(sortStats.has(w.stat)).toBe(true);
    const charm = await engine.reply('trade_query_options', { slot: 'Charm 1' });
    expect(charm.result.supported).toBe(false);
    expect(charm.result.reason).toMatch(/not supported/);
    expect((await engine.reply('trade_query_options', { slot: 'Body Armour' })).result).toEqual(body.result);
    expect(await exportXml()).toBe(before);
  }, CONTRACT_TIMEOUT);

  it('trade_generate_query: PoB\'s weighted query for the slot with its ranked weights; bad params are refused; a read', async () => {
    await geared();
    const before = await exportXml();
    const reply = await engine.reply('trade_generate_query', { slot: 'Ring 1' });
    const result = reply.result;
    expect(result.query.query.status.option).toMatch(/\S/);
    expect((result.query.query.stats as Json[]).length).toBeGreaterThan(0);
    expect((result.rankedWeights as Json[]).length).toBeGreaterThan(0);
    expect(result.item).toMatchObject({ base: 'Ruby Ring' });
    expect(Number.isInteger(result.meta.calcCount)).toBe(true);
    expect(await exportXml()).toBe(before);
    await engine.refused('trade_generate_query', { slot: 'Ring 9' }, /^unknown slot Ring 9/);
    await engine.refused('trade_generate_query', { slot: 'Charm 1' }, 'is not supported for weighted trade search');
    await engine.refused('trade_generate_query', { slot: 'Ring 1', statWeights: [{ stat: 'NotAStat', weight: 1 }] }, /^unknown stat NotAStat/);
    await engine.refused('trade_generate_query', { slot: 'Ring 1', statWeights: [{ stat: 'Life', weight: -1 }] }, 'must be a positive number');
    expect(await exportXml()).toBe(before);
  }, CONTRACT_TIMEOUT);

  it('trade_evaluate_items: scores each fetched item for the slot or rejects it, one answer each; bad params are refused; a read', async () => {
    await geared();
    const before = await exportXml();
    const reply = await engine.reply('trade_evaluate_items', { slot: 'Body Armour', items: FETCHED });
    const { items, rejected } = reply.result as { items: Json[]; rejected: Json[] };
    expect(items.length + rejected.length).toBe(FETCHED.length);
    for (const item of items) {
      expect(item.score === null || Number.isFinite(item.score)).toBe(true);
      expect(item.itemText).toMatch(/\S/);
    }
    // An item given as text is scored too.
    const text = await engine.reply('trade_evaluate_items', { slot: 'Ring 1', items: [{ id: 'text', itemText: RING_TEXT }] });
    expect((text.result.items as Json[]).length + (text.result.rejected as Json[]).length).toBe(1);
    expect(await exportXml()).toBe(before);
    await engine.refused('trade_evaluate_items', { slot: 'Body Armour', items: 'none' }, 'items must be an array of trade fetch results');
    await engine.refused('trade_evaluate_items', { slot: 'Ring 9', items: [] }, /^unknown slot Ring 9/);
  }, CONTRACT_TIMEOUT);

  // ---------------------------------------------------------------------------------------------------------------
  // The game data lookup

  it('lookup_game_data: answers each mode with its hits and the total before the cut; a bad mode or query is refused; a read', async () => {
    await engine.fresh();
    const before = await exportXml();
    const gem = await engine.reply('lookup_game_data', { mode: 'gem', query: 'Boneshatter' });
    expect(gem.result.mode).toBe('gem');
    expect((gem.result.results as Json[]).map((r) => r.name)).toContain('Boneshatter');
    const unique = await engine.reply('lookup_game_data', { mode: 'unique', slot: 'Ring', maxResults: 3 });
    expect((unique.result.results as Json[]).length).toBeLessThanOrEqual(3);
    expect(unique.result.total).toBeGreaterThanOrEqual((unique.result.results as Json[]).length);
    const base = await engine.reply('lookup_game_data', { mode: 'base', slot: 'Ring', maxLevel: 10, maxResults: 50 });
    expect((base.result.results as Json[]).map((r) => r.name)).toContain('Iron Ring');
    const config = await engine.reply('lookup_game_data', { mode: 'config', query: 'boss' });
    expect((config.result.results as Json[]).length).toBeGreaterThan(0);
    const mechanic = await engine.reply('lookup_game_data', { mode: 'mechanic', query: 'maximum Life', maxResults: 5 });
    expect(Object.keys(mechanic.result.kinds)).toEqual(expect.arrayContaining(['gem', 'unique', 'passive', 'mod']));
    const mods = await engine.reply('lookup_game_data', { mode: 'mechanic', query: 'maximum Life', kind: 'mod', maxResults: 5 });
    for (const r of mods.result.results as Json[]) expect(r.kind).toBe('mod');
    expect((await engine.reply('lookup_game_data', { mode: 'gem', query: 'Boneshatter' })).result).toEqual(gem.result);
    expect(await exportXml()).toBe(before);

    await engine.refused('lookup_game_data', { mode: 'colour', query: 'x' }, /^unknown mode "colour"/);
    await engine.refused('lookup_game_data', { mode: 'gem' }, 'gem mode needs a query');
    await engine.refused('lookup_game_data', { mode: 'base' }, 'base mode needs a slot');
    await engine.refused('lookup_game_data', { mode: 'unique' }, 'unique mode needs a query, a slot or both');
    await engine.refused('lookup_game_data', { mode: 'base', slot: 'Nowhere' }, /^unknown slot "Nowhere"/);
    await engine.refused('lookup_game_data', { mode: 'mechanic', query: 'Life', kind: 'spell' }, /^unknown kind "spell"/);
    await engine.refused('lookup_game_data', { mode: 'gem', query: 'Boneshatter', quality: 21 }, 'gem_quality must be 0-20');
  }, CONTRACT_TIMEOUT);

  // ---------------------------------------------------------------------------------------------------------------
  // Coverage

  it('check_coverage: rates each line of an item, nodes and gems, or the build alone; it needs the source names; a read', async () => {
    await engine.fresh();
    const scan = await pobSourceScan(resolvePobSrc(process.env));
    const names = { sourceNames: [...scan.names], sourceTemplates: scan.templates };
    const before = await exportXml();
    const item = await engine.reply('check_coverage', { itemText: RING_TEXT, ...names });
    const entries = item.result.entries as Json[];
    expect(entries.map((e) => e.line)).toEqual(expect.arrayContaining(['+62 to maximum Life', '+14 to Strength']));
    expect(item.result.checked).toMatchObject({ items: 1, nodes: 0, gems: 0 });
    const total = Object.values(item.result.counts as Record<string, number>).reduce((a, b) => a + b, 0);
    expect(total).toBe(entries.length);

    const mixed = await engine.reply('check_coverage', { nodes: ['Giant\'s Blood'], gems: ['Boneshatter'], ...names });
    expect(mixed.result.checked).toMatchObject({ items: 0, nodes: 1, gems: 1 });
    expect(mixed.result.gems).toEqual([expect.objectContaining({ name: 'Boneshatter', fromBuild: false })]);

    expect(await exportXml()).toBe(before);

    await engine.call('add_item_text', { text: RING_TEXT, slotName: 'Ring 1' });
    const equipped = await exportXml();
    const built = await engine.reply('check_coverage', { build: true, ...names });
    expect(built.result.checked.items).toBeGreaterThan(0);
    expect(await exportXml()).toBe(equipped);

    await engine.refused('check_coverage', { itemText: RING_TEXT }, 'check_coverage needs sourceNames');
    await engine.refused('check_coverage', { ...names }, 'nothing to check');
    await engine.refused('check_coverage', { build: true, itemText: RING_TEXT, ...names }, 'build mode checks the loaded build alone');
    await engine.refused('check_coverage', { gems: ['Not A Gem At All'], ...names }, 'unknown gem: Not A Gem At All');
    await engine.refused('check_coverage', { nodes: ['Not A Node At All'], ...names }, 'unknown node');
  }, CONTRACT_TIMEOUT);

  // ---------------------------------------------------------------------------------------------------------------
  // The plan compiler

  it('compile_check: the read-only preflight, its defects as data, an empty list when every stage can be built', async () => {
    await engine.fresh('Ranger', 'Deadeye');
    const before = await exportXml();
    const stage = checkStageOf(TWO_STAGE.stages[0]) as unknown as Json;
    const checked = await engine.reply('compile_check', { className: 'Warrior', ascendancy: 'Titan', stages: [stage] });
    expect(checked.result).toMatchObject({ defects: [], stageCount: 1 });
    expect(checked.result.treeVersions).toContain(checked.result.treeVersion);
    const bad = await engine.reply('compile_check', {
      className: 'Warrior',
      ascendancy: 'Titan',
      stages: [{ ...stage, groups: [{ gems: [{ name: 'Not A Gem At All' }] }] }],
    });
    expect(bad.result.defects).toEqual(expect.arrayContaining([expect.stringMatching(/^stage 1: skills\.groups\[0\]\.gems\[0\]: unknown gem "Not A Gem At All"/)]));
    const roll = await engine.reply('compile_check', { className: 'Nobody', ascendancy: 'Titan', stages: [] });
    expect((roll.result.defects as string[]).some((d) => d.startsWith('roll: '))).toBe(true);
    const version = await engine.reply('compile_check', { className: 'Warrior', ascendancy: 'Titan', treeVersion: '9_9', stages: [] });
    expect((version.result.defects as string[]).some((d) => d.startsWith('versions.treeVersion: '))).toBe(true);
    expect(await exportXml()).toBe(before);
  }, CONTRACT_TIMEOUT);

  it('compile_stage: builds the stage into the build and measures it; a failing stage is ok:false naming the stage', async () => {
    await engine.fresh(TWO_STAGE.roll.className, TWO_STAGE.roll.ascendancy);
    const params = stageOneParams();
    const built = await engine.reply('compile_stage', params);
    const result = built.result;
    expect(result.id).toBe(TWO_STAGE.stages[0].id);
    for (const value of Object.values(result.outputs as Record<string, number>)) expect(Number.isFinite(value)).toBe(true);
    const tree = (await engine.call('get_tree')).tree;
    for (const node of TWO_STAGE.stages[0].tree.nodes) expect(tree.nodes).toContain(node);
    const skills = (await engine.call('get_skills')).skills.groups as Json[];
    expect(skills.length).toBeGreaterThanOrEqual((params.groups as Json[]).length);

    await engine.fresh(TWO_STAGE.roll.className, TWO_STAGE.roll.ascendancy);
    const failed = await engine.refused('compile_stage', { ...params, main: { group: 9, activeSkill: 1 } }, /^stage 1: /);
    expect(failed.ok).toBe(false);
  }, CONTRACT_TIMEOUT);

  it('compile_finish: checks the compiled loadouts and selects the active one at its level; an unknown loadout is refused', async () => {
    await engine.fresh(TWO_STAGE.roll.className, TWO_STAGE.roll.ascendancy);
    const stage = (await engine.call('compile_stage', stageOneParams())).result;
    const { id, loadoutName, level } = TWO_STAGE.stages[0];
    const finished = await engine.reply('compile_finish', { stages: [{ id, title: loadoutName, ids: stage.ids }], active: loadoutName, level, itemSlots: [...ITEM_SLOTS] });
    expect(finished.result).toMatchObject({ active: loadoutName, level });
    expect(finished.result.loadouts).toContain(loadoutName);
    expect((await engine.call('get_build_info')).info.level).toBe(level);
    const loadouts = (await engine.call('manage_sets', { setType: 'loadout', action: 'list' })).result.loadouts as Json[];
    expect(loadouts.find((l) => l.active)?.name).toBe(loadoutName);

    await engine.refused('compile_finish', { stages: [], active: 'Nowhere {9}', level: 5 }, /untitled|loadouts/);
  }, CONTRACT_TIMEOUT);
});
