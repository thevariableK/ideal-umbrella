/**
 * AC-W174's static half (WU-175, amendment 17 §10, D-533, C-71): the coupling registry, `scripts/pob-mirrors.json`, and
 * the shape probes' list, no engine.
 *
 * The registry names the 23 mirrors of PoB code or constants (Lua or TypeScript; S-6 S3 §1's 14, U-10's default
 * attack classes and U-11's group weapon set, and the v0.25.0 upgrade's trigger test and Energy meta gems, U-9, and node
 * power's cache key, U-12, and the four WU-185's replay found, registered at M-34's follow-up F4), the bridge's two
 * `debug.getupvalue` reads and its override of `calcs.deflectChance`, each with our copy and the fingerprints of the PoB
 * code it relies on in D-509's form (amendment 16 Appendix A.3). `scripts/patch-fingerprints.mjs` checks them as it
 * checks the patches': on the pin every one matches, and a changed line inside one fails naming the entry and the PoB
 * file. The shape probes' list (`scripts/pob-internals.symbols.json`, `shapes`) names each config option the bridge writes
 * with the file that writes it; the upgrade script lists a failing shape probe as judgment (`failedShapes`). The probes'
 * engine half is `tests/integration/pobInternals.test.ts`.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { manifestSha1 } from '../../src/engine/pinCheck';

const REPO = path.resolve(__dirname, '..', '..');
const SCRIPT = path.join(REPO, 'scripts', 'patch-fingerprints.mjs');
const POB_SRC = path.join(REPO, 'vendor', 'PathOfBuilding-PoE2', 'src');
const REGISTRY = path.join(REPO, 'scripts', 'pob-mirrors.json');

interface Fingerprint {
  file: string;
  func?: string;
  line?: string;
  from?: string;
  to?: string;
  sha1: string;
  form: 'function' | 'line' | 'range' | null;
  at: [number, number] | null;
  ok: boolean;
  problem: string | null;
}

interface Entry {
  id: string;
  kind: 'mirror' | 'upvalue' | 'override';
  copies: string;
  ours: { file: string; anchor: string }[];
  fingerprints: Fingerprint[];
}

interface Result {
  entries: unknown[];
  failures: string[];
  mirrors: Entry[];
  mirrorFailures: string[];
}

function run(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: os.tmpdir(), env: { PATH: '/usr/bin:/bin', LANG: 'C' }, encoding: 'utf8', timeout: 60000 });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

function check(src?: string): { status: number | null; result: Result } {
  const r = run(['--json', ...(src ? ['--src', src] : [])]);
  expect({ stderr: r.stderr }).toEqual({ stderr: '' });
  return { status: r.status, result: JSON.parse(r.stdout) as Result };
}

/** One of the upgrade script's exports called on JSON arguments, in a child node (Jest compiles TypeScript as CommonJS). */
function callExport(name: string, ...args: unknown[]): unknown {
  const script = path.join(REPO, 'scripts', 'pin-upgrade.mjs');
  const code = `const m = await import(${JSON.stringify(`file://${script.split(path.sep).join('/')}`)}); process.stdout.write(JSON.stringify(m[${JSON.stringify(name)}](...${JSON.stringify(args)})));`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: REPO, env: { PATH: '/usr/bin:/bin', LANG: 'C' }, encoding: 'utf8', timeout: 30_000 });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

let onPin: { status: number | null; result: Result };
beforeAll(() => {
  onPin = check();
});

/**
 * S-6 S3 §1's 14 mirrors (9 drifted by v0.25.0, 5 held), the v0.24.0 upgrade's default attack classes (U-10) and
 * a group's weapon set as PoB loads it (U-11), and the v0.25.0 upgrade's copy of PoB's trigger test, local since
 * v0.25.0, and its list of the meta gems whose Energy PoB models (U-9), and PoB's node power cache key (U-12); and the
 * four WU-185's replay found outside the registry (M-34's follow-up F4): the weapon-set pathing rule (its four copies),
 * the TypeScript port of escapeGGGString, the trade category ids, and coverage's ranged and zero-value line rule.
 */
const MIRRORS = [
  'trade-query-driver', 'trade-filter-budget', 'config-show-gates', 'config-condition-keys', 'custom-mod-lines',
  'unique-loading', 'rune-list-entries', 'variant-filter', 'gem-group-count', 'default-attack-class',
  'group-weapon-set', 'trade-currencies', 'trade-types', 'trade-sort-weights', 'trade-dialog-defaults', 'arbiter-evade',
  'is-triggered', 'meta-gem-configs', 'power-cache-key', 'weapon-set-pathing', 'trade-mod-markup', 'trade-categories',
  'ranged-zero-value',
];

describe('AC-W174 (WU-175): the coupling registry names every mirror, upvalue read and override (D-533, C-71)', () => {
  it('holds the 23 mirrors, the two upvalue reads and the deflectChance override, each id once', () => {
    const entries = onPin.result.mirrors;
    expect(entries.filter((e) => e.kind === 'mirror').map((e) => e.id)).toEqual(MIRRORS);
    expect(entries.filter((e) => e.kind === 'upvalue').map((e) => e.id)).toEqual(['upvalue-innerShown', 'upvalue-runeModLines']);
    expect(entries.filter((e) => e.kind === 'override').map((e) => e.id)).toEqual(['override-deflectChance']);
    expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length);
  });

  it('each names our copy, in Lua or TypeScript, by a text found once in its file, and what it copies', () => {
    for (const e of onPin.result.mirrors) {
      expect({ id: e.id, copies: typeof e.copies === 'string' && e.copies.length > 20, ours: e.ours.length > 0 }).toEqual({ id: e.id, copies: true, ours: true });
      for (const o of e.ours) {
        expect({ id: e.id, file: o.file, kind: /^(pob-api\/.*\.lua|src\/.*\.ts)$/.test(o.file) }).toEqual({ id: e.id, file: o.file, kind: true });
        const text = fs.readFileSync(path.join(REPO, o.file), 'utf8');
        expect({ id: e.id, file: o.file, anchor: o.anchor, found: text.split(o.anchor).length - 1 }).toEqual({ id: e.id, file: o.file, anchor: o.anchor, found: 1 });
      }
    }
    // Both languages: the filter budget is TypeScript, the trade constants are copied into both.
    const files = onPin.result.mirrors.flatMap((e) => e.ours.map((o) => o.file));
    expect(files.some((f) => f.endsWith('.ts'))).toBe(true);
    expect(files.some((f) => f.endsWith('.lua'))).toBe(true);
  });

  it('names the two upvalue reads and the override where the bridge makes them', () => {
    const ours = (id: string) => onPin.result.mirrors.find((e) => e.id === id)!.ours[0];
    const compile = fs.readFileSync(path.join(REPO, 'pob-api', 'API', 'Compile.lua'), 'utf8');
    const overlay = fs.readFileSync(path.join(REPO, 'pob-api', 'API', 'Overlay.lua'), 'utf8');
    const body = (text: string, anchor: string) => text.slice(text.indexOf(anchor), text.indexOf('\nend\n', text.indexOf(anchor)));
    expect(ours('upvalue-innerShown').file).toBe('pob-api/API/Compile.lua');
    expect(body(compile, ours('upvalue-innerShown').anchor)).toContain("if name == 'innerShown' then");
    expect(ours('upvalue-runeModLines').file).toBe('pob-api/API/Overlay.lua');
    expect(body(overlay, ours('upvalue-runeModLines').anchor)).toContain("if name == 'runeModLines' and type(value) == 'table' then");
    expect(ours('override-deflectChance').file).toBe('pob-api/API/Compile.lua');
    expect(body(compile, ours('override-deflectChance').anchor)).toContain('calcs.deflectChance = function(deflection) return own(deflection, 0) end');
    // Every debug.getupvalue call of the bridge is one of the two, or one of TestOps' two (D-534, test-only): its read of
    // the same rune list, registered as the entry's second copy, and trade's read of our own API/Trade.lua's upvalues.
    const walk = (dir: string): string[] =>
      fs.readdirSync(path.join(REPO, 'pob-api', 'API', dir), { withFileTypes: true }).flatMap((d) =>
        d.isDirectory() ? walk(path.posix.join(dir, d.name)) : d.name.endsWith('.lua') ? [path.posix.join(dir, d.name)] : [],
      );
    const calls = walk('').flatMap((f) => {
      const lines = fs.readFileSync(path.join(REPO, 'pob-api', 'API', f), 'utf8').split('\n');
      return lines.filter((l) => /debug\.getupvalue\(/.test(l) && !/^\s*--/.test(l)).map(() => f);
    });
    expect(calls.sort()).toEqual(['Compile.lua', 'Overlay.lua', 'TestOps/Item.lua', 'TestOps/Item.lua']);
    expect(onPin.result.mirrors.find((e) => e.id === 'upvalue-runeModLines')!.ours[1]).toEqual({
      file: 'pob-api/API/TestOps/Item.lua',
      anchor: 'debug.getupvalue(itemsTab.GetValidRunesForItem, i)',
    });
  });

  it('each entry has fingerprints of a known form with a sha1, the three forms all in use', () => {
    const forms = new Set<string>();
    for (const e of onPin.result.mirrors) {
      expect({ id: e.id, fingerprints: e.fingerprints.length > 0 }).toEqual({ id: e.id, fingerprints: true });
      for (const fp of e.fingerprints) {
        expect({ id: e.id, form: fp.form !== null, sha1: /^[0-9a-f]{40}$/.test(fp.sha1) }).toEqual({ id: e.id, form: true, sha1: true });
        forms.add(fp.form!);
      }
    }
    expect([...forms].sort()).toEqual(['function', 'line', 'range']);
  });
});

describe('AC-W174 (WU-175): the registry matches the pin, and a changed line fails naming the entry and the file (D-533)', () => {
  const tmps: string[] = [];
  afterAll(() => {
    for (const t of tmps) fs.rmSync(t, { recursive: true, force: true });
  });

  it('on the pin every fingerprint matches, each sha1 manifestSha1 of the cut lines, and the script exits 0', () => {
    expect({ status: onPin.status, failures: onPin.result.failures, mirrorFailures: onPin.result.mirrorFailures }).toEqual({ status: 0, failures: [], mirrorFailures: [] });
    for (const e of onPin.result.mirrors) {
      for (const fp of e.fingerprints) {
        const lines = fs.readFileSync(path.join(POB_SRC, fp.file), 'utf8').split(/\r\n|\r|\n/);
        const [first, last] = fp.at!;
        const cut = lines.slice(first - 1, last);
        expect({ id: e.id, ok: fp.ok, sha1: manifestSha1(Buffer.from(`${cut.join('\n')}\n`)) }).toEqual({ id: e.id, ok: true, sha1: fp.sha1 });
      }
    }
  });

  /** A temporary src tree holding a copy of every file the registry fingerprints, with `edit` applied to `file`. */
  function treeWith(file: string, edit: (text: string) => string): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pob2-mirrors-'));
    tmps.push(root);
    const files = new Set(onPin.result.mirrors.flatMap((e) => e.fingerprints.map((fp) => fp.file)));
    for (const f of files) {
      fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
      fs.copyFileSync(path.join(POB_SRC, f), path.join(root, f));
    }
    const target = path.join(root, file);
    const before = fs.readFileSync(target, 'utf8');
    const after = edit(before);
    expect(after).not.toBe(before);
    fs.writeFileSync(target, after);
    return root;
  }

  /** Replace one line, whatever the checkout's line endings. */
  const replaceLine = (from: string, to: string) => (t: string) => t.replace(from, to);

  it.each([
    {
      what: "a currency added to the trade dialog's table (a Lua and TypeScript mirror)",
      id: 'trade-currencies',
      file: 'Classes/TradeQueryGenerator.lua',
      edit: replaceLine('{ name = "Mirror of Kalandra", id = "mirror" }', '{ name = "Mirror of Kalandra", id = "mirror" },\n\t{ name = "Perfect Jeweller\'s Orb", id = "perfect-jewellers" }'),
      says: 'the code changed',
    },
    {
      what: 'the complexity budget raised (the TypeScript prefit models it)',
      id: 'trade-filter-budget',
      file: 'Classes/TradeQueryGenerator.lua',
      edit: replaceLine('local complexityBudget = 200 - 54 - 4 - 4', 'local complexityBudget = 250 - 54 - 4 - 4'),
      says: 'the code changed',
    },
    {
      what: 'the weapon-set pathing rule changed (four copies, in Lua and TypeScript)',
      id: 'weapon-set-pathing',
      file: 'Classes/PassiveSpec.lua',
      edit: replaceLine('return nodeMode == 0 or allocMode > 0 and nodeMode == allocMode', 'return nodeMode == 0 or nodeMode == allocMode'),
      says: 'the code changed',
    },
    {
      what: 'a markup rule added to escapeGGGString (the TypeScript port copies it)',
      id: 'trade-mod-markup',
      file: 'Modules/Common.lua',
      edit: replaceLine(':gsub("<[^>]+>{([^}]+)}", "%1")', ':gsub("<[^>]+>{([^}]+)}", "%1")\n\t\t:gsub("{{([^}]+)}}", "%1")'),
      says: 'the code changed',
    },
    {
      what: 'innerShown read one closure deeper',
      id: 'upvalue-innerShown',
      file: 'Classes/ConfigTab.lua',
      edit: replaceLine('local innerShown = control.shown', 'local innerShown = function() return control.shown end'),
      says: 'is missing',
    },
    {
      what: 'the deflect formula changed',
      id: 'override-deflectChance',
      file: 'Modules/CalcDefence.lua',
      edit: replaceLine('local chanceToNotDeflect = accuracy / ( accuracy + deflection * 0.12 ) * 150 - 50', 'local chanceToNotDeflect = accuracy / ( accuracy + deflection * 0.15 ) * 150 - 50'),
      says: 'the code changed',
    },
  ])('with $what, it exits 1 naming $id and $file, and only that entry differs', ({ id, file, edit, says }) => {
    const src = treeWith(file, edit);
    const { status, result } = check(src);
    expect(status).toBe(1);
    const bad = result.mirrors.flatMap((e) => e.fingerprints.filter((fp) => !fp.ok).map((fp) => ({ id: e.id, file: fp.file })));
    expect(bad).toEqual([{ id, file }]);
    expect(result.mirrorFailures).toHaveLength(1);
    const entry = result.mirrors.find((e) => e.id === id)!;
    expect(result.mirrorFailures[0].startsWith(`${id} (${entry.kind}, scripts/pob-mirrors.json; ours: ${entry.ours.map((o) => o.file).join(', ')}): ${file}, `)).toBe(true);
    expect(result.mirrorFailures[0]).toContain(says);
    // The plain output names them too.
    const plain = run(['--src', src]);
    expect(plain.status).toBe(1);
    expect(plain.stdout).toContain(`CHANGED ${id} ${file}: `);
    expect(plain.stdout).toContain(`${id} (${entry.kind}, `);
  });

  it('refuses a registry entry with no kind, exit 2', () => {
    const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'pob2-mirrors-repo-'));
    tmps.push(repo);
    for (const f of ['pob-api/API/ParseFixes.lua', 'pob-api/API/Patches.lua']) {
      fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true });
      fs.copyFileSync(path.join(REPO, f), path.join(repo, f));
    }
    fs.mkdirSync(path.join(repo, 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'scripts', 'pob-mirrors.json'), JSON.stringify({ entries: [{ id: 'x', ours: [], fingerprints: [] }] }));
    const r = run(['--repo', repo, '--src', POB_SRC]);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('scripts/pob-mirrors.json: entry 0 needs an id, a kind');
  });
});

describe('AC-W174 (WU-175): the shape probes\' list, and the upgrade script\'s judgment (D-533)', () => {
  const list = JSON.parse(fs.readFileSync(path.join(REPO, 'scripts', 'pob-internals.symbols.json'), 'utf8')) as {
    shapes: { configOptions: { options: { var: string; type: string; writer: string }[] }; upvalues: { reads: { id: string; reader: string }[] } };
  };

  it('names each config option the bridge writes with the file that writes it, which names it', () => {
    const options = list.shapes.configOptions.options;
    expect(options.length).toBeGreaterThanOrEqual(20);
    expect(new Set(options.map((o) => o.var)).size).toBe(options.length);
    for (const o of options) {
      const text = fs.readFileSync(path.join(REPO, o.writer), 'utf8');
      const named = [`'${o.var}'`, `"${o.var}"`, ` ${o.var} = `, `{ ${o.var} = `].some((form) => text.includes(form));
      expect({ var: o.var, writer: o.writer, named }).toEqual({ var: o.var, writer: o.writer, named: true });
    }
    // The bridge's own writes are all listed. Not customMods: since PoB 0.24 the bridge writes a config set's custom
    // modifiers into its blocks, no option (U-3), which the custom-mod-lines entry fingerprints.
    const bridge = options.filter((o) => o.writer.startsWith('pob-api/')).map((o) => o.var).sort();
    expect(bridge).toEqual(['EHPUnluckyWorstOf', 'conditionBeenHitRecently', 'conditionEnemyBlinded', 'enemyColdResist', 'enemyFireResist', 'enemyIsBoss', 'enemyLightningResist', 'windDancerStacks'].sort());
  });

  it('names the two upvalue reads by the module that makes them', () => {
    expect(list.shapes.upvalues.reads.map((r) => [r.id, r.reader])).toEqual([
      ['innerShown', 'pob-api/API/Compile.lua'],
      ['runeModLines', 'pob-api/API/Overlay.lua'],
    ]);
  });

  it("asks the upgrade script for the six probes, and lists each that fails on the new tree with its old pin's result", () => {
    const ids = callExport('shapeIds', list) as string[];
    expect(ids).toEqual(['itemBasesByName', 'configOptions', 'runeFields', 'upvalue.innerShown', 'upvalue.runeModLines', 'finishQuery']);
    const ok = (detail = 'fine') => ({ ok: true, detail });
    const oldOut = { shapes: Object.fromEntries(ids.map((id) => [id, ok()])) };
    expect(callExport('failedShapes', oldOut, oldOut, ids)).toEqual([]);
    const newOut = { shapes: { ...oldOut.shapes, runeFields: { ok: false, detail: 'Runes entries: rank missing (570)' } } };
    delete (newOut.shapes as Record<string, unknown>).finishQuery;
    expect(callExport('failedShapes', oldOut, newOut, ids)).toEqual([
      { id: 'runeFields', detail: 'Runes entries: rank missing (570)', oldPin: 'passed' },
      { id: 'finishQuery', detail: 'the probe reported nothing for it', oldPin: 'passed' },
    ]);
    // A probe that wrote no shapes at all lists every one.
    expect((callExport('failedShapes', {}, {}, ids) as unknown[]).length).toBe(6);
  });
});
