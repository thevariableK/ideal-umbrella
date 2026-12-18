/**
 * Engine ops: items, gems, skills (WU-11) on the golden build: AC-E35, AC-E36, AC-E37, AC-E39, AC-E40 and
 * AC-E41, engine-required and in process.
 *
 * The real server runs in process (`startSessionFixture`: real `Client`, router, handlers, session,
 * bridge and luajit) over a private builds folder holding the golden build. Tool outputs are read
 * through MCP; engine replies through the session's bridge client (`session.run`); independent checks
 * are TestOps queries (`skills.groups`, `skills.support_pool`, `skills.support_delta`, `skills.calc_env_probe`,
 * `item.slot_active`, `item.count`, `build.class_names`) against PoB's own state and functions.
 */
import fs from 'fs';
import path from 'path';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, jest } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { canonicalExport, startSessionFixture, type SessionFixture } from '../helpers/engineSession';
import type { EngineKind } from '../../src/engine/session';
import { PoBLuaApiClient } from '../../src/pobLuaBridge';
import type { SupportCandidatesResult, TestOpName } from '../../src/engine/schemas';
import { testOp } from '../helpers/testOps';

/** TestOps' `skills.groups` reply. */
interface GroupsState {
  mainSocketGroup: number;
  groups: Array<{ gemCount: number; displaySkillCount?: number; enabled: boolean; gems: Array<{ id?: string; name?: string }> }>;
}

const ENGINE_TIMEOUT = 240_000;
const RUBY_RING = fs.readFileSync(path.resolve(__dirname, '..', 'fixtures', 'items', 'ruby-ring.txt'), 'utf8');

/** `Key: value` lines of a tool's text, as a map (the last occurrence wins). */
function statLines(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split('\n')) {
    const m = /^(\w+): (.+)$/.exec(line);
    if (m) out.set(m[1], m[2]);
  }
  return out;
}

/** The `<Slot>` start tag for `name` inside the export's ItemSet. */
function exportSlot(xml: string, name: string): string {
  const tags = [...xml.matchAll(/<Slot\b[^>]*>/g)].map((m) => m[0]).filter((t) => t.includes(`name="${name}"`));
  expect(tags).toHaveLength(1);
  return tags[0];
}

engineDescribe('engine ops: items, gems, skills on the golden build (WU-11)', () => {
  let f: SessionFixture;

  async function run<T>(kind: EngineKind, fn: (client: PoBLuaApiClient) => Promise<T>): Promise<T> {
    const { value } = await f.session.run({ tool: 'test:engine-items-skills', kind }, (ctx) => fn(ctx.client));
    return value;
  }

  async function query<T>(op: TestOpName, name: string, args: Record<string, unknown> = {}): Promise<T> {
    return run('read', (client) => testOp<T>(client, op, name, args));
  }

  /** PoB's socket groups (TestOps `skills.groups`). */
  const groups = () => query<GroupsState>('skills', 'groups');
  /** The number of gems in group `index` (1-based). */
  const gemCount = async (index: number) => (await groups()).groups[index - 1].gemCount;
  /** The last gem of group `index` (1-based). */
  const lastGemOf = async (index: number) => {
    const gems = (await groups()).groups[index - 1].gems;
    return gems[gems.length - 1];
  };
  const mainGroup = async () => (await groups()).mainSocketGroup;
  /**
   * The Lua cross-check of a group's candidate pool (TestOps `skills.support_pool`): every non-legacy support gem that
   * `calcLib.canGrantedEffectSupportActiveSkill` accepts for one of the group's active skills (`displaySkillList`),
   * minus the supports already in the group. Sorted names. `asMain`: PoB builds a group's displaySkillList only when
   * it is the main group or enabled with its slot in the active weapon set (CalcSetup), so a group outside that set is
   * read as the main one.
   */
  const calcLibPool = (group: number, asMain = false) => query<string[]>('skills', 'support_pool', { group, asMain });

  async function candidates(groupIndex: number): Promise<SupportCandidatesResult> {
    return run('read', async (client) => (await client.request('list_support_candidates', { groupIndex })).result);
  }

  beforeAll(async () => {
    f = await startSessionFixture({ testActions: true });
  }, ENGINE_TIMEOUT);

  beforeEach(async () => {
    const load = await f.call('lua_load_build', { build_name: 'grenadator.xml' });
    expect(load.isError).toBe(false);
  }, ENGINE_TIMEOUT);

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await f?.close();
  });

  it(
    'AC-E35: add_item with the ruby ring into Ring 1 changes at least one lua_get_stats stat; add_multiple_items with two items reports both added',
    async () => {
      const before = statLines((await f.call('lua_get_stats')).text);
      expect(before.size).toBeGreaterThan(5);

      const added = await f.call('add_item', { item_text: RUBY_RING, slot_name: 'Ring 1' });
      expect(added.isError).toBe(false);
      expect(added.text).toContain('Ruby Ring');
      expect(added.text).toContain('→ Ring 1');

      const after = statLines((await f.call('lua_get_stats')).text);
      const changed = [...before.keys()].filter((k) => after.get(k) !== before.get(k));
      expect(changed.length).toBeGreaterThanOrEqual(1);

      // The engine has the ring in Ring 1 (its own item list, not the tool's text).
      const ring1 = (await run('read', (c) => c.getItems())).find((i) => i.slot === 'Ring 1');
      expect(ring1?.baseName).toBe('Ruby Ring');

      // Two items in one call: both reported, and both equipped where asked.
      const multi = await f.call('add_multiple_items', {
        items: [
          { item_text: RUBY_RING, slot_name: 'Ring 1' },
          { item_text: RUBY_RING, slot_name: 'Ring 2' },
        ],
      });
      expect(multi.isError).toBe(false);
      expect(multi.text).toContain('Added 2 items');
      expect(multi.text).toContain('→ Ring 1');
      expect(multi.text).toContain('→ Ring 2');
      const items = await run('read', (c) => c.getItems());
      const ringIds = ['Ring 1', 'Ring 2'].map((slot) => items.find((i) => i.slot === slot));
      expect(ringIds.map((i) => i?.baseName)).toEqual(['Ruby Ring', 'Ruby Ring']);
      expect(ringIds[0]?.id).not.toBe(ringIds[1]?.id);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-E36: add_gem "Brutality" is an error listing a suggestion that starts with Brutality; a known gem name is added and get_skill_setup shows it',
    async () => {
      const groupBefore = await gemCount(1);

      const unknown = await f.call('add_gem', { group_index: 1, gem_name: 'Brutality' });
      expect(unknown.isError).toBe(true);
      const suggested = /Did you mean: (.+)$/m.exec(unknown.text);
      expect(suggested).not.toBeNull();
      const names = suggested![1].split(', ');
      expect(names.length).toBeGreaterThanOrEqual(1);
      expect(names.length).toBeLessThanOrEqual(5);
      expect(names.some((n) => n.startsWith('Brutality'))).toBe(true);
      // Rejected means not added.
      expect(await gemCount(1)).toBe(groupBefore);

      // A suggested name is a real gem: it is added, and the engine resolved it to PoB's gem data.
      const known = names.find((n) => n.startsWith('Brutality'))!;
      const added = await f.call('add_gem', { group_index: 1, gem_name: known });
      expect(added.isError).toBe(false);
      const setup = await f.call('get_skill_setup', { main_only: false });
      expect(setup.isError).toBe(false);
      const group1 = setup.text.split('**Group ').find((s) => /^1( \(MAIN\))?\*\*/.test(s))!;
      expect(group1).toContain(known);
      const resolved = (await lastGemOf(1)).name;
      expect(resolved).toBe(known);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "U-10 (T-09): get_skill_setup and analyze_skills show PoB v0.24.0's default attack of the golden build's crossbow, marked as a default attack, not a socketed gem",
    async () => {
      const line = 'Default attack: added by PoB for the weapon in Weapon 1, not a socketed gem';
      const setup = await f.call('get_skill_setup', { main_only: false });
      expect(setup.isError).toBe(false);
      const marked = setup.text.split('**Group ').filter((s) => s.includes('Default attack:'));
      expect(marked.length).toBeGreaterThanOrEqual(1);
      for (const group of marked) expect(group).toContain(line);
      expect(marked.some((group) => /Active Skills: .*Crossbow Shot/.test(group))).toBe(true);
      const analysis = await f.call('analyze_skills', {});
      expect(analysis.isError).toBe(false);
      const analysed = analysis.text.split('## Group ').filter((s) => s.includes('Default attack:'));
      expect(analysed.length).toBe(marked.length);
      for (const group of analysed) expect(group).toContain(line);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-E37: toggle_flask\'s slot enum is Flask 1-2 / Charm 1-3; toggling Charm 1 on sets get_items active (slot.active) and the export\'s ItemSet Slot active="true"; off reverts both',
    async () => {
      const tools = await f.server.client.listTools();
      const toggle = tools.tools.find((t) => t.name === 'toggle_flask')!;
      const props = toggle.inputSchema.properties as Record<string, { enum?: string[] }>;
      expect(props.slot.enum).toEqual(['Flask 1', 'Flask 2', 'Charm 1', 'Charm 2', 'Charm 3']);

      const charm = () => query<{ slot: boolean; set: boolean }>('item', 'slot_active', { slot: 'Charm 1' });
      const slotActive = async () => (await charm()).slot;
      const reported = async () => (await run('read', (c) => c.getItems())).find((i) => i.slot === 'Charm 1')?.active;
      const exported = async () => exportSlot(await run('read', (c) => c.exportBuildXml()), 'Charm 1');

      // The golden build loads every charm inactive.
      expect(await slotActive()).toBe(false);
      expect(await reported()).toBe(false);
      expect(await exported()).not.toContain('active="true"');

      // get_items reads slot.active, not the item set's flag: with the two made to differ, it follows
      // the slot control's flag both ways.
      const setActive = async () => (await charm()).set;
      await query('item', 'set_slot_active', { slot: 'Charm 1', slotActive: true });
      expect(await setActive()).toBe(false);
      expect(await reported()).toBe(true);
      await query('item', 'set_slot_active', { slot: 'Charm 1', slotActive: false, setActive: true });
      expect(await slotActive()).toBe(false);
      expect(await reported()).toBe(false);
      await query('item', 'set_slot_active', { slot: 'Charm 1', setActive: false });

      const on = await f.call('toggle_flask', { slot: 'Charm 1', active: true });
      expect(on.isError).toBe(false);
      expect(on.text).toContain('Charm 1 activated');
      expect(await slotActive()).toBe(true);
      expect(await reported()).toBe(true);
      expect(await exported()).toContain('active="true"');

      const off = await f.call('toggle_flask', { slot: 'Charm 1', active: false });
      expect(off.isError).toBe(false);
      expect(await slotActive()).toBe(false);
      expect(await reported()).toBe(false);
      expect(await exported()).not.toContain('active="true"');
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-E39 (i, ii) and analyze_skills: on the main socket group, suggest_supports measures exactly the list_support_candidates pool (= the calcLib.canGrantedEffectSupportActiveSkill set) and orders by delta, ties by name; analyze_skills lists the same set',
    async () => {
      const main = await mainGroup();
      expect(main).toBe(11);

      // (i) list_support_candidates = PoB's own check, run independently in Lua.
      const pool = await candidates(main);
      const poolNames = pool.candidates.map((c) => c.name).sort();
      expect(poolNames.length).toBeGreaterThan(20);
      expect(poolNames).toEqual(await calcLibPool(main));

      // suggest_supports, with every bridge request recorded on the real client.
      const calls: Array<{ action: string; params: unknown; reply: any }> = [];
      const original = PoBLuaApiClient.prototype.request;
      jest.spyOn(PoBLuaApiClient.prototype, 'request').mockImplementation(async function (this: PoBLuaApiClient, ...args: any[]) {
        const reply = await (original as any).apply(this, args);
        calls.push({ action: args[0], params: args[1], reply });
        return reply;
      } as any);
      const suggested = await f.call('suggest_supports', { group_index: main, count: 20 });
      jest.restoreAllMocks();
      expect(suggested.isError).toBe(false);

      const measuredCalls = calls.filter((c) => c.action === 'list_support_candidates');
      expect(measuredCalls).toHaveLength(1);
      expect(measuredCalls[0].params).toEqual({ groupIndex: main, measure: true });
      const measured = measuredCalls[0].reply.result as SupportCandidatesResult;
      // The pool suggest_supports measured is exactly list_support_candidates' set.
      expect(measured.candidates.map((c) => c.name).sort()).toEqual(poolNames);
      expect(suggested.text).toContain(`Candidate pool: ${poolNames.length} support gems`);
      expect(measured.measured?.groupIndex).toBe(main);
      for (const c of measured.candidates) expect(typeof c.delta).toBe('number');

      // (ii) Results ordered by measured delta descending, ties by name.
      const expected = [...measured.candidates]
        .sort((a, b) => (b.delta! - a.delta!) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
        .slice(0, 20)
        .map((c) => c.name);
      const listed = [...suggested.text.matchAll(/^\d+\. \*\*(.+?)\*\* — /gm)].map((m) => m[1]);
      expect(listed).toEqual(expected);
      const deltas = listed.map((n) => measured.candidates.find((c) => c.name === n)!.delta!);
      for (let i = 1; i < deltas.length; i++) expect(deltas[i]).toBeLessThanOrEqual(deltas[i - 1]);

      // analyze_skills lists, for the main group, the same candidate set.
      const analysis = await f.call('analyze_skills');
      expect(analysis.isError).toBe(false);
      const section = analysis.text.split('## Group ').find((s) => s.startsWith(`${main}:`))!;
      expect(section).toContain('[MAIN]');
      const listLine = /Compatible supports not in this group \((\d+), PoB's own check\):\n\s+(.+)/.exec(section);
      expect(listLine).not.toBeNull();
      expect(Number(listLine![1])).toBe(poolNames.length);
      expect(listLine![2].split('; ').sort()).toEqual(poolNames);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-E39 (iii): suggest_supports on a group that is not the main one measures on that group (a Lua hook records the main socket group whenever a candidate is being calculated) and leaves the build unchanged',
    async () => {
      const main = await mainGroup();
      const target = 3;
      expect(target).not.toBe(main);
      const before = await run('read', (c) => c.getStats(['CombinedDPS', 'Life']));
      const lengthBefore = await gemCount(target);

      // Every CALCULATOR-mode environment PoB builds during the call records the main socket group and
      // whether the target group holds an extra gem (a candidate under measurement).
      await query('skills', 'calc_env_probe', { action: 'start', group: target });
      let suggested: Awaited<ReturnType<SessionFixture['call']>>;
      try {
        suggested = await f.call('suggest_supports', { group_index: target, count: 5 });
      } finally {
        await query('skills', 'calc_env_probe', { action: 'stop' });
      }
      expect(suggested.isError).toBe(false);
      expect(suggested.text).toContain(`Measured on group ${target} as the main skill`);

      const seen = await query<Array<{ main: number; len: number }>>('skills', 'calc_env_probe', { action: 'read' });
      const measuring = seen.filter((s) => s.len > lengthBefore);
      const pool = await candidates(target);
      expect(measuring.length).toBeGreaterThanOrEqual(pool.candidates.length);
      expect(new Set(measuring.map((s) => s.main))).toEqual(new Set([target]));

      // The top delta matches an independent full recalculation on the target group as main skill.
      const top = /^1\. \*\*(.+?)\*\* — ([+-][\d,.]+) /m.exec(suggested.text)!;
      expect(top).not.toBeNull();
      const reportedDelta = Number(top[2].replace(/,/g, ''));
      const independent = await query<number>('skills', 'support_delta', { group: target, gem: top[1] });
      expect(Math.abs(reportedDelta - independent)).toBeLessThanOrEqual(Math.max(0.1, Math.abs(independent) * 0.001));

      // The build is as it was: main group, gem lists and stats.
      expect(await mainGroup()).toBe(main);
      expect(await gemCount(target)).toBe(lengthBefore);
      expect(await run('read', (c) => c.getStats(['CombinedDPS', 'Life']))).toEqual(before);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-E39 on a group outside PoB\'s calc set (disabled): list_support_candidates and analyze_skills see its active skills and pool; suggest_supports measures on it; the build is left as it was',
    async () => {
      const main = await mainGroup();
      const target = 3;
      expect(target).not.toBe(main);
      const poolEnabled = (await candidates(target)).candidates.map((c) => c.name).sort();
      expect(poolEnabled.length).toBeGreaterThan(0);

      await run('mutate', (c) => c.request('set_socket_group_enabled', { groupIndex: target, enabled: false }));
      // PoB itself leaves a disabled, non-main group's skill list empty.
      expect((await groups()).groups[target - 1].displaySkillCount).toBe(0);
      const before = await canonicalExport(f.session);

      // list_support_candidates: the group's active skill, the calcLib pool built with the group as
      // the main skill (the same pool as when it is enabled), and every socketed support supports it.
      const pool = await candidates(target);
      expect(pool.activeSkills).toEqual(['Flash Grenade']);
      const poolNames = pool.candidates.map((c) => c.name).sort();
      expect(poolNames).toEqual(await calcLibPool(target, true));
      expect(poolNames).toEqual(poolEnabled);
      expect(pool.socketed.length).toBeGreaterThan(0);
      for (const s of pool.socketed) expect(s.supportsActive).toBe(true);

      // analyze_skills: no "No active skill" issue, no support flagged, the candidate count.
      const analysis = await f.call('analyze_skills');
      expect(analysis.isError).toBe(false);
      const section = analysis.text.split('## Group ').find((s) => s.startsWith(`${target}:`))!;
      expect(section).toContain('[DISABLED]');
      expect(section).toContain('Active skills: Flash Grenade');
      expect(section).not.toContain('No active skill');
      expect(section).not.toContain("can't support");
      expect(section).toContain(`Compatible supports not in this group: ${poolNames.length} `);

      // suggest_supports measures the pool on the group.
      const suggested = await f.call('suggest_supports', { group_index: target, count: 5 });
      expect(suggested.isError).toBe(false);
      expect(suggested.text).not.toContain('has no active skill');
      expect(suggested.text).toContain(`Candidate pool: ${poolNames.length} support gems`);
      expect(suggested.text).toContain(`Measured on group ${target} as the main skill`);

      // Nothing changed: still disabled, main group as it was, and the same build.
      expect((await groups()).groups[target - 1].enabled).toBe(false);
      expect(await mainGroup()).toBe(main);
      expect(await canonicalExport(f.session)).toBe(before);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'FR-E6 / C-3: setup_skill_with_gems with a rejected support name and add_multiple_items with an unknown or unfitting slot fail before changing anything (engine build and session revision unchanged)',
    async () => {
      const before = await canonicalExport(f.session);
      const revision = f.session.revision;
      const groupCount = async () => (await groups()).groups.length;
      const groupsBefore = await groupCount();

      const setup = await f.call('setup_skill_with_gems', { active_gem: 'Fireball', support_gems: ['Brutality'] });
      expect(setup.isError).toBe(true);
      expect(setup.text).toContain('unknown gem "Brutality"');
      expect(await groupCount()).toBe(groupsBefore);
      expect(f.session.revision).toBe(revision);
      expect(await canonicalExport(f.session)).toBe(before);

      const itemCount = () => query<number>('item', 'count');
      const itemsBefore = await itemCount();
      for (const [slot, message] of [
        ['Ring 9', 'unknown item slot: Ring 9'],
        ['Helmet', 'cannot be equipped in Helmet'],
      ]) {
        const multi = await f.call('add_multiple_items', {
          items: [
            { item_text: RUBY_RING, slot_name: 'Ring 1' },
            { item_text: RUBY_RING, slot_name: slot },
          ],
        });
        expect(multi.isError).toBe(true);
        expect(multi.text).toContain(message);
        expect(multi.text).toContain('item 2 of 2');
        expect(await itemCount()).toBe(itemsBefore);
        expect(f.session.revision).toBe(revision);
        expect(await canonicalExport(f.session)).toBe(before);
      }

      // The same calls with good names and slots still work.
      const ok = await f.call('setup_skill_with_gems', { active_gem: 'Fireball', support_gems: ['Brutality I'] });
      expect(ok.isError).toBe(false);
      expect(await groupCount()).toBe(groupsBefore + 1);
      expect(f.session.revision).toBe(revision + 1);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'add_gem resolves names PoB gives several gems the same way in every engine process: base-type name first, then the regular gem; a name still ambiguous is rejected with gem ids, and an id picks the gem',
    async () => {
      const lastGem = () =>
        lastGemOf(1).then((g) => g.id);
      // [input, the gem id it must pick, how add_gem names it]
      const cases: Array<[string, string, string]> = [
        ['Unleash', 'Metadata/Items/Gems/SkillGemUnleash', 'Added Unleash (L'],
        ['unleash', 'Metadata/Items/Gems/SkillGemUnleash', 'Added Unleash (L'],
        ['Unleash Support', 'Metadata/Items/Gems/SkillGemUnleashSupport', 'Added Unleash (support) (L'],
        ['Lightning Bolt', 'Metadata/Items/Gems/SkillGemLightningBolt', 'Added Lightning Bolt (L'],
        ['lightning bolt', 'Metadata/Items/Gems/SkillGemLightningBolt', 'Added Lightning Bolt (L'],
      ];
      for (const [name, id, shown] of cases) {
        const added = await f.call('add_gem', { group_index: 1, gem_name: name });
        expect(added.isError).toBe(false);
        expect(added.text).toContain(shown);
        expect(await lastGem()).toBe(id);
      }

      const groupBefore = await gemCount(1);
      const ambiguous = await f.call('add_gem', { group_index: 1, gem_name: 'Mace Strike' });
      expect(ambiguous.isError).toBe(true);
      expect(ambiguous.text).toContain('ambiguous gem name "Mace Strike"');
      const ids = [...ambiguous.text.matchAll(/(Metadata\/Items\/Gems\/\S+)/g)].map((m) => m[1]);
      expect(ids).toEqual([
        'Metadata/Items/Gems/SkillGemPlayerDefault1HMace',
        'Metadata/Items/Gems/SkillGemPlayerDefault2HMace',
        'Metadata/Items/Gems/SkillGemPlayerDefaultMaceMace',
      ]);
      expect(await gemCount(1)).toBe(groupBefore);

      const byId = await f.call('add_gem', { group_index: 1, gem_name: ids[1] });
      expect(byId.isError).toBe(false);
      expect(await lastGem()).toBe(ids[1]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-E40: lua_new_build {class_name:"Monk", ascendancy:"Invoker"} -> lua_get_build_info shows Monk / Invoker',
    async () => {
      const created = await f.call('lua_new_build', { class_name: 'Monk', ascendancy: 'Invoker' });
      expect(created.isError).toBe(false);
      expect(created.text).toContain('Monk / Invoker');

      const info = await f.call('lua_get_build_info');
      expect(info.isError).toBe(false);
      expect(info.text).toContain('Class: Monk');
      expect(info.text).toContain('Ascendancy: Invoker');
      // PoB's own spec agrees.
      expect(await query<string[]>('build', 'class_names')).toEqual([
        'Monk',
        'Invoker',
      ]);

      // A name the class doesn't have is an error and leaves the engine's build alone.
      const wrong = await f.call('lua_new_build', { class_name: 'Monk', ascendancy: 'Deadeye' });
      expect(wrong.isError).toBe(true);
      expect(wrong.text).toContain('Invoker');
      expect(await query<string[]>('build', 'class_names')).toEqual([
        'Monk',
        'Invoker',
      ]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'U-5 (the v0.26.0 upgrade, D-3): add_gem settles "Parry", a name PoB holds four times, by the equipped weapons: refused with the reason when none gets one, SkillGemParry with a buckler',
    async () => {
      // PoB v0.26.0 holds "Parry" four times. The equipped weapons settle the name when they get exactly one of
      // them from PoB (`pob:Modules/ItemTools.lua#"function itemLib.getDefaultSkills"`). The build's weapons are
      // crossbows (AC-E40's new build keeps the items): no hand gets a Parry, and the name is refused with the reason.
      // A buckler on weapon set 2, beside a one-hand mace, gets SkillGemParry, the one Parry of either set.
      const setup = await f.call('setup_skill_with_gems', { active_gem: 'Fireball', support_gems: [] });
      expect(setup.isError).toBe(false);
      const group = (await groups()).groups.length;
      const parry = await f.call('add_gem', { group_index: group, gem_name: 'Parry' });
      expect(parry.isError).toBe(true);
      expect(parry.text).toContain('ambiguous gem name "Parry"');
      expect(parry.text).toContain('get none of them from PoB');
      const club = await f.call('add_item', { item_text: 'Rarity: Normal\nWooden Club', slot_name: 'Weapon 1 Swap' });
      expect(club.isError).toBe(false);
      const buckler = await f.call('add_item', { item_text: 'Rarity: Normal\nLeather Buckler', slot_name: 'Weapon 2 Swap' });
      expect(buckler.isError).toBe(false);
      const settled = await f.call('add_gem', { group_index: group, gem_name: 'Parry' });
      expect(settled.isError).toBe(false);
      expect((await lastGemOf(group)).id).toBe('Metadata/Items/Gems/SkillGemParry');
    },
    ENGINE_TIMEOUT,
  );

  it(
    "U-7 (the v0.26.0 upgrade, D-2): add_item takes the Prospero's Coin slots; a coin counts only by PoB's rule, and the reply says so",
    async () => {
      // A Prospero's Coin slot takes a coin alone (PoB's IsItemValidForSlot). Without "You can equip up to 2 Prospero's
      // Coins" PoB holds the coin but leaves it out of its calculation; the add is PoB's, the reply says why.
      const ring = await f.call('add_item', { item_text: RUBY_RING, slot_name: "Prospero's Coin 1" });
      expect(ring.isError).toBe(true);
      expect(ring.text).toContain("cannot be equipped in Prospero's Coin 1: only a Prospero's Coin fits it");
      const coin = await f.call('add_item', { item_text: "Rarity: Normal\nProspero's Coin", slot_name: "Prospero's Coin 1" });
      expect(coin.isError).toBe(false);
      expect(coin.text).toContain("→ Prospero's Coin 1");
      expect(coin.text).toContain("PoB holds the item but hides the slot and leaves the item out of its calculation");
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-E41: lua_get_stats shows EvadeChance and DeflectChance lines on the golden build',
    async () => {
      const stats = await f.call('lua_get_stats');
      expect(stats.isError).toBe(false);
      const engine = await run('read', (c) => c.getStats(['EvadeChance', 'DeflectChance']));
      expect(stats.text).toMatch(new RegExp(`^EvadeChance: ${engine.EvadeChance}$`, 'm'));
      expect(stats.text).toMatch(new RegExp(`^DeflectChance: ${engine.DeflectChance}$`, 'm'));
      expect(stats.text).not.toContain('EvasionChance');

      const defense = await f.call('lua_get_stats', { category: 'defense' });
      expect(defense.isError).toBe(false);
      expect(defense.text).toMatch(/^EvadeChance: /m);
      expect(defense.text).toMatch(/^DeflectChance: /m);
    },
    ENGINE_TIMEOUT,
  );
});
