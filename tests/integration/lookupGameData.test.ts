/**
 * K1 (WU-31, C-37): `lookup_game_data`, in process and engine-required, on the golden build.
 *
 * The real server runs in process (`startSessionFixture`: real `Client`, router, handler, session, bridge
 * and luajit). Every expected value comes from PoB itself, never from the tool's earlier output:
 * - TestOps queries (op `data`, `pob-api/API/TestOps/Data.lua`; test actions on, through `session.run`)
 *   recompute what PoB's gem tooltip shows:
 *   `data.describeStats(calcLib.buildSkillInstanceStats({level, quality}, ge, statSet), scope)` per stat set, the `qualityStats` lines at value × 20, `SkillTypeName` of the support rules, and the
 *   per-level `levelRequirement` and `calcLib.getGemStatRequirement` values;
 * - the unique text is `main.uniqueDB.list[…]:BuildRaw()`;
 * - the order and bounds compare the tool's text with the Lua action's full list (`maxResults:10000`),
 *   read through `session.run`.
 *
 * AC-K1…AC-K5 and AC-K45 run here, with the coordinator's amendments to C-37: unique lines from every
 * non-legacy variant, the per-gem gem_level fallback, compact uniques (D-239), the mechanic `kind` filter
 * and per-kind totals (D-240) and the stat sets' base attack damage and crit chance (D-241). AC-K6 (the
 * read kind) is the generic engine-kind check over the `lookup_game_data` samples in
 * `engineKinds.test.ts`; the static part below checks those samples exist.
 *
 * D-258 (amends C-37, WU-47): gem blocks show PoB's `Tier` (a TestOps query of `data.gems`), and a query that
 * matches nothing lists the 5 closest names of the kind searched. The expected names are recomputed here
 * from PoB's own name lists (TestOps queries of `data.gems`, `main.uniqueDB`, the build's tree,
 * `data.itemMods` and `data.essences`) with this file's own edit distance (`osa`), never from the tool's
 * output.
 *
 * AC-K51 (WU-60, D-277): a mechanic mod hit is followed by the base types that can roll it. The expected
 * base types come from PoB's own items: every base of `data.itemBaseLists` made into a real item, asked
 * `item:GetModSpawnWeight(mod)`, within the item's own affix table (`item.affixes`) for a crafting mod.
 * Essence hits (kind `essence`) are recomputed from `data.essences` and the mods they name.
 *
 * AC-K58…AC-K65 (WU-53, D-299): amendment 3's lookup additions. The expected values are recomputed with
 * PoB's own engine and data: "usable by", a support's reach and the unlocks build the skill with
 * `calcs.createActiveSkill` and a real support list, as PoB's CalcSetup does, after PoB's one support per
 * gem family; `altQualityStats` through the describer for the Gemling lines; the granted effects, minion
 * lists and hit flags for the children; `data.itemBaseLists` for the base implicits.
 *
 * AC-K71 (WU-77, D-379): gem mode finds a minion skill by name, after the gems. The expected lines are
 * recomputed from PoB's data: the gems whose active effects' minions list the skill, `is_commandable_skill`
 * in a stat set, the tree's "Grants Skill: <name>" lines, and the described stat sets.
 *
 * D-384: every expected gem set is recomputed without the gems PoB marks legacy, which the lookups leave out
 * (TestOps' live gems); the legacy and unobtainable cases themselves are in `ruleBreaks.test.ts`.
 */
import fs from 'fs';
import path from 'path';
import { performance } from 'perf_hooks';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startSessionFixture, type SessionFixture } from '../helpers/engineSession';
import { TOOL_META } from '../../src/server/toolMeta';
import type { LookupGameDataResult, LookupGem, LookupHit, LookupMinionSkill } from '../../src/engine/schemas';
import { renderHit } from '../../src/handlers/lookupHandlers';
import type { TestOpName } from '../../src/engine/schemas';
import { testOp } from '../helpers/testOps';

/**
 * D-258's similarity measure, recomputed: the optimal string alignment distance (insertions, deletions,
 * substitutions and swaps of two adjacent characters, each costing 1) over code points, with ASCII letters
 * lowercased.
 */
function osa(x: string, y: string): number {
  const chars = (s: string) => [...s.replace(/[A-Z]/g, (c) => c.toLowerCase())];
  const a = chars(x);
  const b = chars(y);
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** A candidate name of D-258's ranking: its name, kind and detail (a unique's type, a passive's ascendancy, a mod's table). */
interface Candidate {
  name: string;
  kind: string;
  detail?: string;
}

/** Byte order, as Lua compares strings. */
const byteCmp = (a: string, b: string) => Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));

/** The `n` (default 5) closest candidates (one per name, kind and detail): by distance, then name, kind and detail. */
function closest(query: string, list: Candidate[], n = 5): Array<Candidate & { distance: number }> {
  const seen = new Set<string>();
  const unique = list.filter((c) => {
    const key = `${c.name}\0${c.kind}\0${c.detail ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique
    .map((c) => ({ ...c, distance: osa(query, c.name) }))
    .sort((a, b) => a.distance - b.distance || byteCmp(a.name, b.name) || byteCmp(a.kind, b.kind) || byteCmp(a.detail ?? '', b.detail ?? ''))
    .slice(0, n);
}

/** Each "Closest … names (…):" header of the tool's text, with the `- <name> (<label>)` lines under it. */
function suggestionGroups(text: string): Array<{ header: string; lines: string[] }> {
  const groups: Array<{ header: string; lines: string[] }> = [];
  let current: { header: string; lines: string[] } | null = null;
  for (const line of text.split('\n')) {
    if (/^Closest .+ \(fewest edits from the query, then by name\):$/.test(line)) {
      current = { header: line, lines: [] };
      groups.push(current);
    } else if (current && line.startsWith('- ')) {
      current.lines.push(line);
    } else {
      current = null;
    }
  }
  return groups;
}

/** Every closest-name line of the tool's text, in order. */
const suggestionLines = (text: string): string[] => suggestionGroups(text).flatMap((g) => g.lines);

const ENGINE_TIMEOUT = 240_000;
const FIXTURES = path.resolve(__dirname, '..', 'fixtures');

/** PG-105 (D-494): the skills `data/items/item-only-skills.json` names, read here; a generated unique's variants drop them. */
const ITEM_ONLY = Object.values(
  (JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', '..', 'data', 'items', 'item-only-skills.json'), 'utf8')) as {
    facts: Record<string, { value: string }>;
  }).facts,
).map((f) => f.value);

/**
 * An item text with its variant numbers written as their names (`{variant:…}` tags, `Selected Variant:`), its
 * `Variant:` lines for `drop` and the lines only those variants have left out: two texts of one item that differ only
 * by those variants and their numbering compare equal.
 */
function byVariantNames(raw: string, drop: readonly string[]): string[] {
  const lines = raw.split('\n');
  const names = lines.filter((l) => l.startsWith('Variant: ')).map((l) => l.slice('Variant: '.length));
  const out: string[] = [];
  for (const line of lines) {
    if (line.startsWith('Variant: ') && drop.includes(line.slice('Variant: '.length))) continue;
    const selected = /^Selected Variant: (\d+)$/.exec(line);
    if (selected) {
      out.push(`Selected Variant: ${names[Number(selected[1]) - 1]}`);
      continue;
    }
    let keep = true;
    const named = line.replace(/\{variant:([\d,]+)\}/g, (_, spec: string) => {
      const kept = spec.split(',').map((n) => names[Number(n) - 1]).filter((n) => !drop.includes(n));
      if (kept.length === 0) keep = false;
      return `{variant:${kept.join(',')}}`;
    });
    if (keep) out.push(named);
  }
  return out;
}

interface StatSet {
  label: string;
  /** The base attack damage and crit chance lines (D-241). */
  base: string[];
  lines: string[];
}

/** One `## <name>` gem block of the tool's text, parsed. */
interface GemBlock {
  name: string;
  /** `Tier: <n>` (D-258). */
  tier?: number;
  weapon?: string;
  description?: string;
  /** `Stat sets at gem level <n>, quality <q>%:` */
  shownLevel?: number;
  note?: string;
  statSets: StatSet[];
  quality: string[];
  supports?: string[];
  cannotSupport?: string[];
  requiresLevel?: { span: string; values: number[] };
  attributes: Record<string, number[]>;
}

/** The `## ` blocks of a gem or unique result, after the header lines. */
function blocks(text: string): string[] {
  return text.split(/^## /m).slice(1).map((b) => `## ${b}`.trimEnd());
}

const listOf = (s: string): string[] => (s.startsWith('(') ? [] : s.split(', '));
const numbersOf = (s: string): number[] => s.split(', ').map(Number);

function parseGem(block: string): GemBlock {
  const lines = block.split('\n');
  const gem: GemBlock = { name: lines[0].replace(/^## /, ''), statSets: [], quality: [], attributes: {} };
  let target: string[] | null = null;
  let baseTarget: string[] | null = null;
  let inMain = true;
  for (const line of lines.slice(1)) {
    let m: RegExpExecArray | null;
    if (line.startsWith('  - ')) {
      if (target) target.push(line.slice(4));
    } else if (line.startsWith('  ') && line !== '  (no described stats)' && line !== '  (no quality effects)') {
      if (baseTarget) baseTarget.push(line.slice(2));
    } else if ((m = /^Stat sets at gem level (\d+), quality \d+%:$/.exec(line))) {
      gem.shownLevel = Number(m[1]);
    } else if ((m = /^Note: (.*)$/.exec(line))) {
      gem.note = m[1];
    } else if ((m = /^Stat set \d+: (.*)$/.exec(line))) {
      if (inMain) {
        const set = { label: m[1], base: [] as string[], lines: [] as string[] };
        gem.statSets.push(set);
        target = set.lines;
        baseTarget = set.base;
      } else {
        target = null;
        baseTarget = null;
      }
    } else if (line.startsWith('Also grants: ')) {
      inMain = false;
      target = null;
      baseTarget = null;
    } else if (line === 'At +20% Quality:') {
      inMain = false;
      target = gem.quality;
      baseTarget = null;
    } else if ((m = /^Tier: (\d+)$/.exec(line))) {
      gem.tier = Number(m[1]);
      target = null;
      baseTarget = null;
    } else if ((m = /^Weapon: (.*)$/.exec(line))) {
      gem.weapon = m[1];
    } else if ((m = /^Description: (.*)$/.exec(line))) {
      gem.description = m[1];
    } else if ((m = /^Supports: (.*)$/.exec(line))) {
      gem.supports = listOf(m[1]);
    } else if ((m = /^Can't support: (.*)$/.exec(line))) {
      gem.cannotSupport = listOf(m[1]);
    } else if ((m = /^Requires level \((gem levels 1–\d+)\): (.*)$/.exec(line))) {
      gem.requiresLevel = { span: m[1], values: numbersOf(m[2]) };
    } else if ((m = /^(Str|Dex|Int) \((gem levels 1–\d+)\): (.*)$/.exec(line))) {
      gem.attributes[m[1]] = numbersOf(m[3]);
    } else {
      target = null;
      baseTarget = null;
    }
  }
  return gem;
}

interface UniqueBlock {
  name: string;
  type: string;
  base?: string;
  /** The `Matched:` lines, as printed (a line from another variant ends with its variants). */
  matched: string[];
  selected?: string;
  /** The fenced item text: only when exactly one unique is returned (D-239). */
  raw?: string;
}

/** A unique block: `## <name> (<type>)`, `Base:`, `Matched:` lines, and the fenced text when it is the one. */
function parseUnique(block: string): UniqueBlock {
  const head = /^## (.*) \(([^()]*)\)$/.exec(block.split('\n')[0]);
  if (!head) throw new Error(`not a unique block: ${block.slice(0, 200)}`);
  const fence = block.indexOf('\n```\n');
  const body = fence >= 0 ? block.slice(0, fence) : block;
  const out: UniqueBlock = { name: head[1], type: head[2], matched: [] };
  for (const line of body.split('\n').slice(1)) {
    if (line.startsWith('Base: ')) out.base = line.slice(6);
    else if (line.startsWith('Matched: ')) out.matched.push(line.slice(9));
    else if (line.startsWith('Selected variant: ')) out.selected = line.slice(18);
  }
  if (fence >= 0) {
    const m = /\n```\n([\s\S]*)\n```$/.exec(block);
    if (!m) throw new Error(`unterminated item text: ${block.slice(0, 200)}`);
    out.raw = m[1];
  }
  return out;
}

/** The mechanic hit lines of the tool's text. */
const hitLines = (text: string): string[] => text.split('\n').filter((l) => /^\[[a-z]+\] /.test(l));

describe('AC-K6: lookup_game_data is a read tool with an ok sample per mode (static)', () => {
  // M-22 (WU-102, the WU-100 verifier's note): the mode set gains C-37b's `base` and C-37c's `config`, and mechanic mode
  // has an ok sample of C-37d's `kind: "constant"`.
  it('AC-K6: TOOL_META says read/core, and tool-calls.json has an expect:"ok" sample for gem, unique, mechanic, base and config, and for mechanic kind constant', () => {
    expect(TOOL_META.lookup_game_data).toEqual({ engine: 'read', group: 'core' });
    const samples = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'tool-calls.json'), 'utf8')) as Array<{
      tool: string;
      args: Record<string, unknown>;
      expect: string;
      stateChange?: boolean;
    }>;
    const ok = samples.filter((s) => s.tool === 'lookup_game_data' && s.expect === 'ok');
    const modes = ok.map((s) => {
      expect(s.stateChange).toBeUndefined();
      return s.args.mode;
    });
    expect([...new Set(modes)].sort()).toEqual(['base', 'config', 'gem', 'mechanic', 'unique']);
    expect(ok.some((s) => s.args.mode === 'mechanic' && s.args.kind === 'constant')).toBe(true);
  });
});

describe('AC-K63: the build-guide skill lists the seven named phrase searches (static)', () => {
  it('AC-K63: lookups.md names each named search as a query, in backticks', () => {
    const file = path.resolve(__dirname, '..', '..', 'skills', 'game-knowledge', 'references', 'lookups.md');
    const text = fs.readFileSync(file, 'utf8');
    for (const query of [
      'also apply to',
      'while already at maximum',
      'per 100 maximum',
      'for each type of',
      'cannot … but',
      'instead of you',
      'your … shatter',
    ]) {
      expect({ query, listed: text.includes(`\`${query}\``) }).toEqual({ query, listed: true });
    }
  });
});

engineDescribe('K1: lookup_game_data on the golden build (WU-31, C-37)', () => {
  let f: SessionFixture;

  /** A TestOps query (`pob-api/API/TestOps/`), through `session.run`: `data` unless `op` says otherwise. */
  async function pobQuery<T>(query: string, args: Record<string, unknown> = {}, op: TestOpName = 'data'): Promise<T> {
    const { value } = await f.session.run({ tool: 'test:lookup-query', kind: 'read' }, async (ctx) => testOp<T>(ctx.client, op, query, args));
    return value;
  }

  /** The Lua action itself, through the bridge (C-5 validated). */
  async function lookupAction(params: Record<string, unknown>): Promise<LookupGameDataResult> {
    const { value } = await f.session.run({ tool: 'test:lookup-action', kind: 'read' }, async (ctx) => {
      return ctx.client.lookupGameData(params as never);
    });
    return value;
  }

  async function tool(args: Record<string, unknown>) {
    return f.call('lookup_game_data', args);
  }

  async function okTool(args: Record<string, unknown>): Promise<string> {
    const out = await tool(args);
    expect({ args, isError: out.isError, text: out.isError ? out.text : '' }).toEqual({ args, isError: false, text: '' });
    return out.text;
  }

  beforeAll(async () => {
    f = await startSessionFixture({ testActions: true });
    const load = await f.call('lua_load_build', { build_name: 'grenadator.xml' });
    expect(load.isError).toBe(false);
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await f?.close();
  });

  /** PoB's tooltip data for one gem (by exact name), at a gem level and quality (TestOps' data.gem_tooltip). */
  interface GemTooltip {
    description: string;
    weapon?: string;
    sets: Array<{ label: string; lines: string[] | Record<string, never> }>;
    quality: string[] | Record<string, never>;
    naturalMaxLevel: number;
    reqStr: number;
    reqDex: number;
    reqInt: number;
    support: boolean;
    levels: number[];
    str: number[];
    dex: number[];
    int: number[];
  }
  /** dkjson sends an empty Lua table as `{}` or `[]`. */
  const arr = <T>(v: T[] | Record<string, never>): T[] => (Array.isArray(v) ? v : []);

  it(
    'AC-K1: gem Blood Hunt (level 20, quality 0): Spear, the description, stat sets Dash then Explosion with the describer lines, and the quality lines',
    async () => {
      const text = await okTool({ mode: 'gem', query: 'Blood Hunt', gem_level: 20, gem_quality: 0 });
      const gem = parseGem(blocks(text)[0]);
      const pob = await pobQuery<GemTooltip>('gem_tooltip', { name: 'Blood Hunt', level: 20, quality: 0 });

      expect(gem.name).toBe('Blood Hunt');
      expect(gem.weapon).toBe('Spear');
      expect(pob.weapon).toBe('Spear');
      expect(gem.description).toBe(pob.description);

      expect(gem.statSets.map((s) => s.label)).toEqual(['Dash', 'Explosion']);
      expect(gem.statSets.map(({ label, lines }) => ({ label, lines }))).toEqual(
        pob.sets.map((s) => ({ label: s.label, lines: arr(s.lines) })),
      );
      expect(gem.statSets[1].lines).toContain('Enemies lose Life equal to 25% of Consumed Blood Loss');

      expect(arr(pob.quality).length).toBeGreaterThan(0);
      expect(gem.quality).toEqual(arr(pob.quality));
    },
    ENGINE_TIMEOUT,
  );

  it(
    "AC-K2: the first support gem by name with non-empty requireSkillTypes and excludeSkillTypes lists exactly those SkillType names under Supports: and Can't support:",
    async () => {
      const pick = await pobQuery<{ name: string; require: string[]; exclude: string[] }>('first_typed_support');
      expect(pick.require.length).toBeGreaterThan(0);
      expect(pick.exclude.length).toBeGreaterThan(0);

      const text = await okTool({ mode: 'gem', query: pick.name });
      const gem = parseGem(blocks(text)[0]);
      expect(gem.name).toBe(pick.name);
      expect(gem.supports).toEqual(pick.require);
      expect(gem.cannotSupport).toEqual(pick.exclude);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K45: gem Blood Hunt lists the level requirement and the Dex requirement at gem levels 1-20, and no Str or Int line; the AC-K2 support has the level line only',
    async () => {
      const text = await okTool({ mode: 'gem', query: 'Blood Hunt' });
      const gem = parseGem(blocks(text)[0]);
      const pob = await pobQuery<GemTooltip>('gem_tooltip', { name: 'Blood Hunt', level: 20, quality: 0 });
      expect(pob.naturalMaxLevel).toBe(20);
      expect(pob.reqStr).toBe(0);
      expect(pob.reqInt).toBe(0);

      expect(gem.requiresLevel?.span).toBe('gem levels 1–20');
      expect(gem.requiresLevel?.values).toEqual(pob.levels);
      expect(gem.requiresLevel?.values.slice(0, 4)).toEqual([0, 3, 6, 10]);
      expect(gem.requiresLevel?.values[19]).toBe(90);
      expect(gem.attributes.Dex).toEqual(pob.dex);
      expect(Object.keys(gem.attributes)).toEqual(['Dex']);
      // Without gem_level, the stat lines are at the gem's natural max level (20).
      expect(text).toContain('Stat sets at gem level 20, quality 0%:');

      const support = await pobQuery<{ name: string; levels: number[]; maxLevel: number }>('first_typed_support');
      const supportGem = parseGem(blocks(await okTool({ mode: 'gem', query: support.name }))[0]);
      expect(supportGem.name).toBe(support.name);
      // §2.2's format, `gem levels 1–<n>`, also when n is 1.
      expect(supportGem.requiresLevel?.span).toBe(`gem levels 1–${support.maxLevel}`);
      expect(supportGem.requiresLevel?.values).toEqual(support.levels);
      expect(supportGem.attributes).toEqual({});
    },
    ENGINE_TIMEOUT,
  );

  it(
    "AC-K3: unique Atziri's Acuity is one match whose text equals its uniqueDB BuildRaw() and says it causes Blood Loss; add_item puts it in Gloves",
    async () => {
      const text = await okTool({ mode: 'unique', query: "Atziri's Acuity" });
      const found = blocks(text);
      expect(found).toHaveLength(1);
      const unique = parseUnique(found[0]);
      const raw = await pobQuery<string>('unique_raw', { title: "Atziri's Acuity" });
      expect(unique.name).toBe("Atziri's Acuity");
      expect(unique.type).toBe('Gloves');
      expect(unique.raw).toBe(raw);
      expect(unique.raw).toContain('causes Blood Loss');

      const added = await f.call('add_item', { item_text: unique.raw, slot_name: 'Gloves' });
      expect({ isError: added.isError, text: added.isError ? added.text : '' }).toEqual({ isError: false, text: '' });
      const equipped = await f.call('get_equipped_items');
      expect(equipped.isError).toBe(false);
      expect(equipped.text).toMatch(/\*\*Gloves\*\*\n {2}Atziri's Acuity/);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K3: query "Aggravate Bleeding" includes Saitha\'s Spear and The Smiling Knight; "Blood Loss" in slot Gloves returns only Gloves; slot "Nonsense" is an error listing the types',
    async () => {
      const aggravate = blocks(await okTool({ mode: 'unique', query: 'Aggravate Bleeding' })).map(parseUnique);
      expect(aggravate.map((u) => u.name)).toEqual(expect.arrayContaining(["Saitha's Spear", 'The Smiling Knight']));

      const gloves = blocks(await okTool({ mode: 'unique', query: 'Blood Loss', slot: 'Gloves' })).map(parseUnique);
      expect(gloves.length).toBeGreaterThan(0);
      expect(new Set(gloves.map((u) => u.type))).toEqual(new Set(['Gloves']));

      const bad = await tool({ mode: 'unique', slot: 'Nonsense' });
      expect(bad.isError).toBe(true);
      const types = await pobQuery<string[]>('unique_types');
      expect(types).toEqual(expect.arrayContaining(['Gloves', 'Spear', 'Jewel']));
      expect(bad.text).toContain(types.join(', '));
    },
    ENGINE_TIMEOUT,
  );

  it(
    'C-37 unique lines (review fix): unique "Blood Hunt" finds Prism of Belief through its non-selected Blood Hunt variant and names it; mechanic "Level of all Blood" names the variant; a line only legacy "Pre x.y" variants have is not matched',
    async () => {
      const prism = await pobQuery<{ index: number; selected: number; line: string; raw: string; type: string }>('unique_variant_line', { title: 'Prism of Belief', variant: 'Blood Hunt' });
      expect(prism.selected).not.toBe(prism.index);
      expect(prism.line).toContain('Blood Hunt');

      const found = blocks(await okTool({ mode: 'unique', query: 'Blood Hunt' })).map(parseUnique);
      const block = found.find((u) => u.name === 'Prism of Belief');
      expect(block).toBeDefined();
      expect(block!.type).toBe(prism.type);
      expect(block!.matched).toContain(`${prism.line} (variant ${prism.index}: Blood Hunt)`);
      // PG-105 (D-494): the jewel's text is PoB's without the variants of the skills only items grant, and (PG-128) of the
      // template gems, a `{0}` in the name, renumbered.
      const templates = prism.raw.split('\n').filter((l) => l.startsWith('Variant: ') && /\{\d+\}/.test(l)).map((l) => l.slice('Variant: '.length));
      if (found.length === 1) expect(byVariantNames(block!.raw!, [])).toEqual(byVariantNames(prism.raw, [...ITEM_ONLY, ...templates]));

      const hits = hitLines(await okTool({ mode: 'mechanic', query: 'Level of all Blood' }));
      expect(hits).toContain(`[unique] Prism of Belief (${prism.type}; variant Blood Hunt): ${prism.line}`);

      // Atziri's Acuity keeps "Leech from Critical Hits is instant" only in its "Pre x.y" variants.
      const legacy = await pobQuery<{ names: string[]; selected: boolean }>('unique_line_variants', { title: "Atziri's Acuity", line: 'Leech from Critical Hits is instant' });
      expect(legacy.selected).toBe(false);
      expect(legacy.names.length).toBeGreaterThan(0);
      expect(legacy.names.every((n) => /^Pre \d/.test(n))).toBe(true);
      const query = 'Leech from Critical Hits is instant';
      const uniques = blocks(await okTool({ mode: 'unique', query })).map(parseUnique);
      expect(uniques.map((u) => u.name)).not.toContain("Atziri's Acuity");
      const legacyHits = hitLines(await okTool({ mode: 'mechanic', query, kind: 'unique', max_results: 30 }));
      expect(legacyHits.filter((l) => l.startsWith("[unique] Atziri's Acuity"))).toEqual([]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'D-239: several uniques are each shown in brief (name, type, base, no item text); a single returned unique carries its full BuildRaw() text',
    async () => {
      const text = await okTool({ mode: 'unique', slot: 'Jewel', max_results: 30 });
      const jewels = blocks(text).map(parseUnique);
      const pob = await pobQuery<Array<{ name: string; base: string; raw: string }>>('uniques_of_type', { type: 'Jewel' });
      expect(jewels.length).toBe(Math.min(pob.length, 30));
      expect(jewels.length).toBeGreaterThan(1);
      expect(jewels.map((u) => ({ name: u.name, type: u.type, base: u.base, raw: u.raw }))).toEqual(
        pob.slice(0, 30).map((u) => ({ name: u.name, type: 'Jewel', base: u.base, raw: undefined })),
      );
      expect(text).not.toContain('```');
      expect(text.length).toBeLessThan(10_000);

      const one = blocks(await okTool({ mode: 'unique', slot: 'Jewel', max_results: 1 })).map(parseUnique);
      expect(one).toHaveLength(1);
      expect(one[0].name).toBe(pob[0].name);
      expect(one[0].raw).toBe(pob[0].raw);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'D-239 overflow: in a several-unique listing, a unique with more than 5 matching lines shows exactly its first 5 and "(and N more matching lines)", N counted from PoB\'s unique data',
    async () => {
      const query = 'resistance';
      // Every unique's mod lines (enchant, rune, implicit, explicit, class requirement) containing the query,
      // flattened to one line, by C-37's variant rule: a line of the selected variant counts; another
      // variant's line counts when one of its variants isn't a legacy "Pre x.y" one.
      const pob = await pobQuery<Array<{ id: string; name: string; type: string; lines: string[] }>>('unique_lines_matching', { query });
      const byName = (a: { name: string; id: string }, b: { name: string; id: string }) =>
        a.name !== b.name ? (a.name < b.name ? -1 : 1) : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      const matching = [...pob].sort(byName);
      // The first unique (by name) with more than 5 matching lines whose item type has other matches, so a
      // query narrowed to that type still lists several uniques in brief.
      const pick = matching.find(
        (u) => u.lines.length > 5 && matching.filter((o) => o.type === u.type).length > 1 &&
          matching.filter((o) => o.type === u.type).indexOf(u) < 30,
      );
      expect(pick).toBeDefined();

      const text = await okTool({ mode: 'unique', query, slot: pick!.type, max_results: 30 });
      const found = blocks(text);
      expect(found.length).toBe(Math.min(matching.filter((o) => o.type === pick!.type).length, 30));
      expect(found.length).toBeGreaterThan(1);
      expect(text).not.toContain('```');
      const block = found.find((b) => b.startsWith(`## ${pick!.name} (${pick!.type})`));
      expect(block).toBeDefined();
      const shown = parseUnique(block!).matched;
      expect(shown).toHaveLength(5);
      // The first 5 matching lines, in PoB's order (a line of another variant ends with its variant note).
      shown.forEach((line, i) => {
        const want = pick!.lines[i];
        expect({ i, ok: line === want || line.startsWith(`${want} (variant`) }).toEqual({ i, ok: true });
      });
      const overflow = block!.split('\n').filter((l) => /^\(and \d+ more matching lines?\)$/.test(l));
      expect(overflow).toEqual([`(and ${pick!.lines.length - 5} more matching lines)`]);
      // Uniques with 5 or fewer matching lines carry no overflow note.
      for (const b of found.filter((x) => x !== block)) {
        const name = /^## (.*) \(/.exec(b)![1];
        const u = matching.find((o) => o.name === name && o.type === pick!.type);
        if (u && u.lines.length <= 5) expect({ name, note: /more matching line/.test(b) }).toEqual({ name, note: false });
      }
    },
    ENGINE_TIMEOUT,
  );

  it(
    'C-37 gem_level (review fix): a returned gem without that level is shown at its default level with a note; it is an error only when no returned gem has it',
    async () => {
      const text = await okTool({ mode: 'gem', query: 'Blood', gem_level: 20, max_results: 30 });
      const gems = blocks(text).map(parseGem);
      const pob = await pobQuery<Record<string, { has: boolean; default: number }>>('gem_level_defaults', { needle: 'blood', level: 20 });
      expect(gems.length).toBe(Object.keys(pob).length);
      const without = gems.filter((g) => !pob[g.name].has);
      expect(without.length).toBeGreaterThan(0);
      expect(gems.some((g) => pob[g.name].has)).toBe(true);
      for (const g of gems) {
        if (pob[g.name].has) {
          expect({ name: g.name, level: g.shownLevel, note: g.note }).toEqual({ name: g.name, level: 20, note: undefined });
        } else {
          expect({ name: g.name, level: g.shownLevel }).toEqual({ name: g.name, level: pob[g.name].default });
          expect(g.note).toMatch(/^gem_level 20 is outside this gem's levels/);
        }
      }

      const none = await tool({ mode: 'gem', query: without[0].name, gem_level: 20 });
      expect({ isError: none.isError, text: none.text }).toEqual({ isError: true, text: expect.stringContaining('gem_level 20') });
    },
    ENGINE_TIMEOUT,
  );

  it(
    "D-241: each stat set shows its base attack damage and crit chance from the level PoB's calculation reads (the granted effect's level overlaid by the stat set's), in the gem tooltip's wording",
    async () => {
      const gems = ['Blood Hunt', 'Herald of Blood', 'Ball Lightning'];
      let critLines = 0;
      for (const name of gems) {
        const gem = parseGem(blocks(await okTool({ mode: 'gem', query: name }))[0]);
        expect(gem.name).toBe(name);
        const expected = await pobQuery<Array<string[] | Record<string, never>>>('gem_stat_set_bases', { name, level: gem.shownLevel });
        const want = expected.map((l) => (Array.isArray(l) ? l : []));
        expect({ name, base: gem.statSets.map((st) => st.base) }).toEqual({ name, base: want });
        critLines += want.flat().filter((l) => l.startsWith('Critical Hit Chance')).length;
        if (name === 'Blood Hunt') {
          expect(gem.statSets[0]).toMatchObject({ label: 'Dash', base: ['Attack Damage: 243% of base'] });
        }
      }
      expect(critLines).toBeGreaterThan(0);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'D-240: mechanic kind keeps one kind of hit, and the header counts every kind; an unknown kind is an error',
    async () => {
      const query = 'Bleeding';
      const full = await lookupAction({ mode: 'mechanic', query, maxResults: 10000 });
      const all = full.results as LookupHit[];
      const count = (k: string) => all.filter((h) => h.kind === k).length;
      expect(full.total).toBe(all.length);
      expect(full.kinds).toEqual({ gem: count('gem'), unique: count('unique'), passive: count('passive'), mod: count('mod'), essence: count('essence'), base: count('base'), constant: count('constant') });
      expect(count('unique')).toBeGreaterThan(0);
      // WU-60: the essence hits are counted too; WU-53 (AC-K60): then the base hits; C-37d (WU-100): the constants, last.
      const header = `${all.length} hits: ${count('gem')} gem, ${count('unique')} unique, ${count('passive')} passive, ${count('mod')} mod, ${count('essence')} essence, ${count('base')} base, ${count('constant')} constant.`;

      const plain = await okTool({ mode: 'mechanic', query });
      expect(plain.split('\n')).toContain(header);

      const text = await okTool({ mode: 'mechanic', query, kind: 'unique', max_results: 30 });
      expect(text.split('\n')).toContain(header);
      const lines = hitLines(text);
      const uniques = all.filter((h) => h.kind === 'unique');
      expect(lines.length).toBe(Math.min(30, uniques.length));
      expect(lines).toEqual(uniques.slice(0, lines.length).map(renderHit));
      const filtered = await lookupAction({ mode: 'mechanic', query, kind: 'unique', maxResults: 10000 });
      expect(filtered.total).toBe(uniques.length);
      expect(filtered.kinds).toEqual(full.kinds);

      const bad = await tool({ mode: 'mechanic', query, kind: 'nonsense' });
      expect(bad.isError).toBe(true);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K4: mechanic "Crushing Blow" includes [passive] Crushing Impacts (Titan) with "Your Hits are Crushing Blows"; "Blood Loss" (30) has a Blood Hunt gem hit and an Atziri\'s Acuity unique hit; every hit is gem/unique/passive/mod (or, for Blood Loss, the Bladed Spear base) and its line contains the query',
    async () => {
      const crushing = hitLines(await okTool({ mode: 'mechanic', query: 'Crushing Blow' }));
      const impacts = crushing.filter((l) => l.startsWith('[passive] Crushing Impacts'));
      expect(impacts.length).toBeGreaterThan(0);
      expect(impacts.some((l) => l.includes('Titan') && l.endsWith(': Your Hits are Crushing Blows'))).toBe(true);

      const blood = hitLines(await okTool({ mode: 'mechanic', query: 'Blood Loss', max_results: 30 }));
      expect(blood.some((l) => l.startsWith('[gem] Blood Hunt'))).toBe(true);
      expect(blood.some((l) => l.startsWith("[unique] Atziri's Acuity"))).toBe(true);

      for (const [query, lines] of [
        ['Crushing Blow', crushing],
        ['Blood Loss', blood],
      ] as const) {
        const full = await lookupAction({ mode: 'mechanic', query, maxResults: 10000 });
        const hits = full.results as LookupHit[];
        expect(lines).toEqual(hits.slice(0, lines.length).map(renderHit));
        for (const hit of hits.slice(0, lines.length)) {
          // U-4 (PoB v0.26.0): the Bladed Spear base (Sword Spear before 1.0) gains the implicit "(15-20)% of Blood Loss on
          // enemies Leeched as Life on Killing Blow" (`pob:Data/Bases/spear.lua#"(15-20)% of Blood Loss on enemies Leeched"`), so
          // the 30 Blood Loss hits reach a base hit (the order puts base hits after the others).
          expect(query === 'Blood Loss' ? ['gem', 'unique', 'passive', 'mod', 'essence', 'base'] : ['gem', 'unique', 'passive', 'mod']).toContain(hit.kind);
          expect(hit.line.toLowerCase()).toContain(query.toLowerCase());
        }
      }
    },
    ENGINE_TIMEOUT,
  );

  /** Whether a full Lua list is in §2.2's order. */
  function expectOrdered(mode: 'gem' | 'unique' | 'mechanic', query: string, results: LookupGameDataResult['results']): void {
    // WU-60: essence hits last; WU-53 (AC-K60): base hits after them; C-37d (WU-100): constant hits after those.
    const rank: Record<string, number> = { gem: 1, unique: 2, passive: 3, mod: 4, essence: 5, base: 6, constant: 7 };
    const exact = (r: { name: string }) => r.name.toLowerCase() === query.toLowerCase();
    const idOf = (r: { kind: string; id: string }) => (r.kind === 'passive' ? Number(r.id) : r.id);
    for (let i = 1; i < results.length; i++) {
      const a = results[i - 1] as { kind: string; name: string; id: string };
      const b = results[i] as { kind: string; name: string; id: string };
      const key = (r: typeof a): Array<number | string> =>
        mode === 'mechanic' ? [rank[r.kind], r.name, idOf(r)] : [exact(r) ? 0 : 1, r.name, idOf(r)];
      const ka = key(a);
      const kb = key(b);
      let cmp = 0;
      for (let k = 0; k < ka.length && cmp === 0; k++) cmp = ka[k] < kb[k] ? -1 : ka[k] > kb[k] ? 1 : 0;
      // Mechanic hits of one source keep their line order (equal keys); names and ids never go backwards.
      expect({ i, a: ka, b: kb, ordered: cmp <= 0 }).toEqual({ i, a: ka, b: kb, ordered: true });
      if (mode !== 'mechanic') expect(cmp).toBe(-1);
    }
  }

  const MODE_QUERIES: Array<{ mode: 'gem' | 'unique' | 'mechanic'; args: Record<string, unknown>; action: Record<string, unknown> }> = [
    { mode: 'gem', args: { mode: 'gem', query: 'a' }, action: { mode: 'gem', query: 'a' } },
    { mode: 'unique', args: { mode: 'unique', query: 'a' }, action: { mode: 'unique', query: 'a' } },
    { mode: 'mechanic', args: { mode: 'mechanic', query: 'life' }, action: { mode: 'mechanic', query: 'life' } },
  ];

  for (const { mode, args, action } of MODE_QUERIES) {
    it(
      `AC-K5: ${mode} mode: max_results 50 gives at most 30 and the default at most 20, each the first N of the Lua action's full list, which is in §2.2's order`,
      async () => {
        const full = await lookupAction({ ...action, maxResults: 10000 });
        expect(full.total).toBe(full.results.length);
        expect(full.total).toBeGreaterThan(30);
        expectOrdered(mode, String(action.query), full.results);

        const shownOf = (text: string): string[] =>
          mode === 'mechanic' ? hitLines(text) : blocks(text).map((b) => (mode === 'gem' ? parseGem(b).name : parseUnique(b).name));
        const expectedOf = (n: number): string[] =>
          full.results.slice(0, n).map((r) => (mode === 'mechanic' ? renderHit(r as LookupHit) : (r as { name: string }).name));

        const capped = shownOf(await okTool({ ...args, max_results: 50 }));
        expect(capped.length).toBeLessThanOrEqual(30);
        expect(capped).toEqual(expectedOf(30));

        const byDefault = shownOf(await okTool(args));
        expect(byDefault.length).toBeLessThanOrEqual(20);
        expect(byDefault).toEqual(expectedOf(20));
      },
      ENGINE_TIMEOUT,
    );
  }

  it(
    'AC-K5: exact name matches come first: gem "Spark" lists Spark before names that sort ahead of it, and the tool shows the Lua order',
    async () => {
      const full = await lookupAction({ mode: 'gem', query: 'Spark', maxResults: 10000 });
      const names = full.results.map((r) => (r as { name: string }).name);
      expect(names[0]).toBe('Spark');
      // The exact match isn't first by name alone, so this exercises the exact-first rule.
      expect(names.slice(1).some((n) => n < 'Spark')).toBe(true);
      expectOrdered('gem', 'Spark', full.results);
      const shown = blocks(await okTool({ mode: 'gem', query: 'Spark' })).map((b) => parseGem(b).name);
      expect(shown).toEqual(names.slice(0, 20));
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K5: an unknown mode, gem mode without query, unique mode with neither query nor slot, and gem_level 999 are errors; query "zzzz" is not, and says nothing matched',
    async () => {
      for (const args of [
        { mode: 'nonsense', query: 'Blood Hunt' },
        { mode: 'gem' },
        { mode: 'unique' },
        { mode: 'gem', query: 'Blood Hunt', gem_level: 999 },
      ]) {
        const out = await tool(args);
        expect({ args, isError: out.isError }).toEqual({ args, isError: true });
      }
      for (const mode of ['gem', 'unique', 'mechanic']) {
        const text = await okTool({ mode, query: 'zzzz' });
        expect(text).toContain('Nothing matched "zzzz"');
      }
    },
    ENGINE_TIMEOUT,
  );

  /** PoB's gem names (gems with a granted effect), each with whether PoB makes it a support. */
  const gemCandidates = async (asKind?: string): Promise<Candidate[]> => {
    const gems = await pobQuery<Array<{ name: string; support: boolean }>>('gem_names');
    return gems.map((g) => ({ name: g.name, kind: asKind ?? (g.support ? 'support' : 'active') }));
  };

  /** PoB's unique names (`main.uniqueDB`), each with its item type. */
  const uniqueCandidates = async (itemType?: string): Promise<Candidate[]> => {
    const uniques = await pobQuery<Array<{ name: string; type: string }>>('unique_names');
    return uniques.filter((u) => !itemType || u.type === itemType).map((u) => ({ name: u.name, kind: 'unique', detail: u.type }));
  };

  it(
    "D-258: every gem block shows PoB's Tier; Blood Hunt is Tier 7",
    async () => {
      const text = await okTool({ mode: 'gem', query: 'Blood', max_results: 30 });
      const gems = blocks(text).map(parseGem);
      const pob = await pobQuery<Record<string, number[]>>('gem_tiers', { needle: 'blood' });
      expect(gems.length).toBe(Object.keys(pob).length);
      for (const g of gems) expect({ name: g.name, tier: g.tier }).toEqual({ name: g.name, tier: expect.any(Number) });
      for (const g of gems) expect(pob[g.name]).toContain(g.tier);
      // A support gem's block carries its tier too.
      const supports = gems.filter((g) => g.supports !== undefined);
      expect(supports.length).toBeGreaterThan(0);

      const hunt = parseGem(blocks(await okTool({ mode: 'gem', query: 'Blood Hunt' }))[0]);
      expect(hunt.name).toBe('Blood Hunt');
      expect(pob['Blood Hunt']).toEqual([7]);
      expect(hunt.tier).toBe(7);
      // The raw reply carries it as a number.
      const raw = await lookupAction({ mode: 'gem', query: 'Blood Hunt', maxResults: 1 });
      expect((raw.results[0] as { tier?: number }).tier).toBe(7);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'D-258, D-258a: gem mode with no match lists the 5 closest active gems, then the 3 closest supports under their own header; "Blod Hunt" puts Blood Hunt first, and "No Such Skill" and "Ruthlss" (closest to supports) still get 5 active names',
    async () => {
      expect(osa('Blod Hunt', 'Blood Hunt')).toBe(1);
      expect(osa('ab', 'ba')).toBe(1);
      const gems = await gemCandidates();
      const actives = gems.filter((g) => g.kind === 'active');
      const supports = gems.filter((g) => g.kind === 'support');
      // "Ruthlss" and "Rage Vrtx" sit closer to supports than to any active gem: one ranking across both
      // kinds would hold at most one active name (the review's case for D-258a).
      // (Until v0.25.0 the case was "Rage Vortx"; v0.26.0's Arcane Parry, at 7 edits, made it a second active name in its five.)
      for (const query of ['Ruthlss', 'Rage Vrtx']) {
        expect({ query, actives: closest(query, gems).filter((c) => c.kind === 'active').length <= 1 }).toEqual({ query, actives: true });
      }
      for (const query of ['Blod Hunt', 'No Such Skill', 'Ruthlss', 'Rage Vrtx']) {
        const wantActive = closest(query, actives, 5);
        const wantSupport = closest(query, supports, 3);
        expect(wantActive).toHaveLength(5);
        expect(wantSupport).toHaveLength(3);
        const text = await okTool({ mode: 'gem', query });
        // The existing message stays; the names follow it, active gems first.
        expect(text).toContain(`Nothing matched "${query}".`);
        expect({ query, groups: suggestionGroups(text) }).toEqual({
          query,
          groups: [
            { header: 'Closest active gem names (fewest edits from the query, then by name):', lines: wantActive.map((c) => `- ${c.name} (active)`) },
            { header: 'Closest support gem names (fewest edits from the query, then by name):', lines: wantSupport.map((c) => `- ${c.name} (support)`) },
          ],
        });
        const raw = await lookupAction({ mode: 'gem', query });
        expect(raw.total).toBe(0);
        expect(raw.suggestions?.map((x) => ({ name: x.name, kind: x.kind, distance: x.distance }))).toEqual(
          [...wantActive, ...wantSupport].map((c) => ({ name: c.name, kind: c.kind, distance: c.distance })),
        );
      }
      const blod = suggestionLines(await okTool({ mode: 'gem', query: 'Blod Hunt' }));
      expect(blod[0]).toBe('- Blood Hunt (active)');

      // A query that matches lists no closest names, and its reply has none.
      const hit = await okTool({ mode: 'gem', query: 'Blood Hunt' });
      expect(hit).not.toContain('Closest');
      expect((await lookupAction({ mode: 'gem', query: 'Blood Hunt' })).suggestions).toBeUndefined();
    },
    ENGINE_TIMEOUT,
  );

  it(
    "D-258: unique mode with no match lists the 5 closest unique names with their types, only of `slot` when given",
    async () => {
      const all = await uniqueCandidates();
      const query = "Atziri's Acuty";
      const want = closest(query, all);
      expect(want[0].name).toBe("Atziri's Acuity");
      const text = await okTool({ mode: 'unique', query });
      expect(text).toContain(`Nothing matched "${query}".`);
      expect(text).toContain('Closest unique names (fewest edits from the query, then by name):');
      expect(suggestionLines(text)).toEqual(want.map((c) => `- ${c.name} (${c.detail})`));

      const gloves = closest('No Such Glove', await uniqueCandidates('Gloves'));
      expect(gloves).toHaveLength(5);
      const glovesText = await okTool({ mode: 'unique', query: 'No Such Glove', slot: 'Gloves' });
      expect(glovesText).toContain('Closest unique names of item type Gloves (fewest edits from the query, then by name):');
      expect(suggestionLines(glovesText)).toEqual(gloves.map((c) => `- ${c.name} (Gloves)`));
    },
    ENGINE_TIMEOUT,
  );

  it(
    "D-258: mechanic mode with no match lists the 5 closest names of the gems, uniques, passives, mods, essences (WU-60) and bases (WU-53) it searches, or of `kind`",
    async () => {
      const passives = (
        await pobQuery<Array<{ name: string; ascendancy?: string }>>('passive_names')
      ).map((p): Candidate => ({ name: p.name, kind: 'passive', ...(p.ascendancy ? { detail: p.ascendancy } : {}) }));
      const mods = (
        await pobQuery<Array<{ name: string; table: string }>>('mod_names')
      ).map((m): Candidate => ({ name: m.name, kind: 'mod', detail: m.table }));
      const essences = (
        await pobQuery<string[]>('essence_names')
      ).map((name): Candidate => ({ name, kind: 'essence' }));
      // WU-53 (AC-K60): the bases of PoB's base lists that have an implicit line, labelled with their type.
      const bases = (
        await pobQuery<Array<{ name: string; type: string }>>('implicit_base_names')
      ).map((b): Candidate => ({ name: b.name, kind: 'base', detail: b.type }));
      expect(passives.length).toBeGreaterThan(0);
      expect(mods.length).toBeGreaterThan(0);
      expect(essences.length).toBeGreaterThan(0);
      expect(bases.length).toBeGreaterThan(0);
      // C-37d (WU-100): PoB's game, character and monster constants, labelled with their table.
      const constants = (
        await pobQuery<Array<{ name: string; table: string }>>('constant_names')
      ).map((c): Candidate => ({ name: c.name, kind: 'constant', detail: c.table }));
      expect(constants.length).toBeGreaterThan(0);
      const label = (c: Candidate) => `- ${c.name} (${[c.kind, c.detail].filter(Boolean).join(', ')})`;

      // "Crushing Impact" is no line's text, but it is one edit from the Titan notable's name.
      const query = 'Crushing Impact';
      const onlyPassives = closest(query, passives);
      expect(onlyPassives[0]).toMatchObject({ name: 'Crushing Impacts', detail: 'Titan', distance: 1 });
      const text = await okTool({ mode: 'mechanic', query, kind: 'passive' });
      expect(text).toContain(`Nothing matched "${query}", kind passive.`);
      expect(text).toContain('Closest passive names (fewest edits from the query, then by name):');
      expect(suggestionLines(text)).toEqual(onlyPassives.map(label));

      const every = closest('zzzz qqqq', [...(await gemCandidates('gem')), ...(await uniqueCandidates()), ...passives, ...mods, ...essences, ...bases, ...constants]);
      const all = await okTool({ mode: 'mechanic', query: 'zzzz qqqq' });
      expect(all).toContain('Closest gem, unique, passive, mod, essence, base and constant names (fewest edits from the query, then by name):');
      expect(suggestionLines(all)).toEqual(every.map(label));

      // WU-60: with kind essence, only essence names; a misspelt essence is one edit from its name.
      const misspelt = 'Esence of Haste';
      const onlyEssences = closest(misspelt, essences);
      expect(onlyEssences[0]).toMatchObject({ name: 'Essence of Haste', distance: 1 });
      const essenceText = await okTool({ mode: 'mechanic', query: misspelt, kind: 'essence' });
      expect(essenceText).toContain(`Nothing matched "${misspelt}", kind essence.`);
      expect(essenceText).toContain('Closest essence names (fewest edits from the query, then by name):');
      expect(suggestionLines(essenceText)).toEqual(onlyEssences.map(label));
    },
    ENGINE_TIMEOUT,
  );

  it(
    'D-258 (review): a query over 100 characters gets "Nothing matched" and a one-line note instead of closest names; a 5,000-character mechanic query returns quickly; 100 characters still get names',
    async () => {
      const long = 'q'.repeat(5000);
      const t0 = performance.now();
      const out = await tool({ mode: 'mechanic', query: long });
      const ms = performance.now() - t0;
      expect(out.isError).toBe(false);
      // Ranking 5,000 characters against every name took longer than the 30 s engine timeout before the cap.
      expect(ms).toBeLessThan(10_000);
      expect(out.text).toContain(`Nothing matched "${long}".`);
      expect(out.text).toContain('The query is 5000 characters long, over the 100 that closest names are listed for.');
      expect(out.text).not.toContain('Closest');
      const raw = await lookupAction({ mode: 'mechanic', query: long });
      expect({ suggestions: raw.suggestions, skipped: raw.suggestionsSkipped }).toEqual({
        suggestions: undefined,
        skipped: { queryLength: 5000, maxQueryLength: 100 },
      });

      // The boundary, in gem mode: 100 characters get names, 101 get the note.
      const at = await okTool({ mode: 'gem', query: 'z'.repeat(100) });
      expect(suggestionLines(at)).toHaveLength(8);
      expect(at).not.toContain('characters long');
      const over = await okTool({ mode: 'gem', query: 'z'.repeat(101) });
      expect(suggestionLines(over)).toEqual([]);
      expect(over).toContain('The query is 101 characters long, over the 100 that closest names are listed for.');
    },
    ENGINE_TIMEOUT,
  );

  // -------------------------------------------------------------------------------------------------
  // WU-60 (D-277, AC-K51): a mod hit's base types, and the essences as hits.

  /** The line under a mod hit that lists its base types (the format WU-60 sets). */
  const BASE_TYPES_PREFIX = '  Base types: ';

  /** The base types under the `[mod] <id> (<table> mods): …` hit, split at `; `; undefined without the hit or the line. */
  function baseTypesOf(text: string, table: string, id: string): string[] | undefined {
    const lines = text.split('\n');
    const i = lines.findIndex((l) => l.startsWith(`[mod] ${id} (${table} mods): `));
    if (i < 0 || !lines[i + 1]?.startsWith(BASE_TYPES_PREFIX)) return undefined;
    return lines[i + 1].slice(BASE_TYPES_PREFIX.length).split('; ');
  }

  /** One of PoB's base lists (`data.itemBaseLists`), as PoB's own items answer for one mod. */
  interface PobList {
    name: string;
    type: string;
    subType?: string;
    bases: string[];
    /** The bases whose item PoB gives the mod a non-zero spawn weight (within its affix table, below). */
    can: string[] | Record<string, never>;
    /** The bases with energy shield (`base.armour.EnergyShield`). */
    energyShield: string[] | Record<string, never>;
    /** The bases with Runic Ward (`base.armour.Ward`). */
    ward: string[] | Record<string, never>;
  }

  /**
   * PoB's own answer for one mod: every base of PoB's base lists made into a real item (`new("Item", …)`),
   * and whether `item:GetModSpawnWeight(mod) > 0`. `weighed`: PoB's item crafter weighs the mod at all,
   * which it does for the item's own affix table (`item.affixes`: Item, Flask, Charm, Jewel; only on those
   * items), the corrupted-enchant list (Corruption) and the desecrated list (Desecrated mods with a
   * desecrated tag), never for Exclusive or IncursionLimb. `byTags` counts the bases by weight alone, to
   * show where those rules matter.
   */
  const pobBaseLists = (table: string, id: string) =>
    pobQuery<{ text: string; lists: PobList[]; byTags: number; weighed: boolean }>('mod_base_lists', { table, id });

  /**
   * The base types §2.2's target (WU-60) lists, from PoB's lists: by item type, then by list name (byte
   * order); `<type> (all)` when every base of a type with several lists can roll it, else each list with a
   * base that can, with `(<n> of <m> bases: <names>)` when only some can; `none (…)` when no base can, or
   * the reason when PoB doesn't weigh the mod on a base at all.
   */
  function expectedBaseTypes(lists: PobList[], notRolled?: string): string[] {
    if (notRolled) return [`none (${notRolled})`];
    const byType = new Map<string, PobList[]>();
    for (const l of lists) byType.set(l.type, [...(byType.get(l.type) ?? []), l]);
    const out: string[] = [];
    for (const type of [...byType.keys()].sort(byteCmp)) {
      const ofType = byType.get(type)!.sort((a, b) => byteCmp(a.name, b.name));
      const can = ofType.reduce((n, l) => n + arr(l.can).length, 0);
      const total = ofType.reduce((n, l) => n + l.bases.length, 0);
      if (can > 0 && can === total && ofType.length > 1) {
        out.push(`${type} (all)`);
        continue;
      }
      for (const l of ofType) {
        const names = [...arr(l.can)].sort(byteCmp);
        if (names.length === 0) continue;
        out.push(names.length < l.bases.length ? `${l.name} (${names.length} of ${l.bases.length} bases: ${names.join(', ')})` : l.name);
      }
    }
    return out.length > 0 ? out : ['none (no base has a spawn weight for it)'];
  }

  it(
    'AC-K51: the mod hit for Arcane Surge on Crit (in Data/ModVeiled.lua) lists only gloves with energy shield and the subtype-less Gloves list, exactly the base types whose bases PoB gives it a non-zero spawn weight',
    async () => {
      const id = 'AbyssModGlovesKurgalSuffixArcaneSurgeOnCriticalHit';
      const pob = await pobBaseLists('Desecrated', id);
      expect(pob.text).toContain('Arcane Surge when you deal a Critical Hit');
      const text = await okTool({ mode: 'mechanic', query: pob.text, kind: 'mod', max_results: 30 });
      const listed = baseTypesOf(text, 'Desecrated', id);
      expect(listed).toEqual(expectedBaseTypes(pob.lists));

      // Only gloves with energy shield: each listed base type is one of PoB's Gloves lists whose subtype has
      // Energy Shield, every one of them is listed, and the armour, evasion and armour/evasion gloves are not. U-4 (PoB
      // v0.26.0): also the Gloves list with no subtype, Golden Bracers (`pob:Data/Bases/gloves.lua#"FourGlovesDemigod"`):
      // its tags carry no armour subtype, so the mod's first weighted tag on it is `gloves` (weight 1), as on the
      // energy shield gloves, and PoB's spawn weights roll it there.
      const byName = new Map(pob.lists.map((l) => [l.name, l]));
      const gloves = pob.lists.filter((l) => l.type === 'Gloves');
      const withEnergyShield = gloves.filter((l) => (l.subType ?? '').includes('Energy Shield')).map((l) => l.name);
      const noSubType = gloves.filter((l) => (l.subType ?? '') === '').map((l) => l.name);
      expect(withEnergyShield.length).toBeGreaterThan(0);
      expect(noSubType).toEqual(['Gloves']);
      expect(gloves.length).toBeGreaterThan(withEnergyShield.length + noSubType.length);
      expect([...listed!].sort(byteCmp)).toEqual([...withEnergyShield, ...noSubType].sort(byteCmp));
      for (const name of listed!) {
        const l = byName.get(name)!;
        expect({ name, type: l.type }).toEqual({ name, type: 'Gloves' });
        if (noSubType.includes(name)) continue;
        // Each base has energy shield, except PoB's Runeforged bases of these lists, whose defence is Runic Ward.
        const es = new Set(arr(l.energyShield));
        const ward = new Set(arr(l.ward));
        const other = l.bases.filter((b) => !es.has(b) && !(ward.has(b) && b.startsWith('Runeforged ')));
        expect({ name, other }).toEqual({ name, other: [] });
        expect(es.size).toBeGreaterThan(0);
      }

      // The reply carries the same as data.
      const raw = await lookupAction({ mode: 'mechanic', query: pob.text, kind: 'mod', maxResults: 30 });
      const hit = (raw.results as LookupHit[]).find((h) => h.id === `Desecrated/${id}`);
      expect(hit?.baseTypes?.map((b) => b.name)).toEqual(listed);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "AC-K51 (format): a mod hit's base types equal PoB's own items' spawn weights: whole item types collapse to '(all)', a partly covered list names its bases, an affix table's mod counts only on its items, and a mod no base can roll says none",
    async () => {
      const cases: Array<{ table: string; id: string; shows: RegExp }> = [
        // A life affix: whole item types, and single-list types by name.
        { table: 'Item', id: 'IncreasedLife3', shows: /^Body Armour \(all\)$/ },
        // A staff affix only some staves can roll (their `no_<element>_spell_mods` tags). U-4 (PoB v0.26.0): the spell
        // level moved from the suffix to the prefix; the suffix GlobalLightningSpellGemsLevelTwoHandWeapon1 weighs 0 on
        // every tag now (`pob:Data/ModItem.lua#"GlobalLightningSpellGemsLevelTwoHandWeapon1"`), so its prefix is the case.
        { table: 'Item', id: 'GlobalLightningSpellGemsLevelTwoHandWeaponPrefix1', shows: /^Staff \(\d+ of \d+ bases: / },
        // A jewel affix of two of the four jewel bases.
        { table: 'Jewel', id: 'JewelBleedingEffect', shows: /^Jewel \(2 of 4 bases: / },
        // A charm affix: only charms take their affixes from the Charm table.
        { table: 'Charm', id: 'FlaskChanceRechargeOnKill2', shows: /^Charm$/ },
        // A corruption on boots of every kind.
        { table: 'Corruption', id: 'CorruptionMovementVelocity1', shows: /^Boots \(all\)$/ },
        // A unique's mod (Exclusive): PoB never rolls it on a base.
        { table: 'Exclusive', id: 'UniqueMutatedVaalArcaneSurgeEffect', shows: /^none \(Exclusive mods aren't rolled on a base\)$/ },
        // A mod no base can roll.
        { table: 'Item', id: 'GlobalLightningSpellGemsLevel1', shows: /^none \(no base has a spawn weight for it\)$/ },
      ];
      for (const { table, id, shows } of cases) {
        const pob = await pobBaseLists(table, id);
        const text = await okTool({ mode: 'mechanic', query: pob.text, kind: 'mod', max_results: 30 });
        const listed = baseTypesOf(text, table, id);
        const notRolled = pob.weighed ? undefined : `${table} mods aren't rolled on a base`;
        expect({ table, id, listed }).toEqual({ table, id, listed: expectedBaseTypes(pob.lists, notRolled) });
        expect({ table, id, shows: listed!.some((b) => shows.test(b)) }).toEqual({ table, id, shows: true });
        if (table === 'Charm') {
          // By tags alone the charm mod would roll on other bases too; PoB's crafting offers it on charms only.
          const can = pob.lists.reduce((n, l) => n + arr(l.can).length, 0);
          expect(pob.byTags).toBeGreaterThan(can);
        }
      }
      // A rune's mod has no spawn weights: its hit has no base-types line.
      const runes = await lookupAction({ mode: 'mechanic', query: 'Arcane Surge', kind: 'mod', maxResults: 30 });
      const rune = (runes.results as LookupHit[]).find((h) => h.table === 'Runes');
      expect(rune).toBeDefined();
      expect(rune!.baseTypes).toBeUndefined();
      const runeText = (await okTool({ mode: 'mechanic', query: 'Arcane Surge', kind: 'mod', max_results: 30 })).split('\n');
      const at = runeText.indexOf(renderHit(rune!));
      expect(at).toBeGreaterThanOrEqual(0);
      expect(runeText[at + 1]?.startsWith(BASE_TYPES_PREFIX) ?? false).toBe(false);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "AC-K51: an essence query returns essence hits: \"Greater Essence of Haste\" lists each mod PoB's essence table grants with its item types and affix type; a query of one of its mod lines finds it; the header counts essence hits",
    async () => {
      const name = 'Greater Essence of Haste';
      const pob = await pobQuery<Array<{ id: string; types: string[]; lines: string[]; affix?: string }>>('essence_mods', { name });
      expect(pob.length).toBeGreaterThan(0);
      const mods = [...pob].sort((a, b) => byteCmp(a.id, b.id));
      const source = (m: (typeof pob)[number]) => `${name} (${[...m.types].sort(byteCmp).join(', ')}${m.affix ? `; ${m.affix}` : ''})`;
      const want = mods.flatMap((m) => m.lines.map((line) => `[essence] ${source(m)}: ${line}`));

      // By name: every line of every mod the essence grants.
      const text = await okTool({ mode: 'mechanic', query: name, kind: 'essence', max_results: 30 });
      expect(hitLines(text)).toEqual(want);

      // Without kind, the header counts them as essence hits.
      const full = await lookupAction({ mode: 'mechanic', query: name, maxResults: 10000 });
      const all = full.results as LookupHit[];
      expect(all.filter((h) => h.kind === 'essence').map(renderHit)).toEqual(want);
      expect(full.kinds?.essence).toBe(want.length);
      const k = full.kinds!;
      const plain = await okTool({ mode: 'mechanic', query: name });
      expect(plain.split('\n')).toContain(`${all.length} hits: ${k.gem} gem, ${k.unique} unique, ${k.passive} passive, ${k.mod} mod, ${k.essence} essence, ${k.base} base, ${k.constant} constant.`);

      // By mod text: the line of the mod it grants on the most item types finds an essence hit naming this essence.
      const widest = [...mods].sort((a, b) => b.types.length - a.types.length)[0];
      const line = widest.lines[0];
      const byText = hitLines(await okTool({ mode: 'mechanic', query: line, kind: 'essence', max_results: 30 }));
      expect(byText).toContain(`[essence] ${source(widest)}: ${line}`);
      for (const l of byText) {
        expect(l.startsWith('[essence] ')).toBe(true);
        expect(l.toLowerCase()).toContain(line.toLowerCase());
      }
    },
    ENGINE_TIMEOUT,
  );

  /** The line right after `line` in the tool's text; undefined when `line` isn't there. */
  function lineAfter(text: string, line: string): string | undefined {
    const lines = text.split('\n');
    const i = lines.indexOf(line);
    return i < 0 ? undefined : lines[i + 1];
  }

  it(
    "AC-K51 (literal, at the pin): weighted Exclusive mods aren't rolled on a base; IncreasedLife3's and JewelBleedingEffect's base-type lines; Greater Essence of Haste's hits; Essence of Delirium has no hits and isn't suggested for itself",
    async () => {
      // Exclusive mods whose tags give them weight on bases, which PoB still never rolls on a base.
      for (const [id, text] of [
        ['CorruptionUpgradeJewelLightningResist1', '+(15-20)% to Lightning Resistance'],
        ['LightningResistanceJewel', '+(12-15)% to Lightning Resistance'],
      ]) {
        expect((await pobBaseLists('Exclusive', id)).byTags).toBeGreaterThan(0);
        const out = await okTool({ mode: 'mechanic', query: text, kind: 'mod', max_results: 30 });
        expect({ id, line: lineAfter(out, `[mod] ${id} (Exclusive mods): ${text}`) }).toEqual({
          id,
          line: "  Base types: none (Exclusive mods aren't rolled on a base)",
        });
      }

      // A life affix on whole item types and single-list types; a jewel affix on two of the four jewels.
      const life = await okTool({ mode: 'mechanic', query: '+(30-39) to maximum Life', kind: 'mod', max_results: 30 });
      expect(lineAfter(life, '[mod] IncreasedLife3 (Item mods): +(30-39) to maximum Life')).toBe(
        '  Base types: Amulet; Belt; Body Armour (all); Boots (all); Gloves (all); Helmet (all); Ring; Shield (all)',
      );
      // U-4 (PoB v0.26.0): the jewel mod's range is (8-12)% (`pob:Data/ModJewel.lua#"JewelBleedingEffect"`); its weights are unchanged.
      const bleed = await okTool({ mode: 'mechanic', query: 'increased Magnitude of Bleeding you inflict', kind: 'mod', max_results: 30 });
      expect(lineAfter(bleed, '[mod] JewelBleedingEffect (Jewel mods): (8-12)% increased Magnitude of Bleeding you inflict')).toBe(
        '  Base types: Jewel (2 of 4 bases: Diamond, Ruby)',
      );

      // An essence's hits, written out. U-4 (PoB v0.26.0): PoB loads the trap tools (`pob:Modules/Data.lua#"traptool"`), so
      // the bow and crossbow essence also names their item type, TrapTool.
      expect(hitLines(await okTool({ mode: 'mechanic', query: 'Greater Essence of Haste', kind: 'essence' }))).toEqual([
        '[essence] Greater Essence of Haste (Bow, Crossbow, TrapTool; Suffix): (14-16)% increased Attack Speed',
        '[essence] Greater Essence of Haste (Dagger, Flail, One Hand Axe, One Hand Mace, One Hand Sword, Spear, Talisman, Two Hand Axe, Two Hand Mace, Two Hand Sword, Warstaff; Suffix): (23-25)% increased Attack Speed',
      ]);

      // Essence of Delirium's only mod is a passive grant with no text: no hits, and its name isn't suggested.
      const delirium = await okTool({ mode: 'mechanic', query: 'Essence of Delirium', kind: 'essence' });
      expect(delirium).toContain('Nothing matched "Essence of Delirium", kind essence.');
      expect(suggestionLines(delirium).length).toBeGreaterThan(0);
      expect(suggestionLines(delirium)).not.toContain('- Essence of Delirium (essence)');
    },
    ENGINE_TIMEOUT,
  );

  // -------------------------------------------------------------------------------------------------
  // WU-53 (D-299, AC-K58…AC-K65): amendment 3's lookup additions. Every expected value is recomputed
  // from PoB's data and functions (TestOps queries), never from the tool's output. The shared rule (a gem's granted
  // effects, the ones PoB makes active skills, and whether PoB applies a support, built with `calcs.createActiveSkill` as
  // CalcSetup does, after PoB's one support per gem family) is TestOps' (`pob-api/API/TestOps/Data.lua`).

  /** The ids of the gems named `name`, in the order gem mode returns them (by id), and whether each is a support. */
  async function gemsNamed(name: string): Promise<Array<{ id: string; support: boolean }>> {
    const got = await pobQuery<Array<{ id: string; support: boolean }> | Record<string, never>>('gems_named', { name });
    return Array.isArray(got) ? got : [];
  }

  /**
   * A name list as the spec prints it: one entry per gem, a name that several share printed once, where it
   * first appears, as `<name> ×<n>`; separated by `; `.
   */
  function nameListOf(names: string[]): string {
    const counts = new Map<string, number>();
    for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
    return [...counts].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join('; ');
  }

  /** The `## <name>` block of a gem-mode reply (the first one with that name). */
  function gemBlockOf(text: string, name: string): string {
    const block = blocks(text).find((b) => b.split('\n')[0] === `## ${name}`);
    if (!block) throw new Error(`no gem block for ${name}`);
    return block;
  }

  /** The line of a block that starts with `prefix`, without the prefix; undefined when absent. */
  function lineWith(block: string, prefix: string): string | undefined {
    const line = block.split('\n').find((l) => l.startsWith(prefix));
    return line === undefined ? undefined : line.slice(prefix.length);
  }

  /** The lines right under `header` that start with `prefix` (without it), up to the first that doesn't. */
  function listUnder(block: string, header: string, prefix: string): string[] | undefined {
    const lines = block.split('\n');
    const at = lines.indexOf(header);
    if (at < 0) return undefined;
    const out: string[] = [];
    for (const line of lines.slice(at + 1)) {
      if (!line.startsWith(prefix)) break;
      out.push(line.slice(prefix.length));
    }
    return out;
  }

  const GEMLING_HEADER = "At +20% Quality, with the Gemling Legionnaire's Advanced Thaumaturgy:";

  /** The every-gem sweep: the Lua action's gem results for a, e, i, o, u and y (maxResults 10000), by id. */
  let sweepCache: Map<string, LookupGem> | undefined;
  async function sweep(): Promise<Map<string, LookupGem>> {
    if (sweepCache) return sweepCache;
    const byId = new Map<string, LookupGem>();
    for (const q of ['a', 'e', 'i', 'o', 'u', 'y']) {
      const r = await lookupAction({ mode: 'gem', query: q, maxResults: 10000 });
      for (const g of r.results as LookupGem[]) byId.set(g.id, g);
    }
    // Together they return every gem with a granted effect.
    const ids = await pobQuery<string[]>('gem_ids');
    expect([...byId.keys()].sort(byteCmp)).toEqual([...ids].sort(byteCmp));
    sweepCache = byId;
    return byId;
  }

  it(
    "AC-K58 (Gemling quality): labelled Gemling lines for Hammer of the Gods, Blood Hunt and Snipe; Advanced Thaumaturgy is the only node granting them; the every-gem sweep equals PoB's altQualityStats described at value × 20 (312 gems); mechanic mode finds quality and Gemling lines",
    async () => {
      const hotg = gemBlockOf(await okTool({ mode: 'gem', query: 'Hammer of the Gods' }), 'Hammer of the Gods');
      // v0.26.0: the Gemling stat is 1% a quality point (2.5 at v0.25.0), so 20% at 20 quality, described "Skills have a …".
      expect(listUnder(hotg, GEMLING_HEADER, '  - ')).toEqual(['Skills have a 20% chance to not consume Glory']);
      expect(parseGem(hotg).quality).not.toContain('Skills have a 20% chance to not consume Glory');
      const blood = gemBlockOf(await okTool({ mode: 'gem', query: 'Blood Hunt' }), 'Blood Hunt');
      expect(listUnder(blood, GEMLING_HEADER, '  - ')).toEqual(['Enemies lose Life equal to +4% of Consumed Blood Loss']);
      const snipe = gemBlockOf(await okTool({ mode: 'gem', query: 'Snipe', max_results: 1 }), 'Snipe');
      // v0.26.0: Snipe's first Gemling stat is active_skill_damage_+%_final (active_skill_attack_speed_+%_final at v0.25.0), and
      // the timing line is worded "Skills have a …".
      expect(listUnder(snipe, GEMLING_HEADER, '  - ')).toEqual(['Deals 20% more damage', 'Skills have a 20% longer Perfect Timing window']);

      // The node whose line sets GemlingQuality: Advanced Thaumaturgy (Gemling Legionnaire) only.
      const nodes = await pobQuery<Array<{ id: number; name: string; asc?: string }>>('nodes_with_line', { line: 'Gem Quality grants Socketed Skills an additional effect' });
      expect(nodes).toEqual([{ id: 14429, name: 'Advanced Thaumaturgy', asc: 'Gemling Legionnaire' }]);

      // The every-gem sweep against PoB's own describer.
      const want = await pobQuery<Record<string, { lines: string[] | Record<string, never>; has: boolean; empty: string[] | Record<string, never> }>>('gemling_quality_lines');
      const gems = await sweep();
      let withGemling = 0;
      const emptyIn: string[] = [];
      for (const [id, gem] of gems) {
        const w = want[id];
        expect({ id, lines: gem.gemlingLines, has: gem.hasGemling }).toEqual({ id, lines: arr(w.lines), has: w.has });
        if (w.has) withGemling += 1;
        if (arr(w.empty).length > 0) emptyIn.push(gem.name);
      }
      // 257 -> 312 at PoB v0.26.0 (U-16): gems new in 1.0 with Gemling stats; the sweep above checks each against PoB's data.
      expect(withGemling).toBe(312);
      // PoB 0.24 describes Flash Grenade's Gemling stats (its gain-as-lightning and gain-as-cold lines), so it left this list.
      // PoB v0.26.0 (U-16): Detonate Living's Gemling stat is now an area stat its scope describes, and Siege Cascade has
      // none; Blade Vortex and Molten Forge are new in 1.0; Seismic Cry's, Shield Wall's, Tamed Companion's and Wolf Pack's
      // stats are unchanged but describe to no line, as v0.26.0's active_skill_gem_stat_descriptions no longer has
      // gem_stat_descriptions as its parent (`pob:Data/StatDescriptions/active_skill_gem_stat_descriptions.lua#"parent="stat_descriptions""`).
      expect(emptyIn.sort(byteCmp)).toEqual(['Blade Vortex', 'Fortifying Cry', 'Molten Forge', 'Seismic Cry', 'Shield Wall', 'Tamed Companion', 'Wolf Pack']);
      // A gem whose Gemling entries all describe to no line says so.
      const silent = [...gems.values()].find((g) => g.hasGemling && g.gemlingLines.length === 0);
      if (silent) {
        const text = await okTool({ mode: 'gem', query: silent.name, max_results: 30 });
        expect(listUnder(gemBlockOf(text, silent.name), GEMLING_HEADER, '  ')).toEqual(['(no described line)']);
      }
      // A gem without an entry has no header.
      expect(gemBlockOf(await okTool({ mode: 'gem', query: "Ailith's Chimes" }), "Ailith's Chimes")).not.toContain(GEMLING_HEADER);

      // Mechanic mode searches the quality and Gemling lines.
      expect(hitLines(await okTool({ mode: 'mechanic', query: 'not consume Glory', kind: 'gem', max_results: 30 }))).toContain(
        '[gem] Hammer of the Gods (Gemling quality): Skills have a 20% chance to not consume Glory',
      );
      expect(hitLines(await okTool({ mode: 'mechanic', query: 'metres to explosion radius', kind: 'gem', max_results: 30 }))).toContain(
        '[gem] Blood Hunt (quality): +0.4 metres to explosion radius',
      );
    },
    ENGINE_TIMEOUT,
  );

  it(
    "AC-K59 (\"usable by\"): Snipe's skill types and its meta gems; Fireball, Spark and Whirling Assault; the every-gem sweep equals PoB's support test of each meta gem's support effect; supports get neither line",
    async () => {
      const snipe = gemBlockOf(await okTool({ mode: 'gem', query: 'Snipe', max_results: 1 }), 'Snipe');
      expect(lineWith(snipe, 'Skill types: ')).toBe(
        // v0.26.0 adds Hit (1.0's name for the value Damage shares) to Snipe's types; U-2 names a shared value by its 1.0 name.
        'Area, Attack, Barrageable, Bow, Channel, Cold, Hit, MirageArcherCanUse, PerfectTiming, Projectile, ProjectilesFromUser, RangedAttack, SkillConsumesFreeze',
      );
      // PoB v0.26.0 renamed Mirage Archer Projected Mirage (the upgrade's U-3), and Animus Splinters no longer takes Snipe.
      expect(lineWith(snipe, 'Usable by: ')).toBe('Mirage Deadeye; Projected Mirage');
      const fireball = lineWith(gemBlockOf(await okTool({ mode: 'gem', query: 'Fireball' }), 'Fireball'), 'Usable by: ')!.split('; ');
      const spark = lineWith(gemBlockOf(await okTool({ mode: 'gem', query: 'Spark', max_results: 1 }), 'Spark'), 'Usable by: ')!.split('; ');
      expect(fireball).toContain('Fire Spell on Hit (trigger)');
      expect(fireball.some((m) => m.startsWith("Thundergod's Wrath"))).toBe(false);
      expect(spark).toContain("Thundergod's Wrath (trigger)");
      expect(spark.some((m) => m.startsWith('Fire Spell on Hit'))).toBe(false);
      for (const list of [fireball, spark]) {
        expect(list).toContain('Cast on Critical (trigger)');
        expect(list).toContain('Spell Totem');
      }
      // v0.26.0 adds two companion meta gems that can use it, Keeper of the Flame and the Summon Squire ascendancy skill.
      expect(lineWith(gemBlockOf(await okTool({ mode: 'gem', query: 'Whirling Assault' }), 'Whirling Assault'), 'Usable by: ')).toBe(
        'Animus Splinters; Hollow Form; Keeper of the Flame; Summon Squire',
      );

      // The every-gem sweep: PoB's own support test, each meta gem's support effect against the gem's active effects.
      const want = await pobQuery<{
        metas: number;
        oneSupportEach: boolean;
        gems: Record<string, { active: boolean; types: string[] | Record<string, never>; usable: string[] | Record<string, never>; extra: Array<string[] | false> | Record<string, never> }>;
      }>('meta_usable_by');
      // 29 -> 36 at PoB v0.26.0 (U-16): seven meta gems new in 1.0 (Dead Ringer, Demon Magus, Enduring Legacy, Ezomyte
      // Standard, Keeper of the Flame, Summon Squire, Weaver's Trap).
      expect({ metas: want.metas, oneSupportEach: want.oneSupportEach }).toEqual({ metas: 36, oneSupportEach: true });
      let noMeta: LookupGem | undefined;
      for (const [id, gem] of await sweep()) {
        const w = want.gems[id];
        if (w.active) {
          const usable = (gem.usableBy ?? []).map((m) => `${m.name}${m.trigger ? ' (trigger)' : ''}`);
          expect({ id, types: gem.skillTypes, usable }).toEqual({ id, types: arr(w.types), usable: arr(w.usable) });
          if (usable.length === 0 && !noMeta) noMeta = gem;
        } else {
          expect({ id, types: gem.skillTypes, usable: gem.usableBy }).toEqual({ id, types: undefined, usable: undefined });
        }
        const extra = arr(w.extra).map((t) => (t === false ? undefined : arr(t)));
        expect({ id, extra: gem.additional.map((a) => a.skillTypes) }).toEqual({ id, extra });
      }
      // A support's block has neither line; an active gem with no meta gem says so.
      const ailith = gemBlockOf(await okTool({ mode: 'gem', query: "Ailith's Chimes" }), "Ailith's Chimes");
      expect([lineWith(ailith, 'Skill types: '), lineWith(ailith, 'Usable by: ')]).toEqual([undefined, undefined]);
      expect(noMeta).toBeDefined();
      const lone = await okTool({ mode: 'gem', query: noMeta!.name, max_results: 30 });
      expect(blocks(lone).filter((b) => b.split('\n')[0] === `## ${noMeta!.name}`).some((b) => lineWith(b, 'Usable by: ') === '(no meta gem)')).toBe(true);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K60 (item-base implicits): kind base finds Absent Amulet\'s Cast on Critical variant and Solar Amulet\'s Spirit; for Spirit, Grants Skill and Resistance the base hits equal the lines of PoB\'s base lists; closest base names; the kind error and the header name base',
    async () => {
      expect(hitLines(await okTool({ mode: 'mechanic', query: 'Cast on Critical', kind: 'base', max_results: 30 }))).toContain(
        '[base] Absent Amulet (Amulet; variant Cast on Critical): Grants Skill: Level (1-20) Cast on Critical',
      );
      expect(hitLines(await okTool({ mode: 'mechanic', query: 'Spirit', kind: 'base', max_results: 30 }))).toContain(
        '[base] Solar Amulet (Amulet): +(10-15) to Spirit',
      );

      // PoB's base lists, each base name once, with its implicit lines (the variant tag removed).
      const bases = await pobQuery<Array<{ name: string; type: string; lines: Array<{ line: string; variants?: string[] }> }>>('base_implicit_lines');
      // 502 at v0.24.0: Runeforged Warden Bow is new. 503 at v0.25.0 (U-14): Golden Blade and the Runeforged Long and
      // Wrapped Quarterstaffs are new, and the three Shrine Sceptres, keyed by base-type id since (T-01), share one name
      // where v0.24.0 named them "Shrine Sceptre (Purity of Cold)" and so on. 643 at v0.26.0 (U-4): PoB now loads the trap
      // tools (`pob:Modules/Data.lua#"traptool"`), 22 names; 1.0's new weapon and body armour bases, and bases that gained
      // an implicit, add 132 names (43 swords, 27 body armours, 15 crossbows, 15 daggers, 11 staves, 10 maces, 6 bows,
      // 2 spears, a sceptre, a wand and Golden Bracers); 14 names leave: 9 renamed (Data/RenamedBases_1_0.lua: Armoured
      // Vest, Devout Garb, Mail Coat and their Runeforged copies, Pious Sceptre, Sword Spear, Spriggan Staff, each counted
      // under its new name among the 132) and 5 gone (Abyssal Cuirass and Assassin Garb with their Runeforged copies, Crone
      // Knife). 503 + 22 + 132 - 14 = 643.
      expect(bases.length).toBe(643);
      bases.sort((a, b) => byteCmp(a.name, b.name));
      for (const query of ['Spirit', 'Grants Skill', 'Resistance']) {
        const q = query.toLowerCase();
        const want: string[] = [];
        for (const b of bases) {
          const byName = b.name.toLowerCase().includes(q);
          for (const l of b.lines) {
            if (byName || l.line.toLowerCase().includes(q)) {
              const where = l.variants ? `${b.type}; variant ${l.variants[0]}` : b.type;
              want.push(`[base] ${b.name} (${where}): ${l.line}`);
            }
          }
        }
        expect(want.length).toBeGreaterThan(0);
        const full = await lookupAction({ mode: 'mechanic', query, maxResults: 100000 });
        const got = (full.results as LookupHit[]).filter((h) => h.kind === 'base').map(renderHit);
        expect({ query, got }).toEqual({ query, got: want });
        expect(full.kinds?.base).toBe(want.length);
        if (query === 'Spirit') {
          const k = full.kinds!;
          const all = full.results.length;
          expect((await okTool({ mode: 'mechanic', query })).split('\n')).toContain(
            `${all} hits: ${k.gem} gem, ${k.unique} unique, ${k.passive} passive, ${k.mod} mod, ${k.essence} essence, ${k.base} base, ${k.constant} constant.`,
          );
        }
      }

      const misspelt = await okTool({ mode: 'mechanic', query: 'Solar Amulett', kind: 'base' });
      expect(misspelt).toContain('Nothing matched "Solar Amulett", kind base.');
      expect(suggestionLines(misspelt)[0]).toBe('- Solar Amulet (base, Amulet)');
      const bad = await tool({ mode: 'mechanic', query: 'Spirit', kind: 'nonsense' });
      expect(bad.isError).toBe(true);
      expect(bad.text).toContain('base');
    },
    ENGINE_TIMEOUT,
  );

  /**
   * AC-K61's lines for one active gem (by id), from PoB's engine: each support X that PoB applies alone to
   * none of the gem's active effects, with each support Y such that, socketed as (Y, X) after PoB's
   * one-support-per-family rule, PoB's createActiveSkill applies both to one active effect. One line per X,
   * `<X>: after <Y names>`, the names as a name list.
   */
  async function unlocksOf(id: string): Promise<string[]> {
    const got = await pobQuery<Array<{ name: string; after: string[] }> | Record<string, never>>('support_unlocks', { id });
    return (Array.isArray(got) ? got : []).map((u) => `${u.name}: after ${nameListOf(u.after)}`);
  }

  const UNLOCKED = 'Unlocked by another support:';
  const SEVERAL = 'Several gems are returned';

  /** The `## <name>` blocks of a gem-mode reply, in order. */
  const blocksNamed = (text: string, name: string): string[] => blocks(text).filter((b) => b.split('\n')[0] === `## ${name}`);

  /** The lines under a block's `Unlocked by another support:` (its `- ` lines or `  (none)`); undefined without it. */
  function unlockLines(block: string): string[] | undefined {
    const lines = block.split('\n');
    const at = lines.indexOf(UNLOCKED);
    if (at < 0) return undefined;
    const out: string[] = [];
    for (const l of lines.slice(at + 1)) {
      if (!l.startsWith('- ') && l !== '  (none)') break;
      out.push(l);
    }
    return out;
  }

  /** The lines AC-K61 expects under the header, from `unlocksOf`. */
  const unlockWant = (want: string[]): string[] => (want.length > 0 ? want.map((l) => `- ${l}`) : ['  (none)']);

  it(
    "AC-K61 (type-granting unlocks): Whirling Assault lists Ailith's Chimes after Culmination II among 36 lines; Gas Grenade's Burst Nova isn't unlocked by its own family; Sniper's Mark has none; the lines equal PoB's createActiveSkill for eight gems, Mace Strike's three among them",
    async () => {
      const wa = gemBlockOf(await okTool({ mode: 'gem', query: 'Whirling Assault' }), 'Whirling Assault');
      const waLines = listUnder(wa, UNLOCKED, '- ')!;
      // PoB v0.26.0 adds Garukhan's Resolve, a gem that grants ComboStacking too.
      expect(waLines).toContain("Ailith's Chimes: after Combo Finisher I; Combo Finisher II; Culmination I; Culmination II; Garukhan's Resolve; Vruun's Inevitability");
      // 29 before D-384, which leaves the supports PoB marks legacy out of every gem's lists; 28 at v0.25.0. v0.26.0 (the
      // corpus's v0.25.0 reply against this one): Persistent Ground III and Remnant Potency III are legacy (PG-129) and
      // leave; Remnant Potency I and II stay as Remnant Potency and Remnant Resonance; six 1.0 supports join (Abundant
      // Remnants I and II, Ancestral Advantage, Glorious Carnage, Greatwolf's Bane, Lunar Bombardment), and four older ones
      // are now unlocked after the charge-granting supports (Charge Profusion I and II, Empowered Sparks I and II as Charged
      // and Polar Sparks): 28 - 2 + 6 + 4.
      expect(waLines).toHaveLength(36);
      // The example's facts, from PoB's data and engine.
      const facts = await pobQuery<{ types: string[]; req: string[]; adds: boolean; enablerAlone: boolean; supportAlone: boolean; pair: boolean }>(
        'support_unlock_facts',
        { gem: 'Whirling Assault', support: "Ailith's Chimes", enabler: 'Culmination II', skillType: 'ComboStacking' },
      ).then((r) => ({ types: r.types, req: r.req, adds: r.adds, c2: r.enablerAlone, ac: r.supportAlone, pair: r.pair }));
      // v0.26.0: Hit is new on Whirling Assault, and MeleeSingleTarget is named by its 1.0 name, Strike (U-2).
      expect(facts).toEqual({ types: ['Area', 'Attack', 'Hit', 'Melee', 'Strike'], req: ['ComboStacking'], adds: true, c2: true, ac: false, pair: true });

      // Family: on Gas Grenade, PoB's engine applies both Nova Projectiles and Burst Nova (v0.25.0's Nova Projectiles I
      // and II, renamed by PoB v0.26.0, U-3) when both reach it, but
      // PoB keeps one support per family, so the pair never forms.
      const nova = await pobQuery<{ alone: boolean; raw: boolean; kept: boolean; family: boolean }>('support_family_facts', { gem: 'Gas Grenade', first: 'Nova Projectiles', second: 'Burst Nova' });
      expect(nova).toEqual({ alone: false, raw: true, kept: false, family: true });
      const gg = listUnder(gemBlockOf(await okTool({ mode: 'gem', query: 'Gas Grenade' }), 'Gas Grenade'), UNLOCKED, '- ')!;
      expect(gg.find((l) => l.startsWith('Burst Nova: ') && l.includes('Nova Projectiles;'))).toBeUndefined();
      expect(gg.find((l) => l.startsWith('Burst Nova: ') && l.endsWith('Nova Projectiles'))).toBeUndefined();

      // A gem with no unlock says so: Sniper's Mark. (Herald of Ash, the example to v0.25.0, is an Attack and a Hit since
      // PoB v0.26.0, no longer Duration, and has 13 lines; the rule check below still covers it.)
      expect(unlockLines(gemBlockOf(await okTool({ mode: 'gem', query: "Sniper's Mark" }), "Sniper's Mark"))).toEqual(['  (none)']);

      // The rule check: each returned gem's lines equal PoB's engine. Mace Strike's three gems share its
      // name, so its exact name returns all three, each with its lines, and no several-gems line.
      for (const [name, extra, count] of [
        ['Whirling Assault', {}, 1],
        ['Snipe', { max_results: 1 }, 1],
        ['Fireball', {}, 1],
        ['Gas Grenade', {}, 1],
        ['Raise Zombie', {}, 1],
        ['Cast on Critical', {}, 1],
        ['Herald of Ash', {}, 1],
        ['Mace Strike', {}, 3],
      ] as const) {
        const text = await okTool({ mode: 'gem', query: name, ...extra });
        const named = blocksNamed(text, name);
        const ids = (await gemsNamed(name)).slice(0, count);
        expect({ name, blocks: named.length, ids: ids.length }).toEqual({ name, blocks: count, ids: count });
        if (count > 1) expect({ name, note: text.includes(SEVERAL) }).toEqual({ name, note: false });
        for (const [i, block] of named.entries()) {
          const want = unlockWant(await unlocksOf(ids[i].id));
          expect({ name, id: ids[i].id, got: unlockLines(block) }).toEqual({ name, id: ids[i].id, got: want });
        }
      }
    },
    ENGINE_TIMEOUT,
  );

  /** AC-K62's gems for one support gem (by id), from PoB's engine: the active gems it is applied to alone, and the total. */
  async function reachOf(id: string): Promise<{ yes: string[]; no: string[]; total: number }> {
    const r = await pobQuery<{ yes: string[] | Record<string, never>; no: string[] | Record<string, never>; total: number }>('support_reach', { id });
    return { yes: arr(r.yes), no: arr(r.no), total: r.total };
  }

  /** The `Can support` line AC-K62 expects for a support gem's reach. */
  function canSupportOf(want: { yes: string[]; no: string[]; total: number }): string {
    const head = `${want.yes.length} of ${want.total} active gems): `;
    if (want.yes.length * 2 > want.total) return `${head}all except ${nameListOf(want.no)}`;
    return head + (want.yes.length > 0 ? nameListOf(want.yes) : '(none)');
  }

  it(
    "AC-K62 (what a support can ride): Ailith's Chimes and Culmination II in the list form, Uhtred's Exodus in the complement form; five supports equal PoB's createActiveSkill; shared names print once with ×n; Unleash's support and spell both get their lists; several gems get the note instead",
    async () => {
      const line = async (name: string, extra: Record<string, unknown> = {}) =>
        lineWith(gemBlockOf(await okTool({ mode: 'gem', query: name, ...extra }), name), 'Can support (');
      expect(await line("Ailith's Chimes")).toBe('2 of 585 active gems): Mantra of Destruction; Tempest Bell');
      const culm = (await line('Culmination II'))!;
      expect(culm.startsWith('122 of 585 active gems): ')).toBe(true);
      expect(culm).not.toContain('all except');
      const culmNames = culm.slice('122 of 585 active gems): '.length).split('; ');
      expect(culmNames).toContain('Whirling Assault');
      // Gems that share a name print once, with ×n; the count still counts every gem.
      expect(culmNames).toContain('Mace Strike ×3');
      expect(culmNames).toContain('Spear Stab ×2');
      expect(culmNames).not.toContain('Mace Strike');
      expect(await line("Uhtred's Exodus")).toBe('584 of 585 active gems): all except Abyssal Apparition');

      for (const [name, extra] of [
        ["Ailith's Chimes", {}],
        ['Culmination II', {}],
        ["Uhtred's Exodus", {}],
        ["Paquate's Pact", {}],
        ['Living Lightning I', { max_results: 1 }],
      ] as const) {
        const [{ id }] = await gemsNamed(name);
        const want = await reachOf(id);
        // 402 at PoB v0.25.0 (U-14): three gems for uniques' own triggered skills (gem.uniqueTriggered: Earthbound's
        // Spark, Dusk Vigil's Ember Fusillade, Corpsewade's Decompose), each named as an existing gem. 585 at v0.26.0: 1.0's
        // new skill gems and ascendancy skills (Culmination II's reach goes from 93 to 122); each line below is
        // still checked against PoB's createActiveSkill, so the counts are PoB's.
        expect(want.total).toBe(585);
        expect({ name, got: await line(name, extra) }).toEqual({ name, got: canSupportOf(want) });
      }

      // Unleash is a spell and a support. Both are named as the query, so each gets its long list, as
      // though it were the only result, and the several-gems line is left out.
      const unleash = await okTool({ mode: 'gem', query: 'Unleash' });
      const unleashBlocks = blocksNamed(unleash, 'Unleash');
      const unleashGems = await gemsNamed('Unleash');
      expect(unleashGems.map((g) => g.support)).toEqual([false, true]);
      expect(blocks(unleash)).toHaveLength(2);
      expect(unleashBlocks).toHaveLength(2);
      expect(unleash).not.toContain(SEVERAL);
      const [spell, support] = unleashBlocks;
      expect(lineWith(support, 'Can support (')).toBe(canSupportOf(await reachOf(unleashGems[1].id)));
      expect(lineWith(spell, 'Can support (')).toBeUndefined();
      expect(unlockLines(spell)).toEqual(unlockWant(await unlocksOf(unleashGems[0].id)));
      expect(unlockLines(support)).toBeUndefined();

      // Several gems returned, not all named as the query: neither long list, and the note says how to get them.
      const several = await okTool({ mode: 'gem', query: 'Culmination' });
      expect(blocks(several).map((b) => b.split('\n')[0])).toEqual(['## Culmination I', '## Culmination II']);
      expect(several).not.toContain('Can support (');
      expect(several).not.toContain(UNLOCKED);
      const note = several.split('\n').find((l) => l.startsWith(SEVERAL));
      expect(note).toBeDefined();
      expect(note).toContain('exact name');
      expect(note).toContain('max_results 1');
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K63 (named phrase searches): gaps match the parts in order; "cannot … but" and "your … shatter" equal their filtered full lists; the five plain phrases each hit; a query of gaps alone is an error',
    async () => {
      for (const [query, first, re] of [
        ['cannot … but', 'cannot', /cannot.*but/i],
        ['your … shatter', 'shatter', /your.*shatter/i],
      ] as const) {
        const gap = await lookupAction({ mode: 'mechanic', query, maxResults: 100000 });
        const base = await lookupAction({ mode: 'mechanic', query: first, maxResults: 100000 });
        const want = (base.results as LookupHit[]).filter((h) => re.test(h.line)).map(renderHit);
        expect(want.length).toBeGreaterThan(0);
        expect({ query, got: (gap.results as LookupHit[]).map(renderHit) }).toEqual({ query, got: want });
        const count = (k: string) => (base.results as LookupHit[]).filter((h) => h.kind === k && re.test(h.line)).length;
        expect(gap.kinds).toEqual({ gem: count('gem'), unique: count('unique'), passive: count('passive'), mod: count('mod'), essence: count('essence'), base: count('base'), constant: count('constant') });
      }
      const dots = await lookupAction({ mode: 'mechanic', query: 'cannot ... but', maxResults: 100000 });
      const ellipsis = await lookupAction({ mode: 'mechanic', query: 'cannot … but', maxResults: 100000 });
      expect((dots.results as LookupHit[]).map(renderHit)).toEqual((ellipsis.results as LookupHit[]).map(renderHit));

      const cannot = (ellipsis.results as LookupHit[]).map(renderHit);
      expect(cannot.some((l) => l.startsWith('[gem] Combo Finisher I: ') && /cannot be used until enough Combo/.test(l))).toBe(true);
      expect(cannot).toContain("[unique] Lavianga's Spirits (Flask): This Flask cannot be Used but applies its Effect constantly");
      expect(hitLines(await okTool({ mode: 'mechanic', query: 'your … shatter', kind: 'unique', max_results: 30 }))).toContain(
        '[unique] Polcirkeln (Ring): Enemies Chilled by your Hits can be Shattered as though Frozen',
      );

      for (const phrase of ['also apply to', 'while already at maximum', 'per 100 maximum', 'for each type of', 'instead of you']) {
        const full = await lookupAction({ mode: 'mechanic', query: phrase, maxResults: 100000 });
        expect({ phrase, hits: full.results.length > 0 }).toEqual({ phrase, hits: true });
        for (const h of full.results as LookupHit[]) expect(h.line.toLowerCase()).toContain(phrase);
      }

      for (const query of ['…', '...', ' … ... ']) {
        const out = await tool({ mode: 'mechanic', query });
        expect({ query, isError: out.isError }).toEqual({ query, isError: true });
        expect(out.text).toContain('mechanic mode needs a query');
      }
    },
    ENGINE_TIMEOUT,
  );

  it(
    "AC-K64 (hit-making children): Bloodhound's Mark, Pounce, Living Lightning I, Artillery Ballista and Raise Zombie name theirs; Snipe and Projected Mirage have none; Charged Mark's and Voltaic Barrier's unnamed effects take their stat set's label; the every-gem sweep equals PoB's data by the rule (184 of 238 effects; 191 gems)",
    async () => {
      const children = async (name: string, extra: Record<string, unknown> = {}) =>
        listUnder(gemBlockOf(await okTool({ mode: 'gem', query: name, ...extra }), name), 'Hit-making children:', '')!.filter(
          (l) => l.startsWith('- ') || l === '  (none)',
        );
      expect(await children("Bloodhound's Mark")).toEqual(['- Blood Explosion (triggered)']);
      expect(await children('Pounce')).toEqual(['- Basic Attack (minion Wolf Companion)', '- Leap Slam (minion Wolf Companion)']);
      // PoB v0.26.0 renamed Living Lightning Living Lightning I (U-3) and split its triggered skill into an attack and a
      // spell, each granting a Living Bolt; the minion's Zap became a Basic Attack and the two bolts.
      expect(await children('Living Lightning I', { max_results: 1 })).toEqual([
        '- Living Bolt (Attack) (granted)',
        '- Living Bolt (Spell) (granted)',
        '- Basic Attack (minion Living Lightning)',
        '- Living Bolt (Attack) (minion Living Lightning)',
        '- Living Bolt (Spell) (minion Living Lightning)',
      ]);
      expect(await children('Artillery Ballista')).toEqual(['- Ballista Bolt (granted)']);
      expect(await children('Raise Zombie')).toEqual(['- Basic Attack (minion Raised Zombie)']);
      expect(await children('Snipe', { max_results: 1 })).toEqual(['  (none)']);
      expect(await children('Projected Mirage')).toEqual(['  (none)']);

      // Unnamed effects take their first stat set's label, as PoB's gem tooltip names them: Charged Mark's triggered
      // effect has no name. Voltaic Barrier's had none until v0.26.0, which names it Voltaic Beam (its stat set is still
      // Beam), so it now shows its name; Charged Mark's is the only unnamed hit-making first effect left at the pin.
      const unnamed = await pobQuery<Array<{ gem: string; name: string; label: string; line: string }>>('first_additional_effects', {
        gems: ['Charged Mark', 'Voltaic Barrier'],
      }).then((r) => r.map(({ name, label }) => ({ name, label })));
      expect(unnamed).toEqual([
        { name: '', label: 'Charged Mark' },
        { name: 'Voltaic Beam', label: 'Beam' },
      ]);
      for (const [gem, label] of [
        ['Charged Mark', 'Charged Mark'],
        ['Voltaic Barrier', 'Voltaic Beam'],
      ] as const) {
        const block = gemBlockOf(await okTool({ mode: 'gem', query: gem }), gem);
        expect({ gem, also: lineWith(block, 'Also grants: ') }).toEqual({ gem, also: label });
        expect({ gem, children: await children(gem) }).toEqual({ gem, children: [`- ${label} (triggered)`] });
      }

      const want = await pobQuery<{ other: number; hit: number; gems: Record<string, string[] | Record<string, never>> }>('hit_children');
      // 95 of 127 at PoB v0.25.0 (U-14): the new support Empowered Sparks II's triggered Empowered Sparks hits.
      // 184 of 238 at PoB v0.26.0 (U-16): Gems.lua's additional granted effects go 164 -> 281 (8 gone), most on gems new in
      // 1.0 (the traps, the standards, Impaling Blade I-III and the other new supports) and an attack twin of a spell's on
      // older supports (Mana Flare, Static Shocks, Living Lightning I and II, Fan The Flames I and II, Accelerated Growth and
      // the rest); 111 more are active, 89 more make hits.
      expect({ other: want.other, hit: want.hit }).toEqual({ other: 238, hit: 184 });
      let withChild = 0;
      for (const [id, gem] of await sweep()) {
        const got = gem.children.map((c) => `- ${c.name} (${c.kind === 'minion' ? `minion ${c.minion}` : c.kind})`);
        expect({ id, got }).toEqual({ id, got: arr(want.gems[id]) });
        if (got.length > 0) withChild += 1;
      }
      // 122 -> 191 at PoB v0.26.0 (U-16): the gems new in 1.0 with a hit-making granted effect, and the older supports
      // given an attack twin (above).
      expect(withChild).toBe(191);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "AC-K71 (D-379): gem mode finds a minion skill by name: \"Navira's Fracturing\" is one result (Kind: minion skill, cast by Navira's minion, summoned by \"Navira, the Last Mirage\", Commanded: yes, granted by node 10561 of Disciple of Varashta, its cooldown, skill types and stat sets); \"Gas Arrow\" lists the gem first, then the minion skill; \"Navira, the Last Mirage\" is still a gem",
    async () => {
      // PoB's own data for the expected lines: who casts the skill (gem -> minionList -> minion's skillList), whether a
      // stat set lists is_commandable_skill, the passives with the line "Grants Skill: <name>", the cooldown, types
      // and described stat sets at the skill's highest level.
      interface Want {
        id: string;
        castBy: string[];
        commanded: boolean;
        grantedBy: string[] | Record<string, never>;
        cooldown?: number;
        types: string[];
        sets: Array<{ header: string; lines: string[] | Record<string, never> }>;
      }

      const [fracturing] = await pobQuery<Want[]>('minion_skill', { name: "Navira's Fracturing" });
      // The spec's own facts, held against PoB's data.
      expect(fracturing.castBy).toEqual(['Cast by: Navira, the Last Mirage (summoned by Navira, the Last Mirage)']);
      expect(fracturing.commanded).toBe(true);
      expect(fracturing.grantedBy).toEqual(["Granted by: Navira's Fracturing (Disciple of Varashta, node 10561)"]);

      const raw = await lookupAction({ mode: 'gem', query: "Navira's Fracturing" });
      expect(raw.total).toBe(1);
      expect(raw.results.map((r) => [r.kind, (r as { id: string }).id])).toEqual([['minion-skill', fracturing.id]]);

      const text = await okTool({ mode: 'gem', query: "navira's fracturing" });
      expect(text).toContain('Found 1 match');
      const got = blocks(text);
      expect(got).toHaveLength(1);
      const lines = got[0].split('\n');
      expect(lines.slice(0, 5)).toEqual([
        "## Navira's Fracturing",
        'Kind: minion skill',
        'Cast by: Navira, the Last Mirage (summoned by Navira, the Last Mirage)',
        'Commanded: yes',
        "Granted by: Navira's Fracturing (Disciple of Varashta, node 10561)",
      ]);
      expect(lines).toContain(`Cooldown: ${fracturing.cooldown} s`);
      expect(lines).toContain(`Skill types: ${fracturing.types.join(', ')}`);
      for (const set of fracturing.sets) {
        const at = lines.indexOf(set.header);
        expect({ header: set.header, at: at >= 0 }).toEqual({ header: set.header, at: true });
        const listed = lines.slice(at + 1).filter((l) => l.startsWith('  - '));
        expect(listed.slice(0, arr(set.lines).length)).toEqual(arr(set.lines));
      }

      // Names a gem and a minion skill share: the gem first, then each minion skill (by id), with its casters.
      for (const name of ['Gas Arrow', 'Leap Slam']) {
        const want = await pobQuery<Want[]>('minion_skill', { name });
        expect(want.length).toBeGreaterThan(0);
        const gemIds = (await gemsNamed(name)).map((g) => g.id);
        const full = await lookupAction({ mode: 'gem', query: name, maxResults: 30 });
        const exact = full.results.filter((r) => r.name === name);
        expect({ name, order: exact.map((r) => [r.kind, (r as { id: string }).id]) }).toEqual({
          name,
          order: [...gemIds.map((id) => ['gem', id]), ...want.map((w) => ['minion-skill', w.id])],
        });
        // Every gem result comes before every minion skill.
        const kinds = full.results.map((r) => r.kind);
        expect(kinds.lastIndexOf('gem')).toBeLessThan(kinds.indexOf('minion-skill'));
        expect(full.total).toBe(full.results.length);
        const shown = blocks(await okTool({ mode: 'gem', query: name, max_results: 30 })).filter((b) => b.startsWith(`## ${name}\n`));
        expect(shown.map((b) => b.split('\n')[1].startsWith('Kind: minion skill'))).toEqual([...gemIds.map(() => false), ...want.map(() => true)]);
        for (const [i, w] of want.entries()) {
          const block = shown[gemIds.length + i].split('\n');
          expect({ name, castBy: block.filter((l) => l.startsWith('Cast by: ')) }).toEqual({ name, castBy: w.castBy });
          expect(block.includes('Commanded: yes')).toBe(w.commanded);
        }
        // Cut to max_results 1: the gem alone, and the total still counts the minion skills.
        const one = await lookupAction({ mode: 'gem', query: name, maxResults: 1 });
        expect(one.results.map((r) => r.kind)).toEqual(['gem']);
        expect(one.total).toBe(full.total);
      }

      // A tier-0 ascendancy gem is still a gem: "Navira, the Last Mirage", no minion skill of that name.
      const navira = await lookupAction({ mode: 'gem', query: 'Navira, the Last Mirage' });
      expect(navira.results.map((r) => r.kind)).toEqual(['gem']);
      expect((navira.results[0] as LookupGem).tier).toBe(0);
      const naviraText = gemBlockOf(await okTool({ mode: 'gem', query: 'Navira, the Last Mirage' }), 'Navira, the Last Mirage');
      expect(lineWith(naviraText, 'Kind: ')).toMatch(/^active\b/);
      expect(lineWith(naviraText, 'Tier: ')).toBe('0');
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K71 (D-379, the sweep): every minion child a gem result names under "Hit-making children" is found by its own name as a minion skill whose casters include that minion and that gem',
    async () => {
      const found = new Map<string, LookupMinionSkill[]>();
      let checked = 0;
      for (const gem of (await sweep()).values()) {
        for (const child of gem.children) {
          if (child.kind !== 'minion') continue;
          if (!found.has(child.name)) {
            const r = await lookupAction({ mode: 'gem', query: child.name, maxResults: 30 });
            found.set(child.name, r.results.filter((x) => x.kind === 'minion-skill' && x.name === child.name) as LookupMinionSkill[]);
          }
          const casters = found.get(child.name)!.flatMap((s) => s.castBy.map((c) => `${c.minion} / ${c.gem}`));
          expect({ child: child.name, by: `${child.minion} / ${gem.name}`, found: casters.includes(`${child.minion} / ${gem.name}`) }).toEqual({
            child: child.name,
            by: `${child.minion} / ${gem.name}`,
            found: true,
          });
          checked += 1;
        }
      }
      expect(checked).toBeGreaterThan(20);
      expect(found.size).toBeGreaterThan(10);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "AC-K65 (stat sets named): mechanic gem hits name the stat set's number (Blood Hunt's Explosion, Wing Blast's Shockwave, Bloodhound's Mark's Blood Explosion, and the unnamed effects of Charged Mark and Voltaic Barrier by their label); every stat-set hit for Explosion names a stat set whose lines hold it",
    async () => {
      const hits = async (query: string) => hitLines(await okTool({ mode: 'mechanic', query, kind: 'gem', max_results: 30 }));
      expect(await hits('Consumed Blood Loss')).toContain('[gem] Blood Hunt (stat set 2: Explosion): Enemies lose Life equal to 25% of Consumed Blood Loss');
      expect(await hits('originating from a Unique enemy')).toContain(
        '[gem] Wing Blast (stat set 2: Shockwave): 50% more damage with Hits for Shockwaves originating from a Unique enemy',
      );
      expect(await hits('Heavy Stun buildup caused by Blood Loss')).toContain(
        "[gem] Bloodhound's Mark / Blood Explosion (stat set 1: Blood Explosion): Gains up to 100% more damage and 100% more area of effect based on the percentage of target's Heavy Stun buildup caused by Blood Loss",
      );
      // An unnamed effect is named by its first stat set's label, as its `Also grants:` line names it; a named one
      // (Voltaic Barrier's Voltaic Beam, named since v0.26.0) by its name, its stat set by its label.
      const unnamed = await pobQuery<Array<{ gem: string; name: string; label: string; line: string }>>('first_additional_effects', {
        gems: ['Charged Mark', 'Voltaic Barrier'],
      }).then((r) => r.map(({ gem, name, label, line }) => ({ gem, name, label, line })));
      for (const u of unnamed) {
        expect(u.line).not.toBe('');
        const all = await lookupAction({ mode: 'mechanic', query: u.line, kind: 'gem', maxResults: 100000 });
        expect((all.results as LookupHit[]).map(renderHit)).toContain(`[gem] ${u.gem} / ${u.name || u.label} (stat set 1: ${u.label}): ${u.line}`);
      }

      const full = await lookupAction({ mode: 'mechanic', query: 'Explosion', kind: 'gem', maxResults: 100000 });
      const named = (full.results as LookupHit[])
        .map((h) => ({ h, m: /^(.*?)(?: \/ (.*))? \(stat set (\d+): (.*)\)$/.exec(h.source) }))
        .filter((x) => x.m !== null);
      expect(named.length).toBeGreaterThan(10);
      const checks = named.map(({ h, m }) => ({ id: h.id, gem: m![1], effect: m![2] ?? null, index: Number(m![3]), label: m![4], line: h.line }));
      const verdicts = await pobQuery<boolean[]>('stat_set_lines_hold', { checks });
      expect(checks.filter((_, i) => !verdicts[i])).toEqual([]);
    },
    ENGINE_TIMEOUT,
  );

  // -------------------------------------------------------------------------------------------------
  // AC-K87 (WU-139, amendment 14 §20, D-494; Appendix A): a mechanic-mode mod hit lists its tiers, each with its item
  // level and range, `T<n> (item level <l>): <range>`, T1 the best the base can roll (the game's numbering).

  /** The tier groups under the `[mod] <id> (<table> mods): …` hit: each `Tiers on …` header with its tier lines. */
  function tierGroupsOf(text: string, table: string, id: string): Array<{ head: string; tiers: string[] }> {
    const lines = text.split('\n');
    const at = lines.findIndex((l) => l.startsWith(`[mod] ${id} (${table} mods): `));
    expect({ id, found: at >= 0 }).toEqual({ id, found: true });
    const groups: Array<{ head: string; tiers: string[] }> = [];
    for (let i = at + 1; i < lines.length && lines[i].startsWith('  '); i++) {
      if (lines[i].startsWith('  Tiers on ')) groups.push({ head: lines[i], tiers: [] });
      else if (lines[i].startsWith('    ') && groups.length > 0) groups[groups.length - 1].tiers.push(lines[i]);
    }
    return groups;
  }

  /**
   * PoB's own tiers of the "+(a-b) to maximum Life" prefix (the IncreasedLife group of the Item mods) on one base of an
   * item type: a real item of the base (`new("Item", …)`), every mod of the family it gives a non-zero spawn weight
   * (`item:GetModSpawnWeight`), the highest item level first.
   */
  const lifeTiers = (itemType: string) =>
    pobQuery<Array<{ id: string; level: number; line: string }>>('life_tiers', { itemType });

  /** The expected tier lines: `    T<n> (item level <l>): <a>–<b>`, n counted from the highest item level. */
  const tierLines = (ladder: Array<{ level: number; line: string }>) =>
    ladder.map((t, i) => {
      const [, a, b] = /\((\d+)-(\d+)\)/.exec(t.line)!;
      return `    T${i + 1} (item level ${t.level}): ${a}–${b}`;
    });

  it(
    "AC-K87: a mod hit lists its tiers per group of bases, each tier's item level and range, T1 the best each base rolls (IncreasedLife8 on body armours and rings)",
    async () => {
      const body = await lifeTiers('Body Armour');
      const ring = await lifeTiers('Ring');
      // At the pin: 13 tiers on a body armour (T1 at item level 80), 8 on a ring (T1 at 54).
      expect({ body: body.length, bodyT1: body[0].level, ring: ring.length, ringT1: ring[0].level }).toEqual({ body: 13, bodyT1: 80, ring: 8, ringT1: 54 });

      // IncreasedLife8 rolls +(120-139) since v0.26.0 (+(100-119) at v0.25.0: 1.0 raised every maximum Life tier).
      const text = await okTool({ mode: 'mechanic', query: '+(120-139) to maximum Life', kind: 'mod', max_results: 30 });
      const groups = tierGroupsOf(text, 'Item', 'IncreasedLife8');
      const group = (bases: string) => {
        const g = groups.find((x) => x.head.startsWith(`  Tiers on ${bases} (this mod: `));
        expect({ bases, found: g !== undefined, heads: groups.map((x) => x.head) }).toEqual({ bases, found: true, heads: groups.map((x) => x.head) });
        return g!;
      };
      const mine = (ladder: Array<{ id: string }>) => ladder.findIndex((t) => t.id === 'IncreasedLife8') + 1;
      expect(group('Body Armour (all)')).toEqual({ head: `  Tiers on Body Armour (all) (this mod: T${mine(body)}):`, tiers: tierLines(body) });
      expect(group('Ring')).toEqual({ head: `  Tiers on Ring (this mod: T${mine(ring)}):`, tiers: tierLines(ring) });
      expect({ body: mine(body), ring: mine(ring) }).toEqual({ body: 6, ring: 1 });
      // Every group of the hit names its own tier, and every tier line its item level and range.
      for (const g of groups) {
        expect(g.head).toMatch(/^ {2}Tiers on .+ \(this mod: T\d+\):$/);
        g.tiers.forEach((t, i) => expect(t).toMatch(new RegExp(`^ {4}T${i + 1} \\(item level \\d+\\): \\d+–\\d+$`)));
      }
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K87: a family\'s tiers are written once per reply; a later hit of the family with the same bases says "as listed above"',
    async () => {
      const body = await lifeTiers('Body Armour');
      const text = await okTool({ mode: 'mechanic', query: 'to maximum Life', kind: 'mod', max_results: 30 });
      const hits = hitLines(text);
      const first = hits.findIndex((l) => l.startsWith('[mod] IncreasedLife1 (Item mods): '));
      const later = hits.findIndex((l) => l.startsWith('[mod] IncreasedLife13 (Item mods): '));
      expect(first).toBeGreaterThanOrEqual(0);
      expect(later).toBeGreaterThan(first);
      expect(tierGroupsOf(text, 'Item', 'IncreasedLife1').find((g) => g.head.startsWith('  Tiers on Body Armour (all) '))).toEqual({
        head: '  Tiers on Body Armour (all) (this mod: T13):',
        tiers: tierLines(body),
      });
      expect(tierGroupsOf(text, 'Item', 'IncreasedLife13')).toEqual([
        { head: '  Tiers on Body Armour (all) (this mod: T1): as listed above', tiers: [] },
      ]);
      // A mod no base rolls has no tiers.
      expect(tierGroupsOf(text, 'Exclusive', 'AmuletImplicitIncreasedLife1')).toEqual([]);
    },
    ENGINE_TIMEOUT,
  );

  // -------------------------------------------------------------------------------------------------
  // AC-K87 (WU-139, amendment 14 §20, D-494, PG-105): a generated unique's variants drop the skills only items grant,
  // named in `data/items/item-only-skills.json`, and (PG-128, the v0.26.0 upgrade's D-7) those of a template gem, whose
  // name holds a `{0}` placeholder; the rest are renumbered in the item text.

  it(
    'AC-K87 (PG-105): Prism of Belief lists no Coiling Bolts variant and keeps Spark, Herald of Ash and Arc; its item text, read by PoB, numbers every variant line afresh; Volatile Dead is absent from PoB\'s own list',
    async () => {
      expect(ITEM_ONLY).toEqual(['Coiling Bolts']);
      // PoB's own list at the pin, before the filter.
      const pob = await pobQuery<{ variants: string[]; selected: string; raw: string }>('unique_variants', { title: 'Prism of Belief' });
      for (const name of ['Coiling Bolts', 'Spark', 'Herald of Ash', 'Arc']) expect({ name, inPob: pob.variants.includes(name) }).toEqual({ name, inPob: true });
      // Volatile Dead's skill is marked as an item's (`pob:Data/Skills/act_int.lua#skills.VolatileDeadPlayer.fromItem`[:23094]), so PoB's generator never lists it.
      expect(pob.variants).not.toContain('Volatile Dead');

      const found = blocks(await okTool({ mode: 'unique', query: 'Prism of Belief' })).map(parseUnique);
      expect(found.map((u) => u.name)).toEqual(['Prism of Belief']);
      const raw = found[0].raw!;
      expect(raw).not.toContain('Coiling Bolts');
      // PG-128: PoB's list holds the template gem "Soul Crystal: {0}"; the lookup drops it as it drops an item-only skill.
      const templates = pob.variants.filter((name) => /\{\d+\}/.test(name));
      expect(templates).toEqual(['Soul Crystal: {0}']);
      expect(raw).not.toMatch(/\{\d+\}/);
      const dropped = [...ITEM_ONLY, ...templates];
      // PoB's text without those variants and the lines only they have, the rest renumbered.
      expect(byVariantNames(raw, [])).toEqual(byVariantNames(pob.raw, dropped));
      expect(raw.split('\n').length).toBe(pob.raw.split('\n').length - 2 * dropped.length);
      for (const name of ['Spark', 'Herald of Ash', 'Arc']) {
        expect({ name, variant: raw.split('\n').includes(`Variant: ${name}`) }).toEqual({ name, variant: true });
      }
      // PoB reads the text back: one variant fewer, each variant's line naming its own skill, the same selected variant.
      const back = await pobQuery<{ count: number; bad: string[]; lines: number; selected: string }>('skill_variant_lines', { text: raw }, 'item');
      expect(back).toEqual({ count: pob.variants.length - dropped.length, bad: [], lines: pob.variants.length - dropped.length, selected: pob.selected });
      expect(found[0].selected).toMatch(new RegExp(`\\(${pob.selected}\\)$`));
      // The selected variant's number in the reply is its number in the text.
      const selectedNumber = Number(/^(\d+)/.exec(found[0].selected!)![1]);
      expect(raw.split('\n').filter((l) => l.startsWith('Variant: '))[selectedNumber - 1]).toBe(`Variant: ${pob.selected}`);

      // A search for the skill finds the item that grants it, not the jewel; Spark's line names its renumbered variant.
      const coiling = blocks(await okTool({ mode: 'unique', query: 'Coiling Bolts' })).map(parseUnique);
      expect(coiling.map((u) => u.name)).toContain('Liminal Coil');
      expect(coiling.map((u) => u.name)).not.toContain('Prism of Belief');
      expect(hitLines(await okTool({ mode: 'mechanic', query: 'Level of all Coiling Bolts', kind: 'unique' }))).toEqual([]);
      const spark = blocks(await okTool({ mode: 'unique', query: 'Level of all Spark Skills' })).map(parseUnique);
      const sparkNumber = raw.split('\n').filter((l) => l.startsWith('Variant: ')).indexOf('Variant: Spark') + 1;
      expect(spark.find((u) => u.name === 'Prism of Belief')!.matched).toEqual([`+(1-3) to Level of all Spark Skills (variant ${sparkNumber}: Spark)`]);
      const droppedBefore = pob.variants.slice(0, pob.variants.indexOf('Spark')).filter((name) => dropped.includes(name)).length;
      expect(sparkNumber).toBe(pob.variants.indexOf('Spark') + 1 - droppedBefore);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "PG-128: PoB's own Prism of Belief lists the template gem \"Soul Crystal: {0}\", and PoB reads its line without a skill name (if this fails, PoB no longer lists a template gem: remove PG-128's filter, isTemplateName, from pob-api/API/Lookup.lua)",
    async () => {
      const pob = await pobQuery<{ variants: string[]; raw: string }>('unique_variants', { title: 'Prism of Belief' });
      const own = await pobQuery<{ bad: string[] }>('skill_variant_lines', { text: pob.raw }, 'item');
      expect({ listed: pob.variants.includes('Soul Crystal: {0}'), bad: own.bad }).toEqual({
        listed: true,
        bad: ['Soul Crystal: {0}: +(1-3) to Level of all Soul Crystal:  Skills'],
      });
    },
    ENGINE_TIMEOUT,
  );
});
