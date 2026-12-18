/**
 * AC-W94 (WU-122, amendment 12 §17 D-462; static): the defence study's PoB gaps in `docs/build-guide/pob-gaps.md`, and
 * amendment 11's status paragraph.
 * - The section §17 names ("Found in the defence study (2026-10-26)") holds PG-83, PG-84 and PG-86 to PG-100 in order,
 *   each titled as §17 names it (read from the spec), with the kind and status the candidate list gives it (the
 *   candidate list lives in the user's private library, so its kinds and statuses are restated here; PG-91 is closed,
 *   fixed by §4; PG-100's comes from §17), a Where or Effect, and a Workaround exactly where the candidate list (for
 *   PG-100, §17) gives one. Every PoB anchor the section cites (`pob:<file>#<anchor>`) resolves in the pin, and
 *   each cited line is read through its anchor, never by a line number.
 * - No PG-85 entry: the user trusts PoB's block reading.
 * - PG-82 lists the figures §15's B4 says PoB has no single output for (read from the spec).
 * - Amendment 11's lines 3–10 say it was approved (the date and the user's words from the work-log's M-24 entry) and
 *   built as M-24, and that its live test (WU-116) runs with amendment 12's (WU-126); lines 1–2 and 11 are unchanged.
 */
import { describe, it, expect } from '@jest/globals';
import fs from 'fs';
import path from 'path';
import { exportIt, exportPobData } from '../helpers/export';
import { POB_SRC, citedIn, pobAnchors, pobCites, pobLines } from '../helpers/pobAnchor';

const REPO = path.resolve(__dirname, '..', '..');
const GAPS_FILE = path.join(REPO, 'docs', 'build-guide', 'pob-gaps.md');
const SPEC_DIR = path.join(REPO, 'docs', 'build-guide', 'spec');

const read = (f: string) => fs.readFileSync(f, 'utf8');
const folded = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim();

const GAPS = read(GAPS_FILE);
const SPEC = read(path.join(SPEC_DIR, 'amendment-12-defence-and-design.md'));
const A11 = read(path.join(SPEC_DIR, 'amendment-11-live-test-fixes.md'));
const WORKLOG = read(path.join(REPO, 'docs', 'build-guide', 'worklog.md'));

/** The body of the spec's `## <n>. …` section, up to the next `## `. */
const specSection = (n: number) => {
  const at = SPEC.search(new RegExp(`^## ${n}\\. `, 'm'));
  expect(at).toBeGreaterThanOrEqual(0);
  const next = SPEC.indexOf('\n## ', at + 1);
  return SPEC.slice(at, next > 0 ? next : undefined);
};
const S17 = folded(specSection(17));
const S15 = folded(specSection(15));
/** §4's decision id, which fixes PG-91 ("fixed by §4"). */
const S4_DECISION = /^## 4\. (D-\d+):/m.exec(SPEC)![1];

/** The entry `- **PG-<n>, …` up to the next entry or section, folded. */
const entryOf = (n: number, text = GAPS) => {
  const at = text.indexOf(`- **PG-${n}, `);
  expect({ n, listed: at >= 0 }).toEqual({ n, listed: true });
  const next = [text.indexOf('\n- **PG-', at + 1), text.indexOf('\n## ', at)].filter((x) => x > 0);
  return folded(text.slice(at, next.length ? Math.min(...next) : undefined));
};
const headingOf = (entry: string) => /^- \*\*PG-\d+, (.+?)\.\*\* /.exec(entry)![1];
const statusOf = (entry: string) => entry.slice(entry.indexOf('.** ') + 4);
const field = (entry: string, name: string) => {
  const m = new RegExp(`- \\*\\*${name}:\\*\\* (.*?)(?= - \\*\\*[A-Z][a-z ]+:\\*\\*|$)`).exec(entry);
  return m ? m[1] : null;
};

// The section §17 names, and its entries.
const SECTION_TITLE = /in a new section "([^"]+)"/.exec(S17)![1];
const sectionText = (() => {
  const at = GAPS.indexOf(`\n## ${SECTION_TITLE}\n`);
  const next = GAPS.indexOf('\n## ', at + 1);
  return at < 0 ? '' : GAPS.slice(at, next > 0 ? next : undefined);
})();
const NEW_IDS = [83, 84, ...Array.from({ length: 15 }, (_, i) => 86 + i)];

/**
 * The candidate list's kind and status for each entry (amendment 12 §17: "each in the file's skeleton (kind and
 * status, …) as the candidate list states it"), and whether it gives a workaround. PG-91 is recorded closed (§17);
 * PG-100's is checked against §17's own words below.
 */
const CANDIDATES: Record<number, { status: string; workaround: boolean }> = {
  83: { status: 'gap, confirmed in code', workaround: true },
  84: { status: 'gap, reported (coverage)', workaround: true },
  86: { status: 'gap, reported (video study; code grep)', workaround: true },
  87: { status: 'bug (possible), reported (video frame)', workaround: true },
  88: { status: 'bug (possible), reported (video frame)', workaround: false },
  89: { status: 'bug, reported (code read in the video study)', workaround: true },
  90: { status: 'ours, confirmed', workaround: false },
  91: { status: 'ours, closed', workaround: false },
  92: { status: 'data, reported (video study)', workaround: false },
  93: { status: 'gap, reported (coverage)', workaround: false },
  94: { status: 'gap, reported (coverage across the 30 builds)', workaround: false },
  95: { status: 'bug (possible), confirmed in code', workaround: false },
  96: { status: 'bug (possible), measured', workaround: true },
  97: { status: 'gap, reported (the user)', workaround: true },
  98: { status: 'gap, confirmed in code', workaround: false },
  // PG-99 was 'gap, reported (sizing study; coverage)' with a workaround; PoB v0.24.0 retired it (U-15, the triage's §3 item 9).
  99: { status: 'closed: retired by PoB v0.24.0', workaround: false },
  100: { status: 'ours, confirmed (an approximation)', workaround: true },
};

/** A heading compared with §17's name for it: §17 drops "is" and "are" ("Pyromantic Pact's mana replacement unparsed"). */
const norm = (s: string) => s.toLowerCase().replace(/\b(is|are)\b/g, ' ').replace(/\s+/g, ' ').trim();

describe('AC-W94 (WU-122): the defence study\'s PoB gaps in pob-gaps.md (amendment 12 §17, D-462)', () => {
  it(`has §17's section, "${SECTION_TITLE}", holding PG-83, PG-84 and PG-86 to PG-100 in order`, () => {
    expect(SECTION_TITLE).toBe('Found in the defence study (2026-10-26)');
    expect(sectionText).not.toBe('');
    const ids = [...sectionText.matchAll(/^- \*\*PG-(\d+), /gm)].map((m) => Number(m[1]));
    expect(ids).toEqual(NEW_IDS);
    // §17's list: PG-83, PG-84 and PG-86 to PG-99 by name, then PG-100.
    const named = [...S17.matchAll(/\bPG-(\d+) \(/g)].map((m) => Number(m[1]));
    expect(named).toEqual(NEW_IDS.filter((n) => n !== 100));
    expect(S17).toContain('and PG-100, which no candidate states');
  });

  it('has no PG-85 entry: the user trusts PoB\'s block reading, and its number is skipped', () => {
    expect(S17).toMatch(/PG-85 is dropped \(the user trusts PoB's block reading\) and its number skipped/);
    expect(GAPS).not.toMatch(/\*\*PG-85,/);
  });

  it('titles each entry as §17 names it', () => {
    const names = new Map([...S17.matchAll(/\bPG-(\d+) \(([^()]*)\)/g)].map((m) => [Number(m[1]), m[2]]));
    for (const n of NEW_IDS.filter((id) => id !== 100)) {
      const spec = names.get(n)!;
      const head = spec.split(/[,;]/)[0];
      expect({ n, heading: norm(headingOf(entryOf(n, sectionText))) }).toEqual({ n, heading: norm(head) });
    }
    // PG-86's name goes on: "with Frost Bomb's exposure and Thunderstorm's Wet".
    const [, exposure, wet] = /^curses ignore their monster-level cap, with (.+) and (.+)$/.exec(names.get(86)!)!;
    const e86 = entryOf(86, sectionText);
    expect(e86).toContain(exposure);
    expect(e86).toContain(wet);
    // PG-91's: "fixed by §4, recorded closed".
    expect(names.get(91)).toMatch(/; fixed by §4, recorded closed$/);
    const e91 = entryOf(91, sectionText);
    expect(statusOf(e91)).toMatch(new RegExp(`^ours, closed \\(fixed by amendment 12 §4, ${S4_DECISION}\\)`));
    expect(field(e91, 'Fixed')).toContain(S4_DECISION);
    // PG-100: "a companion's share of deflected hits ... so hits survived counts deflection partly twice and errs
    // optimistic at the floor".
    const where100 = /PG-100, which no candidate states: .*?; Where: [^,]+, (a companion's share of deflected hits) already in PoB's max hit, so (hits survived) counts (deflection partly twice) and errs (optimistic) at the floor;/.exec(S17)!;
    const e100 = entryOf(100, sectionText);
    for (const part of where100.slice(1)) expect(e100).toContain(part);
  });

  it("gives each entry the candidate list's kind and status (PG-100's from §17), and a Where or Effect", () => {
    const [, kind100, note100] = /PG-100, which no candidate states: \*\*(ours, confirmed)\*\* \(([^)]+)\)/.exec(S17)!;
    expect(CANDIDATES[100].status).toBe(`${kind100} (${note100})`);
    for (const n of NEW_IDS) {
      const e = entryOf(n, sectionText);
      expect({ n, status: statusOf(e).startsWith(CANDIDATES[n].status) }).toEqual({ n, status: true });
      expect({ n, whereOrEffect: field(e, 'Where') !== null || field(e, 'Effect') !== null }).toEqual({ n, whereOrEffect: true });
    }
  });

  it('gives a Workaround exactly where the candidate list (for PG-100, §17) gives one', () => {
    for (const n of NEW_IDS) {
      expect({ n, workaround: field(entryOf(n, sectionText), 'Workaround') !== null }).toEqual({ n, workaround: CANDIDATES[n].workaround });
    }
    const [, w100] = /PG-100, which no candidate states: .*?; Workaround: (.+?) \(§4\)\./.exec(S17)!;
    expect(field(entryOf(100, sectionText), 'Workaround')).toContain(w100);
    expect(field(entryOf(83, sectionText), 'Workaround')).toBe('treat the figure as an upper bound.');
    expect(field(entryOf(86, sectionText), 'Workaround')).toBe('gem level 18 or higher for areas 79 and 82.');
    expect(field(entryOf(96, sectionText), 'Workaround')).toBe('measure such a layer by its prevented share at two non-zero values, not by removing it.');
  });

  it('names where each was seen as the candidate list (and §17 for PG-100) gives it', () => {
    const seen = (n: number) => field(entryOf(n, sectionText), 'Seen in') ?? '';
    expect(seen(83)).toContain('five Gemlings');
    expect(seen(84)).toContain("Ignatius's Comet Infernalist");
    expect(seen(91)).toContain('Enfeeble casters');
    expect(seen(95)).toContain('none of the 30');
    expect(seen(96)).toContain("Snoobae's Twister");
    expect(seen(96)).toContain('the Beast Master');
    const [, none100, source100] = /PG-100, which no candidate states: .*?; Seen in: (none of the 30) \((Forgotten Warden) is the only source in the pinned data\)/.exec(S17)!;
    expect(seen(100)).toContain(none100);
    expect(seen(100)).toContain(source100);
  });

  it('cites PoB only by anchors that resolve once in the pin, each rendered at the line it resolves to', () => {
    // No `file:line` cite of PoB is left in the section, bare `:N` continuations included.
    expect(sectionText).not.toMatch(/`(?:(?:Modules|Data|Classes)\/[^`:]+\.lua)?:\d+(?:-\d+)?`/);
    const cites = NEW_IDS.flatMap((n) => pobCites(entryOf(n, sectionText)).map((c) => ({ n, ...c })));
    // Throws, naming the anchor, when one doesn't resolve exactly once.
    const resolved = pobAnchors(cites.map((c) => [c.file, c.anchor] as [string, string]));
    cites.forEach((c, i) => {
      const cite = `pob:${c.file}#${c.anchor}`;
      expect({ n: c.n, cite, from: c.from }).toEqual({ n: c.n, cite, from: resolved[i].line });
      expect({ n: c.n, cite, to: c.to! >= c.from! }).toEqual({ n: c.n, cite, to: true });
    });
    expect(cites.length).toBeGreaterThan(30);
  });
});

describe('AC-W94 (WU-122): each cited PoB line says what the entry says it does', () => {
  /** The cite of `pob:<file>#<anchor>` in PG-<n>'s entry, resolved in the pin. */
  const cited = (n: number, file: string, anchor: string) => citedIn(entryOf(n, sectionText), file, anchor);
  /** The `skills["…"]` entry a line of a skills file sits in. */
  const skillAt = (rel: string, line: number) => {
    const ls = pobLines(rel);
    for (let i = line - 1; i >= 0; i--) {
      const m = /^skills\["([^"]+)"\]/.exec(ls[i]);
      if (m) return m[1];
    }
    return null;
  };
  /** The name of the unique a line of a uniques file sits in: the line after the item's opening `[[`. */
  const uniqueAt = (rel: string, line: number) => {
    const ls = pobLines(rel);
    for (let i = line - 1; i >= 0; i--) if (/\[\[\s*$/.test(ls[i])) return ls[i + 1];
    return null;
  };
  const luaFiles = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
      const p = path.join(dir, d.name);
      return d.isDirectory() ? luaFiles(p) : d.name.endsWith('.lua') ? [p] : [];
    });

  it("PG-83: PoB counts Virtuous Barrier's motes from the socketed gems, and nothing takes away the mote a hit removes", () => {
    expect(cited(83, 'Modules/CalcSetup.lua', 'virtuousMoteSkillCount').body).toContain('virtuousMoteSkillCount = accelerate.skills and env.virtuousMoteSkillCount or { Str = 3, Dex = 3, Int = 3 }');
    expect(cited(83, 'Modules/CalcSetup.lua', '"if gemInstance.gemData and not virtuousMoteSkillCounted[gemInstance"').body).toContain('virtuousMoteSkillCount[attr] = virtuousMoteSkillCount[attr] + moteValue');
    expect(cited(83, 'Modules/CalcSetup.lua', '"env.virtuousMoteSkillCount ="').body).toContain('env.modDB.multipliers.DexterityMoteSkillCount = virtuousMoteSkillCount.Dex');
    expect(cited(83, 'Data/Skills/other.lua', 'skills.VirtuousBarrierPlayer.description').body).toContain('loses a random Mote when you are Hit');
  });

  exportIt('PG-83: no config option of the pin mentions motes (its options from the PoB data export, D-530)', () => {
    expect(JSON.stringify(exportPobData().configOptions())).not.toMatch(/mote/i);
  });

  it("PG-86: the curses' level cap and the two debuffs' caps are per-level stats that nothing computing reads", () => {
    // v0.26.0 lengthened the curse's duration (the row's first figure, 7000 at v0.25.0); the cap column is unchanged.
    const curse = cited(86, 'Data/Skills/act_int.lua', '"[16] = { 8800, 28, -55, 76"');
    expect(skillAt('Data/Skills/act_int.lua', curse.line)).toBe('ElementalWeaknessPlayer');
    expect(curse.lines).toHaveLength(3);
    expect(curse.lines[0]).toMatch(/^\s*\[16\] = \{ \d+, \d+, -?\d+, 76,/);
    expect(curse.lines[1]).toMatch(/^\s*\[17\] = \{ \d+, \d+, -?\d+, 78,/);
    expect(curse.lines[2]).toMatch(/^\s*\[18\] = \{ \d+, \d+, -?\d+, 0,/);
    const frost = cited(86, 'Data/Skills/act_int.lua', '""frost_bomb_exposure_does_not_apply_to_enemies_of_level_higher_than_X""');
    expect(skillAt('Data/Skills/act_int.lua', frost.line)).toBe('FrostBombPlayer');
    expect(frost.body).toContain('"frost_bomb_exposure_does_not_apply_to_enemies_of_level_higher_than_X"');
    const storm = cited(86, 'Data/Skills/act_str.lua', '""thunderstorm_wet_debuff_cannot_apply_to_targets_above_level""');
    expect(skillAt('Data/Skills/act_str.lua', storm.line)).toBe('ThunderstormPlayer');
    expect(storm.body).toContain('"thunderstorm_wet_debuff_cannot_apply_to_targets_above_level"');
    const stats = /skill_curses_cannot_apply_to_targets_above_level|frost_bomb_exposure_does_not_apply_to_enemies_of_level_higher_than_X|thunderstorm_wet_debuff_cannot_apply_to_targets_above_level/;
    const readers = [...luaFiles(path.join(POB_SRC, 'Modules')), ...luaFiles(path.join(POB_SRC, 'Classes')), path.join(POB_SRC, 'Data', 'SkillStatMap.lua')]
      .filter((f) => stats.test(read(f)));
    expect(readers).toEqual([]);
  });

  it('PG-87 and PG-88: the gain reads the type after its conversions; the over-100% sum runs over the type itself', () => {
    const gain = cited(87, 'Modules/CalcOffence.lua', 'calcGainedDamage>"for _, otherType"').body;
    expect(gain).toContain('output[otherType.."MinBase"] * activeSkill.conversionTable[otherType].mult');
    expect(gain).toContain('calcConvertedDamage(activeSkill, output, cfg, otherType)');
    const tul = cited(87, 'Data/Skills/sup_dex.lua', '"{ "non_skill_base_cold_damage_%_to_gain_as_chaos""');
    expect(skillAt('Data/Skills/sup_dex.lua', tul.line)).toBe('SupportTulsStillnessPlayer');
    expect(tul.body).toContain('"non_skill_base_cold_damage_%_to_gain_as_chaos"');
    const sin = cited(87, 'Data/Uniques/ring.lua', '"100% of Elemental Damage"');
    expect(uniqueAt('Data/Uniques/ring.lua', sin.line)).toBe('Original Sin');
    // Since v0.26.0 the unique's data line carries its mod tag, `{tags:chaos}`, as the line above it already did.
    expect(sin.body).toBe('{tags:chaos}100% of Elemental Damage Converted to Chaos Damage');
    const conv = cited(88, 'Modules/CalcOffence.lua', 'processDamageConversion>"for _, toType in"').body;
    expect(conv).toMatch(/^\s*for _, toType in ipairs\(dmgTypeList\) do/);
    expect(conv).not.toContain('toType ~= fromType');
    expect(conv).toContain('if total > 100 then');
  });

  it("PG-89: Yoke of Suffering's line counts Scorched, Brittle and Sapped beside PoB's four elemental ailments", () => {
    const yoke = cited(89, 'Data/Uniques/amulet.lua', '"{variant:2}Enemies take"');
    expect(uniqueAt('Data/Uniques/amulet.lua', yoke.line)).toBe('Yoke of Suffering');
    expect(yoke.body).toContain('Enemies take (15-20)% increased Damage for each Elemental Ailment type among');
    const parsed = cited(89, 'Modules/ModParser.lua', '"["enemies take (%d+)%% increased damage for each elemental"').body;
    expect(parsed).toContain('["enemies take (%d+)%% increased damage for each elemental ailment type among your ailments on them"]');
    expect([...parsed.matchAll(/var = "(\w+)"/g)].map((m) => m[1])).toEqual(['Frozen', 'Chilled', 'Ignited', 'Shocked', 'Scorched', 'Brittle', 'Sapped', 'Electrocuted']);
    expect(cited(89, 'Modules/Data.lua', 'data.elementalAilmentTypeList').body).toBe('data.elementalAilmentTypeList = { "Ignite", "Chill", "Freeze", "Shock" }');
  });

  it('PG-90 and PG-91: the map enemy resists nothing, the Pinnacle boss 50% of each element, and halves curses', () => {
    const facts = JSON.parse(read(path.join(REPO, 'data', 'enemies', 'map-monsters.json')));
    expect(facts.facts['pob-enemy-is-boss'].value).toBe('None');
    const none = cited(90, 'Modules/ConfigOptions.lua', '"local defaultResist = """');
    // The cite starts at the default itself; the branch it sits in is the line above it.
    expect(pobLines('Modules/ConfigOptions.lua')[none.line - 2]).toContain('if val == "None" then');
    expect(none.body).toContain('local defaultResist = ""');
    const pinnacle = cited(90, 'Modules/ConfigOptions.lua', '"elseif val == "Pinnacle" then"').body;
    expect(pinnacle).toContain('local defaultEleResist = 50');
    for (const el of ['Lightning', 'Cold', 'Fire']) expect(pinnacle).toContain(`varControls['enemy${el}Resist']:SetPlaceholder(defaultEleResist, true)`);
    const flame = cited(90, 'Data/Uniques/sceptre.lua', '"Enemies in your Presence"');
    expect(uniqueAt('Data/Uniques/sceptre.lua', flame.line)).toBe('Sacred Flame');
    expect(flame.body).toBe('Enemies in your Presence Resist Elemental Damage based on their Lowest Resistance');
    const curses = cited(91, 'Modules/ConfigOptions.lua', '"elseif val == "Pinnacle" then"');
    expect(curses.lines[0]).toContain('elseif val == "Pinnacle" then');
    expect(curses.body).toContain('enemyModList:NewMod("CurseEffectOnSelf", "MORE", -50,');
  });

  it("PG-92: PoB's stun chance is 2 × hit ÷ threshold with a 20% floor, beside the data's 44 and 15", () => {
    const constants = cited(92, 'Modules/Data.lua', '"MinStunChanceNeeded ="').lines;
    expect(constants[0]).toMatch(/^\s*MinStunChanceNeeded = 20,$/);
    expect(constants[1]).toMatch(/^\s*StunBaseMult = 200,$/);
    const stun = cited(92, 'Modules/CalcDefence.lua', '"local baseStunChance"').body;
    expect(stun).toContain('data.misc.StunBaseMult * effectiveEnemyDamage / output.StunThreshold');
    expect(stun).toContain('baseStunChance > data.misc.MinStunChanceNeeded and baseStunChance or 0');
    const misc = cited(92, 'Data/Misc.lua', '"["LightStunMinimumChancePlayer""').lines;
    expect(misc[0]).toMatch(/^\s*\["LightStunMinimumChancePlayer"\] = 15,$/);
    expect(misc[1]).toMatch(/^\s*\["LightStunRatioScalePlayer"\] = 44,$/);
  });

  it("PG-95 and PG-96: Tailwind's increase is never summed; the hits-to-die count switches with no chance layer", () => {
    expect(cited(95, 'Modules/CalcSetup.lua', '"modDB:NewMod("DeflectEffect""').body).toContain('modDB:NewMod("DeflectEffect", "INC", 1, "Base", { type = "Multiplier", var = "Tailwind", limit = 10 })');
    expect(cited(95, 'Modules/CalcDefence.lua', 'output.DeflectEffect').body).toContain('output.DeflectEffect = m_min(m_max(data.misc.DeflectEffect + modDB:Sum("BASE", nil, "DeflectEffect"), 0), 100)');
    const modules = luaFiles(path.join(POB_SRC, 'Modules')).map(read).join('\n');
    expect(modules).not.toMatch(/Sum\("INC"[^)]*"DeflectEffect"|calcLib\.mod\([^)]*"DeflectEffect"/);
    const tailwind = cited(95, 'Modules/ConfigOptions.lua', '"{ var = "multiplierTailwind""').body;
    expect(tailwind).toContain('var = "multiplierTailwind"');
    expect(tailwind).not.toMatch(/[Dd]eflect/);
    const hits = cited(96, 'Modules/CalcDefence.lua', 'output.NumberOfMitigatedDamagingHits').body;
    expect(hits).toContain('output["NumberOfMitigatedDamagingHits"] = (output["ConfiguredDamageChance"] ~= 100 or DamageIn["TrackRecoupable"]');
    expect(hits).toContain('and numberOfHitsToDie(output, actor, DamageIn) or output["NumberOfDamagingHits"]');
  });

  it("PG-97 and PG-98: the enemy's ailments come from the raw hit with no deflection; bleeding's chance stays 0", () => {
    expect(cited(97, 'Modules/CalcDefence.lua', '"output[damageType.."TakenDamage"] ="').body).toContain('output[damageType.."TakenDamage"] = output[damageType.."EnemyDamage"]');
    const ailment = cited(97, 'Modules/CalcDefence.lua', '"for _, damageType in ipairs(ailment.sourceTypes"').body;
    expect(ailment).toContain('baseVal = baseVal + output[damageType.."TakenDamage"]');
    expect(ailment).toContain('output[damageConvertedType.."TakenDotMult"]');
    expect(ailment).not.toMatch(/[Dd]eflect/);
    expect(cited(98, 'Modules/CalcDefence.lua', 'enemyBleedChance').body).toContain('local enemyBleedChance = 0');
    expect(read(path.join(POB_SRC, 'Modules', 'CalcDefence.lua')).match(/enemyBleedChance =/g)).toHaveLength(1);
    const crit = cited(98, 'Modules/CalcDefence.lua', '"local enemyCritThreshold"');
    expect(crit.lines[0]).toContain('local enemyCritThreshold = 10.1');
    expect(crit.body).toContain('output.EnemyCritChance > enemyCritThreshold or enemyIgniteChance > 0');
    expect(cited(98, 'Modules/CalcDefence.lua', '"enemyPoisonChance = enemyDB:Sum("').body).toContain('enemyPoisonChance = enemyDB:Sum("BASE", nil, "PoisonChance")');
  });

  it("PG-99 and PG-100: PoB 0.24 scales a crafted or copied item's marked affixes; a companion's deflected share is already in the max hit", () => {
    const crafted = cited(99, 'Data/ModJewel.lua', '"["CraftedJewelPrefixEffect""').body;
    expect(crafted).toContain('"(40-60)% increased Effect of Prefixes"');
    expect(crafted).toContain('"(40-60)% increased Effect of Suffixes"');
    // PG-99's retirement (U-15): the effect line is read as a boost to the item's own lines marked prefix or suffix,
    // applied only to a crafted item or an advanced copy.
    // A cited comment line's next line (pobLines is 0-based, an anchor's line 1-based).
    const itemLines = pobLines('Classes/Item.lua');
    const after = (anchor: string) => itemLines[cited(99, 'Classes/Item.lua', anchor).line];
    expect(after('"increased/reduced effect of suffixes/prefixes"')).toContain('effect of ([sp][ur][fe]fix)es');
    expect(after('"these aren\'t actual mod tags but do appear in mod magnitude mods"')).toContain('{ "desecrated", "prefix", "suffix" }');
    expect(after('"if self.advancedCopy or self.crafted then"')).toContain('-- apply mod magnitude boost to matching mods');
    expect(entryOf(99)).toMatch(/^- \*\*PG-99, crafted jewel effect lines are unread\.\*\* closed: retired by PoB v0\.24\.0 /);
    expect(entryOf(99)).toContain("D-453's rule that compiled jewels leave the craft out is retired");
    const companion = cited(100, 'Modules/CalcDefence.lua', '"-- from companions"').body;
    expect(companion).toContain('-- from companions');
    expect(companion).toContain('output["CompanionAllyDamageMitigation"] = companionMitigation + companionMitigationFromDeflected * (output.DeflectChance or 0) / 100');
    const warden = cited(100, 'Data/Uniques/body.lua', '"(10-15)% of Damage from"');
    const line = "of Damage from Deflected Hits is taken from Damageable Companion's Life before you";
    expect(uniqueAt('Data/Uniques/body.lua', warden.line)).toBe('Forgotten Warden');
    expect(warden.body).toContain(line);
    // The only source in the pinned data: one unique carries the line, the one the entry cites.
    const carriers = luaFiles(path.join(POB_SRC, 'Data', 'Uniques')).flatMap((f) =>
      read(f).split(/\r?\n/).flatMap((l, i) => (l.includes(line) ? [{ file: path.relative(POB_SRC, f).split(path.sep).join('/'), line: i + 1 }] : [])));
    expect(carriers).toEqual([{ file: 'Data/Uniques/body.lua', line: warden.line }]);
  });
});

describe("AC-W94 (WU-122): PG-82 lists the figures B4 leaves unexposed (amendment 12 §15)", () => {
  it("names each figure §15 says PoB has no single output for", () => {
    const [, list] = /A figure PoB has no single output for \(([^)]+)\) goes in PG-82's list instead/.exec(S15)!;
    const figures = list.split(/, /);
    expect(figures).toEqual(["the damage-from-mana-first share", "a barrier's size", 'the physical-taken-as table']);
    const e82 = entryOf(82);
    expect(e82).toMatch(/^- \*\*PG-82, figures our tools don't expose\.\*\* ours, reported \(study\)\./);
    for (const f of figures) expect({ f, listed: e82.includes(f) }).toEqual({ f, listed: true });
  });
});

describe("AC-W94 (WU-122): amendment 11's status paragraph says it was approved and built (amendment 12 §17)", () => {
  const lines = A11.split(/\r?\n/);
  const status = folded(lines.slice(2, 10).join('\n'));

  it("gives the approval's date and the user's words from the work-log's M-24 entry, and M-24's build", () => {
    const m24 = WORKLOG.slice(WORKLOG.search(/^## \d{4}-\d{2}-\d{2}: M-24 \(amendment 11\) build started$/m));
    const [, date] = /^## (\d{4}-\d{2}-\d{2}): M-24/.exec(m24)!;
    const [, words] = /- \*\*Approved:\*\* amendment 11 revision 3 by the user \("([^"]+)"\)/.exec(m24)!;
    expect(m24).toContain("**M-24's gate passed**");
    expect(status).toMatch(new RegExp(`^\\*\\*Status: APPROVED by the user, ${date}\\*\\* \\("${words}"\\), as revision 3, and built as M-24 \\(work-log\\)\\.`));
    expect(status).not.toMatch(/Waiting for|REVISION 3/);
  });

  it("says its live test (WU-116) runs with amendment 12's (WU-126), after M-25, quoting the user's words at amendment 12's approval", () => {
    const [, approved, quote] = /The user approved it on (\d{4}-\d{2}-\d{2}): "The amendment is approved, start the build\. (I won't do any live tests until the amendment is built\.)"/.exec(folded(SPEC))!;
    expect(status).toContain(`Its live test (WU-116) hasn't run: at amendment 12's approval (${approved}) the user said "${quote.replace(/\.$/, '')}", so it runs with amendment 12's live test (WU-126), after M-25.`);
  });

  it('changes only lines 3–10: the title, the blank line and the "It carries:" list around them stand', () => {
    expect(lines[0]).toBe('# Amendment 11: builds a player would run');
    expect(lines[1]).toBe('');
    expect(lines[2]).toMatch(/^\*\*Status: /);
    expect(lines[9]).toMatch(/ It carries:$/);
    expect(lines[10]).toBe("- the user's notes during and after the open-brief half of the live test (WU-109, run `open-clear/2026-10-24-1`),");
  });
});
