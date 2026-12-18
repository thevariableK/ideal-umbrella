/**
 * AC-W176's static half (D-534, C-72, amendment 17 §11): tests reach PoB only through the bridge's exposed surface.
 *
 * The test action that runs arbitrary Lua in the engine is named only by the files of the exception list below, each
 * for its reason; every other test reads PoB through the tool actions or TestOps (`pob-api/API/TestOps.lua`,
 * `tests/helpers/testOps.ts`). A file names it "in code" when the name is left after its comments are cut (`//` and
 * `/* *\/` in TypeScript and JavaScript, `--` and `--[[ ]]` in Lua). The vanilla probes (`gen-golden-stat-fields.lua`,
 * the internals and compatibility probes) boot PoB on their own and never send it, so none of them is listed.
 */
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from '@jest/globals';

const REPO = path.resolve(__dirname, '..', '..');
const TESTS = path.join(REPO, 'tests');
/** The action's name, spelt so this file doesn't name it in code. */
const NAME = ['__test', 'eval'].join('_');

/** The files that may name the action in code, each with its reason. */
const EXCEPTIONS: Record<string, string> = {
  'tests/integration/parseFixes.test.ts':
    "D-509's retirement test of the parse fixes (PG-103): it turns the fix list off and runs the pin's own, unfixed parse",
  'tests/integration/pg109.test.ts': "D-509's retirement test of PG-109: it turns the patch off and runs the pin's own, unpatched code",
  'tests/integration/pg114.test.ts': "D-509's retirement test of PG-114: it turns the patch off and runs the pin's own, unpatched code",
  'tests/integration/pg117.test.ts': "D-509's retirement test of PG-117: it turns the patch off and runs the pin's own, unpatched code",
  'tests/integration/pg118.test.ts': "D-509's retirement test of PG-118: it turns the patch off and runs the pin's own, unpatched code",
  'tests/integration/pg119.test.ts': "D-509's retirement test of PG-119: it turns the patch off and runs the pin's own, unpatched code",
  'tests/integration/pg123.test.ts': "D-509's retirement test of PG-123: it turns the patch off and runs the pin's own, unpatched code",
  'tests/integration/pg126.test.ts': "D-509's retirement test of PG-126: it turns the patch off and runs the pin's own, unpatched code",
  'tests/integration/patches.test.ts':
    "D-509's patch frame, which the retirement tests rely on: it reads and toggles the patch modules themselves, also on a copy of the bridge with a broken entry",
  'tests/integration/protocol.lua.test.ts':
    'C-2 (AC-E2): it tests the action itself, its reply and its UNKNOWN_ACTION without POB_API_TEST_ACTIONS',
};

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' || e.name === 'fixtures' ? [] : walk(p);
    return /\.(ts|js|mjs|cjs|lua)$/.test(e.name) ? [p] : [];
  });
}

/** The file's text with its comments cut. */
function code(file: string): string {
  const text = fs.readFileSync(file, 'utf8');
  if (file.endsWith('.lua')) return text.replace(/--\[(=*)\[[\s\S]*?\]\1\]/g, '').replace(/--.*$/gm, '');
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

const rel = (file: string) => path.relative(REPO, file).split(path.sep).join('/');

describe('AC-W176 (WU-176, D-534): only the listed test files name the Lua-running test action in code', () => {
  const naming = walk(TESTS)
    .filter((file) => code(file).includes(NAME))
    .map(rel)
    .sort();

  it('AC-W176: every test file that names it in code is on the exception list', () => {
    expect(naming.filter((file) => !(file in EXCEPTIONS))).toEqual([]);
  });

  it('AC-W176: every exception still names it in code, and gives its reason', () => {
    for (const [file, reason] of Object.entries(EXCEPTIONS)) {
      expect({ file, names: naming.includes(file), reason: reason.length > 20 }).toEqual({ file, names: true, reason: true });
    }
  });

  it('AC-W176: the comment cutter keeps code and cuts comments', () => {
    const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'test-eval-'));
    try {
      const ts = path.join(tmp, 'a.ts');
      fs.writeFileSync(ts, `/** ${NAME} */\n// ${NAME}\nconst url = 'http://x'; call('${NAME}');\n`);
      expect(code(ts)).toContain(`call('${NAME}')`);
      fs.writeFileSync(ts, `/** ${NAME} */\n// ${NAME}\nconst x = 1;\n`);
      expect(code(ts)).not.toContain(NAME);
      const lua = path.join(tmp, 'a.lua');
      fs.writeFileSync(lua, `-- ${NAME}\n--[[ ${NAME} ]]\nlocal x = 1\n`);
      expect(code(lua)).not.toContain(NAME);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
