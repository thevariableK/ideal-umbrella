/**
 * AC-W181 (WU-178, amendment 17 §14, D-537): the upgrade script's new steps, by their result-building functions.
 *
 * `scripts/pin-upgrade.mjs` gains, beside D-508's steps: the export on both trees with its shape checks and the profiles'
 * diff (the game-data part) and the vocabulary diff (`export`); the compatibility check (`compat`); the re-saves and the
 * ignored-attribute list's difference (`dialect`); the anchors re-rendered and checked (`anchors`); and, on native
 * Windows, the gate's failures read against the Windows baseline (scripts/gate-compare.mjs), so only failures outside it
 * are judgment. Each new step is a section of the report. These tests run the pure functions that build those sections
 * and their judgment items, so they run on every platform; the whole script on fixtures is
 * tests/unit/pinUpgrade.test.ts, which runs only on Linux (its fakes are shebang scripts), and the recorded runs are in
 * docs/upgrades/rehearsals/. The script is an ES module, run in a child node from a temporary cwd.
 */
import { describe, it, expect, afterAll } from '@jest/globals';
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';

const REPO = path.resolve(__dirname, '..', '..');
const SCRIPT = path.join(REPO, 'scripts', 'pin-upgrade.mjs');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pin-upgrade-steps-'));

afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

/** `m.<fn>(...args)` in the script's module, its result as JSON. */
function call(fn: string, ...args: unknown[]): Json {
  const code = `const r = await m.${fn}(...${JSON.stringify(args)}); process.stdout.write(JSON.stringify(r === undefined ? null : r));`;
  return evalModule(code);
}

function evalModule(code: string): Json {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `import * as m from ${JSON.stringify(pathToFileURL(SCRIPT).href)};\n${code}`], {
    cwd: TMP,
    env: { PATH: path.dirname(process.execPath), LANG: 'C', SYSTEMROOT: process.env.SYSTEMROOT ?? '' },
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(`module failed (${r.status}): ${r.stderr}`);
  return JSON.parse(r.stdout);
}

describe('AC-W181: the new steps and where they run (D-537)', () => {
  it('keeps D-508\'s steps, adds export, compat, dialect and anchors, and orders them around the fetch', () => {
    const { steps, added } = evalModule('process.stdout.write(JSON.stringify({ steps: m.STEPS, added: m.NEW_STEPS }));');
    expect(steps).toEqual(['stage', 'export', 'probe', 'fingerprints', 'compat', 'pin', 'fetch', 'dialect', 'anchors', 'skillSlotMethod', 'gate', 'rulesIndex', 'reflag']);
    expect(added).toEqual(['export', 'compat', 'dialect', 'anchors']);
    const at = (s: string) => steps.indexOf(s);
    // Both trees are needed for the export's diff and the compatibility check: before the fetch replaces the pin's.
    for (const s of ['export', 'compat']) expect(at(s)).toBeLessThan(at('fetch'));
    // The re-saves, the ignored list and the anchors read the new pin, and the gate checks what they wrote.
    for (const s of ['dialect', 'anchors']) {
      expect(at(s)).toBeGreaterThan(at('fetch'));
      expect(at(s)).toBeLessThan(at('gate'));
    }
  });

  it('guards the export profile and the ignored-attribute list, which an upgrade writes, beside the pin files', () => {
    const guarded = call('guardedPaths') as string[];
    expect(guarded).toEqual(expect.arrayContaining(['pob-pin.json', 'data/league/', 'data/pob/export-profile.json', 'data/pob/ignored-attributes.json']));
  });
});

describe('the export step: shape checks, the game-data diff and the vocabulary diff', () => {
  const trees = { old: ['0_4', '0_5'], new: ['0_4', '0_5', '0_6'] };

  it('lists nothing as judgment for a tree against itself, and gives the tree count', () => {
    const diff = { sections: [], vocabulary: { outputKeys: { removed: [], added: [] } }, jewelSockets: { removed: [], added: [] }, lines: [] };
    const r = call('exportFindings', { diff, problems: { old: [], new: [] }, trees: { old: trees.old, new: trees.old } });
    expect(r.judgment).toEqual([]);
    expect(r.section.trees).toEqual({ old: ['0_4', '0_5'], new: ['0_4', '0_5'], count: [2, 2], latest: ['0_5', '0_5'], added: [], removed: [] });
    expect(r.section.checks).toEqual({ old: 0, new: 0, newOnly: 0 });
  });

  it("judges a shape-check problem only the new tree's export has, a section or a field gone, a consumed name gone with where we use it, and moved jewel sockets; lists the rest", () => {
    const diff = {
      sections: [
        { section: 'gems', count: [900, 912], removedKeys: [], addedKeys: ['weaponSet'], schemaChanged: true },
        { section: 'bases', count: [1500, 1500], removedKeys: ['implicit'], addedKeys: [], schemaChanged: true },
        { section: 'tree-0_6', change: 'added' },
        { section: 'quests', change: 'removed' },
      ],
      vocabulary: {
        outputKeys: { removed: [], added: [] },
        gemNames: { removed: [{ name: 'Frostbolt', usedIn: ['tests/fixtures/plans/a/plan.json'] }], added: ['Frost Bolt'] },
      },
      jewelSockets: { removed: [26196], added: [] },
      lines: ['section gems: count 900 -> 912', 'removed gem name Frostbolt: used in tests/fixtures/plans/a/plan.json'],
    };
    const problems = { old: ['check "base names resolve" failed in section bases: Gold Ring'], new: ['check "base names resolve" failed in section bases: Gold Ring', 'section quests failed: boom'] };
    const r = call('exportFindings', { diff, problems, trees });
    expect(r.judgment).toEqual([
      { kind: 'exportCheck', problem: 'section quests failed: boom' },
      { kind: 'exportFields', section: 'bases', removed: ['implicit'] },
      { kind: 'exportSection', section: 'quests', change: 'removed' },
      { kind: 'vocabulary', list: 'gemNames', name: 'Frostbolt', usedIn: ['tests/fixtures/plans/a/plan.json'] },
      { kind: 'jewelSockets', removed: [26196], added: [] },
    ]);
    // The game-data part: every section that differs, counts and added fields included, listed, not judged.
    expect(r.section.gameData).toEqual(diff.sections);
    expect(r.section.vocabulary).toEqual({ outputKeys: { removed: 0, added: 0 }, gemNames: { removed: 1, added: 1 } });
    expect(r.section.trees).toEqual(expect.objectContaining({ count: [2, 3], latest: ['0_5', '0_6'], added: ['0_6'], removed: [] }));
    expect(r.section.checks).toEqual({ old: 1, new: 2, newOnly: 1 });
    expect(r.section.differences).toBe(2);
  });
});

describe('the compat and dialect steps (D-535)', () => {
  it('compat: each difference, by fixture and loadout, is judgment, with its line', () => {
    const report = {
      old: { tree: 'vendor/PathOfBuilding-PoE2 (the pin)', pob: '0.23.1' },
      new: { tree: 'a staged tree, .../pob', pob: '0.23.0' },
      fixtures: ['a.xml', 'weapon-set-2.xml'],
      items: [{ fixture: 'weapon-set-2.xml', loadout: 'Set 1', field: 'weaponSet', old: 1, new: 2 }],
    };
    const r = call('compatFindings', report, { refusedOnPin: ['tree-3_26.xml'] });
    expect(r.judgment).toEqual([{ kind: 'compat', line: 'weapon-set-2.xml | Set 1 | weaponSet: 1 -> 2', fixture: 'weapon-set-2.xml', loadout: 'Set 1', field: 'weaponSet', old: 1, new: 2 }]);
    expect(r.section).toEqual({ fixtures: 2, items: 1, old: report.old, new: report.new, refusedOnPin: ['tree-3_26.xml'] });
    expect(call('compatFindings', { ...report, items: [] }).judgment).toEqual([]);
  });

  it('dialect: a fixture the new PoB refuses that the old took, and each ignored attribute added or gone, are judgment', () => {
    const manifest = (refused: string[]) => ({ fixtures: Object.fromEntries(['a.xml', 'tree-3_26.xml', 'b.xml'].map((n) => [n, refused.includes(n) ? { status: 'refused', error: `no tree for ${n}` } : { status: 'ok' }])) });
    const r = call('dialectFindings', {
      oldManifest: manifest(['tree-3_26.xml']),
      newManifest: manifest(['tree-3_26.xml', 'b.xml']),
      oldList: { ignored: ['PathOfBuilding2/Notes', 'PathOfBuilding2/Tree/Spec@classId'] },
      newList: { ignored: ['PathOfBuilding2/Notes', 'PathOfBuilding2/Items/ItemSet@weaponSet'] },
    });
    expect(r.judgment).toEqual([
      { kind: 'resaveRefused', fixture: 'b.xml', error: 'no tree for b.xml' },
      { kind: 'ignoredAttribute', change: 'removed', attribute: 'PathOfBuilding2/Tree/Spec@classId' },
      { kind: 'ignoredAttribute', change: 'added', attribute: 'PathOfBuilding2/Items/ItemSet@weaponSet' },
    ]);
    expect(r.section).toEqual({
      resaves: { fixtures: 3, refused: ['b.xml', 'tree-3_26.xml'], refusedOnOldPin: ['tree-3_26.xml'] },
      ignored: { old: 2, new: 2, removed: 1, added: 1 },
    });
    // The same pin on both sides: nothing.
    const same = call('dialectFindings', { oldManifest: manifest(['tree-3_26.xml']), newManifest: manifest(['tree-3_26.xml']), oldList: { ignored: ['x'] }, newList: { ignored: ['x'] } });
    expect(same.judgment).toEqual([]);
  });

  it("the dialect test's cases are read from the gate's suites", () => {
    const suites = [
      {
        file: 'tests/integration/pinCompat.test.ts',
        status: 'failed',
        tests: [
          { title: 'a', fullName: 'AC-W178: each fixture and its re-save give our readers the same model (D-535) a', status: 'passed' },
          { title: 'b', fullName: 'AC-W178: each fixture and its re-save give our readers the same model (D-535) b', status: 'failed' },
          { title: 'c', fullName: 'the ignored-attribute list (D-535) c', status: 'failed' },
        ],
      },
    ];
    expect(call('dialectTestOf', suites)).toEqual({ test: 'tests/integration/pinCompat.test.ts', ran: true, cases: 2, passed: 1, failed: 1, baselined: 0 });
    expect(call('dialectTestOf', [])).toEqual({ test: 'tests/integration/pinCompat.test.ts', ran: false });
  });
});

describe('the anchors step (D-532)', () => {
  it('lists the rendered lines rewritten by file, and judges each anchor check names', () => {
    const rendered = [
      { file: 'docs/spec/README.md', line: 10, col: 3, cite: '`pob:Modules/CalcSetup.lua#calcs.initEnv`', from: '[:100]', to: '[:104]' },
      { file: 'docs/spec/README.md', line: 12, col: 3, cite: '`pob:Modules/CalcSetup.lua#calcs.initEnv`', from: '[:100]', to: '[:104]' },
      { file: 'pob-api/API/Compile.lua', line: 4, col: 6, cite: '`pob:Classes/ConfigTab.lua#ConfigTabClass:BuildModList`', from: '[:7]', to: '[:9]' },
    ];
    const checked = {
      problems: [{ file: 'pob-api/API/Trade.lua', line: 640, col: 5, cite: '`pob:Classes/TradeQuery.lua#TradeQueryClass:FinishQuery`', problem: "doesn't resolve: no function or key by that name in Classes/TradeQuery.lua" }],
      counts: { maintained: 592, history: 119, anchors: 1328, stampedOther: 0 },
    };
    const r = call('anchorFindings', { rendered, checked });
    expect(r.section).toEqual({ rendered: 3, files: ['docs/spec/README.md', 'pob-api/API/Compile.lua'], anchors: 1328, maintained: 592, problems: 1 });
    expect(r.judgment).toEqual([{ kind: 'anchor', file: 'pob-api/API/Trade.lua', line: 640, cite: checked.problems[0].cite, problem: checked.problems[0].problem }]);
    expect(call('anchorFindings', { rendered: [], checked: { problems: [], counts: {} } }).judgment).toEqual([]);
  });
});

describe('the gate on native Windows: only failures outside the Windows baseline are judgment (D-528)', () => {
  it('reads the baseline on Windows only', () => {
    expect(call('baselineFor', 'win32')).toBe(path.join(REPO, 'tests', 'fixtures', 'windows-baseline.json'));
    expect(call('baselineFor', 'linux')).toBeNull();
  });

  const baseline = {
    about: 'fixture',
    entries: [
      { suite: 'tests/unit/listed.test.ts', test: 'a listed case', reason: 'a platform reason' },
      { suite: 'tests/unit/whole.test.ts', test: null, reason: 'fails to run on Windows' },
    ],
  };
  const suites = [
    { file: 'tests/unit/listed.test.ts', status: 'failed', message: '', tests: [{ title: 'a listed case', fullName: 'a listed case', status: 'failed', message: 'boom', assertion: true }, { title: 'ok', fullName: 'ok', status: 'passed', message: '', assertion: false }] },
    { file: 'tests/unit/whole.test.ts', status: 'failed', message: 'Cannot find module', tests: [] },
    { file: 'tests/unit/new.test.ts', status: 'failed', message: '', tests: [{ title: 'a new failure', fullName: 'a new failure', status: 'failed', message: 'expect(received).toBe(expected)', assertion: true }] },
  ];

  it("marks each failure the baseline lists, a whole suite's included, and leaves the rest failing", () => {
    const r = call('applyBaseline', suites, baseline);
    expect(r.baselined).toEqual([
      { suite: 'tests/unit/listed.test.ts', test: 'a listed case' },
      { suite: 'tests/unit/whole.test.ts', test: null },
    ]);
    expect(r.suites.map((s: Json) => [s.file, s.status, s.tests.map((t: Json) => t.status)])).toEqual([
      ['tests/unit/listed.test.ts', 'passed', ['baselined', 'passed']],
      ['tests/unit/whole.test.ts', 'baselined', []],
      ['tests/unit/new.test.ts', 'failed', ['failed']],
    ]);
  });

  it('sortFailures then judges only the failure outside the baseline', () => {
    const judgment = evalModule(
      `const b = m.applyBaseline(${JSON.stringify(suites)}, ${JSON.stringify(baseline)}); process.stdout.write(JSON.stringify(m.sortFailures(b.suites, []).judgment));`,
    );
    expect(judgment).toEqual([{ kind: 'test', test: 'tests/unit/new.test.ts', name: 'a new failure', message: 'expect(received).toBe(expected)' }]);
    // Without the baseline (on Linux), every failure is judgment.
    expect(call('sortFailures', suites, []).judgment.map((j: Json) => j.test)).toEqual(['tests/unit/listed.test.ts', 'tests/unit/whole.test.ts', 'tests/unit/new.test.ts']);
  });

  it('a whole-suite entry covers a failing test inside the suite too', () => {
    const r = call('applyBaseline', [{ file: 'tests/unit/whole.test.ts', status: 'failed', message: '', tests: [{ title: 't', fullName: 't', status: 'failed', message: 'x', assertion: true }] }], baseline);
    expect(r.baselined).toEqual([{ suite: 'tests/unit/whole.test.ts', test: 't' }]);
    expect(r.suites[0].status).toBe('passed');
  });
});

describe("the summary's sections, one per new step (D-537)", () => {
  it('prints the export, compat, dialect and anchors sections, and the gate against the baseline', () => {
    const report = {
      steps: {
        export: { ok: true, trees: { old: ['0_4', '0_5'], new: ['0_4', '0_5'], count: [2, 2] }, checks: { old: 0, new: 0, newOnly: 0 }, gameData: [], vocabulary: { gemNames: { removed: 0, added: 0 } }, jewelSockets: { removed: [], added: [] } },
        compat: { ok: true, items: 0, fixtures: 21, refusedOnPin: ['tree-3_26.xml'] },
        dialect: { ok: true, resaves: { fixtures: 21, refused: ['tree-3_26.xml'] }, ignored: { old: 40, new: 40, removed: 0, added: 0 }, test: { ran: true, passed: 3, failed: 0 } },
        anchors: { ok: true, rendered: 0, files: [], anchors: 1328, maintained: 592, problems: 0 },
        gate: { ok: true, baseline: { line: 'gate-compare: pass: 52 failure(s), each in the baseline.', baselined: 52, nowPassing: [] } },
      },
    };
    expect(call('sectionLines', report)).toEqual([
      '  export: trees 0_4, 0_5 -> 0_4, 0_5 (2 -> 2); shape-check problems 0 -> 0, 0 new; 0 section(s) differ; vocabulary gone: gemNames 0; jewel sockets -0 +0',
      '  compat: 0 difference(s) over 21 fixtures; refused on the pin: tree-3_26.xml',
      '  dialect: re-saves 21, refused tree-3_26.xml; ignored attributes 40 -> 40 (-0 +0); the dialect test 3 passed, 0 failed',
      '  anchors: 0 rendered line(s) rewritten in 0 file(s); 1328 anchors in 592 maintained files; 0 problem(s)',
      '  gate on Windows: gate-compare: pass: 52 failure(s), each in the baseline. 52 failure(s) in the baseline; 0 baseline entries now pass',
    ]);
    expect(call('sectionLines', { steps: {} })).toEqual([]);
  });
});
