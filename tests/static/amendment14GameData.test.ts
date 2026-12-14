/**
 * AC-W107 (WU-139, amendment 14 §18, §20, §21, D-492, D-494, D-495; static): the game-data unit's documents.
 * - `docs/build-guide/pob-gaps.md` has §21's section, "Found in amendment 14 (2026-11-02)", holding PG-103 to PG-105 in
 *   order, each titled as §21 names it, with a kind and status of the file's own lists and a Where; every PoB anchor
 *   the section cites (`pob:<file>#<anchor>`, D-532) resolves in the pin, and the cited lines say what the entries say
 *   they do.
 * - `CLAUDE.md`'s pin-upgrade steps name `pob-api/API/ParseFixes.lua`, the bridge's parse fixes (§18).
 * - `data/items/item-only-skills.json` is a C-35 fact file (the loader's schema), its one source the user's ruling (a
 *   `judgment`), and each fact a skill PoB's data has that only a unique grants (§20, Appendix A).
 */
import { describe, it, expect } from '@jest/globals';
import fs from 'fs';
import path from 'path';
import { exportIt, exportPobData } from '../helpers/export';
import { citedIn, pobAnchors, pobCites, pobLines } from '../helpers/pobAnchor';
import { parseDataFile } from '../../src/plan/referenceData';

const REPO = path.resolve(__dirname, '..', '..');
const read = (f: string) => fs.readFileSync(f, 'utf8');
const folded = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim();

const A14 = read(path.join(REPO, 'docs', 'build-guide', 'spec', 'amendment-14-files-specs-and-repairs.md'));
const GAPS = read(path.join(REPO, 'docs', 'build-guide', 'pob-gaps.md'));
const CLAUDE = read(path.join(REPO, 'CLAUDE.md'));

const SECTION_TITLE = 'Found in amendment 14 (2026-11-02)';
const KINDS = ['bug', 'half', 'gap', 'data', 'ours'];
const STATUSES = ['confirmed', 'reported', 'closed'];

describe("AC-W107 (WU-139): PG-103 to PG-105 in pob-gaps.md (amendment 14 §21, D-495)", () => {
  const S21 = folded(A14.slice(A14.indexOf('## 21. D-495'), A14.indexOf('## 22. ')));
  const sectionText = (() => {
    const at = GAPS.indexOf(`\n## ${SECTION_TITLE}\n`);
    const next = GAPS.indexOf('\n## ', at + 1);
    return at < 0 ? '' : GAPS.slice(at, next > 0 ? next : undefined);
  })();
  /** The entry `- **PG-<n>, …` up to the next entry or section, folded. */
  const entryOf = (n: number) => {
    const at = sectionText.indexOf(`- **PG-${n}, `);
    expect({ n, listed: at >= 0 }).toEqual({ n, listed: true });
    const next = sectionText.indexOf('\n- **PG-', at + 1);
    return folded(sectionText.slice(at, next > 0 ? next : undefined));
  };
  const field = (entry: string, name: string) => {
    const m = new RegExp(`- \\*\\*${name}:\\*\\* (.*?)(?= - \\*\\*[A-Z][a-z ]+:\\*\\*|$)`).exec(entry);
    return m ? m[1] : null;
  };

  it(`has §21's section, "${SECTION_TITLE}", holding PG-103, PG-104 and PG-105 in order, each once in the file`, () => {
    expect(S21).toContain(`"${SECTION_TITLE}"`);
    expect(sectionText).not.toBe('');
    expect([...sectionText.matchAll(/^- \*\*PG-(\d+), /gm)].map((m) => Number(m[1]))).toEqual([103, 104, 105]);
    for (const n of [103, 104, 105]) expect({ n, count: GAPS.split(`**PG-${n},`).length - 1 }).toEqual({ n, count: 1 });
  });

  it("titles each entry as §21 names it, with a kind and status from the file's lists and a Where", () => {
    const titles: Record<number, string> = {};
    for (const m of S21.matchAll(/PG-(\d+), ([^(;]+?) \(/g)) titles[Number(m[1])] = m[2];
    expect(Object.keys(titles).map(Number)).toEqual([103, 104, 105]);
    for (const n of [103, 104, 105]) {
      const entry = entryOf(n);
      const heading = /^- \*\*PG-\d+, (.+?)\.\*\* ([a-z]+), ([a-z]+)[ .,]/.exec(entry);
      expect({ n, heading: heading !== null }).toEqual({ n, heading: true });
      // §21's wording; the line §21 quotes in PG-104's title is in its Where instead.
      const title = titles[n].replace(/ "[^"]+"/g, '');
      expect({ n, title: heading![1] }).toEqual({ n, title });
      expect({ n, kind: KINDS.includes(heading![2]), status: STATUSES.includes(heading![3]) }).toEqual({ n, kind: true, status: true });
      expect({ n, where: field(entry, 'Where') !== null, effect: field(entry, 'Effect') !== null }).toEqual({ n, where: true, effect: true });
    }
  });

  it('cites PoB only by anchors the pin resolves, each rendered at the line it resolves to', () => {
    let count = 0;
    for (const n of [103, 104, 105]) {
      const entry = entryOf(n);
      // No `file:line` cite of the old form is left beside the anchors.
      expect({ n, legacy: /`[^`]*\.lua`?:\d+|`:\d+(?:-\d+)?`/.test(entry) }).toEqual({ n, legacy: false });
      const cites = pobCites(entry);
      const resolved = pobAnchors(cites.map((c) => [c.file, c.anchor] as [string, string]));
      cites.forEach((c, i) => {
        const cite = `pob:${c.file}#${c.anchor}`;
        const total = pobLines(c.file).length;
        expect({ n, cite, at: c.from === resolved[i].line && c.to! >= c.from! && c.to! <= total }).toEqual({ n, cite, at: true });
        count++;
      });
    }
    expect(count).toBeGreaterThanOrEqual(15);
  });

  it("PG-103: the tree's Phylactery line, PoB's older wording only, the cached parse with a remainder, and the bridge's fix", () => {
    const entry = entryOf(103);
    const line = '100% increased Effect of bonuses gained from Socketed Jewel';
    expect(citedIn(entry, 'TreeData/0_5/tree.lua', 'nodes.17788.stats.2').body).toContain(`"${line}"`);
    const older = citedIn(entry, 'Modules/ModParser.lua', '"["effect of socketed jewels""').body;
    expect(older).toContain('["effect of the socketed jewel"] = "SocketedJewelEffect"');
    expect(older).not.toContain('bonuses gained from');
    const cached = citedIn(entry, 'Data/ModCache.lua', `"c["${line}""`).body;
    expect(cached.startsWith(`c["${line}"]=`)).toBe(true);
    expect(cached).toMatch(/name="LocalEffect".*\},"\s+of bonuses gained from Socketed Jewel\s*"\}$/);
    expect(citedIn(entry, 'Modules/CalcSetup.lua', '"if node and node.containJewelSocket"').body).toContain('node.modList:Sum("INC", nil, "SocketedJewelEffect")');
    expect(field(entry, 'Fixed')).toContain('`pob-api/API/ParseFixes.lua`');
    expect(field(entry, 'Fixed')).toContain('`tests/integration/parseFixes.test.ts`');
  });

  it("PG-104: Event Horizon's cost line, cached with a remainder, beside its chaos damage", () => {
    const entry = entryOf(104);
    const node = citedIn(entry, 'TreeData/0_5/tree.lua', 'nodes.52191').body;
    expect(node).toContain('name="Event Horizon"');
    expect(citedIn(entry, 'TreeData/0_5/tree.lua', 'nodes.52191.stats.2').body).toContain('"Lose 3% of maximum Life and Energy Shield when you use a Chaos Skill"');
    expect(node).toContain('increased Chaos Damage');
    expect(citedIn(entry, 'Data/ModCache.lua', '"c["Lose 3% of maximum"').body).toMatch(/^c\["Lose 3% of maximum Life and Energy Shield when you use a Chaos Skill"\]=.*,"\s+and Energy Shield when you use a Chaos Skill\s*"\}$/);
    expect(entry).toContain('exclude list');
  });

  it("PG-105: Prism of Belief's generated list, the item-only test it applies, Coiling Bolts' grant and the lookup's filter", () => {
    const entry = entryOf(105);
    const GENERATED = 'Data/Uniques/Special/Generated.lua';
    expect(citedIn(entry, GENERATED, '"local excludedGems ="').body).toContain('"Prism of Belief"');
    expect(citedIn(entry, GENERATED, '"if not gemData.tags.support"').body).toContain('not gemData.grantedEffect.fromItem');
    expect(citedIn(entry, 'Data/Uniques/wand.lua', '"Liminal Coil"').body).toMatch(/^Liminal Coil\n[\s\S]*Grants Skill: Level \(1-20\) Coiling Bolts$/);
    const coiling = citedIn(entry, 'Data/Skills/act_int.lua', 'skills.CoilingBoltsPlayer');
    expect(coiling.body).toContain('name = "Coiling Bolts"');
    // No item's mark anywhere in the skill's entry.
    expect(pobLines(coiling.file).slice(coiling.line - 1, coiling.end).join('\n')).not.toContain('fromItem');
    expect(citedIn(entry, 'Data/Skills/act_int.lua', 'skills.VolatileDeadPlayer').body).toMatch(/name = "Volatile Dead"[\s\S]*fromItem = true/);
    expect(entry).toContain('`data/items/item-only-skills.json`');
  });
});

describe("AC-W107 (WU-139): CLAUDE.md's pin-upgrade steps name the bridge's parse fixes (amendment 14 §18)", () => {
  it('a numbered step of "Upgrading the PoB2 pin" names pob-api/API/ParseFixes.lua and its test', () => {
    const at = CLAUDE.indexOf('## Upgrading the PoB2 pin');
    const section = CLAUDE.slice(at, CLAUDE.indexOf('\n## ', at + 1));
    const steps = section.split(/\n(?=\d+\. )/).filter((s) => /^\d+\. /.test(s)).map(folded);
    const step = steps.find((s) => s.includes('`pob-api/API/ParseFixes.lua`'));
    expect(step).toBeDefined();
    expect(step).toContain('`tests/integration/parseFixes.test.ts`');
    expect(step).toContain('PG-103');
  });
});

describe('AC-W107 (WU-139): data/items/item-only-skills.json is a C-35 fact file (amendment 14 §20, Appendix A)', () => {
  const FILE = 'items/item-only-skills.json';
  const text = read(path.join(REPO, 'data', FILE));

  it("passes the loader's data-file schema: schemaVersion 1, sources with ids, facts citing them with patch and confidence", () => {
    const parsed = parseDataFile(FILE, text);
    expect(parsed).toEqual(expect.objectContaining({ ok: true }));
    if (!parsed.ok) return;
    expect(parsed.data.sources.map((s) => [s.id, s.kind])).toEqual([['user-prism-2026-10-31', 'judgment']]);
    expect(parsed.data.sources[0].ref).toContain('Prism of Belief rolls only gem skills');
    expect(Object.keys(parsed.data.facts)).toEqual(['item-only-skills.coiling-bolts']);
    for (const [id, fact] of Object.entries(parsed.data.facts)) {
      expect({ id, source: fact.source, patch: fact.patch, confidence: fact.confidence }).toEqual({
        id, source: 'user-prism-2026-10-31', patch: '0.5.x', confidence: 'H',
      });
    }
  });

  exportIt('names skills PoB has, each granted by a unique, keyed by its name (from the PoB data export, D-530)', () => {
    const parsed = parseDataFile(FILE, text);
    if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
    const data = exportPobData();
    const skills = new Set(Object.values(data.skills()).map((s) => s.name));
    const uniques = Object.entries(data.uniques())
      .filter(([kind]) => !['generated', 'race', 'new'].includes(kind))
      .flatMap(([, list]) => list.map((u) => u.text))
      .join('\n');
    for (const [id, fact] of Object.entries(parsed.data.facts)) {
      const name = String(fact.value);
      expect({ id, key: id }).toEqual({ id, key: `item-only-skills.${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` });
      expect({ name, skill: skills.has(name) }).toEqual({ name, skill: true });
      expect({ name, granted: new RegExp(`^Grants Skill: Level \\(1-20\\) ${name}$`, 'm').test(uniques) }).toEqual({ name, granted: true });
    }
  });
});
