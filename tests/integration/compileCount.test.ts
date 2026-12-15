/**
 * WU-55 (amendment 3's N-4; D-293, D-321, D-337): Count and custom modifiers through `compile_plan`,
 * in process and engine-required.
 *
 * The real server runs in process (`startSessionFixture`, test actions on for TestOps queries) over private
 * builds, state and guides folders. Every plan is the committed two-stage fixture with a change, written into
 * a run folder that `guide_run {new_run}` made. Expectations come from PoB itself (TestOps queries, the saved
 * file) and from a compile of the same plan without the change, never from the record alone.
 *
 * - AC-P53: a group with count n records its hit figure × n and a stacking damage-over-time figure × n; a
 *   non-stacking one stays as measured; the raw figures stay as they were.
 * - AC-P54: each custom modifier reaches PoB's customMods option, one line per entry, after the stage's
 *   config options. Since PoB 0.24 (U-3) that is the config set's one custom modifier block, "Default", enabled.
 * - AC-P55: every figure of a stage measured with a custom modifier present is marked, defences included, and
 *   so is a ledger value reading it; a stage without one has no mark. A version-1 plan that lists PoB's
 *   customMods option as an earned entry is marked the same way (D-332).
 * - AC-P56 and D-337: the final file sets includeInFullDPS on the named source's groups only, and so does the
 *   measure-only XML; PoB computes Full DPS for them. D-493 (amendment 14 §19, AC-P91): both set groupCount on every
 *   group with a plan count, the named source's 1 when it has none.
 * - AC-P91 (WU-137, D-493): two counted groups, the named source ×2 and another ×2, save groupCount 2 on both and
 *   includeInFullDPS on the named source only; a counted Skeletal Brute group that isn't the named source reserves its
 *   Spirit × 2 (PoB's MultipleReservation, `pob:Modules/CalcDefence.lua#"if activeSkill.skillTypes[SkillType.MultipleReservation"`[:286-290]). The record's figures don't move: it
 *   applies Count itself.
 * - D-322 through the compile: a missing reason is a V1 finding in the record, and the compile still succeeds.
 * - C-41 step 5: a custom modifier line PoB can't parse whole is a defect; nothing is compiled.
 *
 * AC-P51 and AC-P52 (the schema and the reason findings) are units in `tests/unit/planChecks.test.ts`.
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startSessionFixture, type SessionFixture } from '../helpers/engineSession';
import { testOp } from '../helpers/testOps';
import type { TestOpName } from '../../src/engine/schemas';
import { COUNT_RULE, type CompileRecord } from '../../src/plan/record';

const REPO = path.resolve(__dirname, '..', '..');
const FIXTURE = path.join(REPO, 'tests', 'fixtures', 'plans', 'two-stage', 'plan.json');
const ENGINE_TIMEOUT = 240_000;

type Json = Record<string, any>;
const fixturePlan = (): Json => JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));

/** A spell with both a hit and a damage over time at the pin (`Data/Skills/act_int.lua`, EssenceDrainPlayer). */
const ESSENCE_DRAIN = {
  label: 'Essence Drain',
  enabled: true,
  role: 'utility',
  gems: [{ name: 'Essence Drain', level: 1, quality: 0, enabled: true }],
};

/** Two custom modifier lines: a defence and an offence. */
const CUSTOM_MODS = [
  { text: '+100 to maximum Life', reason: 'test: a hand-calculated defence' },
  { text: '10% increased Attack Speed', reason: 'test: a hand-calculated offence' },
];

/** The fixture with Essence Drain as stage 1's third group, and a ledger entry reading stage 1 only. */
function plainPlan(): Json {
  const plan = fixturePlan();
  plan.stages[0].skills.groups.push(JSON.parse(JSON.stringify(ESSENCE_DRAIN)));
  plan.ledger.push({ id: 's1_dps', claim: 'Stage 1 hits for N per second.', formula: '1.TotalDPS', inputs: [] });
  return plan;
}

/**
 * The plain plan with Count on every stage 1 group (Boneshatter, the named source, 2; Rolling Slam 3; Essence
 * Drain 4), each with its reason, and stage 2's custom modifiers.
 */
function countedPlan(): Json {
  const plan = plainPlan();
  const groups = plan.stages[0].skills.groups;
  Object.assign(groups[0], { count: 2, countReason: 'test: two copies' });
  Object.assign(groups[1], { count: 3, countReason: 'test: three copies' });
  Object.assign(groups[2], { count: 4, countReason: 'test: four copies' });
  plan.stages[1].config.customMods = JSON.parse(JSON.stringify(CUSTOM_MODS));
  return plan;
}

/** The `<Skill>` attributes of each `<SkillSet>` in a saved build, by set title, in group order. */
function skillGroups(xml: string): Record<string, Record<string, string>[]> {
  const out: Record<string, Record<string, string>[]> = {};
  for (const set of xml.matchAll(/<SkillSet\b([^>]*)>([\s\S]*?)<\/SkillSet>/g)) {
    const title = /\btitle="([^"]*)"/.exec(set[1])?.[1] ?? '';
    out[title] = [...set[2].matchAll(/<Skill\b([^>]*?)\/?>/g)].map((m) =>
      Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map((a) => [a[1], a[2]])),
    );
  }
  return out;
}

/**
 * D-435, U-10: a saved skill set's groups split into the plan's (no `source`) and PoB's own. PoB v0.24.0 adds and saves a
 * weapon set's default attack as a group of its own (`source="Default Attack"`, `pob:Modules/CalcSetup.lua#defaultAttackSlots`):
 * the plans' mace gives Mace Strike. The compile numbers it after the plan's groups and sets neither Full DPS nor a count on it.
 */
function splitGroups(groups: Record<string, string>[]): { plan: Record<string, string>[]; own: Record<string, string>[] } {
  return { plan: groups.filter((g) => g.source === undefined), own: groups.filter((g) => g.source !== undefined) };
}

engineDescribe('WU-55: Count and custom modifiers through compile_plan (D-293, D-321, D-337)', () => {
  let f: SessionFixture;
  /** Measure-only records of the plain and the counted plan. */
  let plain: CompileRecord;
  let counted: CompileRecord;
  /** The counted plan's measure-only run folder (its `compiled-build.xml`). */
  let countedDir: string;

  async function newRun(slug: string, plan: Json): Promise<{ abs: string; plan: string }> {
    const out = await f.call('guide_run', { new_run: slug });
    if (out.isError) throw new Error(`guide_run failed: ${out.text}`);
    const abs = /^Created run folder (.+)$/m.exec(out.text)![1];
    const planPath = /^plan_path for this run: (\S+)$/m.exec(out.text)![1];
    fs.writeFileSync(path.join(f.guides, planPath), `${JSON.stringify(plan, null, 2)}\n`);
    return { abs, plan: planPath };
  }

  const recordOf = (r: { abs: string }): CompileRecord =>
    JSON.parse(fs.readFileSync(path.join(r.abs, 'compile-record.json'), 'utf8')) as CompileRecord;

  async function measure(slug: string, plan: Json): Promise<{ abs: string; record: CompileRecord }> {
    const r = await newRun(slug, plan);
    const out = await f.call('compile_plan', { plan_path: r.plan, measure_only: true });
    expect({ isError: out.isError, text: out.isError ? out.text : '' }).toEqual({ isError: false, text: '' });
    return { abs: r.abs, record: recordOf(r) };
  }

  async function query<T>(op: TestOpName, name: string, args: Record<string, unknown> = {}): Promise<T> {
    const { value } = await f.session.run({ tool: 'test:count-query', kind: 'read' }, async (ctx) => testOp<T>(ctx.client, op, name, args));
    return value;
  }

  beforeAll(async () => {
    f = await startSessionFixture({ testActions: true });
    plain = (await measure('count-plain', plainPlan())).record;
    const c = await measure('count-counted', countedPlan());
    counted = c.record;
    countedDir = c.abs;
  }, ENGINE_TIMEOUT);

  afterAll(async () => f?.close(), 60_000);

  it('AC-P53 (D-293, D-321): each group\'s hit figure is × its count, beside the raw figure; Essence Drain\'s non-stacking DoT stays as measured', () => {
    expect(counted.recordVersion).toBe(2);
    const s1 = counted.stages['1'];
    const counts: Record<number, number> = { 1: 2, 2: 3, 3: 4 };
    const keys = Object.keys(s1.skillOutputs);
    // U-10: beside the plan's three groups the stage measures PoB v0.24.0's default attack of its mace (Mace Strike), PoB's
    // own group numbered after them (D-435), which has no plan count: its counted twin has count 1.
    const own = keys.filter((k) => !(Number(/^g(\d+)s/.exec(k)![1]) in counts));
    expect([...new Set(own.map((k) => `${/^g(\d+)s/.exec(k)![1]} ${s1.skillOutputs[k].skill}`))]).toEqual(['4 Mace Strike']);
    // Every group's breakdown has a counted twin under the same key, with that group's count.
    expect(Object.keys(s1.countedSkillOutputs).sort()).toEqual([...keys].sort());
    for (const g of [1, 2, 3]) expect(keys.some((k) => k.startsWith(`g${g}s`))).toBe(true);
    for (const key of keys) {
      const group = Number(/^g(\d+)s/.exec(key)![1]);
      const count = counts[group] ?? 1;
      const raw = s1.skillOutputs[key].fields;
      const c = s1.countedSkillOutputs[key];
      expect({ key, count: c.count, skill: c.skill, statSetLabel: c.statSetLabel }).toEqual({
        key, count, skill: s1.skillOutputs[key].skill, statSetLabel: s1.skillOutputs[key].statSetLabel,
      });
      // Only the figures PoB's Full DPS merges per skill have a Count rule.
      for (const field of Object.keys(c.fields)) expect({ key, field, ruled: COUNT_RULE.has(field) }).toEqual({ key, field, ruled: true });
      expect(c.fields.CombinedDPS).toBeUndefined();
      if (raw.TotalDPS !== undefined) expect({ key, TotalDPS: c.fields.TotalDPS }).toEqual({ key, TotalDPS: raw.TotalDPS * count });
      if (raw.TotalDot !== undefined) expect({ key, TotalDot: c.fields.TotalDot }).toEqual({ key, TotalDot: raw.TotalDot });
    }
    // Every group hits in one of its stat sets, so each hit figure above was really multiplied.
    for (const g of [1, 2, 3]) {
      expect({ g, hits: keys.some((k) => k.startsWith(`g${g}s`) && s1.skillOutputs[k].fields.TotalDPS > 0) }).toEqual({ g, hits: true });
    }
    // Essence Drain's "Damage over Time" stat set deals damage over time that doesn't stack (no skill's does at the pin).
    const ed = keys.find((k) => s1.skillOutputs[k].skill === 'Essence Drain' && s1.skillOutputs[k].statSetLabel === 'Damage over Time')!;
    expect(ed).toMatch(/^g3s1p\d+$/);
    expect(s1.skillOutputs[ed].fields.TotalDot).toBeGreaterThan(0);
    expect(s1.countedSkillOutputs[ed].dotCanStack).toBe(false);
    expect(s1.countedSkillOutputs[ed].fields.TotalDot).toBe(s1.skillOutputs[ed].fields.TotalDot);
    // The main skill's figures take the main group's count.
    expect(s1.countedOutputs).toMatchObject({ group: 1, count: 2, dotCanStack: false });
    expect(s1.countedOutputs.fields.TotalDPS).toBe(s1.outputs.TotalDPS * 2);
    expect(s1.countedOutputs.fields.Life).toBeUndefined();
    // Stage 2 sets no count: every counted figure equals its raw one.
    const s2 = counted.stages['2'];
    for (const [key, c] of Object.entries(s2.countedSkillOutputs)) {
      expect(c.count).toBe(1);
      for (const [field, v] of Object.entries(c.fields)) expect({ key, field, v }).toEqual({ key, field, v: s2.skillOutputs[key].fields[field] });
    }
  });

  it('AC-P53: the raw figures stay as they were: the counted plan\'s stage 1 measures what the plain plan does, but for PoB\'s own Full DPS', () => {
    expect(counted.stages['1'].skillOutputs).toEqual(plain.stages['1'].skillOutputs);
    const differ = Object.keys({ ...plain.stages['1'].outputs, ...counted.stages['1'].outputs }).filter(
      (k) => plain.stages['1'].outputs[k] !== counted.stages['1'].outputs[k],
    );
    // PoB multiplies the named group's hits by its groupCount in Full DPS (`pob:Modules/Calcs.lua#"fullDPS.combinedDPS = fullDPS.combinedDPS + out.TotalDPS"`[:179]), and only there.
    expect(differ.every((k) => /^Full/.test(k))).toBe(true);
    expect(counted.stages['1'].outputs.FullDPS).toBeGreaterThan(plain.stages['1'].outputs.FullDPS);
  });

  it('AC-P53: a damage over time that stacks is × the count (PoB\'s DotCanStack, given to Essence Drain by a test-only skill mod)', async () => {
    // No skill's DoT stacks at the pin, so for this compile Essence Drain's "Damage over Time" stat set (the one with
    // a duration, which a stacking DoT is multiplied by) carries a DotCanStack FLAG mod. It reaches the skill's mod
    // list (`pob:Modules/CalcActiveSkill.lua#"for _, set in ipairs(statSet"`[:124-126]); CalcOffence then sets the flag (`pob:Modules/CalcOffence.lua#"if skillModList:Flag(nil, "DotCanStack""`[:6490-6491])
    // and computes the DoT as stacking.
    const STACKING = { skill: 'EssenceDrainPlayer', label: 'Damage over Time', flag: 'DotCanStack' };
    expect(await query<number>('data', 'stat_set_flag', { ...STACKING, action: 'add' })).toBe(1);
    let stacking: CompileRecord;
    try {
      const plan = plainPlan();
      Object.assign(plan.stages[0].skills.groups[2], { count: 4 }); // no countReason: D-322's finding, below
      stacking = (await measure('count-stacking', plan)).record;
    } finally {
      await query<boolean>('data', 'stat_set_flag', { ...STACKING, action: 'remove' });
    }
    const s1 = stacking!.stages['1'];
    const ed = Object.keys(s1.skillOutputs).find(
      (k) => s1.skillOutputs[k].skill === 'Essence Drain' && s1.skillOutputs[k].statSetLabel === 'Damage over Time',
    )!;
    expect(s1.skillOutputs[ed].fields.TotalDot).toBeGreaterThan(0);
    expect(s1.countedSkillOutputs[ed]).toMatchObject({ count: 4, dotCanStack: true });
    expect(s1.countedSkillOutputs[ed].fields.TotalDot).toBe(s1.skillOutputs[ed].fields.TotalDot * 4);
    // Its "Projectile" stat set's hit doesn't stack as a DoT does, and is × 4 as every hit is.
    const hit = Object.keys(s1.skillOutputs).find((k) => k.startsWith('g3s') && s1.skillOutputs[k].statSetLabel === 'Projectile')!;
    expect(s1.skillOutputs[hit].fields.TotalDPS).toBeGreaterThan(0);
    expect(s1.countedSkillOutputs[hit]).toMatchObject({ count: 4, dotCanStack: false });
    expect(s1.countedSkillOutputs[hit].fields.TotalDPS).toBe(s1.skillOutputs[hit].fields.TotalDPS * 4);
    // D-322 through the compile: count 4 without a reason is a V1 finding; the compile still succeeded.
    expect(s1.v1!.pass).toBe(false);
    expect(s1.v1!.findings.filter((x) => x.code === 'missing-reason')).toEqual([
      expect.objectContaining({ data: { path: 'skills.groups[2].countReason', group: 3, count: 4 } }),
    ]);
    // With the wrapper gone, the same plan measures as before: nothing stacks.
    const again = await measure('count-unwrapped', plainPlan());
    const s1again = again.record.stages['1'];
    expect(Object.values(s1again.countedSkillOutputs).every((c) => c.dotCanStack === false)).toBe(true);
    expect(s1again.skillOutputs).toEqual(plain.stages['1'].skillOutputs);
  }, ENGINE_TIMEOUT);

  it('AC-P54 (D-293): each custom modifier reaches PoB\'s customMods option, one line per entry, written after the stage\'s config options', async () => {
    // Every set_config call of the compile, as the keys it writes, in order.
    await query<boolean>('build', 'set_config_recorder', { action: 'install' });
    let r: { abs: string; record: CompileRecord };
    let writes: string[];
    try {
      r = await measure('count-custom-mods', countedPlan());
      writes = await query<string[]>('build', 'set_config_recorder', { action: 'read' });
    } finally {
      await query<boolean>('build', 'set_config_recorder', { action: 'remove' });
    }
    const plan = countedPlan();
    const listed = (i: number) =>
      [...plan.stages[i].config.earned, ...plan.stages[i].config.scenario].map((e: Json) => e.option).sort().join(',');
    // Stage 1 writes its options; stage 2 writes its options, then the custom modifiers in a write of their own.
    expect(writes!).toEqual([listed(0), listed(1), 'customMods']);
    const lines = CUSTOM_MODS.map((m) => m.text);
    expect(r!.record.stages['2'].customModsWritten).toEqual(lines);
    expect(r!.record.stages['1'].customModsWritten).toEqual([]);
    // PoB holds them in stage 2's config set, one line per entry, and stage 1's set has none.
    const setOf = (id: string) => r!.record.sets.find((s) => s.kind === 'config' && s.stages.includes(id))!.id;
    const inputOf = (id: string) => query<Record<string, unknown>>('build', 'config_set_input', { set: setOf(id) });
    expect((await inputOf('2')).customMods).toBe(lines.join('\n'));
    expect((await inputOf('1')).customMods ?? 'none').toBe('none');
    // U-3 (PoB 0.24): one enabled block titled "Default" holds them, and no input does.
    const blocks = (id: string) => query<{ title: string; enabled: boolean; text: string }[]>('build', 'custom_mod_blocks', { set: setOf(id) });
    expect(await blocks('2')).toEqual([{ title: 'Default', enabled: true, text: lines.join('\n') }]);
    expect(await blocks('1')).toEqual([{ title: 'Default', enabled: true, text: '' }]);
    // PoB applies each line: both are Custom modifiers of the stage's config.
    const custom = await query<string[]>('build', 'custom_mod_names');
    expect(custom).toEqual(['Life', 'Speed'].sort());
    // The saved XML keeps the block in stage 2's config set, so a reload reproduces the record.
    // PoB's SaveDB writes attributes in any order, so each <CustomModifierBlock> is read attribute by attribute.
    const xml = fs.readFileSync(path.join(r!.abs, 'compiled-build.xml'), 'utf8');
    const inputs = [...xml.matchAll(/<Input\b([^>]*?)\/>/g)].map((m) => Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map((a) => [a[1], a[2]])));
    expect(inputs.filter((a) => a.name === 'customMods')).toEqual([]);
    const saved = [...xml.matchAll(/<CustomModifierBlock\b([^>]*)>([\s\S]*?)<\/CustomModifierBlock>/g)]
      .map((m) => ({ ...Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map((a) => [a[1], a[2]])), text: m[2].trim() }))
      .filter((b) => b.text !== '');
    expect(saved).toEqual([{ title: 'Default', enabled: 'true', text: lines.join('\n') }]);
  }, ENGINE_TIMEOUT);

  it('AC-P55 (D-321): every figure of the stage measured with custom modifiers is marked, defences included; a ledger value reading it too', () => {
    expect(counted.stages['2']).toMatchObject({ computedWithCustomMods: true, customModsWritten: CUSTOM_MODS.map((m) => m.text) });
    expect(counted.stages['1']).toMatchObject({ computedWithCustomMods: false, customModsWritten: [] });
    expect(plain.stages['2'].computedWithCustomMods).toBe(false);
    // The defence was computed with the modifier present: stage 2's Life rose by at least the flat 100.
    expect(counted.stages['2'].outputs.Life - plain.stages['2'].outputs.Life).toBeGreaterThanOrEqual(100);
    // life_gain_pct reads both stages' Life, so it carries the mark; s1_dps reads stage 1 only.
    expect(counted.ledger.life_gain_pct).toMatchObject({ computedWithCustomMods: true, error: null });
    expect(counted.ledger.s1_dps).toMatchObject({ computedWithCustomMods: false, error: null, value: counted.stages['1'].outputs.TotalDPS });
    expect(Object.values(plain.ledger).every((e) => e.computedWithCustomMods === false)).toBe(true);
  });

  it('AC-P55 (D-321, D-332): a version-1 plan listing PoB\'s customMods option as an earned entry has that stage\'s figures and the ledger value reading them marked', async () => {
    // Version 1 has no config.customMods, but its earned and scenario lists may still name PoB's option.
    const plan = plainPlan();
    plan.schemaVersion = 1;
    plan.stages[1].config.earned.push({
      option: 'customMods',
      value: CUSTOM_MODS[0].text,
      producer: { kind: 'gem', name: 'Rage I' },
      uptime: 'test: a hand-calculated defence, written through the option',
    });
    const { record } = await measure('count-v1-option', plan);
    expect(record.planSchemaVersion).toBe(1);
    expect(record.stages['2']).toMatchObject({ computedWithCustomMods: true, customModsWritten: [] });
    expect(record.stages['2'].configWritten.customMods).toBe(CUSTOM_MODS[0].text);
    expect(record.stages['1']).toMatchObject({ computedWithCustomMods: false, customModsWritten: [] });
    // PoB applied the line: stage 2's Life rose by at least the flat 100, so the mark sits on a figure it changed.
    expect(record.stages['2'].outputs.Life - plain.stages['2'].outputs.Life).toBeGreaterThanOrEqual(100);
    expect(record.ledger.life_gain_pct).toMatchObject({ computedWithCustomMods: true, error: null });
    expect(record.ledger.s1_dps).toMatchObject({ computedWithCustomMods: false, error: null });
  }, ENGINE_TIMEOUT);

  it('AC-P56, D-337, AC-P91 (D-493): the final file and the measure-only XML put the named source\'s group in Full DPS, and no other group; every counted group has its groupCount', async () => {
    const r = await newRun('count-final', countedPlan());
    const out = await f.call('compile_plan', { plan_path: r.plan, build_name: 'wu55-count' });
    expect({ isError: out.isError, text: out.isError ? out.text : '' }).toEqual({ isError: false, text: '' });
    const record = recordOf(r);
    const files = {
      final: fs.readFileSync(path.join(f.builds, 'wu55-count.xml'), 'utf8'),
      measureOnly: fs.readFileSync(path.join(countedDir, 'compiled-build.xml'), 'utf8'),
    };
    const plan = countedPlan();
    for (const [which, xml] of Object.entries(files)) {
      const sets = skillGroups(xml);
      for (const stage of plan.stages) {
        const title = record.sets.find((s) => s.kind === 'skill' && s.stages.includes(stage.id))!.title;
        // U-10: PoB's default attack (Mace Strike) is saved after the plan's groups, in no Full DPS and with no count.
        const { plan: groups, own } = splitGroups(sets[title] ?? []);
        expect({ which, title, n: groups.length }).toEqual({ which, title, n: stage.skills.groups.length });
        expect(sets[title].slice(0, groups.length)).toEqual(groups);
        expect(own.map((g) => ({ source: g.source, full: g.includeInFullDPS, count: g.groupCount }))).toEqual([
          { source: 'Default Attack', full: 'false', count: undefined },
        ]);
        groups.forEach((g, k) => {
          const named = k + 1 === stage.skills.rolledGroup;
          // D-493: every group with a plan count carries it; the named source's group carries 1 when it has none.
          const count: number | undefined = stage.skills.groups[k].count ?? (named ? 1 : undefined);
          expect({ which, stage: stage.id, group: k + 1, full: g.includeInFullDPS, count: g.groupCount }).toEqual({
            which,
            stage: stage.id,
            group: k + 1,
            full: named ? 'true' : 'false',
            count: count === undefined ? undefined : String(count),
          });
        });
      }
    }
    // PoB computed Full DPS for the named groups in the final compile, with stage 1's Count of 2.
    for (const id of ['1', '2']) expect(record.stages[id].outputs.FullDPS).toBeGreaterThan(0);
    expect(record.stages['1'].outputs.FullDPS).toBe(counted.stages['1'].outputs.FullDPS);
  }, ENGINE_TIMEOUT);

  it('AC-P91 (D-493): the named source ×2 and another group ×2 save groupCount 2 on both, includeInFullDPS on the named source only; the record\'s figures are those of the plain plan', async () => {
    const plan = plainPlan();
    const groups = plan.stages[0].skills.groups;
    Object.assign(groups[0], { count: 2, countReason: 'test: two copies' });
    Object.assign(groups[1], { count: 2, countReason: 'test: two copies' });
    const { abs, record } = await measure('count-two-groups', plan);
    const title = record.sets.find((s) => s.kind === 'skill' && s.stages.includes('1'))!.title;
    const saved = skillGroups(fs.readFileSync(path.join(abs, 'compiled-build.xml'), 'utf8'))[title];
    // U-10: after the plan's groups, PoB v0.24.0's default attack of the mace, outside Full DPS and uncounted.
    expect(saved.map((g) => ({ label: g.label, source: g.source, full: g.includeInFullDPS, count: g.groupCount }))).toEqual([
      { label: 'Boneshatter', source: undefined, full: 'true', count: '2' },
      { label: 'Rolling Slam', source: undefined, full: 'false', count: '2' },
      { label: 'Essence Drain', source: undefined, full: 'false', count: undefined },
      { label: '', source: 'Default Attack', full: 'false', count: undefined },
    ]);
    // PoB's per-group figures don't read the Count, and the record applies it itself: Rolling Slam's counted figures are
    // its raw ones × 2, the raw ones those of the plain plan.
    const s1 = record.stages['1'];
    expect(s1.skillOutputs).toEqual(plain.stages['1'].skillOutputs);
    for (const [key, c] of Object.entries(s1.countedSkillOutputs)) {
      if (!key.startsWith('g2s')) continue;
      expect({ key, count: c.count }).toEqual({ key, count: 2 });
      if (s1.skillOutputs[key].fields.TotalDPS !== undefined) expect(c.fields.TotalDPS).toBe(s1.skillOutputs[key].fields.TotalDPS * 2);
    }
  }, ENGINE_TIMEOUT);

  it('AC-P91 (D-493): a counted Skeletal Brute group that isn\'t the named source reserves its Spirit × 2 (MultipleReservation)', async () => {
    // Skeletal Brute is one of the pin's skeleton summons with PoB's MultipleReservation type (Data/Skills/act_int.lua);
    // Skeletal Warrior is left out because its first two minions reserve nothing ("first_X_minions_have_0_base_spirit_reservation").
    const withSkeleton = (count?: number): Json => {
      const plan = plainPlan();
      plan.stages[0].skills.groups.push({
        label: 'Skeletal Brute',
        enabled: true,
        role: 'utility',
        gems: [{ name: 'Skeletal Brute', level: 1, quality: 0, enabled: true }],
        ...(count !== undefined ? { count, countReason: 'test: two brutes' } : {}),
      });
      return plan;
    };
    const one = (await measure('count-skeleton-1', withSkeleton())).record.stages['1'].outputs;
    const two = (await measure('count-skeleton-2', withSkeleton(2))).record.stages['1'].outputs;
    const none = plain.stages['1'].outputs;
    // SpiritUnreserved is the pool less what is reserved (`pob:Modules/CalcDefence.lua#"output[pool.."Unreserved""`[:344]), uncapped: the brute's reservation
    // is what it takes from the pool, once without a count and twice at the plan's 2.
    const reserved = none.SpiritUnreserved - one.SpiritUnreserved;
    expect(reserved).toBeGreaterThan(0);
    expect(none.SpiritUnreserved - two.SpiritUnreserved).toBe(2 * reserved);
  }, ENGINE_TIMEOUT);

  it('C-41 step 5 (D-293): a custom modifier line PoB can\'t parse whole is a defect naming the stage and the line; nothing is compiled', async () => {
    const plan = countedPlan();
    plan.stages[1].config.customMods.push({ text: 'Your hits make the moon sing', reason: 'test: not a modifier' });
    const r = await newRun('count-bad-line', plan);
    const out = await f.call('compile_plan', { plan_path: r.plan, measure_only: true });
    expect(out.isError).toBe(true);
    expect(out.text).toContain('stage 2: config.customMods[2]: PoB can not parse "Your hits make the moon sing" whole');
    expect(fs.readdirSync(r.abs).sort()).toEqual(['plan.json']);
  }, ENGINE_TIMEOUT);
});
