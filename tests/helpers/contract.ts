/**
 * The contract tests' helpers (D-534, C-72; AC-W177): one raw line client per contract file, a call that must succeed,
 * a reply checked against its action's schema, and a refusal checked by its message.
 *
 * Replies are read raw through the line client (`tests/helpers/luaLineClient.ts`), so each schema is checked against
 * exactly what the Lua side sends. A contract test checks shapes and behaviour on a small synthetic build, never a
 * calculated figure (`tests/static/contractCoverage.test.ts`).
 */
import { expect } from '@jest/globals';
import { replySchemas, type ActionName } from '../../src/engine/schemas';
import { startLuaLineClient, type Json, type LuaLineClient } from './luaLineClient';

/** An engine start, and the slowest action (a compile stage) with room to spare. */
export const CONTRACT_TIMEOUT = 240_000;
const CALL_TIMEOUT = 120_000;

/** The ruby ring the other engine tests use: a rare ring with resistances, life and strength. */
export const RING_TEXT = ['Rarity: RARE', 'Pandemonium Loop', 'Ruby Ring', 'Item Level: 80', 'Implicits: 1',
  '+25% to Fire Resistance', '+62 to maximum Life', '+31% to Cold Resistance', '+14 to Strength'].join('\n');
/** A plain life flask and a plain body armour, PoB2 bases. */
export const FLASK_TEXT = 'Rarity: Normal\nLesser Life Flask';
export const BODY_TEXT = 'Rarity: Normal\nRusted Cuirass';

export interface ContractEngine {
  readonly client: LuaLineClient;
  /** The raw reply, whatever it is. */
  raw(action: string, params?: Json): Promise<Json>;
  /** A step that must succeed (`ok:true`); its raw reply. */
  call(action: string, params?: Json): Promise<Json>;
  /** The action's reply, which must be `ok:true` and match the action's reply schema (C-5). */
  reply(action: ActionName, params?: Json): Promise<Json>;
  /** The action's refusal, which must be `ok:false` with an error matching `pattern`. */
  refused(action: ActionName, params: Json, pattern: RegExp | string): Promise<Json>;
  /** A fresh synthetic build of that class and ascendancy. */
  fresh(className?: string, ascendancy?: string): Promise<void>;
  close(): Promise<void>;
}

/** The schema issues of a reply (`[]` when it matches), so a failure names the field that broke the contract. */
export function schemaIssues(action: ActionName, reply: unknown): unknown[] {
  const schema = replySchemas[action];
  if (!schema) return [`no reply schema for ${action}`];
  const parsed = schema.safeParse(reply);
  return parsed.success ? [] : parsed.error.issues;
}

export async function startContractEngine(opts: { testActions?: boolean } = {}): Promise<ContractEngine> {
  const client = await startLuaLineClient({ testActions: opts.testActions ?? false });
  const raw = (action: string, params?: Json) => client.request(action, params ?? {}, { timeoutMs: CALL_TIMEOUT });
  const call = async (action: string, params?: Json) => {
    const reply = await raw(action, params);
    if (reply.ok !== true) throw new Error(`step ${action} failed: ${JSON.stringify(reply).slice(0, 500)}`);
    return reply;
  };
  return {
    client,
    raw,
    call,
    async reply(action, params) {
      const reply = await raw(action, params);
      expect({ action, ok: reply.ok, error: reply.error }).toEqual({ action, ok: true, error: undefined });
      expect({ action, issues: schemaIssues(action, reply) }).toEqual({ action, issues: [] });
      return reply;
    },
    async refused(action, params, pattern) {
      const reply = await raw(action, params);
      expect({ action, ok: reply.ok }).toEqual({ action, ok: false });
      expect(typeof reply.error).toBe('string');
      if (typeof pattern === 'string') expect(reply.error).toContain(pattern);
      else expect(reply.error).toMatch(pattern);
      return reply;
    },
    async fresh(className = 'Warrior', ascendancy = 'Titan') {
      await call('new_build', { className, ascendancy });
    },
    async close() {
      await client.close();
    },
  };
}

/** A new socket group holding one gem on the current build; its indices. */
export async function groupWithGem(engine: ContractEngine, gemName = 'Boneshatter', label = 'contract'): Promise<{ groupIndex: number; gemIndex: number }> {
  const group = await engine.call('create_socket_group', { label });
  const gem = await engine.call('add_gem', { groupIndex: group.socketGroup.index, gemName });
  return { groupIndex: group.socketGroup.index as number, gemIndex: gem.gem.gemIndex as number };
}

/** The socket groups `get_skills` lists. */
export async function skillGroups(engine: ContractEngine): Promise<Json[]> {
  return (await engine.call('get_skills')).skills.groups as Json[];
}
