-- API/TestOps/Build.lua
-- TestOps' `build` operation (D-534, C-72): the build as a whole: level, loadouts, sets, configuration, the calculated output and its environment.
-- Test-only: loaded by API/TestOps.lua under POB_API_TEST_ACTIONS=1. Each query is `Q.<name>(args)`; its args and
-- reply are written above it.

local C = require('API.TestOps.Common')

local M = {}
local Q = {}
M.queries = Q

-- coverage_sources {} -> {items[{source, raw}], nodes[], gems[]}: what check_model_coverage's build mode covers, from
-- the build's own records: the active item set's slotted items ("Item <slot>: <name>", BuildRaw text), the items the
-- active spec puts in allocated tree jewel sockets ("Jewel socket <node>: <name>"), the allocated node ids (sorted),
-- and each gem name with a granted effect once, in group order.
Q.coverage_sources = function()
  local items, nodes, gems, seen = {}, {}, {}, {}
  for slotName, slot in pairs(build.itemsTab.activeItemSet) do
    local item = type(slot) == 'table' and (slot.selItemId or 0) > 0 and build.itemsTab.items[slot.selItemId]
    if item then table.insert(items, { source = 'Item ' .. slotName .. ': ' .. item.name, raw = item:BuildRaw() }) end
  end
  for nodeId, itemId in pairs(build.spec.jewels) do
    local item = itemId > 0 and build.spec.allocNodes[nodeId] and build.itemsTab.items[itemId]
    if item then table.insert(items, { source = 'Jewel socket ' .. nodeId .. ': ' .. item.name, raw = item:BuildRaw() }) end
  end
  for id in pairs(build.spec.allocNodes) do table.insert(nodes, id) end
  table.sort(nodes)
  for _, group in ipairs(build.skillsTab.socketGroupList) do
    for _, inst in ipairs(group.gemList) do
      if inst.gemData and inst.gemData.grantedEffect and not seen[inst.gemData.name] then
        seen[inst.gemData.name] = true
        table.insert(gems, inst.gemData.name)
      end
    end
  end
  return { items = items, nodes = nodes, gems = gems }
end

-- support_gem_multipliers {} -> {R, G, B, most = {R, G, B}}: the main environment's RedSupportGems, GreenSupportGems and
-- BlueSupportGems multipliers (0 when absent), and whether it holds each MostNumerous<colour>SocketedSupports condition
-- (Gem Studded's, `pob:Modules/CalcSetup.lua#"-- Gem Studded, Gemling"`).
Q.support_gem_multipliers = function()
  local env = build.calcsTab.mainEnv
  local m, c = env.modDB.multipliers, env.modDB.conditions
  return {
    R = m.RedSupportGems or 0, G = m.GreenSupportGems or 0, B = m.BlueSupportGems or 0,
    most = {
      R = c.MostNumerousRedSocketedSupports == true,
      G = c.MostNumerousGreenSocketedSupports == true,
      B = c.MostNumerousBlueSocketedSupports == true,
    },
  }
end

local Hooks = {}

-- level_state {refresh?} -> {level, auto}: the character level and its auto-mode flag; with `refresh`, after PoB's own
-- build:RefreshStatList() (which re-estimates an auto-mode level)
Q.level_state = function(args)
  if args.refresh then build:RefreshStatList() end
  return { level = build.characterLevel, auto = build.characterLevelAutoMode }
end

-- break_save_db {} -> true: build:SaveDB fails (raises) for exactly one call, then is PoB's own again
Q.break_save_db = function(args)
  local own = rawget(build, 'SaveDB')
  build.SaveDB = function() build.SaveDB = own; error('SaveDB broken for one call (AC-E58)') end
  return true
end

-- fail_calculator {node? | group, length, name} -> true: PoB's calcs.initEnv raises 'wu34 forced failure' in
-- CALCULATOR mode when the override adds node `node`, or when group `group`'s gem list is longer than `length` and its
-- next gem is `name` (a support under trial); restore_calculator puts PoB's own initEnv back
Q.fail_calculator = function(args)
  local calcs = build.calcsTab.calcs
  Hooks.initEnv = Hooks.initEnv or calcs.initEnv
  local own = Hooks.initEnv
  local fails
  if args.node ~= nil then
    fails = function(b, override) return override and override.addNodes and override.addNodes[build.spec.nodes[args.node]] end
  else
    fails = function(b)
      return #b.skillsTab.socketGroupList[args.group].gemList > args.length
        and b.skillsTab.socketGroupList[args.group].gemList[args.length + 1].gemData.name == args.name
    end
  end
  calcs.initEnv = function(b, mode, override, ...)
    if mode == 'CALCULATOR' and (fails(b, override)) then error('wu34 forced failure') end
    return own(b, mode, override, ...)
  end
  return true
end

-- restore_calculator {} -> true: PoB's own calcs.initEnv back after fail_calculator
Q.restore_calculator = function(args)
  build.calcsTab.calcs.initEnv = Hooks.initEnv or build.calcsTab.calcs.initEnv
  return true
end

-- loadout_output {loadout, field} -> value: activates the loadout, rebuilds the outputs (buildFlag, BuildOutput) and
-- reads one field of the main output
Q.loadout_output = function(args)
  build:SetActiveLoadout(build:GetLoadoutByName(args.loadout))
  build.buildFlag = true
  build.calcsTab:BuildOutput()
  return build.calcsTab.mainOutput[args.field]
end

-- class_names {} -> [className, ascendClassName?]: the spec's class and ascendancy names.
Q.class_names = function(args)
  return { build.spec.curClassName, build.spec.curAscendClassName }
end

-- character_level {} -> number: build.characterLevel.
Q.character_level = function(args)
  return build.characterLevel
end

-- loadout {name} -> {specId, itemSetId, skillSetId, configSetId}: after build:SyncLoadouts(), the sets the loadout named
-- `name` links (build:GetLoadoutByName).
Q.loadout = function(args)
  build:SyncLoadouts()
  local l = build:GetLoadoutByName(args.name)
  return { specId = l.specId, itemSetId = l.itemSetId, skillSetId = l.skillSetId, configSetId = l.configSetId }
end

-- loadout_menu {} -> [name]: after build:SyncLoadouts(), PoB's loadout menu (build.controls.buildLoadouts.list) without
-- its ^7^7 rows.
Q.loadout_menu = function(args)
  build:SyncLoadouts()
  local out = {}
  for _, e in ipairs(build.controls.buildLoadouts.list) do if e:sub(1, 4) ~= '^7^7' then out[#out + 1] = e end end
  return out
end

-- weapon_set_outputs {loadout, fields, level?, warnings?, rebuildAfter?, force?} -> {one, two, warnings?, sets?}: the
-- loadout activated (at `level` with auto level off and the config's mods rebuilt, when given), then `fields` of the main
-- output with weapon set 2 active ('two', first) and with set 1 ('one'), each after a rebuild on an empty cache, as PoB's
-- swap button sets them (the item set's weapon set, `weaponSet` since PoB v0.25.0; PoB v0.24.0 calculates on the main group's set, a group on
-- both following the flag). U-11: `sets` ({one, two}) is the main group's weapon set after each (1, 2 or 'both', by
-- PoB's label: PoB moves a group to the one set its skill can be used on). With `force`, each set is made the
-- calculation's whatever the main group's set (BuildOps.with_weapon_set, as the compile's set-2 measure and node power's
-- pools do). `warnings`: after each, build:RefreshStatList() and the warning lines, colour codes stripped ({one, two}).
-- The set's flag (and the groups' sets) are put back, then (`rebuildAfter`) the outputs rebuilt.
Q.weapon_set_outputs = function(args)
  local BuildOps = require('API.BuildOps')
  local l = build:GetLoadoutByName(args.loadout)
  build:SetActiveLoadout(l)
  if args.level then
    build.characterLevel = args.level
    build.characterLevelAutoMode = false
    build.configTab:BuildModList()
  end
  local set = build.itemsTab.activeItemSet
  local prior = set.weaponSet
  local groups = {}
  for _, g in ipairs(build.skillsTab.socketGroupList) do groups[#groups + 1] = { g, g.set1, g.set2, g.set3 } end
  local warnings, sets = {}, {}
  local function measure(two, key)
    local o
    if args.force then
      o = BuildOps.with_weapon_set(two and 2 or 1, function()
        C.rebuild()
        return build.calcsTab.mainOutput
      end)
    else
      set.weaponSet = two and 2 or 1
      C.rebuild()
      o = build.calcsTab.mainOutput
    end
    sets[key] = BuildOps.group_weapon_set(build.skillsTab.socketGroupList[build.mainSocketGroup])
    local out = {}
    for _, k in ipairs(args.fields) do out[k] = o[k] end
    if args.warnings then
      build:RefreshStatList()
      local lines = {}
      for _, line in ipairs(build.controls.warnings.lines or {}) do
        lines[#lines + 1] = (tostring(line):gsub('%^x%x%x%x%x%x%x', ''):gsub('%^%d', ''))
      end
      warnings[key] = lines
    end
    return out
  end
  local two = measure(true, 'two')
  local one = measure(false, 'one')
  set.weaponSet = prior
  for _, e in ipairs(groups) do e[1].set1, e[1].set2, e[1].set3 = e[2], e[3], e[4] end
  if args.rebuildAfter then C.rebuild() end
  return { one = one, two = two, warnings = args.warnings and warnings or nil, sets = sets }
end

local Config = {}

-- set_titles {} -> {active = {tree, item, skill, config}, tree, item, skill, config = [{id, title}], autoMode}: the
-- active tree spec's and item, skill and config sets' titles ('Default' when untitled), every spec's and set's title in
-- order, and the level's auto mode
Q.set_titles = function(args)
  local function titles(tab, sets, order)
    local out = {}
    for _, id in ipairs(tab[order]) do out[#out + 1] = { id = id, title = tab[sets][id].title or 'Default' } end
    return out
  end
  local specs = {}
  for i, s in ipairs(build.treeTab.specList) do specs[#specs + 1] = { id = i, title = s.title or 'Default' } end
  return {
    active = {
      tree = build.spec.title or 'Default',
      item = build.itemsTab.activeItemSet.title or 'Default',
      skill = build.skillsTab.skillSets[build.skillsTab.activeSkillSetId].title or 'Default',
      config = build.configTab.configSets[build.configTab.activeConfigSetId].title or 'Default',
    },
    tree = specs,
    item = titles(build.itemsTab, 'itemSets', 'itemSetOrderList'),
    skill = titles(build.skillsTab, 'skillSets', 'skillSetOrderList'),
    config = titles(build.configTab, 'configSets', 'configSetOrderList'),
    autoMode = build.characterLevelAutoMode == true,
  }
end

-- config_set_input {set?} -> {<option> = value}: config set `set`'s input (default the active set's), its string,
-- number and boolean values, and its custom modifier text as `customMods` (U-3: its enabled blocks,
-- BuildOps.custom_mods_text)
Q.config_set_input = function(args)
  local ct = build.configTab
  local out = {}
  local set = ct.configSets[args.set or ct.activeConfigSetId]
  for k, v in pairs(set.input) do
    local t = type(v)
    if t == 'string' or t == 'number' or t == 'boolean' then out[k] = v end
  end
  local B = require('API.BuildOps')
  out[B.CUSTOM_MODS] = B.custom_mods_text(set)
  return out
end

-- custom_mod_blocks {set?} -> [{title, enabled, text}]: config set `set`'s custom modifier blocks (default the active
-- set's), as PoB holds them (U-3)
Q.custom_mod_blocks = function(args)
  local ct = build.configTab
  local out = {}
  for _, block in ipairs(ct.configSets[args.set or ct.activeConfigSetId].customModsList or {}) do
    out[#out + 1] = { title = block.title, enabled = block.enabled ~= false, text = block.text }
  end
  return out
end

-- config_option_vars {} -> [var]: every var of PoB's option list (Modules/ConfigOptions), once each, sorted
Q.config_option_vars = function(args)
  local seen, keys = {}, {}
  for _, varData in ipairs(LoadModule('Modules/ConfigOptions')) do
    if varData.var and not seen[varData.var] then seen[varData.var] = true; keys[#keys + 1] = varData.var end
  end
  table.sort(keys)
  return keys
end

-- config_check_defaults {} -> {on = [var], off = [var]}: the option list's checkboxes whose defaultState is true (on)
-- or unset (off), each sorted
Q.config_check_defaults = function(args)
  local on, off = {}, {}
  for _, v in ipairs(LoadModule('Modules/ConfigOptions')) do
    if v.var and v.type == 'check' then
      if v.defaultState == true then on[#on + 1] = v.var elseif v.defaultState == nil then off[#off + 1] = v.var end
    end
  end
  table.sort(on)
  table.sort(off)
  return { on = on, off = off }
end

-- config_default_on {} -> [{option, value}]: the options a new config set holds on (`pob:Classes/ConfigTab.lua#"-- there are default"`[:1382-1390]): a
-- checkbox or number whose default is true or non-zero, a list whose default isn't its first entry
Q.config_default_on = function(args)
  local varList = LoadModule('Modules/ConfigOptions')
  local on = {}
  for _, v in ipairs(varList) do
    if v.var then
      local d = v.defaultState
      if v.defaultIndex then d = v.list[v.defaultIndex].val end
      local first = v.list and v.list[1] and v.list[1].val
      local isOn
      if v.type == 'list' then isOn = d ~= nil and d ~= first
      else isOn = d == true or (type(d) == 'number' and d ~= 0) end
      on[v.var] = isOn and { value = d } or false
    end
  end
  local out = {}
  for var, e in pairs(on) do if e then out[#out + 1] = { option = var, value = e.value } end end
  return out
end

-- config_placeholder_driven {set} -> [{option, value}]: config set `set`'s placeholder-driven options and their
-- placeholders: a numeric option with no effective input (nil, or 0 for a count) whose placeholder is set (non-zero
-- for a count), and enemyLevel when its input isn't above 0 and its placeholder is (`pob:Classes/ConfigTab.lua#"function ConfigTabClass:UpdateLevel("`[:1187-1217])
Q.config_placeholder_driven = function(args)
  local cs = build.configTab.configSets[args.set]
  local types = {}
  for _, v in ipairs(LoadModule('Modules/ConfigOptions')) do if v.var then types[v.var] = v.type end end
  local out = {}
  for var, t in pairs(types) do
    local i, p = cs.input[var], cs.placeholder[var]
    local driven = false
    if var == 'enemyLevel' then
      driven = not (type(i) == 'number' and i > 0) and type(p) == 'number' and p > 0
    elseif t == 'count' or t == 'integer' or t == 'countAllowZero' or t == 'float' then
      local hasInput = i ~= nil and (i ~= 0 or t ~= 'count')
      local set = p ~= nil and (p ~= 0 or t ~= 'count')
      driven = (not hasInput) and set
    end
    if driven then out[#out + 1] = { option = var, value = p } end
  end
  return out
end

-- config_shown_conditional {gates} -> [var]: the options with one of the show gates `gates` (varData fields such as
-- ifSkill) whose ConfigTab control is shown for the build the engine holds
Q.config_shown_conditional = function(args)
  local gates = args.gates
  local out = {}
  for _, v in ipairs(LoadModule('Modules/ConfigOptions')) do
    local gated = false
    for _, g in ipairs(gates) do if v.var and v[g] ~= nil then gated = true end end
    local control = gated and build.configTab.varControls[v.var]
    if control then
      local shown = control.shown
      if type(shown) == 'function' then shown = shown() end
      if shown then out[#out + 1] = v.var end
    end
  end
  return out
end

-- fresh_config_values {keys} -> {key = value}: what a brand-new config set holds for each key
-- (ConfigTab:CreateConfigSet), read from a throwaway set that is then dropped
Q.fresh_config_values = function(args)
  local ct = build.configTab
  local set = ct:CreateConfigSet(9999, 'probe')
  ct.configSets[9999] = nil
  local out = {}
  for _, k in ipairs(args.keys) do out[k] = set.input[k] end
  return out
end

-- enemy_level {} -> {input, level}: the active config's enemyLevel input, and the enemy level in effect
Q.enemy_level = function(args)
  return { input = build.configTab.input.enemyLevel, level = build.configTab.enemyLevel }
end

-- custom_mod_names {} -> [name]: the names of the config's mods from its custom modifiers (source Custom, or since PoB
-- 0.24 `Custom:<block title>`), sorted
Q.custom_mod_names = function(args)
  local out = {}
  for _, mod in ipairs(build.configTab.modList) do
    local source = tostring(mod.source)
    if source == 'Custom' or source:sub(1, 7) == 'Custom:' then out[#out + 1] = mod.name end
  end
  table.sort(out)
  return out
end

-- main_output_fields {fields} -> {field = value}: those fields of the main output, as they are
Q.main_output_fields = function(args)
  local out = {}
  for _, k in ipairs(args.fields) do out[k] = build.calcsTab.mainOutput[k] end
  return out
end

-- finite_output_and_weapon2 {} -> {outputs = {key = number}, weapon2}: every finite number of the main output, and the
-- name of the active item set's Weapon 2 item ('' when empty)
Q.finite_output_and_weapon2 = function(args)
  local o = {}
  for k, v in pairs(build.calcsTab.mainOutput) do
    if type(k) == 'string' and type(v) == 'number' and v == v and v ~= math.huge and v ~= -math.huge then o[k] = v end
  end
  local set = build.itemsTab.activeItemSet
  local w2 = build.itemsTab.items[set['Weapon 2'].selItemId]
  return { outputs = o, weapon2 = w2 and w2.name or '' }
end

-- str_requirement {} -> {str, req, source}: the main output's Str, its Str requirement and the gem the requirement
-- comes from
Q.str_requirement = function(args)
  local o = build.calcsTab.mainOutput
  return { str = o.Str, req = o.ReqStr, source = o.ReqStrItem.sourceGem.nameSpec }
end

-- misc_calculator_fields {fields} -> {field = value}: those fields of the base output GetMiscCalculator gives
Q.misc_calculator_fields = function(args)
  local _, baseOutput = build.calcsTab:GetMiscCalculator()
  local out = {}
  for _, k in ipairs(args.fields) do out[k] = baseOutput[k] end
  return out
end

-- deflect_chance {deflection, accuracy} -> number: calcs.deflectChance as the calcs tab holds it
Q.deflect_chance = function(args)
  return build.calcsTab.calcs.deflectChance(args.deflection, args.accuracy)
end

-- save_db {name} -> text: build:SaveDB(name), the XML PoB's own save writes
Q.save_db = function(args)
  return build:SaveDB(args.name)
end

-- set_config_recorder {action} -> true, or [keys]: 'install' wraps BuildOps.set_config so each call records its
-- params' keys (sorted, comma-joined) and clears the record; 'read' returns the record; 'remove' restores the original
Q.set_config_recorder = function(args)
  local B = require('API.BuildOps')
  if args.action == 'install' then
    Config.ownSetConfig = Config.ownSetConfig or B.set_config
    Config.writes = {}
    B.set_config = function(params)
      local keys = {}
      for k in pairs(params) do keys[#keys + 1] = k end
      table.sort(keys)
      Config.writes[#Config.writes + 1] = table.concat(keys, ',')
      return Config.ownSetConfig(params)
    end
    return true
  elseif args.action == 'read' then
    return Config.writes
  elseif args.action == 'remove' then
    B.set_config = Config.ownSetConfig
    return true
  end
  error('set_config_recorder: action is install, read or remove')
end

return M
