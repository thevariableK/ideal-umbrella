import fs from 'fs';

/**
 * Jest setupFiles entry (C-18), run before each test file: live network is disabled (D-34).
 * Any code that reaches the global fetch gets an error naming the URL; tests route HTTP through
 * `fixtureFetch` instead.
 */
function liveNetworkDisabled(input: unknown): never {
  const url =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.href
        : (input as { url?: string } | undefined)?.url ?? String(input);
  throw new Error(`live network disabled in tests (D-34): ${url}`);
}

// Windows needs a privilege for a symlink but not for a junction, which resolves the same way: make a test's
// folder symlinks junctions. A file symlink still needs Developer Mode.
if (process.platform === 'win32') {
  const original = fs.symlinkSync;
  fs.symlinkSync = ((target: fs.PathLike, p: fs.PathLike, type?: fs.symlink.Type | null) => {
    const isDir = fs.statSync(target, { throwIfNoEntry: false })?.isDirectory() ?? false;
    return original(target, p, type ?? (isDir ? 'junction' : undefined));
  }) as typeof fs.symlinkSync;
}

globalThis.fetch = liveNetworkDisabled as unknown as typeof globalThis.fetch;
