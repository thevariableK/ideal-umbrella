#!/usr/bin/env node
/**
 * Start the built server as an MCP host would, load the Grenadator fixture, and check three stats. Uses temp
 * folders only, with trade and poe.ninja off. Run `pnpm build` first.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXPECTED = { Life: 2977, CombinedDPS: 104489.78, ChaosResist: 55 };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ideal-umbrella-smoke-'));
const dir = (name) => {
  const p = path.join(tmp, name);
  fs.mkdirSync(p);
  return p;
};
const env = { ...process.env, POB_DIRECTORY: dir('builds'), POB_GUIDES_DIRECTORY: dir('guides'), XDG_STATE_HOME: dir('state'), POE_TRADE_DISABLED: 'true', POE_NINJA_DISABLED: 'true' };
for (const k of ['POESESSID', 'POE_SESSION_ID']) delete env[k];
fs.copyFileSync(path.join(ROOT, 'tests', 'fixtures', 'builds', 'grenadator.xml'), path.join(env.POB_DIRECTORY, 'Grenadator.xml'));

const client = new Client({ name: 'smoke', version: '1' });
const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args });
  const text = r.content.map((c) => c.text ?? '').join('\n');
  if (r.isError) throw new Error(`${name}: ${text}`);
  return text;
};
try {
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(ROOT, 'build', 'index.js')], cwd: dir('cwd'), env, stderr: 'inherit' }));
  console.log(await call('lua_load_build', { build_name: 'Grenadator.xml' }));
  const stats = await call('lua_get_stats');
  console.log(stats);
  for (const [name, value] of Object.entries(EXPECTED)) {
    const m = new RegExp(`\\b${name}\\b"?\\W+?(-?[\\d,]+(?:\\.\\d+)?)`).exec(stats);
    const got = m ? Number(m[1].replace(/,/g, '')) : NaN;
    if (!(Math.abs(got - value) < 0.01)) throw new Error(`${name} is ${got}, expected ${value}`);
  }
  console.log('smoke: ok');
} catch (error) {
  console.error(`smoke: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.close().catch(() => undefined);
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
