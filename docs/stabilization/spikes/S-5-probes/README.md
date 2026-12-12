# Spike S-5 probes

Small scripts from survey A of spike S-5 (`../S-5-pin-v0.25.0-surveys.md`), kept so the tree findings can be re-run at
the next pin. Every path is an argument. None writes into the repository or `vendor/`, and none touches the network.

| Script | What it does | Needs |
|---|---|---|
| `luaparse.mjs` | Reads a PoB `TreeData/<v>/tree.lua` (a pure Lua table literal) into JS objects. Exports `parseLuaTable(src)`. Run directly, it times the read and the parse; with a second argument it compares `nodes`, `classes`, `groups`, `jewelSlots` and `constants` against a JSON dump from `tojson.lua`. | Node |
| `tojson.lua` | The reference conversion: loads a `tree.lua` in LuaJIT and writes it as JSON with PoB's own `runtime/lua/dkjson.lua`. | LuaJIT, a PoB checkout |
| `tree-continuity.mjs` | Node continuity between two trees, each read from its `tree.lua` through `luaparse.mjs`: shared, gone and new ids by kind, renames, same name/stats/position/links, notable and keystone names kept or gone, and ascendancy nodes linked into the main tree (alternate starts). | Node |
| `loadprobe.lua` | Boots PoB headless, loads a build XML, prints its spec's tree version and allocated nodes, then runs PoB's own "Convert to `<latest>`" (`TreeTab:ConvertToVersion`) and prints what is left. | LuaJIT, a **copy** of the pin |

## Running them

Run each from a temp folder, never the repo root.

```bash
P=<repo>/docs/stabilization/spikes/S-5-probes
V=<repo>/vendor/PathOfBuilding-PoE2

node $P/luaparse.mjs $V/src/TreeData/1_0/tree.lua
luajit $P/tojson.lua $V/runtime/lua $V/src/TreeData/1_0/tree.lua t10.json
node $P/luaparse.mjs $V/src/TreeData/1_0/tree.lua t10.json      # "differences from dkjson conversion: 0"

node $P/tree-continuity.mjs $V/src/TreeData/0_5/tree.lua $V/src/TreeData/1_0/tree.lua
```

`loadprobe.lua` runs with its cwd in the `src/` folder of a **copy** of the pin, because PoB writes beside itself. Point
`POB_DIRECTORY` and `XDG_STATE_HOME` at temp dirs. Never give it a file from the user's builds folder.

```bash
cp -r <repo>/vendor/PathOfBuilding-PoE2 "$TMP/pobcopy"
cd "$TMP/pobcopy/src"
POB_DIRECTORY="$TMP/pob" XDG_STATE_HOME="$TMP/state" \
  luajit $P/loadprobe.lua <repo>/tests/fixtures/builds/grenadator.xml 2>/dev/null
```

On native Windows, `luajit` is `tools\luajit\luajit.exe`.

## Results at v0.25.0 (2026-12-12)

- `luaparse.mjs` on 1_0: read 11 ms, parse 39 ms, 5,422 nodes, 0 differences from the dkjson conversion.
- `tree-continuity.mjs` 0_5 → 1_0: shared 4,786, gone 128 (93 small, 19 notable, 15 ascendancy, 1 keystone), new 636;
  same name 4,396, same name and stats 3,829, same position 102, same links 4,316, all three 3,496; 390 renamed; of 1,225
  notable and keystone names, 1,136 keep their id, 3 moved and 86 are gone; alternate starts 12795 and 57253 on 0_5,
  none on 1_0.
- `tree-continuity.mjs` 0_5 at v0.23.1 → 0_5 at v0.25.0: 4,912 → 4,914 nodes, 2 added (30100, 38813), 4 renamed for
  spelling.
- `loadprobe.lua` on `grenadator.xml`: `latestTreeVersion=1_0`; a new build is on 1_0; the file loads on 0_5 with 122
  nodes and `showConvert=true`; after PoB's convert, 1_0 with 45 nodes.

The survey's other scripts (fixture scans, the trade and weapon-set probes, the citation re-locator, the test triage)
read its scratch outputs and were not kept.
