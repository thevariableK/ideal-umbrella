# Upgrade records

An upgrade of the PoB2 pin that needs no new design question runs by the standing procedure (amendment 17 §13, D-536;
its short form is `CLAUDE.md`'s "Upgrading the PoB2 pin") and is recorded here, one file per upgrade,
`docs/upgrades/<tag>.md`, with a row in the spine's upgrade-record table (`docs/spec/README.md` §1.7, C-73):

```
| U-<tag> | <from> → <to> | <status> | docs/upgrades/<tag>.md |
```

The status is one of three:
- **open**: the upgrade is under way, on its branch `upgrade/<tag>`;
- **done**: it landed on `main`, its gates recorded: HG-11, HG-12, HG-40 and HG-8;
- **not merged (shake-down)**: a branch kept as a tagged ref (`shakedown/<tag>`) that never merges, gated by HG-11 only.

`tests/static/specSpine.test.ts` checks each row: its status is one of the three, its file exists and states the same
status, and a done record names its four gates. The coordinator writes the record and the row; blind porting agents
never edit the spine (a17 §15).

`scoring-key.md` is the shake-down's scoring key (a17 §15), committed by the coordinator before the first port starts.
`rehearsals/` holds the upgrade script's proof runs (WU-178, AC-W181), which are no upgrade and have no row.
`canary.md` is the canary's page (D-544, C-75): what `scripts/pob-canary.mjs` runs on PoB's `beta`, its report, the
weekly task (HG-43) and its runs. A coordinator reads the canary's report before an upgrade starts.

## The record's form (a17 Appendix A.7)

Copy this skeleton into `docs/upgrades/<tag>.md`. Every section stays, "none" where nothing applies.

```markdown
# U-<tag>: PoB2 <from> → <to>

**From:** <from tag> (<commit>) **To:** <to tag> (<commit>) **Branch:** upgrade/<tag>
**Status:** open | done | not merged (shake-down)

## Gates

- **HG-11** (the pin): <date>, the user's words: "<quoted>".
- **HG-12** (tool contracts): each contract change this upgrade makes, listed, and the user's grant, given before any
  unit using it lands on `main`. The record of the upgrade that lands on `main` covers every change since `main`'s pin,
  a shake-down branch's included.
- **HG-40** (the golden figures): the table of moved figures, each traced to the PoB code or data that moved it, and the
  user's acceptance. A figure traced to a PoB bug is patched first (D-509), the golden value the patched one and the
  table showing both, or accepted by the user as a named D-509 exception with its PG entry.

  | Figure | Old | New | Traced to | Reading |
  |---|---|---|---|---|

- **HG-8** (signing): the commit on `main`, signed with the user.

A record that isn't merged has HG-11 only, and lists the contract changes and the moved golden figures its branch landed,
for the landing record's grant and table.

## Predictions

Committed before the script runs: which checks are expected to flag what, and the expected hours and tokens.

## The script's report

`node scripts/pin-upgrade.mjs <tag>`'s report, summarized by kind: each step's result and elapsed time, and its
judgment items grouped by kind (the export's game data and vocabulary, the probes, the fingerprints, the compatibility
check, the dialect, the anchors, the tree version, the gate's failures outside the Windows baseline, the retirements,
the rule-changer candidates, the digests).

## Triage

The gate's failures by cluster; the units cut from them and who proposed them; every edit the coordinator made to a
unit's brief.

## Measures

- every file changed, tagged model, vocabulary, content, policy or coupling;
- each code root cause, and what first named it: a check, the gate, the coordinator, or "absorbed by M-31";
- hours (the agents' wall time and the coordinator's), subagent tokens, judgment items;
- the corpus diff, read against the release's changes;
- the ratchet's rises (`tests/fixtures/pob-reads.json`'s reason entries this port added);
- the elapsed time from the tag to `main`.

## Questions

Asked, answered (with the answer's words) and open.

## Spine rows updated

Each spine row this upgrade changes, and how.
```

## The acceptance release

The first release nobody studied that lands by this procedure is scored, in its record, against amendment 17 §3's
targets, and the result goes to the user, the stop rule applying (D-536). It may come after amendment 17 closes.
