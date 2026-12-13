/**
 * `pobAnchor(file, anchor)` (D-532, C-70, amendment 17 §9): where an anchor resolves in the pinned PoB tree. Tests that
 * quote PoB find its lines through this, never by a literal line number, so an upgrade that moves PoB's code moves
 * nothing here. The anchors are `scripts/pob-anchors.mjs`'s (its header states how a function, a key, a fragment and a
 * scoped fragment resolve); this helper runs its `resolve` command, once per batch, and caches each answer.
 *
 * An anchor that doesn't resolve, or resolves twice, throws, naming it.
 */
import { spawnSync } from 'child_process';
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
