/**
 * The corpus's compile section (amendment 17 §4, D-527): every plan fixture's measure-only compile, its reply and its
 * `compile-record.json`, over every `plan.json` under `tests/fixtures/plans/` (the plans the compile tests use, and the
 * two of the listed changes: `tree-0_4`, a plan on the 0_4 tree, and `tree-unserved`, a plan naming a tree version the
 * pin doesn't ship). Each plan's folder is copied whole into the guides folder, at `corpus/<plan folder>/`.
 *
 * The fifteen-stage plan's record holds PG-116's figure (pob-gaps.md): its Earthquake Aftershock area moves with the
 * engine's memory layout; `corpus.mjs diff` labels a difference confined to it.
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { PLANS_FIXTURES, Recorder, expectNoUnmatched, readJson, startCorpusServer, type CorpusServer } from './harness';

/** Every `plan.json` under the plan fixtures, as `<folder>/plan.json` relative to them, sorted. */
function planFixtures(): string[] {
  const out: string[] = [];
  const walk = (rel: string) => {
    for (const e of fs.readdirSync(path.join(PLANS_FIXTURES, rel), { withFileTypes: true })) {
      const r = rel === '' ? e.name : `${rel}/${e.name}`;
      if (e.isDirectory()) walk(r);
      else if (e.name === 'plan.json') out.push(r);
    }
  };
  walk('');
  return out.sort();
}

const rec = new Recorder('compile');
const PLANS = planFixtures();

engineDescribe('corpus: every plan fixture compiled measure-only', () => {
  let s: CorpusServer;

  beforeAll(async () => {
    s = await startCorpusServer(rec);
  }, 120_000);

  afterAll(async () => {
    rec.write();
    if (s) await s.close();
  }, 60_000);

  for (const plan of PLANS) {
    it(`plans/${plan}`, async () => {
      const folder = path.posix.dirname(plan);
      const dest = path.join(s.guides, 'corpus', ...folder.split('/'));
      fs.cpSync(path.join(PLANS_FIXTURES, ...folder.split('/')), dest, { recursive: true });
      const args = { plan_path: `corpus/${folder}/plan.json`, measure_only: true };
      const reply = await s.call('compile_plan', args);
      rec.add('compile_plan', { tool: 'compile_plan', args, fixture: `plans/${plan}` }, { ...reply, record: readJson(path.join(dest, 'compile-record.json')) });
    });
  }

  it('every request went through fixtureFetch and matched a fixture', () => expectNoUnmatched(s));
});
