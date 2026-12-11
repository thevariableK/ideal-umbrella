import fs from "fs";
import path from "path";
import { packageRoot } from "../utils/packageRoot.js";

/** Env shape the resolvers read from (the caller passes it; nothing here reads the process environment). */
export type PobPathEnv = Readonly<Record<string, string | undefined>>;

/**
 * The PathOfBuilding-PoE2 checkout's `src/` directory (C-6).
 *
 * `POB_FORK_PATH` (from the passed env) overrides it; otherwise it is the pinned checkout that
 * `mise run pob:fetch` places at `<packageRoot>/vendor/PathOfBuilding-PoE2/src`.
 * This is the only reader of `POB_FORK_PATH` in `src/`.
 */
export function resolvePobSrc(env: PobPathEnv): string {
  const override = env.POB_FORK_PATH;
  if (override && override.trim().length > 0) return override;
  return path.join(packageRoot(), "vendor", "PathOfBuilding-PoE2", "src");
}

/**
 * The LuaJIT command: `POB_CMD` (from the passed env), else on Windows the build `scripts/build-luajit.mjs`
 * makes in `<packageRoot>/tools/luajit`, else `luajit` on PATH (mise puts it there on Linux).
 */
export function resolveLuajit(env: PobPathEnv): string {
  if (env.POB_CMD) return env.POB_CMD;
  if (process.platform === "win32") {
    const built = path.join(packageRoot(), "tools", "luajit", "luajit.exe");
    if (fs.existsSync(built)) return built;
  }
  return "luajit";
}

/** The vendored Lua bridge directory (`<packageRoot>/pob-api`). */
export function resolvePobApiDir(): string {
  return path.join(packageRoot(), "pob-api");
}
