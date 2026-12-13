/**
 * The corpus's first section (amendment 17 §4, D-527): every call of `tests/fixtures/tool-calls.json`, made as the
 * hygiene test makes it (`tests/integration/toolHygiene.test.ts`): one server, a fresh copy of the golden build
 * reloaded before each sample, the sample's setup steps, then the sample, its trade and poe.ninja requests served by
 * `fixtureFetch`. An entry's arguments keep the file's placeholders (`$GOLDEN_BUILD_CODE`, ...), as written.
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { encodePobCode } from '../../src/utils/buildCode';
import { FIXTURES, Recorder, expectNoUnmatched, requestOf, startCorpusServer, type CorpusServer } from './harness';

interface Step {
  tool: string;
  args: Record<string, unknown>;
}
interface Sample extends Step {
  expect: 'ok' | 'error';
  setup?: Step[];
}

const GOLDEN = path.join(FIXTURES, 'builds', 'grenadator.xml');
const SAMPLES = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'tool-calls.json'), 'utf8')) as Sample[];
const goldenXml = fs.readFileSync(GOLDEN, 'utf8');
const TWO_STAGE_PLAN = 'two-stage/fixture-1/plan.json';
const COUNT_PLAN = 'two-stage-count/fixture-1/plan.json';
const READ_RUN = 'compile/2026-12-01-1';
const PLACEHOLDERS: Record<string, unknown> = {
  $TWO_STAGE_PLAN: TWO_STAGE_PLAN,
  $COUNT_PLAN: COUNT_PLAN,
  $READ_RUN: READ_RUN,
  $RUBY_RING_TEXT: fs.readFileSync(path.join(FIXTURES, 'items', 'ruby-ring.txt'), 'utf8'),
  $JEWEL_TEXT: fs.readFileSync(path.join(FIXTURES, 'items', 'jewel.txt'), 'utf8'),
  $GOLDEN_BUILD_CODE: encodePobCode(goldenXml),
  $ALLOCATED_NODES: (/<Spec\b[^>]*\snodes="([^"]*)"/.exec(goldenXml) as RegExpExecArray)[1].split(',').map(Number),
};

function resolve(value: unknown): unknown {
  if (typeof value === 'string' && value.startsWith('$')) {
    if (!(value in PLACEHOLDERS)) throw new Error(`unknown placeholder ${value} in tool-calls.json`);
    return PLACEHOLDERS[value];
  }
  if (Array.isArray(value)) return value.map(resolve);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolve(v)]));
  return value;
}

const rec = new Recorder('tool-calls');

engineDescribe('corpus: every call of tool-calls.json', () => {
  let s: CorpusServer;

  beforeAll(async () => {
    s = await startCorpusServer(rec);
    for (const rel of [TWO_STAGE_PLAN, COUNT_PLAN]) fs.mkdirSync(path.dirname(path.join(s.guides, rel)), { recursive: true });
    fs.copyFileSync(path.join(FIXTURES, 'plans', 'two-stage', 'plan.json'), path.join(s.guides, TWO_STAGE_PLAN));
    fs.copyFileSync(path.join(FIXTURES, 'plans', 'two-stage-count', 'plan.json'), path.join(s.guides, COUNT_PLAN));
    fs.mkdirSync(path.join(s.guides, READ_RUN), { recursive: true });
    fs.writeFileSync(path.join(s.guides, READ_RUN, 'run-log.json'), '{"schemaVersion": 4, "piece": "compile", "stages": []}\n');
  }, 120_000);

  afterAll(async () => {
    rec.write();
    if (s) await s.close();
  }, 60_000);

  SAMPLES.forEach((sample, n) => {
    it(`tool-calls.json #${n}: ${sample.tool}`, async () => {
      fs.copyFileSync(GOLDEN, path.join(s.builds, 'grenadator.xml'));
      const load = await s.call('lua_load_build', { build_name: 'grenadator.xml' });
      if (load.isError || load.protocolError) throw new Error(`reloading the golden build failed: ${load.text}${load.protocolError ?? ''}`);
      const before = s.requests.length;
      const setup = [];
      for (const step of sample.setup ?? []) setup.push(await s.call(step.tool, resolve(step.args) as Record<string, unknown>));
      const out = await s.call(sample.tool, resolve(sample.args) as Record<string, unknown>);
      const requests = s.requests.slice(before).map(requestOf);
      rec.add(
        sample.tool,
        { tool: sample.tool, args: sample.args, fixture: `tool-calls.json#${n}` },
        { ...out, ...(setup.length > 0 ? { setup } : {}), ...(requests.length > 0 ? { requests } : {}) },
      );
    });
  });

  it('every request went through fixtureFetch and matched a fixture', () => expectNoUnmatched(s));
});
