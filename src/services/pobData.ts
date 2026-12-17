/**
 * The PoB2 data export, read (amendment 17 §7, D-530; C-67's export, Appendix A.2).
 *
 * Every TypeScript reader of PoB's data reads it through this module, never PoB's source: the tree service and its tools
 * (each `tree-<v>` section), the file reader (`meta`, `bases`, `gems`, `skills`, `uniques`, `config-options`), the overlay's
 * names (`bases`, `socketables`, `uniques`) and the config labels (`config-options`). The export is a file the server
 * checks after its handshake (`src/engine/pobExport.ts`), so a read takes no engine lock (C-43).
 *
 * `PobData` finds the live export through `current.json` at each read (the server may regenerate it while it runs) and
 * keeps each section it parsed for that export's folder only. With no export it throws `ExportMissingError`, naming the
 * missing file: no reader falls back to PoB's source.
 */
import fs from 'fs';
import path from 'path';
import { defaultExportDir } from '../engine/pobExport.js';
import { packageRoot } from '../utils/packageRoot.js';

// ---------------------------------------------------------------------------------------------------
// The sections' shapes (the fields the readers use; Appendix A.2)

/** `meta.json`. */
export interface ExportMeta {
  pobVersion?: string;
  /** PoB's `treeVersionList`, oldest first. */
  treeVersionList: string[];
  latestTreeVersion: string;
  outputKeys?: string[];
}

/** A node of a `tree-<v>.json` (PoB's node through `main:LoadTree`). */
export interface ExportTreeNode {
  id: number;
  name?: string;
  icon?: string;
  type?: string;
  ascendancyName?: string;
  isKeystone?: boolean;
  isNotable?: boolean;
  isMastery?: boolean;
  isJewelSocket?: boolean;
  isAscendancyStart?: boolean;
  classesStart?: string[];
  stats: string[];
  isAttribute?: boolean;
  /** U-8 (the v0.25.0 upgrade): the 1_0 tree's multiple-choice node, its options inline (`options`, each by `effectId`). */
  isMultipleChoiceVariant?: boolean;
  /**
   * An attribute node's or a multiple-choice variant node's options, in PoB's order: each its name, a variant's
   * `effectId`, and for an attribute option PoB v0.25.0 adds, the nodes unlocking it (`unlockedBy`).
   */
  options?: Array<{ name?: string; effectId?: number; unlockedBy?: number[] }>;
  /** The tree data's connections, in its order, each once. */
  out: number[];
  /** PoB's adjacency both ways (`linkedId`). */
  linked: number[];
}

/** A `tree-<v>.json`. */
export interface ExportTree {
  version: string;
  display?: string;
  nodes: Record<string, ExportTreeNode>;
  classes: Array<{
    name: string;
    integerId?: number;
    startNodeId?: number;
    ascendancies: Array<{ id?: string; name?: string; internalId?: string; startNodeId?: number }>;
  }>;
  jewelSockets: number[];
}

/**
 * A base definition (`bases.json`'s `byKey` entry, keyed by GGG's base-type id since PoB 0.25): PoB's fields, its id,
 * its display name, its file, whether PoB loads it and whether it is its name's default (`data.getItemBase`).
 */
export interface ExportBase {
  id: string;
  name: string;
  file: string;
  default: boolean;
  loadedByPoB: boolean;
  implicitLines: string[];
  hidden?: boolean;
  type?: string;
  subType?: string;
  implicit?: string;
  tags?: Record<string, boolean>;
  flask?: { buff?: string[] };
  charm?: { buff?: string[] };
  [field: string]: unknown;
}

/**
 * `bases.json`: every definition under its id, and each display name's ids in PoB's order, its default first
 * (`data.itemBasesByName`). U-4 (the v0.26.0 upgrade, schema 6): `renamed` maps each old name of a base PoB renamed to
 * its new name (`data.renamedBases`); PoB resolves an old name to the new name's bases, and byName leaves it out.
 */
export interface ExportBases {
  byKey: Record<string, ExportBase>;
  byName: Record<string, string[]>;
  renamed?: Record<string, string>;
}

/** A gem (`gems.json`'s entry, `Data/Gems.lua` as PoB loads it). */
export interface ExportGem {
  name?: string;
  gameId?: string;
  variantId?: string;
  grantedEffectId?: string;
  gemType?: string;
  support?: boolean;
  [field: string]: unknown;
}

/** A skill (`skills.json`'s entry: the fields the readers use). */
export interface ExportSkill {
  id: string;
  name?: string;
  support: boolean;
  legacy: boolean;
  reservesSpirit: boolean;
  [field: string]: unknown;
}

/** A unique (`uniques.json`'s entry): its text whole, its first line and its second. */
export interface ExportUnique {
  name?: string;
  base?: string;
  text: string;
}

/**
 * A socketable's entry for one slot key (`socketables.json`): its lines, and its Bonded lines apart, without their
 * `Bonded: ` prefix (PoB 0.24's `bonded`).
 */
export interface ExportSocketableSlot {
  lines: string[];
  statOrder?: number[];
  bonded?: { lines: string[]; statOrder?: number[] };
  type?: string;
  levelReq?: number;
  [field: string]: unknown;
}

/** `socketables.json`: name → slot key → entry, and each [name, slot key] in `Data/ModRunes.lua`'s order. */
export interface ExportSocketables {
  socketables: Record<string, Record<string, ExportSocketableSlot>>;
  order: Array<[string, string]>;
}

/** A config option (`config-options.json`, in ConfigOptions' order). */
export interface ExportConfigOption {
  var: string;
  section?: string;
  type?: string;
  label?: string;
  list?: Array<{ val?: unknown; label?: string }>;
  defaultIndex?: number;
  [field: string]: unknown;
}

// ---------------------------------------------------------------------------------------------------
// Finding the export

/** No export to read: `current.json` is missing or names a folder that isn't there. */
export class ExportMissingError extends Error {
  constructor(readonly what: string) {
    super(
      `the PoB data export is missing (${what}): the server regenerates it after its handshake; ` +
        'to see why it can\'t, run `node scripts/pob-export.mjs` in the repository',
    );
    this.name = 'ExportMissingError';
  }
}

/** The live export's folder under `exportRoot` (`<exportRoot>/<current.json's key>`). */
export function currentExportDir(exportRoot: string): string {
  const file = path.join(exportRoot, 'current.json');
  let key: unknown;
  try {
    key = (JSON.parse(fs.readFileSync(file, 'utf8')) as { key?: unknown }).key;
  } catch {
    throw new ExportMissingError(`no ${file}`);
  }
  if (typeof key !== 'string' || key === '') throw new ExportMissingError(`${file} names no key`);
  const dir = path.join(exportRoot, key);
  if (!fs.existsSync(path.join(dir, 'meta.json'))) throw new ExportMissingError(`${path.join(dir, 'meta.json')} isn't there`);
  return dir;
}

// ---------------------------------------------------------------------------------------------------
// The reader

/** The export's sections, parsed once per export folder. */
export class PobData {
  private cacheDir: string | null = null;
  private readonly cache = new Map<string, unknown>();

  /** `locate` gives the live export's folder (default: `currentExportDir` of the package's `vendor/.pob-export`). */
  constructor(private readonly locate: () => string) {}

  /** The live export's folder; throws `ExportMissingError` when there is none. */
  dir(): string {
    const dir = this.locate();
    if (dir !== this.cacheDir) {
      this.cache.clear();
      this.cacheDir = dir;
    }
    return dir;
  }

  /** One section, parsed (`<dir>/<name>.json`). */
  section<T>(name: string): T {
    const dir = this.dir();
    const hit = this.cache.get(name);
    if (hit !== undefined) return hit as T;
    const file = path.join(dir, `${name}.json`);
    let value: T;
    try {
      value = JSON.parse(fs.readFileSync(file, 'utf8')) as T;
    } catch (error) {
      throw new ExportMissingError(`its section ${name} can't be read: ${(error as Error).message}`);
    }
    this.cache.set(name, value);
    return value;
  }

  meta(): ExportMeta {
    return this.section<ExportMeta>('meta');
  }

  /** The tree versions the export serves, oldest first (`meta`'s `treeVersionList`). */
  treeVersions(): string[] {
    return [...this.meta().treeVersionList];
  }

  /** The pin's latest tree version (the last of `treeVersionList`). */
  latestTreeVersion(): string {
    const list = this.meta().treeVersionList;
    const latest = list[list.length - 1];
    if (latest === undefined) throw new ExportMissingError("its meta section lists no tree version");
    return latest;
  }

  tree(version: string): ExportTree {
    return this.section<ExportTree>(`tree-${version}`);
  }

  bases(): ExportBases {
    return this.section<ExportBases>('bases');
  }

  gems(): Record<string, ExportGem> {
    return this.section<{ gems: Record<string, ExportGem> }>('gems').gems;
  }

  skills(): Record<string, ExportSkill> {
    return this.section<{ skills: Record<string, ExportSkill> }>('skills').skills;
  }

  /** Every unique PoB loads, by its kind (an item type, `generated`, `race`, `new`). */
  uniques(): Record<string, ExportUnique[]> {
    return this.section<{ byType: Record<string, ExportUnique[]> }>('uniques').byType;
  }

  socketables(): ExportSocketables {
    return this.section<ExportSocketables>('socketables');
  }

  configOptions(): ExportConfigOption[] {
    return this.section<{ options: ExportConfigOption[] }>('config-options').options;
  }
}

const defaults = new Map<string, PobData>();

/** The package's export (`<root>/vendor/.pob-export`, as `scripts/pob-export.mjs` writes it), one reader per root. */
export function defaultPobData(root: string = packageRoot()): PobData {
  let data = defaults.get(root);
  if (!data) {
    const exportRoot = defaultExportDir(root);
    data = new PobData(() => currentExportDir(exportRoot));
    defaults.set(root, data);
  }
  return data;
}

// ---------------------------------------------------------------------------------------------------
// Derived reads shared by several readers

/** Each base name PoB loads, and its default definition (the first of its name's list, PoB's `data.getItemBase`). */
export function defaultBases(bases: ExportBases): Map<string, ExportBase> {
  const out = new Map<string, ExportBase>();
  for (const [name, ids] of Object.entries(bases.byName)) {
    const base = bases.byKey[ids[0]];
    if (base !== undefined) out.set(name, base);
  }
  return out;
}

/** PoB's colour codes (`^x<rrggbb>`, `^<digit>`). */
const COLOUR = /\^x[0-9A-Fa-f]{6}|\^[0-9]/g;

/** Each config option's label (D-479): PoB's label, colour codes and a trailing colon removed; an option's first one. */
export function configLabels(options: readonly ExportConfigOption[]): Map<string, string> {
  const labels = new Map<string, string>();
  for (const o of options) {
    if (typeof o.var !== 'string' || typeof o.label !== 'string') continue;
    const clean = o.label.replace(COLOUR, '').trim().replace(/:$/, '').trim();
    if (clean !== '' && !labels.has(o.var)) labels.set(o.var, clean);
  }
  return labels;
}
