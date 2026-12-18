# The shake-down's script reports

What `node scripts/pin-upgrade.mjs <tag>` wrote for each of amendment 17's three ports (M-32), copied from the ports'
isolated folders (`vendor/.pin-upgrade/<tag>/`) before those folders were deleted, so the score
(`../shakedown-score.md`) and the records (`../v0.2x.0.md`) keep their evidence:

- `pin-upgrade-report.json`: the script's report, a section per step with its judgment items;
- `export-diff.txt`: the PoB data export's diff between the two trees;
- `compat.txt`: the compatibility check's differences, by fixture and loadout.

Machine paths are replaced by placeholders: `<isolated>` the port's isolated folder, `<worktree>` its worktree,
`<checkout>` the main checkout, `<temp>` the system temp folder, `<home>` the user's folder, `<path>` a path a report
line cut short. Nothing else is changed. They are history: their PoB line numbers and paths are not maintained.
