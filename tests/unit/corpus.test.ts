/**
 * AC-W166 (WU-170, amendment 17 §4, D-527, C-68): the corpus's normalization rules and its diff, without the engine.
 *
 * - Each rule of `scripts/corpus-normalize.mjs` hides what it names, and leaves a figure beside it as it was.
 * - `scripts/corpus.mjs`' diff shows a change to one tool's reply as that call's difference, and nothing else; a
 *   committed call the run didn't make and a call that isn't committed are listed.
 * - A difference confined to PG-116's figures (the fifteen-stage plan's Earthquake Aftershock area, pob-gaps.md) is
 *   labeled PG-116 and leaves the diff empty; the same change on another plan, or beside another figure, is a difference.
 * - The command line: `capture --raw` writes entries in Appendix A.1's form, `diff --raw` exits 0 on the same replies and
 *   1 naming the changed call, and both are refused while another process holds the gate lock.
 * The scripts are ES modules, run in a child node with an explicit environment, on temporary folders and a temporary
 * lock path only.
 */
import { describe, it, expect, afterAll } from '@jest/globals';
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';

const REPO = path.resolve(__dirname, '..', '..');
const NORMALIZE = path.join(REPO, 'scripts', 'corpus-normalize.mjs');
const CORPUS = path.join(REPO, 'scripts', 'corpus.mjs');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'corpus-test-'));
const ENV = { PATH: path.dirname(process.execPath), LANG: 'C', SYSTEMROOT: process.env.SYSTEMROOT ?? '' };

afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));

/** Evaluate an ES module body in a child node; returns its stdout parsed as JSON. */
function evalModule(code: string) {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: TMP, env: ENV, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`module failed (${r.status}): ${r.stderr}`);
  return JSON.parse(r.stdout);
}

const imp = (file: string, names: string) => `import { ${names} } from ${JSON.stringify(pathToFileURL(file).href)};`;

/** One rule alone over a value: `{value, applied}`. */
function rule(name: string, value: unknown, ctx: Record<string, unknown> = {}) {
  return evalModule(
    `${imp(NORMALIZE, 'RULES, normalize')} const r = RULES.filter((x) => x.name === ${JSON.stringify(name)}); if (r.length !== 1) throw new Error('no rule ${name}'); process.stdout.write(JSON.stringify(normalize(${JSON.stringify(value)}, ${JSON.stringify(ctx)}, r)));`,
  ) as { value: unknown; applied: string[] };
}

describe('AC-W166: the normalization rules, each named, each hiding only what it names', () => {
  it("the rules are §4's five names and PoB's table order, in one module", () => {
    expect(evalModule(`${imp(NORMALIZE, 'RULE_NAMES')} process.stdout.write(JSON.stringify(RULE_NAMES));`)).toEqual([
      'snapshot-and-backup-names',
      'temporary-paths',
      'timings',
      'dates',
      'item-ids',
      'pob-table-order',
    ]);
  });

  it('snapshot-and-backup-names: a snapshot id and a backup name lose their stamp; the stats beside them stay', () => {
    const r = rule('snapshot-and-backup-names', {
      text: 'Stats: Life: 2,977 | DPS: 85,452.124 | Nodes: 122\n   ID: 2026-12-13T18-12-20-829Z',
      backup: 'backups/grenadator.xml/2026-12-13T18-12-23-130Z-1_before-restore.xml',
    });
    expect(r.value).toEqual({ text: 'Stats: Life: 2,977 | DPS: 85,452.124 | Nodes: 122\n   ID: <stamp>', backup: 'backups/grenadator.xml/<stamp>_before-restore.xml' });
    expect(r.applied).toEqual(['snapshot-and-backup-names']);
  });

  it("temporary-paths: the run's folders, in either slash, and any folder under the system's temporary folder; other paths and figures stay", () => {
    const ctx = { tmpRoots: ['C:\\Temp\\corpus-AbC123'], tmpDir: 'C:\\Temp' };
    const r = rule(
      'temporary-paths',
      [
        'Directory: C:\\Temp\\corpus-AbC123\\builds (12 builds, 2,977 life)',
        'leagueFolder: C:/Temp/corpus-AbC123/state/league',
        'wrote C:\\Temp\\rules-xyz\\out.json',
        'read C:\\Program Files\\PoB\\Data\\Bases\\ring.lua:12',
      ],
      ctx,
    );
    expect(r.value).toEqual(['Directory: <tmp>\\builds (12 builds, 2,977 life)', 'leagueFolder: <tmp>/state/league', 'wrote <tmp>\\out.json', 'read C:\\Program Files\\PoB\\Data\\Bases\\ring.lua:12']);
    expect(rule('temporary-paths', 'Life 2,977; Mana 51.3', ctx)).toEqual({ value: 'Life 2,977; Mana 51.3', applied: [] });
  });

  it("timings: a timing member, a compile's time, node power's CPU time and the watcher's age; a game's durations and counts stay", () => {
    const r = rule('timings', {
      timing: { totalMs: 1234.5, stages: { 1: { elapsedMs: 321 } } },
      reply: 'Compiled plan.json: 2 stages (measure-only) in 1.1 s.\n279 nodes measured (1687 calculations, 11.4 s CPU).\nchanged 5s ago',
      skill: 'Cooldown: 5 s\nBuff lasts 8 seconds\nCast time 250 ms',
      Life: 128,
      count: 3,
    });
    expect(r.value).toEqual({
      timing: { totalMs: '<ms>', stages: { 1: { elapsedMs: '<ms>' } } },
      reply: 'Compiled plan.json: 2 stages (measure-only) in <s>.\n279 nodes measured (1687 calculations, <s> CPU).\nchanged <s> ago',
      skill: 'Cooldown: 5 s\nBuff lasts 8 seconds\nCast time 250 ms',
      Life: 128,
      count: 3,
    });
    expect(r.applied).toEqual(['timings']);
  });

  it("dates: the run's own days, as an ISO time, a run folder and the locale's form; other dates and figures stay", () => {
    const ctx = { dates: ['2026-12-13'] };
    const r = rule(
      'dates',
      [
        'Checked: 2026-12-13T18:12:23Z',
        'compiledAt 2026-12-13T18:08:10.891Z',
        'plan_path for this run: kinds-probe/2026-12-13-1/plan.json',
        '1. 12/13/2026, 11:12:21 AM [hygiene]',
        'accessed 2026-10-07, patch 0.5.5; level 2026',
        'compile/2026-12-01-1',
      ],
      ctx,
    );
    expect(r.value).toEqual([
      'Checked: <date>',
      'compiledAt <date>',
      'plan_path for this run: kinds-probe/<date>-1/plan.json',
      '1. <date> [hygiene]',
      'accessed 2026-10-07, patch 0.5.5; level 2026',
      'compile/2026-12-01-1',
    ]);
  });

  it("item-ids: PoB's item ids in a build's XML and a pasted jewel's id; a mod range's id and the item's figures stay", () => {
    const xml = '<Item id="8">\nRarity: RARE\n+17 to Strength\n<ModRange id="1" range="0.5"/>\n</Item>\n<Slot itemPbURL="" itemId="8" name="Ring 1"/>\n<Gem level="18" quality="20"/>';
    const r = rule('item-ids', { file: xml, jewel: 'jewel_1765650000000' });
    expect(r.value).toEqual({
      file: '<Item id="<id>">\nRarity: RARE\n+17 to Strength\n<ModRange id="1" range="0.5"/>\n</Item>\n<Slot itemPbURL="" itemId="<id>" name="Ring 1"/>\n<Gem level="18" quality="20"/>',
      jewel: 'jewel_<id>',
    });
  });

  it("pob-table-order: the order PoB's pairs loops write in, in a saved build, a build code and a unique's base lines ({variant:N} and PoB 0.24's {base:N}); a changed figure stays", () => {
    const out = evalModule(
      `${imp(NORMALIZE, 'RULES, normalize, decodeBuildCode, encodeBuildCode')}
const r = RULES.filter((x) => x.name === 'pob-table-order');
const one = (v) => normalize(v, {}, r).value;
const stats = (a, b) => '<PlayerStat stat="Life" value="' + a + '"/>\\n<PlayerStat stat="Mana" value="' + b + '"/>';
const build = (order, life) => {
  const sections = {
    Build: '<Build level="20" className="Witch">\\n' + stats(life, 51) + '\\n</Build>',
    Config: '<Config activeConfigSet="1">\\n<ConfigSet id="1" title="Default">\\n' + (order ? '<Input name="b" number="2"/>\\n<Input name="a" number="1"/>' : '<Input name="a" number="1"/>\\n<Input name="b" number="2"/>') + '\\n</ConfigSet>\\n</Config>',
    Notes: '<Notes>some notes for the build, long enough to make its code a hundred characters and more</Notes>',
  };
  const keys = order ? ['Notes', 'Config', 'Build'] : ['Build', 'Config', 'Notes'];
  const attrs = order ? 'targetVersion="0_1" viewMode="TREE"' : 'viewMode="TREE" targetVersion="0_1"';
  return '<?xml version="1.0" encoding="UTF-8"?>\\n<PathOfBuilding2 ' + attrs + '>\\n' + keys.map((k) => sections[k]).join('\\n') + '\\n</PathOfBuilding2>';
};
const unique = (order) => 'Rarity: UNIQUE\\nSelected Variant: 2\\n' + (order ? '{variant:2}Ring\\n{variant:1}Iron Ring\\n' : '{variant:1}Iron Ring\\n{variant:2}Ring\\n') + '+10 to Life';
// From PoB 0.24, rune-forged bases: {base:N} lines after Selected Base Variant (no variants), or mixed with {variant:N} ones.
const bases = (order) => 'Rarity: UNIQUE\\nSelected Base Variant: 1\\n' + (order ? '{base:2}Runemastered Heavy Belt\\n{base:1}Heavy Belt\\n' : '{base:1}Heavy Belt\\n{base:2}Runemastered Heavy Belt\\n') + 'LevelReq: 50\\nImplicits: 1\\n{base:1,2}{range:0.5}(20-30)% increased Stun Threshold';
// PoB 0.25: a unique with variant groups writes its {base:N} lines after its last Selected Variant Group (Atziri's Splendour).
const groups = (order) => 'Selected Base Variant: 1\\nVariant: Helmet\\nSelected Variant Group: 1=1\\nSelected Variant Group: 2=5\\n' + (order ? '{base:6}Runemastered Sacrificial Regalia\\n{base:1}Sacrificial Regalia\\n{base:2,3,4,5}Runeforged Sacrificial Regalia\\n' : '{base:1}Sacrificial Regalia\\n{base:2,3,4,5}Runeforged Sacrificial Regalia\\n{base:6}Runemastered Sacrificial Regalia\\n') + 'Quality: 20';
const mixed = (order) => 'Selected Variant: 3\\n' + (order ? '{base:2}Runeforged Plated Vestments\\n{base:1}{variant:1}Ironclad Vestments\\n{base:1}{variant:2,3}Plated Vestments\\n' : '{base:1}{variant:1}Ironclad Vestments\\n{base:1}{variant:2,3}Plated Vestments\\n{base:2}Runeforged Plated Vestments\\n') + 'Quality: 20';
process.stdout.write(JSON.stringify([
  one(build(0, 100)) === one(build(1, 100)),
  one(build(0, 100)) === one(build(0, 101)),
  one(encodeBuildCode(build(0, 100))) === one(encodeBuildCode(build(1, 100))),
  one(encodeBuildCode(build(0, 100))) === one(encodeBuildCode(build(0, 101))),
  decodeBuildCode(one(encodeBuildCode(build(1, 100)))).includes('<Input name="a" number="1"/>\\n<Input name="b" number="2"/>'),
  one(unique(0)) === one(unique(1)),
  one(unique(0)) === one(unique(0).replace('+10', '+11')),
  one(bases(0)) === one(bases(1)),
  one(bases(0)) === one(bases(0).replace('Runemastered Heavy Belt', 'Runeforged Heavy Belt')),
  one(bases(1)).endsWith('{base:1,2}{range:0.5}(20-30)% increased Stun Threshold'),
  one(mixed(0)) === one(mixed(1)),
  one(groups(0)) === one(groups(1)),
  one(groups(0)) === one(groups(0).replace('Runemastered Sacrificial', 'Runeforged Sacrificial')),
  one(encodeBuildCode('<PathOfBuilding2>\\n<Items>\\n<Item>\\n' + mixed(0) + '\\n</Item>\\n<Notes>long enough notes to make the code a hundred characters and more, surely</Notes>\\n</Items>\\n</PathOfBuilding2>')) === one(encodeBuildCode('<PathOfBuilding2>\\n<Items>\\n<Item>\\n' + mixed(1) + '\\n</Item>\\n<Notes>long enough notes to make the code a hundred characters and more, surely</Notes>\\n</Items>\\n</PathOfBuilding2>')),
  one('Supports matched: Fork (matches skill projectile/attack)'),
  one({ pobFile: { name: 'a.xml', sha1: 'abc' }, sha1: 'abc' }),
  normalize('Life: 2,977 | DPS: 85,452.124', {}, r),
]));`,
    );
    expect(out).toEqual([
      true,
      false,
      true,
      false,
      true,
      true,
      false,
      true,
      false,
      true,
      true,
      true,
      false,
      true,
      'Supports matched: Fork (matches skill attack/projectile)',
      { pobFile: { name: 'a.xml', sha1: '<sha1>' }, sha1: 'abc' },
      { value: 'Life: 2,977 | DPS: 85,452.124', applied: [] },
    ]);
  });

  it("pob-table-order: a spec's node and mastery lists and a weapon set's nodes, which PassiveSpecClass:Save writes from pairs loops; a node added or removed stays", () => {
    const out = evalModule(
      `${imp(NORMALIZE, 'RULES, normalize, reorderOnly')}
const r = RULES.filter((x) => x.name === 'pob-table-order');
const one = (v) => normalize(v, {}, r).value;
const spec = (nodes, mastery, ws) => '<PathOfBuilding2>\\n<Tree activeSpec="1">\\n<Spec title="S" nodes="' + nodes + '" masteryEffects="' + mastery + '" treeVersion="0_5">\\n<WeaponSet1 nodes="' + ws + '"/>\\n</Spec>\\n</Tree>\\n</PathOfBuilding2>';
process.stdout.write(JSON.stringify([
  one(spec('3936,47175,32534', '{2,5},{1,7}', '9,10,8')) === one(spec('47175,3936,32534', '{1,7},{2,5}', '8,9,10')),
  one(spec('3936,47175,32534', '', '8')).includes('nodes="3936,32534,47175"'),
  one(spec('3936,47175,32534', '', '8')) === one(spec('3936,47175', '', '8')),
  one(spec('3936,47175,32534', '', '8')) === one(spec('3936,47175,32535', '', '8')),
  one('<PathOfBuilding2>\\n<Item nodes="3,2,1"/>\\n</PathOfBuilding2>').includes('nodes="3,2,1"'),
  reorderOnly({ text: spec('2,1', '', '') }) .text === one(spec('1,2', '', '')),
]));`,
    );
    expect(out).toEqual([true, true, false, false, true, true]);
  });

  it('every rule together lists the rules it applied, in order, and a reply with nothing to hide is unchanged', () => {
    const out = evalModule(
      `${imp(NORMALIZE, 'normalize, contextOf')}
const ctx = contextOf({ tmpRoots: ['C:\\\\T\\\\corpus-1'], startedAt: '2026-12-13T10:00:00.000Z', finishedAt: '2026-12-13T11:00:00.000Z' }, 'C:\\\\T');
process.stdout.write(JSON.stringify([
  normalize({ text: 'in 1.2 s at C:\\\\T\\\\corpus-1\\\\x on 2026-12-13T10:30:00Z' }, ctx),
  normalize({ text: 'Life 2,977', n: [1, 2.5, null, true] }, ctx),
  ctx.dates,
]));`,
    );
    expect(out[0]).toEqual({ value: { text: 'in <s> at <tmp>\\x on <date>' }, applied: ['temporary-paths', 'timings', 'dates'] });
    expect(out[1]).toEqual({ value: { text: 'Life 2,977', n: [1, 2.5, null, true] }, applied: [] });
    expect(out[2]).toContain('2026-12-13');
  });
});

// ------------------------------------------------------------------------------------------------------------
// The diff

/** Raw sections as the corpus harness writes them. */
function raws(overrides: { stats?: string; area?: number; life?: number; plan?: string } = {}) {
  const day = { startedAt: '2026-12-13T10:00:00.000Z', finishedAt: '2026-12-13T10:30:00.000Z', tmpRoots: [] };
  return [
    {
      section: 'builds',
      ...day,
      entries: [
        { folder: 'get_build_stats', call: { tool: 'get_build_stats', args: { build_name: 'a.xml' }, fixture: 'builds/a.xml' }, reply: { isError: false, text: overrides.stats ?? 'Life: 2,977\nMana: 51' } },
        { folder: 'get_build_stats', call: { tool: 'get_build_stats', args: { build_name: 'b.xml' }, fixture: 'builds/b.xml' }, reply: { isError: false, text: 'Life: 100' } },
        { folder: 'get_node_power', call: { tool: 'get_node_power', args: {}, fixture: 'builds/a.xml' }, reply: { isError: false, text: 'ranked' }, timingMs: Math.round(Math.random() * 1000) },
      ],
    },
    {
      section: 'compile',
      ...day,
      entries: [
        {
          folder: 'compile_plan',
          call: { tool: 'compile_plan', args: { plan_path: 'corpus/fifteen-stage/plan.json', measure_only: true }, fixture: overrides.plan ?? 'plans/fifteen-stage/plan.json' },
          reply: {
            isError: false,
            text: 'Compiled: 15 stages in 9.1 s.',
            record: { stages: { s9: { output: { g2s1p1: { AreaOfEffectRadiusMetres: overrides.area ?? 1.8, TotalDPS: 1000 } }, Life: overrides.life ?? 500 } }, timing: { totalMs: 9100 } },
          },
        },
      ],
    },
  ];
}

function diffOf(committed: unknown, current: unknown) {
  return evalModule(
    `${imp(CORPUS, 'entriesOf, diffEntries, isEmptyDiff, renderDiff')}
const a = entriesOf(${JSON.stringify(committed)}, { pin: 'v0.23.1' });
const b = entriesOf(${JSON.stringify(current)}, { pin: 'v0.23.1' });
const d = diffEntries(a, b);
process.stdout.write(JSON.stringify({ d, empty: isEmptyDiff(d), text: renderDiff(d), files: b.map((e) => e.file), entry: b[0].entry, power: b[2].entry }));`,
  ) as {
    d: { differing: Array<{ file: string; pg116: boolean; diffs: unknown[] }>; missing: Array<{ file: string }>; added: Array<{ file: string }>; same: number };
    empty: boolean;
    text: string;
    files: string[];
    entry: Record<string, unknown>;
    power: Record<string, unknown>;
  };
}

describe("AC-W166: the diff shows a change to one tool's reply as that call's difference", () => {
  it('the same replies (node power taking another time) give an empty diff; entries are numbered per folder in A.1 form', () => {
    const r = diffOf(raws(), raws());
    expect(r.empty).toBe(true);
    expect(r.d.differing).toEqual([]);
    expect(r.d.same).toBe(4);
    expect(r.text).toContain('corpus diff: empty');
    expect(r.files).toEqual(['get_build_stats/1.json', 'get_build_stats/2.json', 'get_node_power/1.json', 'compile_plan/1.json']);
    expect(r.entry).toEqual({ call: { tool: 'get_build_stats', args: { build_name: 'a.xml' }, fixture: 'builds/a.xml' }, reply: { isError: false, text: 'Life: 2,977\nMana: 51' }, normalized: [], pin: 'v0.23.1' });
    expect(Object.keys(r.power)).toEqual(['call', 'reply', 'normalized', 'pin', 'timingMs']);
  });

  it("a changed reply is that call's difference, its changed lines shown, and nothing else differs", () => {
    const r = diffOf(raws(), raws({ stats: 'Life: 2,978\nMana: 51' }));
    expect(r.empty).toBe(false);
    expect(r.d.differing.map((x) => [x.file, x.pg116])).toEqual([['get_build_stats/1.json', false]]);
    expect(r.text).toContain('differs: get_build_stats/1.json: get_build_stats on builds/a.xml {"build_name":"a.xml"}');
    expect(r.text).toContain('    - Life: 2,977');
    expect(r.text).toContain('    + Life: 2,978');
    expect(r.text).toContain('corpus diff: not empty');
  });

  it("a committed entry written before the reorder rule knew a list compares in the rule's order (both sides reordered)", () => {
    const out = evalModule(
      `${imp(CORPUS, 'diffEntries')}
const call = { tool: 'compile_plan', args: { plan_path: 'p.json' }, fixture: 'plans/p.json' };
const entry = (nodes) => ({ file: 'compile_plan/1.json', entry: { call, reply: { text: '<PathOfBuilding2>\\n<Spec nodes="' + nodes + '"/>\\n</PathOfBuilding2>' }, normalized: [], pin: 'v0.23.1' } });
const same = diffEntries([entry('3,1,2')], [entry('1,2,3')]);
const other = diffEntries([entry('3,1,2')], [entry('1,2,4')]);
process.stdout.write(JSON.stringify([same.differing.length, same.same, other.differing.length]));`,
    );
    expect(out).toEqual([0, 1, 1]);
  });

  it('a committed call the run did not make is missing, and a call not committed is new', () => {
    const fewer = raws();
    fewer[0].entries = fewer[0].entries.slice(1);
    const r = diffOf(raws(), fewer);
    expect(r.d.missing.map((x) => x.file)).toEqual(['get_build_stats/1.json']);
    expect(r.empty).toBe(false);
    const more = diffOf(fewer, raws());
    expect(more.d.added.map((x) => x.file)).toEqual(['get_build_stats/1.json']);
    expect(more.text).toContain('new: get_build_stats/1.json');
  });
});

describe("AC-W166: PG-116's reading", () => {
  it("a difference confined to the fifteen-stage plan's area figure is labeled PG-116, and the diff is empty but for it", () => {
    const r = diffOf(raws(), raws({ area: 2.4 }));
    expect(r.d.differing.map((x) => [x.file, x.pg116])).toEqual([['compile_plan/1.json', true]]);
    expect(r.empty).toBe(true);
    expect(r.text).toContain('PG-116: compile_plan/1.json: compile_plan on plans/fifteen-stage/plan.json');
    expect(r.text).toContain('corpus diff: empty but for PG-116');
  });

  it('the area figure moving with another figure, or on another plan, is a difference', () => {
    const both = diffOf(raws(), raws({ area: 2.4, life: 501 }));
    expect(both.d.differing.map((x) => x.pg116)).toEqual([false]);
    expect(both.empty).toBe(false);
    const other = diffOf(raws({ plan: 'plans/two-stage/plan.json' }), raws({ area: 2.4, plan: 'plans/two-stage/plan.json' }));
    expect(other.d.differing.map((x) => x.pg116)).toEqual([false]);
    expect(other.empty).toBe(false);
  });

  it("a build code whose XML differs only in an area figure's line is PG-116's; one with another line changed isn't", () => {
    const out = evalModule(
      `${imp(CORPUS, 'isPg116Only')}
import zlib from 'node:zlib';
const code = (xml) => zlib.deflateSync(Buffer.from(xml)).toString('base64').replace(/\\+/g, '-').replace(/\\//g, '_');
const xml = (a, l) => '<PathOfBuilding2>\\n<Build level="90" className="Warrior" ascendClassName="Titan" mainSocketGroup="4">\\n<PlayerStat stat="AreaOfEffectRadiusMetres" value="' + a + '"/>\\n<PlayerStat stat="Life" value="' + l + '"/>\\n</Build>\\n</PathOfBuilding2>';
const call = { tool: 'compile_plan', args: {}, fixture: 'plans/fifteen-stage/plan.json' };
process.stdout.write(JSON.stringify([
  isPg116Only(call, [{ path: 'reply.record.buildCode', old: code(xml(1.8, 500)), new: code(xml(2.4, 500)) }]),
  isPg116Only(call, [{ path: 'reply.record.buildCode', old: code(xml(1.8, 500)), new: code(xml(2.4, 501)) }]),
  isPg116Only(call, [{ path: 'reply.text', removed: ['Earthquake Aftershock AreaOfEffectRadiusMetres 1.8'], added: ['Earthquake Aftershock AreaOfEffectRadiusMetres 2.4'] }]),
  isPg116Only(call, [{ path: 'reply.text', removed: ['DPS 100'], added: ['DPS 101'] }]),
  isPg116Only(call, [{ path: 'reply.record.buildSha1', old: 'aa', new: 'bb' }, { path: 'reply.record.stages.s9.g4s1p2.fields.AreaOfEffectRadiusMetres', old: 1.8, new: 2.4 }]),
  isPg116Only(call, [{ path: 'reply.record.buildSha1', old: 'aa', new: 'bb' }]),
  isPg116Only(call, [{ path: 'reply.record.planSha1', old: 'aa', new: 'bb' }, { path: 'reply.record.stages.s9.g4s1p2.fields.AreaOfEffectRadiusMetres', old: 1.8, new: 2.4 }]),
]));`,
    );
    // The compiled build's hash moves with the figure: PG-116's beside it, never alone; the plan's hash never is.
    expect(out).toEqual([true, false, true, false, true, false, false]);
  });
});

describe('the command line: capture and diff from raw replies, under the gate lock', () => {
  const lock = path.join(TMP, 'gate.lock');
  const cli = (...args: string[]) => {
    const r = spawnSync(process.execPath, [CORPUS, ...args, '--lock', lock], { cwd: TMP, env: ENV, encoding: 'utf8' });
    return { status: r.status, stdout: r.stdout, stderr: r.stderr };
  };
  const rawDir = (name: string, sections: unknown[]) => {
    const dir = path.join(TMP, name);
    fs.mkdirSync(dir, { recursive: true });
    for (const s of sections as Array<{ section: string }>) fs.writeFileSync(path.join(dir, `${s.section}.json`), JSON.stringify(s));
    return dir;
  };

  it('capture writes the entries; diff exits 0 on the same replies and 1 naming the changed call; a held lock refuses both', () => {
    const out = path.join(TMP, 'corpus');
    const cap = cli('capture', '--raw', rawDir('raw-a', raws()), '--out', out);
    expect({ status: cap.status, stderr: cap.stderr }).toEqual({ status: 0, stderr: '' });
    expect(cap.stdout).toContain('corpus: captured 4 calls');
    const entry = JSON.parse(fs.readFileSync(path.join(out, 'compile_plan', '1.json'), 'utf8'));
    expect(Object.keys(entry)).toEqual(['call', 'reply', 'normalized', 'pin']);
    expect(entry.normalized).toEqual(['timings']);
    expect(entry.pin).toBe(JSON.parse(fs.readFileSync(path.join(REPO, 'pob-pin.json'), 'utf8')).tag);

    const same = cli('diff', '--raw', rawDir('raw-b', raws()), '--against', out);
    expect(same.status).toBe(0);
    expect(same.stdout).toContain('corpus diff: empty');

    const changed = cli('diff', '--raw', rawDir('raw-c', raws({ stats: 'Life: 1\nMana: 51' })), '--against', out);
    expect(changed.status).toBe(1);
    expect(changed.stdout).toContain('differs: get_build_stats/1.json');

    // A live holder (this test's own process), whose id the child's environment doesn't name: refused.
    fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, folder: 'elsewhere', since: 'now' }));
    try {
      const refused = cli('diff', '--raw', rawDir('raw-d', raws()), '--against', out);
      expect(refused.status).toBe(75);
      expect(refused.stderr).toContain(`is held by process ${process.pid} in elsewhere`);
    } finally {
      fs.rmSync(lock, { force: true });
    }
  });

  it('refuses a partial capture into the committed corpus, and an unknown argument', () => {
    expect(cli('capture', '--only', 'builds').status).toBe(2);
    expect(cli('frobnicate').status).toBe(2);
  });
});
