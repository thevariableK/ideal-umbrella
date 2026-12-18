/**
 * WU-102 (amendment 9 §24.2; D-426, D-427): the pure parts of a skill on a weapon set and the travel skill, without the
 * engine. The engine-required AC-W81 is `tests/integration/weaponSetGroups.test.ts`.
 *
 * - The plan schema's `skills.groups[].weaponSet`: `1`, `2`, `"both"` (U-11, the user's answer to the v0.24.0 triage's
 *   §3 item 6) or absent; any other value errs at its path; a plan of version 1 to 5 that names it errs, naming version 6
 *   (D-320, D-332); `stageParams` passes it to `compile_stage` only when the plan names one set, 1 or 2 (a group on
 *   both is written on both, PoB's default); a group with `"both"` shares a skill set with one without `weaponSet`.
 * - V1's `empty-weapon-set`: a group on a set whose two weapon slots the stage leaves empty; either slot of the set holds
 *   a weapon for it; a group on no set is never reported.
 * - The clear measure's `travel` (`travelOf`, `stageMeasures`): the first travel skill, by group, that isn't the clear
 *   group's; its uses per second from its own set's figures (`skillOutputsSet2` for a group on set 2); null with none;
 *   absent when the compile gave no travel skills (a record from before M-22 is read as it was).
 * - The fix round (N1): the clear measure reads a clear group on set 2 from `skillOutputsSet2`. Its B1 (PG-74's slot
 *   pick, `groupWeaponSlot`, and V1's `weapon-skill-supports`) is retired by U-9: PoB v0.24.0 no longer gives an item's
 *   granted skill the supports of the groups in its slot, and the compile sockets a plan group in no slot.
 * - U-9: stages share a skill set only when they grant its plan copies of a granted skill alike (`groupSets`' copies).
 */
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from '@jest/globals';
import { validatePlan, type Stage } from '../../src/plan/schema';
import { checkWeaponSetGroups, WEAPON_SET_SLOTS } from '../../src/plan/checks/v1';
import { stageMeasures, travelOf, type StageRecord, type TravelSkill } from '../../src/plan/record';
import { groupSets, stageParams } from '../../src/plan/compiler';
import type { Finding } from '../../src/plan/record';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const FIXTURE = path.resolve(__dirname, '..', 'fixtures', 'plans', 'weapon-set-groups', 'plan.json');
const plan = (): Json => JSON.parse(fs.readFileSync(FIXTURE, 'utf8')) as Json;
const stageOf = (p: Json, id: string): Stage => p.stages.find((s: Json) => s.id === id) as Stage;

describe('the plan schema: skills.groups[].weaponSet (D-426, §24.2)', () => {
  it('the fixture plan, with groups on set 1, set 2 and both, is valid', () => {
    expect(validatePlan(plan())).toMatchObject({ ok: true });
  });

  it('a weaponSet other than 1, 2 or "both" errs at its path, naming the three', () => {
    for (const bad of [0, 3, 1.5, '2', 'Both', 'none', null]) {
      const p = plan();
      p.stages[0].skills.groups[1].weaponSet = bad;
      const res = validatePlan(p);
      expect({ bad, ok: res.ok }).toEqual({ bad, ok: false });
      if (!res.ok) {
        const at = res.errors.filter((e) => e.path === 'stages[0].skills.groups[1].weaponSet');
        // U-6 (G-3): 3, PoB v0.25.0's third weapon set, is refused by name.
        const message = bad === 3
          ? 'weaponSet is 1, 2 or "both", not 3: the server supports two weapon sets, 1 and 2 (PoB v0.25.0\'s third weapon set is refused)'
          : 'weaponSet is 1, 2 or "both"';
        expect({ bad, messages: at.map((e) => e.message) }).toEqual({ bad, messages: [message] });
      }
    }
  });

  it('U-11: weaponSet "both" is valid on any group', () => {
    const p = plan();
    for (const s of p.stages) for (const g of s.skills.groups) g.weaponSet = 'both';
    expect(validatePlan(p)).toMatchObject({ ok: true });
  });

  it('a plan of version 5 that names a weaponSet errs at the key, naming version 6; without it, it stays valid', () => {
    const p = plan();
    p.schemaVersion = 5;
    const res = validatePlan(p);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      const at = res.errors.filter((e) => /weaponSet$/.test(e.path));
      expect(at.map((e) => e.path).sort()).toEqual([
        'stages[0].skills.groups[0].weaponSet',
        'stages[0].skills.groups[1].weaponSet',
        'stages[2].skills.groups[1].weaponSet',
      ]);
      for (const e of at) expect(e.message).toMatch(/^a group's weapon set \(D-426\) needs schemaVersion 6 or later; this plan declares schemaVersion 5/);
    }
    for (const s of p.stages) for (const g of s.skills.groups) delete g.weaponSet;
    expect(validatePlan(p)).toMatchObject({ ok: true });
  });

  it("stageParams passes a group's weaponSet to compile_stage, and nothing for a group on both sets", () => {
    const p = plan();
    const refs = { item: { title: 'i' }, skill: { title: 's' }, config: { title: 'c' } };
    const groups = stageParams(stageOf(p, 'ws'), true, refs, ['TotalDPS']).groups;
    expect(groups.map((g) => g.weaponSet)).toEqual([1, 2, undefined]);
    // U-9: no slot (PG-74's pick is retired; PoB v0.24.0 ties a group to a set by its own set1/set2, U-11).
    expect(groups.some((g) => 'slot' in g)).toBe(false);
    expect('weaponSet' in groups[2]).toBe(false);
    expect(stageParams(stageOf(p, 'both'), true, refs, ['TotalDPS']).groups.some((g) => 'weaponSet' in g)).toBe(false);
    // U-11: "both" is passed as no weaponSet, so compile_stage puts the group on both sets.
    const st = stageOf(p, 'ws');
    st.skills.groups[2].weaponSet = 'both';
    expect('weaponSet' in stageParams(st, true, refs, ['TotalDPS']).groups[2]).toBe(false);
  });

  it('U-11: a stage whose group says "both" shares its skill set with one whose group has no weaponSet', () => {
    const p = plan();
    const a = stageOf(p, 'both');
    const b = JSON.parse(JSON.stringify(a)) as Stage;
    b.id = 'both2';
    b.skills.groups[0].weaponSet = 'both';
    const sets = groupSets([a, b]);
    expect(sets.skill.groupOf.get('both')).toBe(sets.skill.groupOf.get('both2'));
    b.skills.groups[0].weaponSet = 1;
    const split = groupSets([a, b]);
    expect(split.skill.groupOf.get('both')).not.toBe(split.skill.groupOf.get('both2'));
  });
});

describe("V1's empty-weapon-set (D-426, §24.2)", () => {
  const run = (st: Stage) => {
    const findings: Finding[] = [];
    checkWeaponSetGroups(st, findings);
    return findings;
  };

  it("reports a group on set 2 when the stage fills neither Swap slot, with the group, the set, the slots and the key's path", () => {
    const findings = run(stageOf(plan(), 'g2'));
    expect(findings).toEqual([
      {
        code: 'empty-weapon-set',
        message:
          'skill group 2 (Rolling Slam) is on weapon set 2 (weaponSet 2), whose weapon slots (Weapon 1 Swap, Weapon 2 Swap) are empty: ' +
          "PoB calculates the group with set 2's weapons only, and the stage equips no weapon there (D-426). " +
          `Equip set 2's weapon, or move the group to the other set or to both (weaponSet "both")`,
        data: { group: 2, weaponSet: 2, slots: ['Weapon 1 Swap', 'Weapon 2 Swap'], path: 'skills.groups[1].weaponSet' },
      },
    ]);
  });

  it("a set's weapon in either of its slots holds the group, and a group on no set isn't reported", () => {
    const p = plan();
    expect(run(stageOf(p, 'ws'))).toEqual([]);
    expect(run(stageOf(p, 'both'))).toEqual([]);
    // U-11: a group that says "both" isn't on one set either.
    const said = stageOf(plan(), 'g2');
    said.skills.groups[1].weaponSet = 'both';
    expect(run(said)).toEqual([]);
    const st = stageOf(p, 'g2');
    st.items.slots.push({ slot: 'Weapon 2 Swap', text: 'Rarity: Normal\nSplintered Tower Shield' });
    expect(run(st)).toEqual([]);
    // Set 1 with only its off-hand filled still holds a group on set 1.
    const one = stageOf(plan(), 'ws');
    one.items.slots = one.items.slots.filter((s) => s.slot !== 'Weapon 1');
    one.items.slots.push({ slot: 'Weapon 2', text: 'Rarity: Normal\nSplintered Tower Shield' });
    expect(run(one)).toEqual([]);
  });

  it('reports a group on set 1 when both of set 1\'s slots are empty, disabled or not, one finding per group', () => {
    const st = stageOf(plan(), 'ws');
    st.items.slots = st.items.slots.filter((s) => s.slot !== 'Weapon 1');
    st.skills.groups[2].weaponSet = 1;
    st.skills.groups[2].enabled = false;
    expect(run(st).map((f) => [f.code, f.data?.group, f.data?.weaponSet])).toEqual([
      ['empty-weapon-set', 1, 1],
      ['empty-weapon-set', 3, 1],
    ]);
    expect(WEAPON_SET_SLOTS).toEqual({ 1: ['Weapon 1', 'Weapon 2'], 2: ['Weapon 1 Swap', 'Weapon 2 Swap'] });
  });
});

describe("the clear measure's travel (D-427, §24.2)", () => {
  const entry = (skill: string, speed: number) => ({ skill, statSetLabel: skill, fields: { TotalDPS: 10, Speed: speed } });
  /** A record of the fixture's `ws` stage: Boneshatter (1), Rolling Slam (2, clear), Leap Slam (3). */
  const rec = (): StageRecord =>
    ({
      outputs: { TotalDPS: 10, EffectiveMovementSpeedMod: 1.1 },
      countedOutputs: { group: 1, count: 1, dotCanStack: false, fields: { TotalDPS: 10 } },
      skillOutputs: { g1s1p1: entry('Boneshatter', 1.5), g2s1p1: entry('Rolling Slam', 1.2), g3s1p1: entry('Leap Slam', 1.3) },
      skillOutputsSet2: { g1s1p1: entry('Boneshatter', 1.4), g2s1p1: entry('Rolling Slam', 1.1), g3s1p1: entry('Leap Slam', 1.25) },
      countedSkillOutputs: {},
      minionSkills: [],
    }) as unknown as StageRecord;
  const leap: TravelSkill = { group: 3, activeSkill: 1, skill: 'Leap Slam' };

  it('is the first travel skill by group that is not the clear group, with its Speed from its own set', () => {
    const st = stageOf(plan(), 'ws');
    expect(travelOf(st, rec(), [leap])).toEqual({ group: 3, skill: 'Leap Slam', usesPerSecond: 1.3 });
    // A Leap Slam on set 2 reads skillOutputsSet2.
    st.skills.groups[2].weaponSet = 2;
    expect(travelOf(st, rec(), [leap])).toEqual({ group: 3, skill: 'Leap Slam', usesPerSecond: 1.25 });
    // Order by group, then active skill, whatever order the engine reports.
    const shield: TravelSkill = { group: 1, activeSkill: 1, skill: 'Shield Charge' };
    expect(travelOf(st, rec(), [leap, shield])?.skill).toBe('Shield Charge');
  });

  it('skips the clear group, and is null when no other travel skill is there', () => {
    const st = stageOf(plan(), 'ws');
    const slam: TravelSkill = { group: 2, activeSkill: 1, skill: 'Rolling Slam' };
    expect(travelOf(st, rec(), [slam])).toBeNull();
    expect(travelOf(st, rec(), [slam, leap])?.group).toBe(3);
    expect(travelOf(st, rec(), [])).toBeNull();
  });

  it('gives null uses per second when PoB measured no Speed for the skill', () => {
    const r = rec();
    delete (r.skillOutputs.g3s1p1.fields as Record<string, number>).Speed;
    expect(travelOf(stageOf(plan(), 'ws'), r, [leap])).toEqual({ group: 3, skill: 'Leap Slam', usesPerSecond: null });
  });

  it('stageMeasures puts it in the clear measure when the compile gave travel skills, and leaves it out otherwise', () => {
    const st = stageOf(plan(), 'ws');
    expect(stageMeasures(st, rec(), [], {}, [leap]).clearSpeed.travel).toEqual({ group: 3, skill: 'Leap Slam', usesPerSecond: 1.3 });
    expect(stageMeasures(st, rec(), [], {}, []).clearSpeed.travel).toBeNull();
    expect('travel' in stageMeasures(st, rec(), [], {}).clearSpeed).toBe(false);
    // The measures' keys are unchanged (D-407's grant): travel lives in the clear measure.
    expect(Object.keys(stageMeasures(st, rec(), [], {}, [leap])).sort()).toEqual(['clearSpeed', 'movementSpeed']);
  });
});

describe('U-9: stages share a skill set only when they grant its plan copies of a granted skill alike', () => {
  it("a copy an item grants keeps the stages' items in the key; a passive's keeps its node; a stage with no copy keys as before", () => {
    const p = plan();
    const a = stageOf(p, 'ws');
    const b = { ...a, id: 'both', items: { ...a.items, slots: a.items.slots.slice(1) } } as Stage;
    expect(b.items.slots.length).toBeLessThan(a.items.slots.length);
    // No copies: the same groups share one set whatever the items (as before U-9).
    expect(groupSets([a, b]).skill.groups.map((g) => g.stageIds)).toEqual([['ws', 'both']]);
    expect(groupSets([a, b], undefined, () => []).skill.groups.map((g) => g.stageIds)).toEqual([['ws', 'both']]);
    // An item's grant: the copy's group takes the item's id in its item set, so stages with other items don't share.
    const item = [{ group: 1, skill: 'Spear Throw', by: 'item' }];
    expect(groupSets([a, b], undefined, () => item).skill.groups.map((g) => g.stageIds)).toEqual([['ws'], ['both']]);
    const same = { ...a, id: 'same' } as Stage;
    expect(groupSets([a, same], undefined, () => item).skill.groups.map((g) => g.stageIds)).toEqual([['ws', 'same']]);
    // A passive's grant: the same node shares; another node, or a stage that grants the copy and one that doesn't, don't.
    const tree = (node: number) => [{ group: 1, skill: 'Virtuous Barrier', by: `tree:${node}` }];
    expect(groupSets([a, b], undefined, () => tree(11641)).skill.groups.map((g) => g.stageIds)).toEqual([['ws', 'both']]);
    expect(groupSets([a, b], undefined, (s) => tree(s.id === 'ws' ? 11641 : 1)).skill.groups.map((g) => g.stageIds)).toEqual([['ws'], ['both']]);
    expect(groupSets([a, b], undefined, (s) => (s.id === 'ws' ? tree(11641) : [])).skill.groups.map((g) => g.stageIds)).toEqual([['ws'], ['both']]);
  });
});

describe("the fix round's N1: the clear measure reads a clear group on set 2 from skillOutputsSet2", () => {
  const entry = (skill: string, speed: number, radius: number) => ({ skill, statSetLabel: skill, fields: { TotalDPS: 10, Speed: speed, AreaOfEffectRadiusMetres: radius } });
  const rec = (): StageRecord =>
    ({
      outputs: { TotalDPS: 10 },
      countedOutputs: { group: 1, count: 1, dotCanStack: false, fields: { TotalDPS: 10 } },
      skillOutputs: { g1s1p1: entry('Boneshatter', 1.5, 1), g2s1p1: entry('Rolling Slam', 0.61, 2.5) },
      skillOutputsSet2: { g1s1p1: entry('Boneshatter', 1.4, 1), g2s1p1: entry('Rolling Slam', 0.59, 4.2) },
      countedSkillOutputs: {},
      minionSkills: [],
    }) as unknown as StageRecord;

  it("a clear group with weaponSet 2 is read from skillOutputsSet2; on both sets, or with no set-2 figures, from skillOutputs", () => {
    const st = stageOf(plan(), 'ws');
    const c = stageMeasures(st, rec(), [], {}).clearSpeed;
    expect({ group: c.group, usesPerSecond: c.usesPerSecond, radiusMetres: c.radiusMetres, band: c.band }).toEqual({ group: 2, usesPerSecond: 0.59, radiusMetres: 4.2, band: 'fast' });
    const plain = stageOf(plan(), 'both');
    expect(stageMeasures(plain, rec(), [], {}).clearSpeed.usesPerSecond).toBe(0.61);
    const noSet2 = rec();
    delete noSet2.skillOutputsSet2;
    expect(stageMeasures(st, noSet2, [], {}).clearSpeed.usesPerSecond).toBe(0.61);
  });
});
