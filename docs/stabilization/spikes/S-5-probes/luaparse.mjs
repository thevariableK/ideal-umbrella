// A minimal parser for PoB's TreeData/<v>/tree.lua: `return { ... }` of tables, strings, numbers, booleans.
import fs from 'fs';
export function parseLuaTable(src) {
  let i = 0;
  const ws = () => { for (;;) { const c = src.charCodeAt(i); if (c === 32 || c === 9 || c === 10 || c === 13) i++; else if (c === 45 && src.charCodeAt(i + 1) === 45) { while (i < src.length && src[i] !== '\n') i++; } else break; } };
  const fail = (m) => { throw new Error(`${m} at ${i}: ${JSON.stringify(src.slice(i, i + 40))}`); };
  const str = () => { const q = src[i++]; let out = ''; let start = i; for (;;) { const c = src[i]; if (c === undefined) fail('unterminated string'); if (c === q) { out += src.slice(start, i); i++; return out; } if (c === '\\') { out += src.slice(start, i); const e = src[i + 1]; i += 2; if (e === 'n') out += '\n'; else if (e === 't') out += '\t'; else if (e === 'r') out += '\r'; else if (/[0-9]/.test(e)) { let d = e; while (d.length < 3 && /[0-9]/.test(src[i])) d += src[i++]; out += String.fromCharCode(Number(d)); } else out += e; start = i; } else i++; } };
  const num = () => { const m = /^-?(?:0x[0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(src.slice(i, i + 64)); if (!m) fail('bad number'); i += m[0].length; return Number(m[0]); };
  const name = () => { const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i, i + 128)); if (!m) fail('bad name'); i += m[0].length; return m[0]; };
  const value = () => { ws(); const c = src[i]; if (c === '{') return table(); if (c === '"' || c === "'") return str(); if (c === '-' || c === '.' || (c >= '0' && c <= '9')) return num(); const n = name(); if (n === 'true') return true; if (n === 'false') return false; if (n === 'nil') return null; fail('unexpected name ' + n); };
  const table = () => { i++; const keys = []; const vals = []; let auto = 1; for (;;) { ws(); if (src[i] === '}') { i++; break; } let key; if (src[i] === '[') { i++; key = value(); ws(); if (src[i] !== ']') fail('expected ]'); i++; ws(); if (src[i] !== '=') fail('expected ='); i++; } else { const save = i; const m = /^[A-Za-z_][A-Za-z0-9_]*\s*=(?!=)/.exec(src.slice(i, i + 140)); if (m) { key = name(); ws(); i++; } else { i = save; key = auto++; } } keys.push(key); vals.push(value()); ws(); if (src[i] === ',' || src[i] === ';') i++; } 
    const isArray = keys.length > 0 && keys.every((k, n) => k === n + 1);
    if (isArray) return vals; const o = {}; keys.forEach((k, n) => { o[String(k)] = vals[n]; }); return o; };
  ws(); if (src.startsWith('return', i)) i += 6; ws(); const v = value(); ws(); if (i !== src.length) fail('trailing input'); return v;
}
if (process.argv[1] && process.argv[1].endsWith('luaparse.mjs')) {
  const t0 = performance.now(); const text = fs.readFileSync(process.argv[2], 'utf8'); const t1 = performance.now();
  const tree = parseLuaTable(text); const t2 = performance.now();
  console.log(`read ${(t1 - t0).toFixed(0)} ms, parse ${(t2 - t1).toFixed(0)} ms, nodes ${Object.keys(tree.nodes).length}, heap ${(process.memoryUsage().heapUsed / 1e6).toFixed(0)} MB`);
  if (process.argv[3]) { // compare with dkjson's conversion
    const ref = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
    let diffs = 0; const eq = (a, b, p) => { if (typeof a === 'number' && typeof b === 'number') { if (Math.abs(a - b) > 1e-9 * Math.max(1, Math.abs(a))) { if (diffs++ < 5) console.log('num', p, a, b); } return; } if (a && b && typeof a === 'object' && typeof b === 'object') { if (Array.isArray(a) !== Array.isArray(b)) { if (Object.keys(a).length || Object.keys(b).length) { if (diffs++ < 5) console.log('shape', p); } return; } const ks = new Set([...Object.keys(a), ...Object.keys(b)]); for (const k of ks) eq(a[k], b[k], p + '.' + k); return; } if (a !== b) { if (diffs++ < 5) console.log('val', p, a, b); } };
    for (const k of ['nodes', 'classes', 'groups', 'jewelSlots', 'constants']) eq(tree[k], ref[k], k);
    console.log('differences from dkjson conversion:', diffs);
  }
}
