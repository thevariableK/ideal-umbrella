-- scripts/pin-compat.lua: the file dialect's re-saves and the compatibility state (amendment 17 §12, D-535, C-74).
--
-- Run with cwd = a PoB checkout's src/, as the engine runs, with LUA_PATH and LUA_CPATH pointing at that checkout's
-- runtime/ as the bridge sets them:
--   luajit <repo>/scripts/pin-compat.lua resave <listFile> <outDir>
--   luajit <repo>/scripts/pin-compat.lua dump <listFile> <outFile>
-- <listFile> names one build file per line: `<name>\t<path>`. scripts/pin-compat.mjs runs it as a one-shot child process
-- from temporary POB_DIRECTORY, XDG_STATE_HOME and TMPDIR folders. It is not the engine (D-59): like
-- scripts/pob-export.lua it boots the vanilla HeadlessWrapper on its own path, with none of the bridge's parse fixes or
-- patches, so it reads PoB as PoB is.
--
-- resave: each file through PoB's own load and save (`loadBuildFromXML`, then `buildMode:SaveDB`), written to
--   <outDir>/<name>; <outDir>/status.json is { <name>: { "status": "ok" } | { "status": "refused", "error": "<why>" } }.
-- dump: each file loaded with PoB's own load, then for each loadout PoB lists (the file's own pairing of spec, item,
--   skill and config sets), selected and calculated, its observable state (Appendix A.8):
--     weaponSet       the weapon set PoB's calculation uses (its `Condition:WeaponSet<n>` flag);
--     groups          every skill group after the calculation, in order: label (its label, else its gems' names),
--                     enabled, includedInCalc (an active skill of the calculation comes from it), source when granted,
--                     and weaponSet (1, 2 or "both"): from PoB v0.24.0 the group's own set1/set2, by PoB's label of it
--                     (SkillsTab:GetSocketGroupWeaponSetLabel; from PoB v0.25.0 also its set3, a label naming the third
--                     set kept as PoB writes it, "Sets 1, 2" read as "both"); before, the set of the weapon slot it is
--                     socketed in, else "both";
--     removedGroups   (U-6, the v0.26.0 upgrade) the groups PoB sets aside, not in the build: the active skill set's
--                     removedSocketGroupList, a granted skill's customized group whose grant went (since PoB v0.25.0;
--                     v0.26.0's migration of a legacy item-granted Parry is one), saved as `<Skill removed="true">`:
--                     each its label (its label, else its gems' names) and the source, slot and skill it waits for;
--     configPresent   the config set's inputs as loaded; configConsumed, those PoB read while building the config's
--                     modifiers and calculating (an input no option reads any more is present and not consumed);
--     customLines     the custom modifier lines PoB parsed and applied;
--     specs           each spec's title, tree version and allocated node count;
--     slots           each item slot holding an item: the item's name (null when the id names no item).
--   No figures: the golden tests hold them. <outFile> is { "pob": "<version>", "fixtures": { <name>: { "load": "ok" |
--   "refused: <why>", "loadouts": { <loadout>: <state> } } } }. A file whose sets pair into no loadout is measured once,
--   as loaded, under "(as loaded)".
--
-- Its PoB reads are fingerprinted below (READS, D-509's form), checked on the pin by tests/static/pinCompat.test.ts
-- through `node scripts/pin-compat.mjs fingerprints`, which uses scripts/patch-fingerprints.mjs's reader and cutter. A
-- changed fingerprint means re-check that the read below still means the same on the new PoB, then update its sha1.
--
-- Exit codes: 0 done (a refused file is reported, not fatal); 1 the boot failed or the arguments are wrong, with
-- `FAIL: <why>` on stdout.

local READS = {
  pg = 'pin-compat',
  fingerprints = {
    -- The load: PoB's own, as the engine's load handler calls it.
    { file = 'HeadlessWrapper.lua',
      func = 'function loadBuildFromXML(xmlText, name)',
      sha1 = '4daac0a859d4cb3115efd542bf238eba9b992d8a' },
    -- After a refused load: the import tab's guard that skips a build without its tabs (PG-117).
    { file = 'Classes/ImportTab.lua',
      func = 'function ImportTabClass:RefreshBuildPlannerSets()',
      sha1 = '6175260840cecbb13a8b5052222c6f9ba9b9ca89' },
    -- The re-save.
    { file = 'Modules/Build.lua',
      func = 'function buildMode:SaveDB(fileName)',
      sha1 = '1e08811ea1b2f5aee7292608064fef0fc1854f5d' },
    -- The loadouts: the list's names, a name's sets, and selecting them (since PoB 0.24 the list's sync also refreshes
    -- the import tab's build-planner lists unless told to skip it; the loadout list itself is built as before).
    { file = 'Modules/Build.lua',
      func = 'function buildMode:SyncLoadouts(skipBuildPlannerSync)',
      sha1 = '66114c641df48f9851b087e9b6741d15200ed27f' },
    { file = 'Modules/Build.lua',
      func = 'function buildMode:GetLoadoutByName(loadoutName)',
      sha1 = 'ae264cbfe75fb2011aa75468898366e07b847ee5' },
    { file = 'Modules/Build.lua',
      func = 'function buildMode:SetActiveLoadout(loadout)',
      sha1 = '838c2ba764442f8e403fa8c139ae38c5b332ba6c' },
    -- The weapon set: the calculation's flag (from PoB v0.24.0 its env.weaponSet, the main group's set).
    { file = 'Modules/CalcSetup.lua',
      line = 'modDB:NewMod("Condition:WeaponSet"',
      sha1 = '5502e0d3484f7f8559a2d828c447f814a84cfd19' },
    -- The groups: each active skill keeps the group it came from; the calculation's environment. PoB v0.26.0 adds an
    -- attack-flag fallback for 1.0 stat sets with empty baseFlags here, picks a stat set per mode (statSet or
    -- statSetCalcs, its index through calcs.resolveStatSetIndex), and CalcSetup drops a support-granted skill's attack or
    -- spell version (supportContext) that its group's skills don't use, keeping one: the active skill's socketGroup is
    -- set as before, and every group still has an active skill in the list, so includedInCalc reads the same (U-14).
    { file = 'Modules/CalcActiveSkill.lua',
      func = 'function calcs.createActiveSkill(activeEffect, supportList, env, actor, socketGroup, summonSkill)',
      sha1 = '80ab5209b584fd27771429b9c6e5cc0d4f9de357' },
    -- The calculation's environment, `mainEnv`: since PoB 0.24 the tab calculates MAIN again after reconciling the
    -- groups' weapon sets, so the whole method is fingerprinted (its `self.mainEnv = …` line occurs twice).
    { file = 'Classes/CalcsTab.lua',
      func = 'function CalcsTabClass:BuildOutput(validateWeaponSets)',
      sha1 = '05eff8892d96ca64ef5d0f22d9814a9e1c33f680' },
    -- A group's weapon set: its set1/set2 as loaded (PoB v0.24.0; v0.25.0 adds set3, a file without it getting set 3 off
    -- when set 1 or set 2 is), and PoB's label of it (v0.25.0: "All" or "Sets 1, 3" in a build on three sets).
    { file = 'Classes/SkillsTab.lua',
      func = 'function SkillsTabClass:LoadSkill(node, skillSetId)',
      sha1 = 'ae2efeca27a17be4b136ddb40d8cd4077a1e09b8' },
    -- U-6 (the v0.26.0 upgrade): the groups PoB sets aside, keyed by the source, slot and skill id they wait for.
    { file = 'Modules/CalcSetup.lua',
      func = 'local function getGrantedSkillGroupKey(source, slot, skillId)',
      sha1 = '462e36f8a580f53e143e2601a60b828791e7c5f4' },
    { file = 'Classes/SkillsTab.lua',
      func = 'function SkillsTabClass:GetSocketGroupWeaponSetLabel(socketGroup)',
      sha1 = 'cc4fb5c606c07df07a0d6cf066ef28f83f24ec23' },
    -- The config: its inputs, the modifiers built from them (since PoB 0.24 the custom lines too, from the set's
    -- blocks, each mod's source `Custom:<block title>`), the calculation's read of them, and the load's move of a
    -- legacy customMods input into a block, which takes it out of the inputs (U-3), and (PoB v0.26.0) of a legacy
    -- reservedDarkness input to reservedNightguard, so a file saved before v0.26.0 dumps the new name (U-8).
    { file = 'Classes/ConfigTab.lua',
      func = 'function ConfigTabClass:BuildModList()',
      sha1 = '2037fbbabd157626e0942c7e4add065a10975585' },
    { file = 'Modules/CalcSetup.lua',
      line = 'env.configInput = build.configTab.input',
      sha1 = '33a697a6c63f509e77f0cdfcc1f45b94e367ef32' },
    { file = 'Classes/ConfigTab.lua',
      from = '-- Migration check for legacy builds',
      to = 'self:SetActiveConfigSet(tonumber(xml.attrib.activeConfigSet) or 1)',
      sha1 = 'c07740b7eb3ab89010321cfc6dddb97264b55736' },
    -- The specs and the slots: each spec's title, tree version and allocated nodes. PoB v0.25.0's Load applies a
    -- 1_0 file's variant choices before the import and the attribute choices after it (each by its option's name,
    -- `<other>` children too), then rebuilds the paths; a file's title, tree version and allocation read the same.
    { file = 'Classes/PassiveSpec.lua',
      func = 'function PassiveSpecClass:Load(xml, dbFileName)',
      sha1 = '27cb00b2584b6997622b8200fd282ce967b373c1' },
    { file = 'Classes/ItemsTab.lua',
      func = 'function ItemsTabClass:SetActiveItemSet(itemSetId, deferSync)',
      sha1 = 'dd3172531357eb4518f1b4796c13d0e75d3e99f7' },
  },
  test = { file = 'tests/static/pinCompat.test.ts',
    case = "pin-compat.lua's PoB reads match the pin's fingerprints" },
}

local mode, listFile, outPath = arg[1], arg[2], arg[3]

-- PoB is chatty on stdout during init; keep stdout for this script's own lines.
do
  local stderr = io.stderr
  print = function(...)
    local parts = {}
    for i = 1, select('#', ...) do parts[i] = tostring((select(i, ...))) end
    stderr:write(table.concat(parts, '\t') .. '\n')
  end
end

local function fail(msg)
  io.stdout:write('FAIL: ' .. msg .. '\n')
  io.stdout:flush()
  os.exit(1)
end

if (mode ~= 'resave' and mode ~= 'dump') or not listFile or not outPath then
  fail('usage: luajit pin-compat.lua resave <listFile> <outDir> | dump <listFile> <outFile>')
end

local function script_dir()
  local src = debug.getinfo(1, 'S').source
  if src:sub(1, 1) == '@' then
    local dir = src:sub(2):gsub('[^/\\]+$', ''):gsub('[/\\]$', '')
    if dir == '' then return '.' end
    return dir
  end
  return '.'
end

local REPO = script_dir() .. '/..'
package.path = '../runtime/lua/?.lua;../runtime/lua/?/init.lua;' .. package.path

local function read_file(p)
  local f = io.open(p, 'rb')
  if not f then return nil end
  local text = f:read('*a')
  f:close()
  return text
end

local function write_file(p, text)
  local f = io.open(p, 'wb')
  if not f then fail('cannot write ' .. p) end
  f:write(text)
  f:close()
end

-- The build list: `<name>\t<path>` per line.
local files = {}
do
  local text = read_file(listFile)
  if not text then fail('cannot read the list ' .. listFile) end
  for line in text:gmatch('[^\r\n]+') do
    local name, p = line:match('^([^\t]+)\t(.+)$')
    if name then files[#files + 1] = { name = name, path = p } end
  end
end

-- The utf8 fallback the bridge provides (pob-api/bootstrap.lua, step 4).
if type(_G.utf8) ~= 'table' then
  local ok, mod = pcall(require, 'utf8')
  if ok and type(mod) == 'table' then
    _G.utf8 = mod
  else
    local ok2, stub = pcall(dofile, REPO .. '/pob-api/utf8.lua')
    if ok2 and type(stub) == 'table' then _G.utf8 = stub end
  end
end

local okBoot, bootErr = pcall(dofile, 'HeadlessWrapper.lua')
if not okBoot then fail('HeadlessWrapper.lua did not boot: ' .. tostring(bootErr)) end
if type(_G.main) ~= 'table' then fail('PoB did not leave a global main') end
if type(_G.loadBuildFromXML) ~= 'function' then fail('PoB did not leave a global loadBuildFromXML') end
-- Dev mode's autosave on a mode switch opens an error popup per load headless (pob-api/bootstrap.lua, step 5b).
main.disableDevAutoSave = true

-- ---------------------------------------------------------------------------------------------------------------
-- JSON: objects with sorted keys, arrays, strings, integers, booleans and NULL.

local NULL = setmetatable({}, { __tostring = function() return 'null' end })
local ARRAY_MT = {}
local function array(t) return setmetatable(t or {}, ARRAY_MT) end

local ESCAPES = { ['"'] = '\\"', ['\\'] = '\\\\', ['\b'] = '\\b', ['\f'] = '\\f', ['\n'] = '\\n', ['\r'] = '\\r', ['\t'] = '\\t' }
local function encode_string(s)
  return '"' .. s:gsub('[%c"\\]', function(c) return ESCAPES[c] or string.format('\\u%04x', c:byte()) end) .. '"'
end

local encode
encode = function(v, out)
  local t = type(v)
  if v == nil or v == NULL then out[#out + 1] = 'null'
  elseif t == 'boolean' then out[#out + 1] = v and 'true' or 'false'
  elseif t == 'number' then
    if v ~= v or v == math.huge or v == -math.huge then out[#out + 1] = 'null'
    elseif v == math.floor(v) then out[#out + 1] = string.format('%d', v)
    else out[#out + 1] = string.format('%.17g', v) end
  elseif t == 'string' then out[#out + 1] = encode_string(v)
  elseif t == 'table' then
    if getmetatable(v) == ARRAY_MT then
      out[#out + 1] = '['
      for i = 1, #v do
        if i > 1 then out[#out + 1] = ',' end
        encode(v[i], out)
      end
      out[#out + 1] = ']'
    else
      local keys = {}
      for k in pairs(v) do keys[#keys + 1] = tostring(k) end
      table.sort(keys)
      out[#out + 1] = '{'
      for i, k in ipairs(keys) do
        if i > 1 then out[#out + 1] = ',' end
        out[#out + 1] = encode_string(k)
        out[#out + 1] = ':'
        encode(v[k], out)
      end
      out[#out + 1] = '}'
    end
  else
    out[#out + 1] = 'null'
  end
end

local function to_json(v)
  local out = {}
  encode(v, out)
  return table.concat(out)
end

-- ---------------------------------------------------------------------------------------------------------------
-- The load, as the engine's load handler checks it (pob-api/API/Handlers.lua, load_build_xml).

local function strip_colours(s)
  return (tostring(s):gsub('%^x%x%x%x%x%x%x', ''):gsub('%^%d', ''))
end

-- Load `xml` as `name`; nil when PoB took it, else why not.
local function load(xml, name)
  launch.promptMsg = nil
  local popupsBefore = main.popups and #main.popups or 0
  local ok, err = pcall(loadBuildFromXML, xml, name)
  local problems = {}
  if not ok then problems[#problems + 1] = 'the load raised: ' .. tostring(err) end
  if main.mode ~= 'BUILD' then problems[#problems + 1] = 'the mode is ' .. tostring(main.mode) .. ', not BUILD' end
  if not _G.build or build.buildName ~= name then problems[#problems + 1] = 'the loaded build is not the one asked for' end
  if launch.promptMsg ~= nil then problems[#problems + 1] = 'PoB raised while loading: ' .. strip_colours(launch.promptMsg) end
  if _G.build and build.targetVersion == nil then problems[#problems + 1] = 'the game-version conversion popup opened' end
  local popupsAfter = main.popups and #main.popups or 0
  if popupsAfter > popupsBefore then
    problems[#problems + 1] = 'PoB opened ' .. (popupsAfter - popupsBefore) .. ' popup(s)'
    while #main.popups > popupsBefore do main:ClosePopup() end
  end
  launch.promptMsg = nil
  if #problems > 0 then
    -- PG-117 (docs/build-guide/pob-gaps.md): since PoB 0.24 the next Build:Init's import tab reads this build's tabs
    -- before it replaces them, and a tab a raised load left half-filled (an empty spec list) makes that load, and
    -- every later one, raise too. The engine patches PoB for it (pob-api/API/Patches.lua); this script runs PoB
    -- unpatched, so it drops the refused build's tabs instead, and the import tab's own guard skips them
    -- (`pob:Classes/ImportTab.lua#ImportTabClass:RefreshBuildPlannerSets`[:494-531]): each fixture loads as after a fresh start, whatever came before it.
    if _G.build then build.treeTab, build.skillsTab, build.itemsTab = nil, nil, nil end
    return table.concat(problems, '; ')
  end
  return nil
end

-- ---------------------------------------------------------------------------------------------------------------
-- resave

local function resave()
  local status = {}
  for _, f in ipairs(files) do
    local xml = read_file(f.path)
    if not xml then
      status[f.name] = { status = 'refused', error = 'cannot read the file' }
    else
      local why = load(xml, f.name)
      if why then
        status[f.name] = { status = 'refused', error = why }
      else
        local ok, saved = pcall(build.SaveDB, build, f.name)
        if ok and type(saved) == 'string' then
          write_file(outPath .. '/' .. f.name, saved)
          status[f.name] = { status = 'ok' }
        else
          status[f.name] = { status = 'refused', error = 'the save failed: ' .. tostring(saved) }
        end
      end
    end
    io.stderr:write('[pin-compat] resave ' .. f.name .. ': ' .. status[f.name].status .. '\n')
  end
  write_file(outPath .. '/status.json', to_json(status))
end

-- ---------------------------------------------------------------------------------------------------------------
-- dump

-- The loadouts PoB lists for the loaded build, in its order.
local function loadout_names()
  build:SyncLoadouts()
  local names = {}
  local control = build.controls and build.controls.buildLoadouts
  for _, entry in ipairs(control and control.list or {}) do
    if type(entry) == 'string' and entry:sub(1, 4) ~= '^7^7' and entry ~= 'No Loadouts' then names[#names + 1] = entry end
  end
  return names
end

local function sorted_keys(t)
  local keys = array()
  for k in pairs(t) do keys[#keys + 1] = k end
  table.sort(keys)
  return keys
end

local function group_label(group)
  if type(group.label) == 'string' and group.label ~= '' then return group.label end
  local names = {}
  for _, gem in ipairs(group.gemList or {}) do
    local name = (gem.gemData and gem.gemData.name) or gem.nameSpec
    if type(name) == 'string' and name ~= '' then names[#names + 1] = name end
  end
  return table.concat(names, ', ')
end

-- A group's weapon set: 1, 2 or 'both'. From PoB v0.24.0 PoB's own label of the group's set1/set2; on an older PoB,
-- which has no such label, the set of the weapon slot the group is socketed in, else 'both'. From PoB v0.25.0 a label
-- naming its third weapon set ("Set 3"; "All", "Sets 1, 3" or "Sets 2, 3" in a build on three sets) is kept as PoB
-- writes it, and "Sets 1, 2" there is 'both', as the bridge's BuildOps.group_weapon_set names them.
local function group_weapon_set(group)
  local skillsTab = build.skillsTab
  if skillsTab.GetSocketGroupWeaponSetLabel then
    local label = skillsTab:GetSocketGroupWeaponSetLabel(group)
    if label == 'Set 1' then return 1 end
    if label == 'Set 2' then return 2 end
    if label == 'Both' or label == 'Sets 1, 2' then return 'both' end
    return label
  end
  local slot = group.slot and build.itemsTab.slots[group.slot]
  return slot and tonumber(slot.weaponSet) or 'both'
end

-- Select nothing new; calculate the current sets and read their state.
local function measure()
  local configTab = build.configTab
  local setId = configTab.activeConfigSetId
  local raw = configTab.configSets[setId].input
  local consumed = {}
  -- The config's inputs, watched while PoB builds the config's modifiers and calculates: what it reads is consumed.
  local watched = setmetatable({}, {
    __index = function(_, k)
      if raw[k] ~= nil then consumed[k] = true end
      return raw[k]
    end,
    __newindex = function(_, k, v) raw[k] = v end,
  })
  -- The custom lines: each line PoB's own modifier parser took whole while the config's modifiers were built, and whose
  -- modifiers were then given a custom source (the quest options parse their rewards the same way, under other sources).
  local applied = array()
  local parseMod, setSource = modLib.parseMod, modLib.setSource
  local lastLine
  modLib.parseMod = function(line, ...)
    local mods, extra = parseMod(line, ...)
    lastLine = (mods and not extra and type(line) == 'string' and line ~= '') and line or nil
    return mods, extra
  end
  modLib.setSource = function(mod, source, ...)
    if lastLine and type(source) == 'string' and source:match('^Custom') then
      applied[#applied + 1] = lastLine
      lastLine = nil
    end
    return setSource(mod, source, ...)
  end
  configTab.configSets[setId].input = watched
  configTab.input = watched
  local ok, err = pcall(function()
    configTab:BuildModList()
    modLib.parseMod, modLib.setSource = parseMod, setSource
    build.calcsTab:BuildOutput()
  end)
  modLib.parseMod, modLib.setSource = parseMod, setSource
  configTab.configSets[setId].input = raw
  configTab.input = raw
  if not ok then error('the calculation raised: ' .. tostring(err), 0) end

  local env = build.calcsTab.mainEnv
  local state = {}

  -- The weapon set the calculation uses.
  local modDB = env and env.player and env.player.modDB
  state.weaponSet = NULL
  if modDB then
    for n = 1, 3 do
      if modDB:Flag(nil, 'Condition:WeaponSet' .. n) then state.weaponSet = n break end
    end
  end

  -- The groups, and whether the calculation includes each.
  local included = {}
  for _, skill in ipairs(env and env.player and env.player.activeSkillList or {}) do
    if skill.socketGroup then included[skill.socketGroup] = true end
  end
  state.groups = array()
  for _, group in ipairs(build.skillsTab.socketGroupList or {}) do
    local g = { label = group_label(group), enabled = group.enabled == true, includedInCalc = included[group] == true,
      weaponSet = group_weapon_set(group) }
    if type(group.source) == 'string' then g.source = group.source end
    state.groups[#state.groups + 1] = g
  end
  -- U-6: the groups PoB sets aside (removedSocketGroupList), in key order, as PoB saves them.
  state.removedGroups = array()
  local skillSet = build.skillsTab.skillSets and build.skillsTab.skillSets[build.skillsTab.activeSkillSetId]
  local removed = skillSet and skillSet.removedSocketGroupList or {}
  for _, key in ipairs(sorted_keys(removed)) do
    local source, slot, skillId = key:match('^(.-)%z(.-)%z(.*)$')
    state.removedGroups[#state.removedGroups + 1] = ('%s [%s, %s, %s]'):format(group_label(removed[key]), source or '',
      slot or '', skillId or '')
  end

  -- The config.
  state.configPresent = sorted_keys(raw)
  state.configConsumed = sorted_keys(consumed)
  state.customLines = applied

  -- The specs.
  state.specs = array()
  for _, spec in ipairs(build.treeTab.specList or {}) do
    local n = 0
    for _ in pairs(spec.allocNodes or {}) do n = n + 1 end
    state.specs[#state.specs + 1] = { title = spec.title or 'Default', treeVersion = spec.treeVersion or NULL, nodeCount = n }
  end

  -- The slots: each item slot (not a tree socket) holding an item.
  state.slots = {}
  for slotName, slot in pairs(build.itemsTab.slots or {}) do
    if not slot.nodeId and slot.selItemId and slot.selItemId ~= 0 then
      local item = build.itemsTab.items[slot.selItemId]
      state.slots[slotName] = item and item.name or NULL
    end
  end
  return state
end

local function dump()
  local result = { pob = tostring(launch.versionNumber or '?'), fixtures = {} }
  for _, f in ipairs(files) do
    local entry = {}
    result.fixtures[f.name] = entry
    local xml = read_file(f.path)
    local why = 'cannot read the file'
    if xml then why = load(xml, f.name) end
    if why then
      entry.load = 'refused: ' .. why
    else
      entry.load = 'ok'
      entry.loadouts = {}
      local ok, err = pcall(function()
        local names = loadout_names()
        if #names == 0 then
          entry.loadouts['(as loaded)'] = measure()
        else
          for _, name in ipairs(names) do
            local loadout = build:GetLoadoutByName(name)
            if loadout then
              build:SetActiveLoadout(loadout)
              entry.loadouts[name] = measure()
            else
              entry.loadouts[name] = { error = 'PoB lists it but finds no sets for it' }
            end
          end
        end
      end)
      if not ok then entry.error = tostring(err) end
    end
    io.stderr:write('[pin-compat] dump ' .. f.name .. ': ' .. entry.load .. '\n')
  end
  write_file(outPath, to_json(result))
end

if mode == 'resave' then resave() else dump() end
io.stdout:write('OK\n')
io.stdout:flush()
os.exit(0)
