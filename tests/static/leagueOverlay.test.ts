/**
 * AC-W159 (WU-166, amendment 16 §19, D-523; C-66, C-57), the static half of the overlay:
 *
 * - `data/league/rune-slots.json` maps every in-pin socketable label of `data/league/runes-of-aldur.md` to
 *   `Data/ModRunes.lua`'s keys: each label of a line whose text a key of that socketable holds is in the table, its keys
 *   among the keys that hold the line; every key is a key the pin uses; every label of the table is in the corpus.
 * - `bin/` holds five executable commands, the fifth `ideal-umbrella-league-digest`, running game knowledge's `league-digest.mjs`
 *   from the plugin root; the run settings example allows it; `runner-rules.md`'s Bash list names it and its write rule
 *   names the league folder; `start.md` and build-guide's `SKILL.md` carry the fetch line.
 * - bootstrap step 5e follows 5d and reads `API/Overlay.lua` in a pcall; `guide_run`'s description names the league
 *   folder; W1 states the mark's wording; the upgrade script's reflag step lists the retired overlay entries.
 * - every committed sidecar's lines carry the pin's statOrders (U-15: a release renumbers them).
 */
import { beforeAll, describe, it, expect } from '@jest/globals';
import { exportDescribe, exportDir, exportPobData } from '../helpers/export';
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const REPO = path.resolve(__dirname, '..', '..');
const read = (...p: string[]) => fs.readFileSync(path.join(REPO, ...p), 'utf8');
const folded = (t: string) => t.replace(/\s+/g, ' ');
const SLOTS = JSON.parse(read('data', 'league', 'rune-slots.json')).labels as Record<string, string[]>;

/**
 * The pin's socketables (the PoB data export's, D-530; Data/ModRunes.lua as PoB loads it): name → key → its lines, its
 * Bonded lines (PoB 0.24's `bonded`) after them with the `Bonded: ` prefix PoB shows them with.
 */
function pinRunes(): Map<string, Map<string, string[]>> {
  const out = new Map<string, Map<string, string[]>>();
  for (const [name, slots] of Object.entries(exportPobData().socketables().socketables)) {
    out.set(name, new Map(Object.entries(slots).map(([key, entry]) => [key, [...entry.lines, ...(entry.bonded?.lines ?? []).map((l) => `Bonded: ${l}`)]])));
  }
  return out;
}

/** runes-of-aldur.md's in-pin socketables: name → their text lines, each with its bonded flag. */
function corpus(): Map<string, { text: string; bonded: boolean }[]> {
  const out = new Map<string, { text: string; bonded: boolean }[]>();
  let cur: { name: string; socketable: boolean; inPin: boolean; lines: string[] } | null = null;
  const flush = () => {
    if (!cur || !cur.socketable || !cur.inPin) return;
    let bonded = false;
    const lines: { text: string; bonded: boolean }[] = [];
    for (const l of cur.lines) {
      if (l === 'Bonded:') bonded = true;
      else lines.push({ text: l, bonded });
    }
    out.set(cur.name, lines);
  };
  for (const l of read('data', 'league', 'runes-of-aldur.md').split('\n')) {
    if (l.startsWith('### ')) {
      flush();
      cur = { name: l.slice(4), socketable: false, inPin: false, lines: [] };
    } else if (cur && l === '- Tags: SoulCore') cur.socketable = true;
    else if (cur && l === '- In pin: yes') cur.inPin = true;
    else if (cur && l.startsWith('  - ')) cur.lines.push(l.slice(4));
  }
  flush();
  return out;
}

exportDescribe('AC-W159 (WU-166, D-523): data/league/rune-slots.json against the pinned corpus', () => {
  let pin: Map<string, Map<string, string[]>>;
  const socketables = corpus();
  beforeAll(() => {
    pin = pinRunes();
  });

  it("the sidecar's type rule gives PoB's own type for every socketable Data/ModRunes.lua defines", () => {
    const types = new Map<string, Set<string>>();
    for (const [name, slots] of Object.entries(exportPobData().socketables().socketables)) {
      types.set(name, new Set(Object.values(slots).map((entry) => String(entry.type))));
    }
    // PoB v0.26.0 (1.0) defines 318, v0.25.0 305: the Ancient Runes of Blades, Extraction and Mechanism and ten Conquerors
    // Legacy runes are new; three are renamed at 1.0 (Rune of Acrobatics to Rune of Liberation, Legacy of A Worthy Foe to
    // Legacy of Eyes of the Runefather, and Legacy of Horns of Bynden spelt Brynden).
    expect(types.size).toBe(318);
    for (const [n, ts] of types) expect({ n, types: [...ts].length }).toEqual({ n, types: 1 });
    const names = [...types.keys()];
    const url = pathToFileURL(path.join(REPO, 'skills', 'game-knowledge', 'scripts', 'overlay.mjs')).href;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', `import { socketableType } from ${JSON.stringify(url)}; const names = JSON.parse(await new Promise((ok) => { let s = ''; process.stdin.on('data', (c) => { s += c; }); process.stdin.on('end', () => ok(s)); })); process.stdout.write(JSON.stringify(names.map(socketableType)));`], { input: JSON.stringify(names), encoding: 'utf8', env: { PATH: '/usr/bin:/bin', LANG: 'C' } });
    expect(r.stderr).toBe('');
    const given = JSON.parse(r.stdout) as string[];
    const wrong = names.map((n, i) => ({ n, given: given[i], pob: [...types.get(n)!][0] })).filter((x) => x.given !== x.pob);
    expect(wrong).toEqual([]);
  });

  it('reads the corpus: the in-pin socketables of runes-of-aldur.md, each a rune of Data/ModRunes.lua', () => {
    expect(socketables.size).toBeGreaterThan(100);
    const known = [...socketables.keys()].filter((n) => pin.has(n));
    // A socketable PoB names otherwise (Mjölner's accent) is no evidence either way.
    expect(known.length).toBeGreaterThanOrEqual(socketables.size - 1);
  });

  it("maps every label of a line the pin holds to keys that hold it, and names no key the pin lacks", () => {
    const pinKeys = new Set([...pin.values()].flatMap((m) => [...m.keys()]));
    for (const keys of Object.values(SLOTS)) for (const k of keys) expect({ k, inPin: pinKeys.has(k) }).toEqual({ k, inPin: true });
    const seen = new Set<string>();
    let matched = 0;
    for (const [name, lines] of socketables) {
      const runes = pin.get(name);
      if (!runes) continue;
      for (const { text, bonded } of lines) {
        const m = /^([A-Z][A-Za-z ,]+?): (.*)$/.exec(text);
        if (!m || /^(Requires|Limited to)$/.test(m[1])) continue;
        const [, label, stat] = m;
        const want = (s: string) => (bonded ? `Bonded: ${s}` : s);
        // The keys whose lines hold the stat (as one line, or as the stats poe2db joins with ", ").
        const holding = [...runes].filter(([, ls]) => ls.includes(want(stat)) || (stat.includes(', ') && stat.split(', ').every((p) => ls.includes(want(p))))).map(([k]) => k);
        if (holding.length === 0) continue;
        matched += 1;
        seen.add(label);
        expect({ name, label, inTable: SLOTS[label] !== undefined }).toEqual({ name, label, inTable: true });
        for (const k of SLOTS[label] ?? []) expect({ name, label, key: k, holds: holding.includes(k) }).toEqual({ name, label, key: k, holds: true });
      }
    }
    expect(matched).toBeGreaterThan(300);
    // Every label of the table is one the corpus shows.
    expect(Object.keys(SLOTS).filter((l) => !seen.has(l))).toEqual([]);
  });

  it("gives a \"Limited to\" line the pin's limit and, for a group, the pin's limitId (overlay.mjs's limitIdOf)", () => {
    const { socketables: all } = exportPobData().socketables();
    const groups = new Map<string, Set<string>>();
    let seen = 0;
    for (const [name, lines] of socketables) {
      const slots = all[name];
      if (!slots) continue;
      for (const { text } of lines) {
        const m = /^Limited to: (\d+)(?: (.+))?$/.exec(text);
        if (!m) continue;
        const entries = Object.values(slots);
        seen += 1;
        expect({ name, limit: [...new Set(entries.map((e) => e.limit))] }).toEqual({ name, limit: [Number(m[1])] });
        if (m[2]) {
          if (!groups.has(m[2])) groups.set(m[2], new Set());
          for (const e of entries) groups.get(m[2])!.add(String(e.limitId));
        }
      }
    }
    expect(seen).toBeGreaterThan(100);
    expect([...groups.keys()].sort()).toEqual(["Aldur's Legacy", 'Ancient Augment']);
    const url = pathToFileURL(path.join(REPO, 'skills', 'game-knowledge', 'scripts', 'overlay.mjs')).href;
    const names = [...groups.keys()];
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', `import { limitIdOf } from ${JSON.stringify(url)}; process.stdout.write(JSON.stringify(${JSON.stringify(names)}.map(limitIdOf)));`], { encoding: 'utf8', env: { PATH: '/usr/bin:/bin', LANG: 'C' } });
    expect(r.stderr).toBe('');
    const given = JSON.parse(r.stdout) as string[];
    expect(names.map((n, i) => ({ n, given: given[i], pin: [...groups.get(n)!] }))).toEqual(names.map((n, i) => ({ n, given: given[i], pin: [given[i]] })));
  });

  // U-15: a PoB release renumbers its statOrders, and a sidecar line keeps merging with the pin's line of its text only
  // with the pin's number (`league-digest.mjs --reflag` gives it again). Every committed sidecar's lines carry what
  // overlay.mjs's statOrderOf gives them against the pin's export.
  it("gives every committed sidecar's lines the pin's statOrders (overlay.mjs's restatSidecar moves none)", () => {
    const dir = path.join(REPO, 'data', 'league');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.overlay.json')).map((f) => path.join(dir, f));
    expect(files.length).toBeGreaterThan(0);
    const url = (f: string) => JSON.stringify(pathToFileURL(path.join(REPO, 'skills', 'game-knowledge', 'scripts', f)).href);
    const code = `import { restatSidecar, pinRunesFromExport } from ${url('overlay.mjs')}; import { openExport } from ${url('pob-data.mjs')}; import fs from 'node:fs';
      const pin = pinRunesFromExport(openExport());
      process.stdout.write(JSON.stringify(${JSON.stringify(files)}.map((f) => ({ f, moved: restatSidecar(JSON.parse(fs.readFileSync(f, 'utf8')), pin).moved }))));`;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', env: { PATH: '/usr/bin:/bin', LANG: 'C', POB_EXPORT_DIR: path.dirname(exportDir()) } });
    expect(r.stderr).toBe('');
    const moved = JSON.parse(r.stdout) as Array<{ f: string; moved: unknown[] }>;
    expect(moved.map((m) => ({ file: path.basename(m.f), moved: m.moved }))).toEqual(files.map((f) => ({ file: path.basename(f), moved: [] })));
  });
});

describe('AC-W159 (WU-166, D-523, C-57): the fifth command and the runner\'s lines', () => {
  it('bin/ holds five executable commands; ideal-umbrella-league-digest runs game knowledge\'s league-digest.mjs from the plugin root, in its one mode', () => {
    const bin = fs.readdirSync(path.join(REPO, 'bin')).sort();
    expect(bin).toEqual(['ideal-umbrella-check-run', 'ideal-umbrella-league-digest', 'ideal-umbrella-render-audit', 'ideal-umbrella-render-notes', 'ideal-umbrella-run-log']);
    for (const c of bin) expect({ c, executable: (fs.statSync(path.join(REPO, 'bin', c)).mode & 0o111) === 0o111 }).toEqual({ c, executable: true });
    // `--command`: the command runs --running --out <league folder> alone (tests/unit/leagueOverlay.test.ts runs each refusal).
    expect(read('bin', 'ideal-umbrella-league-digest')).toBe('#!/bin/sh\nd=$(cd -P "$(dirname "$0")/.." && pwd -P)\nexec node "$d/skills/game-knowledge/scripts/league-digest.mjs" --command "$@"\n');
  });

  it("runner-rules.md's Bash list names the command and the league folder it takes, and its write rule names that folder", () => {
    const rules = folded(read('skills', 'build-guide', 'references', 'runner-rules.md'));
    const bash = rules.slice(rules.indexOf('## Your Bash'));
    expect(bash).toContain("- a running league's digest made on the user's side, `ideal-umbrella-league-digest --running --out <leagueFolder>` (D-523), at a run's start, online and not under `--test`, `<leagueFolder>` the folder `guide_run {new_run}` names, never one you resolve yourself;");
    expect(bash).toContain("with `--league <leagueFolder>` the league folder's digests too (D-523);");
    const write = rules.slice(rules.indexOf('## Where you write'), rules.indexOf('## Agents'));
    expect(write).toContain('One script writes outside it: `ideal-umbrella-league-digest`, only in the league folder `guide_run {new_run}` names (D-523).');
  });

  it("each piece's SKILL.md runs it with guide_run's league folder and passes that folder to init, and stays under 150 lines", () => {
    for (const piece of ['compile', 'pricing', 'writer']) {
      const raw = read('skills', piece, 'SKILL.md');
      const text = folded(raw);
      expect({ piece, fetch: text.includes('run `ideal-umbrella-league-digest --running --out <leagueFolder>`'), folder: text.includes('`leagueFolder`'), lines: raw.split('\n').length < 150 }).toEqual({ piece, fetch: true, folder: true, lines: true });
    }
    expect(folded(read('skills', 'compile', 'SKILL.md'))).toContain('init` with `{"piece": "compile", "mode", "testConfig": "none", "noNinja", "source", "leagueFolder"}`');
    expect(read('skills', 'pricing', 'SKILL.md')).toContain('"source": {"kind": "builds-folder", "name": "MyCharacter123"}, "leagueFolder": "<leagueFolder>"}');
  });

  it('the run settings example allows it', () => {
    expect(JSON.parse(read('docs', 'build-guide', 'run-settings.example.json')).permissions.allow).toContain('Bash(ideal-umbrella-league-digest:*)');
  });

  it("start.md runs it online and not under --test with guide_run's league folder, passes that folder to init, and SKILL.md has the fetch line", () => {
    const start = folded(read('skills', 'build-guide', 'references', 'start.md'));
    expect(start).toContain('`loadedBuildUnsaved` and `leagueFolder`, the server\'s league folder (never resolve it yourself, D-523)');
    expect(start).toContain('**The new league\'s items** (D-523): online and not under `--test`, run `ideal-umbrella-league-digest --running --out <leagueFolder>`.');
    expect(start).toContain("name once each league its output says still has none.");
    expect(start).toContain('`leagueFolder` (step 2\'s) and the parsed brief');
    const skill = read('skills', 'build-guide', 'SKILL.md');
    expect(skill).toContain("Online and not under `--test`, `ideal-umbrella-league-digest --running --out <leagueFolder>` first makes a running league's missing digest (D-523).");
    expect(skill.split('\n').length).toBeLessThan(325);
  });
});

describe('AC-W159 (WU-166, D-523): the engine, the tool and the marks', () => {
  it('bootstrap.lua applies step 5e after 5d, in a pcall, reading API/Overlay.lua', () => {
    const boot = read('pob-api', 'bootstrap.lua');
    const d = boot.indexOf('-- 5d.');
    const e = boot.indexOf('-- 5e.');
    expect(d).toBeGreaterThan(0);
    expect(e).toBeGreaterThan(d);
    expect(boot.slice(e)).toMatch(/pcall\(function\(\) require\('API\.Overlay'\)\.apply_env\(\) end\)/);
    const lua = read('pob-api', 'API', 'Overlay.lua');
    expect(lua).toMatch(/^local M = \{\}$/m);
    expect(lua.trimEnd().endsWith('return M')).toBe(true);
    expect(lua).toContain("M.ENV = 'POB2_OVERLAY_SIDECARS'");
  });

  it("guide_run's description names the league folder in new_run's reply", () => {
    expect(read('src', 'server', 'toolSchemas.ts')).toContain("and leagueFolder: the server's league folder, where a running league's digest made on the user's side goes.");
  });

  it("W1 states the mark's wording for an overlay item, and the audit's limits", () => {
    const w1 = folded(read('skills', 'build-guide', 'references', 'stages', 'W1.md'));
    expect(w1).toContain('**An overlay item** (a stage\'s record `overlay`, D-523): for each, say it is "measured with <name>\'s lines from poe2db, not in PoB\'s release", and once the limits `audit.md` states under `## What PoB doesn\'t model`.');
    expect(read('skills', 'build-guide', 'scripts', 'render-audit.mjs')).toContain("export const overlayMark = (name) => `measured with ${name}'s lines from poe2db, not in PoB's release`;");
  });

  it('a card resting on an overlay entry is no not-in-pin card (R1a, R1a-assemble, R1b), the entry one the sidecar adds, not one it skipped', () => {
    for (const stage of ['R1a', 'R1a-assemble', 'R1b']) {
      const text = folded(read('skills', 'build-guide', 'references', 'stages', `${stage}.md`));
      expect({ stage, overlay: text.includes('`<slug>.overlay.json`'), adds: text.includes('under `socketables` or `uniques`, not `skipped`') }).toEqual({ stage, overlay: true, adds: true });
    }
  });

  it("the upgrade script's reflag step lists the overlay entries that retire", () => {
    const script = read('scripts', 'pin-upgrade.mjs');
    expect(script).toContain("report.judgment.push({ kind: 'overlayRetired', digest: d, entries: retired });");
  });
});
