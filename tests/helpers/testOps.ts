/**
 * TestOps from a test (D-534, C-72): the test-only surface `pob-api/API/TestOps.lua`, sent as the test action
 * `__test_ops`, which exists only when the engine runs with `POB_API_TEST_ACTIONS=1`.
 *
 * `testOp(client, op, query, args)` runs one named query of an op (`TEST_OPS` in `src/engine/schemas.ts`) and returns
 * its value; a failed reply throws with the engine's message. `client` is the bridge client a session run hands out
 * (`ctx.client`), which rejects a failed reply itself, or a line client (`tests/helpers/luaLineClient.ts`), which
 * returns it. `testOpQueries(client, op)` lists an op's query names.
 */
import type { TestOpName } from '../../src/engine/schemas';

/** A client that can send `__test_ops`: the bridge client or a line client. */
export interface TestOpsClient {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  request(action: '__test_ops', params: Record<string, unknown>, opts?: { timeoutMs?: number }): Promise<any>;
}

/** The default timeout of a TestOps request: some queries rebuild the outputs several times. */
export const TEST_OPS_TIMEOUT_MS = 120_000;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resultOf(reply: any, what: string): unknown {
  if (!reply || reply.ok !== true) {
    throw new Error(`TestOps ${what} failed: ${reply?.code ?? ''} ${reply?.error ?? JSON.stringify(reply)}`.trim());
  }
  return reply.result;
}

/** Run TestOps' `op` query `query` with `args`, and return its value. */
export async function testOp<T = unknown>(
  client: TestOpsClient,
  op: TestOpName,
  query: string,
  args: Record<string, unknown> = {},
  opts: { timeoutMs?: number } = {},
): Promise<T> {
  const reply = await client.request('__test_ops', { op, query, args }, { timeoutMs: opts.timeoutMs ?? TEST_OPS_TIMEOUT_MS });
  return resultOf(reply, `${op}.${query}`) as T;
}

/** The query names of TestOps' `op`, sorted. */
export async function testOpQueries(client: TestOpsClient, op: TestOpName): Promise<string[]> {
  const reply = await client.request('__test_ops', { op, list: true }, { timeoutMs: TEST_OPS_TIMEOUT_MS });
  return resultOf(reply, `${op} list`) as string[];
}
