/**
 * The project spine (`docs/spec/README.md`) is the one current record of what crosses slices (2026-11-04). It merged
 * the server spine and the build-guide spine and folded amendments 8–14. These checks fail when it falls behind:
 *
 * - every approved amendment's decisions (the D-n its section headings name) have a row in the spine's decision log;
 * - the spine's status names the newest approved amendment ("Folded through amendment <n>");
 * - every row of the two old spines (decisions, contracts, assumptions, gates, risks, work units) is in the merged one;
 * - the old spines say at the top that they are superseded, and point here.
 *
 * Amendment 17 (§13, D-536, Appendix A.10; AC-W180, WU-178) adds:
 * - the status line's parenthesis is one of the fold rule's forms: "approved; as built through <n−1>", or with a
 *   milestone list, "approved; as built through <k> and amendment <k+1>'s M-<a>, M-<b> and M-<c>", each milestone built,
 *   "declined" or "deferred (HG-<n> open)" (or a part of one, "M-<m>'s slice 3 deferred (HG-<n> open)"), the list's
 *   amendment the folded one or, while a later one is approved, the one before it;
 * - each row of the upgrade-record table (§1.7) has one of the three statuses, its file in docs/upgrades/, stating the
 *   same status, and, when done, naming its four gates (HG-11, HG-12, HG-40, HG-8); every record there has its row;
 * - the fold rule's three texts (the spine's front matter, CLAUDE.md's caution, the handoff's "Every amendment build")
 *   state the new forms, and CLAUDE.md's "Upgrading the PoB2 pin" is the procedure's short form: the script, the
 *   release-day step, the kinds of work and the gates by id, with no v0.24.0 or v0.25.0 break named.
 * Each check runs on the repository and on fixtures that show it failing.
 */
import { describe, it, expect } from '@jest/globals';
import fs from 'fs';
import path from 'path';

const REPO = path.resolve(__dirname, '..', '..');
const SPINE = path.join(REPO, 'docs', 'spec', 'README.md');
const AMENDMENTS = path.join(REPO, 'docs', 'build-guide', 'spec');
const OLD_SPINES = ['docs/stabilization/spec/README.md', 'docs/build-guide/spec/README.md'];
const UPGRADES = path.join(REPO, 'docs', 'upgrades');

const read = (p: string): string => fs.readFileSync(p, 'utf8');
const rowIds = (text: string, prefix: string): Set<string> =>
  new Set([...text.matchAll(new RegExp(`^\\| (${prefix}-\\d+) `, 'gm'))].map((m) => m[1]));

interface Amendment {
  n: number;
  file: string;
  approved: boolean;
  decisions: string[];
}

function amendments(): Amendment[] {
  return fs
    .readdirSync(AMENDMENTS)
    .filter((f) => /^amendment-\d+-.*\.md$/.test(f))
    .map((file) => {
      const text = read(path.join(AMENDMENTS, file));
      const status = /\*\*Status:?\*{0,2}:?\s*([^\n]*)/.exec(text)?.[1] ?? '';
      const ids = new Set<string>();
      for (const heading of text.match(/^#{2,3} .*$/gm) ?? []) {
        for (const m of heading.matchAll(/D-(\d+)(?:\s*(?:to|…|–)\s*D-(\d+))?/g)) {
          const from = Number(m[1]);
          const to = m[2] ? Number(m[2]) : from;
          for (let i = from; i <= to; i++) ids.add(`D-${i}`);
        }
      }
      return {
        n: Number(/^amendment-(\d+)-/.exec(file)![1]),
        file,
        approved: /APPROVED|ACCEPTED|FOLDED/.test(status) && !/^DRAFT/.test(status),
        decisions: [...ids],
      };
    })
    .sort((a, b) => a.n - b.n);
}

describe('the project spine stays current', () => {
  const spine = read(SPINE);
  const decisions = rowIds(spine, 'D');

  it('has a decision-log row for every decision an approved amendment names in its headings', () => {
    const missing = amendments()
      .filter((a) => a.approved)
      .flatMap((a) => a.decisions.filter((d) => !decisions.has(d)).map((d) => `${a.file}: ${d}`));
    expect(missing).toEqual([]);
  });

  it('names the newest approved amendment as folded', () => {
    const newest = Math.max(...amendments().filter((a) => a.approved).map((a) => a.n));
    const folded = /Folded through amendment (\d+)/.exec(spine)?.[1];
    expect(Number(folded)).toBe(newest);
  });

  it('holds every row of the two old spines', () => {
    const missing: string[] = [];
    for (const old of OLD_SPINES) {
      const text = read(path.join(REPO, old));
      for (const prefix of ['D', 'C', 'A', 'HG', 'R', 'WU']) {
        const merged = rowIds(spine, prefix);
        for (const id of rowIds(text, prefix)) if (!merged.has(id)) missing.push(`${old}: ${id}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('the old spines say they are superseded and point here', () => {
    const unmarked = OLD_SPINES.filter((old) => {
      const head = read(path.join(REPO, old)).split('\n').slice(0, 12).join('\n');
      return !/SUPERSEDED/.test(head) || !head.includes('docs/spec/README.md');
    });
    expect(unmarked).toEqual([]);
  });
});

// ------------------------------------------------------------------------------------------------------------
// Amendment 17 (D-536, Appendix A.10; AC-W180): the status line's forms, the upgrade records, the three texts

const fold = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** The status line's "Folded through amendment <n>" and its parenthesis (null when there is none), or null. */
export function statusOf(text: string): { folded: number; paren: string | null } | null {
  const flat = fold(text);
  const m = /Folded through amendment (\d+)/.exec(flat);
  if (!m) return null;
  const rest = flat.slice(m.index + m[0].length);
  if (!rest.startsWith(' (')) return { folded: Number(m[1]), paren: null };
  let depth = 0;
  for (let i = 1; i < rest.length; i++) {
    if (rest[i] === '(') depth += 1;
    else if (rest[i] === ')') {
      depth -= 1;
      if (depth === 0) return { folded: Number(m[1]), paren: rest.slice(2, i) };
    }
  }
  return { folded: Number(m[1]), paren: rest.slice(2) };
}

/** A milestone in the list: built, declined, or deferred on an open gate; whole, or a part of one ("M-33's slice 3"). */
const MILESTONE = /^M-(\d+)(?:'s [a-z0-9][a-z0-9 ]*?)?(?: (?:declined|deferred \(HG-\d+ open\)))?$/;

/** "A", "A and B" or "A, B and C": the items, or null. */
function listItems(s: string): string[] | null {
  const last = s.lastIndexOf(' and ');
  if (last < 0) return [s];
  const head = s.slice(0, last).split(', ');
  const items = [...head, s.slice(last + 5)];
  return items.every((x) => x !== '' && !x.endsWith(',')) ? items : null;
}

/** What is wrong with a status line's parenthesis, by the fold rule's forms (a17 Appendix A.10); [] when nothing. */
export function statusProblems(folded: number, paren: string | null): string[] {
  if (paren === null) return [];
  const m = /^approved; as built through (\d+)(?: and amendment (\d+)'s (.+))?$/.exec(paren);
  if (!m) return [`"(${paren})" is none of the fold rule's forms`];
  const through = Number(m[1]);
  if (!m[2]) return through === folded - 1 ? [] : [`"as built through ${through}" with no milestone list must name amendment ${folded - 1}`];
  const open = Number(m[2]);
  const problems: string[] = [];
  if (open !== through + 1) problems.push(`amendment ${open}'s milestones follow "as built through ${open - 1}", not ${through}`);
  if (open !== folded && open !== folded - 1) problems.push(`amendment ${open}'s list is neither the folded amendment's (${folded}) nor the one before it`);
  const items = listItems(m[3]);
  if (!items) return [...problems, `"${m[3]}" is not a list "A", "A and B" or "A, B and C"`];
  for (const item of items) if (!MILESTONE.test(item)) problems.push(`"${item}" is no milestone form (M-<m>, "M-<m> declined", "M-<m> deferred (HG-<n> open)")`);
  const whole = items.map((i) => /^M-\d+(?! ?'s)/.exec(i)?.[0]).filter((x): x is string => Boolean(x));
  if (new Set(whole).size !== whole.length) problems.push(`a milestone is listed twice in "${m[3]}"`);
  return problems;
}

/** The milestones a status line's list names (M-<m>), for the check that the spine has them. */
function listedMilestones(paren: string | null): string[] {
  return [...new Set([...(paren ?? '').matchAll(/M-\d+/g)].map((x) => x[0]))];
}

export const RECORD_STATUSES = ['open', 'done', 'not merged (shake-down)'];
export const DONE_GATES = ['HG-11', 'HG-12', 'HG-40', 'HG-8'];
const TABLE_HEAD = '| Upgrade | From → to | Status | Record |';

/**
 * What is wrong with the spine's upgrade-record table and its records ([] when nothing): `read(rel)` gives a record's
 * text or null, `records` the record files in docs/upgrades/ (each must have its row).
 */
export function upgradeRecordProblems(spine: string, read: (rel: string) => string | null, records: string[] = []): string[] {
  const lines = spine.split('\n');
  const head = lines.findIndex((l) => l.trim() === TABLE_HEAD);
  if (head < 0) return [`the spine has no upgrade-record table (${TABLE_HEAD})`];
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const line of lines.slice(head + 2)) {
    if (!line.startsWith('|')) break;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    const [id, span, status, record] = cells;
    const tag = /^U-(v\d+\.\d+\.\d+)$/.exec(id ?? '')?.[1];
    if (cells.length !== 4 || !tag) {
      problems.push(`${line}: not | U-<tag> | <from> → <to> | <status> | docs/upgrades/<tag>.md |`);
      continue;
    }
    if (seen.has(id)) problems.push(`${id}: two rows`);
    seen.add(id);
    if (!new RegExp(`^v\\d+\\.\\d+\\.\\d+ → ${tag.replace(/\./g, '\\.')}$`).test(span)) problems.push(`${id}: "${span}" is not <from> → ${tag}`);
    if (!RECORD_STATUSES.includes(status)) problems.push(`${id}: status "${status}" is none of ${RECORD_STATUSES.join(', ')}`);
    const rel = record.replace(/^`|`$/g, '');
    if (rel !== `docs/upgrades/${tag}.md`) problems.push(`${id}: its record is "${rel}", not docs/upgrades/${tag}.md`);
    const text = read(rel);
    if (text === null) {
      problems.push(`${id}: ${rel} doesn't exist`);
      continue;
    }
    const stated = /\*\*Status:\*\*\s*([^\n]+)/.exec(text)?.[1].trim();
    if (stated !== status) problems.push(`${id}: ${rel} states status "${stated ?? '(none)'}", the row "${status}"`);
    if (status === 'done') {
      for (const gate of DONE_GATES) if (!new RegExp(`\\b${gate}(?!\\d)`).test(text)) problems.push(`${id}: done, but ${rel} doesn't name ${gate}`);
    }
  }
  for (const r of records) {
    const tag = /^(v\d+\.\d+\.\d+)\.md$/.exec(r)?.[1];
    if (tag && !seen.has(`U-${tag}`)) problems.push(`docs/upgrades/${r} has no row in the upgrade-record table`);
  }
  return problems;
}

describe('the status line and the upgrade records (amendment 17 §13, D-536; AC-W180)', () => {
  const spine = read(SPINE);

  it("the status line's parenthesis is one of the fold rule's forms, and its milestones are the spine's", () => {
    const head = spine.split('\n').slice(0, 6).join('\n');
    const status = statusOf(head.slice(head.indexOf('**Status:**')));
    expect(status).not.toBeNull();
    expect(statusProblems(status!.folded, status!.paren)).toEqual([]);
    const milestones = spine.slice(spine.indexOf('## 9. Milestones and alpha'), spine.indexOf('## 10. '));
    expect(listedMilestones(status!.paren).filter((m) => !new RegExp(`\\b${m}\\b`).test(milestones))).toEqual([]);
  });

  it('accepts each form of Appendix A.10 and the earlier ones', () => {
    const ok: [number, string | null][] = [
      [17, 'approved; as built through 16'],
      [17, "approved; as built through 16 and amendment 17's M-31, M-32 and M-34"],
      [17, "approved; as built through 16 and amendment 17's M-31, M-32, M-33 declined and M-34"],
      [17, "approved; as built through 16 and amendment 17's M-31, M-32, M-33's slice 3 deferred (HG-42 open) and M-34"],
      [17, "approved; as built through 16 and amendment 17's M-31 and M-33 deferred (HG-41 open)"],
      [18, "approved; as built through 16 and amendment 17's M-31 and M-32"],
      [16, "approved; as built through 15 and amendment 16's M-29"],
      [17, null],
    ];
    for (const [n, paren] of ok) expect({ paren, problems: statusProblems(n, paren) }).toEqual({ paren, problems: [] });
    expect(statusOf('**Status:** Folded through amendment 17 (approved; as built through 16 and amendment 17\'s M-31 and M-33\'s slice 3\n  deferred (HG-42 open)), 2027-01-01.')).toEqual({
      folded: 17,
      paren: "approved; as built through 16 and amendment 17's M-31 and M-33's slice 3 deferred (HG-42 open)",
    });
    expect(statusOf('**Status:** Folded through amendment 17, 2027-02-01.')).toEqual({ folded: 17, paren: null });
  });

  it('rejects a parenthesis outside the forms', () => {
    const bad: [number, string, RegExp][] = [
      [17, 'approved; as built through 15', /must name amendment 16/],
      [17, 'built through 16', /none of the fold rule's forms/],
      [17, "approved; as built through 16 and amendment 17's M-31 deferred", /no milestone form/],
      [17, "approved; as built through 16 and amendment 17's M-31 declined (HG-41)", /no milestone form/],
      [17, "approved; as built through 16 and amendment 17's M-31, M-32, and M-34", /not a list|no milestone form/],
      [17, "approved; as built through 16 and amendment 17's M-31 and M-31", /listed twice/],
      [18, "approved; as built through 16 and amendment 18's M-31", /follow "as built through 17"/],
      [19, "approved; as built through 16 and amendment 17's M-31", /neither the folded amendment's/],
      [17, "approved; as built through 16 and amendment 17's milestone 31", /no milestone form/],
    ];
    for (const [n, paren, why] of bad) {
      const problems = statusProblems(n, paren);
      expect({ paren, problems: problems.length > 0 }).toEqual({ paren, problems: true });
      expect(problems.join('\n')).toMatch(why);
    }
  });

  it('every upgrade-record row has one of the three statuses and its file; a done one names its four gates', () => {
    const records = fs.existsSync(UPGRADES) ? fs.readdirSync(UPGRADES).filter((f) => f.endsWith('.md')) : [];
    const readRel = (rel: string) => (fs.existsSync(path.join(REPO, rel)) ? read(path.join(REPO, rel)) : null);
    expect(upgradeRecordProblems(spine, readRel, records)).toEqual([]);
  });

  it('the upgrade-record check fails on a row without its file, another status, a done record missing a gate, and a record without its row', () => {
    const table = (...rows: string[]) => ['# spine', '', TABLE_HEAD, '|---|---|---|---|', ...rows, '', '## next'].join('\n');
    const files: Record<string, string> = {
      'docs/upgrades/v0.24.0.md': '# U-v0.24.0\n\n**Status:** not merged (shake-down)\n\n## Gates\n\n- **HG-11**: "Go ahead."\n',
      'docs/upgrades/v0.25.0.md': '# U-v0.25.0\n\n**Status:** done\n\n## Gates\n\n- HG-11: yes. HG-12: granted. HG-40: accepted. HG-8: signed in abc1234.\n',
      'docs/upgrades/v0.26.0.md': '# U-v0.26.0\n\n**Status:** done\n\n## Gates\n\n- HG-11: yes. HG-12: granted. HG-80: not a gate here.\n',
      'docs/upgrades/v0.27.0.md': '# U-v0.27.0\n\n**Status:** open\n',
    };
    const readFixture = (rel: string) => files[rel] ?? null;
    const good = table('| U-v0.24.0 | v0.23.1 → v0.24.0 | not merged (shake-down) | docs/upgrades/v0.24.0.md |', '| U-v0.25.0 | v0.23.1 → v0.25.0 | done | docs/upgrades/v0.25.0.md |');
    expect(upgradeRecordProblems(good, readFixture, ['v0.24.0.md', 'v0.25.0.md', 'README.md', 'scoring-key.md'])).toEqual([]);
    // No table at all.
    expect(upgradeRecordProblems('# spine\n', readFixture)).toEqual([`the spine has no upgrade-record table (${TABLE_HEAD})`]);
    // A row whose file is missing; another status; a done record without HG-40 and HG-8 (HG-80 isn't HG-8).
    const bad = table(
      '| U-v0.28.0 | v0.25.0 → v0.28.0 | open | docs/upgrades/v0.28.0.md |',
      '| U-v0.27.0 | v0.25.0 → v0.27.0 | merged | docs/upgrades/v0.27.0.md |',
      '| U-v0.26.0 | v0.25.0 → v0.26.0 | done | docs/upgrades/v0.26.0.md |',
      '| U-v0.25.0 | v0.23.1 → v0.24.0 | done | docs/upgrades/v0.25.0.md |',
    );
    expect(upgradeRecordProblems(bad, readFixture, ['v0.24.0.md'])).toEqual([
      'U-v0.28.0: docs/upgrades/v0.28.0.md doesn\'t exist',
      'U-v0.27.0: status "merged" is none of open, done, not merged (shake-down)',
      'U-v0.27.0: docs/upgrades/v0.27.0.md states status "open", the row "merged"',
      "U-v0.26.0: done, but docs/upgrades/v0.26.0.md doesn't name HG-40",
      "U-v0.26.0: done, but docs/upgrades/v0.26.0.md doesn't name HG-8",
      'U-v0.25.0: "v0.23.1 → v0.24.0" is not <from> → v0.25.0',
      'docs/upgrades/v0.24.0.md has no row in the upgrade-record table',
    ]);
  });
});

describe("the fold rule's three texts and CLAUDE.md's procedure (amendment 17 §13, D-536; AC-W180)", () => {
  const between = (text: string, from: string, to: string): string => {
    const a = text.indexOf(from);
    expect(a).toBeGreaterThanOrEqual(0);
    const b = text.indexOf(to, a + from.length);
    return fold(text.slice(a, b < 0 ? undefined : b));
  };
  const claude = read(path.join(REPO, 'CLAUDE.md'));
  const texts: Record<string, string> = {
    'docs/spec/README.md': between(read(SPINE), '**The fold rule**', "**Where the old spines' sections went.**"),
    'CLAUDE.md': between(claude, '- **The spine never falls behind an approved amendment.**', '\n## '),
    'docs/build-guide/build-handoff-amendments.md': between(read(path.join(REPO, 'docs', 'build-guide', 'build-handoff-amendments.md')), '## Every amendment build', '\n## '),
  };

  it('each states the milestone list, "declined", "deferred (HG-<k> open)", a later amendment\'s form and the upgrade records', () => {
    const fragments = [
      "(approved; as built through <n−1> and amendment <n>'s M-<a>, M-<b> and M-<c>)",
      '"M-<m> declined"',
      '"M-<m> deferred (HG-<k> open)"',
      "\"Folded through amendment <n+1> (approved; as built through <n−1> and amendment <n>'s M-<a>)\"",
      '`U-<tag>`',
      'open, done',
      'not merged (shake-down)',
      '`docs/upgrades/<tag>.md`',
    ];
    const missing = Object.entries(texts).flatMap(([file, text]) => fragments.filter((f) => !text.includes(f)).map((f) => `${file}: ${f}`));
    expect(missing).toEqual([]);
  });

  it("CLAUDE.md's \"Upgrading the PoB2 pin\" is the procedure's short form: the script first, the release-day step, the kinds of work and the gates by id", () => {
    const section = between(claude, '## Upgrading the PoB2 pin', '\n## Where things are');
    const intro = section.slice(0, section.indexOf(' 1. '));
    for (const s of [
      'standing procedure (D-536)',
      '`docs/upgrades/<tag>.md`',
      '**On the day a release lands:**',
      "the canary's latest report",
      'runs the upgrade script first: `node scripts/pin-upgrade.mjs <tag>`',
      '**Mechanical, by the script:**',
      '**By agents, reviewed by the coordinator:**',
      '**Gated by the user, by id:**',
      'HG-11 (the pin',
      'HG-12 (tool contracts',
      'HG-40 (the golden figures',
      'HG-8 (signing',
      'HG-10 (dependencies)',
      'C-53 (a new vocabulary family)',
      'any game fact',
      'The merge waits for all of it.',
    ]) {
      expect({ s, found: intro.includes(s) }).toEqual({ s, found: true });
    }
    // The script comes before the kinds of work, and the release-day step names it.
    expect(intro.indexOf('node scripts/pin-upgrade.mjs')).toBeLessThan(intro.indexOf('**The kinds of work'));
    // Blind agents read it (a17 §15): no release's break is named.
    expect(section.match(/v0\.2[45]\.\d/g)).toBeNull();
  });
});
