/**
 * AC-W169 (WU-172, amendment 17 §6 and §7, D-530): the readers of PoB's data read the PoB data export.
 *
 * - No code under `src/`, `skills/` or `scripts/` names a PoB source path (`TreeData/`, `Data/`, `Modules/`,
 *   `GameVersions.lua`) in a string literal, comments left out, but the readers §6 keeps on PoB's source by design, each
 *   exempted by name with its reason. The scanner is checked on its own fixtures first.
 * - `TREE_JEWEL_SOCKETS` is the committed profile's latest tree's jewel sockets.
 * - The tests that parsed PoB's data files for what the export holds read it through `tests/helpers/export.ts`.
 *
 * The tree tools' versions, their refusal and `analyze_build`'s default are tests/treeService.test.ts's; the scripts'
 * no-export lines are tests/unit/pobDataScripts.test.ts's.
 */
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from '@jest/globals';
import { TREE_JEWEL_SOCKETS } from '../../src/server/toolSchemas';

const REPO = path.resolve(__dirname, '..', '..');

/**
 * §6's readers that keep reading PoB's source, by design, by their repository path: each with why. A file listed here
 * that no longer names a PoB path fails too, so the list stays exact.
 */
const EXEMPT: Record<string, string> = {
  'src/engine/pobSourceNames.ts': "code analysis: the identifiers of PoB's Modules/ and Classes/ and the mod lists of Data/Skills",
  'scripts/gen-expected-mod-text.lua': "code analysis: the expected mod text, generated from PoB's own modules",
  'scripts/pob-export.lua': 'the exporter itself, which boots PoB on its own path and reads its data through its loaders',
  'scripts/pin-upgrade.mjs': "the upgrade script's probe, symbol and skill-slot steps (PoB files it compares between two trees)",
};

/**
 * §6's other by-design readers, which name no PoB path in a literal today (they reach PoB's files through a list or by
 * booting PoB): listed so the exemption is by name, and allowed to start naming one. §6's third vanilla probe,
 * `gen-golden-stat-fields.lua`, lives under `tests/integration/`, outside the folders scanned.
 */
const EXEMPT_ALLOWED: Record<string, string> = {
  'src/engine/pinCheck.ts': "integrity: the pin's manifest and wrapper",
  'scripts/patch-fingerprints.mjs': "integrity: the PoB code each bridge patch relies on, by the patch modules' paths",
  'scripts/check-construct.lua': 'a vanilla probe that boots PoB on its own',
  'scripts/pob-internals.lua': 'a vanilla probe that boots PoB on its own',
  'scripts/pin-compat.lua': 'the compatibility check (§12, WU-177)',
  'scripts/pob-anchors.mjs': 'the anchor resolver (§9, WU-174)',
  'skills/game-knowledge/scripts/rules-index.mjs': "the candidates step, which boots the engine",
};

interface Literal {
  value: string;
  line: number;
}

/** Every string literal of a source text, comments left out (JavaScript and TypeScript, or Lua). */
export function stringLiterals(text: string, lua: boolean): Literal[] {
  const out: Literal[] = [];
  const n = text.length;
  let line = 1;
  let i = 0;
  const advance = (to: number) => {
    for (let k = i; k < to && k < n; k++) if (text[k] === '\n') line += 1;
    i = to;
  };
  while (i < n) {
    const c = text[i];
    const d = text[i + 1];
    if (!lua && c === '/' && d === '/') {
      const e = text.indexOf('\n', i);
      advance(e < 0 ? n : e);
      continue;
    }
    if (!lua && c === '/' && d === '*') {
      const e = text.indexOf('*/', i + 2);
      advance(e < 0 ? n : e + 2);
      continue;
    }
    const long = lua ? /^\[(=*)\[/.exec(text.slice(c === '-' && d === '-' ? i + 2 : i, i + 12)) : null;
    if (lua && c === '-' && d === '-') {
      if (long) {
        const e = text.indexOf(`]${long[1]}]`, i);
        advance(e < 0 ? n : e + long[1].length + 2);
      } else {
        const e = text.indexOf('\n', i);
        advance(e < 0 ? n : e);
      }
      continue;
    }
    if (lua && c === '[' && long) {
      const e = text.indexOf(`]${long[1]}]`, i);
      const end = e < 0 ? n : e;
      out.push({ value: text.slice(i + long[0].length, end), line });
      advance(end + long[1].length + 2);
      continue;
    }
    if (c === '"' || c === "'" || (!lua && c === '`')) {
      const at = line;
      let j = i + 1;
      let value = '';
      while (j < n && text[j] !== c) {
        if (text[j] === '\\') {
          value += text[j + 1] ?? '';
          j += 2;
          continue;
        }
        if (c !== '`' && text[j] === '\n') break;
        value += text[j];
        j += 1;
      }
      out.push({ value, line: at });
      advance(j + 1);
      continue;
    }
    advance(i + 1);
  }
  return out;
}

/** A literal naming a PoB source path: a `TreeData`, `Data` or `Modules` folder (alone or in a path) or `GameVersions`. */
export const namesPobPath = (value: string): boolean =>
  /^(TreeData|Data|Modules)$/.test(value) || /(^|[/\\])(TreeData|Data|Modules)[/\\]/.test(value) || /GameVersions(\.lua)?/.test(value);

/** The code files under `src/`, `skills/` and `scripts/`, by repository path. */
function codeFiles(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== 'node_modules') walk(p);
      } else if (/\.(ts|mts|cts|js|mjs|cjs|lua)$/.test(e.name)) {
        out.push(path.relative(REPO, p).split(path.sep).join('/'));
      }
    }
  };
  for (const d of ['src', 'skills', 'scripts']) walk(path.join(REPO, d));
  return out.sort();
}

/** Each code file's literals that name a PoB path: `file:line "literal"`. */
function pobPathLiterals(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const file of codeFiles()) {
    const hits = stringLiterals(fs.readFileSync(path.join(REPO, file), 'utf8'), file.endsWith('.lua'))
      .filter((l) => namesPobPath(l.value))
      .map((l) => `${file}:${l.line} ${JSON.stringify(l.value)}`);
    if (hits.length > 0) out.set(file, hits);
  }
  return out;
}

describe('AC-W169 (WU-172, D-530): no reader under src/, skills/ or scripts/ names a PoB source path but §6\'s', () => {
  it("the scanner finds a path in a literal, in JavaScript and Lua, and leaves comments and other words alone", () => {
    const js = [
      "// reads TreeData/0_5/tree.json in a comment",
      '/* Data/Bases/ring.lua in a block comment */',
      "const a = path.join(src, 'TreeData', v, 'tree.json');",
      'const b = `${src}/Data/Gems.lua`;',
      "const c = \"Modules/ConfigOptions.lua\";",
      "const d = 'GameVersions.lua';",
      "const e = 'data/league'; const f = 'Database'; const g = 'the Data folder';",
    ].join('\n');
    expect(stringLiterals(js, false).filter((l) => namesPobPath(l.value)).map((l) => [l.line, l.value])).toEqual([
      [3, 'TreeData'],
      [4, '${src}/Data/Gems.lua'],
      [5, 'Modules/ConfigOptions.lua'],
      [6, 'GameVersions.lua'],
    ]);
    const lua = ['-- LoadModule("Modules/Common") in a comment', '--[[ "Data/ModRunes.lua" ]]', 'local x = LoadModule("Modules/Common")', 'local y = [[TreeData/0_5]]', "local z = 'data'"].join('\n');
    expect(stringLiterals(lua, true).filter((l) => namesPobPath(l.value)).map((l) => [l.line, l.value])).toEqual([
      [3, 'Modules/Common'],
      [4, 'TreeData/0_5'],
    ]);
  });

  it("finds none outside the readers §6 keeps on PoB's source, each exempted by name", () => {
    const found = pobPathLiterals();
    const outside = [...found].filter(([file]) => !(file in EXEMPT) && !(file in EXEMPT_ALLOWED)).flatMap(([, hits]) => hits);
    expect(outside).toEqual([]);
    // The exemptions that name a PoB path still do; one that stopped comes off the list.
    expect(Object.keys(EXEMPT).filter((file) => !found.has(file))).toEqual([]);
    for (const file of [...Object.keys(EXEMPT), ...Object.keys(EXEMPT_ALLOWED).filter((f) => !f.includes('pin-compat') && !f.includes('pob-anchors'))]) {
      expect({ file, exists: fs.existsSync(path.join(REPO, file)) }).toEqual({ file, exists: true });
    }
  });

  it('the readers D-530 moved read the export: the tree service, the file reader, the overlay, the labels, the scripts', () => {
    const text = (file: string) => fs.readFileSync(path.join(REPO, file), 'utf8');
    for (const file of ['src/services/treeService.ts', 'src/services/fileReader.ts', 'src/services/leagueOverlay.ts', 'src/handlers/planHandlers.ts']) {
      expect({ file, export: /from ["']\.\.\/services\/pobData\.js["']|from ["']\.\/pobData\.js["']/.test(text(file)) }).toEqual({ file, export: true });
    }
    // No tree version literal in the tree service.
    expect(stringLiterals(text('src/services/treeService.ts'), false).filter((l) => /^\d+_\d+$/.test(l.value))).toEqual([]);
    for (const file of ['skills/game-knowledge/scripts/league-digest.mjs', 'skills/game-knowledge/scripts/overlay.mjs', 'skills/build-guide/scripts/check-run.mjs']) {
      expect({ file, export: /pob-data\.mjs['"]/.test(text(file)) || /pinRunesFromExport/.test(text(file)) }).toEqual({ file, export: true });
    }
  });
});

describe('AC-W169 (WU-172, D-530): TREE_JEWEL_SOCKETS is the committed profile\'s', () => {
  it("equals the latest tree's jewel sockets in data/pob/export-profile.json", () => {
    const profile = JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'pob', 'export-profile.json'), 'utf8')) as { jewelSockets: number[] };
    expect(profile.jewelSockets.length).toBeGreaterThan(0);
    expect([...TREE_JEWEL_SOCKETS]).toEqual(profile.jewelSockets);
  });
});

/** The tests that parsed PoB's data files for what the export holds, now reading it through the helper (D-530). */
const MOVED_TESTS = [
  'tests/integration/compileReadBack.test.ts',
  'tests/integration/compileSchema10Checks.test.ts',
  'tests/integration/compileSchema9Start.test.ts',
  'tests/integration/contract.test.ts',
  'tests/integration/pathTreeValidity.test.ts',
  'tests/integration/planChecks.test.ts',
  'tests/integration/researcherLookups.test.ts',
  'tests/integration/treeShape.test.ts',
  'tests/integration/treeState.test.ts',
  'tests/integration/treeVersionPolicy.test.ts',
  'tests/integration/weaponSetGroups.test.ts',
  'tests/static/amendment14GameData.test.ts',
  'tests/static/buildGuideAmendment13Docs.test.ts',
  'tests/static/leagueOverlay.test.ts',
  'tests/static/monsterModsTable.test.ts',
  'tests/static/patternLibraryEngine.test.ts',
  'tests/static/planReference.test.ts',
  'tests/static/pobGapsDefenceStudy.test.ts',
  'tests/static/referenceData.test.ts',
  'tests/static/rulesIndex.test.ts',
  'tests/static/socketTable.test.ts',
  'tests/unit/exchangeKinds.test.ts',
  'tests/unit/planFromBuildReader.test.ts',
  'tests/unit/referenceData.test.ts',
  'tests/unit/v1SkillSlots.test.ts',
  'tests/treeService.test.ts',
];

describe('AC-W169 (WU-172, D-530): the tests that parsed PoB source read the export through the helper', () => {
  it.each(MOVED_TESTS)('%s reads the export through tests/helpers/export.ts and parses none of the data files it holds', (file) => {
    const text = fs.readFileSync(path.join(REPO, file), 'utf8');
    if (file !== 'tests/treeService.test.ts') expect(text).toMatch(/from '\.\.\/helpers\/export'/);
    const literals = stringLiterals(text, false).map((l) => l.value);
    // The data files the export holds whole: a passive tree, the tree versions, the gems, the socketables, the quests.
    const data = literals.filter((v) => !/\s/.test(v)).filter((v) => /(^|\/)(tree\.json|GameVersions\.lua|Gems\.lua|ModRunes\.lua|QuestRewards\.lua)$/.test(v) || v === 'Bases');
    expect(data).toEqual([]);
  });
});
