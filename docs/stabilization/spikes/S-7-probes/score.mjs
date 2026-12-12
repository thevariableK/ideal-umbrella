// Score the break groups under candidates a, b, c. A = avoided, C = confined to one module, U = unchanged,
// D = avoided only by dropping the feature/fix. h = rough fix effort in hours (from surveys B, C, D, E).
// rel: release that introduced it; lead: days on dev before that release; kind: arch (architecture-addressable) or content.
const G = [
  ['T1', 'Compile/new_build build every stage on latestTreeVersion: 0_5 plans checked on 1_0 (cluster 1 core, anoints, 76 ENOENT cascades)', 212, 6, '0.25', 1, 'arch', 'C', 'A', 'A'],
  ['T2', 'TS TreeService/scripts read tree.json; 1_0 ships tree.lua only (silent 0_5 fallback, ENOENT)', 0, 6, '0.25', 1, 'arch', 'A', 'A', 'A'],
  ['T3', 'pin-upgrade newestTree counts only tree.json dirs (hid 1_0)', 0, 0.5, '0.25', 1, 'arch', 'A', 'A', 'A'],
  ['T4', 'Fixtures/plans on 0_5 ids: 128 ids gone, 390 renamed, alternate starts gone; Duelist/Shadow; PG-103 Lich copy', 0, 16, '0.25', 1, 'content', 'U', 'U', 'U'],
  ['K1', 'new() refuses extra args (class-system rewrite): Overlay:181, 8 test sites (cluster 2)', 9, 2, '0.24', 103, 'arch', 'C', 'A', 'A'],
  ['H1', 'HeadlessWrapper restructure: stubs moved to unpinned _SimpleGraphic.def.lua, dead mainObject fallback (F12, F14)', 0, 2, '0.24', 103, 'arch', 'C', 'C', 'C'],
  ['Q1', 'FinishQuery hands back a table without {query, sort} (cluster 3)', 51, 2, '0.24', 101, 'arch', 'C', 'C', 'C'],
  ['Q2', 'Trade extras: NOT filters (blockedMods), pseudo stats: parity decision', 0, 2, '0.24', 101, 'content', 'U', 'U', 'U'],
  ['W1', 'Item sets: useSecondWeaponSet -> weaponSet (bridge writes ignored; readers)', 4, 2, '0.25', 0, 'arch', 'C', 'A', 'A'],
  ['W2', 'Skill groups: per-set flags set1..3 replace slot; calc set follows main group; reconciliation rewrites flags; set-2 measure', 7, 16, '0.24', 89, 'arch', 'U', 'U', 'U'],
  ['W3', 'PG-74 fixed upstream: retire groupWeaponSlot / weapon-skill-supports', 0, 2, '0.24', 89, 'content', 'U', 'U', 'U'],
  ['W4', 'Tree <WeaponSet3>, sum-max points rule, new warning texts', 0, 2, '0.25', 0, 'arch', 'C', 'C', 'C'],
  ['W5', 'First export round trip not idempotent (set flags, Default Attack attrs): canonical-export checks', 3, 2, '0.24', 89, 'arch', 'U', 'U', 'U'],
  ['P1', 'Five patch fingerprints changed (re-check, new sha1)', 6, 1, '0.24', 100, 'arch', 'C', 'D', 'D'],
  ['P2', 'PG-106 fixed upstream (#2411): retire, re-scope the wrap for D-518', 2, 2, '0.24', 103, 'arch', 'U', 'D', 'D'],
  ['P3', 'PG-114 test fixtures (level cap, Default Attack)', 3, 2, '0.24', 70, 'arch', 'U', 'D', 'D'],
  ['P4', 'PG-54 fixed: granted groups keep supports; D-398 warning never fires', 9, 2, '0.24', 89, 'content', 'U', 'U', 'U'],
  ['P5', 'Default Attack groups per weapon; fields rewritten by recalculation (cluster 9c rest)', 13, 2, '0.24', 89, 'arch', 'U', 'U', 'U'],
  ['M1', 'customMods option -> per-set CustomModifierBlock (cluster 9a)', 67, 6, '0.24', 102, 'arch', 'C', 'A', 'A'],
  ['B1', 'data.itemBases keyed by metadata id: bridge Overlay, Compile item_exists, tests', 5, 2, '0.25', 2, 'arch', 'C', 'A', 'A'],
  ['B2', 'TS/script regex readers of Data/Bases (fileReader, leagueOverlay, check-run, league-digest, socketTable)', 11, 4, '0.25', 2, 'arch', 'C', 'C', 'C'],
  ['B3', 'Rune schema (levelReq, limit, canSocketIn*, bonded): overlay socketables crash; sidecar schema', 2, 6, '0.24', 98, 'arch', 'C', 'D', 'D'],
  ['B4', '1.0 rune values (464 lines): rune-slots corpus, overlay tests', 3, 2, '0.25', 1, 'content', 'U', 'U', 'U'],
  ['D1', 'Game data content: gem/implicit counts, unique lines, ModParser names (cluster 9d)', 15, 3, 'both', 1, 'content', 'U', 'U', 'U'],
  ['D2', 'Rule-changer index rewrite (data/rules) and its candidates bug', 0, 24, '0.25', 1, 'content', 'U', 'U', 'U'],
  ['D3', 'League digest --reflag (tree.lua, base names)', 0, 3, '0.25', 1, 'arch', 'A', 'A', 'A'],
  ['D4', 'Overlay sidecar regeneration (stat orders, Vizoma)', 0, 0.5, '0.25', 1, 'content', 'U', 'U', 'U'],
  ['C1', 'Config options removed/added: doomBlastSource, curseOverlaps, monsterPower placeholder, CW stacks 20->10', 6, 2, '0.25', 0, 'content', 'U', 'U', 'U'],
  ['C2', 'ConfigTab wraps shown twice: invalid_options upvalue read finds nothing (F7)', 0, 0.5, '0.24', 102, 'arch', 'C', 'A', 'A'],
  ['C3', 'New gate keys ifPlayerFlag / ifMinionFlag (F8)', 0, 0.5, '0.24', 99, 'arch', 'A', 'A', 'A'],
  ['C4', 'Static test scrapes ConfigTab code lines (show-gate)', 0, 0.5, '0.24', 102, 'arch', 'A', 'A', 'A'],
  ['E1', 'A load after a raising load fails (ImportTab:RefreshBuildPlannerSets) (cluster 9f + 2 cascades)', 3, 1, '0.24', 103, 'arch', 'C', 'C', 'C'],
  ['E2', 'Coverage line selector skips versioned/grouped variants (F10)', 0, 0.5, '0.24', 90, 'arch', 'C', 'C', 'C'],
  ['E3', 'Item text gains Base Type Id / Selected Version lines: TS item-text readers', 0, 1, 'both', 2, 'arch', 'U', 'U', 'U'],
  ['E4', 'getMiscCalculator: override cache off, skipEHP arg (node-power timing check)', 0, 0.5, 'both', 2, 'arch', 'C', 'C', 'C'],
  ['N1', 'Golden and recorded figures moved (leech rework, Ward, speed) (cluster 6)', 10, 6, 'both', 2, 'content', 'U', 'U', 'U'],
  ['N2', 'file:line cites in pob-gaps, patterns, amendment docs and their static tests (cluster 8): moved part', 18, 8, 'both', 2, 'arch', 'A', 'A', 'A'],
  ['N3', 'file:line cites: changed text, PG re-judgments (cluster 8): judgment part', 9, 4, 'both', 2, 'content', 'U', 'U', 'U'],
  ['N4', 'Pin statements in spine, README, docs; upgrade record', 0, 4, 'both', 2, 'content', 'U', 'U', 'U'],
];
// Usage: node score.mjs [cf]. cf = the share of its effort a confined fix still costs (default 0.5:
// one module, no hunt for sites). The table is S-7 §1.6 as S4 scored it (C2 is "A" for (b); L1-8 re-scores it "C").
const CF = process.argv[2] === undefined ? 0.5 : Number(process.argv[2]);
const tot = { h: 0, t: 0 };
const res = { a: {}, b: {}, c: {} };
for (const [id, , t, h, rel, lead, kind, a, b, c] of G) {
  tot.h += h; tot.t += t;
  for (const [k, v] of [['a', a], ['b', b], ['c', c]]) { res[k][v] = (res[k][v] || 0) + h; res[k]['t' + v] = (res[k]['t' + v] || 0) + t; }
}
console.log('groups', G.length, 'effort h', tot.h, 'tests', tot.t);
for (const k of ['a', 'b', 'c']) {
  const r = res[k]; const cost = (r.U || 0) + CF * (r.C || 0);
  console.log(k, Object.entries(r).map(([x, y]) => `${x}=${y}`).join(' '), 'residual cost h', cost.toFixed(1), `(${(100 * cost / tot.h).toFixed(0)}%)`);
}
const by = (f) => { const o = {}; for (const g of G) { const key = f(g); o[key] ||= { n: 0, h: 0, t: 0 }; o[key].n++; o[key].h += g[3]; o[key].t += g[2]; } return o; };
console.log('by release', JSON.stringify(by((g) => g[4])));
console.log('by kind', JSON.stringify(by((g) => g[6])));
console.log('by lead>=60d', JSON.stringify(by((g) => (g[5] >= 60 ? 'early(>=60d)' : 'late(<=3d)'))));
console.log('\n| # | Break group | Tests | Effort (h) | Release | Days on dev before release | Kind | (a) | (b) | (c) |\n|---|---|---:|---:|---|---:|---|---|---|---|');
for (const g of G) console.log(`| ${g[0]} | ${g[1]} | ${g[2]} | ${g[3]} | ${g[4]} | ${g[5]} | ${g[6]} | ${g[7]} | ${g[8]} | ${g[9]} |`);
