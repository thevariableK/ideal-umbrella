/**
 * Contract coverage (D-534, C-72; AC-W177), static: every bridge action and every TestOps operation has a contract
 * test, and no contract test asserts a calculated figure.
 *
 * **The lists.** The actions are `ACTION_NAMES` in `src/engine/schemas.ts`, checked here equal to the keys of its
 * `ActionParamsMap` (read from the source) and of `replySchemas`; the test actions (`__test_*`, C-2) are in none of
 * them, so they need no contract test of their own. TestOps' operations, when `pob-api/API/TestOps.lua` exists, are
 * the keys of the table literal its module assigns to `M.OPS` (or `M.ops`, `M.operations`, `M.handlers`): `name = …`
 * or `['name'] = …` at the table's top level. If the file exists and no such table is found, or it names no
 * operation, the test fails (the parser must learn the new form) rather than pass with nothing to check. When
 * `src/engine/schemas.ts` exports `TEST_OPS`, it must equal that list.
 *
 * **The rule.** An action `<a>` is covered when a contract test file, `tests/integration/contract*.test.ts`, holds a
 * test (`it(…)` or `test(…)`, the name a string literal) whose name begins with `<a>:`, and the same file names the
 * action as a string literal (`'<a>'`), so the test can call it. A TestOps operation `<op>` is covered by a test whose
 * name begins with `testops.<op>:` (TestOps' own file may name its ops through `TEST_OPS`, so no literal is asked).
 *
 * **The figure check, and its limit.** A contract test checks shapes and behaviour, never a value PoB calculates:
 * values stay in the golden and recorded-figure tests, so a content change in a PoB release doesn't read as a code
 * break (D-534). In every contract file, each `expect(<subject>).<matcher>(<args>)` is read, and it fails when
 *   1. the matcher is `toBeCloseTo` (a tolerance is only ever for a figure); or
 *   2. the subject reads a stat key (`.Life`, `['Life']`) or an output (`.output.X`, `.outputs.X`, `.outputs[…]`),
 *      and the matcher (`toBe`, `toEqual`, `toStrictEqual`, `toBeGreaterThan`, …) compares it with a non-zero number
 *      literal; or
 *   3. the matcher's arguments hold an object property `<stat key>: <non-zero number literal>`.
 * The stat keys are the bridge's default stat fields (`M.DEFAULT_STAT_FIELDS` in `pob-api/API/BuildOps.lua`) and the
 * server's stat lists (`OFFENSE_STAT_FIELDS`, `DEFENSE_DETAIL_FIELDS`, `ADVICE_STAT_FIELDS`, `MEASURE_FIELDS`).
 * Comparing with zero (a sign) or with another reply's value (a relation) is allowed. The limit: the check reads the
 * text, so it can't see a figure compared through a variable holding a literal, through a helper of the test's own,
 * after arithmetic, or under a key outside those lists; review catches those.
 */
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from '@jest/globals';
import * as schemas from '../../src/engine/schemas';
import { ACTION_NAMES, replySchemas } from '../../src/engine/schemas';
import { DEFENSE_DETAIL_FIELDS, OFFENSE_STAT_FIELDS } from '../../src/handlers/luaHandlers';
import { ADVICE_STAT_FIELDS } from '../../src/advice/report';
import { MEASURE_FIELDS } from '../../src/plan/compiler';

const REPO = path.resolve(__dirname, '..', '..');
const INTEGRATION = path.join(REPO, 'tests', 'integration');
const TESTOPS = path.join(REPO, 'pob-api', 'API', 'TestOps.lua');

// ---------------------------------------------------------------------------------------------------------------
// Reading the sources

/** The index just past the bracket that closes the one at `open` (`(`, `[` or `{`), skipping JS strings and comments. */
function closeOf(text: string, open: number): number {
  const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
  const stack: string[] = [];
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === "'" || c === '"' || c === '`') {
      for (i++; i < text.length && text[i] !== c; i++) if (text[i] === '\\') i++;
      continue;
    }
    if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && text[i + 1] === '*') {
      i = text.indexOf('*/', i + 2) + 1;
      if (i === 0) return text.length;
      continue;
    }
    if (pairs[c]) stack.push(pairs[c]);
    else if (c === stack[stack.length - 1]) {
      stack.pop();
      if (stack.length === 0) return i + 1;
    }
  }
  return text.length;
}

/** The names of the tests (`it(…)`, `test(…)`, with `.only`/`.skip`) a test file declares with a literal name. */
function testNames(source: string): string[] {
  const names: string[] = [];
  const re = /(?<![\w.$])(?:it|test)(?:\.(?:only|skip|concurrent|failing))?\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;
  for (const m of source.matchAll(re)) {
    // A template literal's name counts up to its first interpolation.
    names.push(m[1] === '`' ? m[2].split('${')[0] : m[2]);
  }
  return names;
}

/** The keys of `ActionParamsMap`, read from `src/engine/schemas.ts`' text (an interface has no runtime value). */
function actionParamsMapKeys(source: string): string[] {
  const start = source.indexOf('export interface ActionParamsMap {');
  if (start < 0) throw new Error('src/engine/schemas.ts declares no ActionParamsMap');
  const open = source.indexOf('{', start);
  const body = source.slice(open + 1, closeOf(source, open) - 1);
  return [...body.matchAll(/^ {2}([A-Za-z_][A-Za-z0-9_]*)\??:/gm)].map((m) => m[1]);
}

/** Lua source with its comments blanked and each string kept (a key may be `['name']`). */
function stripLuaComments(source: string): string {
  return source.replace(/--\[(=*)\[[\s\S]*?\]\1\]/g, '').replace(/--[^\n]*/g, '');
}

/**
 * TestOps' operations: the top-level keys of the table literal assigned to `M.OPS` (`M.ops`, `M.operations`,
 * `M.handlers`). `null` when no such table is found.
 */
function testOpsOperations(lua: string): string[] | null {
  const source = stripLuaComments(lua);
  const m = /\bM\.(OPS|ops|operations|OPERATIONS|handlers)\s*=\s*\{/.exec(source);
  if (!m) return null;
  const open = m.index + m[0].length - 1;
  const body = source.slice(open + 1, closeOf(source, open) - 1);
  // Blank the nested tables and calls, so only the top level's keys remain.
  let flat = '';
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '{' || c === '(') {
      i = closeOf(body, i) - 1;
      flat += ' ';
    } else flat += c;
  }
  const names = new Set<string>();
  for (const k of flat.matchAll(/(?:^|[,;\s])(?:([A-Za-z_][A-Za-z0-9_]*)|\[\s*(['"])([^'"]+)\2\s*\])\s*=(?!=)/g)) {
    names.add(k[1] ?? k[3]);
  }
  return [...names].sort();
}

/** The contract test files and their text. */
function contractFiles(): Array<{ file: string; source: string }> {
  return fs
    .readdirSync(INTEGRATION)
    .filter((f) => /^contract.*\.test\.ts$/.test(f))
    .sort()
    .map((f) => ({ file: `tests/integration/${f}`, source: fs.readFileSync(path.join(INTEGRATION, f), 'utf8') }));
}

/**
 * The names with no contract test: `prefix + name + ':'` begins no test, or (with `named`) the test's file never names
 * `'name'`.
 */
function uncovered(
  names: readonly string[],
  prefix: string,
  files: Array<{ file: string; source: string }>,
  named = true,
): string[] {
  return names.filter(
    (name) =>
      !files.some(
        ({ source }) =>
          testNames(source).some((t) => t.startsWith(`${prefix}${name}:`)) &&
          (!named || source.includes(`'${name}'`) || source.includes(`"${name}"`)),
      ),
  );
}

// ---------------------------------------------------------------------------------------------------------------
// The figure check

/** The stat keys the figure check knows: the bridge's default stat fields and the server's stat lists. */
function statKeys(): string[] {
  const buildOps = fs.readFileSync(path.join(REPO, 'pob-api', 'API', 'BuildOps.lua'), 'utf8');
  const table = /M\.DEFAULT_STAT_FIELDS\s*=\s*\{([\s\S]*?)\n\}/.exec(buildOps);
  if (!table) throw new Error('pob-api/API/BuildOps.lua declares no M.DEFAULT_STAT_FIELDS table');
  const defaults = [...table[1].matchAll(/"([A-Za-z]+)"/g)].map((m) => m[1]);
  return [...new Set([...defaults, ...OFFENSE_STAT_FIELDS, ...DEFENSE_DETAIL_FIELDS, ...ADVICE_STAT_FIELDS, ...MEASURE_FIELDS])].sort();
}

const NUMERIC_MATCHERS = new Set([
  'toBe', 'toEqual', 'toStrictEqual', 'toBeGreaterThan', 'toBeGreaterThanOrEqual', 'toBeLessThan', 'toBeLessThanOrEqual',
]);
const NUMBER = String.raw`-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?`;

const nonZero = (literal: string) => Number(literal) !== 0;

/** One assertion: `expect(<subject>)[.not|.resolves|.rejects].<matcher>(<args>)`, and its line. */
interface Assertion {
  line: number;
  subject: string;
  matcher: string;
  args: string;
}

function assertions(source: string): Assertion[] {
  const out: Assertion[] = [];
  const re = /(?<![\w.$])expect\(/g;
  for (const m of source.matchAll(re)) {
    const open = m.index! + m[0].length - 1;
    const close = closeOf(source, open);
    const subject = source.slice(open + 1, close - 1);
    const tail = /^\s*(?:\.\s*(?:not|resolves|rejects)\s*)*\.\s*([A-Za-z]+)\s*\(/.exec(source.slice(close));
    if (!tail) continue;
    const argsOpen = close + tail[0].length - 1;
    const args = source.slice(argsOpen + 1, closeOf(source, argsOpen) - 1);
    out.push({ line: source.slice(0, m.index).split('\n').length, subject, matcher: tail[1], args });
  }
  return out;
}

/** The assertions of `source` that compare a calculated figure (the rules in the header), each `line: why`. */
function figureAssertions(source: string, keys: readonly string[]): string[] {
  const keyAlt = keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const readsStat = new RegExp(String.raw`(?:\.(?:${keyAlt})\b|\[\s*['"](?:${keyAlt})['"]\s*\]|\.outputs?\s*(?:\.\s*[A-Za-z_]|\[))`);
  const statProperty = new RegExp(String.raw`(?:^|[{,\s])['"]?(${keyAlt})['"]?\s*:\s*(${NUMBER})\s*(?=[,}\s])`, 'g');
  const found: string[] = [];
  for (const a of assertions(source)) {
    if (a.matcher === 'toBeCloseTo') {
      found.push(`${a.line}: toBeCloseTo compares a figure`);
      continue;
    }
    const literal = new RegExp(`^\\s*(${NUMBER})\\s*$`).exec(a.args);
    if (NUMERIC_MATCHERS.has(a.matcher) && literal && nonZero(literal[1]) && readsStat.test(a.subject)) {
      found.push(`${a.line}: expect(${a.subject.trim()}).${a.matcher}(${literal[1]}) compares a stat with a number`);
      continue;
    }
    for (const p of a.args.matchAll(statProperty)) {
      if (nonZero(p[2])) found.push(`${a.line}: ${a.matcher}({ ${p[1]}: ${p[2]} }) asserts a stat's value`);
    }
  }
  return found;
}

// ---------------------------------------------------------------------------------------------------------------

describe('AC-W177 (D-534, C-72): every bridge action and TestOps operation has a contract test (static)', () => {
  const files = contractFiles();

  it('the action list: ACTION_NAMES equals the keys of ActionParamsMap and of replySchemas', () => {
    const source = fs.readFileSync(path.join(REPO, 'src', 'engine', 'schemas.ts'), 'utf8');
    const mapKeys = actionParamsMapKeys(source);
    expect(mapKeys.length).toBeGreaterThan(40);
    expect([...mapKeys].sort()).toEqual([...ACTION_NAMES].sort());
    expect(Object.keys(replySchemas).sort()).toEqual([...ACTION_NAMES].sort());
    expect(ACTION_NAMES.filter((a) => a.startsWith('__test_'))).toEqual([]);
  });

  it('every action in the list has a contract test named `<action>: …` in tests/integration/contract*.test.ts', () => {
    expect(files.length).toBeGreaterThan(0);
    expect(uncovered(ACTION_NAMES, '', files)).toEqual([]);
  });

  it('every TestOps operation has a contract test named `testops.<op>: …`, when TestOps.lua exists', () => {
    if (!fs.existsSync(TESTOPS)) {
      // Before TestOps lands there is nothing to cover; TEST_OPS, if declared, must then be empty.
      expect((schemas as unknown as Record<string, unknown>).TEST_OPS ?? []).toEqual([]);
      return;
    }
    const ops = testOpsOperations(fs.readFileSync(TESTOPS, 'utf8'));
    expect({ parsed: ops !== null, why: 'no M.OPS table literal in pob-api/API/TestOps.lua: teach testOpsOperations its form' }).toEqual({
      parsed: true,
      why: expect.any(String),
    });
    expect(ops!.length).toBeGreaterThan(0);
    const declared = (schemas as unknown as Record<string, unknown>).TEST_OPS as readonly string[] | undefined;
    if (declared !== undefined) expect([...declared].sort()).toEqual(ops);
    expect(uncovered(ops!, 'testops.', files, false)).toEqual([]);
  });

  it('no contract test asserts a calculated figure (as far as the text shows; see the header)', () => {
    const keys = statKeys();
    expect(keys).toEqual(expect.arrayContaining(['Life', 'TotalDPS', 'FireResist', 'TotalEHP']));
    const found = files.flatMap(({ file, source }) => figureAssertions(source, keys).map((f) => `${file}:${f}`));
    expect(found).toEqual([]);
  });
});

describe('the contract coverage checks themselves', () => {
  const KEYS = ['Life', 'TotalDPS', 'FireResist'];

  it('testNames reads literal test names, a template up to its first interpolation, and skips other calls', () => {
    const source = [
      "it('get_tree: a read', async () => {});",
      'it.skip("set_tree: x", () => {});',
      'test(`node_power: ${x} more`, () => {});',
      "split('a: b'); submit('ping: no');",
      "it(\n  'ping: on its own line',\n  async () => {},\n);",
    ].join('\n');
    expect(testNames(source)).toEqual(['get_tree: a read', 'set_tree: x', 'node_power: ', 'ping: on its own line']);
  });

  it('uncovered needs the name and a colon at the start of a test, and the action named in the file', () => {
    const files = [{ file: 'a', source: "it('ping: pongs', () => call('ping'));\nit('AC-E24: version', () => call('version'));" }];
    expect(uncovered(['ping', 'version', 'get_tree'], '', files)).toEqual(['version', 'get_tree']);
    const ops = [{ file: 'b', source: "it('testops.item: builds', () => op('item'));\nit('testops.tree', () => op('tree'));" }];
    expect(uncovered(['item', 'tree'], 'testops.', ops, false)).toEqual(['tree']);
  });

  it('actionParamsMapKeys reads the interface\'s top-level keys only', () => {
    const source = 'export interface ActionParamsMap {\n  ping: NoParams;\n  /** doc: not_a_key */\n  set_tree: {\n    classId: number;\n  };\n  calc_with?: X;\n}\n';
    expect(actionParamsMapKeys(source)).toEqual(['ping', 'set_tree', 'calc_with']);
  });

  it('testOpsOperations reads the top-level keys of M.OPS in either key form, and null without one', () => {
    const lua = [
      '-- M.OPS = { fake = 1 }',
      'local M = {}',
      "M.OPS = {",
      "  build = 'API.TestOps.Build',",
      "  ['item'] = { nested = 1, deeper = { x = 2 } },",
      "  tree = require('API.TestOps.Tree'), -- a = b",
      '}',
      'return M',
    ].join('\n');
    expect(testOpsOperations(lua)).toEqual(['build', 'item', 'tree']);
    expect(testOpsOperations('local M = {}\nM.handle = function() end\nreturn M')).toBeNull();
  });

  it('figureAssertions flags a tolerance, a stat compared with a non-zero literal and a stat property; not shapes, signs or relations', () => {
    const flagged = [
      'expect(reply.stats.Life).toBe(1234);',
      "expect(r.output['TotalDPS']).toBeGreaterThan(10.5);",
      'expect(r.outputs.Foo).toEqual(3);',
      'expect(x).toBeCloseTo(0.3, 2);',
      'expect(reply.stats).toMatchObject({ Life: 512, Mana: 0 });',
      'expect(stats.FireResist).not.toBe(-60);',
    ];
    for (const line of flagged) expect({ line, found: figureAssertions(line, KEYS).length }).toEqual({ line, found: 1 });
    const allowed = [
      'expect(reply.stats.Life).toBeGreaterThan(0);',
      'expect(Number.isFinite(reply.stats.Life)).toBe(true);',
      'expect(some.stats.Life).toBe(all.stats.Life);',
      'expect(nodes.length).toBeLessThanOrEqual(5);',
      'expect(info.level).toBe(37);',
      'expect(result).toMatchObject({ count: 2, level: 10 });',
      'expect(Object.keys(r.output)).toEqual([\'Life\']);',
    ];
    for (const line of allowed) expect({ line, found: figureAssertions(line, KEYS) }).toEqual({ line, found: [] });
  });
});
