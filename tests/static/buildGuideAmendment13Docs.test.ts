/**
 * AC-W105 (WU-134, amendment 13 §17 D-476 and §15's M-25 leftovers; static): the PoB gaps and the fold's leftovers.
 * - `docs/build-guide/pob-gaps.md` has §17's section ("Found in amendment 13 (2026-10-30)") holding PG-101 and PG-102 in
 *   order, each titled as §17 names it, with §17's kind and status and a Where that cites §17's lines; every PoB anchor
 *   the section cites (`pob:<file>#<anchor>`, D-532) resolves in the pin, and its lines say what the entry says they do.
 * - Stabilization's `03-trade.md` gives 61 s, the first whole second over the 60 s wait caps (D-461), in AC-T6's and
 *   AC-T34 (a)'s refusal examples, as the unit tests that carry those ids do; the old 40 s is gone from both.
 * - Amendment 12's §19 lists `pob-api/API/Handlers.lua` under WU-117 (B8's `update_tree_delta` reply) and, under WU-120,
 *   the shared tests that moved with the key-figure line (`compileMinion.test.ts` and `compilePlainSummon.test.ts`,
 *   which WU-120's commit changed for the resisting figure); its §15 cites Voices' own code, apart from From Nothing's.
 */
import { describe, it, expect } from '@jest/globals';
import fs from 'fs';
import path from 'path';
import { exportIt, exportPobData } from '../helpers/export';
import { POB_SRC, citedIn, pobAnchor, pobAnchors, pobCites, pobLines } from '../helpers/pobAnchor';
import { DEFAULT_MAX_WAIT_MS } from '../../src/trade/rateLimiter';
import { SEARCH_MAX_WAIT_MS } from '../../src/trade/findUpgrades';

const REPO = path.resolve(__dirname, '..', '..');
const SPEC_DIR = path.join(REPO, 'docs', 'build-guide', 'spec');

const read = (f: string) => fs.readFileSync(f, 'utf8');
const folded = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim();

const A13 = read(path.join(SPEC_DIR, 'amendment-13-tree-and-finishing-touches.md'));
const A12 = read(path.join(SPEC_DIR, 'amendment-12-defence-and-design.md'));
const GAPS = read(path.join(REPO, 'docs', 'build-guide', 'pob-gaps.md'));
const TRADE = read(path.join(REPO, 'docs', 'stabilization', 'spec', '03-trade.md'));

/** The body of a spec's `## <n>. …` section, up to the next `## `. */
const sectionOf = (spec: string, n: number) => {
  const at = spec.search(new RegExp(`^## ${n}\\. `, 'm'));
  expect({ n, found: at >= 0 }).toEqual({ n, found: true });
  const next = spec.indexOf('\n## ', at + 1);
  return spec.slice(at, next > 0 ? next : undefined);
};

const luaFiles = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? luaFiles(p) : d.name.endsWith('.lua') ? [p] : [];
  });
/** Every Lua file of the pin, read once: its path under `src/` and its text. */
let PIN_LUA: { f: string; text: string }[] | null = null;
const pinLua = () => (PIN_LUA ??= luaFiles(POB_SRC).map((f) => ({ f: path.relative(POB_SRC, f).split(path.sep).join('/'), text: read(f) })));
/** A unique's text in a `Data/Uniques/` file, from its name's line (an anchor's) to the `]]` that closes it. */
const uniqueFrom = (file: string, line: number) => {
  const all = pobLines(file);
  const close = all.findIndex((l, i) => i >= line && /^\]\]/.test(l));
  return all.slice(line - 1, close);
};

describe('AC-W105 (WU-134): PG-101 and PG-102 in pob-gaps.md (amendment 13 §17, D-476)', () => {
  const S17 = folded(sectionOf(A13, 17));
  const SECTION_TITLE = /in a new section "([^"]+)"/.exec(S17)![1];
  const sectionText = (() => {
    const at = GAPS.indexOf(`\n## ${SECTION_TITLE}\n`);
    const next = GAPS.indexOf('\n## ', at + 1);
    return at < 0 ? '' : GAPS.slice(at, next > 0 ? next : undefined);
  })();
  /** §17's entries: `PG-<n>, <name> (<kind>, <status>: <cite> …)`, the cite an anchor's, ``pob:<file>#<anchor>`[:a-b]``. */
  const named = [...S17.matchAll(/PG-(\d+), ([^(]+?) \(([a-z]+), ([^:]+): ([^)]*)\)/g)].map((m) => {
    const cite = pobCites(m[5])[0];
    expect({ n: Number(m[1]), anchored: cite !== undefined && m[5].startsWith('`pob:') }).toEqual({ n: Number(m[1]), anchored: true });
    return { n: Number(m[1]), name: m[2], kind: m[3], status: m[4], file: cite.file, anchor: cite.anchor, from: cite.from!, to: cite.to! };
  });
  const spec = (n: number) => named.find((e) => e.n === n)!;

  /** The entry `- **PG-<n>, …` up to the next entry or section, folded. */
  const entryOf = (n: number) => {
    const at = sectionText.indexOf(`- **PG-${n}, `);
    expect({ n, listed: at >= 0 }).toEqual({ n, listed: true });
    const next = [sectionText.indexOf('\n- **PG-', at + 1), sectionText.indexOf('\n## ', at)].filter((x) => x > 0);
    return folded(sectionText.slice(at, next.length ? Math.min(...next) : undefined));
  };
  const headingOf = (entry: string) => /^- \*\*PG-\d+, (.+?)\.\*\* /.exec(entry)![1];
  const statusOf = (entry: string) => entry.slice(entry.indexOf('.** ') + 4);
  const field = (entry: string, name: string) => {
    const m = new RegExp(`- \\*\\*${name}:\\*\\* (.*?)(?= - \\*\\*[A-Z][a-z ]+:\\*\\*|$)`).exec(entry);
    return m ? m[1] : null;
  };
  /** The entry's cite of `pob:<file>#<anchor>`, resolved (throws when the entry doesn't cite it). */
  const cited = (n: number, file: string, anchor: string) => citedIn(entryOf(n), file, anchor);
  /** A Where cite matches §17's: the same file and anchor, from §17's first line. */
  const matches = (c: { file: string; anchor: string; from: number | null }, s: ReturnType<typeof spec>) =>
    c.file === s.file && c.anchor === s.anchor && c.from === s.from;

  it(`has §17's section, "${SECTION_TITLE}", holding PG-101 and PG-102 in order`, () => {
    expect(SECTION_TITLE).toBe('Found in amendment 13 (2026-10-30)');
    expect(named.map((e) => e.n)).toEqual([101, 102]);
    expect(sectionText).not.toBe('');
    expect([...sectionText.matchAll(/^- \*\*PG-(\d+), /gm)].map((m) => Number(m[1]))).toEqual([101, 102]);
    // Each id once in the file.
    for (const n of [101, 102]) expect({ n, count: GAPS.split(`**PG-${n},`).length - 1 }).toEqual({ n, count: 1 });
  });

  it("titles each entry as §17 names it, with §17's kind and status and a Where", () => {
    for (const e of named) {
      const entry = entryOf(e.n);
      expect({ n: e.n, heading: headingOf(entry) }).toEqual({ n: e.n, heading: e.name });
      expect({ n: e.n, status: statusOf(entry).startsWith(`${e.kind}, ${e.status}.`) }).toEqual({ n: e.n, status: true });
      expect({ n: e.n, where: field(entry, 'Where') !== null }).toEqual({ n: e.n, where: true });
    }
    expect(named.map((e) => `${e.kind}, ${e.status}`)).toEqual(['gap, confirmed in code', 'gap, confirmed in code']);
  });

  it("cites §17's lines in each Where: Bloodhound's Mark from its first line, the conquered-node code as §17 gives it", () => {
    const where101 = pobCites(field(entryOf(101), 'Where')!);
    const skill = where101.find((c) => matches(c, spec(101)))!;
    expect(skill).toBeDefined();
    // The cite covers §17's range: the skill from its first line past its stat map.
    expect(skill.to).toBeGreaterThanOrEqual(spec(101).to);
    const where102 = pobCites(field(entryOf(102), 'Where')!);
    expect(where102.some((c) => matches(c, spec(102)) && c.to === spec(102).to)).toBe(true);
  });

  it('cites PoB only by anchors the pin resolves, each rendered at the line it resolves to', () => {
    let count = 0;
    for (const n of [101, 102]) {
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
    expect(count).toBeGreaterThanOrEqual(12);
  });

  it("PG-101: the skill maps only the explosion threshold; its build-up from Blood Loss has no map, and PoB's Heavy Stun reads hits", () => {
    const ACT_DEX = 'Data/Skills/act_dex.lua';
    const BUILD_UP = 'hunters_mark_%_of_phys_damage_over_time_as_build_up';
    const THRESHOLD = 'hunters_mark_%_of_max_threshold_to_trigger_explosion_on_death';
    // The skill: its first line is §17's, and the entry's range ends where it ends.
    const skill = cited(101, ACT_DEX, 'skills.BloodhoundsMarkPlayer');
    expect(skill.from).toBe(spec(101).from);
    expect(skill.lines[0]).toBe('skills["BloodhoundsMarkPlayer"] = {');
    expect(skill.line + skill.lines.length - 1).toBe(skill.end);
    expect(skill.lines[skill.lines.length - 1]).toBe('}');
    expect(pobLines(ACT_DEX)[skill.end]).toMatch(/^skills\["BloodhoundsMarkExplosionPlayer"\] = \{$/);
    // §17: the lines it names map only the explosion threshold.
    const head = skill.lines;
    const mapAt = head.findIndex((l) => /^\s*statMap = \{$/.test(l));
    expect(mapAt).toBeGreaterThan(0);
    const mapEnd = head.findIndex((l, i) => i > mapAt && /^\t\t\t\},$/.test(l));
    const mapped = head.slice(mapAt, mapEnd + 1).flatMap((l) => [...l.matchAll(/^\s*\["([^"]+)"\] = \{$/g)].map((m) => m[1]));
    expect(mapped).toEqual([THRESHOLD]);
    // The entry's stat map cite is that stat map, and its mod is an `ExplosionThreshold` nothing reads.
    const statMap = cited(101, ACT_DEX, 'skills.BloodhoundsMarkPlayer.statSets.1.statMap');
    expect(skill.line + mapAt).toBe(statMap.line);
    expect(skill.line + mapEnd).toBe(statMap.end);
    expect(statMap.lines).toHaveLength(mapEnd - mapAt + 1);
    expect(statMap.body).toContain('mod("ExplosionThreshold", "BASE"');
    const holders = pinLua().filter(({ text }) => text.includes('ExplosionThreshold')).map(({ f }) => f);
    expect(holders).toEqual([ACT_DEX]);
    // The build-up stat: its description, its base and quality values.
    const DESC = 'Data/StatDescriptions/Specific_Skill_Stat_Descriptions/bloodhounds_mark.lua';
    const desc = cited(101, DESC, '3.1.1.text');
    expect(desc.body).toBe('\t\t\t\ttext="Marked target receives Heavy Stun buildup equal to\\n{0}% of Blood Loss"');
    // The description the text is in lists the stat as its first.
    const stats = pobAnchor(DESC, `${desc.anchor.split('.')[0]}.stats`);
    expect(stats.line).toBeGreaterThan(desc.line);
    expect(pobLines(DESC).slice(stats.line - 1, stats.end).join('\n')).toContain(`[1]="${BUILD_UP}"`);
    expect(cited(101, ACT_DEX, `"{ "${BUILD_UP}", 300"`).body).toBe(`\t\t\t\t{ "${BUILD_UP}", 300 },`);
    expect(cited(101, ACT_DEX, `"{ "${BUILD_UP}", 2.5"`).body).toBe(`\t\t{ "${BUILD_UP}", 2.5, {  } },`);
    // No map for it anywhere PoB computes: the skill's stat map (above), SkillStatMap.lua or Modules/.
    const readers = [...luaFiles(path.join(POB_SRC, 'Modules')), path.join(POB_SRC, 'Data', 'SkillStatMap.lua')]
      .filter((f) => read(f).includes(BUILD_UP));
    expect(readers).toEqual([]);
    // PoB's Heavy Stun build-up: from the hit's damage, and only when the skill hits.
    const stun = cited(101, 'Modules/CalcOffence.lua', '"for _, ailment in ipairs({"Freeze""').body;
    expect(stun).toContain('for _, ailment in ipairs({"Freeze", "Electrocute", "HeavyStun", "Pin"}) do');
    expect(stun).toContain('= calcMinMaxPoiseSourceDamage(ailment, data.buildupTypes[ailment].ScalesFrom)');
    // Since PoB 0.25 a fake hit builds none either (`skillFlags.fakeHit`); Blood Loss is still no source.
    expect(stun).toContain('if skillFlags.hit and not skillFlags.fakeHit and not skillModList:Flag(cfg, "Cannot"..ailment) then');
    expect(stun).toContain('globalOutput[ailment .. "BuildupAvg"] = 0');
    const source = read(path.join(POB_SRC, 'Modules', 'CalcOffence.lua'));
    const fnAt = source.indexOf('local function calcMinMaxPoiseSourceDamage(');
    const fn = source.slice(fnAt, source.indexOf('return hitMin, hitMax, hitAvg, critMin, critMax, critAvg, poseDamageAvg', fnAt));
    expect(fn).toContain('output[damageType.."HitAverage"]');
    expect(fn).not.toMatch(/Bleed|BloodLoss|Blood Loss/);
  });

  it("PG-102: the seed is parsed but its lookup is commented out and never loaded; only keystones and Undying Hate's smalls change", () => {
    const SPEC_FILE = 'Classes/PassiveSpec.lua';
    const conqueredCite = cited(102, SPEC_FILE, '"-- If node is conquered"');
    expect([conqueredCite.from, conqueredCite.to]).toEqual([spec(102).from, spec(102).to]);
    const conquered = conqueredCite.lines;
    expect(conquered[0]).toContain('-- If node is conquered, replace it or add mods');
    expect(conquered.join('\n')).toContain('-- FIXME - continue implementing');
    expect(conquered.join('\n')).toContain('-- todo: update once we get seed data');
    const lookups = conquered.filter((l) => l.includes('data.readLUT('));
    expect(lookups.length).toBeGreaterThan(0);
    for (const l of lookups) expect(l.trim().startsWith('--')).toBe(true);
    // The seed and conqueror are parsed from the jewel's line.
    const parse = cited(102, 'Modules/ModParser.lua', '"["remembrancing (%d+"').body;
    expect(parse).toContain('["remembrancing (%d+) songworthy deeds by the line of (.+)"]');
    expect(parse).toContain('["glorifying the defilement of (%d+) souls in tribute to (.+)"]');
    expect(parse.match(/key = "conqueredBy", value = \{ id = num, conqueror = conquerorList\[name:lower\(\)\] \}/g)).toHaveLength(2);
    // `data.readLUT` is defined nowhere, its helper is loaded by no file, and the pin ships no seed tables.
    const lua = pinLua();
    expect(lua.filter(({ text }) => /data\.readLUT\s*=|function data\.readLUT/.test(text)).map(({ f }) => f)).toEqual([]);
    expect(lua.filter(({ text }) => text.includes('DataLegionLookUpTableHelper')).map(({ f }) => f)).toEqual([]);
    expect(fs.readdirSync(path.join(POB_SRC, 'Data', 'TimelessJewelData')).sort()).toEqual(['LegionPassives.lua', 'LegionTradeIds.lua', 'NodeIndexMapping.lua']);
    // The pin's two timeless jewels.
    const JEWEL = 'Data/Uniques/jewel.lua';
    const heroic = uniqueFrom(JEWEL, cited(102, JEWEL, '"Heroic Tragedy"').line);
    const undying = uniqueFrom(JEWEL, cited(102, JEWEL, '"Undying Hate"').line);
    expect(heroic.slice(0, 2).join('\n')).toBe('Heroic Tragedy\nTimeless Jewel');
    expect(undying.slice(0, 2).join('\n')).toBe('Undying Hate\nTimeless Jewel');
    // What does change: a keystone becomes the conqueror's; Undying Hate's (the Abyssals') small passives give Tribute.
    const keystone = cited(102, SPEC_FILE, '"elseif node.type == "Keystone""').body;
    expect(keystone).toMatch(/^\s*elseif node\.type == "Keystone" then/);
    expect(keystone).toContain('local matchStr = conqueredBy.conqueror.type .. "_keystone_" .. conqueredBy.conqueror.id');
    expect(keystone).toContain('self:ReplaceNode(node, legionNode)');
    // The cite starts on the commented-out eternal branch just above the abyss one (its anchor's line): the lines before
    // the abyss branch are comments.
    const smallLines = cited(102, SPEC_FILE, '"local legionNode = legionNodes[110"').lines;
    const abyssAt = smallLines.findIndex((l) => /^\s*if conqueredBy\.conqueror\.type == "abyss" then$/.test(l));
    expect(abyssAt).toBeGreaterThanOrEqual(0);
    expect(smallLines.slice(0, abyssAt).every((l) => l.trim().startsWith('--'))).toBe(true);
    const smalls = smallLines.slice(abyssAt).join('\n');
    expect(smalls).toContain('+3 to Tribute');
    expect(smalls).toContain('legionNodes[201] -- abyss_small_tribute');
    const conquerors = pobAnchor('Modules/ModParser.lua', 'conquerorList');
    expect(pobLines('Modules/ModParser.lua').slice(conquerors.line - 1, conquerors.end).join('\n')).toMatch(/\["kulemak"\]\s*=\s*\{ id = 2, type = "abyss" \}/);
    expect(undying).toContain('Passives in radius are Conquered by the Abyssals');
  });

  exportIt("PG-102: the pin's two timeless jewels are the only uniques on the Timeless Jewel base (its uniques from the PoB data export, D-530)", () => {
    const uniques = Object.values(exportPobData().uniques()).flat();
    expect(uniques.filter((u) => u.base === 'Timeless Jewel').map((u) => u.name).sort()).toEqual(['Heroic Tragedy', 'Undying Hate']);
  });

  it('says where each was seen as amendment 13 gives it', () => {
    const S1 = folded(sectionOf(A13, 1));
    expect(S1).toMatch(/The answers of 2026-10-30, to the gap analysis: .*the bleed-to-stun example: "Bloodhound's Mark"/);
    expect(field(entryOf(101), 'Seen in')).toContain('bleed-to-stun example (2026-10-30)');
    const [, guides, timeless] = /Across the (\d+) endgame guides: .*?timeless jewels (\d+)/.exec(folded(sectionOf(A13, 2)))!;
    expect(field(entryOf(102), 'Seen in')).toContain(`${timeless} of the ${guides} endgame guides of the finishing-touches study`);
    expect(folded(sectionOf(A13, 14))).toMatch(/\*\*Timeless jewels are out\*\* \(the user: "Skip for now"; .*PG-102\)/);
  });
});

describe("AC-W105 (WU-134): 03-trade.md's refusal examples give 61 s (amendment 13 §15, the M-25 leftovers)", () => {
  /** An AC bullet `- **<id> (` of 03-trade.md, up to the next AC bullet, folded. */
  const acOf = (id: string) => {
    const at = TRADE.indexOf(`- **${id} (`);
    expect({ id, found: at >= 0 }).toEqual({ id, found: true });
    const next = TRADE.indexOf('\n- **AC-', at + 1);
    return folded(TRADE.slice(at, next > 0 ? next : undefined));
  };
  const S15 = folded(sectionOf(A13, 15));

  it("§15 names the two lines and the figure: 61 s for the old 40 s", () => {
    expect(S15).toMatch(/stabilization's `03-trade\.md`:738 and :923 give 61 s for the old 40 s refusal example/);
  });

  it("AC-T6's default-cap refusal is the first whole second over the limiter's cap, as rateLimiter.test.ts's AC-T6 has it", () => {
    const n = DEFAULT_MAX_WAIT_MS / 1000 + 1;
    expect(n).toBe(61);
    const t6 = acOf('AC-T6');
    expect(t6).toContain(`- A required wait of ${n} s with the default \`maxWaitMs\` → \`would_wait {waitS: ${n}}\`, with no sleep.`);
    expect(t6).not.toMatch(/\b40 s\b|waitS: 40/);
    const test = read(path.join(REPO, 'tests', 'unit', 'rateLimiter.test.ts'));
    const [, title, waitS] = /it\('AC-T6 \(D-461\): a required wait of (\d+) s with the default maxWaitMs throws would_wait \{waitS: (\d+)\}/.exec(test)!;
    expect([Number(title), Number(waitS)]).toEqual([n, n]);
  });

  it("AC-T34 (a)'s early stop is the first whole second over find_upgrades' search cap, as findUpgrades.test.ts's AC-T34 (a) has it", () => {
    const n = SEARCH_MAX_WAIT_MS / 1000 + 1;
    expect(n).toBe(61);
    const t34 = acOf('AC-T34');
    expect(t34).toContain(`- **(a)** A required wait of ${n} s on the second search → \`stoppedEarly\` with "${n} s", returned without sleeping.`);
    expect(t34).not.toMatch(/\b40 s\b/);
    const test = read(path.join(REPO, 'tests', 'unit', 'findUpgrades.test.ts'));
    const [, title, quoted] = /it\('AC-T34 \(a\) \(D-461\): a required wait of (\d+) s on the second search -> stoppedEarly "(\d+) s"/.exec(test)!;
    expect([Number(title), Number(quoted)]).toEqual([n, n]);
  });

  it('no refusal example in the file still gives 40 s', () => {
    expect(TRADE).not.toMatch(/A required wait of 40 s|waitS: 40\}|with "40 s"/);
  });
});

describe("AC-W105 (WU-134): amendment 12's §19 touches and §15's Voices lines (amendment 13 §15, the M-25 leftovers)", () => {
  /** A §19 table row's touches cell, by unit. */
  const touchesOf = (unit: string) => {
    const row = sectionOf(A12, 19).split('\n').find((l) => l.startsWith(`| ${unit} |`));
    expect({ unit, row: row !== undefined }).toEqual({ unit, row: true });
    const cells = row!.split(' | ');
    return cells[cells.length - 1].replace(/ \|$/, '');
  };

  it("WU-117's touches list `pob-api/API/Handlers.lua`, whose update_tree_delta reply carries B8's auto-pathed names", () => {
    const touches = touchesOf('WU-117');
    const luaGroup = touches.split('; ').find((g) => g.startsWith('`pob-api/API/'))!;
    expect(luaGroup).toMatch(/^`pob-api\/API\/NodePower\.lua`, .*`Handlers\.lua` \(`update_tree_delta`'s reply\)$/);
    // B8 (§15): "lists each auto-pathed node by name and id"; the reply's names are the one Handlers.lua line WU-117 added.
    expect(folded(sectionOf(A12, 15))).toContain('lists each auto-pathed node by name and id');
    const handlers = read(path.join(REPO, 'pob-api', 'API', 'Handlers.lua'));
    const fn = handlers.slice(handlers.indexOf('handlers.update_tree_delta = function(params)'));
    expect(fn.slice(0, fn.indexOf('\nend'))).toContain('autoPathedNames = res.autoPathedNames,');
  });

  it("WU-120's touches list the shared tests that moved with the key-figure line, each asserting its resisting figure", () => {
    const touches = touchesOf('WU-120');
    const integration = touches.slice(touches.indexOf('`tests/integration/'), touches.indexOf('`tests/unit/'));
    // WU-120's commit (D-454's resisting figure in the key-figure line) changed these two tests outside its touches.
    for (const file of ['compileMinion.test.ts', 'compilePlainSummon.test.ts']) {
      expect({ file, listed: integration.includes(`\`${file}\``) }).toEqual({ file, listed: true });
      const text = read(path.join(REPO, 'tests', 'integration', file));
      expect({ file, keyFigures: /`Key figures: damage \$\{[^}]+\} against map monsters, \$\{Math\.round\(s\.measures!\.damage!\.resisting!\)\} against resisting rares, `/.test(text) })
        .toEqual({ file, keyFigures: true });
    }
    expect(integration).toContain('`compileMinion.test.ts` and `compilePlainSummon.test.ts` (their key-figure lines)');
  });

  describe("§15's B3 cites Voices' own code, apart from From Nothing's", () => {
    const S15 = folded(sectionOf(A12, 15));
    const b3 = S15.slice(S15.indexOf('- **B3, radius jewels**'), S15.indexOf('- **B4, '));
    const [, fromNothing, voices] = /\(From Nothing's code: (.+?); Voices' own code: (.+?)\)\. The check adds the radius nodes of the stage's radius jewel/.exec(b3) ?? [];

    it('keeps the bullet around the citation: the three jewels, then the check that adds the radius nodes', () => {
      expect(b3).toContain('so a node that a socketed From Nothing, Controlled Metamorphosis or Voices allocates without a path is refused, though PoB allows it (From Nothing\'s code: ');
      expect(fromNothing).toBeDefined();
      expect(voices).toBeDefined();
    });

    it("From Nothing's lines are From Nothing's code", () => {
      const cites = pobCites(fromNothing!);
      expect(cites.map((c) => [c.file, c.anchor])).toEqual([
        ['Classes/PassiveSpec.lua', 'PassiveSpecClass:NodesInIntuitiveLeapLikeRadius>"if item.jewelData and"'],
        ['Classes/PassiveSpec.lua', 'PassiveSpecClass:BuildAllDependsAndPaths>"if item.jewelData and"'],
        ['Classes/PassiveSpec.lua', '"and self.build.itemsTab.items[itemId].jewelData.fromNothingKeystones"'],
      ]);
      for (const c of cites) {
        const cite = `pob:${c.file}#${c.anchor}`;
        expect({ cite, fromNothing: /fromNothingKeystone/.test(citedIn(fromNothing!, c.file, c.anchor).body) }).toEqual({ cite, fromNothing: true });
      }
    });

    exportIt("the pin's Voices carries three variants' \"Allocates N Sinister Jewel sockets\" lines (its text from the PoB data export, D-530)", () => {
      const voices = exportPobData().uniques().jewel.find((u) => u.name === 'Voices');
      expect(voices?.text.match(/^\{variant:\d\}Allocates \d Sinister Jewel sockets$/gm)).toHaveLength(3);
    });

    it("Voices' lines are its own: the line's parse, the Sinister sockets it resolves to, and their allocation while PoB calculates", () => {
      const cites = pobCites(voices!);
      expect(cites.map((c) => [c.file, c.anchor])).toEqual([
        ['Modules/ModParser.lua', '"["allocates (%d+) sinister"'],
        ['Classes/PassiveSpec.lua', '"local voicesSinisterSocketAliases"'],
        ['Classes/PassiveSpec.lua', '"for _, mod in ipairs(item.modList"'],
        ['Modules/CalcSetup.lua', '"local grantedNodes ="'],
      ]);
      const [parse, resolveCite, collectCite, calcCite] = cites.map((c) => citedIn(voices!, c.file, c.anchor));
      for (const c of [parse, resolveCite, collectCite, calcCite]) {
        const cite = `pob:${c.file}#${c.anchor}`;
        expect({ cite, inFile: c.line + c.lines.length - 1 <= pobLines(c.file).length }).toEqual({ cite, inFile: true });
        expect({ cite, fromNothing: /fromNothing|intuitiveLeap/.test(c.body) }).toEqual({ cite, fromNothing: false });
      }
      // The jewel's line, as the pin's Voices carries it, parses to a granted passive of Sinister sockets.
      expect(voices).toContain('its line "Allocates N Sinister Jewel sockets" parses to a granted passive');
      expect(parse.body).toContain('["allocates (%d+) sinister jewel sockets?"] = function(num) return { mod("GrantedPassive", "LIST", { type = "SinisterJewelSockets", count = num }) } end,');
      // ResolveGrantedPassiveNodes: the first N of the five aliased sockets.
      const resolve = resolveCite.body;
      expect(voices).toContain('`ResolveGrantedPassiveNodes` resolves to the first N of the sockets aliased `voices_jewel_slot1` to `voices_jewel_slot5`');
      expect(resolve).toMatch(/^local voicesSinisterSocketAliases = \{/);
      expect(resolve).toContain('"voices_jewel_slot1",');
      expect(resolve).toContain('"voices_jewel_slot5",');
      expect(resolve).toContain('function PassiveSpecClass:ResolveGrantedPassiveNodes(passive)');
      expect(resolve).toContain('if passive.type == "SinisterJewelSockets" then');
      expect(resolve).toContain('for i = 1, m_min(passive.count or 0, #voicesSinisterSocketAliases) do');
      // Allocated while PoB calculates: collected from the items, then added to the calculation's allocated nodes.
      const collect = collectCite.body;
      expect(collect).toContain('if mod.name == "GrantedPassive" then');
      expect(collect).toContain('for _, node in ipairs(self:ResolveGrantedPassiveNodes(passive)) do');
      expect(collect).toContain('allocNodes[node.id] = specNode');
      const calc = calcCite.body;
      expect(calc).toContain('env.spec:CollectGrantedPassiveNodesFromItems(build.itemsTab, env.allocNodes');
      expect(calc).toContain('addGrantedPassiveNode(env, node)');
    });
  });
});
