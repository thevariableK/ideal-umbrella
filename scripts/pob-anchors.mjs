#!/usr/bin/env node
// scripts/pob-anchors.mjs: citations of PoB by anchor (D-532, C-70, amendment 17 §9 and Appendix A.5).
//
// Maintained text cites PoB by anchor, never by a bare line number:
//
//   cite    := '`pob:' file '#' anchor '`' ( '[:' line ( '-' line )? ']' )?
//   file    := a path under PoB's src/ (`Modules/CalcSetup.lua`)
//   anchor  := function | key | '"' fragment '"' | ( function | key ) '>"' fragment '"'
//
// for example `pob:Classes/ItemsTab.lua#ItemsTabClass:Load`, `pob:Data/Misc.lua#data.monsterLifeTable`[:7],
// `pob:Classes/TradeQueryRequests.lua#"local maxRecursion = 5"`[:112] or
// `pob:Classes/ItemsTab.lua#ItemsTabClass:Save>"item:BuildAndParseRaw("`. The part in brackets is the rendered line,
// written only where the text shows one. The last form, a scoped fragment, is this script's addition to Appendix A.5's
// grammar: a line whose text repeats in the file is found inside the function or key that holds it. How an anchor resolves, in a Lua file read with PoB's own lexical rules (strings, long
// strings and comments skipped):
//
// - **fragment** (`"…"`): the text between the first and the last quote, which may itself hold quotes but no
//   backtick, matched as is (line endings read as LF) against the whole file; it must occur exactly once, and it
//   resolves to the line where it starts. It works in any file, Lua or not.
// - **scoped fragment** (`<function or key>>"…"`): the function or key resolves first (as below), then the fragment
//   must occur exactly once between the start of its first line and the end of its last; it resolves to that line.
// - **function**: a definition's name as PoB writes it: `function <name>(`, `local function <name>(`, or
//   `<name> = function(` (a statement's target, `a.b`, or a table field's key, `b`); `<name>` keeps PoB's `.` and `:`
//   (`ItemsTabClass:Load`, `calcs.initEnv`). It resolves to the line of the definition, and its span runs to the
//   `end` that closes it.
// - **key**: a dotted data path, each segment a name or an integer: the target of an assignment
//   (`data.monsterLifeTable = …`, `skills["SparkPlayer"] = …` as `skills.SparkPlayer`), or a field inside a table
//   constructor that a keyed path reaches (`nodes.26282.stats` in `TreeData/0_5/tree.lua`, from `return { nodes = {
//   [26282] = { stats = {`). A positional entry of a list has no key, so nothing inside it is a key. It resolves to the
//   line where the key is written; its span runs to the closing `}` or `end` of a table or function value, else the
//   key's own line.
//
// A function name and a key path are looked up together: every definition named so and every key at that path count,
// one per line. An anchor resolves when it names exactly one line; none is "doesn't resolve", more is "resolves N
// times". A rendered `[:a]` is right when `a` is that line. A rendered range `[:a-b]` is right when `a` is that line,
// `b >= a`, and, for a function or a key, `b` is inside its span; `render` moves both ends by the same amount, so a
// range keeps its length.
//
// The two lists, by path, are in scripts/pob-anchors.json (C-70): `maintained` (anchors checked, and no `file:line`
// cite of PoB left) and `history` (stamped with the pin they read, and no longer checked). A history file carries the
// stamp in its first five lines: `Read at PoB2 <tag> (<commit>); its PoB citations are not maintained.`, inside a
// comment in a code file. Any other file that cites PoB (an anchor or a `file:line` cite) must carry the stamp; no file
// may be on both lists. `outside` names what isn't scanned at all, each with its reason; `examples` names a `file:line`
// text a maintained file shows as an example of a run's own cite form (not a cite of ours), by path and text.
// A code file (.lua, .ts, .mjs, .cjs, .js) is read in its comments only: a string literal is output, not a cite.
// Two `file:line` forms stay: a whole `"ref": "<file>:<lines>"`, a C-30 `pob-data` tag's value that the tools copy
// as it stands, and a listed example.
//
// Usage:
//   node scripts/pob-anchors.mjs check  [--src <dir>] [--repo <dir>] [--json] [file…]
//   node scripts/pob-anchors.mjs render [--src <dir>] [--repo <dir>] [--write] [file…]
//   node scripts/pob-anchors.mjs resolve [--src <dir>] [--json] <file#anchor>…
//   node scripts/pob-anchors.mjs lines  [--src <dir>] [--repo <dir>] [--json] [file…]
//   --src  PoB's src/ (default <repo>/vendor/PathOfBuilding-PoE2/src); --repo the repository root (default this one).
//   With files (repository-relative or absolute), `check` and `render` read only those, as maintained files; without,
//   `check` reads the lists and the whole repository and `render` the maintained files.
//   `render` without --write prints each rendered line it would change; with --write it rewrites them.
//   `resolve` prints each anchor's line, span and text (the tests' helper, tests/helpers/pobAnchor.ts, calls it).
//   `lines` lists each place a test (tests/**/*.ts, fixtures aside) indexes a PoB file by a literal line number
//   (AC-W173): a `file:line` cite in its code, a call given a PoB file and a number, a literal index or slice on a
//   line that reads the pin (testLines states the rules).
// Exit codes: 0 all good; 1 a problem, each named with its file and position; 2 usage, or a list that can't be read.
// `check` runs in the static tests (tests/static/pobAnchors.test.ts); `render --write` then `check` at each upgrade.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const LISTS_FILE = 'scripts/pob-anchors.json';

// ---------------------------------------------------------------------------------------------------------------
// The Lua index: definitions and keys
// ---------------------------------------------------------------------------------------------------------------

const KEYWORDS = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'goto', 'if', 'in',
  'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while']);
const OPS3 = ['...'];
const OPS2 = ['==', '~=', '<=', '>=', '..', '::', '//', '<<', '>>'];
const LUA_ESCAPES = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', f: '\f', v: '\v', '\\': '\\', '"': '"', "'": "'", '\n': '\n' };

/** Lua's tokens, comments dropped: {t: 'name'|'kw'|'str'|'num'|'op', v, line}. */
export function luaTokens(text) {
  const out = [];
  const n = text.length;
  let i = 0;
  let line = 1;
  const longLevel = (at) => {
    const m = /^\[(=*)\[/.exec(text.slice(at, at + 64));
    return m ? m[1].length : -1;
  };
  const skipLong = (at, level) => {
    const close = `]${'='.repeat(level)}]`;
    const e = text.indexOf(close, at);
    const end = e < 0 ? n : e + close.length;
    for (let k = at; k < end; k++) if (text.charCodeAt(k) === 10) line += 1;
    return end;
  };
  while (i < n) {
    const c = text[i];
    if (c === '\n') { line += 1; i += 1; continue; }
    if (c === ' ' || c === '\t' || c === '\r' || c === '\f' || c === '\v') { i += 1; continue; }
    if (c === '-' && text[i + 1] === '-') {
      const level = text[i + 2] === '[' ? longLevel(i + 2) : -1;
      if (level >= 0) { i = skipLong(i + 2, level); continue; }
      const e = text.indexOf('\n', i);
      i = e < 0 ? n : e;
      continue;
    }
    if (c === '[' && longLevel(i) >= 0) {
      const level = longLevel(i);
      const at = line;
      const start = i + level + 2;
      const end = skipLong(i, level);
      let v = text.slice(start, Math.max(start, end - level - 2));
      if (v.startsWith('\n')) v = v.slice(1);
      out.push({ t: 'str', v, line: at });
      i = end;
      continue;
    }
    if (c === '"' || c === "'") {
      const at = line;
      let j = i + 1;
      let v = '';
      while (j < n && text[j] !== c) {
        if (text[j] === '\\') {
          const d = text[j + 1];
          if (d === '\n') line += 1;
          v += LUA_ESCAPES[d] ?? d ?? '';
          j += 2;
          continue;
        }
        if (text[j] === '\n') break;
        v += text[j];
        j += 1;
      }
      out.push({ t: 'str', v, line: at });
      i = j + 1;
      continue;
    }
    const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(text.slice(i, i + 256));
    if (name) {
      out.push({ t: KEYWORDS.has(name[0]) ? 'kw' : 'name', v: name[0], line });
      i += name[0].length;
      continue;
    }
    const num = /^(?:0[xX][0-9A-Fa-f.]+(?:[pP][+-]?\d+)?|\d*\.?\d+(?:[eE][+-]?\d+)?)/.exec(text.slice(i, i + 64));
    if (num && num[0].length > 0 && /\d/.test(num[0])) {
      out.push({ t: 'num', v: num[0], line });
      i += num[0].length;
      continue;
    }
    const three = text.slice(i, i + 3);
    const two = text.slice(i, i + 2);
    const op = OPS3.includes(three) ? three : OPS2.includes(two) ? two : c;
    out.push({ t: 'op', v: op, line });
    i += op.length;
  }
  return out;
}

/** A literal key's text: a string's value, or an integer as written; else null. */
function literalKey(tok) {
  if (!tok) return null;
  if (tok.t === 'str') return tok.v;
  if (tok.t === 'num' && /^\d+$/.test(tok.v)) return tok.v;
  return null;
}

/**
 * The target before an `=` at token index `eq`: {segments, written, line} or null. Inside a table constructor it is the
 * field's key (a name or a `[literal]`) under the table's own path; at statement level it is the assignment's target,
 * a name followed by `.name` or `[literal]` parts.
 */
function targetBefore(toks, eq, top) {
  if (top && top.type === 'table') {
    const k = toks[eq - 1];
    if (k && k.t === 'name' && !(toks[eq - 2] && toks[eq - 2].v === '.')) {
      return { segments: top.path ? [...top.path, k.v] : null, written: k.v, line: k.line };
    }
    if (k && k.v === ']' && toks[eq - 3] && toks[eq - 3].v === '[') {
      const lit = literalKey(toks[eq - 2]);
      if (lit === null) return null;
      return { segments: top.path ? [...top.path, lit] : null, written: null, line: toks[eq - 3].line };
    }
    return null;
  }
  const segs = [];
  let j = eq - 1;
  let written = '';
  for (;;) {
    const k = toks[j];
    if (!k) return null;
    if (k.t === 'name') {
      segs.unshift(k.v);
      written = k.v + written;
      const p = toks[j - 1];
      if (p && p.v === '.' && toks[j - 2] && (toks[j - 2].t === 'name' || toks[j - 2].v === ']')) {
        written = `.${written}`;
        j -= 2;
        continue;
      }
      return { segments: segs, written, line: k.line };
    }
    if (k.v === ']' && toks[j - 2] && toks[j - 2].v === '[') {
      const lit = literalKey(toks[j - 1]);
      if (lit === null) return null;
      segs.unshift(lit);
      written = `[${toks[j - 1].t === 'str' ? JSON.stringify(lit) : lit}]${written}`;
      j -= 3;
      const p = toks[j];
      if (p && (p.t === 'name' || p.v === ']')) continue;
      return null;
    }
    return null;
  }
}

/**
 * A Lua file's definitions and keys: {defs: [{name, line, end}], keys: [{path, line, end}]}, `path` the key's segments
 * joined by `.`, `end` the last line of its span.
 */
export function indexLua(text) {
  const toks = luaTokens(text);
  const defs = [];
  const keys = [];
  const stack = [];
  const top = () => stack[stack.length - 1];
  let pendingKey = null; // a key whose value starts at the next token: a table or a function gives it a span
  for (let i = 0; i < toks.length; i++) {
    const tk = toks[i];
    const carried = pendingKey;
    pendingKey = null;
    if (tk.t === 'kw') {
      if (tk.v === 'function') {
        let j = i + 1;
        let name = '';
        while (toks[j] && toks[j].t === 'name') {
          name += toks[j].v;
          if (toks[j + 1] && (toks[j + 1].v === '.' || toks[j + 1].v === ':') && toks[j + 2] && toks[j + 2].t === 'name') {
            name += toks[j + 1].v;
            j += 2;
          } else {
            j += 1;
            break;
          }
        }
        const frame = { type: 'func', key: carried, def: null };
        if (name && toks[j] && toks[j].v === '(') {
          frame.def = { name, line: tk.line, end: tk.line };
          defs.push(frame.def);
          if (!(toks[i - 1] && toks[i - 1].v === 'local')) {
            const segments = name.split(/[.:]/);
            // `function a.b()` is also the key a.b; a method (`a:b`) is not a field anyone writes as data.
            if (!name.includes(':')) frame.key = { path: segments.join('.'), line: tk.line, end: tk.line };
            if (frame.key) keys.push(frame.key);
          }
        } else if (carried && carried.written) {
          frame.def = { name: carried.written, line: carried.line, end: tk.line };
          defs.push(frame.def);
        }
        stack.push(frame);
      } else if (tk.v === 'do' || tk.v === 'if' || tk.v === 'repeat') {
        stack.push({ type: tk.v === 'repeat' ? 'repeat' : 'block' });
      } else if (tk.v === 'end' || tk.v === 'until') {
        // An `end` closes the innermost open block; a stray table on the stack means broken source, so unwind it.
        while (stack.length && top().type === 'table') stack.pop();
        const f = stack.pop();
        if (f && f.type === 'func') {
          if (f.def) f.def.end = tk.line;
          if (f.key) f.key.end = tk.line;
        }
      }
      continue;
    }
    if (tk.t === 'op') {
      if (tk.v === '{') {
        // A file's returned table (`return {` at the top level) is the root: its fields' paths start at their own keys.
        const root = !carried && stack.length === 0 && toks[i - 1] && toks[i - 1].v === 'return';
        stack.push({ type: 'table', path: root ? [] : carried && carried.path !== null ? carried.path.split('.') : null, key: carried });
      } else if (tk.v === '}') {
        while (stack.length && top().type !== 'table') stack.pop();
        const t = stack.pop();
        if (t && t.key) t.key.end = tk.line;
      } else if (tk.v === '=') {
        const tg = targetBefore(toks, i, top());
        if (tg) {
          const rec = { path: tg.segments ? tg.segments.join('.') : null, written: tg.written, line: tg.line, end: tk.line };
          if (rec.path !== null) keys.push(rec);
          const next = toks[i + 1];
          if (next && (next.v === '{' || next.v === 'function')) pendingKey = rec;
          else {
            // A plain value: the key's span is its own line.
            rec.end = rec.line;
          }
        }
      }
    }
  }
  return { defs, keys };
}

// ---------------------------------------------------------------------------------------------------------------
// Resolving
// ---------------------------------------------------------------------------------------------------------------

/** Each line's start offset. */
function lineStarts(text) {
  const out = [0];
  for (let k = 0; k < text.length; k++) if (text.charCodeAt(k) === 10) out.push(k + 1);
  return out;
}

function lineOf(starts, offset) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= offset) lo = mid; else hi = mid - 1;
  }
  return lo + 1;
}

/** A resolver over one PoB tree, caching each file's text and index. */
export function makeResolver(src) {
  const files = new Map();
  const load = (rel) => {
    if (files.has(rel)) return files.get(rel);
    let entry = null;
    const abs = path.join(src, ...rel.split('/'));
    if (!rel.includes('..') && fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      const text = fs.readFileSync(abs, 'utf8').replace(/\r\n?/g, '\n');
      entry = { text, starts: lineStarts(text), lines: text.split('\n'), index: null };
    }
    files.set(rel, entry);
    return entry;
  };
  /**
   * {ok: true, kind, line, end, text} or {ok: false, problem, lines?}. `text` is the resolved line's text.
   */
  /** The lines a fragment occurs on, between two offsets. */
  const occurrences = (f, frag, from = 0, to = f.text.length) => {
    const hits = [];
    for (let at = f.text.indexOf(frag, from); at >= 0 && at + frag.length <= to; at = f.text.indexOf(frag, at + 1)) {
      const line = lineOf(f.starts, at);
      hits.push({ line, end: line });
    }
    return hits;
  };
  /** A function's or a key's lines: [{line, end}], one per line. */
  const named = (f, anchor) => {
    if (!f.index) f.index = indexLua(f.text);
    const byLine = new Map();
    let isFunction = false;
    for (const d of f.index.defs) if (d.name === anchor && !byLine.has(d.line)) { byLine.set(d.line, d.end); isFunction = true; }
    for (const k of f.index.keys) if (k.path === anchor && !byLine.has(k.line)) byLine.set(k.line, k.end);
    const hits = [...byLine].map(([line, end]) => ({ line, end: Math.max(line, end) })).sort((a, b) => a.line - b.line);
    return { kind: isFunction ? 'function' : 'key', hits };
  };
  const many = (file, hits) => ({ ok: false, problem: `resolves ${hits.length} times in ${file} (lines ${hits.map((h) => h.line).join(', ')})`, lines: hits.map((h) => h.line) });
  /**
   * {ok: true, kind, line, end, text} or {ok: false, problem, lines?}. `text` is the resolved line's text.
   */
  const resolve = (file, anchor) => {
    const f = load(file);
    if (!f) return { ok: false, problem: `doesn't resolve: no file ${file} in PoB's src/` };
    let kind;
    let hits;
    const scoped = /^([A-Za-z_][A-Za-z0-9_.:]*)>"([\s\S]*)"$/.exec(anchor);
    if (scoped) {
      kind = 'scoped';
      if (!/\.lua$/.test(file)) return { ok: false, problem: "doesn't resolve: a scoped fragment needs a Lua file" };
      const scope = named(f, scoped[1]);
      if (scope.hits.length === 0) return { ok: false, problem: `doesn't resolve: no function or key ${scoped[1]} in ${file}` };
      if (scope.hits.length > 1) return many(file, scope.hits);
      if (!scoped[2]) return { ok: false, problem: "doesn't resolve: an empty fragment" };
      const { line: from, end: to } = scope.hits[0];
      hits = occurrences(f, scoped[2], f.starts[from - 1], to < f.starts.length ? f.starts[to] : f.text.length);
      if (hits.length === 0) return { ok: false, problem: `doesn't resolve: no such text in ${scoped[1]} (${file}:${from}-${to})` };
    } else if (anchor.length >= 2 && anchor.startsWith('"') && anchor.endsWith('"')) {
      kind = 'fragment';
      const frag = anchor.slice(1, -1);
      if (!frag) return { ok: false, problem: "doesn't resolve: an empty fragment" };
      hits = occurrences(f, frag);
    } else {
      if (!/\.lua$/.test(file)) return { ok: false, problem: `doesn't resolve: a function or key anchor needs a Lua file` };
      ({ kind, hits } = named(f, anchor));
    }
    if (hits.length === 0) return { ok: false, problem: `doesn't resolve: no ${kind === 'fragment' ? 'such text' : 'function or key by that name'} in ${file}` };
    if (hits.length > 1) return many(file, hits);
    const { line, end } = hits[0];
    return { ok: true, kind, line, end, text: f.lines[line - 1] };
  };
  return { resolve, load };
}

// ---------------------------------------------------------------------------------------------------------------
// Finding cites in our text
// ---------------------------------------------------------------------------------------------------------------

/** The anchors of a text: {file, anchor, from, to, rendered: [a, b?] | null, index, length, line, col}. */
export function parseAnchors(text, { json = false } = {}) {
  const out = [];
  const starts = lineStarts(text);
  const re = /`pob:([A-Za-z0-9_./-]+\.[A-Za-z0-9]+)#([^`]+)`(\[:(\d+)(?:-(\d+))?\])?/g;
  for (const m of text.matchAll(re)) {
    let anchor = m[2];
    if (json) anchor = anchor.replace(/\\(["\\])/g, '$1');
    const line = lineOf(starts, m.index);
    out.push({
      file: m[1],
      anchor,
      raw: m[0],
      rendered: m[3] ? [Number(m[4]), m[5] === undefined ? null : Number(m[5])] : null,
      renderAt: m[3] ? m.index + m[0].length - m[3].length : null,
      renderLength: m[3] ? m[3].length : 0,
      index: m.index,
      line,
      col: m.index - starts[line - 1] + 1,
    });
  }
  return out;
}

/** PoB's files under src/, by path and by base name. */
export function pobFiles(src) {
  const all = new Set();
  const byBase = new Map();
  const walk = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(dir, e.name), r);
      else {
        all.add(r);
        if (!byBase.has(e.name)) byBase.set(e.name, []);
        byBase.get(e.name).push(r);
      }
    }
  };
  walk(src, '');
  return { all, byBase };
}

/** A base name our bridge shares with PoB (`pob-api/API/Common.lua`): a bare `Common.lua:12` may be either, so only a path makes it PoB's. Our TestOps' `Build.lua`, `Data.lua` and `Item.lua` are cited by their folder. */
const SHARED_BASES = new Set(['Common.lua']);
const FILE_TOKEN = String.raw`(?:vendor\/(?:PathOfBuilding-PoE2\/(?:src\/)?|\.\.\.\/|\u2026\/)?|tag:(?:src\/)?|src\/)?(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_-]+\.(?:lua|json|txt|xml|ts|mjs|cjs|js|md|sh|toml|py)\b`;
/** A line or a range, then more of them in a list (`:367, 411`, `:79-98, :1006`), each ending the list or followed by one. */
const LINES = String.raw`\d+(?:[-\u2013]\d+)?(?:,\s*(?:and\s+)?:?\d+(?:[-\u2013]\d+)?(?=\s*[),;\x60\]]|\s*$|\s+and\b|,))*`;

/** The PoB path a file token names, or null: a path under src/, or a base name only PoB has. */
export function pobPathOf(token, pob) {
  if (/^(?:pob-api|tests|scripts|skills|data|docs|bin|hooks|agents)\//.test(token) || /(^|\/)API\//.test(token)) return null;
  if (!/\.(lua|json|txt|xml)$/.test(token)) return null;
  const p = token.replace(/^vendor\/(?:PathOfBuilding-PoE2\/(?:src\/)?|\.\.\.\/|\u2026\/)?/, '').replace(/^tag:/, '').replace(/^src\//, '');
  if (pob.all.has(p)) return token.startsWith('src/') && !/^(Classes|Modules|Data|TreeData|Export)\//.test(p) ? null : p;
  if (token.startsWith('src/')) return null;
  if (p.includes('/')) {
    const hits = [...pob.all].filter((f) => f.endsWith(`/${p}`));
    return hits.length === 0 ? null : hits.length === 1 ? hits[0] : p;
  }
  const hits = pob.byBase.get(p);
  if (!hits || SHARED_BASES.has(p)) return null;
  return hits.length === 1 ? hits[0] : p;
}

/**
 * The `file:line` cites of PoB in a text: {index, length, line, col, raw, file, bare}. A cite is a PoB file token
 * followed by `:` and a line or range (in backticks or not, `` `file`:12 `` too), with any list after it (`:367, 411`);
 * a bare `:<line>` (`bare`) counts too while the last file cited or named in the paragraph is PoB's, until a blank line
 * or a cite of another file. `file` is the PoB path, or a base name PoB has more than once.
 */
export function legacyCites(text, pob) {
  const out = [];
  const starts = lineStarts(text);
  const re = new RegExp(String.raw`(${FILE_TOKEN})(\x60?:(?:[ \t]*\n[ \t]*(?:--|\/\/|#|\*)?[ \t]*)?${LINES}(?![\d%]))?|(\n[ \t]*(?:--|//|#|\*)?[ \t]*\n)|(?<=[\s(,;\x60])\x60?:(${LINES})\b|\b(?:WL|worklog|WU-\d+|HEAD|line|[A-Za-z]+\.[a-z]+\x60?):\d+`, 'g');
  let context = null;
  for (const m of text.matchAll(re)) {
    if (m[3] !== undefined) { context = null; continue; }
    if (m[1] !== undefined) {
      const file = pobPathOf(m[1], pob);
      context = file;
      if (file && m[2]) {
        const line = lineOf(starts, m.index);
        out.push({ index: m.index, length: m[0].length, line, col: m.index - starts[line - 1] + 1, raw: m[0], file, bare: false });
      }
      continue;
    }
    if (m[4] !== undefined) {
      if (context) {
        const line = lineOf(starts, m.index);
        out.push({ index: m.index, length: m[0].length, line, col: m.index - starts[line - 1] + 1, raw: m[0], file: context, bare: true });
      }
      continue;
    }
    context = null;
  }
  return out;
}

/**
 * The text a cite may sit in: in a code file (Lua, JavaScript or TypeScript) only its comments, every other character
 * blanked (line breaks kept, so positions hold); any other file whole. A string literal is a program's output or data,
 * not a citation: it is left alone.
 */
export function citableText(rel, text) {
  const lua = /\.lua$/.test(rel);
  if (!lua && !/\.(ts|mjs|cjs|js)$/.test(rel)) return text;
  const out = text.split('');
  const n = text.length;
  const blank = (from, to) => { for (let k = from; k < to && k < n; k++) if (out[k] !== '\n') out[k] = ' '; };
  const longLevel = (at) => {
    const m = /^\[(=*)\[/.exec(text.slice(at, at + 64));
    return m ? m[1].length : -1;
  };
  let i = 0;
  let code = 0; // start of the current run of code, blanked when a comment starts or the text ends
  while (i < n) {
    const c = text[i];
    const d = text[i + 1];
    if (lua && c === '-' && d === '-') {
      blank(code, i);
      const level = text[i + 2] === '[' ? longLevel(i + 2) : -1;
      let e;
      if (level >= 0) {
        const close = `]${'='.repeat(level)}]`;
        const at = text.indexOf(close, i + 2);
        e = at < 0 ? n : at + close.length;
      } else {
        const at = text.indexOf('\n', i);
        e = at < 0 ? n : at;
      }
      i = e;
      code = e;
      continue;
    }
    if (!lua && c === '/' && (d === '/' || d === '*')) {
      blank(code, i);
      let e;
      if (d === '/') {
        const at = text.indexOf('\n', i);
        e = at < 0 ? n : at;
      } else {
        const at = text.indexOf('*/', i + 2);
        e = at < 0 ? n : at + 2;
      }
      i = e;
      code = e;
      continue;
    }
    if (lua && c === '[' && longLevel(i) >= 0) {
      const level = longLevel(i);
      const close = `]${'='.repeat(level)}]`;
      const at = text.indexOf(close, i);
      i = at < 0 ? n : at + close.length;
      continue;
    }
    if (c === '"' || c === "'" || (!lua && c === '`')) {
      let j = i + 1;
      while (j < n && text[j] !== c) {
        if (text[j] === '\\') { j += 2; continue; }
        if (c !== '`' && text[j] === '\n') break;
        j += 1;
      }
      i = j + 1;
      continue;
    }
    i += 1;
  }
  blank(code, n);
  return out.join('');
}

// ---------------------------------------------------------------------------------------------------------------
// The lists
// ---------------------------------------------------------------------------------------------------------------

export const STAMP_RE = /Read at PoB2 (v\d+\.\d+\.\d+) \(([0-9a-f]{40})\); its PoB citations are not maintained\./;

/** Whether a text carries the stamp in its first five lines. */
export function stampOf(text) {
  const head = text.split('\n').slice(0, 5);
  for (const l of head) {
    const m = STAMP_RE.exec(l);
    if (m) return { tag: m[1], commit: m[2] };
  }
  return null;
}

/** A list pattern as a matcher: a path, a folder ending in `/`, `*` within a segment, `**` across segments. */
export function patternMatcher(pattern) {
  let re = '';
  const p = pattern.endsWith('/') ? `${pattern}**` : pattern;
  for (let k = 0; k < p.length; k++) {
    const c = p[k];
    if (c === '*' && p[k + 1] === '*') {
      if (p[k + 2] === '/') { re += '(?:.*/)?'; k += 2; } else { re += '.*'; k += 1; }
    } else if (c === '*') re += '[^/]*';
    else re += c.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  const rx = new RegExp(`^${re}$`);
  return (rel) => rx.test(rel);
}

export function readLists(repo = SCRIPT_REPO) {
  const raw = JSON.parse(fs.readFileSync(path.join(repo, LISTS_FILE), 'utf8'));
  for (const k of ['maintained', 'history', 'outside']) {
    if (!Array.isArray(raw[k])) throw new Error(`${LISTS_FILE}: "${k}" must be a list`);
  }
  const pat = (e) => (typeof e === 'string' ? e : e.path);
  return {
    raw,
    maintained: raw.maintained.map(pat),
    history: raw.history.map(pat),
    outside: raw.outside.map(pat),
    examples: (raw.examples ?? []).map((e) => ({ path: e.path, text: e.text })),
  };
}

const TEXT_EXT = /\.(md|ts|mjs|cjs|js|lua|json|sh|toml|txt|ya?ml)$/;
const SKIP_DIRS = new Set(['node_modules', 'vendor', 'tools', 'dist', 'build', 'coverage']);

/** The repository's text files, by repository path: no dot folder or file, no vendor/, node_modules/, tools/ or build output. */
export function repoFiles(repo) {
  const out = [];
  const walk = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.')) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walk(path.join(dir, e.name), r);
      } else if (TEXT_EXT.test(e.name)) out.push(r);
    }
  };
  walk(repo, '');
  return out.sort();
}

/** Each repository file's place: 'maintained', 'history', 'outside', 'both' or null. */
export function classify(files, lists) {
  const m = lists.maintained.map(patternMatcher);
  const h = lists.history.map(patternMatcher);
  const o = lists.outside.map(patternMatcher);
  const out = new Map();
  for (const f of files) {
    const inO = o.some((x) => x(f));
    const inM = m.some((x) => x(f));
    const inH = h.some((x) => x(f));
    out.set(f, inO ? 'outside' : inM && inH ? 'both' : inM ? 'maintained' : inH ? 'history' : null);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// check and render
// ---------------------------------------------------------------------------------------------------------------

function defaultSrc(repo) {
  return path.join(repo, 'vendor', 'PathOfBuilding-PoE2', 'src');
}

function relOf(repo, f) {
  const abs = path.resolve(repo, f);
  return path.relative(repo, abs).split(path.sep).join('/');
}

/** One file's anchor problems: [{file, line, col, cite, problem}]. */
function checkText(rel, whole, resolver, pob, examples = []) {
  const problems = [];
  const text = citableText(rel, whole);
  const json = rel.endsWith('.json');
  for (const a of parseAnchors(text, { json })) {
    const r = resolver.resolve(a.file, a.anchor);
    const cite = `\`pob:${a.file}#${a.anchor}\``;
    if (!r.ok) {
      problems.push({ file: rel, line: a.line, col: a.col, cite, problem: r.problem });
      continue;
    }
    if (a.rendered) {
      const [from, to] = a.rendered;
      if (from !== r.line) {
        problems.push({ file: rel, line: a.line, col: a.col, cite, problem: `renders :${from}${to === null ? '' : `-${to}`}, but resolves to :${r.line}` });
      } else if (to !== null && to < from) {
        problems.push({ file: rel, line: a.line, col: a.col, cite, problem: `renders :${from}-${to}, a range that ends before it starts` });
      } else if (to !== null && (r.kind === 'function' || r.kind === 'key') && to > r.end) {
        problems.push({ file: rel, line: a.line, col: a.col, cite, problem: `renders :${from}-${to}, past the ${r.kind}'s end at :${r.end}` });
      }
    }
  }
  const lines = text.split('\n');
  for (const c of legacyCites(text, pob)) {
    // A `pob-data` source's `ref` is a C-30 tag's value, which the tools copy into plans and records as it stands: a
    // whole `"ref": "<file>:<lines>"` (in data/, or a plan shown in a doc) stays a line cite (data/'s are checked by
    // tests/static/referenceData.test.ts), so changing its form would change the tools' output.
    // A listed example (the form a run's output cites PoB in, shown to an agent) is not a cite of ours.
    // The lists file names each example too.
    if (examples.some((e) => (e.path === rel || rel === LISTS_FILE) && e.text === c.raw)) continue;
    if (new RegExp(`"ref":\\s*"${c.raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(lines[c.line - 1])) continue;
    problems.push({ file: rel, line: c.line, col: c.col, cite: c.raw, problem: `cites ${c.file} by line number, not by anchor` });
  }
  return problems;
}

/**
 * Check anchors and lists. With `files`, only those, as maintained files; else the maintained list's anchors, the
 * history list's stamps, no file on both lists, and every other file citing PoB stamped.
 * Returns {problems: [{file, line, col, cite?, problem}], counts}.
 */
export function check({ repo = SCRIPT_REPO, src, files } = {}) {
  const pobSrc = src ?? defaultSrc(repo);
  const resolver = makeResolver(pobSrc);
  const pob = pobFiles(pobSrc);
  const problems = [];
  const counts = { maintained: 0, history: 0, anchors: 0, stampedOther: 0 };
  if (files && files.length) {
    for (const f of files) {
      const rel = relOf(repo, f);
      const text = fs.readFileSync(path.resolve(repo, f), 'utf8');
      counts.maintained += 1;
      counts.anchors += parseAnchors(citableText(rel, text)).length;
      problems.push(...checkText(rel, text, resolver, pob));
    }
    return { problems, counts };
  }
  const lists = readLists(repo);
  const all = repoFiles(repo);
  const where = classify(all, lists);
  for (const [pattern, kind] of [...lists.maintained.map((p) => [p, 'maintained']), ...lists.history.map((p) => [p, 'history'])]) {
    const mt = patternMatcher(pattern);
    if (!all.some((f) => mt(f))) problems.push({ file: LISTS_FILE, line: 0, col: 0, problem: `the ${kind} entry ${pattern} names no file` });
  }
  for (const rel of all) {
    const place = where.get(rel);
    if (place === 'outside') continue;
    const text = fs.readFileSync(path.join(repo, rel), 'utf8');
    if (place === 'both') {
      problems.push({ file: rel, line: 0, col: 0, problem: 'is on both the maintained and the history list' });
      continue;
    }
    if (place === 'maintained') {
      counts.maintained += 1;
      counts.anchors += parseAnchors(citableText(rel, text)).length;
      problems.push(...checkText(rel, text, resolver, pob, lists.examples));
      if (stampOf(text)) problems.push({ file: rel, line: 0, col: 0, problem: 'is maintained, but carries the history stamp' });
      continue;
    }
    if (place === 'history') {
      counts.history += 1;
      if (!stampOf(text)) problems.push({ file: rel, line: 1, col: 1, problem: 'is on the history list, but has no stamp in its first five lines' });
      continue;
    }
    const cites = parseAnchors(citableText(rel, text)).length + legacyCites(citableText(rel, text), pob).length;
    if (cites && !stampOf(text)) {
      problems.push({ file: rel, line: 1, col: 1, problem: `cites PoB (${cites} cites), is on neither list and has no stamp` });
    } else if (cites) counts.stampedOther += 1;
  }
  return { problems, counts };
}

/**
 * The rendered lines that differ from their anchors: [{file, line, col, cite, from, to}] (`to` the new `[:…]`).
 * With `write`, the files are rewritten. An anchor that doesn't resolve is left alone (check names it).
 */
export function render({ repo = SCRIPT_REPO, src, files, write = false } = {}) {
  const resolver = makeResolver(src ?? defaultSrc(repo));
  let targets = files && files.length ? files.map((f) => relOf(repo, f)) : null;
  if (!targets) {
    const lists = readLists(repo);
    const where = classify(repoFiles(repo), lists);
    targets = [...where].filter(([, p]) => p === 'maintained').map(([f]) => f);
  }
  const changes = [];
  for (const rel of targets) {
    const abs = path.join(repo, rel);
    const text = fs.readFileSync(abs, 'utf8');
    let out = '';
    let last = 0;
    for (const a of parseAnchors(citableText(rel, text), { json: rel.endsWith('.json') })) {
      if (!a.rendered) continue;
      const r = resolver.resolve(a.file, a.anchor);
      if (!r.ok) continue;
      const [from, to] = a.rendered;
      const next = to === null ? `[:${r.line}]` : `[:${r.line}-${r.line + Math.max(0, to - from)}]`;
      const old = text.slice(a.renderAt, a.renderAt + a.renderLength);
      if (next === old) continue;
      changes.push({ file: rel, line: a.line, col: a.col, cite: `\`pob:${a.file}#${a.anchor}\``, from: old, to: next });
      out += text.slice(last, a.renderAt) + next;
      last = a.renderAt + a.renderLength;
    }
    if (write && last > 0) fs.writeFileSync(abs, out + text.slice(last));
  }
  return changes;
}

// ---------------------------------------------------------------------------------------------------------------
// AC-W173: no test indexes a PoB file by a literal line number
// ---------------------------------------------------------------------------------------------------------------

/** A code file's text with its comments blanked (the complement of citableText; newlines and spacing kept). */
export function codeText(rel, text) {
  const cited = citableText(rel, text);
  let out = '';
  for (let k = 0; k < text.length; k++) out += cited[k] === text[k] && !/\s/.test(text[k]) ? ' ' : text[k];
  return out;
}

/** The ways a test may index PoB by a literal line number, each a rule `lines` names. */
const PIN_READ = /\b(?:POB_SRC|PIN_SRC|PathOfBuilding-PoE2|pobLines\(|pinLines\(|pin\()/;

/**
 * A test file's literal line indexes into the pin's PoB files: [{line, col, rule, text}]. In its code (comments aside):
 * - `cite`: a `file:line` cite of a PoB file in a string, template or regex (a C-30 `ref` value aside, a plan's data);
 * - `call`: a call whose arguments are a PoB file's path, then a number (`lines('Modules/X.lua', 120)`);
 * - `index`: on a line that reads the pin (`POB_SRC`, `PIN_SRC`, `PathOfBuilding-PoE2`, `pin(`, `pinLines(`,
 *   `pobLines(`) or names a PoB file, a literal index after a call (`…)[569]`) or a slice from a literal line
 *   (`.slice(317`); on any line, a slice from a literal of three digits or more (`.slice(2100`), the pin read earlier.
 */
export function testLines(rel, text, pob, examples = []) {
  const code = codeText(rel, text);
  const starts = lineStarts(code);
  const out = [];
  const at = (index, rule, raw) => {
    const line = lineOf(starts, index);
    out.push({ file: rel, line, col: index - starts[line - 1] + 1, rule, text: raw });
  };
  for (const c of legacyCites(code, pob)) {
    if (c.bare || examples.some((e) => e.text === c.raw)) continue;
    const lineText = code.slice(starts[c.line - 1], starts[c.line] ?? code.length);
    if (new RegExp(`\\bref"?\\s*:\\s*['"\x60]${c.raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"\x60]`).test(lineText)) continue;
    at(c.index, 'cite', c.raw);
  }
  for (const m of code.matchAll(/(['"\x60])([A-Za-z0-9_./-]+\.lua)\1\s*,\s*\d+/g)) {
    if (pobPathOf(m[2], pob)) at(m.index, 'call', m[0]);
  }
  const lines = code.split('\n');
  lines.forEach((l, i) => {
    const namesPob = PIN_READ.test(l) || [...l.matchAll(/['"\x60]([A-Za-z0-9_./-]+\.lua)['"\x60]/g)].some((m) => pobPathOf(m[1], pob));
    // A slice from a line number of three digits or more reads a long file by number, wherever the file was read.
    for (const m of l.matchAll(namesPob ? /\)\s*\[\s*\d+\s*\]|\.slice\(\s*\d{2,}/g : /\.slice\(\s*\d{3,}/g)) at(starts[i] + m.index, 'index', m[0]);
  });
  return out.sort((a, b) => a.line - b.line || a.col - b.col);
}

/**
 * The tests (tests/**\/*.ts, tests/fixtures/ aside) that index PoB by a literal line, or the files given. The lists'
 * `linesOutside` names the tests whose numbers index something else (each with its reason), and a listed example's
 * text is the example, quoted.
 */
export function lines({ repo = SCRIPT_REPO, src, files = [] } = {}) {
  const pob = pobFiles(src ?? defaultSrc(repo));
  const raw = fs.existsSync(path.join(repo, LISTS_FILE)) ? JSON.parse(fs.readFileSync(path.join(repo, LISTS_FILE), 'utf8')) : {};
  const outside = new Set((raw.linesOutside ?? []).map((e) => e.path));
  const examples = raw.examples ?? [];
  const targets = files.length
    ? files.map((f) => (path.isAbsolute(f) ? path.relative(repo, f) : f).split(path.sep).join('/'))
    : repoFiles(repo).filter((f) => f.startsWith('tests/') && !f.startsWith('tests/fixtures/') && f.endsWith('.ts') && !outside.has(f));
  return targets.flatMap((rel) => testLines(rel, fs.readFileSync(path.join(repo, rel), 'utf8'), pob, examples));
}

// ---------------------------------------------------------------------------------------------------------------
// The command line
// ---------------------------------------------------------------------------------------------------------------

const USAGE = 'usage: node scripts/pob-anchors.mjs check|render|resolve|lines [--src <dir>] [--repo <dir>] [--json] [--write] [file… | file#anchor…]';

function main(argv) {
  const [cmd, ...rest] = argv;
  const opts = { repo: SCRIPT_REPO };
  let json = false;
  let write = false;
  const args = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--json') json = true;
    else if (a === '--write') write = true;
    else if ((a === '--src' || a === '--repo') && rest[i + 1]) opts[a.slice(2)] = path.resolve(rest[++i]);
    else if (a.startsWith('--')) {
      process.stderr.write(`[pob-anchors] unknown option: ${a}\n${USAGE}\n`);
      return 2;
    } else args.push(a);
  }
  try {
    if (cmd === 'check') {
      const { problems, counts } = check({ ...opts, files: args });
      if (json) process.stdout.write(`${JSON.stringify({ problems, counts }, null, 2)}\n`);
      else {
        for (const p of problems) process.stdout.write(`${p.file}:${p.line}:${p.col}: ${p.cite ? `${p.cite} ` : ''}${p.problem}\n`);
        process.stdout.write(`[pob-anchors] ${counts.anchors} anchors in ${counts.maintained} maintained files, ${counts.history} history files: ${problems.length ? `${problems.length} problems` : 'ok'}\n`);
      }
      return problems.length ? 1 : 0;
    }
    if (cmd === 'render') {
      const changes = render({ ...opts, files: args, write });
      if (json) process.stdout.write(`${JSON.stringify(changes, null, 2)}\n`);
      else {
        for (const c of changes) process.stdout.write(`${c.file}:${c.line}:${c.col}: ${c.cite}${c.from} -> ${c.to}\n`);
        process.stdout.write(`[pob-anchors] ${changes.length} rendered lines ${write ? 'rewritten' : 'to rewrite (--write rewrites them)'}\n`);
      }
      return 0;
    }
    if (cmd === 'lines') {
      const found = lines({ ...opts, files: args });
      if (json) process.stdout.write(`${JSON.stringify(found, null, 2)}\n`);
      else {
        for (const f of found) process.stdout.write(`${f.file}:${f.line}:${f.col}: ${f.rule}: ${f.text}\n`);
        process.stdout.write(`[pob-anchors] ${found.length} literal line indexes into PoB in the tests${found.length ? '' : ': ok'}\n`);
      }
      return found.length ? 1 : 0;
    }
    if (cmd === 'resolve') {
      const resolver = makeResolver(opts.src ?? defaultSrc(opts.repo));
      const results = args.map((a) => {
        const k = a.indexOf('#');
        const file = k < 0 ? a : a.slice(0, k);
        const anchor = k < 0 ? '' : a.slice(k + 1);
        return { file, anchor, ...resolver.resolve(file, anchor) };
      });
      if (json) process.stdout.write(`${JSON.stringify(results)}\n`);
      else for (const r of results) process.stdout.write(r.ok ? `${r.file}#${r.anchor}: ${r.line}-${r.end} ${r.text.trim()}\n` : `${r.file}#${r.anchor}: ${r.problem}\n`);
      return results.every((r) => r.ok) ? 0 : 1;
    }
  } catch (err) {
    process.stderr.write(`[pob-anchors] ${err instanceof Error ? err.message : String(err)}\n`);
    return 2;
  }
  process.stderr.write(`${USAGE}\n`);
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
