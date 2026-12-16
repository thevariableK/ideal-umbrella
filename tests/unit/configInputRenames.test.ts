/**
 * U-8 (the PoB2 pin v0.26.0, T-07): PoB v0.26.0 renamed Darkness to Nightguard, and its load moves a legacy
 * `reservedDarkness` config input to `reservedNightguard`, keeping a `reservedNightguard` the set already holds
 * (`pob:Classes/ConfigTab.lua#"configSet.input.reservedNightguard = configSet.input.reservedNightguard or"`). The
 * server's file readers (mirror `custom-mod-lines`) move it the same way.
 */
import { describe, it, expect } from '@jest/globals';
import { migrateConfigInputs, parsePobXml } from '../../src/services/readBack';
import { restoreConfigInputs } from '../../src/plan/savedConfig';

const file = (inputs: string) =>
  `<PathOfBuilding2>\n<Build level="90"/>\n<Config activeConfigSet="1">\n\t<ConfigSet id="1" title="Default">\n${inputs}\t</ConfigSet>\n</Config>\n</PathOfBuilding2>\n`;

describe('U-8: a legacy reservedDarkness input reads as reservedNightguard', () => {
  it('migrateConfigInputs moves the old name, keeps a new one already held, and drops the old', () => {
    expect([...migrateConfigInputs(new Map<string, unknown>([['reservedDarkness', 40], ['x', 1]]))]).toEqual([['x', 1], ['reservedNightguard', 40]]);
    expect([...migrateConfigInputs(new Map<string, unknown>([['reservedDarkness', 40], ['reservedNightguard', 25]]))]).toEqual([['reservedNightguard', 25]]);
    expect([...migrateConfigInputs(new Map<string, unknown>([['y', true]]))]).toEqual([['y', true]]);
  });

  it("the read-back's file reader reads a v0.25.0 file's reservedDarkness as reservedNightguard, typed and as written", () => {
    const set = parsePobXml(file('\t\t<Input name="reservedDarkness" number="40"/>\n')).configSets[0];
    expect(set.inputs.get('reservedNightguard')).toBe('40');
    expect(set.typed.get('reservedNightguard')).toBe(40);
    expect(set.inputs.has('reservedDarkness')).toBe(false);
  });

  it('the saved-config restore takes a saved reservedDarkness as the reservedNightguard it holds', () => {
    const xml = file('\t\t<Input name="reservedDarkness" number="40"/>\n');
    expect(restoreConfigInputs(xml, [{ id: 1, inputs: { reservedNightguard: 40 } }]).restored).toEqual([]);
  });
});
