/**
 * The characterization corpus's harness (amendment 17 §4, D-527, C-68): what every corpus file shares.
 *
 * The corpus files (`tests/corpus/*.corpus.ts`) run only in the corpus's own Jest project (`jest.corpus.config.cjs`),
 * started by `scripts/corpus.mjs capture` or `diff`, never in the default run. Each one makes its calls in process
 * (`startTestServer`) and writes what they answered, raw, to `<CORPUS_RAW_DIR>/<section>.json`; `corpus.mjs` applies
 * the normalization rules (`scripts/corpus-rules.mjs`) and writes or compares the entries.
 *
 * Isolation (AC-W165): every HTTP request goes through `fixtureFetch` and the committed fixtures, and a request no
 * route matches fails the file (`expectNoUnmatched`); the builds, state and guides folders are temporary, and
 * `corpus.mjs` starts Jest from a temporary cwd. Nothing reads the user's builds folder.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { expect } from '@jest/globals';
import { startTestServer, type TestServer } from '../helpers/server';
import { fixtureFetch, type FixtureRoute, type RecordedCall } from '../helpers/fixtureFetch';
import type { ServerDeps } from '../../src/server/createServer';

export const REPO = path.resolve(__dirname, '..', '..');
export const FIXTURES = path.join(REPO, 'tests', 'fixtures');
export const BUILDS_FIXTURES = path.join(FIXTURES, 'builds');
export const PLANS_FIXTURES = path.join(FIXTURES, 'plans');
export const POB_SRC = path.join(REPO, 'vendor', 'PathOfBuilding-PoE2', 'src');
/** A call's own time limit: the fifteen-stage compile and the default node power on the golden build are the slowest. */
export const CALL_TIMEOUT_MS = 600_000;

/** A call as the corpus records it (Appendix A.1): the tool or script, its arguments, and the fixture it ran on. */
export interface CorpusCall {
  tool: string;
  args: unknown;
  fixture: string;
}

/** One raw entry: the folder it goes to (`<tool or script>`), the call, the reply, and node power's time apart. */
export interface RawEntry {
  folder: string;
  call: CorpusCall;
  reply: unknown;
  timingMs?: number;
}

/** A tool's reply: its error flag and its text, or the protocol error a call that isn't a tool result threw. */
export interface ToolReply {
  isError: boolean;
  text: string;
  protocolError?: string;
}

/** The fixture builds, sorted by name: every `.xml` in `tests/fixtures/builds/`. */
export function fixtureBuilds(): string[] {
  return fs
    .readdirSync(BUILDS_FIXTURES)
    .filter((f) => f.endsWith('.xml'))
    .sort();
}

/** The raw output folder `corpus.mjs` gives, or a temporary one for a run started by hand. */
function rawDir(): string {
  const dir = process.env.CORPUS_RAW_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'corpus-raw-'));
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * A section's recorder: `add` keeps an entry, `tmp` registers a temporary folder (the temporary-paths rule's roots),
 * `write` writes `<raw>/<section>.json` as `{section, startedAt, finishedAt, tmpRoots, entries}`.
 */
export class Recorder {
  readonly entries: RawEntry[] = [];
  readonly tmpRoots = new Set<string>();
  private readonly startedAt = new Date().toISOString();
  constructor(readonly section: string) {}

  add(folder: string, call: CorpusCall, reply: unknown, timingMs?: number): void {
    this.entries.push({ folder, call, reply, ...(timingMs === undefined ? {} : { timingMs }) });
  }

  tmp(prefix: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    this.tmpRoots.add(dir);
    // The long and the short (8.3) spelling of the same folder, as a child process may print either.
    try {
      this.tmpRoots.add(fs.realpathSync.native(dir));
    } catch {
      // the folder is there; its real path is only a second spelling
    }
    return dir;
  }

  write(): string {
    const file = path.join(rawDir(), `${this.section}.json`);
    const out = {
      section: this.section,
      startedAt: this.startedAt,
      finishedAt: new Date().toISOString(),
      tmpRoots: [...this.tmpRoots],
      entries: this.entries,
    };
    fs.writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`);
    return file;
  }
}

/** The trade2 and poe.ninja routes the hygiene test serves (`tests/integration/toolHygiene.test.ts`). */
export const TRADE_ROUTES: FixtureRoute[] = [
  { match: /\/api\/trade2\/data\/leagues/, respond: { fixture: 'trade2/data-leagues' } },
  { match: /\/api\/trade2\/data\/stats/, respond: { fixture: 'trade2/data-stats' } },
  { match: /\/api\/trade2\/search\//, respond: { fixture: 'trade2/search-ring-divine' } },
  { match: /\/api\/trade2\/fetch\//, respond: { fixture: 'trade2/fetch-ring-divine' } },
  { match: /^https:\/\/poe\.ninja\//, respond: { fixture: 'poeninja/currency-overview' } },
];

/**
 * `TRADE_ROUTES` with the search and the fetch answering the same committed bodies without their rate-limit headers.
 * The limiter admits a request under the windows a response's headers give it (`src/trade/rateLimiter.ts`), counted
 * against the wall clock: over the forty-odd searches of the build section, the fixtures' anonymous windows
 * (`5:10,15:60,30:300`) fill, and a later search waits a time the run's speed sets (`would_wait ... 97 s`, then 102 s
 * the next run). Without windows every search goes at once, so each reply holds the query and its ranking, the same
 * on every run.
 */
export const UNLIMITED_TRADE_ROUTES: FixtureRoute[] = TRADE_ROUTES.map((r) => {
  const fixture = 'fixture' in r.respond ? r.respond.fixture : '';
  if (fixture !== 'trade2/search-ring-divine' && fixture !== 'trade2/fetch-ring-divine') return r;
  const body = fs.readFileSync(path.join(FIXTURES, `${fixture}.response.json`), 'utf8');
  return { match: r.match, respond: { status: 200, headers: { 'content-type': 'application/json' }, body } };
});

export interface CorpusServer {
  server: TestServer;
  tmp: string;
  builds: string;
  guides: string;
  state: string;
  /** Every request `fixtureFetch` served, in order. */
  requests: RecordedCall[];
  /** The URLs no route matched (each also failed its call). */
  unmatched: string[];
  call(tool: string, args?: Record<string, unknown>, timeoutMs?: number): Promise<ToolReply>;
  close(): Promise<void>;
}

/**
 * The real server in process over temporary builds, guides and state folders, its HTTP through `fixtureFetch` with
 * `TRADE_ROUTES`, trade and poe.ninja on (so their tools answer from the fixtures), the trade pace off.
 */
export async function startCorpusServer(
  rec: Recorder,
  opts: { files?: string[]; testActions?: boolean; routes?: FixtureRoute[]; deps?: Partial<ServerDeps> } = {},
): Promise<CorpusServer> {
  const tmp = rec.tmp('corpus-');
  const builds = path.join(tmp, 'builds');
  const guides = path.join(tmp, 'guides');
  const state = path.join(tmp, 'state');
  fs.mkdirSync(builds);
  fs.mkdirSync(guides);
  for (const f of opts.files ?? []) fs.copyFileSync(path.join(BUILDS_FIXTURES, f), path.join(builds, f));
  const http = fixtureFetch(opts.routes ?? TRADE_ROUTES);
  const unmatched: string[] = [];
  const fetchImpl = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    try {
      return await http.fetch(input, init);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('unmatched fetch:')) unmatched.push(error.message);
      throw error;
    }
  }) as typeof fetch;
  const server = await startTestServer({
    fetch: fetchImpl,
    pobDirectory: builds,
    stateDir: state,
    guidesDirectory: guides,
    ...(opts.deps ?? {}),
    env: {
      POB_DIRECTORY: builds,
      XDG_STATE_HOME: path.join(tmp, 'xdg'),
      POB_GUIDES_DIRECTORY: guides,
      POE_TRADE_DISABLED: undefined,
      POE_NINJA_DISABLED: undefined,
      POE_LEAGUE: undefined,
      POB_API_TEST_ACTIONS: opts.testActions ? '1' : undefined,
      ...(opts.deps?.env ?? {}),
    },
  });
  const call = async (tool: string, args: Record<string, unknown> = {}, timeoutMs = CALL_TIMEOUT_MS): Promise<ToolReply> => {
    try {
      const result = (await server.client.callTool({ name: tool, arguments: args }, undefined, {
        timeout: timeoutMs,
      })) as { isError?: boolean; content?: Array<{ type: string; text?: string }> };
      const text = (result.content ?? []).map((c) => (c.type === 'text' ? (c.text ?? '') : `[${c.type} content]`)).join('\n');
      return { isError: result.isError === true, text };
    } catch (error) {
      return { isError: false, text: '', protocolError: error instanceof Error ? error.message : String(error) };
    }
  };
  return {
    server,
    tmp,
    builds,
    guides,
    state,
    requests: http.calls,
    unmatched,
    call,
    async close() {
      await server.close();
      fs.rmSync(tmp, { recursive: true, force: true });
    },
  };
}

/** A request as a trade entry records it: method, URL and body (JSON parsed when it is JSON). */
export function requestOf(c: RecordedCall): { method: string; url: string; body?: unknown } {
  let body: unknown = c.body;
  if (typeof c.body === 'string') {
    try {
      body = JSON.parse(c.body);
    } catch {
      body = c.body;
    }
  }
  return { method: c.method, url: c.url, ...(body === undefined ? {} : { body }) };
}

/** AC-W165: a request missing from the fixtures fails the capture. */
export function expectNoUnmatched(s: CorpusServer | null): void {
  expect(s?.unmatched ?? []).toEqual([]);
}

/** A file's text, or null when it isn't there. */
export function readText(file: string): string | null {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
}

/** A JSON file parsed, or null when it isn't there. */
export function readJson(file: string): unknown {
  const t = readText(file);
  return t === null ? null : (JSON.parse(t) as unknown);
}
