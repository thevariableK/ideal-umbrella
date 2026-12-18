/**
 * U-8 (the PoB2 pin v0.25.0 upgrade, T-05; G-14, the user's answer "keep 0_5, refuse 1_0 choices"): the choices PoB
 * v0.25.0 adds that the server doesn't make.
 *
 * - The 1_0 tree's multiple-choice notables are variant nodes, their options inline, each by its `effectId`
 *   (`pob:Classes/PassiveSpec.lua#PassiveSpecClass:SwitchVariantNode`). A call that would allocate one, by name or on an
 *   add's path, is refused by name and changes nothing: `lua_set_tree`, `update_tree_delta`; a plan's stage that lists one
 *   is a compile defect (`compile_check`). A loaded 1_0 file that holds one on its option is read without error:
 *   `lua_get_tree` reports the choice, and `lua_set_tree` with the nodes it holds keeps it.
 * - U-13 (the PoB2 pin v0.26.0 upgrade, T-15): on PoB v0.26.0's 1_0 tree a node an option reveals carries
 *   `variantRequirement`, and PoB paths to it only while the variant node holds that option
 *   (`pob:Classes/PassiveSpec.lua#PassiveSpecClass:IsNodeVariantVisible`). Such a node is refused by name, with the option
 *   and the variant node, unless the file holds that option; a placeholder whose requirement names no option is refused.
 * - PoB v0.25.0's 0_5 attribute nodes gain Damage, Defences and Cost Efficiency, each unlocked by Pathfinder's
 *   Traveller's Wisdom (46454). `set_tree_state` refuses them by name, and so does the bridge's `set_tree`, naming the
 *   unlocking node; a loaded file whose attribute node holds one keeps it, and `lua_get_tree` and `set_tree_state` report it.
 *
 * Builds are made on the tree each case names (`lua_new_build` makes the pin's latest, 1_0, D-531; the engine session's
 * `new_build` takes a tree version) and files are written to the fixture's own builds folder.
 */
import path from 'path';
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startSessionFixture, writeBuild, type SessionFixture } from '../helpers/engineSession';
import type { EngineKind } from '../../src/engine/session';
import type { PoBLuaApiClient } from '../../src/pobLuaBridge';

const ENGINE_TIMEOUT = 240_000;
const UNSUPPORTED = "the server doesn't support that choice yet (an amendment will design it)";
const IMPLANTED_GEMS = 60287;
const IMPLANTED_REFUSAL =
  'node 60287 (Implanted Gems) is a multiple-choice node whose option is chosen as it is allocated (Bolstering Implants (effect 32952), ' +
  `Motoric Implants (effect 63259), Neurological Implants (effect 37397)): ${UNSUPPORTED}`;
const LESSONS_IN_WAR = 635;
/** Lessons in War's options (PoB v0.26.0's 1_0 tree), and a node each of two of them reveals. */
const REDBLADE = 19007;
const BRINEROT = 20051;
const LESSONS_REFUSAL =
  'node 635 (Lessons in War) is a multiple-choice node whose option is chosen as it is allocated (Redblade (effect 19007), ' +
  `Mutewind (effect 19993), Brinerot (effect 20051)): ${UNSUPPORTED}`;
const DEADLY_CURRENT = 2349; // Brinerot's
const MOLTEN_OFFERING = 15234; // Redblade's
const WARBAND_TRAINING = 2714; // a placeholder: its requirement names Lessons in War and no option
const TRAVELLERS_WISDOM = 46454;

engineDescribe('U-8 (G-14): the choices PoB v0.25.0 adds are refused by name, and a file that holds one keeps it', () => {
  let f: SessionFixture;

  async function run<T>(kind: EngineKind, fn: (client: PoBLuaApiClient) => Promise<T>): Promise<T> {
    const { value } = await f.session.run({ tool: 'test:tree-choices', kind }, (ctx) => fn(ctx.client));
    return value;
  }

  async function newBuild(className: string, ascendancy: string, treeVersion: string): Promise<void> {
    await f.session.run({ tool: 'test:new-build', kind: 'load' }, async (ctx) => {
      await ctx.newBuild({ className, ascendancy, treeVersion });
    });
  }

  /** PoB's path to each unallocated node of `ascendancy` (the node itself first), by id. */
  async function ascendancyPaths(ascendancy: string): Promise<Map<number, number[]>> {
    const found = await run('read', (c) => c.searchNodes({ ascendancy, maxResults: 1000, includeAllocated: false }));
    return new Map(found.nodes.filter((n) => Array.isArray(n.path)).map((n) => [n.id, n.path as number[]]));
  }

  async function tool(name: string, args: Record<string, unknown>): Promise<string> {
    const out = await f.call(name, args);
    expect({ name, isError: out.isError, text: out.isError ? out.text : '' }).toEqual({ name, isError: false, text: '' });
    return out.text;
  }

  /** The active spec's file, as PoB writes it, with its first `<Spec>` changed by `edit`, loaded from the builds folder. */
  async function reload(name: string, edit: (spec: string) => string): Promise<void> {
    const xml = await run('read', (c) => c.exportBuildXml());
    const at = xml.indexOf('<Spec ');
    const end = xml.indexOf('</Spec>', at);
    expect(at).toBeGreaterThan(0);
    writeBuild(path.join(f.builds, name), xml.slice(0, at) + edit(xml.slice(at, end)) + xml.slice(end));
    await tool('lua_load_build', { build_name: name });
  }

  beforeAll(async () => {
    f = await startSessionFixture({ testActions: true });
  }, ENGINE_TIMEOUT);
  afterAll(async () => {
    await f?.close();
  });

  it(
    'on a new 1_0 Mercenary / Gemling Legionnaire, lua_set_tree and update_tree_delta refuse Implanted Gems by name, and compile_check names it as a defect',
    async () => {
      await tool('lua_new_build', { class_name: 'Mercenary', ascendancy: 'Gemling Legionnaire' });
      const before = await run('read', (c) => c.getTree());
      expect(before.treeVersion).toBe('1_0');
      expect(before.variantChoices ?? []).toEqual([]);
      const pathTo = (await ascendancyPaths('Gemling Legionnaire')).get(IMPLANTED_GEMS);
      expect(pathTo).toBeDefined();

      const set = await f.call('lua_set_tree', { nodes: [...before.nodes, ...pathTo!].map(String) });
      expect(set.isError).toBe(true);
      expect(set.text).toContain(`${IMPLANTED_REFUSAL}. Nothing was changed.`);

      const delta = await f.call('update_tree_delta', { add_nodes: [String(IMPLANTED_GEMS)] });
      expect(delta.isError).toBe(true);
      expect(delta.text).toContain(IMPLANTED_REFUSAL);
      expect((await run('read', (c) => c.getTree())).nodes).toEqual(before.nodes);

      const checked = await run('read', (c) =>
        c.compileCheck({
          className: 'Mercenary',
          ascendancy: 'Gemling Legionnaire',
          treeVersion: '1_0',
          stages: [{
            id: '1', nodes: [], ascendancyNodes: pathTo!,
            weaponSets: { set1: [], set2: [] }, attributeChoices: [], jewels: [], items: [], groups: [],
            main: { group: 1, activeSkill: 1 }, config: [], customMods: [],
          }],
        }, { timeoutMs: 120_000 }),
      );
      expect(checked.defects).toContain(`stage 1: ${IMPLANTED_REFUSAL}`);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "on a new 1_0 Duelist / Master at Arms, a node an option of Lessons in War reveals is refused until the file holds that option (PoB v0.26.0's variantRequirement), naming the node, the option and Lessons in War, and compile_check names it as a defect; a placeholder is refused; nothing changes",
    async () => {
      await tool('lua_new_build', { class_name: 'Duelist', ascendancy: 'Master at Arms' });
      const before = await run('read', (c) => c.getTree());
      expect(before.treeVersion).toBe('1_0');

      // PoB v0.26.0 paths to such a node only while Lessons in War holds its option, so none is reachable on a new build.
      const paths = await ascendancyPaths('Master at Arms');
      for (const id of [DEADLY_CURRENT, MOLTEN_OFFERING, WARBAND_TRAINING]) expect(paths.has(id)).toBe(false);
      const toLessons = paths.get(LESSONS_IN_WAR);
      expect(toLessons).toBeDefined();

      const deadly = await f.call('update_tree_delta', { add_nodes: [String(DEADLY_CURRENT)] });
      expect(deadly.isError).toBe(true);
      expect(deadly.text).toContain(
        `node ${DEADLY_CURRENT} (Deadly Current) is reached only through node 635 (Lessons in War) on its Brinerot option (effect ${BRINEROT}), and ${LESSONS_REFUSAL}. Nothing was changed.`,
      );
      const placeholder = await f.call('update_tree_delta', { add_nodes: [String(WARBAND_TRAINING)] });
      expect(placeholder.isError).toBe(true);
      expect(placeholder.text).toContain(
        `node ${WARBAND_TRAINING} (Warband: Training) is a placeholder PoB never allocates: it stands for the passives an option of node 635 (Lessons in War) reveals. Nothing was changed.`,
      );
      // lua_set_tree too: PoB's import would infer Lessons in War's option from Deadly Current (RestoreVariantsFromAllocations).
      const set = await f.call('lua_set_tree', { nodes: [...before.nodes, ...toLessons!, DEADLY_CURRENT].map(String) });
      expect(set.isError).toBe(true);
      expect(set.text).toContain(LESSONS_REFUSAL);
      expect(set.text).toContain(`node ${DEADLY_CURRENT} (Deadly Current) is reached only through node 635 (Lessons in War) on its Brinerot option`);
      expect((await run('read', (c) => c.getTree())).nodes).toEqual(before.nodes);
      // And compile_check, since a plan can't name an option.
      const checked = await run('read', (c) =>
        c.compileCheck({
          className: 'Duelist',
          ascendancy: 'Master at Arms',
          treeVersion: '1_0',
          stages: [{
            id: '1', nodes: [], ascendancyNodes: [...toLessons!, DEADLY_CURRENT],
            weaponSets: { set1: [], set2: [] }, attributeChoices: [], jewels: [], items: [], groups: [],
            main: { group: 1, activeSkill: 1 }, config: [], customMods: [],
          }],
        }, { timeoutMs: 120_000 }),
      );
      expect(checked.defects).toContain(`stage 1: ${LESSONS_REFUSAL}`);
      expect(checked.defects).toContain(
        `stage 1: node ${DEADLY_CURRENT} (Deadly Current) is reached only through node 635 (Lessons in War) on its Brinerot option (effect ${BRINEROT}), and ${LESSONS_REFUSAL}`,
      );

      // A file holding Lessons in War on Brinerot: Brinerot's node is added along PoB's own path; Redblade's is refused.
      await reload('u13-lessons.xml', (spec) =>
        spec
          .replace(/ nodes="([^"]*)"/, (_m, list: string) => ` nodes="${[...list.split(',').filter(Boolean), ...toLessons!].join(',')}"`)
          .replace(/<Overrides\s*\/>|<Overrides>/, (m) => `<Overrides><VariantOverride nodeId="${LESSONS_IN_WAR}" effectId="${BRINEROT}"/>${m.endsWith('/>') ? '</Overrides>' : ''}`),
      );
      const held = await run('read', (c) => c.getTree());
      expect(held.variantChoices).toEqual([{ node: LESSONS_IN_WAR, name: 'Lessons in War', effectId: BRINEROT, option: 'Brinerot' }]);
      const added = await f.call('update_tree_delta', { add_nodes: [String(DEADLY_CURRENT)] });
      expect({ isError: added.isError, text: added.isError ? added.text : '' }).toEqual({ isError: false, text: '' });
      const after = await run('read', (c) => c.getTree());
      expect(after.nodes).toContain(DEADLY_CURRENT);
      expect(after.variantChoices).toEqual(held.variantChoices);

      const molten = await f.call('update_tree_delta', { add_nodes: [String(MOLTEN_OFFERING)] });
      expect(molten.isError).toBe(true);
      expect(molten.text).toContain(
        `node ${MOLTEN_OFFERING} (Molten Offering) is reached only through node 635 (Lessons in War) on its Redblade option (effect ${REDBLADE}), and node 635 (Lessons in War) holds its Brinerot option (effect ${BRINEROT}); changing it: ${UNSUPPORTED}. Nothing was changed.`,
      );
      expect((await run('read', (c) => c.getTree())).nodes).toEqual(after.nodes);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "a 1_0 file holding Implanted Gems on Motoric Implants loads without error: lua_get_tree reports the choice, and lua_set_tree with its nodes keeps it",
    async () => {
      await tool('lua_new_build', { class_name: 'Mercenary', ascendancy: 'Gemling Legionnaire' });
      const pathTo = (await ascendancyPaths('Gemling Legionnaire')).get(IMPLANTED_GEMS)!;
      await reload('u8-variant.xml', (spec) =>
        spec
          .replace(/ nodes="([^"]*)"/, (_m, list: string) => ` nodes="${[...list.split(',').filter(Boolean), ...pathTo].join(',')}"`)
          .replace(/<Overrides\s*\/>|<Overrides>/, (m) => `<Overrides><VariantOverride nodeId="${IMPLANTED_GEMS}" effectId="63259"/>${m.endsWith('/>') ? '</Overrides>' : ''}`),
      );
      const tree = await run('read', (c) => c.getTree());
      expect(tree.nodes).toContain(IMPLANTED_GEMS);
      expect(tree.variantChoices).toEqual([{ node: IMPLANTED_GEMS, name: 'Implanted Gems', effectId: 63259, option: 'Motoric Implants' }]);
      const text = await tool('lua_get_tree', {});
      expect(text).toContain("Multiple-choice nodes, whose option the server doesn't choose (1, kept as they are): Implanted Gems [60287]: Motoric Implants (effect 63259)");

      await tool('lua_set_tree', { nodes: tree.nodes.map(String) });
      const after = await run('read', (c) => c.getTree());
      expect(after.nodes).toEqual(tree.nodes);
      expect(after.variantChoices).toEqual(tree.variantChoices);
      const xml = await run('read', (c) => c.exportBuildXml());
      expect(xml).toMatch(/<VariantOverride (?=[^>]*nodeId="60287")(?=[^>]*effectId="63259")[^>]*\/>/);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "on 0_5, an attribute node on Damage (Traveller's Wisdom allocated) is kept and reported; set_tree_state and the bridge's set_tree refuse Damage by name",
    async () => {
      await newBuild('Ranger', 'Pathfinder', '0_5');
      const toWisdom = (await ascendancyPaths('Pathfinder')).get(TRAVELLERS_WISDOM);
      expect(toWisdom).toBeDefined();
      const attributes = await run('read', (c) => c.searchNodes({ keyword: 'to any attribute', maxResults: 1000, includeAllocated: false }));
      const nearest = attributes.nodes
        .filter((n) => n.name === 'Attribute' && Array.isArray(n.path) && n.ascendancyName === undefined)
        .sort((a, b) => (a.pathDist ?? 99) - (b.pathDist ?? 99) || a.id - b.id)[0];
      expect(nearest).toBeDefined();
      const attribute = nearest.id;
      const start = await run('read', (c) => c.getTree());
      await tool('lua_set_tree', { nodes: [...new Set([...start.nodes, ...toWisdom!, ...(nearest.path as number[])])].map(String) });
      await reload('u8-damage.xml', (spec) =>
        spec.replace(/<AttributeOverride([^>]*?)\s*\/>/, `<AttributeOverride$1><other id="${attribute}" dn="Damage"/></AttributeOverride>`),
      );
      const tree = await run('read', (c) => c.getTree());
      expect(tree.treeVersion).toBe('0_5');
      expect(tree.nodes).toEqual(expect.arrayContaining([TRAVELLERS_WISDOM, attribute]));
      expect(tree.otherAttributeChoices).toEqual([{ node: attribute, option: 'Damage' }]);
      expect(await tool('lua_get_tree', {})).toContain(`Attribute nodes on an option the server doesn't choose (1, kept as they are): ${attribute} Damage`);

      const refused = await f.call('set_tree_state', { attribute_choices: { [String(attribute)]: 'damage' } });
      expect(refused.isError).toBe(true);
      expect(refused.text).toContain(
        `node ${attribute}: Damage is an attribute option PoB v0.25.0 adds (unlocked by Traveller's Wisdom), not one of the three attributes: ${UNSUPPORTED}`,
      );
      // The bridge refuses it too, by the node's own option and the node that unlocks it.
      const bridge = await run('mutate', (c) =>
        c
          .setTree({ classId: tree.classId, ascendClassId: tree.ascendClassId, secondaryAscendClassId: tree.secondaryAscendClassId, nodes: tree.nodes, treeVersion: '0_5', attributeChoices: { [String(attribute)]: 'Defences' as never } })
          .then(() => 'accepted', (e: Error) => e.message),
      );
      expect(bridge).toContain(`its Defences option (PoB v0.25.0's, unlocked by ${TRAVELLERS_WISDOM} (Traveller's Wisdom)) is not one of the three attributes: ${UNSUPPORTED}`);

      // A call that changes the tags only keeps the choice, and reports it.
      const kept = await tool('set_tree_state', { weapon_set_nodes: {} });
      expect(kept).toContain(`Attribute nodes on an option the server doesn't choose (1, kept as they are): ${attribute} Damage`);
      const xml = await run('read', (c) => c.exportBuildXml());
      expect(xml).toMatch(new RegExp(`<other (?=[^>]*id="${attribute}")(?=[^>]*dn="Damage")[^>]*/>`));
    },
    ENGINE_TIMEOUT,
  );
});
