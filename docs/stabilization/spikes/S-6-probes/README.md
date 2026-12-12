# S-6 probes

The reusable scripts of spike S-6 (`../S-6-engine-layer.md`), copied from the coordinator's session folder. Only the
paths changed: they are arguments or environment variables now, not scratch paths. Raw outputs are not kept; the
record quotes the figures.

| File | What it does | Section |
|---|---|---|
| `run.mjs` | Boots the bridge (`pob-api/bootstrap.lua`) on a PoB tree and runs each probe through `__test_eval`. Prints JSON | all engine probes |
| `lib.lua` | Helpers the probes share: load, rebuild, 19 key figures, diff, loadouts, export, group list | all engine probes |
| `timing.lua` | Load, rebuild, boss variant file, boss flip in place, loadout switch, export. Medians of `PROBE_N` runs | S1 §2 |
| `autolevel.lua` | Loads a file in auto-level mode and reads level and figures before and after a rebuild | S1 §7 |
| `compat.lua` | (A) the file as written, (B) hand-rewritten in v0.25.0's forms, (C) PoB's re-save. Figures and state per loadout | S1 §3 |
| `ws2.lua` | The set-2 measure as a variant file against a flip on the loaded build | S1 §4 |
| `writer.mjs` | The prototype writer: a plan (schema 11) to one PoB2 XML, a loadout per stage, no engine | S1 §5 |
| `proto.lua` | Compares the bridge-compiled fixture with the writer's files, loadout by loadout | S1 §5 |
| `bcscan.lua` | Walks LuaJIT bytecode (never runs the code) and lists every global read or write and constant field key | S3 §1 |

## Running them

The rules in `CLAUDE.md` apply: run from a temp cwd, never the repository root, with no network. `run.mjs` makes its
own temp `POB_DIRECTORY`, `XDG_STATE_HOME` and `TEMP`, and drops `POESESSID`. Point it at a **scratch copy** of a PoB
tree, as the spike did, not at `vendor/` or the user's builds folder.

```bash
cd "$(mktemp -d)"
P=<repo>/docs/stabilization/spikes/S-6-probes
F=<repo>/tests/fixtures

# Timing on one tree (PROBE_MANUAL=1 loads in manual level mode; see S1 §7's auto-level hazard).
PROBE_MANUAL=1 PROBE_FILES="$F/builds/grenadator.xml;$F/file-run/builds/file/compiled-build.xml" \
  node $P/run.mjs <repo> <pob-copy> $P/timing.lua > timing.json

# Compatibility: PROBE_TREE=new adds B and C.
PROBE_TREE=new PROBE_FILES="$F/builds/grenadator.xml;$F/builds/imported-ninja.xml" \
  node $P/run.mjs <repo> <pob-v0.25.0-copy> $P/compat.lua > compat.json

# The set-2 measure (PROBE_TREE=new flips weaponSet, otherwise useSecondWeaponSet).
PROBE_TREE=new PROBE_FILES="$F/file-run/builds/file/compiled-build.xml" PROBE_LOADOUT='Endgame (L90) {b}' \
  node $P/run.mjs <repo> <pob-v0.25.0-copy> $P/ws2.lua

# The prototype writer, then the comparison. ITEMS_FROM takes item texts from the bridge's compiled file.
ITEMS_FROM=$F/file-run/builds/file/compiled-build.xml node $P/writer.mjs $F/file-run/builds/file/plan.json w.xml v023
PROBE_FILES="$F/file-run/builds/file/compiled-build.xml;$PWD/w.xml" node $P/run.mjs <repo> <pob-copy> $P/proto.lua

# The bytecode scan (no engine). Then count PoB global reads per module, as the record does.
<luajit> $P/bcscan.lua <repo>/pob-api/API/*.lua <repo>/pob-api/bootstrap.lua > bc.tsv
```

- `<pob-copy>` is the folder that holds `src/` and `runtime/`.
- `LUAJIT` overrides the interpreter. The default is `<repo>/tools/luajit/luajit.exe` when it exists (native Windows),
  else `luajit` on `PATH`.
- `writer.mjs` takes `<plan.json> <out.xml> <v023|v025> [classId ascendClassId]`. The class and ascendancy ids default
  to 9 and 3, the file-run plan's. They depend on the tree version (S1 §5).
- `bcscan.lua` reads its opcodes from the LuaJIT it runs on. On the spike's build they were GGET 54, GSET 55, TGETS 57
  and TSETS 61. It sees a global read by name only: `_G.x` is a GGET of `_G` followed by a TGETS of `x`, and
  `rawget(_G, 'x')` is a GGET of `rawget`. A ratchet built on it has to count those forms as well (S3 §1).

Re-checked when they were copied: `bcscan.lua` gave the spike's 12,131 records exactly, and `writer.mjs` wrote the
spike's two prototype files byte for byte. The engine probes were not re-run.
