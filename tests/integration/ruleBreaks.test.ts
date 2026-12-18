/**
 * What the game won't allow in a loaded build (D-383), engine-required: `get_rule_breaks` and the advice
 * tools that judge through it (`validate_build`, `get_build_issues`).
 *
 * - D-383: a node whose unlock constraint is unmet. PoB unlocks such a node only while every node its
 *   constraint names is allocated (vendor `pob:Classes/PassiveSpec.lua#PassiveSpecClass:BuildNodePathsToRootNodes>"if node.unlockConstraint"`[:1542-1545]); 197 of the pin's 200 constraints
 *   name the Oracle's The Unseen Path (5571). PoB's tree view refuses them, but a node list (a saved file, an
 *   import, `set_tree`) allocates them anyway.
 *
 * - D-384: a gem PoB marks legacy (its granted effect's `legacy`, which PoB's gem selector hides unless "Show
 *   legacy gems" is ticked; not PoB's `Tier = 0`) and a unique PoB marks no longer obtainable (its item
 *   database's own rule: source "No longer obtainable", or a Race Events league). The lookups leave them out and
 *   say so, the editing tools add them with a warning, as PoB allows them, and the advice tools judge them.
 *
 * - PG-129 (the v0.26.0 upgrade's U-15b): the 40 gems the game took out at Content Update 1.0.0 that PoB v0.26.0 still
 *   lists without its legacy mark, Volatility (deleted) and 39 no longer obtainable (Fire Penetration II and the 38 the
 *   user chose to mark too), are legacy gems to the server, with why (`BuildOps.REMOVED_AT_1_0`). The golden build holds
 *   three: Armour Break III, Persistent Ground III and Fire Penetration II.
 *
 * The real Client, router, handlers, session and engine run in process over a private builds folder
 * (`startSessionFixture`); the fixtures are the golden build with one change each.
 */
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { CALL_TIMEOUT_MS, GOLDEN_XML, startSessionFixture, type SessionFixture } from '../helpers/engineSession';
import { testOp } from '../helpers/testOps';

const T = CALL_TIMEOUT_MS + 60_000;

/** PG-129's reasons (`BuildOps.REMOVED_AT_1_0`), after "is a legacy gem: ". */
const VOLATILITY_REASON = 'the game deleted it at 1.0, which PoB v0.26.0 does not mark (PG-129)';
const FIRE_PEN_II_REASON = 'the game made it unobtainable at 1.0, which PoB v0.26.0 does not mark (PG-129)';
const BREAK_ENDURANCE_REASON =
  'the game made it unobtainable at 1.0, and existing copies grant the same benefit as Break Endurance, which PoB v0.26.0 does not mark (PG-129)';

/**
 * PG-129's gems by PoB's gem key (`Metadata/Items/Gems/<key>`) and name: each line of Content Update 1.0.0's notes
 * (https://pathofexile2.com/community/post/683) that says the gem "Can no longer be obtained" (Volatility's, "will be
 * deleted upon logging in"), for a gem v0.26.0 still lists under the same key, name and game id as v0.25.0.
 */
const REMOVED_AT_1_0: Array<[string, string]> = [
  ['SkillGemVolatilitySupport', 'Volatility'], ['SkillGemFirePenetrationSupportTwo', 'Fire Penetration II'],
  ['SkillGemRefutation', 'Refutation'], ['SkillGemAdmixtureSupport', 'Admixture'],
  ['SkillGemAlignmentSupport', 'Alignment I'], ['SkillGemAlignmentSupportTwo', 'Alignment II'],
  ['SkillGemAlignmentSupportThree', 'Alignment III'], ['SkillGemArmourBreakSupportTwo', 'Armour Break II'],
  ['SkillGemArmourBreakSupportThree', 'Armour Break III'], ['SkillGemBarbsSupportThree', 'Barbs III'],
  ['SkillGemBleedSupport', 'Bleed I'], ['SkillGemBleedSupportTwo', 'Bleed II'], ['SkillGemBleedSupportThree', 'Bleed III'],
  ['SkillGemBleedSupportFour', 'Bleed IV'], ['SkillGemBlindsideSupport', 'Blindside'], ['SkillGemBountySupportTwo', 'Bounty II'],
  ['SkillGemBrutusBrainSupport', "Brutus' Brain"], ['SkillGemCathasBrillianceSupport', "Catha's Brilliance"],
  ['SkillGemCommiserateSupport', 'Commiserate'], ['SkillGemCracklingBarrierSupport', 'Crackling Barrier'],
  ['SkillGemExciseSupport', 'Excise'], ['SkillGemExecrateSupport', 'Execrate'], ['SkillGemIncisionSupport', 'Incision'],
  ['SkillGemOverreachSupport', 'Overreach'], ['SkillGemPersistentGroundSupportThree', 'Persistent Ground III'],
  ['SkillGemPinSupportTwo', 'Pin II'], ['SkillGemPinSupportThree', 'Pin III'], ['SkillGemPinpointCritical', 'Pinpoint Critical'],
  ['SkillGemPoisonSupport', 'Poison I'], ['SkillGemPoisonSupportTwo', 'Poison II'], ['SkillGemPoisonSupportThree', 'Poison III'],
  ['SkillGemPracticalMagicSupportTwo', 'Practical Magic II'], ['SkillGemReinforcedTotemsSupport', 'Reinforced Totems I'],
  ['SkillGemReinforcedTotemsSupportTwo', 'Reinforced Totems II'], ['SkillGemRemnantPotencySupportThree', 'Remnant Potency III'],
  ['SkillGemRendingApexSupport', 'Rending Apex'], ['SkillGemSyzygySupport', 'Syzygy'], ['SkillGemUpwellingSupport', 'Upwelling I'],
  ['SkillGemUpwellingSupportTwo', 'Upwelling II'], ['SkillGemUrgentTotemsSupportThree', 'Urgent Totems III'],
];

/** The golden build's own PG-129 gems, in socket-group order, as `getRuleBreaks` lists them. */
const GOLDEN_REMOVED = [
  expect.objectContaining({ name: 'Armour Break III', reason: BREAK_ENDURANCE_REASON }),
  expect.objectContaining({ name: 'Persistent Ground III', reason: FIRE_PEN_II_REASON }),
  expect.objectContaining({ name: 'Fire Penetration II', reason: FIRE_PEN_II_REASON }),
];

/**
 * Eight attribute nodes from the golden tree to Physical and Lightning Damage (18353), one of the Oracle-only
 * nodes: PoB drops a listed node that no path reaches on load, so the locked node needs a path.
 */
const ORACLE_PATH = [62498, 3446, 27082, 53719, 59777, 27296, 59785, 1200, 18353];

/** The golden build with `ids` added to its spec's node list. */
function withNodes(...ids: number[]): string {
  const out = GOLDEN_XML.replace(/(<Spec\b[^>]*\bnodes=")([^"]*)"/, (_m, head: string, nodes: string) => `${head}${nodes},${ids.join(',')}"`);
  if (out === GOLDEN_XML) throw new Error('golden <Spec nodes> not found');
  return out;
}

engineDescribe('D-383: get_rule_breaks and the advice tools judge what the game won\'t allow', () => {
  let f: SessionFixture;

  beforeAll(async () => {
    f = await startSessionFixture({
      files: { 'grenadator.xml': GOLDEN_XML, 'locked.xml': withNodes(...ORACLE_PATH) },
    });
  }, T);
  afterAll(async () => f?.close(), 30_000);

  it('D-383: the golden build has no locked node and no unique no longer obtainable, and validate_build reports no lock; its legacy gems are the PG-129 gems Armour Break III, Persistent Ground III and Fire Penetration II', async () => {
    expect((await f.call('lua_load_build', { build_name: 'grenadator.xml' })).isError).toBe(false);
    const { value } = await f.session.run({ tool: 'test:breaks', kind: 'read' }, (ctx) => ctx.client.getRuleBreaks());
    expect(value).toEqual({
      lockedNodes: [],
      legacyGems: GOLDEN_REMOVED,
      unobtainableUniques: [],
    });
    const out = await f.call('validate_build', {});
    expect(out.text).not.toContain('is locked');
  }, T);

  it('D-383: an Oracle-only node in a Mercenary build is a locked node; validate_build and get_build_issues name it', async () => {
    expect((await f.call('lua_load_build', { build_name: 'locked.xml' })).isError).toBe(false);
    const { value } = await f.session.run({ tool: 'test:breaks', kind: 'read' }, (ctx) => ctx.client.getRuleBreaks());
    expect(value.lockedNodes).toEqual([
      { id: 18353, name: 'Physical and Lightning Damage', needs: [{ id: 5571, name: 'The Unseen Path', ascendancy: 'Oracle' }] },
    ]);
    const line =
      'Node 18353 (Physical and Lightning Damage) is locked: PoB unlocks it only while node 5571 (The Unseen Path, an ' +
      'Oracle node) is allocated.';
    for (const tool of ['validate_build', 'get_build_issues']) {
      const out = await f.call(tool, {});
      expect({ tool, isError: out.isError }).toEqual({ tool, isError: false });
      expect({ tool, text: out.text }).toEqual({ tool, text: expect.stringContaining(line) });
    }
  }, T);

  it('D-383: validate_build on another file judges that file\'s locked node too', async () => {
    expect((await f.call('lua_load_build', { build_name: 'grenadator.xml' })).isError).toBe(false);
    const out = await f.call('validate_build', { build_name: 'locked.xml' });
    expect(out.isError).toBe(false);
    expect(out.text).toContain('Node 18353 (Physical and Lightning Damage) is locked');
  }, T);
});

const LEGACY_WARNING = '⚠ Commandment is a legacy gem: PoB marks it legacy, and it is no longer in the game.';
const UNOBTAINABLE_WARNING = "⚠ Thunderstep is no longer obtainable: PoB's unique data marks it so.";
const THUNDERSTEP = 'Rarity: UNIQUE\nThunderstep\nSteeltoe Boots';

engineDescribe('D-384: legacy gems and uniques no longer obtainable', () => {
  let f: SessionFixture;

  beforeAll(async () => {
    f = await startSessionFixture({ testActions: true, files: { 'grenadator.xml': GOLDEN_XML } });
  }, T);
  afterAll(async () => f?.close(), 30_000);

  const load = async () => expect((await f.call('lua_load_build', { build_name: 'grenadator.xml' })).isError).toBe(false);
  const breaks = async () =>
    (await f.session.run({ tool: 'test:breaks', kind: 'read' }, (ctx) => ctx.client.getRuleBreaks())).value;

  it('D-384: gem mode leaves a legacy gem out and names it; Commandment is no match', async () => {
    const out = await f.call('lookup_game_data', { mode: 'gem', query: 'Commandment' });
    expect(out.isError).toBe(false);
    expect(out.text).toContain('Nothing matched');
    expect(out.text).toContain('Left out: Commandment, which PoB marks legacy: it is no longer in the game.');
    expect(out.text).not.toMatch(/^## Commandment/m);
  }, T);

  it("D-384: mechanic mode leaves out a legacy gem's lines and a unique no longer obtainable, and names them", async () => {
    const gem = await f.call('lookup_game_data', { mode: 'mechanic', query: 'Cooldown Recovery Rate for Command Skills', kind: 'gem', max_results: 30 });
    expect(gem.isError).toBe(false);
    expect(gem.text).not.toMatch(/^\[gem\] Commandment\b/m);
    expect(gem.text).toMatch(/Left out: .*Commandment.*legacy/);
    // Thunderstep has the line too (vendor Data/Uniques/boots.lua).
    const unique = await f.call('lookup_game_data', { mode: 'mechanic', query: 'to Maximum Lightning Resistance', kind: 'unique', max_results: 30 });
    expect(unique.isError).toBe(false);
    expect(unique.text).not.toMatch(/^\[unique\] Thunderstep/m);
    expect(unique.text).toMatch(/Left out: .*Thunderstep.*no longer obtainable/);
  }, T);

  it('D-384: unique mode leaves out a unique no longer obtainable, by name or by slot', async () => {
    const byName = await f.call('lookup_game_data', { mode: 'unique', query: 'Thunderstep' });
    expect(byName.isError).toBe(false);
    expect(byName.text).toContain('Nothing matched');
    expect(byName.text).toContain("Left out: Thunderstep, which PoB's unique data marks no longer obtainable.");
    const bySlot = await f.call('lookup_game_data', { mode: 'unique', slot: 'Boots', max_results: 30 });
    expect(bySlot.text).not.toMatch(/^## Thunderstep/m);
    expect(bySlot.text).toMatch(/Left out: .*Thunderstep/);
  }, T);

  it('D-384: add_gem adds a legacy gem with a warning, and the advice tools judge it', async () => {
    await load();
    const out = await f.call('add_gem', { group_index: 1, gem_name: 'Commandment', level: 1 });
    expect(out.isError).toBe(false);
    expect(out.text).toContain(LEGACY_WARNING);
    // Beside the golden build's own PG-129 gems, which PoB doesn't mark: no reason for Commandment.
    expect((await breaks()).legacyGems).toEqual([{ name: 'Commandment', group: 1 }, ...GOLDEN_REMOVED]);
    const validate = await f.call('validate_build', {});
    expect(validate.text).toMatch(/Commandment \(socket group 1(, "[^"]*")?\) is a legacy gem: PoB marks it legacy, and it is no longer in the game\./);
  }, T);

  it('D-384: setup_skill_with_gems adds a legacy support with a warning', async () => {
    await load();
    const out = await f.call('setup_skill_with_gems', { active_gem: 'Fireball', support_gems: ['Commandment'] });
    expect(out.isError).toBe(false);
    expect(out.text).toContain(LEGACY_WARNING);
  }, T);

  it('D-384: add_item and add_multiple_items equip a unique no longer obtainable with a warning, and the advice tools judge it', async () => {
    await load();
    const one = await f.call('add_item', { item_text: THUNDERSTEP, slot_name: 'Boots' });
    expect(one.isError).toBe(false);
    expect(one.text).toContain(UNOBTAINABLE_WARNING);
    expect((await breaks()).unobtainableUniques).toEqual([{ name: 'Thunderstep', slot: 'Boots' }]);
    const issues = await f.call('get_build_issues', {});
    expect(issues.text).toContain("Thunderstep (Boots) is no longer obtainable: PoB's unique data marks it so.");
    await load();
    const many = await f.call('add_multiple_items', { items: [{ item_text: THUNDERSTEP, slot_name: 'Boots' }] });
    expect(many.isError).toBe(false);
    expect(many.text).toContain(UNOBTAINABLE_WARNING);
  }, T);

  it('PG-129: gem mode leaves Volatility out, naming it as a gem the game took out at 1.0; list_gems lists it with the warning', async () => {
    const out = await f.call('lookup_game_data', { mode: 'gem', query: 'Volatility' });
    expect(out.isError).toBe(false);
    expect(out.text).toContain('Left out: Volatility, which the game took out at 1.0 (PoB v0.26.0 still lists it, PG-129).');
    expect(out.text).not.toMatch(/^## Volatility/m);
    const listed = await f.call('list_gems', { search: 'Fire Penetration' });
    expect(listed.isError).toBe(false);
    expect(listed.text).toContain('**Fire Penetration II** [support/Support]');
    expect(listed.text).toContain(`⚠ Fire Penetration II is a legacy gem: ${FIRE_PEN_II_REASON}, and it is no longer in the game.`);
    // PoB's own legacy gems are flagged the same way, without a reason of ours.
    const commandment = await f.call('list_gems', { search: 'Commandment' });
    expect(commandment.text).toContain(LEGACY_WARNING.replace('⚠', '  ⚠'));
  }, T);

  it('PG-129: add_gem adds Volatility with its warning, and the advice tools judge it with why', async () => {
    await load();
    const out = await f.call('add_gem', { group_index: 1, gem_name: 'Volatility', level: 1 });
    expect(out.isError).toBe(false);
    expect(out.text).toContain(`⚠ Volatility is a legacy gem: ${VOLATILITY_REASON}, and it is no longer in the game.`);
    expect((await breaks()).legacyGems).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'Volatility', group: 1, reason: VOLATILITY_REASON })]),
    );
    const issues = await f.call('get_build_issues', {});
    expect(issues.text).toMatch(/Volatility \(socket group 1(, "[^"]*")?\) is a legacy gem: the game deleted it at 1\.0, which PoB v0\.26\.0 does not mark \(PG-129\), and it is no longer in the game\./);
  }, T);

  it(
    "PG-129: PoB's own gem data still lists all 40 gems the game took out at 1.0, under their names, none marked legacy (if this fails, PoB dropped or marked one: remove its key from BuildOps.REMOVED_AT_1_0 in pob-api/API/BuildOps.lua and from this list, and PG-129 when none is left)",
    async () => {
      const marks = (await f.session.run({ tool: 'test:pg129', kind: 'read' }, (ctx) => testOp(ctx.client, 'data', 'removed_gem_marks'))).value;
      const want = REMOVED_AT_1_0.map(([key, name]) => ({ id: `Metadata/Items/Gems/${key}`, listed: true, name, pobLegacy: false }));
      expect(want).toHaveLength(40);
      expect(marks).toEqual(want.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
    },
    T,
  );
});
