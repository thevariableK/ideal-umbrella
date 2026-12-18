/**
 * K2 (WU-32, C-38): `check_model_coverage`, in process and engine-required, on the golden build.
 *
 * The real server runs in process (`startSessionFixture`: real `Client`, router, handler, session, bridge
 * and luajit). Every expected status comes from PoB itself, never from the tool's earlier output:
 * - TestOps queries (`data.parse_mods`, test actions on, through `session.run`) call `modLib.parseMod` on a line or
 *   a joined line, and the test re-derives the status by §2.4's rules (`deriveStatus`) with the server's
 *   name scan;
 * - gem marks are recomputed by PoB's red-tooltip rule: a described line whose `lineMap` stat is in
 *   neither `statSet.statMap` nor `data.skillStatMap`;
 * - build mode is checked against single-source calls on the same item text (`BuildRaw()`), nodes and
 *   gems, which a Lua query enumerates.
 *
 * AC-K10…AC-K14 and AC-K46 (the name scan: `pobSourceNames` and the once-per-process `fs` spy) run here;
 * AC-K46's contract part is in `contract.test.ts`. The review fixes run here too: a partly parsed line
 * applies nothing, statuses follow PoB's own BuildModList and ProcessStats over every unique and node,
 * ranged item lines follow getRangedModList, build mode checks jewels in allocated tree sockets (D-242),
 * and names PoB builds by concatenation count as read (D-243). The read kind (AC-K14's last clause, AC-B3) is the
 * generic engine-kind check over the `check_model_coverage` samples in `engineKinds.test.ts`; the static
 * part below checks those samples exist.
 *
 * WU-54 (D-300, D-336): the flags beside the statuses. AC-K50 (`mapped but unread`, `stat not mapped`), AC-K53 and
 * AC-K55 each check a named example through the tool's text, then the whole set through the action against a Lua
 * query of PoB's own data (every gem, every support or meta gem). AC-K57 checks that no status or count moves and that
 * build mode reports the flags single-source calls give.
 *
 * M-34's follow-up F1 (HG-12, granted 2026-12-17): AC-K54's `level from support` and AC-K56's `support colour tie`
 * flags are retired, PoB having fixed what they warned of (PG-2, PG-1). Their cases now check that the flags are gone
 * and that PoB behaves as the game does: a support's granted skill at the supported skill's level, and every tied
 * colour's condition set. An item's modifier-magnitude line ("50% increased Effect of Prefixes"), which PoB applies to
 * the item's own lines, is fully parsed with a note.
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { testOp } from '../helpers/testOps';
import { startSessionFixture, type SessionFixture } from '../helpers/engineSession';
import { TOOL_META } from '../../src/server/toolMeta';
import { resolvePobSrc } from '../../src/engine/pobPath';
import { concatTemplates, forgetPobSourceNames, pobSourceNames, pobSourceScan, type PobSourceScan } from '../../src/engine/pobSourceNames';
import { remainderText } from '../../src/handlers/coverageHandlers';

const ENGINE_TIMEOUT = 240_000;
const FIXTURES = path.resolve(__dirname, '..', 'fixtures');
const AMULET = fs.readFileSync(path.join(FIXTURES, 'items', 'coverage-amulet.txt'), 'utf8');
/** A jewel in the game's advanced copy (Ctrl+Alt+C): a prefix, and PoB's jewel suffix "of Delirium"
 * (`pob:Data/ModJewel.lua#CraftedJewelPrefixEffect`, "(40-60)% increased Effect of Prefixes"). */
const PREFIX_EFFECT_JEWEL = fs.readFileSync(path.join(FIXTURES, 'items', 'prefix-effect-jewel.txt'), 'utf8');
const POB_SRC = resolvePobSrc(process.env);

const UNMODELLED = 'possibly unmodelled; check config';

/** One listed entry of the tool's text. */
interface Entry {
  source: string;
  status: string;
  line: string;
  joinedWith: string[];
  remainder?: string;
  unread?: string[];
  stat?: string;
  note?: string;
}

interface Coverage {
  /** `Counts over N lines …: <n> <status>, …` */
  total: number;
  counts: Record<string, number>;
  entries: Entry[];
}

/** Parse the tool's text: the counts line, then `## <source>` groups of `[<status>] <line>` entries. */
function parseCoverage(text: string): Coverage {
  const lines = text.split('\n');
  const countLine = lines.find((l) => l.startsWith('Counts over '));
  if (!countLine) throw new Error(`no counts line:\n${text.slice(0, 1000)}`);
  const m = /^Counts over (\d+) lines? \(a joined line counts once\): (.*)\.$/.exec(countLine);
  if (!m) throw new Error(`bad counts line: ${countLine}`);
  const counts: Record<string, number> = {};
  if (m[2] !== 'none') {
    for (const part of m[2].split(', ')) {
      const c = /^(\d+) (.+)$/.exec(part);
      if (!c) throw new Error(`bad count: ${part}`);
      counts[c[2]] = Number(c[1]);
    }
  }
  const entries: Entry[] = [];
  let source: string | undefined;
  let current: Entry | undefined;
  for (const line of lines) {
    let e: RegExpExecArray | null;
    if (line.startsWith('## ')) {
      source = line.slice(3);
      current = undefined;
    } else if (source && (e = /^\[([^\]]+)\] (.*)$/.exec(line))) {
      current = { source, status: e[1], line: e[2], joinedWith: [] };
      entries.push(current);
    } else if (current && (e = /^ {2}joined with: (.*)$/.exec(line))) {
      current.joinedWith.push(e[1]);
    } else if (current && (e = /^ {2}remainder: (.*)$/.exec(line))) {
      current.remainder = e[1];
    } else if (current && (e = /^ {2}unread mods: (.*)$/.exec(line))) {
      current.unread = e[1].split(', ');
    } else if (current && (e = /^ {2}stat: (.*)$/.exec(line))) {
      current.stat = e[1];
    } else if (current && (e = /^ {2}note: (.*)$/.exec(line))) {
      current.note = e[1];
    } else if (line.trim() === '') {
      current = undefined;
    }
  }
  return { total: Number(m[1]), counts, entries };
}

/** `modLib.parseMod`'s result, as TestOps' `data.parse_mods` returns it. */
interface Parse {
  hasList: boolean;
  n: number;
  extra?: string;
  names: string[];
}

/** Whether `name` from `pos` fits the template parts from `k`; a `*` part is empty or a scanned name. */
function fits(scan: PobSourceScan, name: string, parts: string[], k = 0, pos = 0): boolean {
  if (k === parts.length) return pos === name.length;
  if (parts[k] === '*') {
    for (let end = pos; end <= name.length; end++) {
      const run = name.slice(pos, end);
      if ((run === '' || scan.names.has(run)) && fits(scan, name, parts, k + 1, end)) return true;
    }
    return false;
  }
  return name.startsWith(parts[k], pos) && fits(scan, name, parts, k + 1, pos + parts[k].length);
}

/**
 * Whether a mod name is read by name (§2.4 and D-243): in the scan; a compound "Condition:X" whose parts
 * are; equal to, or ending with, a template literal of 6+ characters that starts with a capital; or fitting
 * a template.
 */
function readByName(scan: PobSourceScan, name: string): boolean {
  if (scan.names.has(name)) return true;
  if (name.includes(':')) return name.split(':').filter(Boolean).every((p) => readByName(scan, p));
  const literals = scan.templates.flatMap((t) => t.split('*')).filter((l) => l.length >= 6 && /^[A-Z]/.test(l));
  if (literals.some((l) => name.endsWith(l))) return true;
  return scan.templates.some((t) => fits(scan, name, t.split(/(\*)/).filter((x) => x !== '')));
}

/** §2.4's status rules, applied to PoB's parse (an empty list with a remainder applies nothing: unparsed). */
function deriveStatus(p: Parse, scan: PobSourceScan): string {
  if (!p.hasList) return 'unparsed';
  if (p.n === 0) return p.extra !== undefined ? 'unparsed' : 'parsed to nothing';
  if (p.extra !== undefined) return 'partly parsed';
  return p.names.every((name) => readByName(scan, name)) ? 'fully parsed' : 'possibly unread';
}

/** What PoB does with a line: applies a non-empty mod list, applies an empty one, or drops it. */
type Applied = 'applied' | 'nothing' | 'dropped';
const STATUS_APPLIED: Record<string, Applied> = {
  'fully parsed': 'applied',
  'possibly unread': 'applied',
  'parsed to nothing': 'nothing',
  'partly parsed': 'dropped',
  unparsed: 'dropped',
};

const arr = <T>(v: T[] | Record<string, never> | undefined): T[] => (Array.isArray(v) ? v : []);

describe('K2: check_model_coverage is a read tool with ok samples (static, AC-K14, AC-B3)', () => {
  it('AC-K14: TOOL_META says read/core, and tool-calls.json has the item_text and build ok samples and the two error samples', () => {
    expect(TOOL_META.check_model_coverage).toEqual({ engine: 'read', group: 'core' });
    const samples = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'tool-calls.json'), 'utf8')) as Array<{
      tool: string;
      args: Record<string, unknown>;
      expect: string;
      stateChange?: boolean;
    }>;
    const mine = samples.filter((s) => s.tool === 'check_model_coverage');
    expect(mine.filter((s) => s.expect === 'ok').map((s) => s.args)).toEqual([{ item_text: '$RUBY_RING_TEXT' }, { build: true }]);
    for (const s of mine) expect(s.stateChange).toBeUndefined();
    expect(mine.filter((s) => s.expect === 'error').map((s) => s.args)).toEqual([{}, { build: true, gems: ['Heft'] }]);
  });
});

describe('D-243: concatenation templates of the name scan (static)', () => {
  it('D-243: concatTemplates keeps each `..` chain as its literals and `*` for other operands, skipping comments and literals no mod name could hold', () => {
    const lua = [
      'local a = source.name .. "ConvertTo" .. target.name',
      'local b = calc(skillModList, cfg, val.type.."CostEfficiency", "CostEfficiency")',
      'if flag(cfg, damageType.."Can"..ailmentType) or flag(cfg, "Can"..ailmentType) then end',
      'local c = ("Multiplier:") .. name',
      'local d = f "Called" .. x',
      'local e = prefix .. " text with spaces"',
      '-- local commented = x .. "InAComment"',
      '--[[ local block = y .. "InABlock" ]]',
      'local s = [[NotCode ' + '..' + ' "Quoted"]]',
      'local t = x .. [[LongName]]',
      'local v = select("#", ...) .. "Varargs"',
    ].join('\n');
    expect(concatTemplates(lua).sort()).toEqual(
      ['*ConvertTo*', '*CostEfficiency', '*Can*', 'Can*', 'Multiplier:*', '*LongName', '*Varargs'].sort(),
    );
  });
});

engineDescribe('K2: check_model_coverage on the golden build (WU-32, C-38)', () => {
  let f: SessionFixture;
  let scan: PobSourceScan;

  /** A TestOps query of PoB's own data and state. */
  async function query<T>(op: 'data' | 'tree' | 'build' | 'item' | 'skills', name: string, args: Record<string, unknown> = {}): Promise<T> {
    const { value } = await f.session.run({ tool: 'test:coverage-query', kind: 'read' }, async (ctx) => testOp<T>(ctx.client, op, name, args));
    return value;
  }

  async function parses(lines: string[]): Promise<Parse[]> {
    const out = await query<Array<Parse & { names: string[] | Record<string, never> }>>('data', 'parse_mods', { lines });
    return arr(out).map((p) => ({ ...p, names: arr(p.names) }));
  }

  async function okTool(args: Record<string, unknown>): Promise<string> {
    const out = await f.call('check_model_coverage', args);
    expect({ args, isError: out.isError, text: out.isError ? out.text : '' }).toEqual({ args, isError: false, text: '' });
    return out.text;
  }

  beforeAll(async () => {
    f = await startSessionFixture({ testActions: true });
    const load = await f.call('lua_load_build', { build_name: 'grenadator.xml' });
    expect(load.isError).toBe(false);
    scan = await pobSourceScan(POB_SRC);
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    await f?.close();
  });

  // -------------------------------------------------------------------------------------------------
  // AC-K46: the name scan

  it('AC-K46: pobSourceNames(<PoB src>) contains Life and lacks CharmsUseNoCharges, which only Modules/ModParser.lua names; a second call returns the same Set', async () => {
    const names = await pobSourceNames(POB_SRC);
    expect(names.has('Life')).toBe(true);
    expect(names.has('CharmsUseNoCharges')).toBe(false);
    // The exclusion is what hides it: ModParser.lua does name it.
    expect(fs.readFileSync(path.join(POB_SRC, 'Modules', 'ModParser.lua'), 'utf8')).toContain('CharmsUseNoCharges');
    // Independently: every identifier of one scanned file is in the set (code, strings and comments alike).
    const calcPerform = fs.readFileSync(path.join(POB_SRC, 'Modules', 'CalcPerform.lua'), 'utf8');
    const missing = [...new Set(calcPerform.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [])].filter((n) => !names.has(n));
    expect(missing).toEqual([]);
    expect(await pobSourceNames(POB_SRC)).toBe(names);
  });

  it(
    'AC-K46: two check_model_coverage calls in one server list each of Modules/ and Classes/ at most once (fs spy, from a cold scan)',
    async () => {
      forgetPobSourceNames();
      const readdir = jest.spyOn(fs.promises, 'readdir');
      try {
        await okTool({ item_text: AMULET });
        await okTool({ gems: ['Heft'] });
        const listed = readdir.mock.calls.map((c) => path.resolve(String(c[0])));
        const count = (dir: string) => listed.filter((p) => p === path.resolve(POB_SRC, dir)).length;
        // A cold scan lists each exactly once; the second call reuses it.
        expect({ Modules: count('Modules'), Classes: count('Classes') }).toEqual({ Modules: 1, Classes: 1 });
      } finally {
        readdir.mockRestore();
      }
      scan = await pobSourceScan(POB_SRC);
    },
    ENGINE_TIMEOUT,
  );

  // -------------------------------------------------------------------------------------------------
  // AC-K10: item statuses

  it(
    'AC-K10: the coverage amulet reports the table\'s five statuses, each equal to the status re-derived from modLib.parseMod(line)',
    async () => {
      const text = await okTool({ item_text: AMULET });
      const cov = parseCoverage(text);
      const expected: Record<string, string> = {
        '+30 to maximum Life': 'fully parsed',
        '+5 to any Attribute': 'parsed to nothing',
        'Charms use no Charges': 'possibly unread',
        '10% of Physical damage dealt by your Hits causes Blood Loss': 'partly parsed',
        'Your Hits are Crushing Blows': 'unparsed',
      };
      const lines = Object.keys(expected);
      expect(cov.entries.map((e) => e.line)).toEqual(lines);
      expect(cov.entries.every((e) => e.source === 'Item')).toBe(true);
      const pob = await parses(lines);
      lines.forEach((line, i) => {
        const entry = cov.entries[i];
        expect({ line, status: entry.status }).toEqual({ line, status: expected[line] });
        expect({ line, status: entry.status }).toEqual({ line, status: deriveStatus(pob[i], scan) });
      });
      // The partly parsed line shows the parser's remainder (its padding dropped).
      const partial = cov.entries[3];
      expect(pob[3].extra).toBeDefined();
      expect(partial.remainder).toBe(remainderText(pob[3].extra!));
      expect(partial.remainder).toBe('dealt by your Hits causes Blood Loss');
      // The possibly unread line names the mod the scan lacks.
      expect(cov.entries[2].unread).toEqual(['CharmsUseNoCharges']);
      expect(cov.total).toBe(5);
      expect(cov.counts).toEqual({
        'fully parsed': 1,
        'partly parsed': 1,
        unparsed: 1,
        'parsed to nothing': 1,
        'possibly unread': 1,
      });
    },
    ENGINE_TIMEOUT,
  );

  // -------------------------------------------------------------------------------------------------
  // AC-K11: item join

  it(
    'AC-K11: Waveshaper\'s BuildRaw() text joins "…Mana Regeneration Rate also" with "apply to Energy Shield Recharge Rate" in one entry that isn\'t unparsed',
    async () => {
      const raw = await query<string>('data', 'unique_raw', { title: 'Waveshaper' });
      expect(raw).toContain('apply to Energy Shield Recharge Rate');
      const cov = parseCoverage(await okTool({ item_text: raw }));
      const first = 'Increases and Reductions to Mana Regeneration Rate also';
      const second = 'apply to Energy Shield Recharge Rate';
      const joined = cov.entries.filter((e) => e.line === first);
      expect(joined).toHaveLength(1);
      expect(joined[0].joinedWith).toEqual([second]);
      expect(joined[0].status).not.toBe('unparsed');
      // Neither line appears alone.
      expect(cov.entries.filter((e) => e.line === second || e.joinedWith.length === 0 && e.line === first)).toEqual([]);
      // PoB parses the first line alone as a failure, and the join as the reported status.
      const [alone, both] = await parses([first, `${first} ${second}`]);
      expect(!alone.hasList || alone.extra !== undefined).toBe(true);
      expect(joined[0].status).toBe(deriveStatus(both, scan));
    },
    ENGINE_TIMEOUT,
  );

  // -------------------------------------------------------------------------------------------------
  // AC-K12: passives

  it(
    'AC-K12: Crushing Impacts: "Your Hits are Crushing Blows" is unparsed and "25% more Damage against Heavy Stunned Enemies" fully parsed',
    async () => {
      const cov = parseCoverage(await okTool({ nodes: ['Crushing Impacts'] }));
      const ids = await query<number[]>('tree', 'node_ids_named', { name: 'Crushing Impacts' });
      expect(arr(ids)).toHaveLength(1);
      const source = `Node ${arr(ids)[0]} Crushing Impacts`;
      const byLine = Object.fromEntries(cov.entries.map((e) => [e.line, e]));
      expect(byLine['Your Hits are Crushing Blows']).toMatchObject({ source, status: 'unparsed' });
      expect(byLine['25% more Damage against Heavy Stunned Enemies']).toMatchObject({ source, status: 'fully parsed' });
      const pob = await parses(['Your Hits are Crushing Blows', '25% more Damage against Heavy Stunned Enemies']);
      expect(deriveStatus(pob[0], scan)).toBe('unparsed');
      expect(deriveStatus(pob[1], scan)).toBe('fully parsed');
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K12: node 38570 (Demolitionist) gives one joined entry with the joined parse\'s status; its second line is never parsed to nothing',
    async () => {
      const sd = arr(await query<string[]>('tree', 'node_sd', { id: 38570 }));
      expect(sd).toHaveLength(2);
      const cov = parseCoverage(await okTool({ nodes: ['38570'] }));
      expect(cov.entries).toHaveLength(1);
      const [entry] = cov.entries;
      expect(entry.source).toBe('Node 38570 Demolitionist');
      expect(entry.line).toBe(sd[0]);
      expect(entry.joinedWith).toEqual([sd[1]]);
      const [alone, joined] = await parses([sd[0], `${sd[0]} ${sd[1]}`]);
      expect(!alone.hasList || alone.extra !== undefined).toBe(true);
      expect(entry.status).toBe(deriveStatus(joined, scan));
      expect(cov.entries.some((e) => e.line === sd[1])).toBe(false);
      expect(cov.counts['parsed to nothing']).toBeUndefined();
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K12: an unknown node is an isError naming it',
    async () => {
      const out = await f.call('check_model_coverage', { nodes: ['Crushing Impacts', 'Nonesuch Keystone'] });
      expect(out.isError).toBe(true);
      expect(out.text).toContain('Nonesuch Keystone');
      const byId = await f.call('check_model_coverage', { nodes: ['999999999'] });
      expect(byId.isError).toBe(true);
      expect(byId.text).toContain('999999999');
    },
    ENGINE_TIMEOUT,
  );

  // -------------------------------------------------------------------------------------------------
  // AC-K13: gems

  /**
   * PoB's red-tooltip rule for one gem (TestOps' `data.gem_red_lines`), at its first build instance's level and
   * quality, else at its natural max level and quality 0: per stat set, the described lines whose stat no map has.
   */
  const redLines = (name: string) => query<{ red: string[] | Record<string, never>; all: number }>('data', 'gem_red_lines', { name });

  it(
    'AC-K13: Blood Hunt marks both Explosion lines about Consumed Blood Loss; for Blood Hunt, Brutality I and Heft the marked lines equal PoB\'s red-tooltip lines (Brutality I and Heft none)',
    async () => {
      const blood = parseCoverage(await okTool({ gems: ['Blood Hunt'] }));
      const marked = blood.entries.filter((e) => e.status === UNMODELLED);
      // "Enemies lose Life equal to 25% of Consumed Blood Loss" and "… per <n> Blood Loss Consumed, up to …".
      const consumed = marked.filter(
        (e) => e.source === 'Gem Blood Hunt / Explosion' && /Consumed Blood Loss|Blood Loss Consumed/.test(e.line),
      );
      expect(consumed).toHaveLength(2);
      expect(consumed.some((e) => e.line === 'Enemies lose Life equal to 25% of Consumed Blood Loss')).toBe(true);

      for (const name of ['Blood Hunt', 'Brutality I', 'Heft']) {
        const cov = parseCoverage(await okTool({ gems: [name] }));
        const pob = await redLines(name);
        const tool = cov.entries.filter((e) => e.status === UNMODELLED).map((e) => `${e.source} | ${e.line}`);
        expect({ name, marked: tool }).toEqual({ name, marked: arr(pob.red) });
        // Every described line is listed once, fully parsed or marked.
        expect({ name, lines: cov.entries.length }).toEqual({ name, lines: pob.all });
        expect(cov.entries.every((e) => e.status === 'fully parsed' || e.status === UNMODELLED)).toBe(true);
        if (name !== 'Blood Hunt') expect({ name, marked: tool }).toEqual({ name, marked: [] });
      }
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K13: an unknown gem is an isError naming it',
    async () => {
      const out = await f.call('check_model_coverage', { gems: ['Heft', 'Nonesuch Strike'] });
      expect(out.isError).toBe(true);
      expect(out.text).toContain('Nonesuch Strike');
    },
    ENGINE_TIMEOUT,
  );

  // -------------------------------------------------------------------------------------------------
  // AC-K14: build mode, errors

  it(
    'AC-K14: {build:true} lists no fully parsed entry; each listed entry has the status a single-source call gives; the counts sum to the lines checked; jewels in allocated tree sockets are checked (D-242)',
    async () => {
      const build = parseCoverage(await okTool({ build: true }));
      expect(build.entries.length).toBeGreaterThan(0);
      expect(build.entries.filter((e) => e.status === 'fully parsed')).toEqual([]);

      // What build mode covers, enumerated by a Lua query from the build's own records: the active item set's
      // slots (BuildRaw text), the jewels the active spec puts in allocated tree sockets (spec.jewels), the
      // allocated nodes and the gems.
      const what = await query<{
        items: Array<{ source: string; raw: string }> | Record<string, never>;
        nodes: number[] | Record<string, never>;
        gems: string[] | Record<string, never>;
      }>('build', 'coverage_sources');
      const items = arr(what.items);
      const nodes = arr(what.nodes);
      const gems = arr(what.gems);
      expect(items.length).toBeGreaterThan(0);
      // The golden build has two jewels in allocated tree sockets (Heart of the Well and Against the
      // Darkness); the single-source calls below include them, so the counts only match if build mode
      // checks them too (D-242).
      expect(items.filter((i) => i.source.startsWith('Jewel socket ')).map((i) => i.source.replace(/^Jewel socket \d+: /, '')).sort()).toEqual([
        'Against the Darkness, Time-Lost Diamond',
        'Heart of the Well, Diamond',
      ]);

      // Single-source calls over everything build mode checks.
      const single: Entry[] = [];
      const counts: Record<string, number> = {};
      let total = 0;
      const addCall = (cov: Coverage, source?: string) => {
        total += cov.total;
        for (const [s, n] of Object.entries(cov.counts)) counts[s] = (counts[s] ?? 0) + n;
        for (const e of cov.entries) single.push(source ? { ...e, source } : e);
      };
      for (const item of items) addCall(parseCoverage(await okTool({ item_text: item.raw })), item.source);
      addCall(parseCoverage(await okTool({ nodes: nodes.map(String) })));
      addCall(parseCoverage(await okTool({ gems })));

      // Build mode's listing equals the single-source entries that aren't fully parsed: the same source,
      // line, status and joined lines, as multisets (an item may repeat a line).
      const key = (e: Entry) => JSON.stringify([e.source, e.line, e.status, e.joinedWith]);
      const tally = (list: Entry[]) => {
        const t: Record<string, number> = {};
        for (const e of list) t[key(e)] = (t[key(e)] ?? 0) + 1;
        return t;
      };
      expect(tally(build.entries)).toEqual(tally(single.filter((e) => e.status !== 'fully parsed')));
      // The counts cover every line checked.
      expect(build.total).toBe(total);
      expect(build.counts).toEqual(counts);
      expect(Object.values(build.counts).reduce((a, b) => a + b, 0)).toBe(build.total);

      // Demolitionist (allocated) is one fully parsed join, so its second line is never listed.
      expect(nodes).toContain(38570);
      const second = arr(await query<string[]>('tree', 'node_sd', { id: 38570 }))[1];
      expect(build.entries.filter((e) => e.line === second)).toEqual([]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'U-18: a Bonded rune line is rated as PoB 0.24 parses it, without its "Bonded: " display text (the grenadator gloves)',
    async () => {
      // The gloves' item text, as the build file holds it: two Bonded lines from their Greater Desert Rune.
      const xml = fs.readFileSync(path.join(FIXTURES, 'builds', 'grenadator.xml'), 'utf8');
      const gloves = /<Item id="12">\s*([\s\S]*?)\s*<ModRange/.exec(xml)?.[1] ?? '';
      expect(gloves).toMatch(/^Rarity: RARE\r?\nOblivion Nails\r?\nRuneforged Ancient Mitts/);
      const bonded = ['Bonded: +20 to maximum Life', 'Bonded: +20 to maximum Mana'];
      for (const line of bonded) expect(gloves).toContain(`{enchant}{rune}${line}`);

      // PoB parses each line without its prefix, whole; with the prefix it parses nothing.
      const stripped = await parses(bonded.map((l) => l.replace(/^Bonded:\s*/, '')));
      expect(stripped.map((p) => ({ list: p.n > 0, extra: p.extra }))).toEqual(bonded.map(() => ({ list: true, extra: undefined })));
      expect(stripped.flatMap((p) => p.names)).toEqual(expect.arrayContaining(['Life', 'Mana']));
      const prefixed = await parses(bonded);
      expect(prefixed.map((p) => p.n === 0 || p.extra !== undefined)).toEqual(bonded.map(() => true));

      // The tool shows each line with its prefix, fully parsed.
      const cov = parseCoverage(await okTool({ item_text: gloves }));
      expect(cov.entries.filter((e) => e.line.startsWith('Bonded: ')).map((e) => ({ line: e.line, status: e.status }))).toEqual(
        bonded.map((line) => ({ line, status: 'fully parsed' })),
      );

      // Build mode lists no Bonded line of the gloves, nor any Bonded line whose unprefixed text PoB parses whole.
      const build = parseCoverage(await okTool({ build: true }));
      expect(build.entries.filter((e) => /Oblivion Nails/.test(e.source) && e.line.startsWith('Bonded: '))).toEqual([]);
      const listed = build.entries.filter((e) => e.line.startsWith('Bonded: ') && (e.status === 'unparsed' || e.status === 'partly parsed'));
      const pob = await parses(listed.map((e) => e.line.replace(/^Bonded:\s*/, '')));
      expect(listed.filter((_, i) => pob[i].n > 0 && pob[i].extra === undefined).map((e) => e.line)).toEqual([]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K14: {} and {build:true, gems:["Heft"]} are isError',
    async () => {
      const none = await f.call('check_model_coverage', {});
      expect(none.isError).toBe(true);
      expect(none.text).toMatch(/nothing to check/);
      const both = await f.call('check_model_coverage', { build: true, gems: ['Heft'] });
      expect(both.isError).toBe(true);
      expect(both.text).toMatch(/on its own/);
    },
    ENGINE_TIMEOUT,
  );

  // -------------------------------------------------------------------------------------------------
  // Review fixes: what PoB applies, ranged lines, concatenated names

  /** The check_coverage action itself, through the bridge (C-5 validated), with an empty name scan. */
  async function coverageAction(params: Record<string, unknown>) {
    const { value } = await f.session.run({ tool: 'test:coverage-action', kind: 'read' }, async (ctx) =>
      ctx.client.checkCoverage({ sourceNames: [], ...params } as never),
    );
    return value;
  }

  it(
    'review fix: a partly parsed line applies none of itself; the note says so, and PoB\'s item mod list holds nothing from it',
    async () => {
      const text = await okTool({ item_text: AMULET });
      expect(text).toMatch(/^- partly parsed: PoB applies none of the line: it understood only part of it, and the remainder shows what it didn't understand/m);
      const partial = '10% of Physical damage dealt by your Hits causes Blood Loss';
      const pob = await query<{ applied: string[]; partial: string[] }>('item', 'base_mods_and_line_parse', { text: AMULET, line: partial });
      const applied = arr(pob.applied);
      expect(applied).toContain('Life BASE 30');
      // The line's partial parse names a mod (PhysicalDamage), and PoB applies no mod of that name.
      expect(arr(pob.partial).length).toBeGreaterThan(0);
      for (const name of arr(pob.partial)) expect(applied.filter((a) => a.startsWith(`${name} `))).toEqual([]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'review fix: over every unique (selected variant), each item line\'s status agrees with what PoB\'s BuildModList applies (a mod list, an empty one, or nothing: the line dropped)',
    async () => {
      const uniques = arr(
        await query<Array<{ name: string; raw: string; applied: Applied[] | Record<string, never> }>>('data', 'unique_lines_applied'),
      );
      expect(uniques.length).toBeGreaterThan(400);
      // The few uniques whose text passes add_item's 10 KB limit (thousands of variant lines) are refused by
      // the action, as add_item refuses them; the rest are compared.
      const tooLong = uniques.filter((u) => Buffer.byteLength(u.raw, 'utf8') > 10240);
      expect(tooLong.length).toBeLessThan(10);
      const mismatches: string[] = [];
      const noted: string[] = [];
      let lines = 0;
      for (const u of uniques.filter((x) => !tooLong.includes(x))) {
        const result = await coverageAction({ itemText: u.raw });
        // M-34's follow-up F1: a modifier-magnitude line is fully parsed with a note, but its own mod list, the one
        // BuildModList applies, is empty: PoB applies it to the item's other lines.
        const tool = result.entries.map((e) => (e.note !== undefined ? 'nothing' : STATUS_APPLIED[e.status]));
        for (const e of result.entries) if (e.note !== undefined) noted.push(`${u.name} | ${e.status} | ${e.line}`);
        const pob = arr(u.applied);
        lines += pob.length;
        if (JSON.stringify(tool) !== JSON.stringify(pob)) mismatches.push(`${u.name}: tool ${tool.join(',')} / PoB ${pob.join(',')}`);
      }
      expect(lines).toBeGreaterThan(2000);
      expect(mismatches).toEqual([]);
      // The one such unique line at PoB v0.26.0: The Unborn Lich's "(60-80)% increased Desecrated Modifier magnitudes".
      expect(noted).toHaveLength(1);
      expect(noted[0]).toMatch(/^The Unborn Lich \| fully parsed \| \d+% increased Desecrated Modifier magnitudes$/);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'review fix: over every passive node, each line\'s status agrees with what PoB\'s ProcessStats applies, and lines absorbed by a join get PoB\'s empty dummy list',
    async () => {
      const pob = await query<Record<string, Array<{ applied: Applied; dummy: boolean }>>>('tree', 'node_lines_applied');
      const ids = Object.keys(pob);
      expect(ids.length).toBeGreaterThan(1000);
      const result = await coverageAction({ nodes: ids });
      const byNode = new Map<string, typeof result.entries>();
      for (const e of result.entries) {
        const key = String(e.nodeId);
        byNode.set(key, [...(byNode.get(key) ?? []), e]);
      }
      const mismatches: string[] = [];
      for (const id of ids) {
        const lines = pob[id];
        let i = 0;
        for (const e of byNode.get(id) ?? []) {
          if (lines[i]?.applied !== STATUS_APPLIED[e.status]) mismatches.push(`${id}#${i + 1}: tool ${e.status} / PoB ${lines[i]?.applied}`);
          for (let j = 1; j <= (e.joinedWith?.length ?? 0); j++) {
            if (!lines[i + j]?.dummy) mismatches.push(`${id}#${i + j + 1}: absorbed, but PoB's list isn't the empty dummy`);
          }
          i += 1 + (e.joinedWith?.length ?? 0);
        }
        if (i !== lines.length) mismatches.push(`${id}: tool covers ${i} lines, PoB has ${lines.length}`);
      }
      expect(mismatches).toEqual([]);
    },
    ENGINE_TIMEOUT,
  );

  /**
   * A unique's BuildRaw() text, with the range of the line containing `needle` set to `range`, and that
   * line's variant (when it has one) selected.
   */
  async function uniqueTextWithRange(title: string, needle: string, range: number): Promise<string> {
    const raw = await query<string>('data', 'unique_raw', { title });
    const lines = raw.split('\n');
    const hit = lines.filter((l) => l.includes(needle));
    expect({ title, needle, found: hit.length }).toEqual({ title, needle, found: 1 });
    const variant = /\{variant:(\d+)\}/.exec(hit[0])?.[1];
    return lines
      .map((l) => {
        if (variant && /^Selected Variant: \d+$/.test(l)) return `Selected Variant: ${variant}`;
        if (!l.includes(needle)) return l;
        return /\{range:[\d.]+\}/.test(l) ? l.replace(/\{range:[\d.]+\}/, `{range:${range}}`) : `{range:${range}}${l}`;
      })
      .join('\n');
  }

  /**
   * PoB's own processing of an item text (TestOps' `item.lines_processed`): per selected line containing `needle`, its
   * extra, mod count, range-1 parse and zero-value rule.
   */
  const processed = (text: string, needle: string) =>
    query<Array<{ extra: boolean; mods: number; rangedFails: boolean; zero: boolean }>>('item', 'lines_processed', { text, needle });

  it(
    'review fix: a range crossing zero rolled at 0 ("+(-40-40)% to Fire Resistance" at 0.5 on Ventor\'s Gamble) is parsed to nothing, as getRangedModList makes it',
    async () => {
      const text = await uniqueTextWithRange("Ventor's Gamble", '(-40-40)% to Fire Resistance', 0.5);
      const cov = parseCoverage(await okTool({ item_text: text }));
      const fire = cov.entries.filter((e) => /to Fire Resistance$/.test(e.line));
      expect(fire.map((e) => e.status)).toEqual(['parsed to nothing']);
      const pob = arr(await processed(text, 'to Fire Resistance'));
      // PoB applies an empty list for it: the zero-value rule, not a failed parse.
      expect(pob).toEqual([{ extra: false, mods: 0, rangedFails: true, zero: true }]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'review fix: a ranged line whose ranged parse fails keeps its range-1 parse (Heart of the Well\'s Physical Thorns line at range 0.25), as getRangedModList does',
    async () => {
      const needle = 'Physical Thorns damage equal to (4-6)%';
      const text = await uniqueTextWithRange('Heart of the Well', needle, 0.25);
      const cov = parseCoverage(await okTool({ item_text: text }));
      const thorns = cov.entries.filter((e) => e.line.includes('Physical Thorns damage equal to'));
      expect(thorns).toHaveLength(1);
      expect(STATUS_APPLIED[thorns[0].status]).toBe('applied');
      const pob = arr(await processed(text, needle));
      expect(pob).toEqual([{ extra: false, mods: expect.any(Number), rangedFails: true, zero: false }]);
      expect(pob[0].mods).toBeGreaterThan(0);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'D-243: names PoB builds by concatenation are read (EvasionConvertToArmour, ManaCostEfficiency, PhysicalCanPin, Fire/Cold/LightningExposureEffect); a made-up name is still flagged',
    async () => {
      const lines = [
        'Converts all Evasion Rating to Armour',
        '15% increased Mana Cost Efficiency',
        'Physical Damage is Pinning',
        '10% increased Exposure Effect',
      ];
      const pob = await parses(lines);
      // Each line parses whole (no remainder), into these computed names.
      expect(pob.map((p) => ({ list: p.n > 0, extra: p.extra }))).toEqual(lines.map(() => ({ list: true, extra: undefined })));
      const produced = pob.flatMap((p) => p.names);
      const computed = ['EvasionConvertToArmour', 'ManaCostEfficiency', 'PhysicalCanPin', 'FireExposureEffect', 'ColdExposureEffect', 'LightningExposureEffect'];
      expect(produced).toEqual(expect.arrayContaining(computed));
      // None is a scanned identifier: only the concatenation rule reads them.
      expect(computed.filter((n) => scan.names.has(n))).toEqual([]);
      for (const n of computed) expect({ n, read: readByName(scan, n) }).toEqual({ n, read: true });
      expect(scan.templates).toEqual(expect.arrayContaining(['*ConvertTo*', '*CostEfficiency', '*Can*', '*ExposureEffect']));

      // Through the tool: an amulet with the four lines rates each fully parsed, none possibly unread.
      const amulet = ['Rarity: RARE', 'Computed Names', 'Gold Amulet', 'Item Level: 80', 'Implicits: 0', ...lines].join('\n');
      const cov = parseCoverage(await okTool({ item_text: amulet }));
      expect(cov.entries.map((e) => ({ line: e.line, status: e.status }))).toEqual(lines.map((line) => ({ line, status: 'fully parsed' })));
      // And Iron Reflexes (node 28492), the keystone, is fully parsed too.
      const iron = parseCoverage(await okTool({ nodes: ['28492'] })).entries.find((e) => e.line === lines[0]);
      expect(iron?.status).toBe('fully parsed');

      // A made-up name is still flagged by the action's own classifier, with the real scan.
      const madeUp = await query<{ status: string; unread: string[] | Record<string, never> }>('data', 'coverage_classify', {
        mods: [{ name: 'ZzqxNonexistentMod', type: 'BASE', value: 1 }],
        names: [...scan.names],
        templates: scan.templates,
      });
      expect({ status: madeUp.status, unread: arr(madeUp.unread) }).toEqual({ status: 'possibly unread', unread: ['ZzqxNonexistentMod'] });
      expect(readByName(scan, 'ZzqxNonexistentMod')).toBe(false);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'D-243: the possibly unread note says it is advisory and to confirm by measurement',
    async () => {
      const text = await okTool({ item_text: AMULET });
      expect(text).toMatch(/^- possibly unread: .*This is advisory: PoB may still read the name through a name it computes another way, so confirm it by measurement/m);
    },
    ENGINE_TIMEOUT,
  );

  // -------------------------------------------------------------------------------------------------
  // WU-54 (D-300, D-336): flags beside the statuses, AC-K50 and AC-K53…AC-K57

  /** One flag of the tool's text. */
  interface Flag {
    flag: string;
    source: string;
    line?: string;
    note: string;
  }

  /** The text's flag section: `- [<flag>] <source>`, then `  line: <line>` for a line's flag, then the note. */
  function parseFlags(text: string): Flag[] {
    const lines = text.split('\n');
    const start = lines.findIndex((l) => /^Flags \(\d+\): /.test(l));
    if (start < 0) return [];
    const count = Number(/^Flags \((\d+)\)/.exec(lines[start])![1]);
    const out: Flag[] = [];
    let current: Flag | undefined;
    for (const line of lines.slice(start + 1)) {
      let m: RegExpExecArray | null;
      if ((m = /^- \[([^\]]+)\] (.*)$/.exec(line))) {
        current = { flag: m[1], source: m[2], note: '' };
        out.push(current);
      } else if (current && current.note === '' && current.line === undefined && (m = /^ {2}line: (.*)$/.exec(line))) {
        current.line = m[1];
      } else if (current && current.note === '' && (m = /^ {2}(\S.*)$/.exec(line))) {
        current.note = m[1];
      } else {
        break;
      }
    }
    expect(out).toHaveLength(count);
    return out;
  }

  const ofFlag = (flags: Flag[], name: string) => flags.filter((x) => x.flag === name);
  const flagKey = (x: { flag: string; source: string; line?: string; note: string }) =>
    JSON.stringify([x.flag, x.source, x.line ?? null, x.note]);
  const tallyKeys = (keys: string[]) => {
    const t: Record<string, number> = {};
    for (const k of keys) t[k] = (t[k] ?? 0) + 1;
    return t;
  };

  /** The check_coverage action with the real scan, through the bridge (C-5 validated). */
  async function scannedAction(params: Record<string, unknown>) {
    return coverageAction({
      sourceNames: [...scan.names],
      sourceTemplates: scan.templates,
      sourceCallNames: scan.skillCallNames,
      sourceSkillTemplates: scan.skillNameTemplates,
      ...params,
    });
  }

  /** Every gem name (its lowest id with a granted effect, as the lookup resolves names) and its kind. */
  async function gemCatalogue() {
    return arr(
      await query<Array<{ name: string; support: boolean; meta: boolean; energy: boolean; additional: boolean; effects: string[] }>>('data', 'gem_catalogue'),
    );
  }

  /** Whether `name` from `pos` fits the template parts from `k`, a `*` part being empty or a `known` name. */
  function fitsWith(known: (n: string) => boolean, name: string, parts: string[], k = 0, pos = 0): boolean {
    if (k === parts.length) return pos === name.length;
    if (parts[k] === '*') {
      for (let end = pos; end <= name.length; end++) {
        const run = name.slice(pos, end);
        if ((run === '' || known(run)) && fitsWith(known, name, parts, k + 1, end)) return true;
      }
      return false;
    }
    return name.startsWith(parts[k], pos) && fitsWith(known, name, parts, k + 1, pos + parts[k].length);
  }

  /** The names the loaded game data reads (D-336): skill-data tag strings, minion limits, skill names. */
  interface DataNames {
    tags: Set<string>;
    limits: Set<string>;
    skills: Set<string>;
  }

  /**
   * D-336's strict reading: exactly a scanned name, a skill-data mod-list read literal, a skill-data tag
   * name or a minion limit; a compound "X:Y" whose parts are read; or else a whole template fit whose
   * `*` is empty or such a name, or, in a template of a mod-list read built from a skill's name, a skill
   * name without whitespace. D-243's suffix rule doesn't apply.
   */
  function strictlyRead(data: DataNames, name: string): boolean {
    const calls = new Set(scan.skillCallNames);
    const known = (n: string) => scan.names.has(n) || calls.has(n) || data.tags.has(n) || data.limits.has(n);
    if (known(name)) return true;
    if (name.includes(':') && name.split(':').filter(Boolean).every((p) => strictlyRead(data, p))) return true;
    const wild = (n: string) => known(n) || data.skills.has(n);
    const parts = (t: string) => t.split(/(\*+)/).filter((x) => x !== '').map((x) => (x.startsWith('*') ? '*' : x));
    const fits = (templates: string[], ok: (n: string) => boolean) =>
      templates.filter((t) => /[^*]/.test(t)).some((t) => fitsWith(ok, name, parts(t)));
    return fits(scan.templates, known) || fits(scan.skillNameTemplates, wild);
  }

  /** Every string a mod tag in the loaded skill data names (any tag field but `type`), every minion
   * limit, and every skill name with its whitespace removed. */
  async function skillDataNames(): Promise<DataNames> {
    const out = await query<{ tags: string[]; limits: string[]; skills: string[] }>('data', 'skill_data_names');
    return { tags: new Set(arr(out.tags)), limits: new Set(arr(out.limits)), skills: new Set(arr(out.skills)) };
  }

  it(
    'AC-K50 (mapped but unread): Aftershock I flags its AftershockChance line; Projected Mirage\'s "cannot consume Charges" line is read through skill-data condition tags',
    async () => {
      const aftershock = await okTool({ gems: ['Aftershock I'] });
      // PoB v0.26.0 words the line as 1.0 does ("Surpassing chance"); the stat and its mod are unchanged.
      const line = 'Supported skills have 25% Surpassing chance to cause an Aftershock';
      const flags = ofFlag(parseFlags(aftershock), 'mapped but unread');
      expect(flags.map((x) => ({ source: x.source, line: x.line }))).toEqual([{ source: 'Gem Aftershock I / Aftershock I', line }]);
      expect(flags[0].note).toContain('AftershockChance');
      // D-243's suffix rule reads it (it ends with the template literal "Chance"); the strict reading doesn't:
      // "aftershock" appears in no file of Modules/ or Classes/, and `pob:Data/SkillStatMap.lua#"mod("AftershockChance""`[:2875] only maps it.
      const dataNames = await skillDataNames();
      expect(readByName(scan, 'AftershockChance')).toBe(true);
      expect(strictlyRead(dataNames, 'AftershockChance')).toBe(false);
      // The line's status is unchanged: fully parsed, as AC-K13's rule rates a mapped stat.
      expect(parseCoverage(aftershock).entries.find((e) => e.line === line)?.status).toBe('fully parsed');

      const mirage = await okTool({ gems: ['Projected Mirage'] });
      const charges = parseCoverage(mirage).entries.find((e) => e.line === 'Socketed Skills cannot consume Charges');
      expect(charges?.status).toBe('fully parsed');
      expect(ofFlag(parseFlags(mirage), 'mapped but unread').filter((x) => x.line === 'Socketed Skills cannot consume Charges')).toEqual([]);
      // Read through a condition tag: `pob:Data/Skills/act_dex.lua#"mod("BarrageRepeats", "BASE", nil, 0, 0, { type = "GlobalEffect", effectType = "Buff", effectName = "Barrage" },"`[:220] (Barrage) tests var "CannotConsumeCharges".
      expect(dataNames.tags.has('CannotConsumeCharges')).toBe(true);
      expect(scan.names.has('CannotConsumeCharges')).toBe(false);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K50 (mapped but unread, literal): PoB reads Raise Zombie\'s limit, Flameblast\'s stage cap and Flicker Strike\'s extra strikes, so none is flagged',
    async () => {
      // Each gem's line for the stat below, and the mod name its stat map gives (Lua query).
      const cases = [
        // `pob:Data/Minions.lua#minions.RaisedZombie.limit`[:30] gives Raised Zombie `limit = "ActiveZombieLimit"`; `pob:Modules/CalcPerform.lua#"local limit = activeSkill.skillModList:Sum("`[:1562-1566]
        // sums the minion data's limit by name.
        { gem: 'Raise Zombie', stat: 'base_number_of_zombies_allowed', mod: 'ActiveZombieLimit' },
        // `pob:Modules/CalcActiveSkill.lua#"if skillModList:Sum("`[:920-923] builds "Multiplier:"..name:gsub("%s+", "").."MaxStages".
        { gem: 'Flameblast', stat: 'flameblast_maximum_stages', mod: 'Multiplier:FlameblastMaxStages' },
        // `pob:Data/Skills/act_int.lua#additionalStrikes`[:9213]: skillModList:Sum("BASE", cfg, "AdditionalFlickersPerPowerCharge").
        // Since PoB v0.26.0 one line describes both Flicker Strike's stats, "Teleports and Strikes 2 additional times per Power
        // Charge, with 185% more Attack Speed", and PoB's describer maps the line to its second stat,
        // flicker_strike_repeat_attack_speed_+%_final (`pob:Modules/StatDescriber.lua#"lineMap[line] = stat"`), so the line is found by its text.
        // AC-K13's rule rates it possibly unmodelled, as PoB's tooltip does (PG-130).
        { gem: 'Flicker Strike', stat: 'flicker_strike_additional_flickers_from_power_charges', mod: 'AdditionalFlickersPerPowerCharge', lineHas: 'additional times per Power Charge' },
      ];
      const dataNames = await skillDataNames();
      for (const c of cases) {
        const text = await okTool({ gems: [c.gem] });
        const result = await scannedAction({ gems: [c.gem] });
        const lineHas = 'lineHas' in c ? c.lineHas : undefined;
        const line = arr(result.entries).find((e) => (lineHas === undefined ? e.stat === c.stat : e.line.includes(lineHas)));
        expect({ gem: c.gem, found: line !== undefined }).toEqual({ gem: c.gem, found: true });
        const flagged = arr(result.flags).filter((x) => x.flag === 'mapped but unread' && x.line === line!.line);
        expect({ gem: c.gem, flagged }).toEqual({ gem: c.gem, flagged: [] });
        // The text agrees.
        expect(ofFlag(parseFlags(text), 'mapped but unread').filter((x) => x.line === line!.line)).toEqual([]);
        const mods = arr(
          await query<string[]>('data', 'stat_map_mods', { stat: c.stat }),
        );
        expect({ gem: c.gem, mods }).toEqual({ gem: c.gem, mods: expect.arrayContaining([c.mod]) });
        expect({ mod: c.mod, read: strictlyRead(dataNames, c.mod) }).toEqual({ mod: c.mod, read: true });
        // The suffix-free scan alone doesn't read it: the strict reading's additions do.
        expect({ mod: c.mod, scanned: scan.names.has(c.mod) }).toEqual({ mod: c.mod, scanned: false });
      }
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K50 (mapped but unread, literal): Combat Frenzy\'s cooldown, Snipe\'s attack-speed cost and Pounce\'s wolf limit are flagged; PoB names each only where it maps it',
    async () => {
      const cases = [
        // CombatFrenzyCooldown appears only in its own stat map, `pob:Data/Skills/act_dex.lua#"mod("CombatFrenzyCooldown""`[:810]. `pob:Modules/CalcOffence.lua#calcAncestralBoost>"globalOutput[skillNameVar .. "UptimeRatio"] ="`[:3519]'s
        // globalOutput[skillNameVar.."Cooldown"] is an output field, built only for Fist Of War, Ancestral
        // Empowerment and Ancestral Call (`pob:Modules/CalcOffence.lua#"calcAncestralBoost("Fist Of War", ancestrallyBoostedMoreDamageMulti,"`[:3859-3879]), so a skill name doesn't fill that template's `*`.
        { gem: 'Combat Frenzy', stat: 'skill_combat_frenzy_x_ms_cooldown', mod: 'CombatFrenzyCooldown' },
        // AttackSpeedScalesCost appears only at `pob:Data/SkillStatMap.lua#"flag("AttackSpeedScalesCost""`[:578], flag("AttackSpeedScalesCost").
        { gem: 'Snipe', stat: 'attack_speed_modifiers_apply_to_over_time_cost', mod: 'AttackSpeedScalesCost' },
        // ActiveWolfLimit appears only at `pob:Data/SkillStatMap.lua#"mod("ActiveWolfLimit""`[:2775], mod("ActiveWolfLimit", "BASE", nil); no
        // minion's `limit` names it.
        { gem: 'Pounce', stat: 'number_of_wolves_allowed', mod: 'ActiveWolfLimit' },
      ];
      for (const c of cases) {
        const result = await scannedAction({ gems: [c.gem] });
        const lines = arr(result.entries).filter((e) => e.stat === c.stat);
        expect({ gem: c.gem, lines: lines.length > 0 }).toEqual({ gem: c.gem, lines: true });
        for (const line of lines) {
          const flagged = arr(result.flags).filter((x) => x.flag === 'mapped but unread' && x.source === line.source && x.line === line.line);
          expect({ gem: c.gem, line: line.line, flagged: flagged.length }).toEqual({ gem: c.gem, line: line.line, flagged: 1 });
          expect(flagged[0].note).toContain(c.mod);
        }
        // Through the tool's text too.
        const text = await okTool({ gems: [c.gem] });
        expect(ofFlag(parseFlags(text), 'mapped but unread').some((x) => x.note.includes(c.mod))).toBe(true);
      }
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K50 (mapped but unread): over every gem, the flagged lines equal the mapped lines whose stat map yields a mod name the strict reading finds unread (Lua query)',
    async () => {
      const catalogue = await gemCatalogue();
      expect(catalogue.length).toBeGreaterThan(900);
      const result = await scannedAction({ gems: catalogue.map((g) => g.name) });
      const checked = arr(result.gems).map((g) => ({ name: g.name, level: g.level, quality: g.quality }));
      expect(checked).toHaveLength(catalogue.length);
      const mapped = arr(
        await query<Array<{ source: string; line: string; names: string[] | Record<string, never> }>>('data', 'gem_mapped_lines', { gems: checked }),
      );
      expect(mapped.length).toBeGreaterThan(1000);
      const dataNames = await skillDataNames();
      const expected: string[] = [];
      const unreadOf = new Map<string, string[]>();
      for (const m of mapped) {
        const unread = [...new Set(arr(m.names).filter((n) => !strictlyRead(dataNames, n)))];
        if (unread.length === 0) continue;
        const key = JSON.stringify([m.source, m.line]);
        expected.push(key);
        unreadOf.set(key, unread);
      }
      const flagged = arr(result.flags).filter((x) => x.flag === 'mapped but unread');
      const actual = flagged.map((x) => JSON.stringify([x.source, x.line]));
      expect(tallyKeys(actual)).toEqual(tallyKeys(expected));
      // Each note names the unread mod names.
      for (const x of flagged) {
        for (const n of unreadOf.get(JSON.stringify([x.source, x.line])) ?? []) expect({ line: x.line, note: x.note }).toEqual({ line: x.line, note: expect.stringContaining(n) });
      }
      // No status moved: the gem entries are still AC-K13's two statuses.
      expect(arr(result.entries).every((e) => e.status === 'fully parsed' || e.status === UNMODELLED)).toBe(true);
      // The count at the pin (default levels, or the golden build's for its gems).
      // 24 -> 39 at PoB v0.26.0 (U-16): seven lines on gems new in 1.0 (Blade Plunge, Blade Vortex, Cyclone, Maligaro's
      // Extraction, Perfect Squall, Skittering Stone, Stormhunt), most AttackSpeedScalesCost; the rest on older gems, among
      // them lines new in 1.0's text (Herald of Plague's spread, Plague Bearer's store). The sweep above checks each line
      // against PoB's data by the rule.
      expect(expected).toHaveLength(39);
      expect(expected).toContain(JSON.stringify(['Gem Aftershock I / Aftershock I', 'Supported skills have 25% Surpassing chance to cause an Aftershock']));
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K50 (stat not mapped): Projected Mirage reports triggered_by_lingering_mirage, which ends its false all-clear',
    async () => {
      const text = await okTool({ gems: ['Projected Mirage'] });
      // Every described line is fully parsed: without the flag this would be an all-clear.
      expect(parseCoverage(text).entries.every((e) => e.status === 'fully parsed')).toBe(true);
      // One flag for the gem, no line; its note lists the stat ids sorted, triggered_by_lingering_mirage among them.
      const flags = ofFlag(parseFlags(text), 'stat not mapped');
      expect(flags).toHaveLength(1);
      expect(flags[0].source).toBe('Gem Projected Mirage');
      expect(flags[0].line).toBeUndefined();
      const ids = unmappedIds(flags[0].note);
      expect(ids).toContain('triggered_by_lingering_mirage');
      expect(ids).toEqual([...ids].sort());
      expect(flags[0].note).toContain("PoB may derive some of these from the gem's skill types.");
      // Display-only stats are left out (Projected Mirage's quality_display_lingering_mirage_is_gem).
      expect(ids.some((id) => id.startsWith('quality_display_') || id.startsWith('display_'))).toBe(false);
    },
    ENGINE_TIMEOUT,
  );

  /** The stat ids a `stat not mapped` note lists. */
  function unmappedIds(note: string): string[] {
    const m = /^PoB has no stat map for (.+); what (it|they) drives? may not be modelled\. PoB may derive (it|some of these) from the gem's skill types\.$/.exec(note);
    expect({ note, matches: m !== null }).toEqual({ note, matches: true });
    const ids = m![1].split(', ');
    expect({ note, wording: [m![2], m![3]] }).toEqual({ note, wording: ids.length === 1 ? ['it', 'it'] : ['they', 'some of these'] });
    return ids;
  }

  it(
    'AC-K50 (stat not mapped): over every support or meta gem, one flag per gem whose sorted stat ids equal a Lua query\'s by the rule',
    async () => {
      const catalogue = (await gemCatalogue()).filter((g) => g.support || g.meta);
      const result = await scannedAction({ gems: catalogue.map((g) => g.name) });
      const checked = arr(result.gems).map((g) => ({ name: g.name, level: g.level, quality: g.quality }));
      const expected = arr(
        await query<string[]>('data', 'gem_unmapped_stats', { gems: checked }),
      );
      // The Lua query's pairs, as gem -> its stat ids sorted.
      const expectedByGem: Record<string, string[]> = {};
      for (const key of expected) {
        const [gem, stat] = key.split('|');
        (expectedByGem[gem] ??= []).push(stat);
      }
      for (const gem of Object.keys(expectedByGem)) expectedByGem[gem].sort();
      const flagged = arr(result.flags).filter((x) => x.flag === 'stat not mapped');
      const actualByGem: Record<string, string[]> = {};
      for (const x of flagged) {
        expect(x.line).toBeUndefined();
        const gem = x.source.replace(/^Gem /, '');
        expect({ gem, repeated: gem in actualByGem }).toEqual({ gem, repeated: false });
        actualByGem[gem] = unmappedIds(x.note);
      }
      expect(actualByGem).toEqual(expectedByGem);
      expect(actualByGem['Projected Mirage']).toContain('triggered_by_lingering_mirage');
      // Gems that are neither support nor meta get none.
      const active = await scannedAction({ gems: ['Fireball', 'Gas Grenade', 'Snipe'] });
      expect(arr(active.flags).filter((x) => x.flag === 'stat not mapped')).toEqual([]);
      // The counts at the pin: one flag per gem, listing every qualifying stat. PoB v0.25.0 (U-14): 115 -> 116 gems, the new
      // support Empowered Sparks II (11 stats); 318 -> 311 stats, as its rewritten CalcTriggers maps the meta gems' Energy
      // stat (generic_ongoing_trigger_maximum_energy_is_total_of_socketed_skills, 11 gems) and seven supports' trigger
      // stats (Bone Shrapnel, Eonyr's Thunder, Fan The Flames I and II, Frozen Spite, Mana Flare, Volcanic Eruption).
      // PoB v0.26.0 (U-16): 116 -> 160 gems and 311 -> 494 stats. 111 gems keep a v0.25.0 name (293 stats); 49 gems under
      // names new at v0.26.0 (201 stats) are 1.0's new supports and metas (Impaling Blade I-III, Dismember I and II, Mana
      // Burst, Overchannel, Demon Magus, Weaver's Trap and the rest) and renamed ones (Charged Sparks, Polar Sparks).
      expect(flagged).toHaveLength(160);
      expect(expected).toHaveLength(494);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "AC-K53: Cast on Melee Kill, a meta gem whose Energy PoB doesn't model, reports one energy not modelled flag and keeps its statuses, and Cast on Critical none; over every meta gem and Trail of Caltrops, exactly the Meta + GeneratesEnergy gems with no support PoB rates Energy for are flagged; no scanned file names GeneratesEnergy",
    async () => {
      // U-9 (PoB v0.25.0): PoB rates a meta gem's socketed skills by its Energy when the gem's hidden support is a key of
      // CalcTriggers' metaGemConfigs, and calculates any other's as self-cast; the flag is for the others (G-9 (a)).
      const NOTE = "PoB doesn't model this meta gem's Energy: it calculates the skills socketed in it as self-cast.";
      const text = await okTool({ gems: ['Cast on Melee Kill'] });
      expect(ofFlag(parseFlags(text), 'energy not modelled')).toEqual([{ flag: 'energy not modelled', source: 'Gem Cast on Melee Kill', note: NOTE }]);
      const entries = parseCoverage(text).entries;
      expect(entries.map((e) => e.status)).toEqual([UNMODELLED, 'fully parsed', 'fully parsed', 'fully parsed']);
      const crit = await okTool({ gems: ['Cast on Critical'] });
      expect(ofFlag(parseFlags(crit), 'energy not modelled')).toEqual([]);
      // PoB v0.25.0 maps Cast on Critical's Energy stats, so its lines, all possibly unmodelled on v0.24.0, are fully parsed.
      expect(parseCoverage(crit).entries.map((e) => e.status)).toEqual(Array(5).fill('fully parsed'));

      const calcTriggers = fs.readFileSync(path.join(POB_SRC, 'Modules', 'CalcTriggers.lua'), 'utf8');
      const configs = calcTriggers.slice(calcTriggers.indexOf('local metaGemConfigs = {'));
      const modelled = new Set([...configs.slice(0, configs.indexOf('\n}')).matchAll(/^\t\["(\w+)"\] = \{/gm)].map((m) => m[1]));
      expect(modelled.size).toBe(9);
      const catalogue = await gemCatalogue();
      const metas = catalogue.filter((g) => g.meta);
      // 29 -> 36 at PoB v0.26.0 (U-16): seven meta gems new in 1.0 (Dead Ringer, Demon Magus, Enduring Legacy, Ezomyte
      // Standard, Keeper of the Flame, Summon Squire, Weaver's Trap). None of them generates Energy: the 16 below are unchanged.
      expect(metas).toHaveLength(36);
      const caltrops = catalogue.find((g) => g.name === 'Trail of Caltrops');
      expect(caltrops).toMatchObject({ meta: false });
      const result = await scannedAction({ gems: [...metas.map((g) => g.name), 'Trail of Caltrops'] });
      const flagged = arr(result.flags)
        .filter((x) => x.flag === 'energy not modelled')
        .map((x) => {
          expect(x.line).toBeUndefined();
          return x.source.replace(/^Gem /, '');
        })
        .sort();
      const energy = catalogue.filter((g) => g.energy);
      expect(energy).toHaveLength(16);
      const expected = energy.filter((g) => !g.effects.some((id) => modelled.has(id))).map((g) => g.name).sort();
      expect(flagged).toEqual(expected);
      expect(expected).toHaveLength(7);
      expect(expected).toEqual(expect.arrayContaining(['Cast on Melee Kill', 'Spellslinger', 'Barrier Invocation']));
      expect(expected).not.toContain('Cast on Critical');
      expect(expected).not.toContain('Projected Mirage');
      expect(expected).not.toContain('Trail of Caltrops');

      expect((await pobSourceNames(POB_SRC)).has('GeneratesEnergy')).toBe(false);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K54 (retired at M-34\'s follow-up F1; PG-2 closed): no gem reports level from support, Twisted Pact keeps its statuses, and PoB computes it at the level of the skill Paquate\'s Pact supports',
    async () => {
      const text = await okTool({ gems: ["Paquate's Pact"] });
      expect(parseFlags(text).map((x) => x.flag)).not.toContain('level from support');
      // Twisted Pact's lines keep their statuses: the marked ones are PoB's red-tooltip lines (AC-K13's rule).
      const cov = parseCoverage(text);
      expect(cov.entries.some((e) => e.source === "Gem Paquate's Pact / Twisted Pact")).toBe(true);
      const pob = await redLines("Paquate's Pact");
      expect(cov.entries.filter((e) => e.status === UNMODELLED).map((e) => `${e.source} | ${e.line}`)).toEqual(arr(pob.red));

      // Over every support gem with a granted effect: only the four flags left, none of them a retired one.
      const supports = (await gemCatalogue()).filter((g) => g.support && g.additional);
      const result = await scannedAction({ gems: supports.map((g) => g.name) });
      const kinds = [...new Set(arr(result.flags).map((x) => x.flag))];
      expect(kinds.filter((k) => !['mapped but unread', 'stat not mapped', 'energy not modelled', 'granted skill undefined'].includes(k))).toEqual([]);

      // PoB's behaviour now (`pob:Modules/CalcActiveSkill.lua#"local supportGrantedInheritedLevel"`): the skill a
      // support grants takes the supported skill's level, not the support gem's. Infernal Cry at 12 with Paquate's Pact
      // at 1: Twisted Pact computes at 12.
      try {
        const created = await f.call('create_socket_group', { label: 'F1 granted level' });
        expect(created.isError).toBe(false);
        const group = Number(/Socket group (\d+) created/.exec(created.text)![1]);
        for (const [gem_name, level] of [['Infernal Cry', 12], ["Paquate's Pact", 1]] as const) {
          const added = await f.call('add_gem', { group_index: group, gem_name, level });
          expect({ gem_name, isError: added.isError, text: added.isError ? added.text : '' }).toEqual({ gem_name, isError: false, text: '' });
        }
        const levels = await query<Record<string, number>>('skills', 'active_skill_levels');
        expect({ cry: levels[`${group}:1`], pact: levels[`${group}:2`] }).toEqual({ cry: 12, pact: 12 });
      } finally {
        const reload = await f.call('lua_load_build', { build_name: 'grenadator.xml' });
        expect(reload.isError).toBe(false);
      }
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K55: Concussive Runes reports granted skill undefined naming ConcussiveRunesPlayer; over every gem with an additional granted effect, exactly the undefined ids are flagged; Supporting Fire and Skeletal Brute show the flag without a flagged line',
    async () => {
      const text = await okTool({ gems: ['Concussive Runes'] });
      const flags = ofFlag(parseFlags(text), 'granted skill undefined');
      expect(flags).toHaveLength(1);
      expect(flags[0]).toMatchObject({ source: 'Gem Concussive Runes' });
      expect(flags[0].line).toBeUndefined();
      expect(flags[0].note).toContain('ConcussiveRunesPlayer');
      const entries = parseCoverage(text).entries;
      expect(entries.map((e) => e.line)).toEqual(['Supported Skills Trigger a Runic Shockwave on Heavy Stunning an enemy']);
      const pob = await redLines('Concussive Runes');
      expect(entries.filter((e) => e.status === UNMODELLED).map((e) => `${e.source} | ${e.line}`)).toEqual(arr(pob.red));

      const withAdditional = (await gemCatalogue()).filter((g) => g.additional);
      // 157 at PoB v0.25.0 (U-14): the new support Empowered Sparks II.
      // 249 at PoB v0.26.0 (U-16): Gems.lua's gems with an additional granted effect go 154 -> 247, 93 gem ids new in 1.0
      // (the traps, the standards, new supports such as Impaling Blade I-III), Summon Infernal Hound and Toxic Domain gaining
      // one, Galvanic Shards and Shockburst Rounds gone (Galvanic Rounds and Shockburst Shards replace them).
      expect(withAdditional.length).toBe(249);
      const result = await scannedAction({ gems: withAdditional.map((g) => g.name) });
      const expected = arr(
        await query<string[]>('data', 'undefined_granted_skills', { names: withAdditional.map((g) => g.name) }),
      );
      const actual = arr(result.flags)
        .filter((x) => x.flag === 'granted skill undefined')
        .map((x) => {
          const gem = x.source.replace(/^Gem /, '');
          const m = /^This gem grants (\S+), which PoB has no skill data for/.exec(x.note);
          expect(m).not.toBeNull();
          return `${gem}|${m![1]}`;
        })
        .sort();
      expect(actual).toEqual(expected);
      expect(expected.map((k) => k.split('|')[0]).sort()).toEqual(
        ['Concussive Runes', 'Skeletal Arsonist', 'Skeletal Brute', 'Skeletal Frost Mage', 'Skeletal Reaver', 'Skeletal Sniper', 'Skeletal Storm Mage', 'Supporting Fire'].sort(),
      );

      // The flag shows where no line would: Supporting Fire's lines are all fully parsed; Skeletal Brute has none.
      const fire = await okTool({ gems: ['Supporting Fire'] });
      const fireEntries = parseCoverage(fire).entries;
      expect(fireEntries).toHaveLength(2);
      expect(fireEntries.every((e) => e.status === 'fully parsed')).toBe(true);
      expect(ofFlag(parseFlags(fire), 'granted skill undefined').map((x) => x.source)).toEqual(['Gem Supporting Fire']);
      const brute = await okTool({ gems: ['Skeletal Brute'] });
      expect(parseCoverage(brute).entries).toEqual([]);
      expect(ofFlag(parseFlags(brute), 'granted skill undefined').map((x) => x.source)).toEqual(['Gem Skeletal Brute']);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K56 (retired at M-34\'s follow-up F1; PG-1 closed): Gem Studded\'s lines carry no flag and keep PoB\'s statuses; PoB sets every tied colour\'s condition',
    async () => {
      const text = await okTool({ nodes: ['Gem Studded'] });
      expect(parseFlags(text)).toEqual([]);
      const colours = [
        'Red: Hits against you have no Critical Damage Bonus',
        'Blue: Skills have 30% less cost',
        'Green: 40% less Movement Speed Penalty from using Skills while Moving',
      ];
      const cov = parseCoverage(text);
      const first = 'For each colour of Socketed Support Gem that is most numerous, gain:';
      expect(cov.entries.map((e) => e.line)).toEqual([first, ...colours]);
      const pob = await parses([first, ...colours]);
      cov.entries.forEach((e, i) => expect({ line: e.line, status: e.status }).toEqual({ line: e.line, status: deriveStatus(pob[i], scan) }));

      // PoB's behaviour now (`pob:Modules/CalcSetup.lua#"local mostNumerousSupportCount = m_max("`): each colour whose
      // count equals the largest gets its MostNumerous condition, so a tie sets every tied colour. In a new build, one
      // support of each colour ties all three; a second green leaves green alone.
      type Colours = { R: number; G: number; B: number; most: { R: boolean; G: boolean; B: boolean } };
      try {
        expect((await f.call('lua_new_build')).isError).toBe(false);
        const created = await f.call('create_socket_group', { label: 'F1 colour tie' });
        expect(created.isError).toBe(false);
        const group = Number(/Socket group (\d+) created/.exec(created.text)![1]);
        const add = async (gem_name: string) => {
          const added = await f.call('add_gem', { group_index: group, gem_name, level: 1 });
          expect({ gem_name, isError: added.isError, text: added.isError ? added.text : '' }).toEqual({ gem_name, isError: false, text: '' });
        };
        for (const gem of ['Aftershock I', 'Alignment I', 'Acrimony']) await add(gem);
        expect(await query<Colours>('build', 'support_gem_multipliers')).toEqual({ R: 1, G: 1, B: 1, most: { R: true, G: true, B: true } });
        await add('Admixture');
        expect(await query<Colours>('build', 'support_gem_multipliers')).toEqual({ R: 1, G: 2, B: 1, most: { R: false, G: true, B: false } });
      } finally {
        const reload = await f.call('lua_load_build', { build_name: 'grenadator.xml' });
        expect(reload.isError).toBe(false);
      }
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K10 (amended at M-34\'s follow-up F1): an item\'s Effect of Prefixes line, empty in PoB\'s parse, is fully parsed with a note, and PoB raises the item\'s prefix by it',
    async () => {
      const line = '50% increased Effect of Prefixes';
      const [parse] = await parses([line]);
      expect(deriveStatus(parse, scan)).toBe('parsed to nothing');

      const text = await okTool({ item_text: PREFIX_EFFECT_JEWEL });
      const cov = parseCoverage(text);
      // The prefix, 8% increased Accuracy Rating, is shown at 12% (raised by 50%); the effect line is fully parsed. PoB
      // sorts an advanced copy's lines (sortCraftedModLines), so they are compared in line order.
      expect(cov.entries.map((e) => `${e.source} | ${e.status} | ${e.line}`).sort()).toEqual([
        'Item | fully parsed | 12% increased Accuracy Rating',
        `Item | fully parsed | ${line}`,
      ]);
      const effect = cov.entries.find((e) => e.line === line)!;
      expect(effect.note).toBe(
        "PoB applies this line to the item's own prefix modifiers: it raises their values by 50%, adding no stat of its own "
          + "(Classes/Item.lua's modifier-magnitude pass). It does so when it knows the item's affixes: an item copied "
          + 'from the game with Ctrl+Alt+C, or crafted in PoB.',
      );
      expect(cov.entries.find((e) => e.line !== line)!.note).toBeUndefined();

      // PoB applies it: the jewel's Accuracy is 12% with the line and 8% without it.
      type Facts = { mods: Array<{ name: string; type: string; value: number }> | Record<string, never> };
      const accuracy = (facts: Facts) => arr(facts.mods).filter((m) => m.name === 'Accuracy' && m.type === 'INC').map((m) => m.value);
      expect(accuracy(await query<Facts>('item', 'facts', { text: PREFIX_EFFECT_JEWEL }))).toEqual([12]);
      const without = PREFIX_EFFECT_JEWEL.replace(/\{ Suffix Modifier "of Delirium" \}\r?\n50% increased Effect of Prefixes\r?\n?/, '');
      expect(without).not.toContain(line);
      expect(accuracy(await query<Facts>('item', 'facts', { text: without }))).toEqual([8]);

      // The suffix form, PoB's "Delirious" prefix (`pob:Data/ModJewel.lua#CraftedJewelSuffixEffect`), names suffixes.
      const suffixes = parseCoverage(await okTool({ item_text: PREFIX_EFFECT_JEWEL.replace('Effect of Prefixes', 'Effect of Suffixes') }));
      const suffixLine = suffixes.entries.find((e) => e.line === '50% increased Effect of Suffixes');
      expect(suffixLine?.status).toBe('fully parsed');
      expect(suffixLine?.note).toContain("the item's own suffix modifiers: it raises their values by 50%");
    },
    ENGINE_TIMEOUT,
  );

  it(
    'AC-K57: a flag changes no status or count; build mode reports the flags single-source calls give, after a group with Cast on Melee Kill and Concussive Runes is added',
    async () => {
      // No status moves: the gem lines keep PoB's red-tooltip rule, the node lines PoB's parse, and the
      // counts cover the entries.
      const gems = ['Cast on Critical', "Paquate's Pact", 'Concussive Runes', 'Projected Mirage', 'Aftershock I'];
      const text = await okTool({ gems, nodes: ['Gem Studded'] });
      const cov = parseCoverage(text);
      expect(parseFlags(text).length).toBeGreaterThan(0);
      expect(cov.total).toBe(cov.entries.length);
      expect(Object.values(cov.counts).reduce((a, b) => a + b, 0)).toBe(cov.total);
      for (const name of gems) {
        const pob = await redLines(name);
        const marked = cov.entries.filter((e) => e.source.startsWith(`Gem ${name} / `) && e.status === UNMODELLED).map((e) => `${e.source} | ${e.line}`);
        expect({ name, marked }).toEqual({ name, marked: arr(pob.red) });
      }
      const nodeEntries = cov.entries.filter((e) => e.source.startsWith('Node '));
      const pob = await parses(nodeEntries.map((e) => e.line));
      nodeEntries.forEach((e, i) => expect({ line: e.line, status: e.status }).toEqual({ line: e.line, status: deriveStatus(pob[i], scan) }));

      const golden = parseFlags(await okTool({ build: true }));
      console.error(`[modelCoverage] AC-K57 golden build mode: ${golden.length} flags (${golden.map((x) => `${x.flag} ${x.source}`).join('; ')})`);

      try {
        const created = await f.call('create_socket_group', { label: 'WU-54 flags' });
        expect(created.isError).toBe(false);
        const group = Number(/Socket group (\d+) created/.exec(created.text)![1]);
        for (const [gem_name, level] of [['Cast on Melee Kill', 20], ['Concussive Runes', 1]] as const) {
          const added = await f.call('add_gem', { group_index: group, gem_name, level });
          expect({ gem_name, isError: added.isError }).toEqual({ gem_name, isError: false });
        }

        const build = await okTool({ build: true });
        const buildFlags = parseFlags(build);
        expect(parseCoverage(build).entries.filter((e) => e.status === 'fully parsed')).toEqual([]);

        // Single-source calls over what build mode checks (AC-K14's set).
        const what = await query<{
          items: Array<{ source: string; raw: string }> | Record<string, never>;
          nodes: number[] | Record<string, never>;
          gems: string[] | Record<string, never>;
        }>('build', 'coverage_sources');
        const single: string[] = [];
        for (const item of arr(what.items)) {
          for (const x of parseFlags(await okTool({ item_text: item.raw }))) single.push(flagKey({ ...x, source: item.source }));
        }
        for (const x of parseFlags(await okTool({ nodes: arr(what.nodes).map(String) }))) single.push(flagKey(x));
        for (const x of parseFlags(await okTool({ gems: arr(what.gems) }))) single.push(flagKey(x));
        expect(tallyKeys(buildFlags.map(flagKey))).toEqual(tallyKeys(single));

        // The added gems' flags are among them.
        // U-9: Cast on Melee Kill, since PoB v0.25.0 models Cast on Critical's Energy (AC-K53).
        expect(buildFlags.some((x) => x.flag === 'energy not modelled' && x.source === 'Gem Cast on Melee Kill')).toBe(true);
        expect(buildFlags.some((x) => x.flag === 'granted skill undefined' && x.source === 'Gem Concussive Runes')).toBe(true);
      } finally {
        const reload = await f.call('lua_load_build', { build_name: 'grenadator.xml' });
        expect(reload.isError).toBe(false);
      }
    },
    ENGINE_TIMEOUT,
  );
});
