-- The auto-level hazard: load a file as written (characterLevelAutoMode as saved), read level and figures, rebuild,
-- read again. Env: PROBE_FILES (one file).
dofile(os.getenv('PROBE_LIB'))
local xml = L.readf(os.getenv('PROBE_FILES'))
L.load(xml)
local r = { afterLoad = { lvl = build.characterLevel, auto = build.characterLevelAutoMode, keys = L.keys() } }
L.rebuild()
r.afterRebuild = { lvl = build.characterLevel, keys = L.keys() }
local ct = build.configTab
local cs = ct.configSets[ct.activeConfigSetId]
r.input = cs.input.enemyIsBoss
ct:BuildModList()
L.rebuild()
r.afterBML = { lvl = build.characterLevel, keys = L.keys() }
return r
