#!/usr/bin/env node
/**
 * The entry (C-7). This is the only module that reads `process.env`, computes the path defaults,
 * installs process listeners and connects stdio. Everything below it gets its dependencies from
 * `createServer(deps)`.
 */

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { spawn, spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

import { createServer, type ServerDeps } from "./server/createServer.js";
import { readPin } from "./engine/pinCheck.js";
import { PobExport } from "./engine/pobExport.js";
import { PobData, currentExportDir } from "./services/pobData.js";
import { createCredentialGetter } from "./trade/credentials.js";
import { TRADE_SEARCH_PACE, type SearchPace } from "./trade/rateLimiter.js";
import { defaultGuidesDirectory } from "./utils/guidesPath.js";
import { packageRoot } from "./utils/packageRoot.js";

/**
 * The entry's path defaults (C-7, D-16, C-16, C-34):
 * - `pobDirectory` = `POB_DIRECTORY`, else `Path of Building (PoE2)/Builds` in `documentsDir` (`~/Documents`,
 *   or on Windows wherever the Documents folder is, which OneDrive can move);
 * - `stateDir` = `$XDG_STATE_HOME/ideal-umbrella`, else `~/.local/state/ideal-umbrella`;
 * - `guidesDirectory` = `POB_GUIDES_DIRECTORY`, else `Guides` beside the builds folder (D-154).
 * An empty value counts as unset. Nothing is created here.
 */
export function entryDefaults(
  env: Readonly<Record<string, string | undefined>>,
  homeDir: string = os.homedir(),
  documentsDir: string = path.join(homeDir, "Documents"),
): { pobDirectory: string; stateDir: string; guidesDirectory: string } {
  const pobDirectory = env.POB_DIRECTORY
    ? env.POB_DIRECTORY
    : path.join(documentsDir, "Path of Building (PoE2)", "Builds");
  const stateHome = env.XDG_STATE_HOME ? env.XDG_STATE_HOME : path.join(homeDir, ".local", "state");
  const guidesDirectory = env.POB_GUIDES_DIRECTORY
    ? env.POB_GUIDES_DIRECTORY
    : defaultGuidesDirectory(pobDirectory);
  return { pobDirectory, stateDir: path.join(stateHome, "ideal-umbrella"), guidesDirectory };
}

/**
 * The Windows Documents folder, or undefined elsewhere or when it can't be read. PoB2 saves there, and OneDrive
 * backup or the user can move it, so `~/Documents` may be the wrong folder.
 */
export function windowsDocuments(env: Readonly<Record<string, string | undefined>>): string | undefined {
  if (process.platform !== "win32") return undefined;
  const key = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders";
  const reg = path.join(env.SystemRoot ?? "C:\\Windows", "System32", "reg.exe");
  const r = spawnSync(reg, ["query", key, "/v", "Personal"], { encoding: "utf8", windowsHide: true, timeout: 5000 });
  const raw = /^\s*Personal\s+REG_(?:EXPAND_)?SZ\s+(.+?)\s*$/m.exec(r.stdout ?? "")?.[1];
  // reg.exe prints in the console's code page: a name it garbled is no use.
  if (!raw || raw.includes("\uFFFD")) return undefined;
  const dir = raw.replace(/%([^%]+)%/g, (whole, name: string) => {
    const found = Object.keys(env).find((k) => k.toLowerCase() === name.toLowerCase());
    return (found && env[found]) || whole;
  });
  return path.isAbsolute(dir) && !dir.includes("%") && fs.existsSync(dir) ? dir : undefined;
}

/**
 * The trade limiter's search pace (D-461): on, 45 s between searches and at most 7 in 300 s. Only a
 * test's spawned server turns it off, with `POB_TEST_TRADE_PACE=off` (`spawnServer` sets it; its servers
 * keep trade off anyway).
 */
export function entryTradePace(env: Readonly<Record<string, string | undefined>>): SearchPace | null {
  return env.POB_TEST_TRADE_PACE === "off" ? null : TRADE_SEARCH_PACE;
}

/**
 * C-67 (D-529): the PoB data export the server checks after the handshake, regenerating it when stale or missing.
 * `POB_EXPORT_CHECK=off` leaves it out (Jest's setup sets it when the engine is skipped, so spawned test servers don't
 * each regenerate it); the export-reading tools then run without waiting for it.
 */
export function entryPobExport(env: Readonly<Record<string, string | undefined>>, root: string = packageRoot()): PobExport | undefined {
  if (env.POB_EXPORT_CHECK === "off") return undefined;
  const exportDir = entryExportDir(env);
  return new PobExport({ root, commit: readPin(root).commit, env, spawn, nodePath: process.execPath, ...(exportDir ? { exportDir } : {}) });
}

/**
 * The export's folder when `POB_EXPORT_DIR` names one (an absolute path), else undefined: the package's
 * `vendor/.pob-export`. The canary (D-544, C-75) sets it, so its Jest run on a PoB tree other than the pin's reads and
 * writes that tree's export, never the pin's.
 */
export function entryExportDir(env: Readonly<Record<string, string | undefined>>): string | undefined {
  const dir = env.POB_EXPORT_DIR;
  return dir && path.isAbsolute(dir) ? dir : undefined;
}

/** The export's reader for `POB_EXPORT_DIR` (D-544), or undefined: the server's default reader, the package's export. */
export function entryPobData(env: Readonly<Record<string, string | undefined>>): PobData | undefined {
  const dir = entryExportDir(env);
  return dir ? new PobData(() => currentExportDir(dir)) : undefined;
}

/** The package.json version (reported as the MCP server version, C-1). */
export function packageVersion(root: string = packageRoot()): string {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")) as { version?: unknown };
  if (typeof pkg.version !== "string") throw new Error(`${root}/package.json has no version`);
  return pkg.version;
}

async function main(): Promise<void> {
  const env: Record<string, string | undefined> = { ...process.env };
  const { pobDirectory, stateDir, guidesDirectory } = entryDefaults(
    env,
    os.homedir(),
    env.POB_DIRECTORY ? undefined : windowsDocuments(env),
  );

  const pobData = entryPobData(env);
  const deps: ServerDeps = {
    version: packageVersion(),
    env,
    pobDirectory,
    stateDir,
    guidesDirectory,
    fetch: (input, init) => globalThis.fetch(input, init),
    spawn,
    tradePace: entryTradePace(env),
    pobExport: entryPobExport(env),
    ...(pobData ? { pobData } : {}),
    // C-9: the trade session cookie, re-read from the env and <packageRoot>/.env on every
    // authenticated trade request (never cached, never logged).
    credentials: createCredentialGetter({ env, dotenvPath: path.join(packageRoot(), ".env") }),
  };

  const { server, shutdown } = createServer(deps);

  // stdout/stderr EPIPE: the host went away.
  process.stdout.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EPIPE") process.exit(0);
    else console.error("[MCP Server] stdout error:", err);
  });
  process.stderr.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EPIPE") process.exit(0);
  });

  // stdin EOF, SIGINT and SIGTERM: shut down (stops the watcher and luajit), then exit 0 (D-28).
  let exiting = false;
  const exit = (why: string) => {
    if (exiting) return;
    exiting = true;
    console.error(`[MCP Server] ${why}; shutting down`);
    shutdown()
      .catch((error) => console.error("[MCP Server] Error during shutdown:", error))
      .finally(() => process.exit(0));
  };

  const transport = new StdioServerTransport();
  await server.connect(transport);

  process.stdin.on("end", () => exit("stdin closed"));
  process.stdin.on("close", () => exit("stdin closed"));
  process.on("SIGINT", () => exit("SIGINT"));
  process.on("SIGTERM", () => exit("SIGTERM"));

  console.error("Path of Building PoE2 MCP Server running on stdio");
}

// Jest imports this module to unit-test `entryDefaults`; only a real launch runs the server.
if (process.env.JEST_WORKER_ID === undefined) {
  main().catch((error) => {
    console.error("[MCP Server] Fatal:", error);
    process.exit(1);
  });
}
