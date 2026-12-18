/**
 * `pobAnchor(file, anchor)` (D-532, C-70, amendment 17 §9): where an anchor resolves in the pinned PoB tree. Tests that
 * quote PoB find its lines through this, never by a literal line number, so an upgrade that moves PoB's code moves
 * nothing here. The anchors are `scripts/pob-anchors.mjs`'s (its header states how a function, a key, a fragment and a
 * scoped fragment resolve); this helper runs its `resolve` command, once per batch, and caches each answer.
 *
 * An anchor that doesn't resolve, or resolves twice, throws, naming it.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const REPO = path.resolve(__dirname, '..', '..');
const SCRIPT = path.join(REPO, 'scripts', 'pob-anchors.mjs');
/** The pin's PoB tree, which every test reads (`vendor/PathOfBuilding-PoE2/src`). */
export const POB_SRC = path.join(REPO, 'vendor', 'PathOfBuilding-PoE2', 'src');

export interface PobAnchor {
  file: string;
  anchor: string;
  kind: 'function' | 'key' | 'fragment' | 'scoped';
  /** The 1-based line the anchor resolves to. */
  line: number;
  /** The last line of its span: a function's `end`, a table's `}`, else `line`. */
  end: number;
  /** The text of `line`. */
  text: string;
}

const cache = new Map<string, PobAnchor>();

/** Resolve several anchors at once (one process), each `[file, anchor]`; throws on the first that doesn't resolve once. */
export function pobAnchors(list: Array<[string, string]>, src: string = POB_SRC): PobAnchor[] {
  const key = (file: string, anchor: string) => `${src}\u0000${file}#${anchor}`;
  const missing = [...new Set(list.map(([f, a]) => `${f}#${a}`))].filter((fa) => {
    const k = fa.indexOf('#');
    return !cache.has(key(fa.slice(0, k), fa.slice(k + 1)));
  });
  if (missing.length) {
    const r = spawnSync(process.execPath, [SCRIPT, 'resolve', '--json', '--src', src, ...missing], {
      cwd: os.tmpdir(),
      env: { PATH: '/usr/bin:/bin', LANG: 'C' },
      encoding: 'utf8',
      timeout: 60000,
      maxBuffer: 64 * 1024 * 1024,
    });
    if (r.status !== 0 && r.status !== 1) throw new Error(`pob-anchors resolve failed (${r.status}): ${r.stderr}`);
    const results = JSON.parse(r.stdout) as Array<{ file: string; anchor: string; ok: boolean; problem?: string } & Omit<PobAnchor, 'file' | 'anchor'>>;
    for (const res of results) {
      if (!res.ok) throw new Error(`pob:${res.file}#${res.anchor} ${res.problem}`);
      cache.set(key(res.file, res.anchor), { file: res.file, anchor: res.anchor, kind: res.kind, line: res.line, end: res.end, text: res.text });
    }
  }
  return list.map(([f, a]) => cache.get(key(f, a))!);
}

/** Where `pob:<file>#<anchor>` resolves: its line, span and text. */
export function pobAnchor(file: string, anchor: string, src: string = POB_SRC): PobAnchor {
  return pobAnchors([[file, anchor]], src)[0];
}

/** A cite in our text, `` `pob:<file>#<anchor>`[:a-b] ``, parsed: the anchor and its rendered lines (null when none). */
export interface PobCite {
  file: string;
  anchor: string;
  from: number | null;
  to: number | null;
}

/** Every anchor cite in a text, in order. */
export function pobCites(text: string): PobCite[] {
  const out: PobCite[] = [];
  for (const m of text.matchAll(/`pob:([A-Za-z0-9_./-]+\.[A-Za-z0-9]+)#([^`]+)`(?:\[:(\d+)(?:-(\d+))?\])?/g)) {
    out.push({ file: m[1], anchor: m[2], from: m[3] ? Number(m[3]) : null, to: m[4] ? Number(m[4]) : m[3] ? Number(m[3]) : null });
  }
  return out;
}

/** A PoB file of the pin, as lines (line n is `[n - 1]`), CRLF read as LF. */
const linesCache = new Map<string, string[]>();
export function pobLines(file: string, src: string = POB_SRC): string[] {
  const k = `${src}\u0000${file}`;
  if (!linesCache.has(k)) linesCache.set(k, fs.readFileSync(path.join(src, file), 'utf8').split(/\r?\n/));
  return linesCache.get(k)!;
}

/** A cite found in a text and resolved: the anchor, its rendered lines, and the PoB lines it cites. */
export interface PobCited extends PobAnchor {
  /** The rendered lines, `[:from-to]` (null when the cite renders none). */
  from: number | null;
  to: number | null;
  /** The cited lines: from the anchor's line, as many as the rendered range holds; unrendered, the anchor's span. */
  lines: string[];
  /** `lines` joined with newlines. */
  body: string;
}

/**
 * The cite of `pob:<file>#<anchor>` in a text, resolved in the pin: a test checks what a doc says of PoB's code by the
 * anchor the doc cites, never by a line number. Throws when the text doesn't cite it. All the text's cites resolve in
 * one batch, the first time.
 */
export function citedIn(text: string, file: string, anchor: string, src: string = POB_SRC): PobCited {
  const cites = pobCites(text);
  const cite = cites.find((c) => c.file === file && c.anchor === anchor);
  if (!cite) throw new Error(`the text doesn't cite pob:${file}#${anchor}`);
  pobAnchors(cites.map((c) => [c.file, c.anchor] as [string, string]), src);
  const a = pobAnchor(file, anchor, src);
  const last = cite.from !== null ? a.line + (cite.to! - cite.from) : a.end;
  const lines = pobLines(file, src).slice(a.line - 1, last);
  return { ...a, from: cite.from, to: cite.to, lines, body: lines.join('\n') };
}

/**
 * A file's text with WU-174's anchors put back as the `file:line` cites it had before (`tests/fixtures/pob-anchors/
 * rewritten.json`), for a test that pins the file's earlier text by its hash. Each rewritten line must be there once,
 * but for the rendered lines of its PoB cites (`[:a]`, `[:a-b]`), which `scripts/pob-anchors.mjs render` moves at an
 * upgrade.
 */
export function beforeAnchors(rel: string, text: string): string {
  const pairs = (JSON.parse(fs.readFileSync(path.join(REPO, 'tests', 'fixtures', 'pob-anchors', 'rewritten.json'), 'utf8')) as { files: Record<string, Array<[string, string]>> }).files[rel];
  if (!pairs) throw new Error(`beforeAnchors: ${rel} is not in rewritten.json`);
  let out = text;
  for (const [now, before] of pairs) {
    const rendered = new RegExp(
      now
        .split(/(`pob:[^`]+`\[:\d+(?:-\d+)?\])/)
        .map((part, i) => (i % 2 === 1 ? part.replace(/\[:\d+(?:-\d+)?\]$/, '') : part).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (i % 2 === 1 ? '\\[:\\d+(?:-\\d+)?\\]' : ''))
        .join(''),
      'g',
    );
    const found = [...out.matchAll(rendered)];
    if (found.length !== 1) throw new Error(`beforeAnchors: ${rel} holds ${found.length === 0 ? 'no' : 'more than one'} line ${JSON.stringify(now)}`);
    const at = found[0].index!;
    out = out.slice(0, at) + before + out.slice(at + found[0][0].length);
  }
  return out;
}
