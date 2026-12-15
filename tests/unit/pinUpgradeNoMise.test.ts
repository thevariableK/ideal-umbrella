/**
 * AC-W164 (WU-169, amendment 17 §5, D-528): Phase 0's repairs.
 *
 * `scripts/pin-upgrade.mjs` runs its steps with no mise on PATH: mise is looked for on a fake PATH, and without it the
 * pin's fetch is `node scripts/fetch-pob.mjs` and a tool runs from PATH (on Windows through a shell, as one command
 * line), with no `nice`. With mise, the commands are mise's, as before. The script's other mise use is the luajit
 * fallback, after the built and PATH copies. Phase 0 took only the script's change: the pin moves only by the
 * user's HG-11, and is v0.24.0 since that upgrade.
 * The script is an ES module, run in a child node; the fake PATH's folders are temporary.
 */
import { describe, it, expect, afterAll } from '@jest/globals';
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';

const REPO = path.resolve(__dirname, '..', '..');
const SCRIPT = path.join(REPO, 'scripts', 'pin-upgrade.mjs');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pin-upgrade-nomise-'));

afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));

function evalModule(code: string) {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `import * as m from ${JSON.stringify(pathToFileURL(SCRIPT).href)};\n${code}`], {
    cwd: TMP,
    env: { PATH: path.dirname(process.execPath), LANG: 'C', SYSTEMROOT: process.env.SYSTEMROOT ?? '' },
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(`module failed (${r.status}): ${r.stderr}`);
  return JSON.parse(r.stdout);
}

function fakeDir(name: string, files: string[]): string {
  const dir = path.join(TMP, name);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of files) {
    fs.writeFileSync(path.join(dir, f), '');
    fs.chmodSync(path.join(dir, f), 0o755);
  }
  return dir;
}

describe('AC-W164: pin-upgrade.mjs with no mise on PATH', () => {
  const bare = fakeDir('bare', ['pnpm', 'pnpm.cmd', 'git']);
  const withMise = fakeDir('with-mise', ['mise', 'mise.exe']);
  const misePath = (dirs: string[]) => JSON.stringify({ PATH: dirs.join(path.delimiter) });

  it('looks for mise on PATH: absent from a fake PATH without it, found on one with it', () => {
    const out = evalModule(
      `process.stdout.write(JSON.stringify([` +
        `m.miseOnPath(${misePath([bare])}, 'linux'), m.miseOnPath(${misePath([bare])}, 'win32'),` +
        `m.miseOnPath(${misePath([bare, withMise])}, 'linux'), m.miseOnPath(${misePath([bare, withMise])}, 'win32'),` +
        `m.miseOnPath({}, 'linux')]));`,
    );
    expect(out).toEqual([false, false, true, true, false]);
  });

  it("without mise, fetches the pin with node scripts/fetch-pob.mjs (package.json's pob:fetch)", () => {
    const out = evalModule(`process.stdout.write(JSON.stringify(m.fetchPinCommand({ mise: false, execPath: '/x/node', repo: '/r' })));`);
    expect(out).toEqual({ cmd: '/x/node', args: [path.join('/r', 'scripts', 'fetch-pob.mjs')], shown: 'node scripts/fetch-pob.mjs' });
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts['pob:fetch']).toBe('node scripts/fetch-pob.mjs');
  });

  it('without mise, runs a tool from PATH with no nice: directly, or on Windows as one command line through a shell', () => {
    const out = evalModule(
      `process.stdout.write(JSON.stringify([` +
        `m.toolCommand(['pnpm', 'build'], { mise: false, platform: 'linux' }),` +
        `m.toolCommand(['pnpm', 'exec', 'jest', '--outputFile=/s/gate 1.json'], { nice: true, mise: false, platform: 'linux' }),` +
        `m.toolCommand(['pnpm', 'exec', 'jest', '--outputFile=C:\\\\s\\\\gate 1.json', '--', 'a.test.ts'], { nice: true, mise: false, platform: 'win32' })]));`,
    );
    expect(out).toEqual([
      { cmd: 'pnpm', args: ['build'], shell: false },
      { cmd: 'pnpm', args: ['exec', 'jest', '--outputFile=/s/gate 1.json'], shell: false },
      { cmd: 'pnpm exec jest "--outputFile=C:\\s\\gate 1.json" -- a.test.ts', args: [], shell: true },
    ]);
  });

  it("with mise, the commands are mise's, as before: `mise run pob:fetch`, `mise exec --`, and the gate at nice 19", () => {
    const out = evalModule(
      `process.stdout.write(JSON.stringify([m.fetchPinCommand({ mise: true }),` +
        `m.toolCommand(['pnpm', 'build'], { mise: true, platform: 'linux' }),` +
        `m.toolCommand(['pnpm', 'test'], { nice: true, mise: true, platform: 'linux' })]));`,
    );
    expect(out).toEqual([
      { cmd: 'mise', args: ['run', 'pob:fetch'], shown: 'mise run pob:fetch' },
      { cmd: 'mise', args: ['exec', '--', 'pnpm', 'build'], shell: false },
      { cmd: 'nice', args: ['-n', '19', 'mise', 'exec', '--', 'pnpm', 'test'], shell: false },
    ]);
  });

  it('names mise nowhere else but its lookup and the luajit fallback, after the built and PATH copies', () => {
    const code = fs
      .readFileSync(SCRIPT, 'utf8')
      .split('\n')
      .filter((l) => !/^\s*(\/\/|\*|\/\*\*)/.test(l));
    const uses = code.filter((l) => /['"`](mise|nice)['"`]|mise run|mise exec/.test(l)).map((l) => l.trim());
    expect(uses).toEqual([
      "const r = runOk('mise', ['which', 'luajit']);",
      "return onPath(platform === 'win32' ? 'mise.exe' : 'mise', env) !== null;",
      "? { cmd: 'mise', args: ['run', 'pob:fetch'], shown: 'mise run pob:fetch' }",
      "if (mise) return nice ? { cmd: 'nice', args: ['-n', '19', 'mise', 'exec', '--', ...args], shell: false } : { cmd: 'mise', args: ['exec', '--', ...args], shell: false };",
    ]);
  });
});

// A hold gate: any pin change fails it until the user's HG-11 for that upgrade moves it with the pin (v0.24.0's did).
describe('AC-W164: the pin is v0.24.0 (HG-11)', () => {
  it('pob-pin.json and the pin literals in the tests name v0.24.0, and no other release', () => {
    const pin = JSON.parse(fs.readFileSync(path.join(REPO, 'pob-pin.json'), 'utf8'));
    expect({ tag: pin.tag, commit: pin.commit }).toEqual({
      tag: 'v0.24.0',
      commit: '473b801a0c64ab8d735f92077334e49134c4c8c5',
    });
    for (const rel of ['tests/unit/pobPin.test.ts', 'tests/integration/protocol.lua.test.ts']) {
      const text = fs.readFileSync(path.join(REPO, rel), 'utf8');
      expect({ rel, v0240: text.includes('0.24.0') }).toEqual({ rel, v0240: true });
      const others = (text.match(/0\.2\d\.\d+/g) ?? []).filter((v) => v !== '0.24.0');
      expect({ rel, others }).toEqual({ rel, others: [] });
    }
  });
});
