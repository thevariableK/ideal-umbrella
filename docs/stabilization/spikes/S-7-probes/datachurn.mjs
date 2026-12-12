// Data-format churn across tags (S-7 §1.2). Read-only. Usage: node datachurn.mjs <pob-clone>   (needs origin/dev)
import { execFileSync } from 'node:child_process';
const repo = process.argv[2];
const TAGS = 'v0.13.0 v0.14.0 v0.15.0 v0.16.0 v0.17.0 v0.17.1 v0.18.0 v0.19.0 v0.20.0 v0.21.0 v0.21.1 v0.22.0 v0.23.0 v0.23.1 v0.24.0 v0.25.0 origin/dev'.split(' ');
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', maxBuffer: 1 << 30 });
const show = (t, p) => { try { return git('show', `${t}:${p}`); } catch { return ''; } };
const fieldSet = (text, re) => new Set([...text.matchAll(re)].map((m) => m[1]));
let prev = null;
for (const t of TAGS) {
  const cur = {};
  // Bases: key style and module style
  const ring = show(t, 'src/Data/Bases/ring.lua');
  cur.basesKey = /itemBases\["Metadata\//.test(ring) ? 'metadata-id' : 'name';
  cur.basesModule = /return function\(itemBases\)/.test(ring) ? 'returns fn' : (/local itemBases = \.\.\./.test(ring) ? 'varargs' : '?');
  cur.baseFields = fieldSet(ring, /^\t(\w+) = /gm);
  // Trees
  const trees = git('ls-tree', '--name-only', `${t}:src/TreeData`).split('\n').filter((x) => /^\d_\d+$/.test(x));
  cur.trees = trees;
  const newest = trees[trees.length - 1];
  cur.newestFiles = git('ls-tree', '--name-only', `${t}:src/TreeData/${newest}`).split('\n').filter((x) => /^tree\./.test(x));
  const gv = show(t, 'src/GameVersions.lua');
  cur.treeVersionList = (gv.match(/treeVersionList = \{([^}]*)\}/) || [])[1]?.replace(/\s/g, '');
  // Gems
  const gems = show(t, 'src/Data/Gems.lua');
  cur.gemKeyStyle = /^\t\["Metadata\/Items\/Gem/m.test(gems) ? 'metadata-id' : 'other';
  cur.gemCount = (gems.match(/^\t\["/gm) || []).length;
  cur.gemFields = fieldSet(gems, /^\t\t(\w+) = /gm);
  // ModRunes
  const runes = show(t, 'src/Data/ModRunes.lua');
  cur.runeFields = fieldSet(runes, /^\t\t\t?(\w+) = /gm);
  cur.runeNames = (runes.match(/^\t\["/gm) || []).length;
  // ConfigOptions vars
  const co = show(t, 'src/Modules/ConfigOptions.lua');
  cur.vars = fieldSet(co, /\{ ?var = "(\w+)"/g);
  cur.gates = fieldSet(co, /\b(if\w+) = /g);
  // Item text format markers written by BuildRaw
  const item = show(t, 'src/Classes/Item.lua');
  cur.rawMarkers = fieldSet(item, /t_insert\(rawLines, "([A-Z][\w ]+):/g);
  const diff = (a, b) => ({ add: [...b].filter((x) => !a.has(x)), rm: [...a].filter((x) => !b.has(x)) });
  const out = [`${t}: bases=${cur.basesKey}/${cur.basesModule} trees=${cur.trees.join(',')} newest(${newest})=${cur.newestFiles.join('+')} gems=${cur.gemCount}(${cur.gemKeyStyle}) runes=${cur.runeNames} vars=${cur.vars.size}`];
  if (prev) {
    for (const k of ['baseFields', 'gemFields', 'runeFields', 'vars', 'gates', 'rawMarkers']) {
      const d = diff(prev[k], cur[k]);
      if (d.add.length || d.rm.length) out.push(`   ${k}: +${d.add.length} [${d.add.slice(0, 12).join(' ')}] -${d.rm.length} [${d.rm.slice(0, 12).join(' ')}]`);
    }
    if (prev.treeVersionList !== cur.treeVersionList) out.push(`   treeVersionList: ${cur.treeVersionList}`);
  }
  console.log(out.join('\n'));
  prev = cur;
}
