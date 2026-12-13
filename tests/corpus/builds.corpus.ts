/**
 * The corpus's build section (amendment 17 §4, D-527): over every fixture build in `tests/fixtures/builds/`,
 * - each read tool: the file tools on the file (`FILE_TOOLS`), then, with the build loaded, the engine's reads
 *   (`ENGINE_READS`, the tools `toolMeta.ts` marks `read` that take no other input, and `manage_sets`' list of each
 *   set kind);
 * - node power's ranked output (`NODE_POWER`), its wall time kept apart as `timingMs`;
 * - the trade queries: `trade_query_options` and `find_upgrades` on two slots, the requests `find_upgrades` sent
 *   recorded beside its reply, every response from the committed fixtures; the session cookie is a sentinel (as in
 *   `tests/integration/findUpgradesLoadout.test.ts`), so `find_upgrades` builds and sends its search rather than
 *   stopping at `no_session`, and the search and fetch answer without rate-limit windows (`UNLIMITED_TRADE_ROUTES`);
 * - the build saved: `export_build` (its file) and `lua_save_build` (the file the engine wrote).
 * One server, the builds copied into its temporary builds folder; the engine loads each build before its reads.
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { Recorder, UNLIMITED_TRADE_ROUTES, expectNoUnmatched, fixtureBuilds, readText, requestOf, startCorpusServer, type CorpusServer } from './harness';

/** The file tools: each takes the build's file name and reads the file. */
const FILE_TOOLS = ['get_build_stats', 'get_build_notes', 'encode_build_code', 'analyze_build', 'get_nearby_nodes'];

/** The engine's reads of the loaded build: `[tool, args]`. */
const ENGINE_READS: Array<[string, Record<string, unknown>]> = [
  ['lua_get_build_info', {}],
  ['lua_get_stats', {}],
  ['lua_get_tree', {}],
  ['list_specs', {}],
  ['list_item_sets', {}],
  ['manage_sets', { set_type: 'item', action: 'list' }],
  ['manage_sets', { set_type: 'skill', action: 'list' }],
  ['manage_sets', { set_type: 'config', action: 'list' }],
  ['manage_sets', { set_type: 'loadout', action: 'list' }],
  ['analyze_skills', {}],
  ['get_skill_setup', {}],
  ['get_equipped_items', {}],
  ['get_config', {}],
  ['analyze_defenses', {}],
  ['validate_build', {}],
  ['get_build_issues', {}],
  ['export_build_summary', {}],
  ['check_model_coverage', { build: true }],
  ['suggest_supports', { group_index: 1 }],
  ['plan_leveling', {}],
  ['get_passive_upgrades', {}],
];

/** Node power: the default stats (Full DPS, then EHP), two points out. */
const NODE_POWER = { max_distance: 2 };
const TRADE_SLOTS = ['Body Armour', 'Weapon 1'];
const LEAGUE = 'Forbidden Rites';

const rec = new Recorder('builds');
/** Not a session: a marker the fixtures never check, sent only to `fixtureFetch`. */
const SENTINEL = 'SENTINEL-corpus';
const BUILDS = fixtureBuilds();

engineDescribe('corpus: the read tools, node power, the trade queries and the saves over every fixture build', () => {
  let s: CorpusServer;

  beforeAll(async () => {
    s = await startCorpusServer(rec, { files: BUILDS, routes: UNLIMITED_TRADE_ROUTES, deps: { credentials: () => ({ sessionId: SENTINEL, source: 'dotenv' }) } });
  }, 120_000);

  afterAll(async () => {
    rec.write();
    if (s) await s.close();
  }, 60_000);

  for (const build of BUILDS) {
    const fixture = `builds/${build}`;
    const base = build.replace(/\.xml$/, '');

    it(`${build}: the file tools`, async () => {
      for (const tool of FILE_TOOLS) {
        const args = { build_name: build };
        rec.add(tool, { tool, args, fixture }, await s.call(tool, args));
      }
    });

    it(`${build}: loaded, the engine's reads`, async () => {
      const args = { build_name: build };
      rec.add('lua_load_build', { tool: 'lua_load_build', args, fixture }, await s.call('lua_load_build', args));
      for (const [tool, a] of ENGINE_READS) rec.add(tool, { tool, args: a, fixture }, await s.call(tool, a));
    });

    it(`${build}: node power`, async () => {
      const t0 = performance.now();
      const reply = await s.call('get_node_power', NODE_POWER);
      rec.add('get_node_power', { tool: 'get_node_power', args: NODE_POWER, fixture }, reply, Math.round(performance.now() - t0));
    });

    it(`${build}: the trade queries`, async () => {
      for (const slot of TRADE_SLOTS) {
        const o = { slot };
        rec.add('trade_query_options', { tool: 'trade_query_options', args: o, fixture }, await s.call('trade_query_options', o));
        const u = { slot, league: LEAGUE };
        const before = s.requests.length;
        const reply = await s.call('find_upgrades', u);
        rec.add('find_upgrades', { tool: 'find_upgrades', args: u, fixture }, { ...reply, requests: s.requests.slice(before).map(requestOf) });
      }
    });

    it(`${build}: saved`, async () => {
      const e = { build_name: build, output_name: `corpus-export-${base}` };
      const exported = await s.call('export_build', e);
      rec.add('export_build', { tool: 'export_build', args: e, fixture }, { ...exported, file: readText(path.join(s.state, 'exports', `${e.output_name}.xml`)) });
      const v = { build_name: `corpus-saved-${base}` };
      const saved = await s.call('lua_save_build', v);
      const file = path.join(s.builds, `${v.build_name}.xml`);
      rec.add('lua_save_build', { tool: 'lua_save_build', args: v, fixture }, { ...saved, file: readText(file) });
      if (fs.existsSync(file)) fs.rmSync(file);
    });
  }

  it('every request went through fixtureFetch and matched a fixture', () => expectNoUnmatched(s));
});
