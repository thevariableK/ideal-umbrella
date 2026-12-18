/**
 * Amendment 15 (M-28, WU-145; D-499, D-503's moves): the repository as the Claude Code plugin `ideal-umbrella`.
 *
 * - AC-W114: the two manifests hold Appendix A's fields, the marketplace listing one plugin, `ideal-umbrella`, with
 *   `"source": "./"`; `skills/build-guide/SKILL.md` exists; `agents/` holds exactly the four definitions; the old skill
 *   and agent folders are gone; `bin/` holds exactly the four commands, each executable, in Appendix A's form;
 *   `hooks/hooks.json` holds one `SessionStart` hook, matcher `compact`, that runs `scripts/compact-reminder.sh` under
 *   `${CLAUDE_PLUGIN_ROOT}`, quoted. The load check (`claude plugin validate`, `claude --plugin-dir <tree> plugin
 *   details ideal-umbrella`) is the gate's verifier's, recorded in the work-log: the `claude` binary isn't a dependency.
 * - AC-W119 (static part): every agent type the runner reads to start an agent is a `ideal-umbrella:` type (the step table,
 *   `checkpoints.md`'s gate-question routing, `SKILL.md`'s agent-type rule and its example); `stages/Q.md`'s `- Agent:`
 *   line keeps the bare types, the ones the checker's gate-question check takes.
 * - AC-W120 (static part): game knowledge's three references and three data builders are in
 *   `skills/game-knowledge/`; the references' text is `a8d735c`'s but for paths; the builders' committed headers name
 *   their new paths; `CLAUDE.md`'s pin-upgrade step 7 names them.
 * - AC-W127: `skills/build-guide/SKILL.md` has at most 349 lines.
 *
 * This file is AC-W114's own test, the one that names the removed folders: AC-W115's old-path guard
 * (`amendment15Paths.test.ts`) skips it.
 */
import { describe, it, expect } from '@jest/globals';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { beforeAnchors } from '../helpers/pobAnchor';

const REPO = path.resolve(__dirname, '..', '..');
const read = (...rel: string[]) => fs.readFileSync(path.join(REPO, ...rel), 'utf8');
const readJson = (...rel: string[]) => JSON.parse(read(...rel)) as Record<string, unknown>;
/** The text with every whitespace run collapsed to one space, so a phrase split by a hard wrap is still seen. */
const folded = (text: string) => text.replace(/\s+/g, ' ');

const AGENT_FILES = ['build-guide-coordinator.md', 'build-guide-researcher.md', 'build-guide-verifier.md', 'build-guide-writer.md'];
const COMMANDS = ['ideal-umbrella-check-run', 'ideal-umbrella-render-audit', 'ideal-umbrella-render-notes', 'ideal-umbrella-run-log'];

describe('AC-W114 (WU-145, D-499): the repository is the plugin ideal-umbrella', () => {
  it(".claude-plugin/plugin.json holds Appendix A's fields: the name ideal-umbrella, a one-line description, the author, and no version", () => {
    expect(readJson('.claude-plugin', 'plugin.json')).toEqual({
      name: 'ideal-umbrella',
      description: 'Path of Exile 2 build tools over a headless Path of Building 2: build guides and game knowledge',
      author: { name: 'TheVariableK' },
    });
  });

  it('.claude-plugin/marketplace.json is the marketplace ideal-umbrella, listing one plugin, ideal-umbrella, with "source": "./"', () => {
    const market = readJson('.claude-plugin', 'marketplace.json');
    expect(market).toEqual({
      name: 'ideal-umbrella',
      owner: { name: 'TheVariableK' },
      description: 'The ideal-umbrella plugin: Path of Exile 2 build tools over a headless Path of Building 2',
      plugins: [{ name: 'ideal-umbrella', source: './' }],
    });
    // The marketplace's one plugin is the plugin's own manifest's name, so the repository is both.
    expect((market.plugins as Array<{ name: string }>)[0].name).toBe(readJson('.claude-plugin', 'plugin.json').name);
  });

  it('skills/build-guide/SKILL.md exists, and .claude/skills/build-guide/ and .claude/agents/build-guide/ are gone', () => {
    expect(fs.existsSync(path.join(REPO, 'skills', 'build-guide', 'SKILL.md'))).toBe(true);
    expect(fs.existsSync(path.join(REPO, '.claude', 'skills', 'build-guide'))).toBe(false);
    expect(fs.existsSync(path.join(REPO, '.claude', 'agents', 'build-guide'))).toBe(false);
  });

  it('agents/ holds exactly the four definitions, flat, each named for its file', () => {
    expect(fs.readdirSync(path.join(REPO, 'agents')).sort()).toEqual(AGENT_FILES);
    for (const file of AGENT_FILES) {
      const name = /^---\n[\s\S]*?^name: (.+)$/m.exec(read('agents', file))?.[1];
      expect({ file, name }).toEqual({ file, name: file.replace(/\.md$/, '') });
    }
  });

  it("bin/ holds the four run commands, each executable, each Appendix A's form running its script from the plugin root, and amendment 16's fifth", () => {
    // Amendment 16 (WU-166, D-523): C-57 gains a fifth, ideal-umbrella-league-digest, game knowledge's (tests/static/leagueOverlay.test.ts).
    expect(fs.readdirSync(path.join(REPO, 'bin')).sort()).toEqual([...COMMANDS, 'ideal-umbrella-league-digest'].sort());
    for (const command of COMMANDS) {
      const file = path.join(REPO, 'bin', command);
      expect({ command, executable: (fs.statSync(file).mode & 0o111) === 0o111 }).toEqual({ command, executable: true });
      const script = `${command.replace(/^pob2-/, '')}.mjs`;
      expect({ command, text: fs.readFileSync(file, 'utf8') }).toEqual({
        command,
        text: `#!/bin/sh\nd=$(cd -P "$(dirname "$0")/.." && pwd -P)\nexec node "$d/skills/build-guide/scripts/${script}" "$@"\n`,
      });
      expect({ command, script: fs.existsSync(path.join(REPO, 'skills', 'build-guide', 'scripts', script)) }).toEqual({ command, script: true });
    }
  });

  it('hooks/hooks.json holds one SessionStart hook, matcher compact, that runs scripts/compact-reminder.sh under ${CLAUDE_PLUGIN_ROOT}, quoted', () => {
    expect(readJson('hooks', 'hooks.json')).toEqual({
      hooks: {
        SessionStart: [{ matcher: 'compact', hooks: [{ type: 'command', command: '"${CLAUDE_PLUGIN_ROOT}/scripts/compact-reminder.sh"' }] }],
      },
    });
    expect(fs.existsSync(path.join(REPO, 'scripts', 'compact-reminder.sh'))).toBe(true);
  });
});

describe('AC-W119 (WU-145, D-499): the ideal-umbrella: prefix wherever the runner reads an agent type to start an agent', () => {
  const skill = read('skills', 'build-guide', 'SKILL.md');
  const types = (text: string) => [...text.matchAll(/`((?:[a-z0-9-]+:)?build-guide-(?:coordinator|researcher|verifier|writer))`/g)].map((m) => m[1]);

  it("the step table's agent-type column names only ideal-umbrella: types", () => {
    const section = skill.slice(skill.indexOf('## The steps'), skill.indexOf('## 1. Start'));
    const cells = section.split('\n').filter((l) => /^\| \d+[a-c]? \|/.test(l)).map((l) => l.split(' | ')[2]);
    const named = cells.flatMap(types);
    // R1a, R1a-synthesize, R1b, R1b-assemble, D1-build, D1-tree, D1-finish, D1-gate, F1, D2, D2-gate, W1, V4 twice.
    expect(named).toHaveLength(14);
    expect(named.filter((t) => !t.startsWith('ideal-umbrella:'))).toEqual([]);
    expect(new Set(named)).toEqual(new Set(['ideal-umbrella:build-guide-researcher', 'ideal-umbrella:build-guide-coordinator', 'ideal-umbrella:build-guide-writer', 'ideal-umbrella:build-guide-verifier']));
  });

  // WU-146 (D-501): the agent-type rule moved with the shared rules to runner-rules.md; the example stays in SKILL.md.
  it("the agent-type rule (runner-rules.md) and SKILL.md's Agent example name the prefixed types", () => {
    expect(folded(read('skills', 'build-guide', 'references', 'runner-rules.md'))).toContain(
      "**Agents run only through the Agent tool, as one of the four build-guide types**, named in `subagent_type` with the plugin's prefix: `ideal-umbrella:build-guide-coordinator`, `ideal-umbrella:build-guide-researcher`, `ideal-umbrella:build-guide-verifier` or `ideal-umbrella:build-guide-writer`.",
    );
    const calls = [...skill.matchAll(/Agent\(\{subagent_type: "([^"]+)"/g)].map((m) => m[1]);
    expect(calls).toEqual(['ideal-umbrella:build-guide-coordinator']);
  });

  it("checkpoints.md's gate-question routing names the prefixed types", () => {
    const routing = folded(read('skills', 'build-guide', 'references', 'checkpoints.md'));
    expect(routing).toContain(
      'a research question goes to a `ideal-umbrella:build-guide-researcher`; one about a compiled build, or that needs a measurement, to a `ideal-umbrella:build-guide-coordinator`.',
    );
  });

  it("stages/Q.md's - Agent: line keeps the bare types, which the checker's gate-question check takes, unchanged", () => {
    expect(read('skills', 'build-guide', 'references', 'stages', 'Q.md')).toContain('- Agent: <build-guide-researcher | build-guide-coordinator>');
    const checker = read('skills', 'build-guide', 'scripts', 'check-run.mjs');
    expect(checker).toContain("!['build-guide-researcher', 'build-guide-coordinator'].includes(agent)");
    expect(checker).toContain('"- Agent: build-guide-researcher | build-guide-coordinator"');
  });
});

/**
 * The path forms amendment 15 rewrites (§5), removed so a text compares with its `a8d735c` text: the plugin-root
 * prefix, `../` chains, the old and new skill and agent folders, the skill-relative folders before a file name, and a
 * run script's `node …/<x>.mjs` and `pob2-<x>` command forms, both read as `<x>.mjs`.
 */
const withoutPaths = (text: string) =>
  text
    // The project's rename from pob2 to ideal-umbrella changed names only (and "a" to "an" before one): read them as
    // a8d735c had them.
    .replace(/\b([aA])n ideal-umbrella/g, '$1 pob2')
    .replace(/ideal-umbrella/g, 'pob2')
    .replace(/\$\{CLAUDE_PLUGIN_ROOT\}\//g, '')
    .replace(/(?:\.\.\/)+/g, '')
    .replace(/\.claude\/skills\/build-guide\//g, '')
    .replace(/\.claude\/agents\/build-guide\//g, '')
    // Amendment 16 (D-520): pricing.md moved to the pricing piece, skills/pricing/, a path like the others.
    .replace(/skills\/(?:build-guide|game-knowledge|pricing)\//g, '')
    .replace(/\bnode (?=(?:scripts\/)?(?:check-run|run-log|render-audit|render-notes)\.mjs)/g, '')
    .replace(/\bpob2-(check-run|run-log|render-audit|render-notes)\b/g, '$1.mjs')
    .replace(/(?<![\w-])(?:references\/(?:stages\/)?|stages\/|templates\/|scripts\/)(?=[\w.-]+\.(?:md|json|mjs)\b)/g, '');

/**
 * The sha256 of each reference's `a8d735c` text (`.claude/skills/build-guide/references/<name>`) after `withoutPaths`,
 * computed from `git show a8d735c:<path>` when WU-145 moved them.
 */
const A8D735C_WITHOUT_PATHS: Record<string, string> = {
  'patterns.md': 'e97b5a4a6c06d98e7a15a2bd74abf005466e3e45dda914f101d5232229c26772',
  'lookups.md': '8ec7d45341c9d8ab67f543faca1aef2a842a77bb2cbfae12c1fc92dd83ab6b01',
  'source-markers.md': 'f1b4a2373634b3175fb3aafe1a27167b433a302d5d92da0d381f5ecb3d7dd0f3',
};

/**
 * Amendment 16 (WU-151, D-507): the lines the running-league rule changed after the move, each `[its text now, its text
 * before]`. The hash is taken with them put back, so any other change to the moved references still shows.
 */
const D507_EDITS: Record<string, [string, string][]> = {
  'lookups.md': [
    [
      "- `data/league/<slug>.md`, the league digests from poe2db: only the running leagues' (D-507: a task header's `digests`,\n  or `skills/game-knowledge/scripts/leagues.mjs`'s list), each head whole, newest first, the bodies by Grep. `[not in\n  pin]` marks an entry the PoB pin doesn't know: no plan can compile it.",
      "- `data/league/<slug>.md`, the league digest from poe2db: its head whole, its body by Grep. `[not in pin]` marks an\n  entry the PoB pin doesn't know: no plan can compile it.",
    ],
  ],
  'patterns.md': [
    [
      "and the family's word in the running league digests' bodies (a\n  task header's `digests`, or `skills/game-knowledge/scripts/leagues.mjs`'s list, D-507); cover gems,",
      "and the family's word in the league digest's body\n  (`data/league/`); cover gems,",
    ],
  ],
};

/**
 * The PoB v0.25.0 upgrade (2026-12-14): the lines its game facts changed in the moved references, each `[its text now,
 * its text before]`, put back like D-507's. U-11 (G-6, G-7, G-8): Wither is damage over time taken. U-9 (G-9): PoB rates
 * nine meta gems' triggers by their Energy, PG-9 the rest.
 */
const PIN_V0250_EDITS: Record<string, [string, string][]> = {
  'lookups.md': [
    [
      "- `energy not modelled`: an Energy meta gem whose Energy PoB doesn't model (since v0.25.0 it rates nine meta gems'\n  triggers by Energy, PG-9): PoB calculates the skills socketed in it as self-cast.",
      "- `energy not modelled`: an Energy meta gem. PoB doesn't model Energy; any trigger rate it shows isn't based on Energy.",
    ],
  ],
  'patterns.md': [
    [
      "- **PoB:** not modelled for most links: since v0.25.0 PoB rates nine meta gems' triggers by their Energy, the other\n  energy-based meta gems have no trigger rate (PG-9), so their rate is a hand calculation; each skill's own hit is\n  usually modelled.",
      "- **PoB:** not modelled for most links: energy-based meta gems have no trigger rate (PG-9), so the rate is a\n  hand calculation; each skill's own hit is usually modelled.",
    ],
    [
      "- **PoB:** not modelled: the loop (a trigger's output feeding its own condition; PG-9 for the meta gems whose Energy\n  PoB doesn't rate); Verglas needs a custom modifier (PG-22).",
      '- **PoB:** not modelled: the trigger (PG-9); Verglas needs a custom modifier (PG-22).',
    ],
    [
      '- **PoB:** modelled only for the nine meta gems whose Energy PoB rates since v0.25.0, else not (PG-9); hand\n  calculation, the resource by config.',
      '- **PoB:** not modelled: meta-gem Energy (PG-9); hand calculation, the resource by config.',
    ],
    [
      '- **PoB:** not modelled: Glory (PG-7), meta-gem energy outside the nine gems PoB rates since v0.25.0 (PG-9); hand\n  calculation.',
      '- **PoB:** not modelled: Glory (PG-7), meta-gem energy (PG-9); hand calculation.',
    ],
    [
      "each a config stand-in for earned state.\n  Wither is increased damage over time taken (since PoB v0.25.0; it was chaos damage taken), so it raises damage over\n  time and ailments, never a hit.",
      'each a config stand-in for earned state.',
    ],
    // U-14: two study examples name 0_5 notables the 1_0 tree dropped (Dance with Death, Inner Turmoil).
    [
      "  Strike, Elemental Surge; the tree notable Dance with Death (25% more skill speed, empty off hand; on the 0_5 tree\n  only, gone from 1_0) to early maps",
      "  Strike, Elemental Surge; Dance with Death (25% more skill speed, empty off hand) to early maps",
    ],
    [
      "- **Examples:** Shield Charge: Inner Turmoil's one stack per 0.1 s gave 5–6 stacks [shield-charge] (Acolyte of\n  Chayula's notable on the 0_5 tree; the 1_0 tree has no Volatility node).",
      "- **Examples:** Shield Charge: Inner Turmoil's one stack per 0.1 s gave 5–6 stacks [shield-charge].",
    ],
    [
      "- **Examples:** volatility with Inner Turmoil and Catharsis [nerd-interactions] (Inner Turmoil on the 0_5 tree only:\n  the 1_0 tree has no Volatility node; the Catharsis support is in the pin).",
      "- **Examples:** volatility with Inner Turmoil and Catharsis [nerd-interactions].",
    ],
  ],
};

/**
 * The PoB v0.26.0 upgrade (2026-12-15): the lines its game facts changed in the moved references, each `[its text now,
 * its text before]`. They are put back first, on the text as it is (before WU-174's anchors are, so no cite is
 * restated here, but for the two anchors U-16 moved, without their rendered lines), and give the text the v0.25.0
 * upgrade's edits find. U-3 (T-02): gems PoB renamed for 1.0, by game id (`pob-api/API/Util.lua`'s RENAMED_GEMS); D-9
 * (confirmed by the user): the gems it removed or renamed and reworked. U-16 (T-19, T-20): the game facts and anchors
 * it corrected after U-3, listed first. M-34 (WU-193, D-543): the references review's corrections to the 1.0 data
 * (`docs/upgrades/m34-patterns-review.md`), put back before all of them.
 */
const PIN_V0260_EDITS: Record<string, [string, string][]> = {
  'lookups.md': [
    // M-34's follow-up F1 (HG-12, 2026-12-17): `check_model_coverage`'s `level from support` and `support colour tie`
    // flags retired (PG-2, PG-1 closed), put back first.
    [
      "- `granted skill undefined`: the gem grants a skill PoB has no data for, so PoB never computes it.\n\nTwo flags are retired (M-34's follow-up, HG-12, 2026-12-17), PoB having fixed what they warned of: `level from\nsupport` (a support's granted skill now takes the supported skill's level, PG-2) and `support colour tie` (Gem Studded\nnow applies every tied colour, PG-1). A guide or record that names either reads it as gone.\n",
      "- `level from support`: PoB computes the skill a support grants at the support gem's level (a skill with a global effect\n  only when it is enabled in the skill's options).\n- `granted skill undefined`: the gem grants a skill PoB has no data for, so PoB never computes it.\n- `support colour tie`: a Gem Studded colour line. On a tie, PoB applies only one colour.\n",
    ],
    // M-34 (WU-193): Flameblast lost its cooldown at 1.0, so Frost Wall shows the cooldown row.
      ["second`;\n      Frost Wall's `1: Cost 7 Mana; Cooldown 3", "second; Cooldown 10"],
    // U-16 (T-20): 1.0's boots Life tiers.
    [
      '`    T1 (item level 60): 140–159` and\n    `    T3 (item level 46): 100–119`, so at item level 82 its best tier allowed is T1 and its floor T3, lowest roll 100.',
      '`    T1 (item level 60): 120–149` and\n    `    T3 (item level 46): 85–99`, so at item level 82 its best tier allowed is T1 and its floor T3, lowest roll 85.',
    ],
    ['Snipe is usable by Projected Mirage', 'Snipe is usable by Mirage Archer'],
  ],
  'patterns.md': [
    // M-34 (WU-193): the review's corrections, put back first.
      ["1.0.0 (PoB v0.26.0).", "0.5.4."],
      ["Amanamu's\n  prefix and", "the \"of\n  Amanamu\""],
      ["before 1.0 [mob-thyworm]", "[mob-thyworm]"],
      ["3 (15% base", "3 (25% base"],
      ["for The Mórrigan's\n ", "for The Catha's\n "],
      ["+4–5 on a staff, +3–4 on a wand, +3 on an amulet, +1", "+5–6 on a staff, +4 on a wand, +3 on an amulet, +2"],
      ["needs 12 Combo, and", "and"],
      ["(25% more against an Open Weakness, revealed on rares and uniques), Critical\n  Strike, Elemental Surge; the tree notable Dance with Death (25% more skill speed, empty off hand; gone in\n  1.0)", "(50% more against an Open Weakness, revealed on rares and uniques), Critical\n  Strike, Elemental Surge; the tree notable Dance with Death (25% more skill speed, empty off hand; on the 0_5 tree\n  only, gone from 1_0)"],
      ["in 8 seconds;", "recently;"],
      ["(Auto Reload since 1.0) reloads", "reloads"],
      ["(II before 1.0)", "II"],
      ["reserves 33% of", "reserves 25% of"],
      ["(III before 1.0);", "III;"],
      ["and The Mhacha's Gift are not modelled (PG-16).", "is not modelled (PG-16), and The Mhacha's Gift lags the\n  game (PG-44)."],
      ["Runes\" (100% since 1.0),", "Runes\","],
      ["lists Projected\n  Mirage); `mechanic", "lists Mirage\n  Archer); `mechanic"],
      ["200% increased cooldown recovery, the grenade's cooldown added to the cannon's", "100% increased grenade cooldown recovery"],
      ["Critical (legacy) [eventide].\n-", "Critical [eventide].\n-"],
      ["(a 0.5\n  notable, gone in 1.0).", "(Acolyte of\n  Chayula's notable on the 0_5 tree; the 1_0 tree has no Volatility node)."],
      ["(`TreeData/1_0/tree.lua`) Unhindered 6% (`pob:TreeData/1_0/tree.lua#nodes.32543.stats.2`[:85095]), Afterimage (`pob:TreeData/1_0/tree.lua#nodes.4716.stats.2`[:34887]), Ether Flow (`pob:TreeData/1_0/tree.lua#nodes.16256.stats.3`[:55664]), Freedom of Movement\n  (`pob:TreeData/1_0/tree.lua#nodes.51606.stats.3`[:121300]), Run and Gun (`pob:TreeData/1_0/tree.lua#nodes.53566.stats.1`[:125142]) and Spray and Pray (`pob:TreeData/1_0/tree.lua#nodes.23736.stats.3`[:69141]), 5% each; the Pathfinder's Running Assault, 40% less\n  (`pob:TreeData/1_0/tree.lua#nodes.61991.stats.2`[:140925]); the Gemling Legionnaire's Gem Studded, 40% less while green supports are the most numerous (`pob:TreeData/1_0/tree.lua#nodes.30996.stats.1`[:82353]);", "(`TreeData/0_5/tree.lua`) Unhindered 6% (`pob:TreeData/0_5/tree.lua#nodes.32543.stats.2`[:85073]), Afterimage (`pob:TreeData/0_5/tree.lua#nodes.4716.stats.2`[:34082]), Ether Flow (`pob:TreeData/0_5/tree.lua#nodes.16256.stats.3`[:55163]), Freedom of Movement\n  (`pob:TreeData/0_5/tree.lua#nodes.51606.stats.3`[:122252]), Run and Gun (`pob:TreeData/0_5/tree.lua#nodes.53566.stats.1`[:126063]) and Spray and Pray (`pob:TreeData/0_5/tree.lua#nodes.23736.stats.3`[:68702]), 5% each; the Pathfinder's Running Assault, 30% less\n  (`pob:TreeData/0_5/tree.lua#nodes.61991.stats.2`[:142693]); the Gemling Legionnaire's Gem Studded, 40% less while green supports are the most numerous (`pob:TreeData/0_5/tree.lua#nodes.30996.stats.4`[:82242]);"],
      ["Wildwood Persistence, elemental to bleeding,\n  `pob:TreeData/1_0/tree.lua#nodes.62804.stats.1`[:142389];", "Blood Barbs, elemental to bleeding,\n  `pob:TreeData/0_5/tree.lua#nodes.26282.stats.1`[:73363];"],
      ["modelled: the granted skill takes the supported skill's level (PG-2, closed).\n- **Examples:** Infernal Cry: Twisted Pact at 39 in game, about 3 in PoB v0.23.1", "not modelled (PG-2): set the support's level by hand (untested).\n- **Examples:** Infernal Cry: Twisted Pact at 39 in game, about 3 in PoB"],
      ["aren't, PG-31).\n-", "aren't, PG-31); Gem Studded ties give one colour\n  (PG-1).\n-"],
      ["Excise (legacy) added the", "Excise adds the"],
      ["but Muster counts", "but Gem Studded ties wrongly (PG-1) and Muster counts"],
      ["**Cautions:** when the", "**Cautions:** in PoB a 17/17/17 balance gets Red only. When the"],
      ["life below 75%", "life at 75%"],
      ["used in 8 seconds [mob-autobomber].", "used recently [mob-autobomber]."],
      ["Blindside's (legacy) lost Blind", "Blindside's lost Blind"],
      ["(neither is in\n  1.0).", "(Inner Turmoil on the 0_5 tree only:\n  the 1_0 tree has no Volatility node; Catharsis left the pin at v0.26.0)."],
      ["runes (doubles since 1.0);", "runes;"],
      ["I (legacy) [empyrean].\n-", "I [empyrean].\n-"],
      ["Brain (legacy) [infernal-cry]. Beast", "Brain [infernal-cry]. Beast"],
      ["the attackers. Its\n ", "the attackers. Blindside stops the supported skill from blinding. Its\n "],
      ["On 0.5 PoB didn't parse Pyromantic Pact (PG-84), so node power offered the Infernalist Mind over\n  Matter at +88.6% EHP a point for a mana pool it didn't", "PoB doesn't parse Pyromantic Pact (PG-84), so node power offers the Infernalist Mind over\n  Matter at +88.6% EHP a point for a mana pool it doesn't"],
      ["II (legacy) [spud] §4.1.", "II [spud] §4.1."],
      ["\"pin v0.26.0\"\n[maelstrom]:", "\"pin v0.23.1\"\n[maelstrom]:"],
    // U-16 (T-19, T-20), after U-3, so put back first: legacy gems, Muster's undead count (PG-3), Pyromancer's and
    // Flurry's reducers, 1.0's Nebuloch, and two cites re-anchored, restated without their rendered lines.
    ['Pinpoint Critical (legacy) traded crit bonus', 'Pinpoint Critical trades crit bonus'],
    [
      "Swift Affliction, Brutality (before 1.0) and Herald of Blood on Corrupted Blood, said to\n  take its host cry's level",
      "Swift Affliction, Brutality and Herald of Blood on Corrupted Blood, said to take its host\n  cry's level",
    ],
    [
      'Urgent Totems\n  III (legacy) at every tier [mob-arc-totems] §3; [mob-ballista] §3; the totem gems grant their own resistances\n  (pin).',
      'Urgent Totems III\n  at every tier [mob-arc-totems] §3; [mob-ballista] §3; the totem gems grant their own resistances (pin).',
    ],
    ['`pob:Modules/ModParser.lua#"reduced movement speed penalty from using skills"`', '`pob:Modules/ModParser.lua#"["(%d+)%% reduced movement speed penalty from"`'],
    [
      "a reducer helps only skills usable while moving, and Pyromancer's and Flurry's only fire or cold\n  skills (",
      "a reducer helps only skills usable while moving; PoB doesn't read Pyromancer's and Flurry's fire- and\n  cold-skill lines as reducers (",
    ],
    ['modelled for Muster, counting undead types since 1.0, each spectre one (PG-3);', "modelled for Muster, by PoB's own count, which runs one or two types high (PG-3, PG-53);"],
    [
      "  [comparison]. Varashta: a new skeleton type with each Spirit gain [varashta]. Gemlings: Demolitionist's grenade\n  types [mob-grenades]; Spell Totem's",
      "  [comparison]. Supporting Fire: a zoo of the cheapest types for Muster [supporting-fire]. Varashta: a new\n  skeleton type with each Spirit gain [varashta]. Gemlings: Demolitionist's grenade types [mob-grenades]; Spell\n  Totem's",
    ],
    ['count undead reviving types by hand (PG-3).', 'count the reviving types by hand (PG-53).'],
    [
      '(Nebuloch: "Damaging Attacks which do not already consume\n  Endurance Charges consume an Endurance Charges if able to Critically Hit"), `mechanic "always Critical"`; then the\n  crit clusters (`tree "Critical Damage Bonus"`) and Supercritical (more damage with crits, 20% less crit chance, pin).',
      '(Nebuloch: "Attacks consume an Endurance Charge to Critically\n  Hit"), `mechanic "always Critical"`; then the crit clusters (`tree "Critical Damage Bonus"`) and Supercritical\n  (more damage with crits, 20% less crit chance, pin).',
    ],
    ['`pob:Data/ModCache.lua#"able to Critically Hit"]"`', '`pob:Data/ModCache.lua#"c["Attacks consume an Endurance Charge to Critically Hit""`'],
    [
      'A Nebuloch dropped since 1.0 gains chaos\n  instead; any wielder takes 100 chaos damage per second per Endurance Charge (pin).',
      "Nebuloch's wielder takes 100 chaos damage per\n  second per Endurance Charge (pin).",
    ],
    ['Projected Mirage re-firing Cluster', 'Mirage Archer re-firing Cluster'],
    ['Malignant Growth and Branching', 'Accelerated Growth II and Branching'],
    ['modelled: Ballistics;', 'modelled: Projectile Acceleration III;'],
    ['projectile speed (Ballistics)', 'projectile speed (Projectile Acceleration III)'],
    ['block to damage, Subjugation;', 'block to damage, Refraction III;'],
    ['about 6 Projected Mirage archers fire Snipe', 'about 6 Mirage Archers fire Snipe'],
    ['coverage gives Projected Mirage a false', 'coverage gives Mirage Archer a false'],
    ['Flash Grenade, Surprise Attack and Blinding Potency)', 'Flash Grenade, Blind I and II)'],
    ['  stun (Compound Fracture aggravates bleeding', '  stun (Rupture aggravates bleeding'],
    // D-9 (confirmed by the user): Galvanic Shards renamed Shockburst Shards, reworked; Catharsis, gone with no successor.
    [
      '  (Galvanic Shards, now Shockburst Shards; Herald of Thunder), a boss ammo on set 2 (Stormblast Bolts), Emergency\n  Reload between clips [mob-witchhunter] §2, §3; [glacial-bolt] §1.',
      '  (Galvanic Shards, Herald of Thunder), a boss ammo on set 2 (Stormblast Bolts), Emergency Reload between clips\n  [mob-witchhunter] §2, §3; [glacial-bolt] §1.',
    ],
    [
      'the 1_0 tree has no Volatility node; Catharsis left the pin at v0.26.0).',
      'the 1_0 tree has no Volatility node; the Catharsis support is in the pin).',
    ],
  ],
};

describe("AC-W120 (WU-145, D-503): game knowledge's six files", () => {
  const GK = path.join(REPO, 'skills', 'game-knowledge');
  const BG = path.join(REPO, 'skills', 'build-guide');

  it('its three references and its three data builders are in skills/game-knowledge/, and no longer in build-guide\'s folders', () => {
    for (const name of Object.keys(A8D735C_WITHOUT_PATHS)) {
      expect({ name, there: fs.existsSync(path.join(GK, 'references', name)), left: fs.existsSync(path.join(BG, 'references', name)) }).toEqual({ name, there: true, left: false });
    }
    for (const name of ['rules-index.mjs', 'league-digest.mjs', 'monster-mods.mjs']) {
      expect({ name, there: fs.existsSync(path.join(GK, 'scripts', name)), left: fs.existsSync(path.join(BG, 'scripts', name)) }).toEqual({ name, there: true, left: false });
    }
  });

  it("the references differ from their a8d735c text only in paths (and in amendment 16's league lines, D-507, and the v0.25.0 and v0.26.0 upgrades' game facts)", () => {
    for (const [name, sha] of Object.entries(A8D735C_WITHOUT_PATHS)) {
      let text = fs.readFileSync(path.join(GK, 'references', name), 'utf8');
      for (const [now, before] of PIN_V0260_EDITS[name] ?? []) {
        expect({ name, edited: text.includes(now) }).toEqual({ name, edited: true });
        text = text.replace(now, before);
      }
      // WU-174 (D-532) rewrote patterns.md's PoB cites to anchors: put them back.
      if (name === 'patterns.md') text = beforeAnchors('skills/game-knowledge/references/patterns.md', text);
      for (const [now, before] of [...(D507_EDITS[name] ?? []), ...(PIN_V0250_EDITS[name] ?? [])]) {
        expect({ name, edited: text.includes(now) }).toEqual({ name, edited: true });
        text = text.replace(now, before);
      }
      expect({ name, sha: crypto.createHash('sha256').update(withoutPaths(text)).digest('hex') }).toEqual({ name, sha });
    }
  });

  it('the normalization removes only path forms: a changed word still changes the hash', () => {
    const text = fs.readFileSync(path.join(GK, 'references', 'lookups.md'), 'utf8');
    expect(withoutPaths('`skills/game-knowledge/references/patterns.md`, `ideal-umbrella-run-log <runFolder>`')).toBe(withoutPaths('`.claude/skills/build-guide/references/patterns.md`, `node .claude/skills/build-guide/scripts/run-log.mjs <runFolder>`'));
    const changed = text.replace('No scratch builds', 'No scratch build');
    expect(changed).not.toBe(text);
    expect(crypto.createHash('sha256').update(withoutPaths(changed)).digest('hex')).not.toBe(A8D735C_WITHOUT_PATHS['lookups.md']);
  });

  it("the data builders' committed headers name their new paths, and src/plan/monsterMods.ts's comment follows", () => {
    expect(read('data', 'rules', 'pairs.md').split('\n')[2]).toBe(
      'Written by `skills/game-knowledge/scripts/rules-index.mjs join --write` from `nodes.md` (its `[rule]` lines),',
    );
    expect(read('data', 'league', 'runes-of-aldur.md').split('\n')[4]).toContain('Written by `skills/game-knowledge/scripts/league-digest.mjs Runes_of_Aldur`;');
    expect(read('data', 'monsters', 'monster-mods.md').split('\n')[2]).toBe(
      "Written by `skills/game-knowledge/scripts/monster-mods.mjs` from poe2db's pages saved 2026-10-18 (amendment 8, D-402).",
    );
    expect(read('src', 'plan', 'monsterMods.ts').split('\n')[4]).toContain('(written by `skills/game-knowledge/scripts/monster-mods.mjs`)');
  });

  it("CLAUDE.md's pin-upgrade step 7 names the data builders' new paths", () => {
    const claude = read('CLAUDE.md');
    const section = claude.slice(claude.indexOf('## Upgrading the PoB2 pin'), claude.indexOf('\n## ', claude.indexOf('## Upgrading the PoB2 pin') + 1));
    const step7 = folded(section.slice(section.indexOf('\n7. ')));
    expect(step7).toContain('`mise exec -- node skills/game-knowledge/scripts/rules-index.mjs candidates --json`');
    expect(step7).toContain('`node skills/game-knowledge/scripts/rules-index.mjs check`');
    expect(step7).toContain('`node skills/game-knowledge/scripts/league-digest.mjs --reflag <slug>`');
  });
});

describe("AC-W127 (WU-145, D-505): /ideal-umbrella:build-guide's SKILL.md size", () => {
  it('skills/build-guide/SKILL.md has at most 349 lines', () => {
    const text = read('skills', 'build-guide', 'SKILL.md');
    expect(text.endsWith('\n')).toBe(true);
    expect(text.split('\n').length - 1).toBeLessThanOrEqual(349);
  });
});
