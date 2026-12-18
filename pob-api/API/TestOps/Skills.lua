-- API/TestOps/Skills.lua
-- TestOps' `skills` operation (D-534, C-72): socket groups, their gems and active skills, minions, and support application.
-- Test-only: loaded by API/TestOps.lua under POB_API_TEST_ACTIONS=1. Each query is `Q.<name>(args)`; its args and
-- reply are written above it.

local C = require('API.TestOps.Common')

local M = {}
local Q = {}
M.queries = Q

local Minions = {}

-- The string a value reads as in a selection state: 'nil' for nil, else tostring.
Minions.str = function(v) if v == nil then return 'nil' end return tostring(v) end

-- gem_kinds {} -> [{group, gem, support, sourced}]: every gem of the active skill set: its 1-based group and gem
-- index, whether its granted effect is a support, and whether its group has a `source` (an item or passive grants it).
Q.gem_kinds = function()
  local out = {}
  local set = build.skillsTab.skillSets[build.skillsTab.activeSkillSetId or 1]
  for gi, group in ipairs(set.socketGroupList) do
    for i, gem in ipairs(group.gemList) do
      local ge = gem.gemData and gem.gemData.grantedEffect or gem.grantedEffect
      table.insert(out, { group = gi, gem = i, support = ge ~= nil and ge.support == true, sourced = group.source ~= nil })
    end
  end
  return out
end

-- active_skill_levels {} -> {"group:gem" = level}: the effective level the main calculation gave each gem's active
-- skill (activeEffect.level of mainEnv.player.activeSkillList, by its source gem in the active skill set).
Q.active_skill_levels = function()
  local index = {}
  local set = build.skillsTab.skillSets[build.skillsTab.activeSkillSetId or 1]
  for gi, group in ipairs(set.socketGroupList) do
    for i, gem in ipairs(group.gemList) do index[gem] = gi .. ':' .. i end
  end
  local out = {}
  for _, skill in ipairs(build.calcsTab.mainEnv.player.activeSkillList) do
    local src = skill.activeEffect and skill.activeEffect.srcInstance
    if src and index[src] then out[index[src]] = skill.activeEffect.level end
  end
  return out
end

-- active_gem_group {name} -> {group, grantedEffectId, labels[]}: the first group with a gem whose non-support granted
-- effect is named `name`, that effect's id and its stat sets' labels. Nil when there is none.
Q.active_gem_group = function(args)
  for gi, g in ipairs(build.skillsTab.socketGroupList) do
    for _, gem in ipairs(g.gemList) do
      local ge = gem.gemData and gem.gemData.grantedEffect
      if ge and not ge.support and ge.name == args.name then
        local labels = {}
        for i, set in ipairs(ge.statSets) do labels[i] = set.label end
        return { group = gi, grantedEffectId = ge.id, labels = labels }
      end
    end
  end
end

-- gem_group_display_skills {name} -> {group, skills[{name, nameSpec, id}]}: the first group with a gem whose granted
-- effect is named `name`, and each of its display skills' granted effect name, source gem nameSpec and effect id.
Q.gem_group_display_skills = function(args)
  for gi, g in ipairs(build.skillsTab.socketGroupList) do
    for _, gem in ipairs(g.gemList) do
      local ge = gem.gemData and gem.gemData.grantedEffect
      if ge and ge.name == args.name then
        local skills = {}
        for i, s in ipairs(g.displaySkillList) do
          skills[i] = { name = s.activeEffect.grantedEffect.name, nameSpec = s.activeEffect.srcInstance.nameSpec, id = s.activeEffect.grantedEffect.id }
        end
        return { group = gi, skills = skills }
      end
    end
  end
end

-- main_skill_choice {group, id} -> {mainSocketGroup, grantedEffectId, statSet, skillPart}: group `group`'s main active
-- skill: its granted effect id, its source gem's stat-set choice for effect `id` and its skillPart ('nil' when absent).
Q.main_skill_choice = function(args)
  local g = build.skillsTab.socketGroupList[args.group]
  local active = g.displaySkillList[g.mainActiveSkill or 1]
  local src = active.activeEffect.srcInstance
  return {
    mainSocketGroup = build.mainSocketGroup,
    grantedEffectId = active.activeEffect.grantedEffect.id,
    statSet = src.statSet and src.statSet[args.id] or 'nil',
    skillPart = src.skillPart == nil and 'nil' or src.skillPart,
  }
end

-- selection_state {} -> {mainSocketGroup, skillNumber, groups[{mainActiveSkill, mainActiveSkillCalcs, gems}]}: the
-- selection a breakdown restores (D-176), as strings: the main group, the calcs tab's group, each group's main active
-- skills and its gems' stat-set choices ("{k=v,...}" sorted, 'nil' without a table), joined by ';'.
Q.selection_state = function()
  local str = Minions.str
  local groups = {}
  for gi, g in ipairs(build.skillsTab.socketGroupList) do
    local gems = {}
    for i, gem in ipairs(g.gemList) do
      if gem.statSet == nil then
        gems[i] = 'nil'
      else
        local keys = {}
        for k, v in pairs(gem.statSet) do table.insert(keys, tostring(k) .. '=' .. tostring(v)) end
        table.sort(keys)
        gems[i] = '{' .. table.concat(keys, ',') .. '}'
      end
    end
    groups[gi] = { mainActiveSkill = str(g.mainActiveSkill), mainActiveSkillCalcs = str(g.mainActiveSkillCalcs), gems = table.concat(gems, ';') }
  end
  return { mainSocketGroup = str(build.mainSocketGroup), skillNumber = str(build.calcsTab.input.skill_number), groups = groups }
end

-- minion_selection_state {} -> as selection_state, each gem's entry being "<statSet>|<skillMinionSkill>|
-- <skillMinionSkillCalcs>|<lookup>|<lookupCalcs>", the tables flattened ("{k=v}" or "{k=[i:x,...]}", sorted; 'nil').
Q.minion_selection_state = function()
  local str = Minions.str
  local function flat(t)
    if t == nil then return 'nil' end
    local keys = {}
    for k, v in pairs(t) do
      if type(v) == 'table' then table.insert(keys, tostring(k) .. '=' .. (function()
        local inner = {}
        for i, x in pairs(v) do table.insert(inner, tostring(i) .. ':' .. tostring(x)) end
        table.sort(inner)
        return '[' .. table.concat(inner, ',') .. ']'
      end)()) else table.insert(keys, tostring(k) .. '=' .. tostring(v)) end
    end
    table.sort(keys)
    return '{' .. table.concat(keys, ',') .. '}'
  end
  local groups = {}
  for gi, g in ipairs(build.skillsTab.socketGroupList) do
    local gems = {}
    for i, gem in ipairs(g.gemList) do
      gems[i] = table.concat({ flat(gem.statSet), str(gem.skillMinionSkill), str(gem.skillMinionSkillCalcs),
        flat(gem.skillMinionSkillStatSetIndexLookup), flat(gem.skillMinionSkillStatSetIndexLookupCalcs) }, '|')
    end
    groups[gi] = { mainActiveSkill = str(g.mainActiveSkill), mainActiveSkillCalcs = str(g.mainActiveSkillCalcs), gems = table.concat(gems, ';') }
  end
  return { mainSocketGroup = str(build.mainSocketGroup), skillNumber = str(build.calcsTab.input.skill_number), groups = groups }
end

-- clear_gem_stat_set {group, grantedEffectId} -> true: drops the statSet table of group `group`'s gems whose granted
-- effect has that id.
Q.clear_gem_stat_set = function(args)
  for _, gem in ipairs(build.skillsTab.socketGroupList[args.group].gemList) do
    if gem.gemData and gem.gemData.grantedEffect.id == args.grantedEffectId then gem.statSet = nil end
  end
  return true
end

-- socket_group_count {} -> #socketGroupList of the active skill set.
Q.socket_group_count = function()
  return #build.skillsTab.socketGroupList
end

-- main_socket_group {} -> build.mainSocketGroup.
Q.main_socket_group = function()
  return build.mainSocketGroup
end

-- summon_groups {} -> {group, active, summonId, minion, skills[], gasGroup}: the last group's display skill with a
-- minion (its group, index, summon effect id, minion name and the minion's active skill names), and the last group
-- with a Gas Grenade display skill.
Q.summon_groups = function()
  local out = {}
  for gi, g in ipairs(build.skillsTab.socketGroupList) do
    for i, s in ipairs(g.displaySkillList or {}) do
      if s.minion and s.minion.activeSkillList then
        local skills = {}
        for j, ms in ipairs(s.minion.activeSkillList) do skills[j] = ms.activeEffect.grantedEffect.name end
        out.group, out.active, out.summonId = gi, i, s.activeEffect.grantedEffect.id
        out.minion, out.skills = s.minion.minionData.name, skills
      end
      if s.activeEffect.grantedEffect.name == 'Gas Grenade' then out.gasGroup = gi end
    end
  end
  return out
end

-- minion_state {group, active, summonId} -> {mainSocketGroup, mainActiveSkill, selected, statSet, skillMinionSkill,
-- skillMinionSkillCalcs, lookup, lookupCalcs, minionTotalDPS}: the summon at display skill `active` of group `group`:
-- its minion's main skill and stat set, its source gem's minion fields ('nil' when absent; the lookups' entry for
-- `summonId` flattened "{k=v}", '{}' without one) and the main output's Minion.TotalDPS ('nil' without).
Q.minion_state = function(args)
  local str = Minions.str
  local function lookup(t)
    if t == nil then return 'nil' end
    local inner = t[args.summonId]
    if inner == nil then return '{}' end
    local keys = {}
    for k, v in pairs(inner) do table.insert(keys, tostring(k) .. '=' .. tostring(v)) end
    table.sort(keys)
    return '{' .. table.concat(keys, ',') .. '}'
  end
  local group = build.skillsTab.socketGroupList[args.group]
  local s = group.displaySkillList[args.active]
  local src = s.activeEffect.srcInstance
  local out = build.calcsTab.mainOutput
  return {
    mainSocketGroup = build.mainSocketGroup,
    mainActiveSkill = group.mainActiveSkill,
    selected = s.minion.mainSkill.activeEffect.grantedEffect.name,
    statSet = s.minion.mainSkill.activeEffect.statSet.index,
    skillMinionSkill = str(src.skillMinionSkill),
    skillMinionSkillCalcs = str(src.skillMinionSkillCalcs),
    lookup = lookup(src.skillMinionSkillStatSetIndexLookup),
    lookupCalcs = lookup(src.skillMinionSkillStatSetIndexLookupCalcs),
    minionTotalDPS = out.Minion and out.Minion.TotalDPS or 'nil',
  }
end

-- reset_minion_lookups {group, active, summonId} -> true: on the summon's source gem, drops the minion stat-set lookup
-- and sets the calcs lookup to {summonId = {1 = 1}}.
Q.reset_minion_lookups = function(args)
  local s = build.skillsTab.socketGroupList[args.group].displaySkillList[args.active]
  local src = s.activeEffect.srcInstance
  src.skillMinionSkillStatSetIndexLookup = nil
  src.skillMinionSkillStatSetIndexLookupCalcs = { [args.summonId] = { [1] = 1 } }
  return true
end

-- display_skill_names {group} -> [name]: group `group`'s display skills' granted effect names, " [minion]" added to
-- one with a minion.
Q.display_skill_names = function(args)
  local out = {}
  for i, s in ipairs(build.skillsTab.socketGroupList[args.group].displaySkillList) do
    out[i] = s.activeEffect.grantedEffect.name .. (s.minion and ' [minion]' or '')
  end
  return out
end

-- first_minion_main {group} -> {selected, total}: the minion main skill of group `group`'s first display skill, and
-- the main output's Minion.TotalDPS.
Q.first_minion_main = function(args)
  local s = build.skillsTab.socketGroupList[args.group].displaySkillList[1]
  return { selected = s.minion.mainSkill.activeEffect.grantedEffect.name, total = build.calcsTab.mainOutput.Minion.TotalDPS }
end

-- minion_skill_stat_sets {group, name} -> {active, summonId, minion, skills[], index?, labels?}: group `group`'s first
-- display skill with a minion: its index, summon effect id, minion name, the minion's skill names, and the place and
-- stat-set labels of the minion skill named `name`. Nil when the group has no minion.
Q.minion_skill_stat_sets = function(args)
  for i, s in ipairs(build.skillsTab.socketGroupList[args.group].displaySkillList) do
    if s.minion and s.minion.activeSkillList then
      local out = { active = i, summonId = s.activeEffect.grantedEffect.id, minion = s.minion.minionData.name, skills = {} }
      for j, ms in ipairs(s.minion.activeSkillList) do
        local ge = ms.activeEffect.grantedEffect
        out.skills[j] = ge.name
        if ge.name == args.name then
          out.index, out.labels = j, {}
          for k, set in ipairs(ge.statSets) do out.labels[k] = set.label end
        end
      end
      return out
    end
  end
end

-- minion_selection_at {group, active, summonId, index} -> {mainSocketGroup, mainActiveSkill, selected, statSet,
-- skillMinionSkill, skillMinionSkillCalcs, lookup, lookupCalcs}: the summon at display skill `active` of group `group`:
-- its minion's main skill and stat set, its source gem's minion fields, and both lookups' entry for minion skill
-- `index` of `summonId` ('nil' when absent).
Q.minion_selection_at = function(args)
  local g = build.skillsTab.socketGroupList[args.group]
  local s = g.displaySkillList[args.active]
  local src = s.activeEffect.srcInstance
  local main = s.minion.mainSkill
  local function at(t) return t and t[args.summonId] and t[args.summonId][args.index] or 'nil' end
  return {
    mainSocketGroup = build.mainSocketGroup, mainActiveSkill = g.mainActiveSkill,
    selected = main.activeEffect.grantedEffect.name, statSet = main.activeEffect.statSet.index,
    skillMinionSkill = src.skillMinionSkill, skillMinionSkillCalcs = src.skillMinionSkillCalcs,
    lookup = at(src.skillMinionSkillStatSetIndexLookup), lookupCalcs = at(src.skillMinionSkillStatSetIndexLookupCalcs),
  }
end

-- plan_group_summon {} -> {groupIndex, sources[], level, mainSocketGroup, summonId, minion, skills[], selected,
-- minionTotalDPS, fullDPS}: the first group without a `source` (a plan's group, not PoB's own): its index, its first
-- gem's level, its main active skill's summon and minion (live skill list, selected skill); every group's source
-- ('' for none); the main output's Minion.TotalDPS ('nil' without) and FullDPS.
Q.plan_group_summon = function()
  local index, group
  local sources = {}
  for i, g in ipairs(build.skillsTab.socketGroupList) do
    sources[i] = g.source or ''
    if not index and not g.source then index, group = i, g end
  end
  local s = group.displaySkillList[group.mainActiveSkill or 1]
  local skills = {}
  for i, ms in ipairs(s.minion.activeSkillList) do skills[i] = ms.activeEffect.grantedEffect.name end
  local out = build.calcsTab.mainOutput
  return {
    groupIndex = index,
    sources = sources,
    level = group.gemList[1].level,
    mainSocketGroup = build.mainSocketGroup,
    summonId = s.activeEffect.grantedEffect.id,
    minion = s.minion.minionData.name,
    skills = skills,
    selected = s.minion.mainSkill.activeEffect.grantedEffect.name,
    minionTotalDPS = out.Minion and out.Minion.TotalDPS or 'nil',
    fullDPS = out.FullDPS,
  }
end

-- minion_as_main_group {group} -> {active, skills[], selected} or {}: makes group `group` the main group and rebuilds
-- the outputs (buildFlag, BuildOutput; left so), then its first display skill with a minion: its index, the minion's
-- skill names and its selected skill.
Q.minion_as_main_group = function(args)
  local g = build.skillsTab.socketGroupList[args.group]
  build.mainSocketGroup = args.group
  build.buildFlag = true
  build.calcsTab:BuildOutput()
  for i, a in ipairs(g.displaySkillList) do
    if a.minion then
      local skills = {}
      for j, ms in ipairs(a.minion.activeSkillList) do skills[j] = ms.activeEffect.grantedEffect.name end
      return { active = i, skills = skills, selected = a.minion.mainSkill.activeEffect.grantedEffect.name }
    end
  end
  return {}
end

-- skill_set_sources {} -> [{title, sources[]}]: every skill set in PoB's order, its title ('' for none) and its
-- groups' `source`s ('' for a plan group).
Q.skill_set_sources = function()
  local out = {}
  for _, id in ipairs(build.skillsTab.skillSetOrderList) do
    local set = build.skillsTab.skillSets[id]
    local sources = {}
    for i, g in ipairs(set.socketGroupList) do sources[i] = g.source or '' end
    out[#out + 1] = { title = set.title or '', sources = sources }
  end
  return out
end

-- group_gem_count {group} -> n: the number of gems in socket group `group` of the active skill set
Q.group_gem_count = function(args)
  return #build.skillsTab.socketGroupList[args.group].gemList
end

-- loadout_groups {loadout} -> [{label, gem, granted}]: activates the loadout; its socket groups as PoB lists them, each
-- one's label (displayLabel, else label), first gem's nameSpec, and whether PoB added it (a source)
Q.loadout_groups = function(args)
  build:SetActiveLoadout(build:GetLoadoutByName(args.loadout))
  local out = {}
  for i, g in ipairs(build.skillsTab.socketGroupList) do
    out[i] = { label = tostring(g.displayLabel or g.label or ''), gem = tostring(g.gemList[1] and g.gemList[1].nameSpec or ''),
      granted = g.source ~= nil }
  end
  return out
end

-- granted_groups_first {loadout} -> [gem]: activates the loadout and moves PoB's granted groups (with a source) before
-- the build's own, the main group following them (the first own group), flagged for a rebuild; each group's first gem
Q.granted_groups_first = function(args)
  build:SetActiveLoadout(build:GetLoadoutByName(args.loadout))
  local groups = build.skillsTab.socketGroupList
  local own, mine = {}, {}
  for _, g in ipairs(groups) do
    if g.source then own[#own + 1] = g else mine[#mine + 1] = g end
  end
  for i, g in ipairs(own) do groups[i] = g end
  for k, g in ipairs(mine) do groups[#own + k] = g end
  build.mainSocketGroup = #own + 1
  build.buildFlag = true
  local out = {}
  for i, g in ipairs(groups) do out[i] = tostring(g.gemList[1] and g.gemList[1].nameSpec or '') end
  return out
end

local Probe = { probe = {} }

-- groups {set?} -> {mainSocketGroup, groups[{index, source?, label?, slot?, enabled, gemCount, displaySkillCount?,
-- activeSkills?[], skillIds[], gems[{nameSpec?, skillId?, id?, name?}]}]}: each socket group's state, of skill set
-- `set` (default the active one's list): its gems (their gem data's id and name), and its calculated active skills
-- (displaySkillList, absent when PoB has none for it).
Q.groups = function(args)
  local list = args.set and build.skillsTab.skillSets[args.set].socketGroupList or build.skillsTab.socketGroupList
  local groups = {}
  for i, g in ipairs(list) do
    local row = {
      index = i, source = g.source, label = g.label, slot = g.slot, enabled = g.enabled, gemCount = #g.gemList,
      skillIds = {}, gems = {},
    }
    for _, gem in ipairs(g.gemList) do
      table.insert(row.skillIds, gem.skillId)
      row.gems[#row.gems + 1] = {
        nameSpec = gem.nameSpec, skillId = gem.skillId,
        id = gem.gemData and gem.gemData.id, name = gem.gemData and gem.gemData.name,
      }
    end
    if g.displaySkillList then
      row.displaySkillCount = #g.displaySkillList
      row.activeSkills = {}
      for _, e in ipairs(g.displaySkillList) do row.activeSkills[#row.activeSkills + 1] = e.activeEffect.grantedEffect.name end
    end
    groups[i] = row
  end
  return { mainSocketGroup = build.mainSocketGroup, groups = groups }
end

-- support_pool {group, asMain?} -> [name]: every non-legacy support gem of the build's data (PoB's legacy mark, and the
-- gems the game took out at 1.0 that BuildOps.REMOVED_AT_1_0 lists, PG-129) that
-- calcLib.canGrantedEffectSupportActiveSkill accepts for one of the group's active skills (displaySkillList), minus
-- the supports in the group, sorted. `asMain`: the skill list is read with the group made the main one (PoB builds a
-- group's displaySkillList only when it is the main group or enabled in the active weapon set), then put back.
Q.support_pool = function(args)
  local group = build.skillsTab.socketGroupList[args.group]
  local origMain = build.mainSocketGroup
  if args.asMain then
    build.mainSocketGroup = args.group
    build.calcsTab:BuildOutput()
  end
  local skills = group.displaySkillList
  if args.asMain then
    build.mainSocketGroup = origMain
    build.calcsTab:BuildOutput()
  end
  local inGroup = {}
  for _, gem in ipairs(group.gemList) do
    if gem.gemData and gem.gemData.grantedEffect.support then inGroup[gem.gemData.name] = true end
  end
  local names = {}
  for _, gemData in pairs(build.data.gems) do
    local ge = gemData.grantedEffect
    if ge.support and not ge.legacy and not require('API.BuildOps').REMOVED_AT_1_0[gemData.id] and not inGroup[gemData.name] then
      for _, activeSkill in ipairs(skills) do
        if calcLib.canGrantedEffectSupportActiveSkill(ge, activeSkill) then
          table.insert(names, gemData.name)
          break
        end
      end
    end
  end
  table.sort(names)
  return names
end

-- support_delta {group, gem} -> number: the group's CombinedDPS as the main skill with the support gem named `gem`
-- appended to it, less without; the gem is removed and the main group put back after.
Q.support_delta = function(args)
  local group = build.skillsTab.socketGroupList[args.group]
  local gemData
  for _, gd in pairs(build.data.gems) do if gd.name == args.gem then gemData = gd end end
  local orig = build.mainSocketGroup
  build.mainSocketGroup = args.group
  build.calcsTab:BuildOutput()
  local base = build.calcsTab.mainOutput.CombinedDPS
  table.insert(group.gemList, { level = build.skillsTab:ProcessGemLevel(gemData), quality = 0, count = 1,
    enabled = true, enableGlobal1 = true, enableGlobal2 = true, gemId = gemData.id, nameSpec = gemData.name,
    skillId = gemData.grantedEffectId, gemData = gemData })
  build.calcsTab:BuildOutput()
  local with = build.calcsTab.mainOutput.CombinedDPS
  table.remove(group.gemList)
  build.mainSocketGroup = orig
  build.calcsTab:BuildOutput()
  return with - base
end

-- calc_env_probe {action, group?} -> true | [{main, len}]: a hook on calcs.initEnv. 'start' installs it, recording for
-- every CALCULATOR-mode environment the main socket group and the length of group `group`'s gem list; 'stop' restores
-- PoB's initEnv; 'read' returns the records since the last start.
Q.calc_env_probe = function(args)
  local calcs = build.calcsTab.calcs
  local probe = Probe.probe
  if args.action == 'start' then
    local target = args.group
    probe.seen = {}
    probe.initEnv = probe.initEnv or calcs.initEnv
    calcs.initEnv = function(b, mode, ...)
      if mode == 'CALCULATOR' then
        table.insert(probe.seen, { main = b.mainSocketGroup, len = #b.skillsTab.socketGroupList[target].gemList })
      end
      return probe.initEnv(b, mode, ...)
    end
    return true
  elseif args.action == 'stop' then
    calcs.initEnv = probe.initEnv
    return true
  end
  return probe.seen
end

-- skill_slots {} -> {allowed, groups}: PoB's skill slots (the main environment's SkillSlots sum) and its count of the
-- gem groups no item or passive grants (GlobalGemAssignments.GemGroupCount).
Q.skill_slots = function(args)
  return { allowed = build.calcsTab.mainEnv.modDB:Sum('BASE', nil, 'SkillSlots'), groups = GlobalGemAssignments.GemGroupCount }
end

-- gem_stat_set_distinct {group, nameSpec, a, b} -> boolean: whether the gem named `nameSpec` in group `group` of skill
-- sets `a` and `b` holds two different stat-set tables.
Q.gem_stat_set_distinct = function(args)
  local function gem(set)
    for _, g in ipairs(build.skillsTab.skillSets[set].socketGroupList[args.group].gemList) do
      if g.nameSpec == args.nameSpec then return g end
    end
  end
  return gem(args.a).statSet ~= gem(args.b).statSet
end

-- main_skill {loadout?} -> {name, level, corruption}: with the loadout activated (when given) and the outputs rebuilt,
-- the main skill's granted effect name, its level, and its GemCorruptionLevel sum.
Q.main_skill = function(args)
  if args.loadout then C.set_loadout(args.loadout) end
  C.rebuild()
  local skill = build.calcsTab.mainEnv.player.mainSkill
  return { name = skill.activeEffect.grantedEffect.name, level = skill.activeEffect.level,
    corruption = skill.skillModList:Sum('BASE', skill.skillCfg, 'GemCorruptionLevel') }
end

-- weapon_set_groups {loadout, level, fields} -> {slots[], slotSets[], sets[], using = {one, two},
-- figures = {one, two}}: the loadout (activated, at `level`, auto level off) and its plan groups (those without a
-- `source`, in order): each one's slot ('' none) and its slot's weapon set (0 none); U-11: each one's weapon set by PoB's
-- own label of its set1/set2 (1, 2 or 'both'), and with set 1 ('one') and set 2 ('two') active (the item set's
-- weapon set, `weaponSet` since PoB v0.25.0, as PoB's swap button sets it), the set PoB calculates each one on (its `usingSkillSet`); and
-- `fields` of the main output with each group as the main skill (its first active skill). The weapon set, the groups'
-- sets and the main group are put back.
Q.weapon_set_groups = function(args)
  local l = build:GetLoadoutByName(args.loadout)
  build:SetActiveLoadout(l)
  build.characterLevel = args.level
  build.characterLevelAutoMode = false
  build.configTab:BuildModList()
  local set = build.itemsTab.activeItemSet
  local skillsTab = build.skillsTab
  local prior, priorMain = set.weaponSet, build.mainSocketGroup
  local groups = {}
  for i, g in ipairs(skillsTab.socketGroupList) do
    if not g.source then groups[#groups + 1] = { index = i, g = g, set1 = g.set1, set2 = g.set2, set3 = g.set3 } end
  end
  local rebuild = C.rebuild
  local function label(g)
    local l = skillsTab:GetSocketGroupWeaponSetLabel(g)
    return l == 'Set 1' and 1 or l == 'Set 2' and 2 or 'both'
  end
  local out = { slots = {}, slotSets = {}, sets = {}, using = {}, figures = {} }
  for k, e in ipairs(groups) do
    out.slots[k] = e.g.slot or ''
    out.slotSets[k] = e.g.slot and build.itemsTab.slots[e.g.slot].weaponSet or 0
    out.sets[k] = label(e.g)
  end
  for _, two in ipairs({ false, true }) do
    local key = two and 'two' or 'one'
    set.weaponSet = two and 2 or 1
    build.mainSocketGroup = priorMain
    rebuild()
    local using = {}
    for k, e in ipairs(groups) do using[k] = e.g.usingSkillSet end
    out.using[key] = using
    local figs = {}
    for k, e in ipairs(groups) do
      build.mainSocketGroup = e.index
      e.g.mainActiveSkill = 1
      rebuild()
      local row = {}
      for _, field in ipairs(args.fields) do row[field] = build.calcsTab.mainOutput[field] end
      figs[k] = row
    end
    out.figures[key] = figs
    for _, e in ipairs(groups) do e.g.set1, e.g.set2, e.g.set3 = e.set1, e.set2, e.set3 end
  end
  set.weaponSet = prior
  build.mainSocketGroup = priorMain
  rebuild()
  return out
end

-- weapon_set_slot {loadout, level, moveTo?} -> {slot, slotSet, set, spear, spearDps?, movedDps?}: the loadout
-- (activated, at `level`, auto level off) and its first plan group (no `source`): its slot ('' none), the slot's weapon
-- set (0 none), and (U-11) its weapon set by PoB's own label of its set1/set2 (1, 2 or 'both'); whether a group of an
-- item's granted Spear Throw exists, and that group's TotalDPS as the main skill, also with the plan group moved to slot `moveTo` (then put
-- back). The main group is put back.
Q.weapon_set_slot = function(args)
  local l = build:GetLoadoutByName(args.loadout)
  build:SetActiveLoadout(l)
  build.characterLevel = args.level
  build.characterLevelAutoMode = false
  build.configTab:BuildModList()
  local priorMain = build.mainSocketGroup
  local rebuild = C.rebuild
  rebuild()
  local plan, spear
  for i, g in ipairs(build.skillsTab.socketGroupList) do
    if not g.source and not plan then plan = g end
    if g.source and g.gemList[1] and g.gemList[1].nameSpec == 'Spear Throw' then spear = i end
  end
  local label = build.skillsTab:GetSocketGroupWeaponSetLabel(plan)
  local out = { slot = plan.slot or '', slotSet = plan.slot and build.itemsTab.slots[plan.slot].weaponSet or 0,
    set = label == 'Set 1' and 1 or label == 'Set 2' and 2 or 'both' }
  local function spearDps()
    build.mainSocketGroup = spear
    build.skillsTab.socketGroupList[spear].mainActiveSkill = 1
    rebuild()
    return build.calcsTab.mainOutput.TotalDPS
  end
  out.spear = spear ~= nil
  if spear then
    out.spearDps = spearDps()
    if args.moveTo ~= nil then
      local was = plan.slot
      plan.slot = args.moveTo
      out.movedDps = spearDps()
      plan.slot = was
    end
  end
  build.mainSocketGroup = priorMain
  rebuild()
  return out
end

return M
