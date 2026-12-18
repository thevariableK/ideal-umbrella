/**
 * AC-W175 (WU-175, amendment 17 §10 and Appendix A.6, D-533, C-71): the ratchet on the bridge's PoB reads.
 *
 * `scripts/pob-reads.lua`, S-6's bytecode scanner, counts each bridge module's reads of PoB globals and, apart, its
 * reads of `_G` (`_G.x`, `rawget(_G, 'x')`); `scripts/pob-reads.mjs` compares them with the committed
 * `tests/fixtures/pob-reads.json`. The file equals the scanner's counts on this tree; a read added to a module fails
 * until a reason entry says why; a fall fails until the file is lowered; a new module's reads are a rise from 0.
 *
 * The scanner runs under LuaJIT (on PATH from Jest's setup, `tools\luajit` on native Windows), so the suite is an
 * engine-required one: it skips under POB_SKIP_ENGINE=1.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';

const REPO = path.resolve(__dirname, '..', '..');
const SCRIPT = path.join(REPO, 'scripts', 'pob-reads.mjs');
const FILE = path.join(REPO, 'tests', 'fixtures', 'pob-reads.json');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pob-reads-'));

afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));

interface Counts {
  globals: number;
  _G: number;
  names?: Record<string, number>;
}

interface Ratchet {
  pin: string;
  modules: Record<string, { globals: number; _G: number }>;
  reasons: { module: string; count: 'globals' | '_G'; from: number; to: number; why: string; commit?: string }[];
}

/** Reasons in the file's order, as `--write` sorts them: by module, then count (globals first), then from. */
function inOrder(reasons: Ratchet['reasons']): Ratchet['reasons'] {
  const COUNT_ORDER = ['globals', '_G'];
  return [...reasons].sort(
    (a, b) => (a.module < b.module ? -1 : a.module > b.module ? 1 : 0) || COUNT_ORDER.indexOf(a.count) - COUNT_ORDER.indexOf(b.count) || a.from - b.from,
  );
}

interface Report {
  pin: string;
  modules: Record<string, Counts>;
  totals: { globals: number; _G: number };
  ok: boolean;
  differences: { module: string; count: string; file: number; actual: number; change: 'rise' | 'fall' }[];
  problems: string[];
  missing: string[];
  messages: string[];
}

function env(): NodeJS.ProcessEnv {
  const e: NodeJS.ProcessEnv = { PATH: process.env.PATH, LANG: 'C' };
  for (const k of ['SystemRoot', 'LUAJIT']) if (process.env[k]) e[k] = process.env[k];
  return e;
}

function reads(args: string[]): { status: number | null; report: Report | null; stdout: string; stderr: string } {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: TMP, env: env(), encoding: 'utf8', timeout: 60_000 });
  const json = args.includes('--json') && r.stdout.trim().startsWith('{');
  return { status: r.status, report: json ? (JSON.parse(r.stdout) as Report) : null, stdout: r.stdout, stderr: r.stderr };
}

const committed = (): Ratchet => JSON.parse(fs.readFileSync(FILE, 'utf8')) as Ratchet;

let n = 0;
/** A copy of the bridge (pob-api/) in a temporary repository, with `ratchet` as its file and `edits` applied. */
function bridgeWith(ratchet: Ratchet, edits: Record<string, (text: string | null) => string | null> = {}): string {
  const repo = path.join(TMP, `repo-${++n}`);
  fs.cpSync(path.join(REPO, 'pob-api'), path.join(repo, 'pob-api'), { recursive: true });
  for (const [rel, edit] of Object.entries(edits)) {
    const file = path.join(repo, rel);
    const after = edit(fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null);
    if (after === null) fs.rmSync(file);
    else fs.writeFileSync(file, after);
  }
  writeRatchet(repo, ratchet);
  return repo;
}

const ratchetPath = (repo: string) => path.join(repo, 'tests', 'fixtures', 'pob-reads.json');
function writeRatchet(repo: string, ratchet: Ratchet): void {
  fs.mkdirSync(path.dirname(ratchetPath(repo)), { recursive: true });
  fs.writeFileSync(ratchetPath(repo), `${JSON.stringify(ratchet, null, 2)}\n`);
}

/** Append Lua to a module, before its `return M`. */
const appendRead = (lua: string) => (text: string | null) => text!.replace(/\nreturn M\s*$/, `\n${lua}\nreturn M\n`);

const UTIL = 'pob-api/API/Util.lua';

/** The committed file with `module`'s `count` changed by `delta` (as the file stood before a read was added or removed), and
 * `reasons` after the committed ones. */
function shifted(module: string, count: 'globals' | '_G', delta: number, reasons: Ratchet['reasons'] = []): Ratchet {
  const r = committed();
  r.modules[module] = { ...r.modules[module], [count]: r.modules[module][count] + delta };
  r.reasons = [...r.reasons, ...reasons];
  return r;
}

engineDescribe('AC-W175 (WU-175): the ratchet on the bridge\'s PoB reads (D-533, Appendix A.6)', () => {
  it("the committed file equals the scanner's counts on this tree, in A.6's sorted form", () => {
    const r = reads(['--json']);
    expect({ status: r.status, stderr: r.stderr, messages: r.report?.messages }).toEqual({ status: 0, stderr: '', messages: [] });
    const file = committed();
    expect(Object.keys(file)).toEqual(['pin', 'modules', 'reasons']);
    // The counts are the pin's: the label names pob-pin.json's tag, so an upgrade moves it with the counts.
    expect(file.pin).toBe(JSON.parse(fs.readFileSync(path.join(REPO, 'pob-pin.json'), 'utf8')).tag);
    const modules = Object.keys(file.modules);
    expect(modules).toEqual([...modules].sort());
    // Every module of pob-api/ is counted.
    const onDisk: string[] = [];
    const walk = (dir: string) => {
      for (const d of fs.readdirSync(path.join(REPO, dir), { withFileTypes: true })) {
        if (d.isDirectory()) walk(`${dir}/${d.name}`);
        else if (d.name.endsWith('.lua')) onDisk.push(`${dir}/${d.name}`);
      }
    };
    walk('pob-api');
    expect(modules).toEqual(onDisk.sort());
    // Each count is the module's entry carried up by its reasons, in order (a new module's entry is 0, 0).
    const carried: Record<string, { globals: number; _G: number }> = {};
    for (const [m, c] of Object.entries(file.modules)) carried[m] = { ...c };
    for (const x of file.reasons) {
      expect({ x, from: carried[x.module][x.count] }).toEqual({ x, from: x.from });
      carried[x.module][x.count] = x.to;
    }
    for (const m of modules) {
      expect({ m, globals: r.report!.modules[m].globals, _G: r.report!.modules[m]._G }).toEqual({ m, ...carried[m] });
    }
    // The form --write writes: modules sorted, `globals` before `_G`, reasons sorted.
    expect(fs.readFileSync(FILE, 'utf8')).toBe(`${JSON.stringify({ pin: file.pin, modules: file.modules, reasons: file.reasons }, null, 2)}\n`);
    for (const c of Object.values(file.modules)) expect(Object.keys(c)).toEqual(['globals', '_G']);
    // S-6 counted about 700 PoB reads in 13 of the 14 modules, and 56 _G reads (S3 §1).
    expect(r.report!.totals.globals).toBeGreaterThan(600);
    expect(r.report!.totals._G).toBeGreaterThan(40);
  });

  it('counts PoB names and leaves Lua\'s own out', () => {
    const r = reads(['--json', '--names']);
    expect(r.status).toBe(0);
    const names = r.report!.modules['pob-api/API/BuildOps.lua'].names!;
    expect(names.build).toBeGreaterThan(100);
    for (const own of ['ipairs', 'pairs', 'type', 'tostring', 'table', 'string', 'math', 'pcall', 'require', 'rawget', '_G']) {
      for (const [m, c] of Object.entries(r.report!.modules)) expect({ m, own, n: c.names?.[own] }).toEqual({ m, own, n: undefined });
    }
  });

  it('a PoB global read added to a module fails, naming the module and the count; it passes with a reason entry', () => {
    const add = { [UTIL]: appendRead('local probeTree = latestTreeVersion') };
    const repo = bridgeWith(committed(), add);
    const was = committed().modules[UTIL].globals;
    const failed = reads(['--json', '--repo', repo]);
    expect(failed.status).toBe(1);
    expect(failed.report!.differences).toEqual([{ module: UTIL, count: 'globals', file: was, actual: was + 1, change: 'rise' }]);
    expect(failed.report!.messages).toEqual([expect.stringContaining(`${UTIL}: its globals reads rose from ${was} to ${was + 1}: a rise passes only with a reason`)]);
    // The plain output says so too.
    expect(reads(['--repo', repo]).stdout).toContain(`${UTIL}: its globals reads rose from ${was} to ${was + 1}`);

    const reason = { module: UTIL, count: 'globals' as const, from: was, to: was + 1, why: 'the tree version policy reads the latest tree' };
    writeRatchet(repo, { ...committed(), reasons: inOrder([...committed().reasons, reason]) });
    expect(reads(['--json', '--repo', repo])).toEqual(expect.objectContaining({ status: 0, report: expect.objectContaining({ ok: true, messages: [] }) }));
    // --write leaves a passing file as it is, and never writes a reason.
    const before = fs.readFileSync(ratchetPath(repo), 'utf8');
    expect(reads(['--write', '--repo', repo]).status).toBe(0);
    expect(fs.readFileSync(ratchetPath(repo), 'utf8')).toBe(before);
    writeRatchet(repo, committed());
    expect(reads(['--write', '--repo', repo]).status).toBe(1);
    expect(JSON.parse(fs.readFileSync(ratchetPath(repo), 'utf8')).reasons).toEqual(committed().reasons);
  });

  it('a reason that does not start from the file\'s count, does not rise, or has no why is refused, exit 2', () => {
    const repo = bridgeWith(committed(), { [UTIL]: appendRead('local probeTree = latestTreeVersion') });
    const was = committed().modules[UTIL].globals;
    for (const [bad, says] of [
      [{ module: UTIL, count: 'globals', from: was - 1, to: was + 1, why: 'x' }, `a reason rises from ${was - 1}, but the file's count there is ${was}`],
      [{ module: UTIL, count: 'globals', from: was, to: was, why: 'x' }, "doesn't rise"],
      [{ module: UTIL, count: 'globals', from: was, to: was + 1, why: '' }, 'a one-line why'],
      [{ module: UTIL, count: 'reads', from: was, to: was + 1, why: 'x' }, 'a count (globals or _G)'],
    ] as const) {
      writeRatchet(repo, { ...committed(), reasons: [...committed().reasons, bad as unknown as Ratchet['reasons'][number]] });
      const r = reads(['--json', '--repo', repo]);
      expect({ bad, status: r.status }).toEqual({ bad, status: 2 });
      expect(r.report!.problems.join('\n')).toContain(says);
    }
  });

  it.each([
    { form: "_G.x", lua: 'local probeMain = _G.main', count: '_G' as const },
    { form: "rawget(_G, 'x')", lua: "local probeTree = rawget(_G, 'latestTreeVersion')", count: '_G' as const },
    { form: '_G[x]', lua: "local probeKey = 'build'\nlocal probeBuild = _G[probeKey]", count: '_G' as const },
  ])('$form counts as a _G read, not a globals one', ({ lua, count }) => {
    const repo = bridgeWith(committed(), { [UTIL]: appendRead(lua) });
    const was = committed().modules[UTIL];
    const r = reads(['--json', '--repo', repo]);
    expect(r.status).toBe(1);
    expect(r.report!.differences).toEqual([{ module: UTIL, count, file: was[count], actual: was[count] + 1, change: 'rise' }]);
    writeRatchet(repo, { ...committed(), reasons: [...committed().reasons, { module: UTIL, count, from: was[count], to: was[count] + 1, why: 'a test of the _G count' }] });
    expect(reads(['--json', '--repo', repo]).status).toBe(0);
  });

  it("a read of Lua's own library counts nothing", () => {
    const repo = bridgeWith(committed(), { [UTIL]: appendRead("local probeText = string.format('%d', math.floor(1.5)) .. tostring(select('#', 1))") });
    expect(reads(['--json', '--repo', repo])).toEqual(expect.objectContaining({ status: 0 }));
  });

  it('a fall fails until the file is lowered; --write lowers the module, then its reasons first', () => {
    // The file as it stood before a read was removed: Util's count one higher.
    const was = committed().modules[UTIL].globals;
    const repo = bridgeWith(shifted(UTIL, 'globals', +1));
    const r = reads(['--json', '--repo', repo]);
    expect(r.status).toBe(1);
    expect(r.report!.differences).toEqual([{ module: UTIL, count: 'globals', file: was + 1, actual: was, change: 'fall' }]);
    expect(r.report!.messages[0]).toContain(`${UTIL}: its globals reads fell from ${was + 1} to ${was}: lower tests/fixtures/pob-reads.json in the same commit`);
    expect(reads(['--write', '--repo', repo]).status).toBe(0);
    expect(fs.readFileSync(ratchetPath(repo), 'utf8')).toBe(fs.readFileSync(FILE, 'utf8'));

    // A count carried up by reasons: the last reason is lowered first, and dropped when it no longer rises.
    const withReasons = shifted(UTIL, 'globals', -2, [
      { module: UTIL, count: 'globals', from: was - 2, to: was - 1, why: 'first' },
      { module: UTIL, count: 'globals', from: was - 1, to: was + 2, why: 'second' },
    ]);
    writeRatchet(repo, withReasons);
    expect(reads(['--write', '--repo', repo]).status).toBe(0);
    expect((JSON.parse(fs.readFileSync(ratchetPath(repo), 'utf8')) as Ratchet).reasons).toEqual(inOrder([
      ...committed().reasons,
      { module: UTIL, count: 'globals', from: was - 2, to: was - 1, why: 'first' },
      { module: UTIL, count: 'globals', from: was - 1, to: was, why: 'second' },
    ]));
    const dropped = shifted(UTIL, 'globals', -1, [{ module: UTIL, count: 'globals', from: was - 1, to: was + 1, why: 'only' }]);
    const repo2 = bridgeWith(dropped, { [UTIL]: (t) => t!.replace("if type(new) ~= 'function' then", "if type(rawequal) ~= 'function' then") });
    expect(reads(['--write', '--repo', repo2]).status).toBe(0);
    const after = JSON.parse(fs.readFileSync(ratchetPath(repo2), 'utf8')) as Ratchet;
    expect({ util: after.modules[UTIL].globals, reasons: after.reasons }).toEqual({ util: was - 1, reasons: committed().reasons });
  });

  it("a new module's reads are a rise from 0: --write adds its entry, and a reason passes it", () => {
    const NEW = 'pob-api/API/Probe.lua';
    const repo = bridgeWith(committed(), { [NEW]: () => 'local M = {}\nfunction M.level() return build.characterLevel, _G.main end\nreturn M\n' });
    const r = reads(['--json', '--repo', repo]);
    expect(r.status).toBe(1);
    expect(r.report!.missing).toEqual([expect.stringContaining(`${NEW} has no "modules" entry`)]);
    expect(r.report!.differences).toEqual([
      { module: NEW, count: 'globals', file: 0, actual: 1, change: 'rise' },
      { module: NEW, count: '_G', file: 0, actual: 1, change: 'rise' },
    ]);
    expect(reads(['--write', '--repo', repo]).status).toBe(1);
    const written = JSON.parse(fs.readFileSync(ratchetPath(repo), 'utf8')) as Ratchet;
    expect(written.modules[NEW]).toEqual({ globals: 0, _G: 0 });
    expect(Object.keys(written.modules)).toEqual(Object.keys(written.modules).sort());
    written.reasons = [
      ...written.reasons,
      { module: NEW, count: '_G', from: 0, to: 1, why: 'a new module (a test)' },
      { module: NEW, count: 'globals', from: 0, to: 1, why: 'a new module (a test)' },
    ];
    writeRatchet(repo, written);
    expect(reads(['--json', '--repo', repo]).status).toBe(0);
    // --write sorts the reasons: by module, then globals before _G.
    expect(reads(['--write', '--repo', repo]).status).toBe(0);
    expect((JSON.parse(fs.readFileSync(ratchetPath(repo), 'utf8')) as Ratchet).reasons.filter((x) => x.module === NEW).map((x) => x.count)).toEqual(['globals', '_G']);
  });

  it("a removed module is a fall: --write drops its entry", () => {
    const repo = bridgeWith(committed(), { [UTIL]: () => null });
    const r = reads(['--json', '--repo', repo]);
    expect(r.status).toBe(1);
    expect(r.report!.messages[0]).toContain(`${UTIL}: its globals reads fell from`);
    expect(r.report!.messages[0]).toContain('(the module is gone)');
    expect(reads(['--write', '--repo', repo]).status).toBe(0);
    expect(Object.keys((JSON.parse(fs.readFileSync(ratchetPath(repo), 'utf8')) as Ratchet).modules)).not.toContain(UTIL);
  });
});
