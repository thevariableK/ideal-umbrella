/**
 * The v0.26.0 upgrade's U-3 (T-02; engine): the gems PoB v0.26.0 renamed for 1.0, refused by their old names with the
 * new one.
 *
 * PoB keeps no gem rename map. `pob-api/API/Util.lua`'s `RENAMED_GEMS` was made from both pins' `Data/Gems.lua` by game
 * id (each renamed gem keeps its key and its gameId), and a saved build reads the new names unaided, since PoB loads a
 * saved gem by its game id (`pob:Classes/SkillsTab.lua#"data.gemsByGameId"`). A name a caller gives is resolved by name,
 * so an old one is refused naming the new one, as a renamed sort stat is (`Util.RENAMED_STATS`), never taken as an
 * alias.
 */
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { CONTRACT_TIMEOUT, startContractEngine, type ContractEngine } from '../helpers/contract';
import { testOp } from '../helpers/testOps';

interface Rename {
  old: string;
  new: string;
  oldIsGem: boolean;
  newIsGem: boolean;
}

engineDescribe("U-3 (T-02): PoB v0.26.0's gem renames", () => {
  let engine: ContractEngine;

  beforeAll(async () => {
    engine = await startContractEngine({ testActions: true });
  }, CONTRACT_TIMEOUT);

  afterAll(async () => {
    await engine?.close();
  });

  it(
    "each old name of Util.RENAMED_GEMS is no gem of the pin and each new one is (if this fails, PoB renamed a gem again or brought an old name back: update RENAMED_GEMS in pob-api/API/Util.lua)",
    async () => {
      const renames = await testOp<Rename[]>(engine.client, 'data', 'renamed_gems');
      expect(renames.length).toBeGreaterThanOrEqual(55);
      for (const r of renames) {
        expect(r).toEqual({ old: r.old, new: r.new, oldIsGem: false, newIsGem: true });
      }
    },
    CONTRACT_TIMEOUT,
  );

  it(
    'an old gem name is refused naming its new one, ignoring case; the new name resolves',
    async () => {
      await engine.fresh();
      await engine.refused('add_gem', { gemName: 'Brutality III', validateOnly: true },
        'unknown gem "Brutality III": Brutality III is Pure Brutality since PoB v0.26.0');
      await engine.refused('add_gem', { gemName: 'mirage archer', validateOnly: true },
        'unknown gem "mirage archer": Mirage Archer is Projected Mirage since PoB v0.26.0');
      const checked = await engine.reply('add_gem', { gemName: 'Pure Brutality', validateOnly: true });
      expect(checked.gem).toMatchObject({ name: 'Pure Brutality' });
    },
    CONTRACT_TIMEOUT,
  );
});
