#!/usr/bin/env node
/**
 * The gate lock (amendment 17 §5, D-528, C-69): one lock file per machine, outside every checkout, so two gates (or a
 * gate and a pin upgrade, a corpus capture or the canary) never run at once on one machine, whichever checkout or
 * worktree they start from.
 *
 *   node scripts/gate-lock.mjs [--lock <path>] -- <command> [args...]   run the command under the lock
 *   node scripts/gate-lock.mjs [--lock <path>] status                   print the holder, if any
 *
 * The lock is `%LOCALAPPDATA%\ideal-umbrella\gate.lock` on Windows and `~/.local/state/ideal-umbrella/gate.lock`
 * elsewhere, resolved from the user's home and never from XDG_STATE_HOME (Jest points that at a temporary folder). It
 * is created exclusively and holds the holder's process id and the folder it runs in. A lock whose process is dead is
 * stale and is replaced. While a live lock is held, a second holder is refused, naming the holder and its folder.
 *
 * It is re-entrant for the holder's children: the holder passes its process id in IDEAL_UMBRELLA_GATE_LOCK, and a
 * process whose variable names the live holder proceeds without taking the lock (pin-upgrade.mjs's gate step runs
 * `pnpm run gate` inside the script's lock). The functions take the lock's path as a parameter, so tests never touch
 * the real one.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const LOCK_ENV = 'IDEAL_UMBRELLA_GATE_LOCK';

/** Exit code of a command refused because another holder has the lock (EX_TEMPFAIL). */
export const REFUSED = 75;

/** The lock's one path on this machine: from the user's home (or LOCALAPPDATA on Windows), never XDG_STATE_HOME. */
export function defaultLockPath({ platform = process.platform, env = process.env, home = os.homedir() } = {}) {
  const p = platform === 'win32' ? path.win32 : path.posix;
  if (platform === 'win32') {
    const local = env.LOCALAPPDATA && p.isAbsolute(env.LOCALAPPDATA) ? env.LOCALAPPDATA : p.join(home, 'AppData', 'Local');
    return p.join(local, 'ideal-umbrella', 'gate.lock');
  }
  return p.join(home, '.local', 'state', 'ideal-umbrella', 'gate.lock');
}

/** Whether a process id names a running process. */
export function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    // EPERM: it exists, but belongs to someone else.
    return e.code === 'EPERM';
  }
}

/** The lock's holder, `{pid, folder, since}`, or null when there is no lock file or it can't be read. */
export function readHolder(lockPath) {
  let text;
  try {
    text = fs.readFileSync(lockPath, 'utf8');
  } catch {
    return null;
  }
  try {
    const h = JSON.parse(text);
    return { pid: Number(h.pid), folder: String(h.folder ?? '?'), since: String(h.since ?? '?') };
  } catch {
    // Half-written or foreign: no live holder can be named, so it counts as stale.
    return { pid: 0, folder: '?', since: '?' };
  }
}

function describe(h) {
  return `process ${h.pid} in ${h.folder} (since ${h.since})`;
}

/**
 * Take the lock. Returns `{ status: 'taken', release }`, `{ status: 'reentrant', holder, release }` (release does
 * nothing), or `{ status: 'held', holder, message }`. Throws only on a file-system error other than the lock existing.
 */
export function acquire(lockPath, { pid = process.pid, folder = process.cwd(), env = process.env, now = () => new Date() } = {}) {
  const want = Number(env[LOCK_ENV]);
  if (want) {
    const h = readHolder(lockPath);
    if (h && h.pid === want && alive(h.pid)) return { status: 'reentrant', holder: h, release() {} };
  }
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  const body = `${JSON.stringify({ pid, folder, since: now().toISOString() })}\n`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      fs.writeFileSync(lockPath, body, { flag: 'wx' });
      let released = false;
      return {
        status: 'taken',
        release() {
          if (released) return;
          released = true;
          const h = readHolder(lockPath);
          if (h && h.pid === pid) fs.rmSync(lockPath, { force: true });
        },
      };
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    const h = readHolder(lockPath);
    if (h && alive(h.pid)) {
      return { status: 'held', holder: h, message: `the gate lock ${lockPath} is held by ${describe(h)}; wait for it to finish` };
    }
    // Stale: its process is gone. Replace it (once; a racing taker wins and is reported on the second pass).
    fs.rmSync(lockPath, { force: true });
  }
  const h = readHolder(lockPath) ?? { pid: 0, folder: '?', since: '?' };
  return { status: 'held', holder: h, message: `the gate lock ${lockPath} is held by ${describe(h)}; wait for it to finish` };
}

/**
 * Run `fn(env)` under the lock: `env` is the environment for children, with LOCK_ENV naming the holder. Throws with
 * the refusal's message when another process holds it.
 */
export async function withGateLock(fn, { lockPath = defaultLockPath(), env = process.env, folder = process.cwd() } = {}) {
  const lock = acquire(lockPath, { env, folder });
  if (lock.status === 'held') {
    const err = new Error(lock.message);
    err.code = 'GATE_LOCK_HELD';
    throw err;
  }
  const holderPid = lock.status === 'reentrant' ? lock.holder.pid : process.pid;
  try {
    return await fn({ ...env, [LOCK_ENV]: String(holderPid) });
  } finally {
    lock.release();
  }
}

/** One argument for cmd.exe's command line. */
function cmdQuote(a) {
  return /^[\w@%+=:,./\\-]+$/.test(a) ? a : `"${a.replace(/"/g, '""')}"`;
}

function parseArgs(argv) {
  let lockPath = defaultLockPath();
  const rest = [...argv];
  while (rest.length > 0 && rest[0] !== '--') {
    const a = rest.shift();
    if (a === '--lock' && rest.length > 0) lockPath = path.resolve(rest.shift());
    else if (a === 'status') return { lockPath, status: true };
    else throw new Error(`unknown argument ${a}`);
  }
  if (rest[0] !== '--' || rest.length < 2) throw new Error('usage: gate-lock.mjs [--lock <path>] -- <command> [args...] | status');
  return { lockPath, command: rest[1], args: rest.slice(2) };
}

export async function main(argv) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (e) {
    console.error(`gate-lock: ${e.message}`);
    return 2;
  }
  if (opts.status) {
    const h = readHolder(opts.lockPath);
    if (!h) console.log(`gate-lock: ${opts.lockPath}: free`);
    else console.log(`gate-lock: ${opts.lockPath}: ${alive(h.pid) ? 'held by' : 'stale, last held by'} ${describe(h)}`);
    return 0;
  }
  const lock = acquire(opts.lockPath);
  if (lock.status === 'held') {
    console.error(`gate-lock: refused: ${lock.message}`);
    return REFUSED;
  }
  const holderPid = lock.status === 'reentrant' ? lock.holder.pid : process.pid;
  const release = () => lock.release();
  process.on('exit', release);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
    try {
      process.on(sig, () => {
        release();
        process.exit(130);
      });
    } catch {
      // not a signal on this platform
    }
  }
  const env = { ...process.env, [LOCK_ENV]: String(holderPid) };
  const command = opts.command === 'node' ? process.execPath : opts.command;
  // Windows runs a .cmd shim (pnpm, mise) only through a shell, given one command line.
  const child =
    process.platform === 'win32' && !path.isAbsolute(command) && !/\.(exe|com)$/i.test(command)
      ? spawn([command, ...opts.args].map(cmdQuote).join(' '), { stdio: 'inherit', env, shell: true })
      : spawn(command, opts.args, { stdio: 'inherit', env });
  return await new Promise((resolve) => {
    child.on('error', (e) => {
      console.error(`gate-lock: ${opts.command} could not run: ${e.message}`);
      resolve(1);
    });
    child.on('exit', (code, signal) => resolve(code ?? (signal ? 1 : 0)));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
