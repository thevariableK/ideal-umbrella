/**
 * U-9 (the v0.24.0 upgrade; D-426, §24.2): PG-74 and WU-102's slot pick are retired. On v0.23.1 PoB gave an item-granted
 * skill's group the supports of every group in its slot, so WU-102's fix round socketed a group on a weapon set in that
 * set's slot whose item granted no skill, and V1's `weapon-skill-supports` named the overstated skill when both slots
 * held a granting item. PoB v0.24.0 removed that loop (a granted skill takes its own group's supports,
 * `pob:Modules/CalcSetup.lua#"-- then add supports from crossLinked socketGroups"`), ties a group to a weapon set by its
 * own set setting, not its slot, and moves a slotted plain group's supports into a granting item's group
 * (`pob:Modules/CalcSetup.lua#migrateLegacySlotSupports`), so the compile sockets a plan group in no slot. U-11: the
 * compile writes a group's weapon set as PoB's set1/set2, so the group on set 1 is on set 1 by PoB's own label of it, and
 * the group with no `weaponSet` on both. In process and engine-required.
 *
 * The fixture is `tests/fixtures/plans/weapon-set-slots/plan.json`, written from the pinned game data: a Warrior / Titan at
 * level 80 (the tree of `tests/fixtures/plans/weapon-sets`' stage 1), one group of Rapid Assault and Brutality I (a
 * support), four endgame stages with no variant:
 * - `on`: a Hardwood Spear in Weapon 1, whose base implicit is "Grants Skill: Spear Throw" (`Data/Bases/spear.lua`), and
 *   nothing in Weapon 2; the group on set 1 (`weaponSet: 1`). `off`: the same with no `weaponSet`.
 * - `fb`: the spear and a Splintered Tower Shield in Weapon 2 ("Grants Skill: Raise Shield", `Data/Bases/shield.lua`);
 *   the group on set 1. `fbn`: the same with no `weaponSet`.
 * Every expected value comes from PoB itself (the group's slot, its own figure for Spear Throw as the main skill), from
 * the record of the plan without `weaponSet`, or from the data.
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startSessionFixture, type SessionFixture } from '../helpers/engineSession';
import type { CompileRecord } from '../../src/plan/record';
import { testOp } from '../helpers/testOps';

const FIXTURE = path.resolve(__dirname, '..', 'fixtures', 'plans', 'weapon-set-slots', 'plan.json');
const ENGINE_TIMEOUT = 600_000;
const ON = 'A group on set 1 beside a spear (L80) {on}';
const FB = 'A group on set 1 beside a spear and a shield (L80) {fb}';
const OFF = 'The same group on both sets (L80) {off}';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

engineDescribe('U-9: a group on a weapon set is socketed in no slot, and a granted skill takes none of its supports (PG-74 retired)', () => {
  let f: SessionFixture;
  let record: CompileRecord;

  async function query<T>(name: string, args: Record<string, unknown>): Promise<T> {
    const { value } = await f.session.run({ tool: 'test:weapon-set-slots-query', kind: 'read' }, async (ctx) => testOp<T>(ctx.client, 'skills', name, args));
    return value;
  }

  /**
   * A loadout's plan group as PoB holds it (its slot, '' for none, and U-11 its weapon set, 1, 2 or 'both') and Spear
   * Throw's TotalDPS as the main skill, PoB's
   * own group for the spear's granted skill. TestOps `skills.weapon_set_slot`.
   */
  async function pob(loadout: string): Promise<Json> {
    return query('weapon_set_slot', { loadout, level: 80 });
  }

  /** A stage's breakdown entries for Spear Throw, by key, as the record holds them. */
  const spearEntries = (id: string) =>
    Object.fromEntries(Object.entries(record.stages[id].skillOutputs).filter(([, e]) => e.skill === 'Spear Throw'));

  beforeAll(async () => {
    f = await startSessionFixture({ testActions: true });
    const made = await f.call('guide_run', { new_run: 'weapon-set-slots' });
    if (made.isError) throw new Error(`guide_run failed: ${made.text}`);
    const abs = /^Created run folder (.+)$/m.exec(made.text)![1];
    const planPath = /^plan_path for this run: (\S+)$/m.exec(made.text)![1];
    fs.copyFileSync(FIXTURE, path.join(f.guides, planPath));
    const out = await f.call('compile_plan', { plan_path: planPath, measure_only: true });
    if (out.isError) throw new Error(`compile_plan failed: ${out.text}`);
    record = JSON.parse(fs.readFileSync(path.join(abs, 'compile-record.json'), 'utf8')) as CompileRecord;
  }, ENGINE_TIMEOUT);

  afterAll(async () => f?.close(), 60_000);

  it(
    'beside a spear, whose Spear Throw is granted, the group on set 1 is socketed in no slot and is on set 1 by its own set1/set2 (U-11), and PoB holds the spear\'s own Spear Throw group',
    async () => {
      for (const loadout of [ON, FB]) {
        const held = await pob(loadout);
        expect({ loadout, slot: held.slot, set: held.set, spear: held.spear }).toEqual({ loadout, slot: '', set: 1, spear: true });
      }
      const both = await pob(OFF);
      expect({ slot: both.slot, set: both.set }).toEqual({ slot: '', set: 'both' });
    },
    ENGINE_TIMEOUT,
  );

  it(
    "the spear's Spear Throw takes none of the group's supports: its figures are the plan's without weaponSet, beside a spear and beside a spear and a shield",
    async () => {
      const on = spearEntries('on');
      expect(Object.keys(on).length).toBeGreaterThan(0);
      expect(on).toEqual(spearEntries('off'));
      expect(spearEntries('fb')).toEqual(spearEntries('fbn'));
      // PoB's own Spear Throw as compiled equals the record's.
      const pobOn = await pob(ON);
      const key = Object.keys(on).find((k) => k.endsWith('p1'))!;
      expect(pobOn.spearDps).toBeGreaterThan(0);
      expect(Math.abs(pobOn.spearDps - on[key].fields.TotalDPS)).toBeLessThanOrEqual(1e-9 * Math.max(1, pobOn.spearDps));
    },
    ENGINE_TIMEOUT,
  );

  it('V1 reports no weapon-skill-supports, the retired code', () => {
    for (const id of ['on', 'off', 'fb', 'fbn']) {
      const codes = (record.stages[id].v1?.findings ?? []).map((x) => x.code);
      expect({ id, retired: codes.includes('weapon-skill-supports') }).toEqual({ id, retired: false });
    }
  });

  it('stages with the same groups share a skill set whatever their items grant (no slot pick splits them)', () => {
    const skillSets = record.sets.filter((s) => s.kind === 'skill').map((s) => [...s.stages].sort());
    expect(skillSets).toContainEqual(['fb', 'on']);
    expect(skillSets).toContainEqual(['fbn', 'off']);
  });
});
