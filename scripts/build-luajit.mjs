#!/usr/bin/env node
/**
 * Windows only: build the LuaJIT commit mise.toml pins into tools/luajit/ (luajit.exe + lua51.dll) with the
 * Visual Studio C++ tools. PoB2's Lua uses `+=`, which no LuaJIT release or package has. The build is dynamic,
 * so PoB's own runtime/lua-utf8.dll loads into it. Idempotent: does nothing when that commit is already built.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = 'https://github.com/LuaJIT/LuaJIT.git';
const OUT = path.join(ROOT, 'tools', 'luajit');
const SRC = path.join(ROOT, 'tools', 'src', 'luajit');
const STAMP = path.join(OUT, 'commit.txt');

function pinnedCommit() {
  const m = /mise-luaJIT"\s*=\s*\{\s*version\s*=\s*"ref:([0-9a-f]{40})"/.exec(fs.readFileSync(path.join(ROOT, 'mise.toml'), 'utf8'));
  if (!m) throw new Error('mise.toml has no pinned LuaJIT commit');
  return m[1];
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', ...opts });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (exit ${r.status}):\n${r.stdout}${r.stderr}`);
  return r.stdout.trim();
}

function vcvars() {
  const vswhere = path.join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft Visual Studio', 'Installer', 'vswhere.exe');
  const found = fs.existsSync(vswhere)
    ? run(vswhere, ['-latest', '-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath'])
    : '';
  if (!found) throw new Error('no Visual Studio C++ tools found: install "Visual Studio Build Tools" with the C++ workload');
  return path.join(found, 'VC', 'Auxiliary', 'Build', 'vcvars64.bat');
}

function main() {
  if (process.platform !== 'win32') {
    console.log('build-luajit: Windows only; on Linux mise installs LuaJIT (mise.toml)');
    return;
  }
  const commit = pinnedCommit();
  const exe = path.join(OUT, 'luajit.exe');
  if (fs.existsSync(exe) && fs.existsSync(path.join(OUT, 'lua51.dll')) && fs.existsSync(STAMP) && fs.readFileSync(STAMP, 'utf8').trim() === commit) return;

  const bat = vcvars();
  fs.mkdirSync(SRC, { recursive: true });
  if (!fs.existsSync(path.join(SRC, '.git'))) run('git', ['init', '--quiet', SRC]);
  run('git', ['-C', SRC, 'fetch', '--quiet', '--depth', '1', REPO, commit]);
  run('git', ['-C', SRC, '-c', 'core.autocrlf=false', '-c', 'advice.detachedHead=false', 'checkout', '--quiet', '--force', commit]);

  // msvcbuild.bat runs the tools it builds by bare name, which this variable forbids.
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.toLowerCase() === 'nodefaultcurrentdirectoryinexepath') delete env[k];
  const src = path.join(SRC, 'src');
  for (const f of ['luajit.exe', 'lua51.dll']) fs.rmSync(path.join(src, f), { force: true });
  run('cmd.exe', ['/d', '/s', '/c', `"call "${bat}" >nul && call .\\msvcbuild.bat"`], { cwd: src, env, windowsVerbatimArguments: true });

  // msvcbuild.bat exits 0 even when a step fails, so check its products.
  fs.mkdirSync(OUT, { recursive: true });
  fs.rmSync(STAMP, { force: true });
  for (const f of ['luajit.exe', 'lua51.dll']) fs.copyFileSync(path.join(src, f), path.join(OUT, f));
  const probe = run(exe, ['-e', 'local x = 1; x += 2; io.write(x)']);
  if (probe !== '3') throw new Error(`the built luajit printed ${JSON.stringify(probe)} instead of 3`);
  fs.writeFileSync(STAMP, `${commit}\n`);
  console.log(`build-luajit: built ${exe}`);
}

try {
  main();
} catch (error) {
  console.error(`build-luajit: ${error.message}`);
  process.exitCode = 1;
}
