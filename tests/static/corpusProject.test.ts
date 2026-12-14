/**
 * AC-W165 and approval choice A (WU-170, amendment 17 §4, D-527, C-68): the corpus is its own Jest project, outside
 * the default run, and the committed corpus holds the call set §4 names.
 *
 * - `jest.config.cjs` (the default run: `pnpm test`, `pnpm run gate`, `mise run test`) lists no corpus file, and
 *   `jest.corpus.config.cjs` lists exactly the corpus files; no package script runs the corpus's config.
 * - `tests/fixtures/corpus/`: every entry is in Appendix A.1's form on the pin, its rules among the named ones; it holds
 *   every call of `tool-calls.json`, the same read tools over every fixture build, node power with its time apart, the
 *   trade queries with their requests, both saves, every plan fixture's compile, the four scripts, and a call for each
 *   of §4's listed changes.
 */
import { describe, it, expect } from '@jest/globals';
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const REPO = path.resolve(__dirname, '..', '..');
const CORPUS = path.join(REPO, 'tests', 'fixtures', 'corpus');
const ENV = { PATH: path.dirname(process.execPath), LANG: 'C', SYSTEMROOT: process.env.SYSTEMROOT ?? '' };
const rel = (p: string) => path.relative(REPO, p).split(path.sep).join('/');

function listTests(config: string): string[] {
  const r = spawnSync(process.execPath, [path.join(REPO, 'node_modules', 'jest', 'bin', 'jest.js'), '--listTests', '--config', path.join(REPO, config)], {
    cwd: REPO,
    env: ENV,
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(`jest --listTests failed: ${r.stderr}`);
  return r.stdout
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '')
    .map((l) => rel(l.trim()))
    .sort();
}

const CORPUS_FILES = fs
  .readdirSync(path.join(REPO, 'tests', 'corpus'))
  .filter((f) => f.endsWith('.corpus.ts'))
  .map((f) => `tests/corpus/${f}`)
  .sort();

describe('choice A: the corpus is its own Jest project, outside the default run', () => {
  it('the default config lists no corpus file; the corpus config lists exactly the corpus files', () => {
    expect(CORPUS_FILES.length).toBeGreaterThanOrEqual(5);
    const defaults = listTests('jest.config.cjs');
    expect(defaults.length).toBeGreaterThan(100);
    expect(defaults.filter((f) => f.startsWith('tests/corpus/') || f.endsWith('.corpus.ts'))).toEqual([]);
    expect(listTests('jest.corpus.config.cjs')).toEqual(CORPUS_FILES);
  });

  it("no package script, mise task or the gate's runs name the corpus's config", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(Object.entries(pkg.scripts).filter(([, v]) => /jest\.corpus\.config|corpus\.mjs/.test(v))).toEqual([]);
    expect(fs.readFileSync(path.join(REPO, 'mise.toml'), 'utf8')).not.toMatch(/jest\.corpus\.config|corpus\.mjs/);
    expect(fs.readFileSync(path.join(REPO, 'scripts', 'gate-compare.mjs'), 'utf8')).not.toMatch(/jest\.corpus\.config|corpus\.mjs/);
  });
});

// ------------------------------------------------------------------------------------------------------------
// The committed corpus

interface Entry {
  call: { tool: string; args: Record<string, unknown> | unknown[]; fixture: string };
  reply: Record<string, unknown>;
  normalized: string[];
  pin: string;
  timingMs?: number;
}

function readCorpus(): Array<{ file: string; entry: Entry }> {
  const out: Array<{ file: string; entry: Entry }> = [];
  for (const folder of fs.readdirSync(CORPUS).sort()) {
    for (const f of fs.readdirSync(path.join(CORPUS, folder))) {
      out.push({ file: `${folder}/${f}`, entry: JSON.parse(fs.readFileSync(path.join(CORPUS, folder, f), 'utf8')) as Entry });
    }
  }
  return out;
}

const ENTRIES = fs.existsSync(CORPUS) ? readCorpus() : [];
const calls = ENTRIES.map((e) => e.entry.call);
const has = (tool: string, fixture: string, args?: Record<string, unknown>) =>
  calls.some((c) => c.tool === tool && c.fixture === fixture && (args === undefined || Object.entries(args).every(([k, v]) => JSON.stringify((c.args as Record<string, unknown>)[k]) === JSON.stringify(v))));

describe('AC-W165: the committed corpus holds the call set', () => {
  it("every entry is in A.1's form on the pin, named <n>.json in its tool's or script's folder, its rules the named ones", () => {
    expect(ENTRIES.length).toBeGreaterThan(500);
    const pin = (JSON.parse(fs.readFileSync(path.join(REPO, 'pob-pin.json'), 'utf8')) as { tag: string }).tag;
    const r = spawnSync(
      process.execPath,
      ['--input-type=module', '-e', `import { RULE_NAMES } from ${JSON.stringify(pathToFileURL(path.join(REPO, 'scripts', 'corpus-normalize.mjs')).href)}; process.stdout.write(JSON.stringify(RULE_NAMES));`],
      { cwd: REPO, env: ENV, encoding: 'utf8' },
    );
    const rules = JSON.parse(r.stdout) as string[];
    for (const { file, entry } of ENTRIES) {
      expect({ file, ok: /^[\w.-]+\/\d+\.json$/.test(file) }).toEqual({ file, ok: true });
      expect({ file, keys: Object.keys(entry).filter((k) => k !== 'timingMs') }).toEqual({ file, keys: ['call', 'reply', 'normalized', 'pin'] });
      expect({ file, pin: entry.pin }).toEqual({ file, pin });
      expect({ file, call: Object.keys(entry.call) }).toEqual({ file, call: ['tool', 'args', 'fixture'] });
      expect({ file, unnamed: entry.normalized.filter((n) => !rules.includes(n)) }).toEqual({ file, unnamed: [] });
    }
  });

  it('every call of tool-calls.json', () => {
    const samples = JSON.parse(fs.readFileSync(path.join(REPO, 'tests', 'fixtures', 'tool-calls.json'), 'utf8')) as Array<{ tool: string; args: unknown }>;
    samples.forEach((s, n) => {
      expect(calls.filter((c) => c.fixture === `tool-calls.json#${n}`).map((c) => [c.tool, c.args])).toEqual([[s.tool, s.args]]);
    });
  });

  it('the same read tools over every fixture build, node power with its time apart, the trade queries with their requests, and both saves', () => {
    // Fixture builds added after the last capture: the corpus diff shows their entries as new until a re-capture takes
    // them (M-31's, WU-179, took weapon-set-2.xml); the check below fails while this list names a captured build.
    const NOT_YET_CAPTURED: string[] = [];
    const builds = fs.readdirSync(path.join(REPO, 'tests', 'fixtures', 'builds')).filter((f) => f.endsWith('.xml') && !NOT_YET_CAPTURED.includes(f)).sort();
    const toolsOn = (b: string) => [...new Set(calls.filter((c) => c.fixture === `builds/${b}`).map((c) => c.tool))].sort();
    for (const b of NOT_YET_CAPTURED) expect({ b, captured: toolsOn(b) }).toEqual({ b, captured: [] });
    // The listed changes' calls (below) add a path on the golden build that the other builds don't share.
    const golden = toolsOn('grenadator.xml').filter((t) => t !== 'find_path_to_node');
    for (const t of ['analyze_build', 'get_build_stats', 'lua_get_stats', 'get_passive_upgrades', 'get_node_power', 'trade_query_options', 'find_upgrades', 'export_build', 'lua_save_build']) {
      expect(golden).toContain(t);
    }
    for (const b of builds) expect({ b, tools: toolsOn(b).filter((t) => golden.includes(t)) }).toEqual({ b, tools: golden });
    for (const { file, entry } of ENTRIES.filter((e) => e.entry.call.fixture.startsWith('builds/'))) {
      if (entry.call.tool === 'get_node_power') expect({ file, timing: typeof entry.timingMs }).toEqual({ file, timing: 'number' });
      if (entry.call.tool === 'find_upgrades') expect({ file, requests: Array.isArray(entry.reply.requests) }).toEqual({ file, requests: true });
    }
    // The trade queries themselves: find_upgrades sent its search (a sentinel session, fixtureFetch's answers), not `no_session`.
    const searched = ENTRIES.filter((e) => e.entry.call.fixture.startsWith('builds/') && e.entry.call.tool === 'find_upgrades').filter((e) =>
      (e.entry.reply.requests as Array<{ url: string }>).some((r) => /\/api\/trade2\/search\//.test(r.url)),
    );
    expect(searched.length).toBeGreaterThan(builds.length);
  });

  it('every plan fixture compiled, and the four scripts', () => {
    const plans: string[] = [];
    const walk = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        if (e.isDirectory()) walk(path.join(d, e.name));
        else if (e.name === 'plan.json') plans.push(rel(path.join(d, e.name)).replace(/^tests\/fixtures\//, ''));
      }
    };
    walk(path.join(REPO, 'tests', 'fixtures', 'plans'));
    for (const p of plans) expect({ p, compiled: has('compile_plan', p, { measure_only: true }) }).toEqual({ p, compiled: true });
    const scripts = [...new Set(calls.map((c) => c.tool).filter((t) => t.endsWith('.mjs')))].sort();
    expect(scripts).toEqual(['check-run.mjs', 'league-digest.mjs', 'overlay.mjs', 'rules-index.mjs']);
    for (const d of fs.readdirSync(path.join(REPO, 'data', 'league')).filter((f) => f.endsWith('.md'))) {
      expect({ d, reflag: has('league-digest.mjs', `data/league/${d}`) }).toEqual({ d, reflag: true });
    }
  });

  it("a call for each of §4's listed changes", () => {
    const listed: Array<[string, string, Record<string, unknown>?]> = [
      ['compile_plan', 'plans/tree-0_4/plan.json'],
      ['compile_plan', 'plans/tree-unserved/plan.json'],
      ['plan_from_build', 'builds/tree-0_4.xml', { tree: 'newest' }],
      ['plan_from_build', 'builds/tree-0_4.xml', { tree: 'keep' }],
      ['search_tree_nodes', 'TreeData/0_5', { ascendancy: 'Ritualist' }],
      ['find_path_to_node', 'builds/grenadator.xml', { target_node_id: 30233 }],
      ['analyze_build', 'builds/no-tree-version.xml'],
      ['get_nearby_nodes', 'builds/no-tree-version.xml'],
      ['get_nearby_nodes', 'builds/tree-3_26.xml'],
      ['compare_trees', 'builds/tree-3_26.xml'],
      ['analyze_build', 'builds/tree-3_26.xml'],
    ];
    for (const [tool, fixture, args] of listed) expect({ tool, fixture, args, made: has(tool, fixture, args) }).toEqual({ tool, fixture, args, made: true });
    const tree04 = fs.readFileSync(path.join(REPO, 'tests', 'fixtures', 'plans', 'tree-0_4', 'plan.json'), 'utf8');
    expect(tree04).toContain('"treeVersion": "0_4"');
    expect(fs.readFileSync(path.join(REPO, 'tests', 'fixtures', 'builds', 'no-tree-version.xml'), 'utf8')).not.toContain('treeVersion');
  });
});
