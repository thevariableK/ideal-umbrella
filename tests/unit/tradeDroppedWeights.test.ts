/**
 * U-14 (the v0.25.0 pin): a saved trade search weight PoB's own load dropped (`pob:Classes/ItemsTab.lua#"elseif node.elem == "TradeSearchWeights""`
 * keeps a weight only on one of its sort stats, so v0.25.0's renamed leech stats lose theirs) is named in the replies
 * that weigh by the saved weights: `find_upgrades` without sort_stats, and `trade_query_options`. Unit class: the real
 * `runUpgradeSearch` (link_only, no request) and renderers, with the engine faked as the generator. The engine side,
 * the bridge's `droppedSavedWeights`, is `tests/integration/trade.lua.test.ts`'s.
 */
import { describe, expect, it, jest } from '@jest/globals';
import { RateLimiter } from '../../src/trade/rateLimiter';
import { TradeApiClient } from '../../src/trade/tradeClient';
import { droppedSavedWeightNote, parseFindUpgradesInput, runUpgradeSearch, type UpgradeSearchContext } from '../../src/trade/findUpgrades';
import { renderFallback } from '../../src/trade/renderUpgrades';
import { renderTradeQueryOptions } from '../../src/handlers/tradeHandlers';
import type { EngineCallContext } from '../../src/engine/session';
import type { Credentials } from '../../src/trade/credentials';
import type { TradeQueryOptionsResult } from '../../src/engine/schemas';
import { fixtureFetch } from '../helpers/fixtureFetch';
import { DATA_ROUTES, GENERATED_BODY_ARMOUR_QUERY } from '../helpers/tradeFixtures';

const NO_SESSION = (): Credentials => ({ sessionId: null, source: null });
const DROPPED = [
  { stat: 'LifeLeechRate', weight: 0.5, renamedTo: 'LifeLeechRateTotal' },
  { stat: 'NotAStat', weight: null, renamedTo: null },
];
const LEECH_NOTE =
  "PoB dropped the build's saved trade search weight LifeLeechRate ×0.5 when it loaded the build: LifeLeechRate is " +
  'LifeLeechRateTotal since PoB v0.25.0; give it in sort_stats to weigh by it.';
const UNKNOWN_NOTE =
  "PoB dropped the build's saved trade search weight NotAStat when it loaded the build: it isn't one of PoB's sort stats.";

describe("U-14: the saved trade search weights PoB's load dropped", () => {
  it('the note names the renamed stat, or says the stat is not one of PoB\'s sort stats', () => {
    expect(DROPPED.map(droppedSavedWeightNote)).toEqual([LEECH_NOTE, UNKNOWN_NOTE]);
  });

  it("find_upgrades without sort_stats puts a note for each in the reply's notes", async () => {
    const ff = fixtureFetch([...DATA_ROUTES]);
    const generated = {
      query: GENERATED_BODY_ARMOUR_QUERY,
      rankedWeights: [{ tradeId: 'explicit.stat_3299347043', text: '+# to maximum Life', meanStatDiff: 10, weight: 1 }],
      minWeight: 1,
      itemCategory: 'armour.chest',
      statWeights: [{ stat: 'Life', label: 'Life', weight: 1 }],
      droppedSavedWeights: DROPPED,
      baselineScore: 1,
      meta: { calcCount: 1, ms: 1 },
    };
    const generate = jest.fn(async () => JSON.parse(JSON.stringify(generated)) as typeof generated);
    const ctx: UpgradeSearchContext = {
      engine: { client: { tradeGenerateQuery: generate } } as unknown as EngineCallContext,
      trade: new TradeApiClient({ fetch: ff.fetch, credentials: NO_SESSION, limiter: new RateLimiter(), userAgent: 'ideal-umbrella/test' }),
      credentials: NO_SESSION,
      env: {},
      signal: new AbortController().signal,
      deadline: Date.now() + 90_000,
      progress: async () => undefined,
      session: { revision: 0 },
    };
    const result = await runUpgradeSearch(parseFindUpgradesInput({ slot: 'Body Armour', league: 'Standard', link_only: true }), ctx);
    if (result.kind !== 'fallback') throw new Error(`expected a fallback, got ${result.kind}`);
    expect(ff.calls).toEqual([]);
    expect(result.notes).toEqual([LEECH_NOTE, UNKNOWN_NOTE]);
    expect(renderFallback(result, 'Pace: off (test setting).')).toContain(LEECH_NOTE);
  });

  it('trade_query_options lists each under the weights, and nothing when none was dropped', () => {
    const options: TradeQueryOptionsResult = {
      slot: 'Body Armour',
      supported: true,
      sortStats: [{ stat: 'Life', label: 'Life' }],
      defaultWeights: [{ stat: 'FullDPS', weight: 1 }],
      savedWeights: [{ stat: 'Life', weight: 1 }],
      droppedSavedWeights: DROPPED,
      requiredModChoices: [],
      currencies: [],
      statuses: [],
      shows: { sockets: false, runeBehaviour: false, anointBehaviour: false, jewelType: false },
    };
    const lines = renderTradeQueryOptions(options, 'Body Armour').split('\n');
    const at = lines.indexOf("Weights (the default sort_stats): the build's saved trade search weights");
    expect(lines.slice(at + 1, at + 4)).toEqual(['  Life ×1', `  Note: ${LEECH_NOTE}`, `  Note: ${UNKNOWN_NOTE}`]);

    const { droppedSavedWeights: _none, ...without } = options;
    expect(renderTradeQueryOptions(without, 'Body Armour')).not.toContain('Note:');
  });
});
