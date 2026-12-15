/**
 * WU-108 (amendment 10 §10, D-435; AC-P78): the compiler fills a base's implicits on an item written without an
 * `Implicits:` line, as PoB's own rare list and crafting window do; a text with an `Implicits:` line and a unique are
 * kept as written; a base whose implicit has variants isn't filled, and V1 reports `implicit-variant`; a bare base PoB
 * holds more than once (PG-111) is filled with the one PoB resolves it to, and a V1 note names it. In process and
 * engine-required.
 *
 * The fixture is `tests/fixtures/plans/base-implicits/plan.json`, written from the pinned game data: a Warrior / Titan at
 * level 80 (the tree of `tests/fixtures/plans/weapon-set-slots`), one group of Rapid Assault, four endgame stages:
 * - `bare`: a Hardwood Spear (`Data/Bases/spear.lua`, implicit "Grants Skill: Spear Throw") and a Ruby Ring
 *   (`Data/Bases/ring.lua`, implicit "+(20-30)% to Fire Resistance"), each written as a bare base;
 * - `zero`: the same two written with `Implicits: 0`;
 * - `unique`: Cracklecreep, a unique Ruby Ring (`Data/Uniques/ring.lua`), written without an `Implicits:` line;
 * - `variant`: beside `zero`'s items, a bare Portent Amulet, whose implicit has variants (`Data/Bases/amulet.lua`'s
 *   `variantList`), and a bare Two-Stone Ring, a name PoB v0.25.0 holds three times (`Data/Bases/ring.lua`, one per
 *   pair of resistances), resolving a bare text to the first (`pob:Classes/Item.lua#ItemClass:ResolveBaseCandidate`).
 * On PoB v0.24.0 a spear's Spear Throw is a default attack (`pob:Data/CharacterMeleeSkills.lua#Spear`, added by
 * `pob:Modules/CalcSetup.lua#defaultAttackSlots`), and its "Grants Skill: Spear Throw" implicit grants nothing: so the
 * spear's `granted` is empty, written bare or with `Implicits: 0`, and both stages measure Spear Throw (U-10, T-09).
 * Every expected value comes from PoB itself: the item its own crafting window makes from the base (ItemsTab:CraftItem,
 * driven through its popup's controls), its parse of the plan's text, its default roll (main.defaultItemAffixQuality),
 * and the compile record. PoB's items are read through TestOps (`item.facts`, `item.default_affix_quality`, `data.base`).
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startSessionFixture, type SessionFixture } from '../helpers/engineSession';
import type { CompileRecord } from '../../src/plan/record';
import { testOp } from '../helpers/testOps';

const FIXTURE = path.resolve(__dirname, '..', 'fixtures', 'plans', 'base-implicits', 'plan.json');
const ENGINE_TIMEOUT = 600_000;
const LOADOUT: Record<string, string> = {
  bare: 'Bare bases (L80) {bare}',
  zero: 'Implicits written as none (L80) {zero}',
  unique: 'A unique ring (L80) {unique}',
  variant: 'A bare variant amulet (L80) {variant}',
};

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

engineDescribe("WU-108: a bare base gets its base's implicits, as PoB's own crafted item has them (D-435; AC-P78)", () => {
  let f: SessionFixture;
  let record: CompileRecord;

  /** A TestOps query, through the session (TestOps' item and data ops). */
  async function query<T>(op: 'item' | 'data', name: string, args: Record<string, unknown> = {}): Promise<T> {
    const { value } = await f.session.run({ tool: 'test:base-implicits-query', kind: 'read' }, async (ctx) => testOp<T>(ctx.client, op, name, args));
    return value;
  }

  /** The item a stage's loadout holds in `slot`, as PoB holds it. */
  async function equipped(stage: string, slot: string): Promise<Json> {
    return query('item', 'facts', { loadout: LOADOUT[stage], slot });
  }

  /**
   * PoB's own item crafted from `base` as a Normal item: its crafting window (ItemsTab:CraftItem) opened, its rarity,
   * type and base picked with the popup's own controls, and its Create button pressed, which makes the item from the
   * base (filling the base's implicits) and shows it as the display item.
   */
  async function crafted(base: string): Promise<Json> {
    return query('item', 'facts', { craft: base });
  }

  /** PoB's parse of an item text, its quality normalised as PoB's paste path does (ItemsTab:CreateDisplayItemFromRaw). */
  async function parsed(text: string): Promise<Json> {
    return query('item', 'facts', { text });
  }

  const planItem = (stage: string, slot: string): string => {
    const plan = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')) as Json;
    return plan.stages.find((s: Json) => s.id === stage).items.slots.find((s: Json) => s.slot === slot).text;
  };
  const spearThrow = (id: string) => Object.values(record.stages[id].skillOutputs).filter((e) => e.skill === 'Spear Throw');

  beforeAll(async () => {
    f = await startSessionFixture({ testActions: true });
    const made = await f.call('guide_run', { new_run: 'base-implicits' });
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
    "a bare Hardwood Spear compiles with its base's implicit, the same implicit and granted skills (none) as PoB's own spear crafted from the base, and the record holds Spear Throw's default attack",
    async () => {
      const own = await crafted('Hardwood Spear');
      expect(own.implicits.map((l: Json) => l.line)).toEqual(['Grants Skill: Spear Throw']);
      const spear = await equipped('bare', 'Weapon 1');
      expect(spear.base).toBe('Hardwood Spear');
      expect(spear.implicits).toEqual(own.implicits);
      expect(spear.granted).toEqual(own.granted);
      expect(spear.granted).toEqual([]);
      // PoB's default attack group for the spear's Spear Throw was measured.
      expect(spearThrow('bare').length).toBeGreaterThan(0);
      expect(spearThrow('bare').some((e) => (e.fields.TotalDPS ?? 0) > 0)).toBe(true);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "a bare Ruby Ring compiles with its fire resistance at PoB's default roll, the same implicit and mods as PoB's own ring crafted from the base, and the record's fire resistance rises by the mod's value",
    async () => {
      expect(await query<number>('item', 'default_affix_quality')).toBe(0.5);
      const own = await crafted('Ruby Ring');
      expect(own.implicits).toEqual([{ line: '+(20-30)% to Fire Resistance', range: 0.5 }]);
      const ring = await equipped('bare', 'Ring 1');
      expect(ring.implicits).toEqual(own.implicits);
      expect(ring.mods).toEqual(own.mods);
      const fire = own.mods.find((m: Json) => m.name === 'FireResist');
      expect(fire).toBeDefined();
      // The ring is the stages' only fire resistance: bare holds it, zero (written Implicits: 0) doesn't.
      expect(record.stages.bare.outputs.FireResistTotal - record.stages.zero.outputs.FireResistTotal).toBe(fire.value);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "items written with Implicits: 0 compile as written: no implicit, the same item as PoB parses the text, and the spear's Spear Throw is still measured as its default attack",
    async () => {
      for (const slot of ['Weapon 1', 'Ring 1']) {
        const item = await equipped('zero', slot);
        expect({ slot, implicits: item.implicits, granted: item.granted }).toEqual({ slot, implicits: [], granted: [] });
        const own = await parsed(planItem('zero', slot));
        expect(item.explicits).toEqual(own.explicits);
        expect(item.mods).toEqual(own.mods);
      }
      expect(spearThrow('zero').some((e) => (e.fields.TotalDPS ?? 0) > 0)).toBe(true);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "a unique written without an Implicits: line compiles as written: no base implicit is added, the same item as PoB parses the text",
    async () => {
      const ring = await equipped('unique', 'Ring 1');
      const own = await parsed(planItem('unique', 'Ring 1'));
      expect(ring.rarity).toBe('UNIQUE');
      expect(ring.implicits).toEqual([]);
      expect(ring.implicits).toEqual(own.implicits);
      expect(ring.explicits).toEqual(own.explicits);
      expect(ring.mods).toEqual(own.mods);
      expect(ring.mods.some((m: Json) => m.name === 'FireResist')).toBe(false);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "a bare Portent Amulet, whose implicit has variants, isn't filled, and V1 reports implicit-variant naming the base and its variants",
    async () => {
      const amulet = await equipped('variant', 'Amulet');
      expect(amulet.implicits).toEqual([]);
      expect(amulet.granted).toEqual([]);
      const variants = (await query<{ variantList: string[] }>('data', 'base', { name: 'Portent Amulet' })).variantList;
      expect(variants.length).toBeGreaterThan(1);
      const found = (id: string) => (record.stages[id].v1?.findings ?? []).filter((x) => x.code === 'implicit-variant');
      const amuletAt = (JSON.parse(fs.readFileSync(FIXTURE, 'utf8')) as Json).stages
        .find((s: Json) => s.id === 'variant')
        .items.slots.findIndex((s: Json) => s.slot === 'Amulet');
      expect(found('variant').filter((x) => x.data?.slot === 'Amulet')).toEqual([
        expect.objectContaining({
          code: 'implicit-variant',
          data: { slot: 'Amulet', base: 'Portent Amulet', variants, path: `items.slots[${amuletAt}].text` },
        }),
      ]);
      const message = found('variant').find((x) => x.data?.slot === 'Amulet')!.message;
      expect(message).toContain('Portent Amulet');
      for (const v of variants) expect(message).toContain(v);
      expect(message).toMatch(/Write the variant's implicit line in the item's text, after an "Implicits: <n>" line$/);
      expect(record.stages.variant.v1?.pass).toBe(false);
      for (const id of ['bare', 'zero', 'unique']) expect({ id, found: found(id) }).toEqual({ id, found: [] });
    },
    ENGINE_TIMEOUT,
  );

  it(
    "PG-111: a bare Two-Stone Ring is filled with the implicit of the one PoB resolves it to (its default, the first of the name's list), and a V1 note names PoB's pick beside the other two",
    async () => {
      // PoB's default for the name (data.getItemBase) has the fewest implicit lines on a tie, so a bare text resolves to it.
      const own = await query<{ implicit: string }>('data', 'base', { name: 'Two-Stone Ring' });
      const ring = await equipped('variant', 'Ring 2');
      expect(ring.base).toBe('Two-Stone Ring');
      expect(ring.implicits).toEqual([{ line: own.implicit, range: 0.5 }]);
      const ringAt = (JSON.parse(fs.readFileSync(FIXTURE, 'utf8')) as Json).stages
        .find((s: Json) => s.id === 'variant')
        .items.slots.findIndex((s: Json) => s.slot === 'Ring 2');
      // A note, not a finding: PoB measures the item as it resolves it.
      expect((record.stages.variant.v1?.findings ?? []).filter((x) => x.data?.slot === 'Ring 2')).toEqual([]);
      const findings = (record.stages.variant.v1?.notes ?? []).filter((x) => x.code === 'implicit-variant' && x.data?.slot === 'Ring 2');
      expect(findings).toHaveLength(1);
      const data = findings[0].data as { variants: string[]; picked: string; base: string; path: string };
      expect(data).toMatchObject({ slot: 'Ring 2', base: 'Two-Stone Ring', picked: own.implicit, path: `items.slots[${ringAt}].text` });
      // PoB's own labels: each base's implicit, which no other of the name has.
      expect(data.variants).toHaveLength(3);
      expect(data.variants).toContain(own.implicit);
      for (const v of data.variants) expect(v).toMatch(/^\+\(12-16\)% to \w+ and \w+ Resistances$/);
      expect(findings[0].message).toContain(`so the compile filled ${own.implicit} (a note, D-435, PG-111)`);
    },
    ENGINE_TIMEOUT,
  );
});
