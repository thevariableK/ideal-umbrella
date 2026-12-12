# S-7 probes

The reusable scripts behind spike S-7 (`../S-7-churn-and-tools.md`). Every path is an argument. They are read-only on
what they read. Run them from a temp cwd with Node 18 or later, never from the repository root.

The PoB history clone and the large outputs (`churn.json`, the probe JSONs, the call graphs) are not committed. Make the
clone with `git clone --filter=blob:none https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2.git <dir>`
(GitHub only, read-only).

| Script | Part | What it does | Usage |
|---|---|---|---|
| `churn.mjs` | [S4] §1.1 | Splits each surface file into top-level functions at every tag from v0.13.0 to v0.25.0, hashes each body after whitespace normalization, and diffs consecutive tags. Adds `git diff --numstat` per interval. | `node churn.mjs <pob-clone> <out.json>` |
| `surfaces.mjs` | [S4] §1.1 | Groups `churn.json` into the surfaces of §1.1, and prints the table and every changed function per interval. | `node surfaces.mjs <churn.json> <repo>/scripts/pob-internals.symbols.json` |
| `datachurn.mjs` | [S4] §1.2 | Data formats per tag: the bases' key and module style, tree versions and the newest one's files, gem and rune counts and fields, config vars and gate keys, and `BuildRaw`'s item-text lines. | `node datachurn.mjs <pob-clone>` |
| `loadattrs.mjs` | [S4] §1.4 | The attributes and elements the seven Load functions read, per ref, with additions and removals. | `node loadattrs.mjs <pob-clone> [ref ...]` |
| `runprobe.mjs` | [S4] §1.5 | Runs `scripts/pob-internals.lua` on a scratch copy of a PoB tree, with every state folder in a scratch dir and no cookie. | `node runprobe.mjs <repo-root> <tree-copy> <env-dir> <out.json> [luajit]` |
| `score.mjs` | [S4] §1.6 | The 39 break groups with their tests, hours, release, lead and A/C/D/U marks. It prints each candidate's residual cost and the splits by release, kind and lead. | `node score.mjs [cf]` (default 0.5) |
| `count.mjs` | [S2] §2.1 | Per tool, the files and lines naming it in skills, skill scripts, agents, `bin/`, hooks, the plugin manifest, the run-settings example, `src/` and `tests/`. | `node count.mjs <repo-root> <out.json>` |
| `tests.mjs` | [S2] §2.5 | Test files per tool class (by tool or handler name), the files naming only dropped classes, and the mixed ones. | `node tests.mjs <repo-root> classes.json legacy,unused <out.json>` |
| `classes.json` | [S2] §2.1 | Each of the 86 tools' class: core 23, used-by-agents 13, unused 3, legacy 47. | input to `tests.mjs` |

Notes:
- `score.mjs` keeps S4's marks as scored. The review's corrections (S-7 §1.6) are not applied in the table: C2 is still
  "A" for (b). With `cf` 0.5 it prints (a) 111.25 h and (b) 94.5 h residual. With `cf` 0 it prints (a) 92.5 h, which is
  the adapter's ceiling case.
- `runprobe.mjs` needs the pinned tree's layout (`runtime/lua`, `src/`) and `tests/fixtures/builds/grenadator.xml`. On
  native Windows, pass `<repo-root>/tools/luajit/luajit.exe` as the last argument.
- The function split is a text heuristic (S-7 §1.9). Whitespace-only edits don't count, but a cosmetic edit counts as a
  change even when the behaviour is the same. Changes in data tables, or in closures outside a top-level function, are
  missed.
- The S2 call-graph scripts (`callgraph.mjs`, `luagraph.mjs`) are not committed. They are regex approximations, tuned to
  the repository at `fc0f29f`.
