// Function-level churn of PoB2 surfaces across release tags. Read-only on the clone.
// Usage: node churn.mjs <pob-clone> <out.json>   (a blobless clone of PathOfBuilding-PoE2 with its tags)
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';

const repo = process.argv[2];
const out = process.argv[3];
const TAGS = 'v0.13.0 v0.14.0 v0.15.0 v0.16.0 v0.17.0 v0.17.1 v0.18.0 v0.19.0 v0.20.0 v0.21.0 v0.21.1 v0.22.0 v0.23.0 v0.23.1 v0.24.0 v0.25.0'.split(' ');
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', maxBuffer: 1 << 30 });
const blobCache = new Map();
function show(tag, p) {
  let id;
  try { id = git('rev-parse', `${tag}:${p}`).trim(); } catch { return null; }
  if (!blobCache.has(id)) blobCache.set(id, git('cat-file', 'blob', id));
  return blobCache.get(id);
}
const norm = (lines) => lines.map((l) => l.trim().replace(/\s+/g, ' ')).filter((l) => l !== '').join('\n');
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);

// Top-level function blocks: "function X(" / "local function X(" / "X = function(" ... up to the first "^end"
// and class constructors "newClass(...function(" ... up to "^end)".
function functions(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  const res = {};
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    let m = l.match(/^(?:local\s+)?function\s+([\w.:]+)\s*\(/) || l.match(/^(?:local\s+)?([\w.:\[\]"]+)\s*=\s*function\s*\(/);
    let name = m && m[1];
    let endRe = /^end\b/;
    if (!name && /^(local\s+\w+\s*=\s*)?newClass\(/.test(l) && /function\s*\(/.test(l)) { name = '<ctor>'; endRe = /^end\)/; }
    if (!name) { i++; continue; }
    if (/\bend\s*\)?\s*$/.test(l) && /^\S/.test(l) && l.trim().split(/\s+/).length > 3 && /function.*\)\s.*end\s*\)?$/.test(l)) {
      res[name] = { sha: sha(norm([l])), n: 1 }; i++; continue; // one-liner
    }
    let j = i + 1;
    while (j < lines.length && !endRe.test(lines[j])) j++;
    const body = lines.slice(i, j + 1);
    let key = name; let k = 2;
    while (res[key]) key = `${name}#${k++}`;
    res[key] = { sha: sha(norm(body)), n: body.length, start: i + 1 };
    i = j + 1;
  }
  return res;
}

const FILES = {
  headless: ['src/HeadlessWrapper.lua', 'src/_SimpleGraphic.def.lua'],
  classes: ['ItemsTab', 'SkillsTab', 'ConfigTab', 'TreeTab', 'PassiveSpec', 'CalcsTab', 'Item', 'PassiveTree', 'ImportTab', 'TradeQuery', 'TradeQueryGenerator', 'TradeQueryRequests', 'TradeHelpers', 'TradeQueryRateLimiter'].map((c) => `src/Classes/${c}.lua`),
  modules: ['Build', 'Calcs', 'CalcSetup', 'CalcPerform', 'CalcOffence', 'CalcDefence', 'CalcActiveSkill', 'CalcTriggers', 'CalcTools', 'Common', 'ConfigOptions', 'Data', 'ItemTools', 'Main', 'ModParser', 'StatDescriber'].map((m) => `src/Modules/${m}.lua`),
};
const allFiles = [...FILES.headless, ...FILES.classes, ...FILES.modules];

const perTag = {};
for (const tag of TAGS) {
  perTag[tag] = {};
  for (const f of allFiles) {
    const t = show(tag, f);
    if (t === null) continue;
    perTag[tag][f] = { lines: t.split('\n').length, sha: sha(t.replace(/\r/g, '')), funcs: functions(t) };
  }
}

// numstat per interval
const intervals = [];
for (let i = 1; i < TAGS.length; i++) {
  const a = TAGS[i - 1], b = TAGS[i];
  const ns = {};
  for (const line of git('diff', '--numstat', a, b, '--', ...allFiles).split('\n').filter(Boolean)) {
    const [add, del, p] = line.split('\t');
    ns[p] = { add: +add, del: +del };
  }
  const fileDiff = {};
  for (const f of allFiles) {
    const A = perTag[a][f], B = perTag[b][f];
    if (!A && !B) continue;
    const fa = A ? A.funcs : {}, fb = B ? B.funcs : {};
    const changed = [], added = [], removed = [];
    for (const k of Object.keys(fb)) { if (!fa[k]) added.push(k); else if (fa[k].sha !== fb[k].sha) changed.push(k); }
    for (const k of Object.keys(fa)) if (!fb[k]) removed.push(k);
    fileDiff[f] = { exists: [!!A, !!B], numstat: ns[f] || { add: 0, del: 0 }, changed, added, removed, nfuncs: Object.keys(fb).length };
  }
  intervals.push({ from: a, to: b, files: fileDiff });
}
fs.writeFileSync(out, JSON.stringify({ tags: TAGS, intervals, funcs: Object.fromEntries(Object.entries(perTag['v0.25.0']).map(([f, v]) => [f, Object.keys(v.funcs)])) }, null, 1));
console.error('written', out);
