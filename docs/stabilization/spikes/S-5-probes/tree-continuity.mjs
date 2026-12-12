// Node continuity between two PoB passive trees, read straight from their tree.lua files.
// usage: node tree-continuity.mjs <from/tree.lua> <to/tree.lua>
// Adapted from survey A's cmp2.js (spike S-5), which read LuaJIT+dkjson dumps of the same files.
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const [fromPath, toPath] = process.argv.slice(2);
if (!fromPath || !toPath) { console.error('usage: node tree-continuity.mjs <from/tree.lua> <to/tree.lua>'); process.exit(2); }
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const { parseLuaTable } = await import(pathToFileURL(path.join(here, 'luaparse.mjs')).href);
const load = (p) => parseLuaTable(fs.readFileSync(p, 'utf8'));
const a = load(fromPath), b = load(toPath);
const nodesOf = (t) => Object.fromEntries(Object.entries(t.nodes).filter(([, n]) => n && typeof n === 'object'));
const na = nodesOf(a), nb = nodesOf(b);

const list = (x) => (Array.isArray(x) ? x : Object.values(x || {}));
const classes = (t) => list(t.classes);
for (const [label, t] of [['from', a], ['to', b]]) {
  const cs = classes(t);
  const asc = cs.flatMap((c) => list(c.ascendancies).map((x) => x.name ?? x.id));
  const nodes = nodesOf(t);
  const sockets = Object.values(nodes).filter((n) => n.isJewelSocket).length;
  console.log(`${label}: nodes ${Object.keys(nodes).length}, classes ${cs.length} (${cs.map((c) => c.name).join(', ')}), ascendancies ${asc.length}, jewel sockets ${sockets}`);
}

const conn = (n) => list(n.connections).map((c) => String(c.id ?? c)).sort().join();
const ids = Object.keys(na), shared = ids.filter((k) => k in nb), gone = ids.filter((k) => !(k in nb)), added = Object.keys(nb).filter((k) => !(k in na));
let sameName = 0, sameNameStats = 0, samePos = 0, sameConn = 0, sameAll = 0;
for (const k of shared) {
  const p = na[k], q = nb[k];
  const sn = p.name === q.name, ss = JSON.stringify(list(p.stats)) === JSON.stringify(list(q.stats));
  const sp = p.group === q.group && p.orbit === q.orbit && p.orbitIndex === q.orbitIndex, sc = conn(p) === conn(q);
  sameName += sn; sameNameStats += sn && ss; samePos += sp; sameConn += sc; sameAll += sn && ss && sc;
}
console.log({ shared: shared.length, gone: gone.length, added: added.length, sameName, sameNameAndStats: sameNameStats, samePosition: samePos, sameConnections: sameConn, sameNameStatsConnections: sameAll });

const kind = (n) => (n.ascendancyName ? 'ascendancy' : n.isKeystone ? 'keystone' : n.isNotable ? 'notable' : n.isJewelSocket ? 'jewel' : n.isAttribute ? 'attribute' : n.classesStart ? 'start' : 'small');
const byKind = (list, nodes) => list.reduce((m, k) => { const q = kind(nodes[k]); m[q] = (m[q] || 0) + 1; return m; }, {});
console.log('gone by kind', byKind(gone, na));
console.log('added by kind', byKind(added, nb));

const renamed = shared.filter((k) => na[k].name !== nb[k].name);
console.log('renamed', renamed.length, renamed.slice(0, 15).map((k) => `${k}: ${na[k].name} -> ${nb[k].name}`));

const byName = (nodes) => { const m = new Map(); for (const [k, n] of Object.entries(nodes)) if (n.isNotable || n.isKeystone) { if (!m.has(n.name)) m.set(n.name, []); m.get(n.name).push(k); } return m; };
const ma = byName(na), mb = byName(nb); let kept = 0, moved = 0; const goneNames = [];
for (const [name, list] of ma) { const there = mb.get(name); if (!there) { goneNames.push(name); continue; } if (list.some((i) => there.includes(i))) kept++; else moved++; }
console.log(`notable/keystone names ${ma.size}: same id ${kept}, id moved ${moved}, name gone ${goneNames.length}`, goneNames.slice(0, 20));

const altStarts = (nodes) => Object.entries(nodes).filter(([, n]) => n.ascendancyName && !n.isAscendancyStart && list(n.connections).some((c) => nodes[c.id ?? c] && !nodes[c.id ?? c].ascendancyName)).map(([k, n]) => `${k}: ${n.name} [${n.ascendancyName}]`);
console.log('ascendancy nodes linked into the main tree (alternate starts): from', altStarts(na), 'to', altStarts(nb));
