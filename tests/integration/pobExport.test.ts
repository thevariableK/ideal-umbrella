/**
 * The PoB data export on the pin (amendment 17 §6, D-529, C-67; AC-W167, AC-W168). These need LuaJIT and the pinned
 * checkout, as the engine tests do: registered with `exportDescribe`, skipped under `POB_SKIP_ENGINE=1`.
 *
 * - every section is written, under the expected key; two runs give the same bytes;
 * - a section made to fail is reported by name and the others are written;
 * - a stale export is regenerated after the handshake (the handshake not waiting on it) and by Jest's setup;
 * - the shape checks pass on the pin, and each fails naming its section on a copy of the export that breaks it;
 * - the committed profile regenerates identically;
 * - what the readers will need holds: the latest tree's jewel sockets are C-46's, links go both ways, the engine's
 *   0_5 graph holds Ritualist's nodes 30100 and 38813 (v0.23.1's lacked them), the call literals are the source scan's
 *   (D-336).
 */
import { expect, it, afterAll, beforeAll } from '@jest/globals';
import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import { exportDescribe, exportDir, REPO } from '../helpers/export';
import { PobExport, expectedExportKey, readExportStatus, type ExportReport } from '../../src/engine/pobExport';
import { readPin } from '../../src/engine/pinCheck';
import { pobSourceScan } from '../../src/engine/pobSourceNames';
import { TREE_JEWEL_SOCKETS } from '../../src/server/toolSchemas';
import { startTestServer } from '../helpers/server';
import { ensureExport } from '../setup/global';

const EXPORT_MJS = path.join(REPO, 'scripts', 'pob-export.mjs');
const PROFILE_MJS = path.join(REPO, 'scripts', 'pob-export-profile.mjs');
const POB_SRC = path.join(REPO, 'vendor', 'PathOfBuilding-PoE2', 'src');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pob-export-int-'));
afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));

const readJson = <T = any>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T;
const imp = (file: string, names: string) => `import { ${names} } from ${JSON.stringify(pathToFileURL(file).href)};`;
function mjs<T = unknown>(code: string): T {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: TMP, env: process.env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`node exited ${r.status}: ${r.stderr}`);
  return JSON.parse(r.stdout) as T;
}
/** Run scripts/pob-export.mjs into `out` from a temporary cwd. */
function runExport(out: string, extra: string[] = []): { status: number | null; result: any } {
  const r = spawnSync(process.execPath, [EXPORT_MJS, '--json', '--out', out, ...extra], { cwd: TMP, env: process.env, encoding: 'utf8', timeout: 600000 });
  return { status: r.status, result: JSON.parse(r.stdout.trim().split('\n').pop() ?? 'null') };
}
const filesOf = (dir: string) => fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();

/** A copy of the current export whose key.json names another commit, current.json pointing at it: a stale export. */
function staleCopy(name: string): string {
  const out = path.join(TMP, name);
  const src = exportDir();
  const key = path.basename(src);
  fs.mkdirSync(path.join(out, key), { recursive: true });
  for (const f of filesOf(src)) fs.copyFileSync(path.join(src, f), path.join(out, key, f));
  const k = readJson(path.join(out, key, 'key.json'));
  fs.writeFileSync(path.join(out, key, 'key.json'), JSON.stringify({ ...k, commit: '0'.repeat(40) }));
  fs.writeFileSync(path.join(out, 'current.json'), JSON.stringify({ key }));
  return out;
}

exportDescribe('the PoB data export on the pin (AC-W167)', () => {
  let report: ExportReport;
  beforeAll(() => {
    report = readJson<ExportReport>(path.join(exportDir(), 'report.json'));
  });

  it('writes every section under the expected key', () => {
    const meta = readJson(path.join(exportDir(), 'meta.json'));
    const trees = meta.treeVersionList as string[];
    expect(trees).toEqual(['0_1', '0_2', '0_3', '0_4', '0_5', '1_0']);
    expect(meta.latestTreeVersion).toBe('1_0');
    expect(meta.pobVersion).toBe(readPin(REPO).version);
    const sections = ['meta', ...trees.map((v) => `tree-${v}`), 'bases', 'gems', 'skills', 'uniques', 'socketables', 'config-options', 'misc', 'quests'];
    expect(report.order).toEqual(sections);
    expect(report.failed).toEqual([]);
    for (const s of sections) {
      expect(report.sections[s].status).toBe('ok');
      expect(fs.existsSync(path.join(exportDir(), `${s}.json`))).toBe(true);
    }
    const expected = expectedExportKey(REPO, readPin(REPO).commit);
    expect(readJson(path.join(exportDir(), 'key.json'))).toEqual(expected.key);
    expect(path.basename(exportDir())).toBe(expected.name);
    expect(readExportStatus({ root: REPO, commit: readPin(REPO).commit }).state).toBe('fresh');
  });

  it('gives the same bytes on two runs', () => {
    const a = path.join(TMP, 'run-a');
    const b = path.join(TMP, 'run-b');
    expect(runExport(a, ['--force']).status).toBe(0);
    expect(runExport(b, ['--force']).status).toBe(0);
    const name = expectedExportKey(REPO, readPin(REPO).commit).name;
    const files = filesOf(path.join(a, name));
    expect(files).toEqual(filesOf(path.join(b, name)));
    expect(files).toEqual(filesOf(exportDir()));
    for (const f of files) {
      const bytes = fs.readFileSync(path.join(a, name, f));
      expect(bytes.equals(fs.readFileSync(path.join(b, name, f)))).toBe(true);
      expect(bytes.equals(fs.readFileSync(path.join(exportDir(), f)))).toBe(true);
    }
    // Keys sorted, one line: re-serializing a section changes nothing.
    const tree = fs.readFileSync(path.join(a, name, 'tree-0_5.json'), 'utf8');
    expect(tree.endsWith('}\n')).toBe(true);
    expect(tree.split('\n')).toHaveLength(2);
  });

  it('reports a section made to fail by name and writes the others', () => {
    const out = path.join(TMP, 'failing');
    const { status, result } = runExport(out, ['--fail-sections', 'bases,tree-0_3']);
    expect(status).toBe(2);
    expect(result.state).toBe('written');
    expect(result.failed).toEqual(['tree-0_3', 'bases']);
    expect(result.problems).toEqual(expect.arrayContaining([
      'section tree-0_3 failed: made to fail (POB_EXPORT_FAIL_SECTIONS)',
      'section bases failed: made to fail (POB_EXPORT_FAIL_SECTIONS)',
    ]));
    const dir = result.dir as string;
    const r = readJson<ExportReport>(path.join(dir, 'report.json'));
    expect(r.sections.bases).toEqual({ status: 'failed', error: 'made to fail (POB_EXPORT_FAIL_SECTIONS)' });
    expect(fs.existsSync(path.join(dir, 'bases.json'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'tree-0_3.json'))).toBe(false);
    for (const s of r.order.filter((x) => x !== 'bases' && x !== 'tree-0_3')) {
      expect(r.sections[s].status).toBe('ok');
      expect(fs.readFileSync(path.join(dir, `${s}.json`)).equals(fs.readFileSync(path.join(exportDir(), `${s}.json`)))).toBe(true);
    }
    // The base check can't run without its section, and says so naming it.
    expect(r.checks.find((c) => c.check === 'base names resolve')).toEqual({ check: 'base names resolve', section: 'bases', ok: false, failures: ['the bases section is missing'] });
  });

  it("is regenerated after the handshake when stale, the handshake not waiting; a reader called meanwhile waits for it", async () => {
    const out = staleCopy('stale-server');
    const commit = readPin(REPO).commit;
    expect(readExportStatus({ root: REPO, commit, exportDir: out }).state).toBe('stale');
    const gate = new PobExport({ root: REPO, commit, exportDir: out, env: process.env, spawn, nodePath: process.execPath });
    const srv = await startTestServer({ pobExport: gate });
    try {
      // The handshake is done; the regeneration (seconds) isn't.
      expect(readExportStatus({ root: REPO, commit, exportDir: out }).state).toBe('stale');
      const r = (await srv.client.callTool({ name: 'compare_trees', arguments: { build1: 'grenadator.xml', build2: 'grenadator.xml' } })) as { isError?: boolean; content: Array<{ text: string }> };
      expect(r.content[0].text).not.toMatch(/is disabled/);
      expect(readExportStatus({ root: REPO, commit, exportDir: out }).state).toBe('fresh');
      expect((await gate.start()).state).toBe('ready');
    } finally {
      await srv.close();
    }
  });

  it("is regenerated by Jest's setup when stale", () => {
    const out = staleCopy('stale-setup');
    const commit = readPin(REPO).commit;
    expect(readExportStatus({ root: REPO, commit, exportDir: out }).state).toBe('stale');
    expect(ensureExport(['--out', out])).toBe('ok');
    expect(readExportStatus({ root: REPO, commit, exportDir: out }).state).toBe('fresh');
    // The stale folder was replaced, not kept beside the new one.
    expect(fs.readdirSync(out).sort()).toEqual([expectedExportKey(REPO, commit).name, 'current.json'].sort());
  });
});

exportDescribe("the export's checks and profile (AC-W168)", () => {
  it('the shape checks pass on the pin', () => {
    const report = readJson<ExportReport>(path.join(exportDir(), 'report.json'));
    expect(report.checks.map((c) => [c.check, c.section, c.ok, c.failures])).toEqual([
      ['base names resolve', 'bases', true, []],
      ['bridge config vars exist', 'config-options', true, []],
      ['fixture config vars exist', 'config-options', true, []],
      ['overlay socketable fields exist', 'socketables', true, []],
    ]);
  });

  it('each fails naming its section on a copy of the export that breaks it', () => {
    const failing = mjs<Array<[string, string, string]>>(`${imp(PROFILE_MJS, 'readExport, collectInventory, shapeChecks')}
      const inv = collectInventory();
      const run = (mutate, extraVar) => {
        const exp = readExport(${JSON.stringify(exportDir())});
        mutate(exp.sections);
        if (extraVar) inv.configVars.fixtures.set(extraVar, { files: new Set(['tests/fixtures/plans/x/plan.json']) });
        const f = shapeChecks(exp, inv).filter((c) => !c.ok);
        if (extraVar) inv.configVars.fixtures.delete(extraVar);
        return f.map((c) => [c.check, c.section, c.failures[0]]);
      };
      process.stdout.write(JSON.stringify([
        ...run((s) => { delete s.bases.byName['Corona Amulet']; delete s.bases.byKey['Corona Amulet']; }),
        ...run((s) => { s['config-options'].options = s['config-options'].options.filter((o) => o.var !== 'enemyLightningResist'); }),
        ...run(() => undefined, 'conditionNoSuchThing'),
        ...run((s) => { for (const slots of Object.values(s.socketables.socketables)) for (const e of Object.values(slots)) delete e.tradeHashes; }),
      ]));`);
    expect(failing).toEqual([
      ['base names resolve', 'bases', '"Corona Amulet" (in src/plan/checks/v1.ts) resolves to no base'],
      ['bridge config vars exist', 'config-options', expect.stringMatching(/^"enemyLightningResist" \(in .*pob-api\/API\/Compile\.lua.*\) is no config option$/)],
      ['fixture config vars exist', 'config-options', '"conditionNoSuchThing" (in tests/fixtures/plans/x/plan.json) is no config option'],
      ['overlay socketable fields exist', 'socketables', '"tradeHashes" (written by pob-api/API/Overlay.lua) is a field no PoB rune entry carries'],
    ]);
  });

  it('the committed profile regenerates identically', () => {
    const r = spawnSync(process.execPath, [PROFILE_MJS], { cwd: TMP, env: process.env, encoding: 'utf8' });
    expect(r.stdout).toBe(`${path.join('data', 'pob', 'export-profile.json')} matches the export\n`);
    expect(r.status).toBe(0);
    const text = mjs<string>(`${imp(PROFILE_MJS, 'readExport, collectInventory, buildProfile, profileText')}
      process.stdout.write(JSON.stringify(profileText(buildProfile(readExport(${JSON.stringify(exportDir())}), collectInventory()))));`);
    expect(text).toBe(fs.readFileSync(path.join(REPO, 'data', 'pob', 'export-profile.json'), 'utf8').replace(/\r\n/g, '\n'));
  });
});

exportDescribe('what the readers will read (D-530)', () => {
  it("the latest tree's jewel sockets are add_item's (C-46), and the profile holds them", () => {
    const meta = readJson(path.join(exportDir(), 'meta.json'));
    const tree = readJson(path.join(exportDir(), `tree-${meta.latestTreeVersion}.json`));
    expect(tree.jewelSockets).toEqual([...TREE_JEWEL_SOCKETS]);
    expect(readJson(path.join(REPO, 'data', 'pob', 'export-profile.json')).jewelSockets).toEqual([...TREE_JEWEL_SOCKETS]);
  });

  it("links go both ways, and the engine's 0_5 graph holds Ritualist's nodes 30100 and 38813", () => {
    for (const v of ['0_4', '0_5', '1_0']) {
      const nodes = readJson(path.join(exportDir(), `tree-${v}.json`)).nodes as Record<string, { linked: number[]; out: number[] }>;
      for (const [id, n] of Object.entries(nodes)) {
        for (const other of n.linked) expect(nodes[String(other)]?.linked).toContain(Number(id));
      }
    }
    const n5 = readJson(path.join(exportDir(), 'tree-0_5.json')).nodes;
    // v0.23.1's tree.lua lacked both; v0.24.0's links As the Whispers Demand (30233) through a Movement Speed node (30100)
    // to Devotion to the King (38813), a notable whose one line PoB doesn't parse.
    expect(n5['30100']).toMatchObject({ name: 'Movement Speed', ascendancyName: 'Ritualist', linked: [30233, 38813], out: [38813] });
    expect(n5['38813']).toMatchObject({ name: 'Devotion to the King', ascendancyName: 'Ritualist', isNotable: true, linked: [30100], stats: ["Grants Skill: Queen's Procession"], unknown: true });
    // An attribute node keeps its options, PoB v0.25.0's three added ones each with the node unlocking it (Traveller's
    // Wisdom, U-8); a class start its class; the Lich phylactery its socket.
    const options = n5['722'].options as Array<{ name: string; unlockedBy?: number[] }>;
    expect(options.map((o) => o.name)).toEqual(['Strength', 'Dexterity', 'Intelligence', 'Damage', 'Defences', 'Cost Efficiency']);
    expect(options.map((o) => o.unlockedBy ?? null)).toEqual([null, null, null, [46454], [46454], [46454]]);
    expect(n5['46454']).toMatchObject({ name: "Traveller's Wisdom", ascendancyName: 'Pathfinder' });
    // U-8: the 1_0 tree's multiple-choice notable is a variant node, its options inline by effectId; 1_0's attribute
    // nodes have the three attributes only.
    const n10 = readJson(path.join(exportDir(), 'tree-1_0.json')).nodes;
    expect(n10['60287']).toMatchObject({ name: 'Implanted Gems', isMultipleChoiceVariant: true });
    expect(n10['60287'].options.map((o: { name: string; effectId: number }) => [o.name, o.effectId])).toEqual([
      ['Bolstering Implants', 32952], ['Motoric Implants', 63259], ['Neurological Implants', 37397],
    ]);
    expect(n10['722']?.options?.map((o: { name: string }) => o.name) ?? null).toEqual(n10['722'] ? ['Strength', 'Dexterity', 'Intelligence'] : null);
    expect(n5['17788']).toMatchObject({ name: 'Crystalline Phylactery', containJewelSocket: true, ascendancyName: 'Lich' });
    const classes = readJson(path.join(exportDir(), 'tree-0_5.json')).classes as Array<{ name: string; startNodeId: number; ascendancies: Array<{ name: string }> }>;
    for (const c of classes) expect(n5[String(c.startNodeId)].classesStart).toContain(c.name);
  });

  it("each base is under its base-type id, and a name PoB holds more than once lists its ids in PoB's order, its default first", () => {
    const bases = readJson(path.join(exportDir(), 'bases.json'));
    const ring = 'Metadata/Items/Rings/FourRing13';
    // PoB 0.25 keeps every definition (data.itemBasesByName): visible first, then by level, then by id.
    expect(bases.byName['Two-Stone Ring']).toEqual([`${ring}a`, `${ring}b`, `${ring}c`]);
    expect(bases.byKey[`${ring}a`]).toMatchObject({ id: `${ring}a`, name: 'Two-Stone Ring', file: 'ring', default: true, loadedByPoB: true, implicitLines: ['+(12-16)% to Fire and Cold Resistances'] });
    expect(bases.byKey[`${ring}c`]).toMatchObject({ name: 'Two-Stone Ring', default: false, implicitLines: ['+(12-16)% to Cold and Lightning Resistances'] });
    // Every id listed by name is a definition of that name; every definition is listed once.
    const listed = Object.entries(bases.byName as Record<string, string[]>).flatMap(([name, ids]) => ids.map((id) => [name, id]));
    for (const [name, id] of listed) expect(bases.byKey[id].name).toBe(name);
    expect(listed.map(([, id]) => id).sort()).toEqual(Object.keys(bases.byKey).sort());
    // The trap bases, kept by their own ids; PoB v0.26.0 loads them itself (`pob:Modules/Data.lua#"traptool"`), so the
    // export's own load of them is skipped (U-4).
    expect(bases.byKey[bases.byName['Clay Trap'][0]]).toMatchObject({ file: 'traptool', loadedByPoB: true, default: true });
    // U-4: PoB's base renames (`pob:Modules/Data.lua#"data.renamedBases = LoadModule"`): each old name maps to its new
    // one, which byName lists; the old name, which PoB's index holds as an alias of the new name's list, is not in byName.
    expect(bases.renamed['Armoured Cap']).toBe('Plumed Cap');
    expect(Object.keys(bases.renamed)).toHaveLength(29);
    for (const [old, renamed] of Object.entries(bases.renamed as Record<string, string>)) {
      expect({ old, listed: old in bases.byName, renamed: renamed in bases.byName }).toEqual({ old, listed: false, renamed: true });
    }
  });

  it("the call literals are the source scan's (D-336)", async () => {
    const scan = await pobSourceScan(POB_SRC);
    expect(readJson(path.join(exportDir(), 'skills.json')).callLiterals).toEqual(scan.skillCallNames);
  });

  it('the config options carry their defaults, lists and gate keys, SkillType numbers as names', () => {
    const options = readJson(path.join(exportDir(), 'config-options.json')).options as Array<Record<string, unknown>>;
    expect(options.find((o) => o.var === 'enemyIsBoss')).toMatchObject({ type: 'list', defaultIndex: 3, section: 'Enemy Stats', label: 'Is the enemy a Boss?' });
    expect(options.find((o) => o.var === 'companionInPresence')).toMatchObject({ ifSkillType: ['CreatesCompanion'] });
    expect(options.some((o) => o.var === 'questAct 1ClearfellBeira')).toBe(true);
    for (const o of options) for (const k of Object.keys(o)) expect(k).toMatch(/^(var|type|label|list|section|default\w*|placeholder\w*|if[A-Z]\w*)$/);
  });
});
