/**
 * AC-W172 (WU-174, amendment 17 §9 and Appendix A.5, D-532, C-70): citations of PoB by anchor.
 *
 * - `scripts/pob-anchors.mjs check` resolves each anchor in a fixture PoB tree (`tests/fixtures/pob-anchors/src`): a
 *   function, a key, a fragment and a scoped fragment resolve; an unresolvable, an ambiguous and a misrendered anchor
 *   each fail, named with the file and position; a `file:line` cite in a maintained file fails; a string literal in code
 *   is not a cite. `render --write` rewrites a wrong rendered line and keeps a range's length.
 * - The lists (`tests/fixtures/pob-anchors/repo`): a history file without its stamp, a file on both lists and an
 *   unstamped file on neither list that cites PoB each fail; a stamped one and `outside` pass.
 * - The repository: `check` passes on the maintained list, every history file carries its stamp, no file is on both
 *   lists, and no other file cites PoB unstamped (`scripts/pob-anchors.json`).
 * - `pobAnchor` (tests/helpers/pobAnchor.ts) resolves through the same script.
 * - AC-W173: no test indexes a PoB file by a literal line number (`pob-anchors.mjs lines`, its rules in `testLines`):
 *   the fixture `cites/indexes.ts` holds each form it finds, and the repository's tests hold none.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, expect, it } from '@jest/globals';
import { pobAnchor, pobAnchors, pobCites } from '../helpers/pobAnchor';

const REPO = path.resolve(__dirname, '..', '..');
const SCRIPT = path.join(REPO, 'scripts', 'pob-anchors.mjs');
const FIX = path.join(REPO, 'tests', 'fixtures', 'pob-anchors');
const FIX_SRC = path.join(FIX, 'src');

interface Problem {
  file: string;
  line: number;
  col: number;
  cite?: string;
  problem: string;
}

function run(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: os.tmpdir(), env: { PATH: '/usr/bin:/bin', LANG: 'C' }, encoding: 'utf8', timeout: 120000, maxBuffer: 64 * 1024 * 1024 });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

function check(args: string[]): { status: number | null; problems: Problem[] } {
  const r = run(['check', '--json', ...args]);
  if (r.status === 2) throw new Error(r.stderr);
  return { status: r.status, problems: (JSON.parse(r.stdout) as { problems: Problem[] }).problems };
}

const fixtureCheck = (name: string) => check(['--src', FIX_SRC, '--repo', FIX, path.join(FIX, 'cites', name)]);

describe('AC-W172: pob-anchors.mjs check on its fixtures', () => {
  it('passes a function, a key, a fragment, a scoped fragment, ranges and a tree key, each rendered right', () => {
    expect(fixtureCheck('good.md')).toEqual({ status: 0, problems: [] });
  });

  it('fails an anchor that does not resolve, naming it, the file and its position', () => {
    const r = fixtureCheck('unresolvable.md');
    expect(r.status).toBe(1);
    expect(r.problems).toEqual([
      expect.objectContaining({ file: 'cites/unresolvable.md', line: 3, col: 10, cite: '`pob:Modules/Sample.lua#SampleClass:Save`', problem: expect.stringMatching(/^doesn't resolve/) }),
    ]);
  });

  it('fails an anchor that resolves twice, naming both lines', () => {
    const r = fixtureCheck('ambiguous.md');
    expect(r.status).toBe(1);
    expect(r.problems).toEqual([
      expect.objectContaining({ file: 'cites/ambiguous.md', line: 3, cite: '`pob:Modules/Sample.lua#"repeat me"`', problem: 'resolves 2 times in Modules/Sample.lua (lines 23, 27)' }),
    ]);
  });

  it('fails a misrendered line and a function range past its end, naming each', () => {
    const r = fixtureCheck('misrendered.md');
    expect(r.status).toBe(1);
    expect(r.problems.map((p) => [p.file, p.line, p.cite, p.problem])).toEqual([
      ['cites/misrendered.md', 3, '`pob:Modules/Sample.lua#calcs.helper`', 'renders :10, but resolves to :11'],
      ['cites/misrendered.md', 3, '`pob:Modules/Sample.lua#calcs.helper`', "renders :11-14, past the function's end at :13"],
    ]);
  });

  it('fails a file:line cite of PoB in a maintained file, and a bare :line after it', () => {
    const r = fixtureCheck('legacy.md');
    expect(r.status).toBe(1);
    expect(r.problems.map((p) => [p.line, p.cite, p.problem])).toEqual([
      [3, 'Modules/Sample.lua:3-9', 'cites Modules/Sample.lua by line number, not by anchor'],
      [3, '`:11', 'cites Modules/Sample.lua by line number, not by anchor'],
    ]);
  });

  it("reads only a code file's comments: a string literal is output, not a cite", () => {
    const r = fixtureCheck('code.lua');
    expect(r.problems.map((p) => [p.line, p.cite])).toEqual([[1, 'Modules/Sample.lua:11']]);
  });

  it('render --write moves a rendered line to its anchor, keeping a range its length', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pob-anchors-'));
    try {
      const file = path.join(dir, 'moved.md');
      fs.writeFileSync(file, 'A `pob:Modules/Sample.lua#calcs.helper`[:9] and `pob:Modules/Sample.lua#"the helper\'s own line"`[:10-11].\n');
      const dry = run(['render', '--src', FIX_SRC, '--repo', dir, file]);
      expect(dry.status).toBe(0);
      expect(fs.readFileSync(file, 'utf8')).toContain('[:9]');
      expect(run(['render', '--write', '--src', FIX_SRC, '--repo', dir, file]).status).toBe(0);
      expect(fs.readFileSync(file, 'utf8')).toBe('A `pob:Modules/Sample.lua#calcs.helper`[:11] and `pob:Modules/Sample.lua#"the helper\'s own line"`[:12-13].\n');
      expect(check(['--src', FIX_SRC, '--repo', dir, file])).toEqual({ status: 0, problems: [] });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('AC-W172: the lists', () => {
  it('fails a history file without its stamp, a file on both lists and an unstamped file on neither that cites PoB', () => {
    const r = check(['--src', FIX_SRC, '--repo', path.join(FIX, 'repo')]);
    expect(r.status).toBe(1);
    expect(r.problems.map((p) => [p.file, p.problem])).toEqual([
      ['docs/both.md', 'is on both the maintained and the history list'],
      ['docs/history.md', 'is on the history list, but has no stamp in its first five lines'],
      ['docs/other.md', 'cites PoB (1 cites), is on neither list and has no stamp'],
    ]);
  });
});

describe('AC-W172: the repository', () => {
  it('passes check: every maintained anchor resolves once and renders its line, history files are stamped, no file is on both lists', () => {
    if (!fs.existsSync(path.join(REPO, 'vendor', 'PathOfBuilding-PoE2', 'src'))) throw new Error('the pinned PoB checkout is missing: run pob:fetch');
    const r = check([]);
    expect(r.problems).toEqual([]);
    expect(r.status).toBe(0);
  });
});

describe('AC-W173: no test indexes a PoB file by a literal line number', () => {
  it('finds a file:line string, a call given a PoB file and a number, a literal index and a wide slice; not a comment, a ref or an anchor', () => {
    const r = run(['lines', '--json', '--src', FIX_SRC, path.join(FIX, 'cites', 'indexes.ts')]);
    expect(r.status).toBe(1);
    expect((JSON.parse(r.stdout) as Array<{ line: number; rule: string; text: string }>).map((f) => [f.line, f.rule, f.text])).toEqual([
      [6, 'cite', 'Modules/Sample.lua:12'],
      [7, 'call', "'Modules/Sample.lua', 11"],
      [8, 'index', ')[6]'],
      [9, 'index', `.slice(${1200}`],
    ]);
  });

  it("the repository's tests index PoB only through anchors (pobAnchor, citedIn)", () => {
    const r = run(['lines', '--json']);
    expect(JSON.parse(r.stdout)).toEqual([]);
    expect(r.status).toBe(0);
  });
});

describe('pobAnchor (tests/helpers/pobAnchor.ts)', () => {
  it('returns the line, span and text an anchor resolves to, and throws on one that does not resolve once', () => {
    expect(pobAnchor('Modules/Sample.lua', 'SampleClass:Load', FIX_SRC)).toEqual({
      file: 'Modules/Sample.lua', anchor: 'SampleClass:Load', kind: 'function', line: 3, end: 9, text: 'function SampleClass:Load(xml)',
    });
    expect(pobAnchors([['Data/Tree.lua', 'nodes.12.stats.1'], ['Modules/Sample.lua', 'twice>"repeat me"']], FIX_SRC).map((a) => [a.kind, a.line])).toEqual([['key', 6], ['scoped', 23]]);
    expect(() => pobAnchor('Modules/Sample.lua', '"repeat me"', FIX_SRC)).toThrow(/resolves 2 times/);
  });

  it('parses the cites of a text', () => {
    expect(pobCites('`pob:Modules/Sample.lua#calcs.helper`[:11-13] and `pob:Data/Tree.lua#"x"`')).toEqual([
      { file: 'Modules/Sample.lua', anchor: 'calcs.helper', from: 11, to: 13 },
      { file: 'Data/Tree.lua', anchor: '"x"', from: null, to: null },
    ]);
  });
});
