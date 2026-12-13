/**
 * The corpus's listed-changes section (amendment 17 §4, D-527): the calls that show each change M-31 may make, recorded
 * as the old pin's code answers them today (the 0_4 and unserved plans' compiles are in the compile section, and the
 * read tools over the three tree-version builds in the build section):
 * - `plan_from_build` on the 0_4 build fixture (`tree-0_4.xml`, whose path ends on node 5101, which the 0_5 tree
 *   lacks): the first call asks the tree question, the second answers "newest", and a third "keep" (D-531, WU-173);
 * - `search_tree_nodes` for the Ritualist ascendancy, and by name for two of its nodes: the 0_5 `tree.json` holds nodes
 *   30100 and 38813, which the engine's `tree.lua` lacks, and link 30233 differs (D-530);
 * - the build whose spec names no tree version (`no-tree-version.xml`) through the tree tools (`analyze_build` over
 *   it is in the build section);
 * - the tree tools asked for an unserved version: `tree-3_26.xml`'s spec names `3_26`.
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { Recorder, expectNoUnmatched, readText, startCorpusServer, type CorpusServer } from './harness';

const rec = new Recorder('listed');
const BUILDS = ['grenadator.xml', 'imported-ninja.xml', 'tree-0_4.xml', 'no-tree-version.xml', 'tree-3_26.xml'];
/** The run folder `plan_from_build` reads into: a fixed name, so the call's arguments don't move with the date. */
const RUN = 'compile/2026-12-01-1';

engineDescribe('corpus: the calls of the listed changes', () => {
  let s: CorpusServer;

  beforeAll(async () => {
    s = await startCorpusServer(rec, { files: BUILDS });
  }, 120_000);

  afterAll(async () => {
    rec.write();
    if (s) await s.close();
  }, 60_000);

  it('plan_from_build on the 0_4 build: the tree question, then "newest", then "keep"', async () => {
    const dir = path.join(s.guides, ...RUN.split('/'));
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'run-log.json'), `${JSON.stringify({ schemaVersion: 4, skillRevision: 16, piece: 'compile', stages: [] })}\n`);
    const files = () =>
      Object.fromEntries(
        fs
          .readdirSync(dir)
          .filter((f) => f !== 'run-log.json' && f !== 'source.xml')
          .sort()
          .map((f) => [f, JSON.parse(readText(path.join(dir, f)) as string) as unknown]),
      );
    const first = { run_folder: RUN, build_name: 'tree-0_4.xml' };
    rec.add('plan_from_build', { tool: 'plan_from_build', args: first, fixture: 'builds/tree-0_4.xml' }, { ...(await s.call('plan_from_build', first)), files: files() });
    const newest = { run_folder: RUN, tree: 'newest' };
    rec.add('plan_from_build', { tool: 'plan_from_build', args: newest, fixture: 'builds/tree-0_4.xml' }, { ...(await s.call('plan_from_build', newest)), files: files() });
    // D-531 (WU-173): "keep" stays on the file's tree. The same run folder, read again with the other answer.
    const keep = { run_folder: RUN, tree: 'keep' };
    rec.add('plan_from_build', { tool: 'plan_from_build', args: keep, fixture: 'builds/tree-0_4.xml' }, { ...(await s.call('plan_from_build', keep)), files: files() });
  });

  it('search_tree_nodes: the Ritualist ascendancy, and two of its nodes by name', async () => {
    const fixture = 'TreeData/0_5';
    for (const args of [{ ascendancy: 'Ritualist' }, { query: 'Devotion to the King' }, { query: 'As the Whispers Demand' }, { query: 'Movement Speed', ascendancy: 'Ritualist' }]) {
      rec.add('search_tree_nodes', { tool: 'search_tree_nodes', args, fixture }, await s.call('search_tree_nodes', args));
    }
  });

  it('the tree tools over the 0_4 build, the build with no tree version and the unserved version', async () => {
    for (const build of ['tree-0_4.xml', 'no-tree-version.xml', 'tree-3_26.xml']) {
      const fixture = `builds/${build}`;
      const calls: Array<[string, Record<string, unknown>]> = [
        ['get_nearby_nodes', { build_name: build, max_distance: 2 }],
        ['find_path_to_node', { build_name: build, target_node_id: 4739 }],
        ['find_path_to_node', { build_name: build, target_node_id: 5101 }],
        ['compare_trees', { build1: build, build2: 'imported-ninja.xml' }],
      ];
      for (const [tool, args] of calls) rec.add(tool, { tool, args, fixture }, await s.call(tool, args));
    }
  });

  it('find_path_to_node from the golden build toward the Ritualist node 30233', async () => {
    const args = { build_name: 'grenadator.xml', target_node_id: 30233 };
    rec.add('find_path_to_node', { tool: 'find_path_to_node', args, fixture: 'builds/grenadator.xml' }, await s.call('find_path_to_node', args));
  });

  it('every request went through fixtureFetch and matched a fixture', () => expectNoUnmatched(s));
});
