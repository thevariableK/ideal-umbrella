/**
 * WU-108 (amendment 10 §10, D-435): V1's `implicit-variant`, without the engine. The engine-required AC-P78 is
 * `tests/integration/baseImplicits.test.ts`, which compiles the fixture and reads the finding from the record.
 *
 * - One finding per item `compile_stage` names in `checks.implicitVariants`, its `data` `{slot, base, variants, path}`,
 *   `path` the item's text in the stage; its message names the base and every variant and asks for the variant's line.
 * - PG-111: a note, not a finding, for an item `compile_stage` names with `picked` (a bare base PoB holds more than once, filled with PoB's pick) has
 *   `picked` in its `data`, and its message names PoB's pick and the others and asks for the meant one's line.
 * - A `checks` without `implicitVariants` (a hand-made one, or a reply from before D-435) gives none.
 */
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from '@jest/globals';
import type { Stage } from '../../src/plan/schema';
import { checkImplicitVariants } from '../../src/plan/checks/v1';
import type { Finding } from '../../src/plan/record';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const FIXTURE = path.resolve(__dirname, '..', 'fixtures', 'plans', 'base-implicits', 'plan.json');
const stage = (): Stage => (JSON.parse(fs.readFileSync(FIXTURE, 'utf8')) as Json).stages.find((s: Json) => s.id === 'variant') as Stage;

describe("V1's implicit-variant (D-435)", () => {
  it("names the item's slot, its base and its variants, at its text's path, and asks for the variant's implicit line", () => {
    const st = stage();
    const at = st.items.slots.findIndex((s) => s.slot === 'Amulet');
    expect(at).toBeGreaterThan(0);
    const variants = ['Wolf Pack', 'Blink', 'Elemental Invocation'];
    const findings: Finding[] = [];
    const notes: Finding[] = [];
    checkImplicitVariants(st, { implicitVariants: [{ slot: 'Amulet', base: 'Portent Amulet', variants }] }, findings, notes);
    expect(notes).toEqual([]);
    expect(findings).toEqual([
      {
        code: 'implicit-variant',
        message:
          'the item in Amulet is a Portent Amulet written without an Implicits: line, and the base\'s implicit has variants ' +
          '(Wolf Pack, Blink, Elemental Invocation): the compile can\'t pick one, so PoB measures the item with no implicit (D-435). ' +
          'Write the variant\'s implicit line in the item\'s text, after an "Implicits: <n>" line',
        data: { slot: 'Amulet', base: 'Portent Amulet', variants, path: `items.slots[${at}].text` },
      },
    ]);
  });

  it("PG-111: a note (not a finding) names a bare base PoB holds more than once, PoB's pick and the others, and asks for the meant one's implicit line", () => {
    const st = stage();
    const at = st.items.slots.findIndex((s) => s.slot === 'Ring 2');
    expect(at).toBeGreaterThan(0);
    const variants = ['+(12-16)% to Fire and Cold Resistances', '+(12-16)% to Fire and Lightning Resistances', '+(12-16)% to Cold and Lightning Resistances'];
    const findings: Finding[] = [];
    const notes: Finding[] = [];
    checkImplicitVariants(st, { implicitVariants: [{ slot: 'Ring 2', base: 'Two-Stone Ring', variants, picked: variants[0] }] }, findings, notes);
    expect(findings).toEqual([]);
    expect(notes).toEqual([
      {
        code: 'implicit-variant',
        message:
          'the item in Ring 2 is a Two-Stone Ring written without an Implicits: line, and the pin holds 3 bases of that name ' +
          '(+(12-16)% to Fire and Cold Resistances; +(12-16)% to Fire and Lightning Resistances; +(12-16)% to Cold and Lightning Resistances): ' +
          'PoB picks the one with the fewest implicit lines, the first on a tie, so the compile filled +(12-16)% to Fire and Cold Resistances ' +
          '(a note, D-435, PG-111). If the item is another, write its implicit line in the item\'s text, after an "Implicits: <n>" line',
        data: { slot: 'Ring 2', base: 'Two-Stone Ring', variants, picked: variants[0], path: `items.slots[${at}].text` },
      },
    ]);
  });

  it('gives no finding when the checks name no item, or carry no implicitVariants', () => {
    const findings: Finding[] = [];
    const notes: Finding[] = [];
    checkImplicitVariants(stage(), { implicitVariants: [] }, findings, notes);
    checkImplicitVariants(stage(), {}, findings, notes);
    expect(findings).toEqual([]);
    expect(notes).toEqual([]);
  });
});
