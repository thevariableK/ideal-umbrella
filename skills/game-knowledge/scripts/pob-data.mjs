// The PoB2 data export, for the plugin's scripts (amendment 17 §7, D-530; the export is C-67's, Appendix A.2).
//
// The scripts that read PoB's data (league-digest.mjs's pin check, overlay.mjs's rune lines, check-run.mjs's base and
// unique rules) read the export `scripts/pob-export.mjs` writes, never PoB's source: PoB's own data through its own
// loaders. They find it at the plugin root's `vendor/.pob-export/current.json` (the repository is the plugin, D-499),
// which names the live export's folder; `POB_EXPORT_DIR` names another folder holding a `current.json` (tests). With no
// export, `openExport` throws `ExportMissing`, naming what is missing; each caller says what it does then (check-run.mjs
// skips its rules with a stated line, the others stop). Nothing here falls back to PoB's source.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** The plugin root (the repository): three folders up from this script. */
export const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** The export's folder of folders, holding `current.json`: `POB_EXPORT_DIR`, else `<plugin root>/vendor/.pob-export`. */
export function exportRoot(env = process.env, root = PLUGIN_ROOT) {
  return env.POB_EXPORT_DIR && env.POB_EXPORT_DIR.trim() ? path.resolve(env.POB_EXPORT_DIR) : path.join(root, 'vendor', '.pob-export');
}

/** No export to read; the message names what is missing and how to make it. */
export class ExportMissing extends Error {
  constructor(what) {
    super(`the PoB data export is missing (${what}): run \`node scripts/pob-export.mjs\` in the plugin root to make it`);
    this.name = 'ExportMissing';
  }
}

/** The live export's folder: `<exportRoot>/<current.json's key>`. */
export function currentExportDir(dir = exportRoot()) {
  const file = path.join(dir, 'current.json');
  let key;
  try {
    key = JSON.parse(fs.readFileSync(file, 'utf8')).key;
  } catch {
    throw new ExportMissing(`no ${file}`);
  }
  if (typeof key !== 'string' || key === '') throw new ExportMissing(`${file} names no key`);
  const live = path.join(dir, key);
  if (!fs.existsSync(path.join(live, 'meta.json'))) throw new ExportMissing(`${path.join(live, 'meta.json')} isn't there`);
  return live;
}

/**
 * The export, opened: `{ dir, section(name), meta(), latestTree(), tree(version), bases(), defaultBases(), gems(),
 * uniques(), socketables() }`, each section parsed once. Throws `ExportMissing` when there is none, or when a section
 * can't be read.
 */
export function openExport(dir = exportRoot()) {
  const live = currentExportDir(dir);
  const cache = new Map();
  const section = (name) => {
    if (!cache.has(name)) {
      const file = path.join(live, `${name}.json`);
      try {
        cache.set(name, JSON.parse(fs.readFileSync(file, 'utf8')));
      } catch (e) {
        throw new ExportMissing(`its section ${name} can't be read: ${e.message}`);
      }
    }
    return cache.get(name);
  };
  const meta = () => section('meta');
  return {
    dir: live,
    section,
    meta,
    /** The pin's latest tree version: the last of `meta`'s `treeVersionList`. */
    latestTree() {
      const list = meta().treeVersionList ?? [];
      if (list.length === 0) throw new ExportMissing("its meta section lists no tree version");
      return list[list.length - 1];
    },
    tree: (version) => section(`tree-${version}`),
    /** `{ byKey, byName }`: every base definition under its base-type id, and each display name's ids in PoB's order, its default first. */
    bases: () => section('bases'),
    /** Each base name PoB loads → its default definition (the first of its name's list, PoB's `data.getItemBase`). */
    defaultBases() {
      const b = section('bases');
      const out = new Map();
      for (const [name, ids] of Object.entries(b.byName)) if (b.byKey[ids[0]]) out.set(name, b.byKey[ids[0]]);
      return out;
    },
    gems: () => section('gems').gems,
    /** Every unique PoB loads, by kind: an item type, or `generated`, `race`, `new` (Data/Uniques/Special/). */
    uniques: () => section('uniques').byType,
    /** `{ socketables: name → slot key → entry, order: [[name, slot key], …] in Data/ModRunes.lua's order }`. */
    socketables: () => section('socketables'),
  };
}

/** The unique kinds PoB loads from `Data/Uniques/Special/`, apart from the item types' files. */
export const SPECIAL_UNIQUE_KINDS = ['generated', 'race', 'new'];
