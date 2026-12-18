/**
 * The file dialect and the compatibility check on the pin (amendment 17 §12, D-535, C-74; AC-W178, AC-W179). They need
 * LuaJIT, the pinned checkout and the export, as the export's tests do: registered with `exportDescribe`, skipped under
 * `POB_SKIP_ENGINE=1`. Every run of `scripts/pin-compat.mjs` is from a temporary cwd, its PoB children from temporary
 * builds and state folders.
 *
 * - the re-saves: PoB's own load and save of each fixture build, kept beside the export under its key and the fixtures'
 *   hash (Appendix A.2);
 * - the dialect (AC-W178): each fixture and its re-save give our readers the same model (tests/helpers/dialect.ts, its
 *   layout rules named there), but for the changes PoB's own load makes to a file's content, each named below;
 * - the ignored-attribute list: the committed list is the pin's, and its difference from another list is what the
 *   report shows;
 * - the check (AC-W179): the pin against itself reports nothing; it sees the weapon-set-2 fixture's swap-bound group;
 * - the idempotence test: each fixture against its own re-save on the pin, `slot`'s lost meaning its known miss.
 */
import { expect, it, beforeAll, afterAll } from '@jest/globals';
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { exportDescribe, exportDir, exportPobData, REPO } from '../helpers/export';
import { dialectModel, modelDiff, DIALECT_RULES } from '../helpers/dialect';
import { loadReaderGameData } from '../../src/services/fileReader';
import { parsePobXml, loadoutsOf } from '../../src/services/readBack';
import { TreeService } from '../../src/services/treeService';
import type { BuildService } from '../../src/services/buildService';

const MJS = path.join(REPO, 'scripts', 'pin-compat.mjs');
const BUILDS = path.join(REPO, 'tests', 'fixtures', 'builds');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pin-compat-int-'));
afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

/** `node scripts/pin-compat.mjs <args> --json` from a temporary cwd: its exit code and its JSON. */
function run(args: string[]): { status: number | null; result: Json; stderr: string } {
  const r = spawnSync(process.execPath, [MJS, ...args, '--json'], { cwd: TMP, env: process.env, encoding: 'utf8', timeout: 900000, maxBuffer: 64 * 1024 * 1024 });
  let result: Json = null;
  try {
    result = JSON.parse(r.stdout);
  } catch {
    throw new Error(`pin-compat ${args.join(' ')} exited ${r.status} without JSON: ${r.stderr.slice(-2000)}`);
  }
  return { status: r.status, result, stderr: r.stderr };
}

const FIXTURES = fs.readdirSync(BUILDS).filter((f) => f.endsWith('.xml')).sort();

/**
 * The changes PoB's own load and save make to a fixture's content, by fixture: each a model path (a prefix) and why.
 * They are not the dialect: PoB reads the file as written and saves what it then holds. Any other difference fails.
 */
const CONTENT_CHANGES: Record<string, Array<{ path: string; why: string }>> = {
  'imported-character.xml': [
    { path: 'loadouts.Endgame.itemSet.slots.Gloves', why: "PG-110: PoB's load drops an item on a base the pin lacks (Runemastered Plated Mitts); the file reader puts it in `left`" },
    { path: 'loadouts.Endgame.itemSet.active.Gloves', why: 'the same dropped item' },
    // PG-109's Boots entry went in the v0.26.0 upgrade: v0.26.0's load counts the rune line, so the soul-core boots'
    // <ModRange> copies (numbered with it) land on their own lines and the rolls stay put.
    // The Parry clamp's entry went too: 1.0's Parry has 40 levels (`pob:Data/Skills/other.lua#"skills["ParryPlayer"] = {"`),
    // not one, so the plain copy's 20 is saved as 20.
    { path: 'loadouts.Endgame.skillSet.groups.3.gems.0.level', why: "since PoB v0.24.0 a granted skill's level is the highest its item's grant allows the character (T-08): the Purity of Ice copy PoB adopts as the Shrine Sceptre's granted group (the `adopted` rule) is saved at 4, not 20" },
    { path: 'loadouts.Endgame.skillSet.groups.3.gems.0.quality', why: "PG-114: PoB gives a granted skill quality 0 on every calculation, so the adopted Purity of Ice copy's 5 is saved as 0 (the bridge's patch gives it the sceptre's quality; the re-save is vanilla PoB's)" },
  ],
  'pg106-purity-copy.xml': [
    { path: 'loadouts.Default.skillSet.groups.9.gems.0.level', why: "since PoB v0.24.0 a granted skill's level is the highest its item's grant allows the character (T-08): the Purity of Ice copy PoB adopts as the sceptre's granted group is saved at 3, not 20" },
  ],
  'pg106-switched.xml': [
    { path: 'loadouts.Default.skillSet.groups.10.gems.0.level', why: "since PoB v0.24.0 a granted skill's level is the highest its item's grant allows the character (T-08): the Purity of Ice copy PoB adopts as the sceptre's granted group is saved at 3, not 20" },
  ],
  'no-tree-version.xml': [
    {
      path: 'loadouts.Default.spec.treeVersion',
      why:
        "a finding: PoB reads a spec with no treeVersion as its default tree, 0_1 (Classes/TreeTab.lua, `node.attrib.treeVersion or defaultTreeVersion`), and saves 0_1; our readers read none (read-back's '', the file reader refuses it, the tree service served the newest). Left to D-530/D-531's readers, not changed here",
    },
  ],
  'pg109-pob-copies.xml': [
    { path: 'loadouts.Default.itemSet.slots.Weapon 1.rolls', why: "PG-109: PoB's load misnumbers the wand's <ModRange> copies across its rune lines, so the saved rolls move (the bridge's patch fixes it; the re-save is vanilla PoB's)" },
  ],
};

/** The start nodes of every tree the pin serves, as the file reader finds them (the `starts` rule). */
async function startNodes(versions: readonly string[]): Promise<Set<number>> {
  const trees = new TreeService({} as BuildService, exportPobData());
  const out = new Set<number>();
  for (const v of versions) {
    const tree = await trees.getTreeData(v);
    for (const [id, node] of tree.nodes) if (node.isClassStart || node.isAscendancyStart) out.add(Number(id));
  }
  return out;
}

exportDescribe('the re-saves (amendment 17 §12, Appendix A.2)', () => {
  let resave: Json;
  beforeAll(() => {
    const r = run(['resave']);
    expect(r.status).toBe(0);
    resave = r.result;
  }, 900000);

  it("live under the export's key and the fixtures' hash, one per fixture PoB takes", () => {
    const m = resave.manifest;
    expect(path.dirname(path.dirname(resave.dir))).toBe(exportDir());
    expect(path.basename(path.dirname(resave.dir))).toBe('resaves');
    expect(path.basename(resave.dir)).toBe(m.fixturesSha1);
    expect(m.exportKey).toBe(path.basename(exportDir()));
    expect(Object.keys(m.fixtures).sort()).toEqual(FIXTURES);
    // PoB refuses only the build on a tree version it doesn't ship (its conversion popup, D-531's listed change).
    const refused = Object.entries(m.fixtures as Record<string, Json>).filter(([, f]) => f.status !== 'ok').map(([n]) => n);
    expect(refused).toEqual(['tree-3_26.xml']);
    for (const name of FIXTURES.filter((f) => !refused.includes(f))) {
      expect({ name, saved: fs.readFileSync(path.join(resave.dir, name), 'utf8').startsWith('<?xml') }).toEqual({ name, saved: true });
    }
  });

  it('a second run finds them fresh', () => {
    const r = run(['resave']);
    expect(r.result.state).toBe('fresh');
    expect(r.result.dir).toBe(resave.dir);
  });
});

exportDescribe('AC-W178: each fixture and its re-save give our readers the same model (D-535)', () => {
  let dir: string;
  let manifest: Json;
  let starts: Set<number>;
  beforeAll(async () => {
    const r = run(['resave']);
    dir = r.result.dir;
    manifest = r.result.manifest;
    starts = await startNodes(loadReaderGameData(exportPobData()).treeVersions);
  }, 900000);

  it('the layout rules are named', () => {
    expect([...DIALECT_RULES]).toEqual(['nodes', 'starts', 'item', 'granted', 'adopted', 'gem', 'defaults']);
  });

  it.each(FIXTURES.filter((f) => f !== 'tree-3_26.xml'))('%s', (name) => {
    expect(manifest.fixtures[name].status).toBe('ok');
    const data = loadReaderGameData(exportPobData());
    const fixture = fs.readFileSync(path.join(BUILDS, name), 'utf8');
    const resaved = fs.readFileSync(path.join(dir, name), 'utf8');
    const a = dialectModel(fixture, data, starts, resaved);
    const b = dialectModel(resaved, data, starts, fixture);
    const known = CONTENT_CHANGES[name] ?? [];
    const diffs = modelDiff(a, b);
    const unexplained = diffs.filter((d) => !known.some((k) => d.path === k.path || d.path.startsWith(`${k.path}.`)));
    expect(unexplained).toEqual([]);
    // Each named change still happens: when PoB stops making it, its entry goes.
    for (const k of known) expect({ change: k.path, seen: diffs.some((d) => d.path === k.path || d.path.startsWith(`${k.path}.`)) }).toEqual({ change: k.path, seen: true });
  });

  it("the weapon-set-2 fixture's swap-bound group reads the same from the re-save: its slot and both item sets' weapon flags", () => {
    const loadouts = loadoutsOf(parsePobXml(fs.readFileSync(path.join(dir, 'weapon-set-2.xml'), 'utf8')));
    expect([...loadouts.keys()]).toEqual(['Main {1}', 'Swap {2}']);
    expect(loadouts.get('Main {1}')!.itemSet!.useSecondWeaponSet).toBe(false);
    expect(loadouts.get('Swap {2}')!.itemSet!.useSecondWeaponSet).toBe(true);
    const plain = loadouts.get('Swap {2}')!.skillSet!.groups.filter((g) => g.source === '');
    expect(plain.map((g) => [g.gems[0].name, g.slot])).toEqual([['Essence Drain', ''], ['Lightning Arrow', 'Weapon 1 Swap']]);
  });
});

exportDescribe('the ignored-attribute list (D-535)', () => {
  let list: Json;
  beforeAll(() => {
    const r = run(['ignored']);
    expect(r.status).toBe(0);
    list = r.result;
  }, 900000);

  it('the committed list, data/pob/ignored-attributes.json, is the pin\'s', () => {
    const committed = JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'pob', 'ignored-attributes.json'), 'utf8'));
    expect(list).toEqual(committed);
    const pin = JSON.parse(fs.readFileSync(path.join(REPO, 'pob-pin.json'), 'utf8'));
    expect(list.pin).toEqual({ tag: pin.tag, commit: pin.commit });
  });

  it('lists what PoB writes that the readers never read, and not what they read', () => {
    expect(list.ignored).toEqual(expect.arrayContaining(['PathOfBuilding2/Notes', 'PathOfBuilding2/Build/PlayerStat@stat', 'PathOfBuilding2/Tree/Spec@classId']));
    for (const read of ['PathOfBuilding2/Items/ItemSet@weaponSet', 'PathOfBuilding2/Skills/SkillSet/Skill@set3', 'PathOfBuilding2/Skills/SkillSet/Skill@slot', 'PathOfBuilding2/Tree/Spec@nodes', 'PathOfBuilding2/Items/Item@#text']) {
      expect(list.ignored).not.toContain(read);
    }
  });

  it('against another list it shows only the difference, and exits 1', () => {
    const other = path.join(TMP, 'old-ignored.json');
    // PoB v0.24.0 wrote <Items useSecondWeaponSet>, which v0.25.0 writes as weaponSet: an old pin's list held it.
    const changed = { ...list, ignored: [...list.ignored.filter((e: string) => e !== 'PathOfBuilding2/Notes'), 'PathOfBuilding2/Items@useSecondWeaponSet'] };
    fs.writeFileSync(other, JSON.stringify(changed));
    const r = run(['ignored', '--against', other]);
    expect(r.status).toBe(1);
    expect({ removed: r.result.removed, added: r.result.added }).toEqual({ removed: ['PathOfBuilding2/Items@useSecondWeaponSet'], added: ['PathOfBuilding2/Notes'] });
    const same = path.join(TMP, 'same-ignored.json');
    fs.writeFileSync(same, JSON.stringify(list));
    expect(run(['ignored', '--against', same]).status).toBe(0);
  });
});

exportDescribe('AC-W179: the compatibility check on the pin against itself (D-535)', () => {
  let report: Json;
  let status: number | null;
  beforeAll(() => {
    const r = run(['check']);
    status = r.status;
    report = r.result;
  }, 900000);

  it('reports nothing, over every fixture', () => {
    expect({ status, items: report.items }).toEqual({ status: 0, items: [] });
    expect(report.fixtures).toEqual(FIXTURES);
    expect(report.old.pob).toBe(report.new.pob);
  });
});

exportDescribe("AC-W179: the check sees a group's weapon-set binding lost, by fixture and loadout (S-8 K7)", () => {
  // v0.25.0 still writes a plain group's `slot` but no longer binds the group to that slot's weapon set (D-426). U-11:
  // from PoB v0.24.0 the binding is the group's own set1/set2, which PoB sets after a calculation to the one set the
  // group's skill can be used on (`pob:Classes/SkillsTab.lua#SkillsTabClass:ReconcileSocketGroupWeaponSets`): the
  // weapon-set-2 fixture's Lightning Arrow, saved before v0.24.0 with no set1/set2, goes to set 2, where the bow is. A
  // copy of the pin whose calculation never does that stands in for a lost binding: the pin against it must name the
  // group's weapon set, by fixture and loadout. (Every group is in the calculation now, one on the other set in that
  // set's own context, so `includedInCalc` no longer shows the binding.)
  let report: Json;
  let status: number | null;
  beforeAll(() => {
    const pin = path.join(REPO, 'vendor', 'PathOfBuilding-PoE2');
    const lost = path.join(TMP, 'lost-slot', 'PathOfBuilding-PoE2');
    fs.cpSync(pin, lost, { recursive: true, filter: (src) => path.basename(src) !== '.git' && path.basename(src) !== '.pob-export' });
    const calcsTab = path.join(lost, 'src', 'Classes', 'CalcsTab.lua');
    const text = fs.readFileSync(calcsTab, 'utf8');
    const reconcile = 'if self.build.skillsTab:ReconcileSocketGroupWeaponSets(self.mainEnv, validateWeaponSets) then';
    const edited = text.replace(reconcile, reconcile.replace('if ', 'if false and '));
    expect(edited).not.toBe(text);
    fs.writeFileSync(calcsTab, edited);
    const r = run(['check', '--new', lost]);
    status = r.status;
    report = r.result;
  }, 900000);

  it("names the swap-bound group on each loadout: on both weapon sets now, by fixture and loadout", () => {
    expect(status).toBe(1);
    for (const loadout of ['Main {1}', 'Swap {2}']) {
      expect(report.items).toContainEqual({
        fixture: 'weapon-set-2.xml',
        loadout,
        field: 'groups',
        group: 'Lightning Arrow',
        old: { enabled: true, includedInCalc: true, weaponSet: 2 },
        new: { enabled: true, includedInCalc: true, weaponSet: 'both' },
      });
    }
    for (const item of report.items) expect({ fixture: typeof item.fixture, loadout: typeof item.loadout }).toEqual({ fixture: 'string', loadout: 'string' });
    expect(report.new.tree).toBe('a staged tree, .../PathOfBuilding-PoE2');
  });
});

exportDescribe('the compatibility state (Appendix A.8)', () => {
  let state: Json;
  beforeAll(() => {
    const code = `import { dump } from ${JSON.stringify(new URL(`file:///${MJS.replace(/\\/g, '/')}`).href)};
      process.stdout.write(JSON.stringify(dump([{ name: 'weapon-set-2.xml', file: ${JSON.stringify(path.join(BUILDS, 'weapon-set-2.xml'))} }])));`;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: TMP, env: process.env, encoding: 'utf8', timeout: 600000 });
    if (r.status !== 0) throw new Error(r.stderr);
    state = JSON.parse(r.stdout).fixtures['weapon-set-2.xml'];
  }, 600000);

  it('per loadout: the weapon set the calculation uses, and the swap-bound group on set 2 (U-11: included in both)', () => {
    expect(state.load).toBe('ok');
    expect(Object.keys(state.loadouts)).toEqual(['Main {1}', 'Swap {2}']);
    const main = state.loadouts['Main {1}'];
    const swap = state.loadouts['Swap {2}'];
    expect([main.weaponSet, swap.weaponSet]).toEqual([1, 2]);
    // U-11: each group's weapon set (PoB v0.24.0's set1/set2): Lightning Arrow on set 2, where PoB moves it (the bow is
    // there), and the bow's default attack (U-10) on set 2 too; every group is in the calculation, one on the other set
    // in that set's own context (`pob:Modules/CalcSetup.lua#replaceWeaponSetActiveSkills`).
    const flags = (s: Json) => s.groups.map((g: Json) => [g.label, g.enabled, g.includedInCalc, g.weaponSet]);
    const groups = [['Essence Drain', true, true, 'both'], ['Lightning Arrow', true, true, 2], ['Bow Shot', true, true, 2]];
    expect(flags(main)).toEqual(groups);
    expect(flags(swap)).toEqual(groups);
  });

  it("the config consumed against present, the custom lines, the specs and the slots; no figures", () => {
    const s = state.loadouts['Swap {2}'];
    expect(Object.keys(s).sort()).toEqual(['configConsumed', 'configPresent', 'customLines', 'groups', 'removedGroups', 'slots', 'specs', 'weaponSet']);
    // U-6 (the v0.26.0 upgrade, T-05): the groups PoB sets aside (`<Skill removed="true">`); this fixture has none.
    expect(s.removedGroups).toEqual([]);
    expect(s.configPresent).toEqual(expect.arrayContaining(['conditionEnemyPoisoned']));
    expect(s.configConsumed).toEqual(expect.arrayContaining(['conditionEnemyPoisoned']));
    expect(s.configConsumed.every((k: string) => s.configPresent.includes(k))).toBe(true);
    // U-3: PoB 0.24's load moves the file's customMods input into a custom modifier block, so it is no input, and the
    // lines still apply.
    expect(s.configPresent).not.toContain('customMods');
    expect(s.customLines).toEqual(['+10 to Dexterity', '+5% to Fire Resistance']);
    expect(s.specs).toEqual([{ title: 'Main {1}', treeVersion: '0_5', nodeCount: 4 }, { title: 'Swap {2}', treeVersion: '0_5', nodeCount: 4 }]);
    expect(s.slots).toEqual({ 'Weapon 1': 'Withered Wand', 'Weapon 1 Swap': 'Crude Bow' });
  });
});

exportDescribe('U-6 (the v0.26.0 upgrade, T-05): the compatibility state names the groups PoB sets aside', () => {
  // PG-125: PoB v0.26.0's load of the importer fixture carries a plain Parry copy over as the buckler's default attack
  // and sets the buckler's old item group aside, its Heft with it (`<Skill removed="true">`), keyed by the old source,
  // slot and skill (`pob:Modules/CalcSetup.lua#"local function getGrantedSkillGroupKey(source, slot, skillId)"`).
  let state: Json;
  beforeAll(() => {
    const code = `import { dump } from ${JSON.stringify(new URL(`file:///${MJS.replace(/\\/g, '/')}`).href)};
      process.stdout.write(JSON.stringify(dump([{ name: 'imported-character.xml', file: ${JSON.stringify(path.join(BUILDS, 'imported-character.xml'))} }])));`;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: TMP, env: process.env, encoding: 'utf8', timeout: 600000 });
    if (r.status !== 0) throw new Error(r.stderr);
    state = JSON.parse(r.stdout).fixtures['imported-character.xml'];
  }, 600000);

  it("lists the importer fixture's set-aside Heft by its source, slot and skill, and keeps it out of the groups", () => {
    expect(state.load).toBe('ok');
    const loadout = state.loadouts['(as loaded)'];
    expect(loadout.removedGroups).toEqual(['Heft [Item:2:Bastion Guard, Leather Buckler, Weapon 2, ParryPlayer]']);
    expect(loadout.groups.filter((g: Json) => String(g.label).includes('Heft'))).toEqual([]);
  });
});

exportDescribe("the idempotence test: each fixture against its re-save on the pin, `slot`'s lost meaning its known miss (D-535)", () => {
  // Revision 0's form, kept only as this test. Both sides load on one pin, so a form that pin reads differently compares
  // equal by construction: its known miss is `slot`. A plain group's `slot` bound it to a weapon set until v0.25.0,
  // which still writes `slot` but no longer gives it that meaning (D-426), while this comparison stayed empty (S-6 S1 §3,
  // S-8 K7). The check, old pin against new, is what sees it: the weapon-set-2 fixture's swap-bound group.
  let r: Json;
  beforeAll(() => {
    r = run(['idempotence']).result;
  }, 900000);

  it('no fixture changes state through its own re-save', () => {
    expect(r.items).toEqual([]);
    expect(r.fixtures).toEqual(FIXTURES.filter((f) => f !== 'tree-3_26.xml'));
    expect(r.refused.map((f: Json) => f.name)).toEqual(['tree-3_26.xml']);
  });

  it("the known miss: the re-save still writes the swap-bound group's `slot`, which this comparison can't tell the meaning of", () => {
    const saved = fs.readFileSync(path.join(r.dir, 'weapon-set-2.xml'), 'utf8');
    expect(saved).toMatch(/<Skill [^>]*slot="Weapon 1 Swap"/);
  });
});
