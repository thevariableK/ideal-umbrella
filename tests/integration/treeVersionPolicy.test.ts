/**
 * AC-W171 (WU-173, D-531, amendment 17 §8): the tree-version policy, no forced migration. A plan keeps its own passive
 * tree version, and the compile honours `versions.treeVersion` wherever it took the pin's latest tree:
 *
 * - `compile_check` reads the plan's tree (its class and ascendancy check, its node checks) and reports it, beside the
 *   pin's latest and the versions served; a version the pin doesn't serve is its one defect, naming the versions served;
 * - `new_build` takes a `treeVersion` (C-2): its class check reads that tree, and its first spec, which PoB's newBuild()
 *   makes on the latest tree, is made again on it; an unserved version fails before the engine's build changes;
 * - `create_spec` takes a `treeVersion` (C-2), the pin's latest by default;
 * - the lookups' node table (`Lookup.lua`'s treeNodes) reads the build's spec, so after a compile the plan's tree.
 *
 * The committed 0_4 plan (`tests/fixtures/plans/tree-0_4/plan.json`) compiles on 0_4 at each site, and its record's
 * `versionNotes` names 0_4 and the pin's latest without a flag; a 0_5 plan's record is unchanged; the unserved plan
 * (`tree-unserved`, `3_26`) fails the compile check, and `guide_run {validate}`, naming the versions served.
 * `plan_from_build` on the 0_4 build fixture stays engine-free: "newest" gives today's read (node 5101, which 0_5
 * lacks, left out and named; the plan on 0_5), and "keep" stays on 0_4, the node kept, and the compile check reads the
 * kept plan on 0_4 (node 5101 a passive node there, unknown on the latest).
 *
 * The versions are read from PoB's GameVersions.lua, so a pin upgrade moves no literal but the 0_4 fixtures'.
 */
import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { engineDescribe } from '../helpers/engine';
import { startSessionFixture, type SessionFixture } from '../helpers/engineSession';
import type { CompileRecord } from '../../src/plan/record';

const REPO = path.resolve(__dirname, '..', '..');
const POB_SRC = path.join(REPO, 'vendor', 'PathOfBuilding-PoE2', 'src');
const PLANS = path.join(REPO, 'tests', 'fixtures', 'plans');
const BUILDS = path.join(REPO, 'tests', 'fixtures', 'builds');
const PIN = JSON.parse(fs.readFileSync(path.join(REPO, 'pob-pin.json'), 'utf8')) as { tag: string; commit: string };
const ENGINE_TIMEOUT = 240_000;

type Json = Record<string, any>;

/** The pin's tree versions, oldest first, and its latest (GameVersions.lua). */
function servedVersions(): { served: string[]; latest: string } {
  const text = fs.readFileSync(path.join(POB_SRC, 'GameVersions.lua'), 'utf8');
  const served = [.../treeVersionList = \{([^}]*)\}/.exec(text)![1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  return { served, latest: served[served.length - 1] };
}
const { served: SERVED, latest: LATEST } = servedVersions();
const plan = (name: string): Json => JSON.parse(fs.readFileSync(path.join(PLANS, name, 'plan.json'), 'utf8'));

engineDescribe('AC-W171 (WU-173, D-531): a plan keeps its own tree version', () => {
  let f: SessionFixture;

  beforeAll(async () => {
    f = await startSessionFixture({ files: { 'tree-0_4.xml': fs.readFileSync(path.join(BUILDS, 'tree-0_4.xml'), 'utf8') } });
  }, ENGINE_TIMEOUT);

  afterAll(async () => {
    if (f) await f.close();
  }, 60_000);

  async function newRun(slug: string, body: Json): Promise<{ abs: string; rel: string; plan: string }> {
    const out = await f.call('guide_run', { new_run: slug });
    if (out.isError) throw new Error(`guide_run failed: ${out.text}`);
    const abs = /^Created run folder (.+)$/m.exec(out.text)![1];
    const planPath = /^plan_path for this run: (\S+)$/m.exec(out.text)![1];
    fs.writeFileSync(path.join(f.guides, planPath), `${JSON.stringify(body, null, 2)}\n`);
    return { abs, rel: path.posix.dirname(planPath), plan: planPath };
  }

  const recordOf = (r: { abs: string }): CompileRecord =>
    JSON.parse(fs.readFileSync(path.join(r.abs, 'compile-record.json'), 'utf8')) as CompileRecord;

  /** Each tree spec of the engine's build: its title and tree version. */
  async function specs(): Promise<{ title: string; treeVersion: string }[]> {
    const { value } = await f.session.run({ tool: 'test:tree-version-specs', kind: 'read' }, async (ctx) => ctx.client.listSpecs());
    return value.specs.map((s) => ({ title: s.title, treeVersion: s.treeVersion }));
  }

  /** The notes a plan's versions give against the running pin, its tree version aside. */
  const tagNotes = (versions: Json) =>
    (['pobTag', 'pobCommit'] as const)
      .filter((k) => versions[k] !== (k === 'pobTag' ? PIN.tag : PIN.commit))
      .map((k) => `versions.${k} is "${versions[k]}", but the engine runs "${k === 'pobTag' ? PIN.tag : PIN.commit}"`);

  it('the pin serves 0_4 below its latest tree (the premise of the 0_4 fixtures)', () => {
    expect(SERVED).toContain('0_4');
    expect(LATEST).not.toBe('0_4');
  });

  it(
    "compile_check reads the plan's tree: an ascendancy the latest tree has and 0_4 lacks is a roll defect on 0_4 only; it reports the tree, the latest and the versions served",
    async () => {
      const { value } = await f.session.run({ tool: 'test:compile-check', kind: 'read' }, async (ctx) => ({
        on04: await ctx.client.compileCheck({ className: 'Huntress', ascendancy: 'Spirit Walker', stages: [], treeVersion: '0_4' }),
        onLatest: await ctx.client.compileCheck({ className: 'Huntress', ascendancy: 'Spirit Walker', stages: [], treeVersion: LATEST }),
        byDefault: await ctx.client.compileCheck({ className: 'Huntress', ascendancy: 'Spirit Walker', stages: [] }),
      }));
      expect(value.on04.treeVersion).toBe('0_4');
      expect(value.on04.defects).toEqual([expect.stringMatching(/^roll: unknown ascendancy "Spirit Walker" for Huntress/)]);
      expect(value.onLatest).toMatchObject({ treeVersion: LATEST, defects: [] });
      expect(value.byDefault).toMatchObject({ treeVersion: LATEST, defects: [] });
      for (const reply of [value.on04, value.onLatest, value.byDefault]) {
        expect(reply.latestTreeVersion).toBe(LATEST);
        expect(reply.treeVersions).toEqual(SERVED);
      }
    },
    ENGINE_TIMEOUT,
  );

  it(
    "new_build's class check reads the given tree and its first spec is made on it; an unserved version changes nothing; create_spec takes the version, the latest by default",
    async () => {
      await f.session.run({ tool: 'test:new-build', kind: 'load' }, async (ctx) => {
        await ctx.newBuild({ className: 'Huntress', ascendancy: 'Spirit Walker' });
      });
      expect(await specs()).toEqual([{ title: 'Default', treeVersion: LATEST }]);

      // The class check reads 0_4, which has no Spirit Walker: refused, the build untouched.
      await expect(
        f.session.run({ tool: 'test:new-build', kind: 'load' }, async (ctx) => {
          await ctx.newBuild({ className: 'Huntress', ascendancy: 'Spirit Walker', treeVersion: '0_4' });
        }),
      ).rejects.toThrow(/unknown ascendancy "Spirit Walker" for Huntress/);
      await expect(
        f.session.run({ tool: 'test:new-build', kind: 'load' }, async (ctx) => {
          await ctx.newBuild({ className: 'Huntress', treeVersion: '3_26' });
        }),
      ).rejects.toThrow(`the pin serves no passive tree version "3_26" (it serves ${SERVED.join(', ')})`);
      expect(await specs()).toEqual([{ title: 'Default', treeVersion: LATEST }]);

      await f.session.run({ tool: 'test:new-build', kind: 'load' }, async (ctx) => {
        const built = await ctx.newBuild({ className: 'Huntress', ascendancy: 'Amazon', treeVersion: '0_4' });
        expect(built.displayName).toBe('New build');
      });
      expect(await specs()).toEqual([{ title: 'Default', treeVersion: '0_4' }]);
      const { value } = await f.session.run({ tool: 'test:create-spec', kind: 'mutate' }, async (ctx) => ({
        info: await ctx.client.getBuildInfo(),
        on04: await ctx.client.createSpec({ title: 'on 0_4', treeVersion: '0_4' }),
        latest: await ctx.client.createSpec({ title: 'latest' }),
        unserved: await ctx.client.createSpec({ title: 'unserved', treeVersion: '3_26' }).then(
          () => null,
          (e: Error) => e.message,
        ),
      }));
      expect(value.info).toMatchObject({ className: 'Huntress', ascendClassName: 'Amazon' });
      expect(value.unserved).toContain(`the pin serves no passive tree version "3_26" (it serves ${SERVED.join(', ')})`);
      expect(await specs()).toEqual([
        { title: 'Default', treeVersion: '0_4' },
        { title: 'on 0_4', treeVersion: '0_4' },
        { title: 'latest', treeVersion: LATEST },
      ]);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "the 0_4 plan compiles on 0_4 at each site; its record's versionNotes names 0_4 and the pin's latest without a flag, and the lookups read 0_4's nodes",
    async () => {
      const body = plan('tree-0_4');
      expect(body.versions.treeVersion).toBe('0_4');
      const run = await newRun('tree-zero-four', body);
      const out = await f.call('compile_plan', { plan_path: run.plan, measure_only: true });
      expect(out.isError).toBe(false);
      const record = recordOf(run);
      expect(record.engine).toEqual({ pobTag: PIN.tag, pobCommit: PIN.commit, treeVersion: LATEST });
      const treeNote = `versions.treeVersion is "0_4": the plan compiles on its own passive tree; the pin's latest is "${LATEST}"`;
      expect(record.versionNotes).toEqual([...tagNotes(body.versions), treeNote]);
      expect(record.versionNotes.join('\n')).not.toMatch(/treeVersion[^\n]*but the engine runs/);
      expect(out.text).toContain(`Version note: ${treeNote}`);
      // new_build's first spec (stage 1) and create_spec's (stage 2) are on 0_4.
      expect(await specs()).toEqual(body.stages.map((s: Json) => ({ title: s.loadoutName, treeVersion: '0_4' })));
      // The lookups' node table is the build's tree: node 5101, which 0_4 has and the latest lacks, is a passive hit.
      const hit = await f.call('lookup_game_data', { mode: 'mechanic', query: 'Minions Revive 3% faster', kind: 'passive', max_results: 50 });
      expect(hit.isError).toBe(false);
      expect(hit.text).toMatch(/node 5101\b/);
    },
    ENGINE_TIMEOUT,
  );

  it(
    "a plan on the latest tree: its record is unchanged (no tree note, the engine's tree the latest), every spec on the latest, and the lookups don't see 0_4's node 5101",
    async () => {
      const body: Json = plan('tree-0_4');
      body.versions.treeVersion = LATEST;
      const run = await newRun('tree-latest', body);
      const out = await f.call('compile_plan', { plan_path: run.plan, measure_only: true });
      expect(out.isError).toBe(false);
      const record = recordOf(run);
      expect(record.engine).toEqual({ pobTag: PIN.tag, pobCommit: PIN.commit, treeVersion: LATEST });
      expect(record.versionNotes).toEqual(tagNotes(body.versions));
      expect(out.text).not.toMatch(/Version note: versions\.treeVersion/);
      expect(await specs()).toEqual(body.stages.map((s: Json) => ({ title: s.loadoutName, treeVersion: LATEST })));
      const hit = await f.call('lookup_game_data', { mode: 'mechanic', query: 'Minions Revive 3% faster', kind: 'passive', max_results: 50 });
      expect(hit.text).not.toMatch(/node 5101\b/);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'a plan naming a tree version the pin does not serve fails the compile check, naming the versions served; validate reports it the same',
    async () => {
      const body = plan('tree-unserved');
      expect(SERVED).not.toContain(body.versions.treeVersion);
      const run = await newRun('tree-unserved', body);
      const before = await specs();
      const defect = `versions.treeVersion: the pin serves no passive tree version "${body.versions.treeVersion}" (it serves ${SERVED.join(', ')})`;
      const out = await f.call('compile_plan', { plan_path: run.plan, measure_only: true });
      expect(out.isError).toBe(true);
      expect(out.text).toContain('has 1 defect; nothing was compiled');
      expect(out.text).toContain(defect);
      expect(fs.existsSync(path.join(run.abs, 'compile-record.json'))).toBe(false);
      // The compile check changes nothing: the engine still holds the last compile's build.
      expect(await specs()).toEqual(before);
      const validated = await f.call('guide_run', { validate: run.plan });
      expect(validated.isError).toBe(true);
      expect(validated.text).toContain(defect);
    },
    ENGINE_TIMEOUT,
  );

  it(
    'plan_from_build on the 0_4 build: "newest" gives today\'s read (node 5101 left out and named, the plan on the latest); "keep" stays on 0_4, which the compile check reads',
    async () => {
      const read = async (slug: string, tree: 'newest' | 'keep') => {
        const out = await f.call('guide_run', { new_run: slug });
        if (out.isError) throw new Error(`guide_run failed: ${out.text}`);
        const abs = /^Created run folder (.+)$/m.exec(out.text)![1];
        const rel = path.posix.dirname(/^plan_path for this run: (\S+)$/m.exec(out.text)![1]);
        fs.writeFileSync(path.join(abs, 'run-log.json'), `${JSON.stringify({ schemaVersion: 4, skillRevision: 16, piece: 'compile', stages: [] })}\n`);
        const first = await f.call('plan_from_build', { run_folder: rel, build_name: 'tree-0_4.xml' });
        expect(first.isError).toBe(false);
        expect(first.text).toMatch(/- tree: plan none, file "0_4"; the file's tree is version 0_4, older than the pin's newest/);
        expect(first.text).toContain('"keep" keeps it on 0_4, which the compile honours');
        expect(fs.existsSync(path.join(abs, 'plan.json'))).toBe(false);
        const second = await f.call('plan_from_build', { run_folder: rel, tree });
        expect(second.isError).toBe(false);
        return {
          abs,
          rel,
          text: second.text,
          plan: JSON.parse(fs.readFileSync(path.join(abs, 'plan.json'), 'utf8')) as Json,
          read: JSON.parse(fs.readFileSync(path.join(abs, 'read.json'), 'utf8')) as Json,
        };
      };
      const lacked = (r: { read: Json }) => (r.read.left as Json[]).filter((l) => l.node !== undefined);

      const newest = await read('tree-newest', 'newest');
      expect(newest.plan.versions.treeVersion).toBe(LATEST);
      expect(newest.plan.stages[0].tree.nodes).not.toContain(5101);
      expect(lacked(newest)).toEqual([expect.objectContaining({ node: 5101, reason: `the pin's tree ${LATEST} has no node 5101` })]);
      expect(newest.read).toMatchObject({ treeVersion: '0_4', answers: { tree: 'newest' } });

      const kept = await read('tree-keep', 'keep');
      expect(kept.plan.versions.treeVersion).toBe('0_4');
      expect(kept.plan.stages[0].tree.nodes).toContain(5101);
      expect(lacked(kept)).toEqual([]);
      expect(kept.read).toMatchObject({ treeVersion: '0_4', answers: { tree: 'keep' } });
      // But for the tree, the two reads are the same plan.
      const withoutTree = (p: Json) => ({ ...p, versions: { ...p.versions, treeVersion: '' }, stages: p.stages.map((s: Json) => ({ ...s, tree: null })) });
      expect(withoutTree(kept.plan)).toEqual(withoutTree(newest.plan));

      // The compile check reads the kept plan on 0_4, where node 5101 is a passive node; on the latest tree it isn't. (The
      // fixture's own gaps, its attribute nodes without a choice and no ascendancy, are defects on either tree.)
      const node5101 = /node 5101\b[^\n]*/;
      const onOwn = await f.call('guide_run', { validate: `${kept.rel}/plan.json` });
      expect(onOwn.text).not.toMatch(node5101);
      expect(onOwn.text).not.toMatch(/versions\.treeVersion/);
      const moved = { ...kept.plan, versions: { ...kept.plan.versions, treeVersion: LATEST } };
      fs.writeFileSync(path.join(kept.abs, 'plan.json'), `${JSON.stringify(moved, null, 2)}\n`);
      const onLatest = await f.call('guide_run', { validate: `${kept.rel}/plan.json` });
      expect(onLatest.isError).toBe(true);
      expect(onLatest.text).toMatch(node5101);
    },
    ENGINE_TIMEOUT,
  );
});
