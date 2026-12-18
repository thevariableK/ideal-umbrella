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
  new?: string;
  kind: 'renamed' | 'replaced' | 'removed';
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
      expect(renames.filter((r) => r.kind === 'renamed')).toHaveLength(55);
      // D-9 (confirmed by the user): the six gems removed by key, five with a successor by game id: two renames, reworked
      // (Galvanic Shards, Shockburst Rounds), and the three penetration supports whose copies became Elemental Penetration.
      expect(renames.filter((r) => r.kind !== 'renamed').map((r) => [r.old, r.new ?? null])).toEqual([
        ['Catharsis', null],
        ['Cold Penetration', 'Elemental Penetration'],
        ['Fire Penetration I', 'Elemental Penetration'],
        ['Galvanic Shards', 'Shockburst Shards'],
        ['Lightning Penetration', 'Elemental Penetration'],
        ['Shockburst Rounds', 'Galvanic Rounds'],
      ]);
      for (const r of renames) {
        expect(r).toEqual({ ...r, oldIsGem: false, newIsGem: r.kind !== 'removed' });
      }
    },
    CONTRACT_TIMEOUT,
  );

  it(
    'an old gem name is refused naming its new one, ignoring case, a reworked rename marked so, a removed one naming its successor or none; the new name resolves',
    async () => {
      await engine.fresh();
      await engine.refused('add_gem', { gemName: 'Brutality III', validateOnly: true },
        'unknown gem "Brutality III": Brutality III is Pure Brutality since PoB v0.26.0');
      await engine.refused('add_gem', { gemName: 'mirage archer', validateOnly: true },
        'unknown gem "mirage archer": Mirage Archer is Projected Mirage since PoB v0.26.0');
      await engine.refused('add_gem', { gemName: 'Fire Penetration I', validateOnly: true },
        'unknown gem "Fire Penetration I": Fire Penetration I can no longer be obtained since PoB v0.26.0; existing gems became Elemental Penetration');
      await engine.refused('add_gem', { gemName: 'Galvanic Shards', validateOnly: true },
        'unknown gem "Galvanic Shards": Galvanic Shards is Shockburst Shards since PoB v0.26.0 (reworked)');
      await engine.refused('add_gem', { gemName: 'shockburst rounds', validateOnly: true },
        'unknown gem "shockburst rounds": Shockburst Rounds is Galvanic Rounds since PoB v0.26.0 (reworked)');
      await engine.refused('add_gem', { gemName: 'Catharsis', validateOnly: true },
        'unknown gem "Catharsis": Catharsis is gone since PoB v0.26.0, with no successor');
      const checked = await engine.reply('add_gem', { gemName: 'Pure Brutality', validateOnly: true });
      expect(checked.gem).toMatchObject({ name: 'Pure Brutality' });
    },
    CONTRACT_TIMEOUT,
  );
});
