-- The set-2 measure as a file variant vs as a flip on a loaded build, for one loadout of a v0.23.1-written file.
-- Env: PROBE_FILES (one file), PROBE_LOADOUT (its title; default the file-run fixture's 'Endgame (L90) {b}'),
-- PROBE_TREE=new for v0.25.0's field (weaponSet) in the flip; the file variant always uses useSecondWeaponSet="true".
dofile(os.getenv('PROBE_LIB'))
local xml = L.readf(os.getenv('PROBE_FILES')):gsub('characterLevelAutoMode="true"', 'characterLevelAutoMode="false"')
local NEW = os.getenv('PROBE_TREE') == 'new'
local LO = os.getenv('PROBE_LOADOUT') or 'Endgame (L90) {b}'
local function sel() build.itemsTab.lastWeaponFlagState = nil build:SetActiveLoadout(build:GetLoadoutByName(LO)) L.rebuild() end
local r = {}
L.load(xml) sel()
r.base = { keys = L.keys(), env = build.calcsTab.mainEnv.weaponSet }
-- flip
local set = build.itemsTab.activeItemSet
local t = L.now()
if NEW then set.weaponSet = 2 else set.useSecondWeaponSet = true end
build.itemsTab.lastWeaponFlagState = nil
L.rebuild()
r.flip = { keys = L.keys(), env = build.calcsTab.mainEnv.weaponSet, ms = L.round(L.now() - t) }
-- file variant: the loadout's item set written on set 2
local title = LO:gsub('%p', '%%%0')
local vx = xml:gsub('(<ItemSet id="%d+" title="' .. title .. '") useSecondWeaponSet="false"', '%1 useSecondWeaponSet="true"')
r.variantChanged = vx ~= xml
t = L.now()
L.load(vx) sel()
r.file = { keys = L.keys(), env = build.calcsTab.mainEnv.weaponSet, ms = L.round(L.now() - t) }
r.flipVsFile = L.diff(r.flip.keys, r.file.keys)
r.baseVsFile = L.diff(r.base.keys, r.file.keys)
return r
