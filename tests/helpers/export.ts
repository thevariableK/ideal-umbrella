/**
 * `exportDescribe(name, fn)` (C-67, D-529): a synchronous `describe` for the tests that need the PoB data export.
 *
 * They register like engine tests (`engineDescribe`): the Jest globalSetup regenerated the export when stale or missing
 * and wrote its verdict to `POB_TEST_EXPORT`:
 * - `ok` → a plain `describe`;
 * - `POB_SKIP_ENGINE=1` → `describe.skip` (the export needs LuaJIT and the pinned checkout, as the engine does);
 * - otherwise → one failing test whose message is the cause.
 * `exportDir()` is the export they read: `<repo>/vendor/.pob-export/<key>/`, named by `current.json`.
 */
import fs from 'fs';
import path from 'path';
import { describe, it } from '@jest/globals';
import type { DescribeApi } from './engine';

export const REPO = path.resolve(__dirname, '..', '..');
export const EXPORT_ROOT = path.join(REPO, 'vendor', '.pob-export');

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
