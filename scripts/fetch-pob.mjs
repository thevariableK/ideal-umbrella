#!/usr/bin/env node
/**
 * Fetch the pinned PathOfBuilding-PoE2 checkout (pob-pin.json, C-6) into vendor/, on Linux and Windows.
 * Sparse + blob-less + depth-1 clone of the pinned tag (spike S-2): ~5 MiB download, ~50 MB on disk.
 *
 *   node scripts/fetch-pob.mjs                         the pin into vendor/PathOfBuilding-PoE2
 *   node scripts/fetch-pob.mjs <tag> <commit> <dest>   another tag of the pin's repository into <dest>
 *
 * No arguments: idempotent. When vendor/ is already a complete, unmodified checkout of the pinned commit it
 * exits before any git network command. HEAD alone is not enough: a `--no-checkout` clone has HEAD at the pin
 * before a single file is written, and a locally edited file leaves HEAD unchanged. Any other state (absent,
 * interrupted, partial, edited, wrong commit) is replaced by a fresh clone.
 *
 * The tag-and-destination mode is the pin upgrade's staging tree (scripts/pin-upgrade.mjs, amendment 16 §4
 * step 1, D-508): the same sparse clone of <tag>, which must point at <commit> (so a tag moved in between
 * fails loudly), into <dest>, which must not exist yet. It never touches vendor/ or pob-pin.json. A relative
 * <dest> is relative to the repository root.
 *
 * `cloneRef` is the same sparse clone of any ref of any repository, exported for the canary (scripts/pob-canary.mjs,
 * D-544), which clones PoB's `beta` outside the checkout; importing this module runs nothing.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PIN = JSON.parse(fs.readFileSync(path.join(ROOT, 'pob-pin.json'), 'utf8'));
const WINDOWS = process.platform === 'win32';
const LUA_UTF8 = 'runtime/lua-utf8.dll';
/** PoB's files as on Linux, whatever the platform's or the user's line endings: we hash and parse them. */
const RAW = ['-c', 'core.autocrlf=false', '-c', 'core.eol=lf', '-c', 'advice.detachedHead=false'];

/** git, from the repository root with this process's environment unless `opts` names another cwd and env. */
function git(args, opts = {}) {
  return spawnSync('git', args, {
    cwd: opts.cwd ?? ROOT,
    env: { ...(opts.env ?? process.env), GIT_TERMINAL_PROMPT: '0' },
    encoding: 'utf8',
    windowsHide: true,
  });
}

function gitOk(args, opts = {}) {
  const r = git(args, opts);
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr.trim()}`);
  return r.stdout.trim();
}

/** The sparse checkout's patterns: what the engine loads, without PoB's images and its Export tool. */
export function sparsePatterns(windows = WINDOWS) {
  // Windows uses the lua-utf8 module PoB ships; Linux gets it from luarocks (mise.toml).
  return ['/manifest.xml', '/runtime/lua/', ...(windows ? [`/${LUA_UTF8}`] : []), '/src/', '!/src/Export/', '!*.png', '!*.zst', '!*.jpg'];
}

/**
 * The sparse, blob-less, depth-1 clone of `ref` (a tag or a branch) of `repo` into `dir` (absent), checked out at
 * `commit`, or at the ref's own commit when `commit` is null; with `verify`, the ref must point at `commit`. Returns the
 * commit checked out. `env` and `cwd` are git's (the canary passes its safe environment and a temporary folder); by
 * default this process's and the repository root.
 */
export function cloneRef({ repo, ref, dir, commit = null, verify = true, env = undefined, cwd = undefined }) {
  const o = { env, cwd };
  gitOk([...RAW, 'clone', '--quiet', '--filter=blob:none', '--no-checkout', '--depth', '1', '--branch', ref, repo, dir], o);
  gitOk(['-C', dir, 'config', 'core.autocrlf', 'false'], o);
  gitOk(['-C', dir, 'config', 'core.eol', 'lf'], o);
  // A partial clone fetches any other commit on demand, so the checkout alone would succeed on a commit that isn't the tag's.
  const head = gitOk(['-C', dir, 'rev-parse', 'HEAD'], o);
  if (commit && verify && head !== commit) throw new Error(`${ref} is at ${head}, not ${commit}`);
  const at = commit ?? head;
  gitOk(['-C', dir, 'sparse-checkout', 'set', '--no-cone', ...sparsePatterns()], o);
  gitOk([...RAW, '-C', dir, 'checkout', '--quiet', at], o); // fails loudly if the tag was moved
  if (gitOk(['-C', dir, 'rev-parse', 'HEAD'], o) !== at) throw new Error(`${dir} is not at ${at}`);
  if (!fs.existsSync(path.join(dir, 'src', 'HeadlessWrapper.lua'))) throw new Error(`${dir} has no src/HeadlessWrapper.lua`);
  return at;
}

/** The sparse clone of `tag` into `dir` (absent), checked out at `commit`. */
function cloneTag(tag, commit, dir, tagIsCommit) {
  cloneRef({ repo: PIN.repo, ref: tag, dir, commit, verify: tagIsCommit });
}

/**
 * Local-only checks (no git command here contacts the remote): `dir` is its own repository (not the enclosing
 * worktree), HEAD is the pin, the entry point exists, and no tracked file differs from the index or the index
 * from HEAD. Untracked files are ignored: they never affect checkPin's hashes.
 */
function pinnedAndClean(dir) {
  if (!fs.existsSync(path.join(dir, '.git')) || !fs.existsSync(path.join(dir, 'src', 'HeadlessWrapper.lua'))) return false;
  const head = git(['-C', dir, 'rev-parse', 'HEAD']);
  if (head.status !== 0 || head.stdout.trim() !== PIN.commit) return false;
  const st = git(['-C', dir, 'status', '--porcelain', '--untracked-files=no', '--no-renames']);
  if (st.status !== 0 || st.stdout.trim() !== '') return false;
  // A Windows checkout made without core.eol=lf has CRLF files, which git status calls clean.
  if (WINDOWS && git(['-C', dir, 'config', '--local', 'core.eol']).stdout.trim() !== 'lf') return false;
  if (WINDOWS && !fs.existsSync(path.join(dir, ...LUA_UTF8.split('/')))) {
    if (git(['-C', dir, 'ls-tree', '--name-only', 'HEAD', LUA_UTF8]).stdout.trim() !== '') return false;
  }
  return true;
}

const remove = (dir) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });

/** Rename, retried on Windows while a virus scanner or indexer still holds a new file open. */
function move(from, to) {
  for (let attempt = 0; ; attempt++) {
    try {
      fs.renameSync(from, to);
      return;
    } catch (error) {
      if (!WINDOWS || attempt >= 20 || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
    }
  }
}

/**
 * Clone into a staging dir beside `dest` and move it into place only once it is complete, so an interrupted
 * fetch never leaves a half-populated `dest` behind.
 */
function install(tag, commit, dest, tagIsCommit) {
  const parent = path.dirname(dest);
  fs.mkdirSync(parent, { recursive: true });
  const stage = fs.mkdtempSync(path.join(parent, '.fetch-pob.'));
  try {
    const staged = path.join(stage, 'pob');
    cloneTag(tag, commit, staged, tagIsCommit);
    if (!tagIsCommit) remove(dest);
    move(staged, dest);
  } finally {
    remove(stage);
  }
}

function main(args) {
  if (args.length === 3) {
    const dest = path.resolve(ROOT, args[2]);
    if (fs.existsSync(dest)) {
      console.error(`fetch-pob: ${args[2]} already exists; give a folder that doesn't`);
      return 2;
    }
    install(args[0], args[1], dest, true);
    return 0;
  }
  if (args.length !== 0) {
    console.error('usage: node scripts/fetch-pob.mjs [<tag> <commit> <dest>]');
    return 2;
  }
  const dest = path.join(ROOT, 'vendor', 'PathOfBuilding-PoE2');
  if (pinnedAndClean(dest)) return 0;
  install(PIN.tag, PIN.commit, dest, false);
  return pinnedAndClean(dest) ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(`fetch-pob: ${error.message}`);
    process.exitCode = 1;
  }
}
