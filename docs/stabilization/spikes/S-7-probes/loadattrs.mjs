// What each Load function reads (attributes, element names), per ref; prints additions and removals (S-7 §1.4).
// Read-only. Usage: node loadattrs.mjs <pob-clone> [ref ...]
// With no refs it walks every tag from v0.13.0 to v0.25.0, then origin/dev. S4's early sample was
// v0.1.0 v0.3.0 v0.5.0 v0.7.0 v0.9.0 v0.11.0 v0.12.2 v0.13.0.
import { execFileSync } from 'node:child_process';
const repo = process.argv[2];
const DEFAULT = 'v0.13.0 v0.14.0 v0.15.0 v0.16.0 v0.17.0 v0.17.1 v0.18.0 v0.19.0 v0.20.0 v0.21.0 v0.21.1 v0.22.0 v0.23.0 v0.23.1 v0.24.0 v0.25.0 origin/dev';
const TAGS = process.argv.length > 3 ? process.argv.slice(3) : DEFAULT.split(' ');
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', maxBuffer: 1 << 30 });
const show = (t, p) => { try { return git('show', `${t}:${p}`); } catch { return ''; } };
const TARGETS = [
  ['src/Classes/ItemsTab.lua', /^function ItemsTabClass:Load\(|^local function loadWeaponSet/],
  ['src/Classes/SkillsTab.lua', /^function SkillsTabClass:(Load|LoadSkill)\(/],
  ['src/Classes/ConfigTab.lua', /^function ConfigTabClass:Load\(/],
  ['src/Classes/TreeTab.lua', /^function TreeTabClass:Load\(/],
  ['src/Classes/PassiveSpec.lua', /^function PassiveSpecClass:Load\(/],
  ['src/Modules/Build.lua', /^function buildMode:(Load|LoadDB)\(/],
  ['src/Classes/CalcsTab.lua', /^function CalcsTabClass:Load\(/],
];
function bodies(text, re) {
  const lines = text.replace(/\r/g, '').split('\n'); const out = [];
  for (let i = 0; i < lines.length; i++) if (re.test(lines[i])) { let j = i + 1; while (j < lines.length && !/^end\b/.test(lines[j])) j++; out.push(lines.slice(i, j + 1).join('\n')); i = j; }
  return out.join('\n');
}
const reads = (b) => new Set([...b.matchAll(/attrib\.(\w+)|attrib\["([^"]+)"\]|elem == "(\w+)"/g)].map((m) => m[1] || m[2] || `<${m[3]}>`));
let prev = {};
for (const t of TAGS) {
  const lines = [];
  for (const [f, re] of TARGETS) {
    const s = reads(bodies(show(t, f), re));
    if (prev[f]) {
      const add = [...s].filter((x) => !prev[f].has(x)), rm = [...prev[f]].filter((x) => !s.has(x));
      if (add.length || rm.length) lines.push(`  ${f.split('/').pop()}: +[${add.join(' ')}] -[${rm.join(' ')}]`);
    } else lines.push(`  ${f.split('/').pop()}: ${s.size} reads`);
    prev[f] = s;
  }
  if (lines.length) console.log(t + '\n' + lines.join('\n'));
}
