/**
 * The characterization corpus's own Jest project (amendment 17 §4, D-527, C-68; approval choice A): outside the
 * default run. The default config (`jest.config.cjs`) matches only `*.test.ts`, so the corpus files, `*.corpus.ts`,
 * never run in `pnpm test` or `pnpm run gate`; `tests/static/corpusProject.test.ts` checks that. Started by
 * `scripts/corpus.mjs capture` or `diff` (under the gate lock, from a temporary cwd), never by hand for a capture.
 * One file at a time, in band: each file starts its own PoB engine.
 */
const path = require('path');
const base = require('./jest.config.cjs');

/** @type {import('jest').Config} */
module.exports = {
  ...base,
  rootDir: __dirname,
  // ts-jest resolves its tsconfig from the cwd, and the corpus runs from a temporary one.
  transform: { '^.+\\.tsx?$': ['ts-jest', { tsconfig: path.join(__dirname, 'tsconfig.test.json') }] },
  testMatch: ['**/tests/corpus/**/*.corpus.ts'],
  testPathIgnorePatterns: ['/node_modules/'],
  maxWorkers: 1,
  testTimeout: 900000,
  verbose: false,
};
