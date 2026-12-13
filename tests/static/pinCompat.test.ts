/**
 * The compatibility check's static half (amendment 17 §12, D-535, C-74; AC-W178, AC-W179), no engine:
 *
 * - pin-compat.lua's PoB reads are fingerprinted in D-509's form and match the pin (scripts/patch-fingerprints.mjs's
 *   reader and cutter, through `node scripts/pin-compat.mjs fingerprints`); a changed line fails naming its file;
 * - the re-saves' key, `fixturesSha1`, changes when a fixture does (or the re-saver), and not with line endings;
 * - the difference of two state dumps is reported by fixture and loadout: the weapon set, each group's flags, the config
 *   inputs, the custom lines, the specs and the slots;
 * - the recorded run against v0.23.0 (tests/fixtures/pin-compat/), outside Jest because it fetched from GitHub (D-34):
 *   its old and new PoB, and every fixture and loadout measured with the weapon set and the groups included;
 * - the fixtures hold a build with a plain skill group bound to weapon set 2.
 */
import { describe, it, expect, afterAll } from '@jest/globals';
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';

const REPO = path.resolve(__dirname, '..', '..');
const MJS = path.join(REPO, 'scripts', 'pin-compat.mjs');
const POB_SRC = path.join(REPO, 'vendor', 'PathOfBuilding-PoE2', 'src');
const BUILDS = path.join(REPO, 'tests', 'fixtures', 'builds');
const ENV = { PATH: path.dirname(process.execPath), LANG: 'C', SYSTEMROOT: process.env.SYSTEMROOT ?? '' };
const tmps: string[] = [];
afterAll(() => {
  for (const t of tmps) fs.rmSync(t, { recursive: true, force: true });
});
const tmp = (): string => {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'pin-compat-static-'));
  tmps.push(t);
  return t;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

/** Evaluate an ES module snippet with pin-compat.mjs's exports in scope (`m`); it prints JSON. */
function mjs<T = Json>(body: string): T {
  const code = `import * as m from ${JSON.stringify(pathToFileURL(MJS).href)};\n${body}`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: os.tmpdir(), env: ENV, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`node exited ${r.status}: ${r.stderr}`);
  return JSON.parse(r.stdout) as T;
}

function fingerprints(src?: string): { status: number | null; result: Json } {
  const r = spawnSync(process.execPath, [MJS, 'fingerprints', '--json', ...(src ? ['--src', src] : [])], { cwd: os.tmpdir(), env: ENV, encoding: 'utf8' });
  return { status: r.status, result: JSON.parse(r.stdout) };
}

describe('the fingerprints of pin-compat.lua (D-509 form, D-535)', () => {
  it("pin-compat.lua's PoB reads match the pin's fingerprints", () => {
    const { status, result } = fingerprints();
    expect({ status, failures: result.failures }).toEqual({ status: 0, failures: [] });
    expect(result.entries).toHaveLength(1);
    const [entry] = result.entries;
    expect(entry.pg).toBe('pin-compat');
    expect(entry.test).toEqual({ file: 'tests/static/pinCompat.test.ts', case: "pin-compat.lua's PoB reads match the pin's fingerprints" });
    expect(entry.fingerprints.length).toBeGreaterThanOrEqual(10);
    for (const fp of entry.fingerprints) {
      expect({ file: fp.file, form: fp.form !== null, sha1: /^[0-9a-f]{40}$/.test(fp.sha1), ok: fp.ok }).toEqual({ file: fp.file, form: true, sha1: true, ok: true });
    }
    expect([...new Set(entry.fingerprints.map((fp: Json) => fp.form))].sort()).toEqual(['function', 'line', 'range']);
  });

  it('a changed line in a read it relies on fails, naming the file', () => {
    const root = tmp();
    const { result } = fingerprints();
    for (const f of new Set<string>(result.entries[0].fingerprints.map((fp: Json) => fp.file))) {
      fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
      fs.copyFileSync(path.join(POB_SRC, f), path.join(root, f));
    }
    const target = path.join(root, 'Classes', 'ConfigTab.lua');
    const text = fs.readFileSync(target, 'utf8');
    const edited = text.replace('self:UpdateLevel() -- enemy level handled here', 'self:UpdateLevel() -- the enemy level, handled here');
    expect(edited).not.toBe(text);
    fs.writeFileSync(target, edited);
    const changed = fingerprints(root);
    expect(changed.status).toBe(1);
    expect(changed.result.failures).toHaveLength(1);
    expect(changed.result.failures[0]).toMatch(/^pin-compat \(scripts\/pin-compat\.lua\): Classes\/ConfigTab\.lua, function ConfigTabClass:BuildModList\(\): the code changed/);
  });
});

describe("the re-saves' key (Appendix A.2)", () => {
  /** A root holding a copy of the fixture builds and the re-saver. */
  function root(): string {
    const r = tmp();
    fs.mkdirSync(path.join(r, 'tests', 'fixtures', 'builds'), { recursive: true });
    fs.mkdirSync(path.join(r, 'scripts'));
    for (const f of fs.readdirSync(BUILDS)) fs.copyFileSync(path.join(BUILDS, f), path.join(r, 'tests', 'fixtures', 'builds', f));
    fs.copyFileSync(path.join(REPO, 'scripts', 'pin-compat.lua'), path.join(r, 'scripts', 'pin-compat.lua'));
    return r;
  }
  const keyOf = (r: string): string => mjs<string>(`process.stdout.write(JSON.stringify(m.fixturesSha1(${JSON.stringify(r)})));`);

  it('changes when a fixture does, when one is added, and when the re-saver does; not with line endings', () => {
    const r = root();
    const base = keyOf(r);
    expect(base).toMatch(/^[0-9a-f]{40}$/);
    expect(keyOf(REPO)).toBe(base);

    const fixture = path.join(r, 'tests', 'fixtures', 'builds', 'weapon-set-2.xml');
    const text = fs.readFileSync(fixture, 'utf8');
    fs.writeFileSync(fixture, text.replace(/\r?\n/g, '\r\n'));
    expect(keyOf(r)).toBe(base);

    fs.writeFileSync(fixture, text.replace('level="40"', 'level="41"'));
    const edited = keyOf(r);
    expect(edited).not.toBe(base);
    fs.writeFileSync(fixture, text);
    expect(keyOf(r)).toBe(base);

    fs.writeFileSync(path.join(r, 'tests', 'fixtures', 'builds', 'zz-new.xml'), text);
    expect(keyOf(r)).not.toBe(base);
    fs.rmSync(path.join(r, 'tests', 'fixtures', 'builds', 'zz-new.xml'));

    fs.appendFileSync(path.join(r, 'scripts', 'pin-compat.lua'), '\n-- a change to the re-saver\n');
    expect(keyOf(r)).not.toBe(base);
  });
});

describe('the difference of two state dumps, by fixture and loadout (Appendix A.8)', () => {
  const state = (over: Json = {}): Json => ({
    weaponSet: 1,
    groups: [
      { label: 'Essence Drain', enabled: true, includedInCalc: true },
      { label: 'Lightning Arrow', enabled: true, includedInCalc: false },
    ],
    configPresent: ['customMods', 'enemyIsBoss'],
    configConsumed: ['customMods', 'enemyIsBoss'],
    customLines: ['+10 to Dexterity'],
    specs: [{ title: 'Main {1}', treeVersion: '0_5', nodeCount: 4 }],
    slots: { 'Weapon 1': 'Withered Wand', 'Weapon 1 Swap': 'Crude Bow' },
    ...over,
  });
  const diff = (a: Json, b: Json): Json[] => mjs(`process.stdout.write(JSON.stringify(m.diffDumps(${JSON.stringify(a)}, ${JSON.stringify(b)})));`);
  const dumpOf = (loadouts: Json): Json => ({ pob: 'x', fixtures: { 'f.xml': { load: 'ok', loadouts } } });

  it('equal states give nothing', () => {
    expect(diff(dumpOf({ Main: state() }), dumpOf({ Main: state() }))).toEqual([]);
  });

  it('each field that differs is one item, named by fixture and loadout', () => {
    const b = state({
      weaponSet: 2,
      groups: [
        { label: 'Essence Drain', enabled: true, includedInCalc: true },
        { label: 'Lightning Arrow', enabled: true, includedInCalc: true },
        { label: 'Chaos Bolt', enabled: true, includedInCalc: true, source: 'Item:1:Withered Wand' },
      ],
      configConsumed: ['enemyIsBoss'],
      customLines: [],
      specs: [{ title: 'Main {1}', treeVersion: '0_5', nodeCount: 5 }],
      slots: { 'Weapon 1': 'Withered Wand' },
    });
    const at = { fixture: 'f.xml', loadout: 'Main' };
    expect(diff(dumpOf({ Main: state(), Gone: state() }), dumpOf({ Main: b }))).toEqual([
      { ...at, field: 'weaponSet', old: 1, new: 2 },
      { ...at, field: 'groups', group: 'Lightning Arrow', old: { enabled: true, includedInCalc: false }, new: { enabled: true, includedInCalc: true } },
      { ...at, field: 'groups', removed: [], added: ['Chaos Bolt [Item:1:Withered Wand] (enabled, included)'] },
      { ...at, field: 'configConsumed', removed: ['customMods'], added: [] },
      { ...at, field: 'customLines', removed: ['+10 to Dexterity'], added: [] },
      { ...at, field: 'specs', spec: 1, old: { title: 'Main {1}', treeVersion: '0_5', nodeCount: 4 }, new: { title: 'Main {1}', treeVersion: '0_5', nodeCount: 5 } },
      { ...at, field: 'slots', slot: 'Weapon 1 Swap', old: 'Crude Bow', new: '(empty)' },
      { fixture: 'f.xml', loadout: 'Gone', field: 'loadout', old: 'present', new: 'absent' },
    ]);
  });

  it('a load that changes is an item of its fixture', () => {
    const a = { pob: 'x', fixtures: { 'f.xml': { load: 'ok', loadouts: {} } } };
    const b = { pob: 'y', fixtures: { 'f.xml': { load: 'refused: the conversion popup opened' } } };
    expect(diff(a, b)).toEqual([{ fixture: 'f.xml', field: 'load', old: 'ok', new: 'refused: the conversion popup opened' }]);
  });
});

describe('AC-W179: the recorded run against v0.23.0 (tests/fixtures/pin-compat/)', () => {
  const report = JSON.parse(fs.readFileSync(path.join(REPO, 'tests', 'fixtures', 'pin-compat', 'v0.23.0-v0.23.1.json'), 'utf8'));
  const text = fs.readFileSync(path.join(REPO, 'tests', 'fixtures', 'pin-compat', 'v0.23.0-v0.23.1.txt'), 'utf8');

  it('old is v0.23.0 staged with fetch-pob.mjs, new the pin; no machine path is kept', () => {
    expect(report.old).toEqual({ tree: 'a staged tree, .../PathOfBuilding-PoE2', pob: '0.23.0' });
    expect(report.new).toEqual({ tree: 'vendor/PathOfBuilding-PoE2 (the pin)', pob: '0.23.1' });
    expect(text.split('\n').slice(0, 3)).toEqual([
      'old: a staged tree, .../PathOfBuilding-PoE2 (PoB 0.23.0)',
      'new: vendor/PathOfBuilding-PoE2 (the pin) (PoB 0.23.1)',
      `fixtures: ${report.fixtures.length}; judgment items: ${report.items.length}`,
    ]);
    expect(JSON.stringify(report)).not.toMatch(/[A-Za-z]:\\\\|\/(?:home|Users|tmp)\//);
  });

  it('every fixture and loadout was measured on both, with the weapon set and the groups included among the fields', () => {
    expect(report.fixtures).toContain('weapon-set-2.xml');
    for (const side of ['old', 'new']) {
      expect(Object.keys(report.states[side].fixtures).sort()).toEqual([...report.fixtures].sort());
      for (const [fixture, f] of Object.entries(report.states[side].fixtures as Record<string, Json>)) {
        if (f.load !== 'ok') continue;
        for (const [loadout, s] of Object.entries(f.loadouts as Record<string, Json>)) {
          expect({ side, fixture, loadout, weaponSet: typeof s.weaponSet, groups: s.groups.every((g: Json) => typeof g.includedInCalc === 'boolean') })
            .toEqual({ side, fixture, loadout, weaponSet: 'number', groups: true });
        }
      }
    }
    const ws2 = report.states.old.fixtures['weapon-set-2.xml'].loadouts;
    expect(ws2['Main {1}'].groups.map((g: Json) => g.includedInCalc)).toEqual([true, false]);
    expect(ws2['Swap {2}'].groups.map((g: Json) => g.includedInCalc)).toEqual([true, true]);
  });

  it('each difference it reports is a line by fixture and loadout (v0.23.1 changed nothing these states see: trade requests and two skill data files)', () => {
    expect(report.items).toEqual([]);
    expect(text.trim().split('\n')).toHaveLength(3 + report.items.length);
  });
});

describe('the fixtures hold a build with a skill group bound to weapon set 2 (D-535)', () => {
  it('weapon-set-2.xml: a plain group in Weapon 1 Swap, one loadout on each weapon set', () => {
    const xml = fs.readFileSync(path.join(BUILDS, 'weapon-set-2.xml'), 'utf8');
    expect(xml).toMatch(/<Skill (?![^>]*source=)[^>]*slot="Weapon 1 Swap"/);
    expect(xml).toContain('<ItemSet id="1" title="Main {1}" useSecondWeaponSet="false">');
    expect(xml).toContain('<ItemSet id="2" title="Swap {2}" useSecondWeaponSet="true">');
  });
});
