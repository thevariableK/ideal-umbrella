/**
 * Lua trade actions (C-13, `pob-api/API/Trade.lua`): AC-T21, AC-T23…AC-T27, AC-T42 and U-14's renamed leech stats,
 * engine-required. AC-T22, the generation-time NFR, runs alone in `tradeQueryNfr.test.ts`.
 *
 * Bridge-level: a real `PoBLuaApiClient` against real luajit, the pinned PoB checkout and the golden
 * build, with the test actions on. Independent checks are TestOps queries (`item` and `build` ops). Trade
 * listings come from the committed `tests/fixtures/trade2/fetch-*.response.json` fixtures; no network.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { EngineActionError, PoBLuaApiClient } from '../../src/pobLuaBridge';
import type { TradeGenerateQueryResult } from '../../src/engine/schemas';
import { resolvePobApiDir, resolvePobSrc } from '../../src/engine/pobPath';
import { readPin } from '../../src/engine/pinCheck';
import { testOp } from '../helpers/testOps';
import { COMPLEXITY_BUDGET, COMPLEXITY_HEADROOM, estimateComplexity, type TradeQueryBody } from '../../src/trade/prefit';

const REPO = path.resolve(__dirname, '..', '..');
const FIXTURES = path.join(REPO, 'tests', 'fixtures');
const GOLDEN = fs.readFileSync(path.join(FIXTURES, 'builds', 'grenadator.xml'), 'utf8');
/** The golden build with its body armour unequipped. */
const GOLDEN_NO_BODY = GOLDEN.replace('itemId="4" name="Body Armour"', 'itemId="0" name="Body Armour"');

type FetchEntry = { id: string; item: Record<string, unknown>; listing: Record<string, unknown> };
/** A committed trade2 `/fetch` response, verbatim. */
const fetchFixtureText = (name: string): string =>
  fs.readFileSync(path.join(FIXTURES, 'trade2', `${name}.response.json`), 'utf8');
const fetchFixture = (name: string): FetchEntry[] => (JSON.parse(fetchFixtureText(name)) as { result: FetchEntry[] }).result;

/** Every stat id trade2's `/data/stats` fixture knows. */
const STAT_IDS: Set<string> = (() => {
  const data = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'trade2', 'data-stats.response.json'), 'utf8')) as {
    result: Array<{ entries: Array<{ id: string }> }>;
  };
  return new Set(data.result.flatMap((group) => group.entries.map((e) => e.id)));
})();
/**
 * Implicit trade ids PoB v0.26.0's shipped Data/QueryMods.lua gives two 1.0 body armour bases, each in the /data/stats
 * catalogue re-recorded for this pin (the v0.26.0 upgrade's D-6). PoB maps a base's implicit line to its trade id, under
 * the base type's category (`Chest`), when it builds that file (BuildModData's implicit block,
 * `pob:Classes/TradeQueryGenerator.lua#"-- implicit mods"`); the bridge reads the shipped file. The lines:
 * Lamellar Mail's "(15-20)% increased Cooldown Recovery Rate" (`pob:Data/Bases/body.lua#"BodyArmours/FourBodyStrDex9"]"`)
 * and Umbral Garb's "Gain Accuracy Rating equal to your Intelligence" (`pob:Data/Bases/body.lua#"BodyArmours/FourBodyDexInt12"]"`,
 * Devout Garb with a chaos resistance implicit in v0.25.0). v0.25.0's bases had neither line, and the catalogue
 * recorded before 1.0 had neither id, so on the new pin with the old catalogue both were dropped as unknown.
 */
const BODY_IMPLICITS = [
  { tradeId: 'implicit.stat_1004011302', text: '#% increased Cooldown Recovery Rate', kind: 'implicit' },
  { tradeId: 'implicit.stat_1870821854', text: 'Gain Accuracy Rating equal to your Intelligence', kind: 'implicit' },
];

const ENGINE_TIMEOUT = 240_000;

/**
 * This file's own temp builds dir (a copy of the golden build), so the AC-T27 no-files check spans the
 * whole file without seeing writes by other test files, which share the global POB_DIRECTORY.
 */
let BUILDS_DIR = '';
function makeBuildsDir(): void {
  BUILDS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ideal-umbrella-trade-lua-builds-'));
  fs.writeFileSync(path.join(BUILDS_DIR, 'grenadator.xml'), GOLDEN);
}

function makeClient(): PoBLuaApiClient {
  if (!BUILDS_DIR) throw new Error('the builds dir is made in beforeAll');
  return new PoBLuaApiClient({
    env: { ...process.env, POB_DIRECTORY: BUILDS_DIR, POB_API_TEST_ACTIONS: '1' },
    spawn,
    pobSrc: resolvePobSrc(process.env),
    pobApiDir: resolvePobApiDir(),
    pin: readPin(),
  });
}

/** The engine's error for a request that must fail. */
async function failure(promise: Promise<unknown>): Promise<EngineActionError> {
  const err = await promise.then(
    () => {
      throw new Error('expected the action to fail');
    },
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(EngineActionError);
  return err as EngineActionError;
}

/** D-55: (meanStatDiff desc, |weight| desc, tradeId asc). */
function inCanonicalOrder(weights: TradeGenerateQueryResult['rankedWeights']): boolean {
  // dkjson encodes an infinite number as null.
  const num = (v: number | null) => (v === null ? Infinity : v);
  for (let i = 1; i < weights.length; i++) {
    const a = { ...weights[i - 1], meanStatDiff: num(weights[i - 1].meanStatDiff), weight: Math.abs(num(weights[i - 1].weight)) };
    const b = { ...weights[i], meanStatDiff: num(weights[i].meanStatDiff), weight: Math.abs(num(weights[i].weight)) };
    if (a.meanStatDiff !== b.meanStatDiff) {
      if (!(a.meanStatDiff > b.meanStatDiff)) return false;
    } else if (a.weight !== b.weight) {
      if (!(a.weight > b.weight)) return false;
    } else if (!(a.tradeId < b.tradeId)) {
      return false;
    }
  }
  return true;
}

/**
 * Every file under `dir` (skipping `.git`, which git itself rewrites), relative and sorted, with its size
 * and mtime, so an overwrite in place shows up as well as a new file.
 */
function listFiles(dir: string): string[] {
  return (fs.readdirSync(dir, { recursive: true, withFileTypes: true }) as fs.Dirent[])
    .filter((d) => d.isFile())
    .map((d) => path.relative(dir, path.join(d.parentPath ?? (d as unknown as { path: string }).path, d.name)))
    .filter((rel) => rel.split(path.sep)[0] !== '.git')
    .sort()
    .map((rel) => {
      const st = fs.statSync(path.join(dir, rel));
      return `${rel} size=${st.size} mtime=${st.mtimeMs}`;
    });
}

engineDescribe('Lua trade actions on the golden build (C-13)', () => {
  const clients: PoBLuaApiClient[] = [];
  /** The shared engine, with the golden build loaded. */
  let engine: PoBLuaApiClient;
  /** The engine's cwd is pobSrc, so PoB's `../<league>_currency_values.json` lands in this tree. */
  const vendorRoot = path.resolve(resolvePobSrc(process.env), '..');
  /** AC-T27: the vendor tree and the builds dir before any trade action of this file runs. */
  let vendorBefore: string[];
  let buildsBefore: string[];

  async function freshEngine(xml: string, name: string): Promise<PoBLuaApiClient> {
    const client = makeClient();
    clients.push(client);
    await client.start();
    await client.loadBuildXml(xml, name);
    return client;
  }

  beforeAll(async () => {
    makeBuildsDir();
    engine = await freshEngine(GOLDEN, 'grenadator');
    vendorBefore = listFiles(vendorRoot);
    buildsBefore = listFiles(BUILDS_DIR);
    expect(vendorBefore.length).toBeGreaterThan(0);
    expect(buildsBefore.length).toBe(1);
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    for (const c of clients) await c.stop().catch(() => undefined);
    if (BUILDS_DIR) fs.rmSync(BUILDS_DIR, { recursive: true, force: true });
  });

  it(
    'AC-T21: Body Armour generates armour.chest with a weight group inside PoB\'s complexity budget (33 filters at most, with no other filter), an and group and a not group; rankedWeights are in D-55 order; every id is a trade2 stat; two fresh processes agree',
    async () => {
      const first = await freshEngine(GOLDEN, 'grenadator');
      const second = await freshEngine(GOLDEN, 'grenadator');
      const a = await first.tradeGenerateQuery({ slot: 'Body Armour' });
      const b = await second.tradeGenerateQuery({ slot: 'Body Armour' });

      expect(a.itemCategory).toBe('armour.chest');
      // PoB 0.24's FinishQuery: three groups, and the weight group filled while 8 of the 200 - 54 - 4 - 4 budget is left,
      // 4 a filter: 33 with no other filter, so the prefit's estimate leaves at least its headroom (D-23).
      const [weightGroup, andGroup, notGroup] = a.query.query.stats;
      expect(a.query.query.stats).toHaveLength(3);
      expect(weightGroup.type).toBe('weight');
      expect(weightGroup.filters.length).toBeGreaterThan(0);
      expect(weightGroup.filters.length).toBe(Math.min(33, a.rankedWeights.length));
      expect(andGroup).toMatchObject({ type: 'and', filters: [] });
      expect(notGroup).toMatchObject({ type: 'not', filters: [] });
      expect(COMPLEXITY_BUDGET - estimateComplexity(a.query as unknown as TradeQueryBody)).toBeGreaterThanOrEqual(COMPLEXITY_HEADROOM);
      expect(a.query.sort).toEqual({ 'statgroup.0': 'desc' });
      expect(a.query.query.filters).toMatchObject({ type_filters: { filters: { category: { option: 'armour.chest' } } } });

      expect(a.rankedWeights.length).toBeGreaterThanOrEqual(weightGroup.filters.length);
      expect(inCanonicalOrder(a.rankedWeights)).toBe(true);

      const ids = [...weightGroup.filters.map((f) => f.id), ...a.rankedWeights.map((w) => w.tradeId)];
      const unknown = [...new Set(ids)].filter((id) => !STAT_IDS.has(id));
      expect(unknown).toEqual([]);
      // v0.26.0: the two 1.0 body armour implicits move the golden build's figures, so PoB weighs them (the re-recorded
      // catalogue knows both, so no id is dropped).
      expect(a.rankedWeights.map((w) => w.tradeId)).toEqual(expect.arrayContaining(BODY_IMPLICITS.map((c) => c.tradeId)));

      // Two fresh engine processes: deep-equal (arrays in order, object keys unordered).
      expect(b.query).toEqual(a.query);
      expect(b.rankedWeights).toEqual(a.rankedWeights);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-T23: Charm, Arm and weapon jewel slots fail with the supported list; a tree jewel slot needs jewel_type, and works with Base; *TakenHit weights fail',
    async () => {
      for (const slot of ['Charm 1', 'Arm 1', 'Weapon 1 Jewel Socket 1']) {
        const err = await failure(engine.tradeGenerateQuery({ slot }));
        expect(err.code).toBe('FAILED');
        expect(err.message).toContain(`slot ${slot} is not supported for weighted trade search; supported:`);
        for (const supported of ['Weapon 1', 'Body Armour', 'Ring 1', 'Amulet', 'Belt', 'Flask 1', 'Jewel <nodeId>']) {
          expect(err.message).toContain(supported);
        }
      }

      // An allocated tree jewel socket of the golden build.
      const treeSlot = (await testOp<string[]>(engine, 'item', 'allocated_tree_jewel_slots'))[0];
      expect(treeSlot).toMatch(/^Jewel \d+$/);

      const noType = await failure(engine.tradeGenerateQuery({ slot: treeSlot }));
      expect(noType.code).toBe('FAILED');
      expect(noType.message).toContain('jewel_type is required');

      const jewel = await engine.tradeGenerateQuery({ slot: treeSlot, jewelType: 'Base' });
      expect(jewel.itemCategory).toMatch(/jewel$/);

      const taken = await failure(
        engine.tradeGenerateQuery({ slot: 'Body Armour', statWeights: [{ stat: 'PhysicalTakenHit', weight: 1 }] }),
      );
      expect(taken.code).toBe('FAILED');
      expect(taken.message).toContain('not supported for upgrade search');
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-T24: 10 fixture body armours score exactly as TradeQuery:GetResultEvaluation; stats carry base/new/delta/pct; itemText parses back; a malformed entry is rejected and the rest still score',
    async () => {
      const entries = fetchFixture('fetch-weighted-session');
      expect(entries).toHaveLength(10);
      const result = await engine.tradeEvaluateItems({ slot: 'Body Armour', items: entries });

      expect(result.items.length + result.rejected.length).toBe(10);
      for (const r of result.rejected) expect(r.reason).toEqual(expect.any(String));
      expect(result.items).toHaveLength(10);
      expect(result.items.map((i) => i.id)).toEqual(entries.map((e) => e.id));

      // PoB's own route, computed independently in the same engine from the raw fixture block, as the
      // trader pane's "Find best" does it (`pob:Classes/TradeQuery.lua#"function(items, errMsg)"`[:1143-1183]): FetchResultBlock over the whole
      // response, FilterToSafeItems, "Copy Current" (CopyAnointsAndAugments then BuildRaw), then
      // GetResultEvaluation with the default weights.
      const reference = await testOp<Array<{ id: string; score: number; itemText: string }>>(engine, 'item', 'trade_reference_scores', {
        response: fetchFixtureText('fetch-weighted-session'),
      });
      expect(reference.map((r) => r.id).sort()).toEqual(entries.map((e) => e.id).sort());
      const referenceById = new Map(reference.map((r) => [r.id, r]));
      result.items.forEach((item) => {
        const ref = referenceById.get(item.id as string)!;
        expect(item.itemText).toBe(ref.itemText);
        expect(item.score).toEqual(expect.any(Number));
        expect(Math.abs((item.score as number) - ref.score)).toBeLessThanOrEqual(1e-9);
        for (const stat of ['FullDPS', 'TotalEHP']) {
          const delta = item.stats[stat];
          expect(delta).toEqual({
            base: expect.any(Number),
            new: expect.any(Number),
            delta: expect.any(Number),
            pct: expect.any(Number),
          });
        }
      });

      const parsedBack = await testOp<boolean[]>(engine, 'item', 'items_have_base', { texts: result.items.map((i) => i.itemText) });
      expect(parsedBack).toEqual(Array(10).fill(true));

      // A malformed entry (no listing, no item fields) in the middle: rejected with a reason; the other
      // 10 still score.
      const withBad = [...entries.slice(0, 3), { id: 'malformed-entry', item: {} }, ...entries.slice(3)];
      const mixed = await engine.tradeEvaluateItems({ slot: 'Body Armour', items: withBad });
      expect(mixed.rejected).toEqual([{ id: 'malformed-entry', reason: expect.stringMatching(/\S/) }]);
      expect(mixed.items.map((i) => i.id)).toEqual(entries.map((e) => e.id));
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-T25: runeBehaviour copy puts the equipped body armour\'s rune lines on a socketed fixture armour, remove strips its non-socket-bound runes, and the scores differ',
    async () => {
      const socketed = fetchFixture('fetch-body-armour').find(
        (e) => Array.isArray(e.item.sockets) && Array.isArray(e.item.runeMods) && (e.item.runeMods as unknown[]).length > 0,
      );
      expect(socketed).toBeDefined();

      const equippedRuneLines = (await testOp<string>(engine, 'item', 'equipped_raw', { slot: 'Body Armour' }))
        .split('\n')
        .filter((line) => line.includes('{rune}'));
      expect(equippedRuneLines.length).toBeGreaterThan(0);

      const copy = await engine.tradeEvaluateItems({ slot: 'Body Armour', items: [socketed!], runeBehaviour: 'copy' });
      const remove = await engine.tradeEvaluateItems({ slot: 'Body Armour', items: [socketed!], runeBehaviour: 'remove' });
      expect(copy.items).toHaveLength(1);
      expect(remove.items).toHaveLength(1);

      const copyLines = copy.items[0].itemText.split('\n');
      for (const line of equippedRuneLines) expect(copyLines).toContain(line);

      // Every rune left after "remove" is socket-bound (PoB's own check), and every {rune} line the
      // text still has comes from such a rune.
      const removeCheck = await testOp<{ unbound: number; boundRuneLines: number; runeLines: number }>(engine, 'item', 'rune_binding', {
        text: remove.items[0].itemText,
      });
      expect(removeCheck.unbound).toBe(0);
      if (removeCheck.boundRuneLines === 0) {
        expect(remove.items[0].itemText.split('\n').filter((l) => l.includes('{rune}'))).toEqual([]);
      }
      for (const line of equippedRuneLines) expect(remove.items[0].itemText.split('\n')).not.toContain(line);

      expect(copy.items[0].score).not.toBe(remove.items[0].score);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-T26: trade_query_options for Body Armour lists sort stats, 11 currencies, 5 statuses, the shown options and sorted required-mod choices, 1.0\'s body armour implicits among them; the flask slots list choices; Amulet shows the anoint behaviour',
    async () => {
      const options = await engine.tradeQueryOptions('Body Armour');
      expect(options.supported).toBe(true);

      const stats = options.sortStats.map((s) => s.stat);
      expect(stats.length).toBeGreaterThanOrEqual(20);
      expect(stats).toEqual(expect.arrayContaining(['FullDPS', 'TotalEHP']));
      expect(stats.filter((s) => s.endsWith('TakenHit'))).toEqual([]);

      expect(options.currencies).toHaveLength(11);
      expect(options.currencies[0]).toEqual({ id: null, label: 'Exalted Orb Equivalent' });
      expect(options.statuses).toHaveLength(5);
      expect(options.shows.runeBehaviour).toBe(true);
      expect(options.shows.anointBehaviour).toBe(false);

      const choices = options.requiredModChoices;
      expect(choices.length).toBeGreaterThanOrEqual(1);
      const ids = choices.map((c) => c.tradeId);
      expect(ids).toEqual([...ids].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0)));
      expect(ids.filter((id) => !STAT_IDS.has(id))).toEqual([]);
      // v0.26.0: 1.0's body armour implicits are choices, by their implicit trade ids (BODY_IMPLICITS' reading).
      expect(choices).toEqual(expect.arrayContaining(BODY_IMPLICITS));

      // v0.26.0's TradeHelpers names the flask categories as QueryMods.lua keys them (`LifeFlask`, `ManaFlask`,
      // `pob:Classes/TradeHelpers.lua#"return "flask.life", "LifeFlask""`); v0.25.0's "Life Flask" matched no key, so a
      // flask slot listed no choice.
      for (const slot of ['Flask 1', 'Flask 2']) {
        const flask = await engine.tradeQueryOptions(slot);
        expect(flask.supported).toBe(true);
        expect(flask.requiredModChoices.length).toBeGreaterThan(0);
        expect(flask.requiredModChoices.filter((c) => !STAT_IDS.has(c.tradeId))).toEqual([]);
      }

      const amulet = await engine.tradeQueryOptions('Amulet');
      expect(amulet.shows.anointBehaviour).toBe(true);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-T27: no popups and no files written (snapshot taken before this file ran any trade action); after loading another build the generator is re-bound (same rankedWeights as a fresh process)',
    async () => {
      await engine.loadBuildXml(GOLDEN, 'grenadator');
      const original = await engine.tradeGenerateQuery({ slot: 'Helmet' });
      await engine.tradeEvaluateItems({ slot: 'Body Armour', items: fetchFixture('fetch-weighted-session') });
      const state = await engine.request('__test_state');
      expect((state.result as { popups: number }).popups).toBe(0);
      // Every earlier test of this file (fresh engines included) has generated and evaluated by now.
      expect(listFiles(vendorRoot)).toEqual(vendorBefore);
      expect(listFiles(BUILDS_DIR)).toEqual(buildsBefore);

      // Load a different build into the same engine (its tabs are recreated) and generate again.
      await engine.loadBuildXml(GOLDEN_NO_BODY, 'grenadator-no-body');
      // The cached instances still point at the previous build's tabs until an action re-binds them,
      // so the check below can tell a re-bound generator from a stale one.
      expect(await testOp(engine, 'item', 'trade_cache_bound')).toEqual({
        generator: false,
        generatorQueryTab: false,
        tradeQuery: false,
        tradeQueryGenerator: true,
      });
      const rebound = await engine.tradeGenerateQuery({ slot: 'Helmet' });
      // C-13 "Caching": the generator and the TradeQuery now use the loaded build's itemsTab. (A stale
      // generator still reaches the new calcsTab through the shared build object, and the old items
      // table holds the same helmet, so rankedWeights alone cannot show the re-bind.)
      expect(await testOp(engine, 'item', 'trade_cache_bound')).toEqual({
        generator: true,
        generatorQueryTab: true,
        tradeQuery: true,
        tradeQueryGenerator: true,
      });
      const fresh = await (await freshEngine(GOLDEN_NO_BODY, 'grenadator-no-body')).tradeGenerateQuery({ slot: 'Helmet' });
      expect(rebound.rankedWeights).toEqual(fresh.rankedWeights);
      // The removed body armour changes the weights, so the fresh-process comparison is not vacuous.
      expect(rebound.rankedWeights).not.toEqual(original.rankedWeights);

      const after = await engine.request('__test_state');
      expect((after.result as { popups: number }).popups).toBe(0);
      expect(listFiles(vendorRoot)).toEqual(vendorBefore);
      expect(listFiles(BUILDS_DIR)).toEqual(buildsBefore);

      await engine.loadBuildXml(GOLDEN, 'grenadator');
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-T42: baselineScore is 1.5 for FullDPS 1 + TotalEHP 0.5 and 1.0 for FullDPS 1 + BlockChance 0.5 (block is 0); the equipped body armour scores exactly the baseline',
    async () => {
      const dpsEhp = [
        { stat: 'FullDPS', weight: 1 },
        { stat: 'TotalEHP', weight: 0.5 },
      ];
      const generated = await engine.tradeGenerateQuery({ slot: 'Body Armour', statWeights: dpsEhp });
      expect(generated.baselineScore).toBe(1.5);

      const block = (await testOp<{ BlockChance: number }>(engine, 'build', 'misc_calculator_fields', { fields: ['BlockChance'] })).BlockChance;
      expect(block).toBe(0);
      const dpsBlock = await engine.tradeEvaluateItems({
        slot: 'Body Armour',
        items: [],
        statWeights: [
          { stat: 'FullDPS', weight: 1 },
          { stat: 'BlockChance', weight: 0.5 },
        ],
      });
      expect(dpsBlock.baselineScore).toBe(1.0);

      const equippedText = await testOp<string>(engine, 'item', 'equipped_raw', { slot: 'Body Armour' });
      const own = await engine.tradeEvaluateItems({
        slot: 'Body Armour',
        items: [{ id: 'equipped', itemText: equippedText }],
        statWeights: dpsEhp,
      });
      expect(own.rejected).toEqual([]);
      expect(own.items).toHaveLength(1);
      expect(Math.abs((own.items[0].score as number) - (own.baselineScore as number))).toBeLessThanOrEqual(1e-9);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "U-14 (v0.25.0's leech rewrite): an old leech stat id is refused naming its new one, as a weight or a report stat, never taken as an alias; a saved weight PoB's load dropped is in the replies that weigh by the saved weights",
    async () => {
      for (const [old, renamed] of [
        ['LifeLeechRate', 'LifeLeechRateTotal'],
        ['ManaLeechRate', 'ManaLeechRateTotal'],
        ['EnergyShieldLeechRate', 'EnergyShieldLeechRateTotal'],
        ['MinionLifeLeechRate', 'MinionLifeLeechRateTotal'],
      ]) {
        const weight = await failure(engine.tradeGenerateQuery({ slot: 'Body Armour', statWeights: [{ stat: old, weight: 1 }] }));
        expect(weight.message).toContain(`${old} is ${renamed} since PoB v0.25.0`);
        const evaluated = await failure(
          engine.tradeEvaluateItems({ slot: 'Body Armour', items: [], statWeights: [{ stat: old, weight: 1 }] }),
        );
        expect(evaluated.message).toContain(`${old} is ${renamed} since PoB v0.25.0`);
      }
      const report = await failure(engine.tradeGenerateQuery({ slot: 'Body Armour', reportStats: ['Life', 'ManaLeechRate'] }));
      expect(report.message).toContain('reportStats[2]: ManaLeechRate is ManaLeechRateTotal since PoB v0.25.0');

      // A build saved before v0.25.0 with a Life leech weight (and one on a stat PoB never had): PoB's ItemsTab load keeps
      // only the Life weight, so the dropped ones are named in the replies that default to the saved weights.
      const saved = GOLDEN.replace(
        '</Items>',
        '<TradeSearchWeights><Stat stat="LifeLeechRate" label="Life leech" weightMult="0.5"/>'
          + '<Stat stat="NotAStat" label="Not a stat" weightMult="0.25"/>'
          + '<Stat stat="Life" label="Life" weightMult="1"/></TradeSearchWeights></Items>',
      );
      expect(saved).not.toBe(GOLDEN);
      const client = await freshEngine(saved, 'saved-leech-weight');
      const dropped = [
        { stat: 'LifeLeechRate', weight: 0.5, renamedTo: 'LifeLeechRateTotal' },
        { stat: 'NotAStat', weight: 0.25, renamedTo: null },
      ];
      const options = await client.tradeQueryOptions('Body Armour');
      expect(options.savedWeights).toEqual([{ stat: 'Life', weight: 1 }]);
      expect(options.droppedSavedWeights).toEqual(dropped);
      const byDefault = await client.tradeGenerateQuery({ slot: 'Body Armour' });
      expect(byDefault.statWeights.map((w) => w.stat)).toEqual(['Life']);
      expect(byDefault.droppedSavedWeights).toEqual(dropped);
      const given = await client.tradeGenerateQuery({ slot: 'Body Armour', statWeights: [{ stat: 'Life', weight: 1 }] });
      expect(given.droppedSavedWeights).toBeUndefined();

      // The next load forgets them, and the golden build has none.
      await client.loadBuildXml(GOLDEN, 'grenadator');
      expect((await client.tradeQueryOptions('Body Armour')).droppedSavedWeights).toBeUndefined();
      expect((await engine.tradeQueryOptions('Body Armour')).droppedSavedWeights).toBeUndefined();
    },
    ENGINE_TIMEOUT,
  );
});
