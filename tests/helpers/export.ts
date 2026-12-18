/**
 * `exportDescribe(name, fn)` (C-67, D-529): a synchronous `describe` for the tests that need the PoB data export.
 *
 * They register like engine tests (`engineDescribe`): the Jest globalSetup regenerated the export when stale or missing
 * and wrote its verdict to `POB_TEST_EXPORT`:
 * - `ok` → a plain `describe`;
 * - `POB_SKIP_ENGINE=1` → `describe.skip` (the export needs LuaJIT and the pinned checkout, as the engine does);
 * - otherwise → one failing test whose message is the cause.
 * `exportDir()` is the export they read: `<repo>/vendor/.pob-export/<key>/`, named by `current.json`, or under
 * `POB_EXPORT_DIR` when it names a folder (the canary's run on another PoB tree, D-544).
 *
 * D-530 (WU-172): it is also the one way a test reads PoB's data: `exportSection(name)` for a section as it is,
 * `exportPobData()` for the server's own reader of it (`src/services/pobData.ts`), `exportTree(version)` and
 * `exportLatestTree()` for a passive tree. No test parses PoB's `TreeData/`, `Data/` or `Modules/` files for data
 * the export holds.
 */
import fs from 'fs';
import path from 'path';
import { describe, it } from '@jest/globals';
import type { DescribeApi } from './engine';
import { PobData, type ExportTree } from '../../src/services/pobData';

export const REPO = path.resolve(__dirname, '..', '..');
export const EXPORT_ROOT =
  process.env.POB_EXPORT_DIR && path.isAbsolute(process.env.POB_EXPORT_DIR) ? process.env.POB_EXPORT_DIR : path.join(REPO, 'vendor', '.pob-export');

type Env = Readonly<Record<string, string | undefined>>;

/** The decision, separated from Jest's globals so it can be unit-tested. */
export function makeExportDescribe(env: Env, api: DescribeApi) {
  return (name: string, fn: () => void): void => {
    if (env.POB_SKIP_ENGINE === '1') {
      api.describeSkip(name, fn);
      return;
    }
    if (env.POB_TEST_EXPORT === 'ok') {
      api.describe(name, fn);
      return;
    }
    const cause = env.POB_TEST_EXPORT ?? 'the export was not generated (is the Jest globalSetup configured?)';
    api.describe(name, () => {
      api.it('the PoB data export is available', () => {
        throw new Error(`export-reading tests cannot run: ${cause}`);
      });
    });
  };
}

/**
 * `exportIt(name, fn)` (D-530): one test that needs the export, inside a plain `describe`: skipped under
 * POB_SKIP_ENGINE=1, run when the export is there, else failing with the cause, as `exportDescribe` decides.
 */
export function exportIt(name: string, fn: () => void | Promise<void>): void {
  if (process.env.POB_SKIP_ENGINE === '1') {
    it.skip(name, fn);
    return;
  }
  if (process.env.POB_TEST_EXPORT === 'ok') {
    it(name, fn);
    return;
  }
  const cause = process.env.POB_TEST_EXPORT ?? 'the export was not generated (is the Jest globalSetup configured?)';
  it(name, () => {
    throw new Error(`export-reading tests cannot run: ${cause}`);
  });
}

export function exportDescribe(name: string, fn: () => void): void {
  makeExportDescribe(process.env, {
    describe: (n, f) => describe(n, f),
    describeSkip: (n, f) => describe.skip(n, f),
    it: (n, f) => it(n, f),
  })(name, fn);
}

/** The current export's folder. */
export function exportDir(): string {
  const current = JSON.parse(fs.readFileSync(path.join(EXPORT_ROOT, 'current.json'), 'utf8')) as { key: string };
  return path.join(EXPORT_ROOT, current.key);
}

/** One section of the current export, parsed. */
export function exportSection<T = unknown>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(exportDir(), `${name}.json`), 'utf8')) as T;
}

/** The server's reader of the current export (`PobData`), as the tools read it. */
export function exportPobData(): PobData {
  return new PobData(exportDir);
}

/** The export's passive tree of a version (`tree-<version>.json`). */
export function exportTree(version: string): ExportTree {
  return exportSection<ExportTree>(`tree-${version}`);
}

/** The pin's latest tree version (the last of `meta`'s `treeVersionList`). */
export function exportLatestTreeVersion(): string {
  const list = exportSection<{ treeVersionList: string[] }>('meta').treeVersionList;
  return list[list.length - 1];
}

/** The pin's latest passive tree. */
export function exportLatestTree(): ExportTree {
  return exportTree(exportLatestTreeVersion());
}

/**
 * The export's passive tree of a version, for a test module's top level: an empty tree when there is no export, so
 * the module still loads and its `engineDescribe` or `exportDescribe` decides (skipped under POB_SKIP_ENGINE=1, else
 * failing with the cause). Never PoB's `tree.json`.
 */
export function exportTreeAtLoad(version: string): ExportTree {
  try {
    return exportTree(version);
  } catch {
    return { version, nodes: {}, classes: [], jewelSockets: [] };
  }
}

/** A tree's links both ways, from each node's `out` (the tree data's connections), to nodes the tree holds. */
export function treeLinks(tree: Pick<ExportTree, 'nodes'>): Map<number, Set<number>> {
  const links = new Map<number, Set<number>>();
  for (const [id, node] of Object.entries(tree.nodes)) {
    for (const c of node.out ?? []) {
      const [a, b] = [Number(id), Number(c)];
      if (!(String(b) in tree.nodes)) continue;
      if (!links.has(a)) links.set(a, new Set());
      if (!links.has(b)) links.set(b, new Set());
      links.get(a)!.add(b);
      links.get(b)!.add(a);
    }
  }
  return links;
}
