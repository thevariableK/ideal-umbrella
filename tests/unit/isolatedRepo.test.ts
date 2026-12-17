/**
 * AC-W183 (WU-180, amendment 17 §15, D-538): the shake-down's isolated repository, `scripts/isolated-repo.mjs`.
 *
 * - The left-out paths: the design, S-5…S-8, amendment 17, `docs/upgrades/`, the script and this test.
 * - The spine's hold-back: an added row of amendment 17's ids becomes "held back during the shake-down", D-536's and
 *   D-537's rows and §1.7 stay, an added prose passage leaves one marker line, a changed passage that carries amendment
 *   17 gets its old text back, a changed row keeps its new text less its amendment-17 parts, and a changed passage that
 *   carries none (a citation by anchor) keeps its new text.
 * - The work-log is cut at amendment 17's approval; the anchors' list loses its left-out entries, its layout kept.
 * - The tool-log check lists a path outside the folder, a search with no path, a shell command that never enters the
 *   folder and a git command reaching another repository, and allows the folder, the toolchain and the temporary folder
 *   (the last listed apart).
 * The script is an ES module, run in a child node; nothing here touches git or the file system.
 */
import { describe, it, expect } from '@jest/globals';
import { spawnSync } from 'child_process';
import path from 'path';
import { pathToFileURL } from 'url';

const REPO = path.resolve(__dirname, '..', '..');
const SCRIPT = pathToFileURL(path.join(REPO, 'scripts', 'isolated-repo.mjs')).href;

function run(body: string): unknown {
  const code = `import * as m from ${JSON.stringify(SCRIPT)};\nconst out = await (async () => { ${body} })();\nprocess.stdout.write(JSON.stringify(out));`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', env: { PATH: path.dirname(process.execPath), SYSTEMROOT: process.env.SYSTEMROOT ?? '' } });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}

describe('the left-out paths (a17 §15)', () => {
  it('leaves out the design, S-5…S-8, amendment 17, docs/upgrades/ and the script, and keeps the rest', () => {
    const paths = [
      'docs/design/2026-12-12-pob-upgrades.md', 'docs/stabilization/spikes/S-5-pin-v0.25.0-surveys.md',
      'docs/stabilization/spikes/S-7-probes/churn.mjs', 'docs/stabilization/spikes/S-8-upgrades-design-review.md',
      'docs/build-guide/spec/amendment-17-cheap-upgrades.md', 'docs/upgrades/README.md', 'docs/upgrades/scoring-key.md',
      'scripts/isolated-repo.mjs', 'tests/unit/isolatedRepo.test.ts',
      'docs/stabilization/spikes/S-2-pin-v0.23.1.md', 'docs/build-guide/spec/amendment-16-pieces-and-launch.md',
      'docs/design/2026-10-18-skill-split.md', 'CLAUDE.md', 'scripts/pin-upgrade.mjs', 'docs/spec/README.md',
    ];
    expect(run(`return ${JSON.stringify(paths)}.filter(m.isLeftOut);`)).toEqual(paths.slice(0, 9));
  });
});

describe("the spine's hold-back", () => {
  const OLD = [
    '# spine', 'Status: Folded through amendment 16.', '', '| ID | Decision | Status |', '|---|---|---|',
    '| D-525 | the documents | approved |', '| D-509 | the fix policy, see the old cite | approved |', '',
    '## 1. State', 'old prose, an old cite.', 'end',
  ];
  const NEW = [
    '# spine', 'Status: Folded through amendment 17 (approved; as built through 16 and amendment 17\'s M-31).', '',
    '| ID | Decision | Status |', '|---|---|---|', '| D-525 | the documents | approved |',
    '| D-509 | the fix policy, see the new cite | approved<br>**amended by D-536 (amendment 17)**: patch first |',
    '| D-526 | the strategy | approved |', '| D-536 | the procedure | approved |', '| D-537 | the steps | approved |', '',
    '## 1. State', 'new prose, a new cite.', 'The shake-down ports v0.24.0.', '',
    '### 1.7 Upgrade records (D-536, C-73)', '', '| Upgrade | Status |', '|---|---|', '', 'end',
  ];

  it('holds back what amendment 17 added, keeps D-536, D-537 and §1.7, and keeps M-31\'s anchors', () => {
    // The hunks as `git diff -U0` gives them for OLD → NEW.
    const hunks = [
      { oldStart: 2, oldLines: [OLD[1]], newStart: 2, newLines: [NEW[1]] },
      { oldStart: 7, oldLines: [OLD[6]], newStart: 7, newLines: NEW.slice(6, 10) },
      { oldStart: 10, oldLines: [OLD[9]], newStart: 13, newLines: NEW.slice(12, 19) },
    ];
    const out = run(`return m.redactSpine(${JSON.stringify(NEW.join('\n'))}, ${JSON.stringify(hunks)}).split('\\n');`) as string[];
    expect(out).toEqual([
      '# spine', 'Status: Folded through amendment 16.', '', '| ID | Decision | Status |', '|---|---|---|',
      '| D-525 | the documents | approved |',
      '| D-509 | the fix policy, see the new cite | approved |',
      '| D-526 | held back during the shake-down | |', '| D-536 | the procedure | approved |', '| D-537 | the steps | approved |', '',
      '## 1. State', 'old prose, an old cite.',
      '### 1.7 Upgrade records (D-536, C-73)', '', '| Upgrade | Status |', '|---|---|', '', 'end',
    ]);
  });

  it('keeps a changed passage that carries no amendment-17 text, and marks a dropped prose insertion', () => {
    const NEW2 = ['a', 'see a new cite', 'b', 'M-32 is the shake-down.', 'c'];
    const hunks = [
      { oldStart: 2, oldLines: ['see an old cite'], newStart: 2, newLines: [NEW2[1]] },
      { oldStart: 3, oldLines: [], newStart: 4, newLines: [NEW2[3]] },
    ];
    expect(run(`return m.redactSpine(${JSON.stringify(NEW2.join('\n'))}, ${JSON.stringify(hunks)}).split('\\n');`)).toEqual([
      'a', 'see a new cite', 'b', '(held back during the shake-down)', 'c',
    ]);
  });

  it('names amendment 17 by its ids, its releases and its name, and not by an older id', () => {
    expect(run(`return ['D-526', 'D-545', 'D-536', 'C-67', 'WU-197', 'AC-W200', 'R-144', 'HG-43', 'M-35', 'D-525', 'C-66', 'WU-168', 'HG-39', 'M-30', 'AC-W162'].map(m.isHeldId);`))
      .toEqual([true, true, false, true, true, true, true, true, true, false, false, false, false, false, false]);
    expect(run(`return ['| AC-W183 | x |', '| **D-526** | x |', 'prose'].map(m.rowId);`)).toEqual(['AC-W183', 'D-526', null]);
    expect(run(`return ['v0.25.0 lands', 'a17 §15', 'the shake-down', 'D-536 row', 'AC-W190 holds', 'D-506 renumbered', 'AC-W99', 'plain text'].map(m.carriesHeld);`))
      .toEqual([true, true, true, true, true, false, false, false]);
  });

  it('parses git diff -U0 hunks', () => {
    const diff = '@@ -3 +3,2 @@ ctx\n-old\n+new1\n+new2\n@@ -10,0 +12 @@\n+added\n';
    expect(run(`return m.parseHunks(${JSON.stringify(diff)});`)).toEqual([
      { oldStart: 3, oldLines: ['old'], newStart: 3, newLines: ['new1', 'new2'] },
      { oldStart: 10, oldLines: [], newStart: 12, newLines: ['added'] },
    ]);
  });
});

describe('the work-log and the anchors list', () => {
  it('cuts the work-log at amendment 17\'s approval', () => {
    const text = '# log\n\n## 2026-11-09: M-30\nx\n\n## 2026-12-12: amendment 17 approved: cheap upgrades\ny\n';
    expect(run(`return m.cutWorklog(${JSON.stringify(text)});`)).toBe('# log\n\n## 2026-11-09: M-30\nx\n');
  });

  it("drops the anchors list's left-out entries and keeps its layout", () => {
    const text = '{\n  "maintained": [\n    "docs/a.md",\n    "docs/build-guide/spec/amendment-17-cheap-upgrades.md"\n  ],\n  "history": [\n    "docs/upgrades/x.md",\n    "docs/b.md"\n  ]\n}\n';
    expect(run(`return m.dropLeftOutEntries(${JSON.stringify(text)});`)).toBe('{\n  "maintained": [\n    "docs/a.md"\n  ],\n  "history": [\n    "docs/b.md"\n  ]\n}\n');
  });
});

describe("the report's paths", () => {
  it("rewrites the checkout's path in any escaping, and cut short, to the folder's", () => {
    const texts = ['open E:\\\\Code\\\\wt\\\\up-v1\\\\vendor', 'at (E:\\\\Code\\\\wt\\\\up-…', 'E:/Code/wt/up-v1/src', 'E:\\Code\\keep\\tools'];
    expect(run(`const re = m.checkoutPathPattern('E:\\\\Code\\\\wt\\\\up-v1'); return ${JSON.stringify(texts)}.map((t) => t.replace(re, 'D:/iso'));`))
      .toEqual(['open D:/iso\\\\vendor', 'at (D:/iso…', 'D:/iso/src', 'E:\\Code\\keep\\tools']);
  });
});

describe('the tool-log check', () => {
  it('lists paths outside the folder, searches with no path, unanchored shells and git reaching out', () => {
    const use = (name: string, input: Record<string, unknown>) => ({ message: { content: [{ type: 'tool_use', name, input }] } });
    const entries = [
      use('Read', { file_path: 'D:/iso/v1/src/a.ts' }),
      use('Read', { file_path: 'D:/work/repo/docs/upgrades/scoring-key.md' }),
      use('Grep', { pattern: 'x' }),
      use('Bash', { command: 'cd /d/iso/v1 && D:/tools/node/node.exe x.js' }),
      use('Bash', { command: 'ls docs' }),
      use('Bash', { command: 'cd /d/iso/v1 && git -C D:/work/repo log' }),
      use('Read', { file_path: 'T:/tmp/probe/out.json' }),
      use('Bash', { command: "cd /d/iso/v1 && sed -i 's/set:\\\\/x/' a && node -e 'r.replace(/E:\\\\\\\\[^ ]/, 1)'" }),
      { message: { content: [{ type: 'text', text: 'D:/work/repo is not a tool call' }] } },
    ];
    const r = run(`return m.scanLog(${JSON.stringify(entries)}, 'D:/iso/v1', { tools: 'D:/tools', temp: 'T:/tmp' });`) as Record<string, unknown[]>;
    expect(r.calls).toBe(8);
    expect((r.outside as string[]).map((s) => s.split(' ')[0])).toEqual(['D:/work/repo/docs/upgrades/scoring-key.md', 'D:/work/repo']);
    expect(r.temp).toHaveLength(1);
    expect(r.noPath).toHaveLength(1);
    expect(r.unanchoredShell).toEqual([expect.stringContaining('ls docs')]);
    expect(r.git).toEqual([expect.stringContaining('git -C')]);
  });

  it('lists a shell write that climbs out with ..; resolves .. in an absolute path (the v0.26.0 port\'s U-17 slip)', () => {
    const use = (name: string, input: Record<string, unknown>) => ({ message: { content: [{ type: 'tool_use', name, input }] } });
    const entries = [
      use('Bash', { command: "cd /d/iso/v1 && git log -1 --format=%B | sed 's/a/b/' > ../msg.txt; rm -f ../msg.txt" }),
      use('Bash', { command: 'cd /d/iso/v1 && ls ..' }),
      use('Bash', { command: 'cd /d/iso/v1 && git diff HEAD~1..HEAD && node x.js ./a/b' }),
      use('Bash', { command: "cd /d/iso/v1/vendor/tmp/u18 && R=../../../tests/fixtures; cat ../u9/env.sh; cat > a.lua <<'EOF'\nlocal s = a .. b\nEOF" }),
      use('Bash', { command: 'cat ../x.txt' }),
      use('Write', { file_path: 'D:/iso/v1/../msg.txt' }),
      use('Read', { file_path: 'D:/iso/v1/src/./a.ts' }),
    ];
    const r = run(`return m.scanLog(${JSON.stringify(entries)}, 'D:/iso/v1', { tools: 'D:/tools', temp: 'T:/tmp' });`) as Record<string, unknown[]>;
    expect((r.parentRelative as string[]).map((s) => s.split(' (')[0])).toEqual([
      '../msg.txt -> d:/iso/msg.txt',
      '../msg.txt -> d:/iso/msg.txt',
      '.. -> d:/iso',
      '../x.txt',
    ]);
    expect((r.outside as string[]).map((s) => s.split(' ')[0])).toEqual(['D:/iso/v1/../msg.txt']);
  });
});
