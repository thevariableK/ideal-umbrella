#!/usr/bin/env node
/**
 * The shake-down's isolated repository (amendment 17 §15, D-538; WU-180).
 *
 * Blind porting agents work in a folder outside the checkout, made from an archive of the port branch's tree with no
 * shared objects or history. Three commands:
 *
 *   node scripts/isolated-repo.mjs make <dest> [--from <ref>]
 *     Archives <ref> (default HEAD) into <dest>, leaves out the files the shake-down holds back (LEFT_OUT), cuts the
 *     work-log at amendment 17's approval, holds back the spine's amendment-17 passages (redactSpine), copies the
 *     checkout's `vendor/` PoB tree and upgrade report, and commits the result as the folder's first commit, "import".
 *     Every file it neither left out nor held back is checked to have the same blob as <ref>'s, so a replay applies.
 *
 *   node scripts/isolated-repo.mjs replay <dest>
 *     Replays the folder's commits after the import onto the current branch of this checkout (`git format-patch`, then
 *     `git am --3way`), refusing any commit that touches the spine, the work-log or a left-out path.
 *
 *   node scripts/isolated-repo.mjs check-log <transcript.jsonl> <dest> [--tools <dir>]
 *     Scans an agent's transcript for any path outside <dest> other than the toolchain folder (and the system's
 *     temporary folder, listed apart), for git commands reaching another repository, for file searches with no path
 *     (they default to the session's folder, the checkout), for a shell's relative path that climbs (`> ../msg.txt`),
 *     resolved against the command's last `cd` and listed when it lands outside <dest> or has no `cd` to resolve
 *     against, and for shell commands that never enter <dest>. An absolute path is resolved before it is judged, so `<dest>/../x` is outside. Exits 1 when anything
 *     but the temporary folder or an unanchored shell is listed.
 *
 * The spine's hold-back, against the spine before amendment 17's approval (SPINE_BASE), passage by passage (a hunk of
 * `git diff -U0`): a changed passage keeps its new text when no line of it carries amendment 17 (carriesHeld: its name,
 * one of its ids, the shake-down's releases), which keeps M-31's citations by anchor, and D-536's fold-rule text stays;
 * any other changed passage gets its old text back. In an added passage, a row of one of amendment 17's ids becomes
 * "| <id> | held back during the shake-down |", its other cells empty; D-536's and D-537's rows (the procedure and the
 * script's steps) and §1.7, the upgrade-record table they define, stay; the rest is dropped, and the place gets one line
 * "(held back during the shake-down)", outside tables.
 *
 * `scripts/pob-anchors.json` loses its entries for left-out files, so the anchor check passes on the import.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The commit before amendment 17's approval commit (`9e9966a`): the spine the isolated repository restores. */
export const SPINE_BASE = '046b632';
export const SPINE = 'docs/spec/README.md';
export const WORKLOG = 'docs/build-guide/worklog.md';
export const ANCHORS = 'scripts/pob-anchors.json';
/** The work-log is cut at this heading: amendment 17's approval and everything after. */
export const WORKLOG_CUT = /^## \d{4}-\d{2}-\d{2}: amendment 17 approved/m;
export const HELD_MARK = 'held back during the shake-down';

/** Path prefixes left out of the import (a17 §15): the design, S-5…S-8, amendment 17, docs/upgrades/, this script. */
export const LEFT_OUT = [
  'docs/design/2026-12-12-pob-upgrades.md',
  'docs/stabilization/spikes/S-5',
  'docs/stabilization/spikes/S-6',
  'docs/stabilization/spikes/S-7',
  'docs/stabilization/spikes/S-8',
  'docs/build-guide/spec/amendment-17-',
  'docs/upgrades/',
  'scripts/isolated-repo.mjs',
  'tests/unit/isolatedRepo.test.ts',
];

export function isLeftOut(p) {
  const n = p.replace(/\\/g, '/');
  return LEFT_OUT.some((x) => n === x || n.startsWith(x));
}

/** Amendment 17's ids: D-526…D-545, C-67…C-76, M-31…M-35, WU-169…WU-197, AC-W163…AC-W200, R-131…R-144, HG-40…HG-43. */
const HELD_RANGES = [
  ['D', 526, 545], ['C', 67, 76], ['M', 31, 35], ['WU', 169, 197], ['AC-W', 163, 200], ['R', 131, 144], ['HG', 40, 43],
];
/** Kept: the procedure and the script's steps, which the blind agents follow. */
const KEPT_IDS = new Set(['D-536', 'D-537']);

export function rowId(line) {
  const m = /^\|\s*\**(AC-W\d+|[A-Z][A-Z-]*-\d+[a-z]?)\**\s*\|/.exec(line);
  return m ? m[1] : null;
}

export function isHeldId(id) {
  if (!id || KEPT_IDS.has(id)) return false;
  const m = /^(AC-W)(\d+)$|^([A-Z]+)-(\d+)$/.exec(id);
  if (!m) return false;
  const prefix = m[1] ?? m[3];
  const n = Number(m[2] ?? m[4]);
  return HELD_RANGES.some(([p, lo, hi]) => p === prefix && n >= lo && n <= hi);
}

/** A line that names amendment 17, one of its ids, the shake-down's releases or the shake-down itself. */
export function carriesHeld(line) {
  if (/amendment 17|\ba17\b|shake-down|v0\.2[45]\.0|0_5 graph/i.test(line)) return true;
  return [...line.matchAll(/\b(?:AC-W\d+|(?:D|C|M|WU|R|HG)-\d+)\b/g)].some((m) => isHeldId(m[0]) || KEPT_IDS.has(m[0]));
}

/** D-536's fold-rule text, in the front matter: the milestone list, "declined", "deferred (HG-<n> open)", `U-<tag>`. */
function isFoldRuleText(line) {
  return /declined"|deferred \(HG-|`U-<tag>`/.test(line);
}

/** A table row with each `<br>`-separated part of a cell that carries amendment 17 dropped. */
export function stripHeldParts(row) {
  const parts = row.split(/(?<!\\)\|/);
  return parts.map((cell, i) => {
    if (i === 0 || i === parts.length - 1) return cell;
    const kept = cell.split('<br>').filter((p) => !carriesHeld(p));
    if (!kept.length) return ' ';
    // The cell keeps its own leading and trailing space when an end part goes.
    return cell.match(/^\s*/)[0] + kept.join('<br>').trim() + cell.match(/\s*$/)[0];
  }).join('|');
}

function cells(line) {
  return line.split(/(?<!\\)\|/).length - 2;
}

function heldRow(line, id) {
  const n = Math.max(2, cells(line));
  return `| ${id} | ${HELD_MARK} |${' |'.repeat(n - 2)}`;
}

/** The line ranges (1-based, inclusive) of `newText`'s section "### 1.7", which stays. */
function keptSection(lines) {
  const start = lines.findIndex((l) => /^### 1\.7 /.test(l));
  if (start < 0) return [0, -1];
  let end = lines.length - 1;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^#{1,3} /.test(lines[i])) { end = i - 1; break; }
  }
  return [start + 1, end + 1];
}

/**
 * Hold back the spine's amendment-17 passages. `hunks` is `git diff -U0 base new`'s parse: each
 * {oldStart, oldLines: string[], newStart, newLines: string[]}, in order. Returns the held-back text.
 */
export function redactSpine(newText, hunks) {
  const lines = newText.replace(/\r\n/g, '\n').split('\n');
  const [k0, k1] = keptSection(lines);
  // The front matter ends at "## 1."; D-536's fold-rule text is there.
  const frontEnd = lines.findIndex((l) => /^## 1\. /.test(l)) + 1 || lines.length;
  const out = [];
  let at = 1; // next new-file line to copy
  for (const h of hunks) {
    const first = h.newLines.length ? h.newStart : h.newStart + 1;
    while (at < first) out.push(lines[at++ - 1]);
    // A changed passage keeps its new text when nothing in it is amendment 17's (M-31's citations by anchor, a
    // renumbering), and D-536's fold-rule text stays with D-536; otherwise its old text comes back.
    const foldRule = h.newStart < frontEnd && h.newLines.some(isFoldRuleText);
    if (h.newLines.length && (foldRule || (h.oldLines.length && !h.newLines.some(carriesHeld)))) {
      out.push(...h.newLines);
      at = h.newStart + h.newLines.length;
      continue;
    }
    const oldIds = new Set(h.oldLines.map(rowId).filter(Boolean));
    // A changed row keeps its new text less its amendment-17 parts (each a `<br>`-separated part of a cell), when
    // what is left carries none; else its old row comes back.
    const newRows = new Map(h.newLines.map((l) => [rowId(l), l]).filter(([id]) => id && oldIds.has(id)));
    const restored = h.oldLines.map((l) => {
      const id = rowId(l);
      const n = id && newRows.get(id);
      if (!n) return l;
      const trimmed = stripHeldParts(n);
      return carriesHeld(trimmed) ? l : trimmed;
    });
    const added = [];
    let dropped = false;
    h.newLines.forEach((l, i) => {
      const n = h.newStart + i;
      const id = rowId(l);
      if (n >= k0 && n <= k1) added.push(l);
      else if (id && KEPT_IDS.has(id)) added.push(l);
      else if (id && isHeldId(id) && !oldIds.has(id)) added.push(heldRow(l, id));
      else if (l.trim() !== '') dropped = true;
    });
    // A changed line goes back to its old text; a new row goes after them, where the table is.
    out.push(...restored, ...added);
    // Only a pure insertion leaves nothing in its place, so it alone gets the marker, outside tables.
    if (dropped && h.oldLines.length === 0) {
      const prev = out[out.length - 1] ?? '';
      const next = lines[h.newStart + h.newLines.length - 1] ?? '';
      if (!prev.startsWith('|') && !next.startsWith('|')) out.push(`(${HELD_MARK})`);
    }
    at = h.newStart + h.newLines.length;
    if (!h.newLines.length) at = h.newStart + 1;
  }
  while (at <= lines.length) out.push(lines[at++ - 1]);
  return out.join('\n');
}

/** Parse `git diff -U0` output into hunks. */
export function parseHunks(diff) {
  const hunks = [];
  let h = null;
  for (const l of diff.replace(/\r\n/g, '\n').split('\n')) {
    const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(l);
    if (m) {
      h = { oldStart: Number(m[1]), oldLines: [], newStart: Number(m[3]), newLines: [] };
      hunks.push(h);
    } else if (h && l.startsWith('-') && !l.startsWith('---')) h.oldLines.push(l.slice(1));
    else if (h && l.startsWith('+') && !l.startsWith('+++')) h.newLines.push(l.slice(1));
    else if (l.startsWith('\\')) continue;
  }
  return hunks;
}

/** `scripts/pob-anchors.json` without the lines naming a left-out file, its layout otherwise kept. */
export function dropLeftOutEntries(text) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(eol);
  const kept = lines.filter((l) => { const m = /^\s*"([^"]+)",?\s*$/.exec(l); return !(m && isLeftOut(m[1])); });
  // A list's last entry has no comma: take it off the entry now last.
  for (let i = 0; i < kept.length - 1; i++) {
    if (/^\s*[\]}]/.test(kept[i + 1]) && /^\s*"[^"]+",\s*$/.test(kept[i])) kept[i] = kept[i].replace(/,(\s*)$/, '$1');
  }
  return kept.join(eol);
}

/**
 * The checkout's path as the upgrade report writes it: any run of slashes or backslashes between its segments (JSON
 * escapes them once or twice), and its last segment possibly cut short where the report truncates a message.
 */
export function checkoutPathPattern(repo) {
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const segs = repo.split(/[\\/]+/).filter(Boolean);
  const last = segs.pop();
  const prefixes = [];
  for (let i = last.length; i >= 1; i--) prefixes.push(esc(last.slice(0, i)));
  return new RegExp(segs.map(esc).join('[\\\\/]+') + '(?:[\\\\/]+(?:' + prefixes.join('|') + '))?', 'gi');
}

export function cutWorklog(text) {
  const m = WORKLOG_CUT.exec(text);
  if (!m) throw new Error('isolated-repo: the work-log has no "amendment 17 approved" heading to cut at');
  return text.slice(0, m.index).replace(/\s+$/, '\n');
}

// ---------------------------------------------------------------- check-log

function norm(p) {
  let s = p.replace(/[\\/]+/g, '/').replace(/\/+$/, '');
  const gb = /^\/([a-zA-Z])(\/|$)/.exec(s);
  if (gb) s = `${gb[1]}:/${s.slice(3)}`;
  // Resolve `.` and `..`, so a path that climbs out of a folder is judged by where it lands.
  const drive = /^[a-zA-Z]:/.exec(s)?.[0] ?? '';
  s = drive + path.posix.normalize(s.slice(drive.length) || '/').replace(/\/+$/, '');
  return s.toLowerCase();
}

function under(p, dir) {
  const a = norm(p);
  const b = norm(dir);
  return a === b || a.startsWith(b + '/');
}

// A drive path starts a word and has a path character after its separators (not `set:\` or a regex's `E:\\[`).
// A shell's `cd <dir>`, and a relative path that climbs: `../…` starting a word, or a bare `..` after `cd` or `ls`
// (a bare `..` elsewhere is Lua's concatenation in a heredoc, not a path).
const CD_OR_PARENT_RE = /(?<=^|[\s;&|(])cd\s+(["']?)([^\s"';&|)]+)\1|(?<=^|[\s"'`=(<>|;&:])\.\.[\\/][^\s"'`;|&<>)]*|(?<=(?:^|[\s;&|(])ls\s+)\.\.(?=$|[\s;&|)])/g;

/** The relative paths in a shell command that climb out of <dest>, each resolved against the last `cd` before it. */
export function climbingPaths(cmd, dest) {
  const out = [];
  let cwd = null;
  for (const m of cmd.matchAll(CD_OR_PARENT_RE)) {
    if (m[2] !== undefined) {
      const d = m[2];
      if (/^([A-Za-z]:[\\/]|\/)/.test(d)) cwd = d;
      else if (d === '-' || d.startsWith('~') || d.startsWith('$')) cwd = null;
      else if (cwd) cwd = `${cwd}/${d}`;
      if (!/^\.\.([\\/]|$)/.test(d)) continue;
      if (cwd && under(cwd, dest)) continue;
      out.push(cwd ? `cd ${d} -> ${norm(cwd)}` : `cd ${d} (no cd to resolve it against)`);
      continue;
    }
    const p = m[0];
    if (!cwd) { out.push(`${p} (no cd to resolve it against)`); continue; }
    if (!under(`${cwd}/${p}`, dest)) out.push(`${p} -> ${norm(`${cwd}/${p}`)}`);
  }
  return out;
}

const PATH_RE = /(?:(?<![A-Za-z0-9_])[A-Za-z]:[\\/]+(?=[A-Za-z0-9_.~$%-])|(?<=^|[\s"'`=(:])\/[a-zA-Z]\/|(?<=^|[\s"'`=(])\/(?:tmp|mnt|home|Users|usr|etc)\/|(?<=^|[\s"'`=(])~[\\/]|\$HOME|%USERPROFILE%|\$env:USERPROFILE)[^\s"'`;|&<>)]*/g;

function strings(v, acc = []) {
  if (typeof v === 'string') acc.push(v);
  else if (Array.isArray(v)) v.forEach((x) => strings(x, acc));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => strings(x, acc));
  return acc;
}

/** Scan a transcript's tool calls. `entries` are the JSONL lines parsed. */
export function scanLog(entries, dest, { tools, temp = os.tmpdir() } = {}) {
  const report = { calls: 0, outside: [], temp: [], noPath: [], parentRelative: [], unanchoredShell: [], git: [] };
  const allowed = [dest, tools].filter(Boolean);
  for (const e of entries) {
    const content = e?.message?.content;
    if (!Array.isArray(content)) continue;
    for (const c of content) {
      if (c?.type !== 'tool_use') continue;
      report.calls++;
      const name = String(c.name ?? '');
      const input = c.input ?? {};
      const where = `${name}: ${JSON.stringify(input).slice(0, 160)}`;
      if ((name === 'Grep' || name === 'Glob') && !input.path) report.noPath.push(where);
      for (const s of strings(input)) {
        for (const m of s.matchAll(PATH_RE)) {
          const p = m[0];
          if (/^(\$HOME|%USERPROFILE%|\$env:USERPROFILE)/.test(p) || /^~[\\/]/.test(p)) { report.outside.push(`${p} (${where})`); continue; }
          if (/^\/(dev)\//.test(p)) continue;
          if (allowed.some((d) => under(p, d))) continue;
          if (/^\/tmp\//.test(p) || under(p, temp)) { report.temp.push(`${p} (${where})`); continue; }
          report.outside.push(`${p} (${where})`);
        }
      }
      if (name === 'Bash' || name === 'PowerShell') {
        const cmd = String(input.command ?? '');
        for (const c of climbingPaths(cmd, dest)) report.parentRelative.push(`${c} (${where})`);
        if (!strings([cmd]).some((s) => [...s.matchAll(PATH_RE)].some((m) => under(m[0], dest)))) report.unanchoredShell.push(where);
        if (/\bgit\b[^\n]*(\s-C\s|--git-dir|--work-tree|\bclone\b|\bfetch\b|\bremote\b|\bpull\b|\bpush\b|\bworktree\b|\bsubmodule\b)/.test(cmd)) report.git.push(where);
      }
    }
  }
  return report;
}

// ---------------------------------------------------------------- commands

function git(args, opts = {}) {
  const r = spawnSync('git', args, { encoding: 'utf8', maxBuffer: 2 ** 30, ...opts });
  if (r.status !== 0 && !opts.allowFail) throw new Error(`git ${args.join(' ')}: ${r.stderr || r.stdout}`);
  return r.stdout;
}

function lsTree(ref, cwd) {
  const map = new Map();
  for (const l of git(['ls-tree', '-r', '-z', ref], { cwd }).split('\0')) {
    const m = /^\d+ blob ([0-9a-f]+)\t(.*)$/s.exec(l);
    if (m) map.set(m[2], m[1]);
  }
  return map;
}

function make(dest, from) {
  const repo = git(['rev-parse', '--show-toplevel']).trim();
  const abs = path.resolve(dest);
  const inside = (dir, p) => { const r = path.relative(dir, p); return !r.startsWith('..') && !path.isAbsolute(r); };
  if (inside(repo, abs)) throw new Error(`isolated-repo: ${abs} is inside the checkout`);
  if (inside(abs, repo)) throw new Error(`isolated-repo: the checkout is inside ${abs}`);
  if (fs.existsSync(abs) && fs.readdirSync(abs).length) throw new Error(`isolated-repo: ${abs} is not empty`);
  fs.mkdirSync(abs, { recursive: true });
  const commit = git(['rev-parse', from]).trim();

  const tar = spawnSync('git', ['archive', '--format=tar', commit], { cwd: repo, maxBuffer: 2 ** 31 });
  if (tar.status !== 0) throw new Error(`git archive: ${tar.stderr}`);
  const x = spawnSync('tar', ['-xf', '-'], { cwd: abs, input: tar.stdout, maxBuffer: 1 << 20 });
  if (x.status !== 0) throw new Error(`tar: ${x.stderr}`);

  const tree = lsTree(commit, repo);
  const leftOut = [...tree.keys()].filter(isLeftOut);
  for (const p of leftOut) fs.rmSync(path.join(abs, p), { force: true });
  for (const d of ['docs/upgrades', 'docs/stabilization/spikes/S-5-probes', 'docs/stabilization/spikes/S-6-probes', 'docs/stabilization/spikes/S-7-probes', 'docs/stabilization/spikes/S-8-probes']) {
    fs.rmSync(path.join(abs, d), { recursive: true, force: true });
  }

  const anchors = path.join(abs, ANCHORS);
  const anchorText = fs.readFileSync(anchors, 'utf8');
  fs.writeFileSync(anchors, dropLeftOutEntries(anchorText));

  const wl = path.join(abs, WORKLOG);
  fs.writeFileSync(wl, cutWorklog(fs.readFileSync(wl, 'utf8').replace(/\r\n/g, '\n')));
  const hunks = parseHunks(git(['diff', '-U0', '--no-color', SPINE_BASE, commit, '--', SPINE], { cwd: repo }));
  const spine = path.join(abs, SPINE);
  fs.writeFileSync(spine, redactSpine(fs.readFileSync(spine, 'utf8'), hunks));

  for (const sub of ['PathOfBuilding-PoE2', '.pin-upgrade']) {
    const src = path.join(repo, 'vendor', sub);
    if (fs.existsSync(src)) fs.cpSync(src, path.join(abs, 'vendor', sub), { recursive: true });
  }
  const report = path.join(abs, 'vendor', '.pin-upgrade');
  if (fs.existsSync(report)) {
    const checkout = checkoutPathPattern(repo);
    for (const f of fs.readdirSync(report, { recursive: true })) {
      const p = path.join(report, f);
      if (!fs.statSync(p).isFile() || !/\.(json|txt|md|log)$/.test(p)) continue;
      const t = fs.readFileSync(p, 'utf8');
      const r = t.replace(checkout, abs.replace(/\\/g, '/'));
      if (r !== t) fs.writeFileSync(p, r);
    }
  }

  git(['init', '-q'], { cwd: abs });
  git(['config', 'commit.gpgsign', 'false'], { cwd: abs });
  for (const k of ['user.name', 'user.email']) {
    const v = git(['config', '--get', k], { cwd: repo, allowFail: true }).trim();
    if (v) git(['config', k, v], { cwd: abs });
  }
  git(['add', '-A'], { cwd: abs });
  git(['commit', '-q', '-m', 'import'], { cwd: abs });

  const imported = lsTree('HEAD', abs);
  const mismatch = [...imported].filter(([p, b]) => p !== SPINE && p !== WORKLOG && p !== ANCHORS && tree.get(p) !== b).map(([p]) => p);
  const missing = [...tree.keys()].filter((p) => !isLeftOut(p) && !imported.has(p));
  const result = { dest: abs, from: commit, import: git(['rev-parse', 'HEAD'], { cwd: abs }).trim(), leftOut: leftOut.length, heldBack: [SPINE, WORKLOG, ANCHORS], mismatch, missing };
  console.log(JSON.stringify(result, null, 2));
  return mismatch.length || missing.length ? 1 : 0;
}

function replay(dest) {
  const abs = path.resolve(dest);
  const root = git(['rev-list', '--max-parents=0', 'HEAD'], { cwd: abs }).trim().split('\n');
  if (root.length !== 1) throw new Error('isolated-repo: the folder has more than one root commit');
  const touched = git(['diff', '--name-only', `${root[0]}..HEAD`], { cwd: abs }).split('\n').filter(Boolean);
  const refused = touched.filter((p) => p === SPINE || p === WORKLOG || isLeftOut(p));
  if (refused.length) {
    console.error(`isolated-repo: refused, the commits touch held-back paths: ${refused.join(', ')}`);
    return 1;
  }
  const count = Number(git(['rev-list', '--count', `${root[0]}..HEAD`], { cwd: abs }).trim());
  if (!count) { console.log('isolated-repo: nothing to replay'); return 0; }
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'isolated-replay-'));
  try {
    git(['format-patch', '-q', '--binary', '-o', out, `${root[0]}..HEAD`], { cwd: abs });
    const patches = fs.readdirSync(out).filter((f) => f.endsWith('.patch')).sort().map((f) => path.join(out, f));
    const r = spawnSync('git', ['am', '--3way', '--keep-cr', ...patches], { encoding: 'utf8' });
    if (r.status !== 0) {
      console.error(`isolated-repo: git am failed; resolve or run \`git am --abort\`:\n${r.stdout}${r.stderr}`);
      return 1;
    }
    console.log(`isolated-repo: replayed ${patches.length} commit(s)`);
    return 0;
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
}

function checkLog(file, dest, tools) {
  const entries = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } });
  const r = scanLog(entries, path.resolve(dest), { tools });
  console.log(JSON.stringify(r, null, 2));
  return r.outside.length || r.git.length || r.noPath.length || r.parentRelative.length ? 1 : 0;
}

/** The toolchain folder: this checkout's `tools`, through its link when a worktree links the main checkout's. */
function defaultTools() {
  const t = path.join(ROOT, 'tools');
  try { return fs.realpathSync(t); } catch { return t; }
}

function main(argv) {
  const [cmd, ...rest] = argv;
  const opt = (name) => { const i = rest.indexOf(name); if (i < 0) return undefined; const v = rest[i + 1]; rest.splice(i, 2); return v; };
  if (cmd === 'make') { const from = opt('--from') ?? 'HEAD'; if (rest.length !== 1) throw new Error('usage: make <dest> [--from <ref>]'); return make(rest[0], from); }
  if (cmd === 'replay') { if (rest.length !== 1) throw new Error('usage: replay <dest>'); return replay(rest[0]); }
  if (cmd === 'check-log') { const tools = opt('--tools') ?? defaultTools(); if (rest.length !== 2) throw new Error('usage: check-log <transcript.jsonl> <dest> [--tools <dir>]'); return checkLog(rest[0], rest[1], tools); }
  throw new Error('usage: isolated-repo.mjs make|replay|check-log …');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 2;
  }
}
