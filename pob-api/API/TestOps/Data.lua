-- API/TestOps/Data.lua
-- TestOps' `data` operation (D-534, C-72): PoB's game data: gems and their effects, skills, minions, mods, bases, uniques, essences, the tree's nodes.
-- Test-only: loaded by API/TestOps.lua under POB_API_TEST_ACTIONS=1. Each query is `Q.<name>(args)`; its args and
-- reply are written above it.

local C = require('API.TestOps.Common')

-- PoB's SkillType numbers as names, as the tools read them (API/Util.lua's skill_type_names, the v0.26.0 upgrade's U-2).
local typeNames = nil
local function typeName(t)
  if typeNames == nil then typeNames = require('API.Util').skill_type_names(SkillType) end
  return typeNames[t]
end

local M = {}
local Q = {}
M.queries = Q

-- The lookups' shared rule (lookupGameData.test.ts): a gem's granted effects and the ones PoB makes active skills
-- (not a support, not hideFromSideBar; `pob:Modules/CalcSetup.lua#"if not grantedEffect.support"`[:2356]), and whether PoB applies a support, from PoB's engine:
-- `applied` builds the skill with `calcs.createActiveSkill` and a support list, as CalcSetup does, for the build's
-- player, after PoB's addBestSupport rule (one support per gem family; `pob:Modules/CalcSetup.lua#addBestSupport`[:583-624], a local there, so
-- restated); `raw` skips it. Gems are C.live_gems' (D-384: without the legacy ones).
local GemRules = {}

GemRules.isSupportGem = function(gem)
  return gem.gemType == 'Support' or (type(gem.tags) == 'table' and gem.tags.support == true)
end

GemRules.isActive = function(e)
  return type(e) == 'table' and not e.support and not e.hideFromSideBar
end

GemRules.activeEffects = function(gem)
  local out = {}
  for _, e in ipairs(C.effects_of(gem)) do if GemRules.isActive(e) then table.insert(out, e) end end
  return out
end

-- The first gem of C.all_gems (by name, then id) with that name, and its id.
GemRules.gemNamed = function(name)
  for _, e in ipairs(C.all_gems()) do if e.name == name then return e.gem, e.id end end
end

GemRules.typeNames = function(set)
  local out = {}
  for t, on in pairs(set or {}) do if on then table.insert(out, typeName(t) or tostring(t)) end end
  table.sort(out)
  return out
end

-- How PoB's gem tooltip names a granted effect: its name, else its first stat set's label (`pob:Classes/SkillsTab.lua#"if grantedEffect.name"`[:996-997]);
-- n is its place among the gem's granted effects.
GemRules.effectName = function(e, n)
  if type(e.name) == 'string' and e.name ~= '' then return e.name end
  local ss = e.statSets and e.statSets[1]
  if ss and type(ss.label) == 'string' and ss.label ~= '' then return ss.label end
  return 'Granted effect ' .. n
end

GemRules.addBestSupport = function(s, list)
  local add = true
  for i, o in ipairs(list) do
    if s.grantedEffect == o.grantedEffect then
      add = false
      break
    elseif s.grantedEffect.gemFamily and o.grantedEffect.gemFamily then
      for _, f in ipairs(s.grantedEffect.gemFamily) do
        for _, g in ipairs(o.grantedEffect.gemFamily) do
          if f == g then add = false; list[i] = s; break end
        end
      end
    elseif s.grantedEffect.plusVersionOf == o.grantedEffect.id then
      add = false; list[i] = s
    elseif o.grantedEffect.plusVersionOf == s.grantedEffect.id then
      add = false
    end
  end
  if add then table.insert(list, s) end
end

-- The support effects PoB applies to the active effect e of gem, with the support effects sups socketed in that
-- order: a set keyed by effect.
GemRules.applied = function(e, gem, sups, raw)
  local calcs, player = build.calcsTab.calcs, build.calcsTab.mainEnv.player
  local list = {}
  for _, sup in ipairs(sups) do
    local entry = { grantedEffect = sup, level = 1, quality = 0 }
    if raw then table.insert(list, entry) else GemRules.addBestSupport(entry, list) end
  end
  local active = { grantedEffect = e, gemData = gem, level = 1, quality = 0, statSet = { index = 1 } }
  local skill = calcs.createActiveSkill(active, list, { mode = 'MAIN' }, player)
  local on = {}
  for i = 2, #skill.effectList do on[skill.effectList[i].grantedEffect] = true end
  return on
end

-- PoB applies the support alone to one of the gem's active effects.
GemRules.canAny = function(sup, gem)
  for _, e in ipairs(GemRules.activeEffects(gem)) do if GemRules.applied(e, gem, { sup })[sup] then return true end end
  return false
end

-- A unique's mod lines, by list, as the unique searches read them.
GemRules.UNIQUE_LISTS = { 'enchantModLines', 'runeModLines', 'implicitModLines', 'explicitModLines', 'classRequirementModLines' }

-- A real item of each base, kept between calls (mod_base_lists).
GemRules.baseItems = {}

-- gem_tooltip {name, level, quality} -> PoB's tooltip data for the gem of that name (the lowest id): its description,
-- weapon requirement, stat sets' described lines at that level and quality, quality lines at value x 20, and the
-- per-level level requirement and attribute requirements up to its natural max level.
Q.gem_tooltip = function(args)
  local gem = C.gem_named(args.name)
  local ge = data.skills[gem.grantedEffectId]
  local sets = {}
  for i, ss in ipairs(ge.statSets) do
    local lines = data.describeStats(calcLib.buildSkillInstanceStats({ level = args.level, quality = args.quality }, ge, ss), ss.statDescriptionScope)
    sets[i] = { label = ss.label, lines = lines }
  end
  local quality = {}
  for _, q in ipairs(ge.qualityStats or {}) do
    local ss = ge.statSets[((q[3] or {})[1] or 0) + 1] or ge.statSets[1]
    for _, line in ipairs(data.describeStats({ [q[1]] = q[2] * 20 }, ss.statDescriptionScope, true)) do
      table.insert(quality, line)
    end
  end
  local levels, str, dex, int = {}, {}, {}, {}
  for l = 1, gem.naturalMaxLevel do
    local r = ge.levels[l] and ge.levels[l].levelRequirement or 1
    levels[l] = r
    str[l] = calcLib.getGemStatRequirement(r, gem.reqStr, ge.support)
    dex[l] = calcLib.getGemStatRequirement(r, gem.reqDex, ge.support)
    int[l] = calcLib.getGemStatRequirement(r, gem.reqInt, ge.support)
  end
  return {
    description = ge.description, weapon = gem.weaponRequirements, sets = sets, quality = quality,
    naturalMaxLevel = gem.naturalMaxLevel, reqStr = gem.reqStr, reqDex = gem.reqDex, reqInt = gem.reqInt,
    support = ge.support == true, levels = levels, str = str, dex = dex, int = int,
  }
end

-- first_typed_support {} -> {name, require, exclude, levels, maxLevel}: the first support gem by name (then id) with
-- non-empty requireSkillTypes and excludeSkillTypes: their SkillType names, and its level requirement per gem level.
Q.first_typed_support = function(args)
  local best
  for id, g in pairs(C.live_gems()) do
    local ge = g.grantedEffect
    if ge and ge.support and ge.requireSkillTypes and ge.requireSkillTypes[1] and ge.excludeSkillTypes and ge.excludeSkillTypes[1] then
      if not best or g.name < best.name or (g.name == best.name and id < best.id) then best = { id = id, name = g.name, g = g } end
    end
  end
  local req, exc = {}, {}
  for _, t in ipairs(best.g.grantedEffect.requireSkillTypes) do table.insert(req, typeName(t)) end
  for _, t in ipairs(best.g.grantedEffect.excludeSkillTypes) do table.insert(exc, typeName(t)) end
  local levels = {}
  for l = 1, best.g.naturalMaxLevel do
    local lv = best.g.grantedEffect.levels[l]
    levels[l] = lv and lv.levelRequirement or 1
  end
  return { name = best.name, require = req, exclude = exc, levels = levels, maxLevel = best.g.naturalMaxLevel }
end

-- unique_raw {title} -> the item text (BuildRaw) of the first unique of PoB's unique database with that title.
Q.unique_raw = function(args)
  for _, item in pairs(main.uniqueDB.list) do
    if item.title == args.title then return item:BuildRaw() end
  end
end

-- unique_types {} -> the item types of PoB's uniques, each once, sorted.
Q.unique_types = function(args)
  local seen, out = {}, {}
  for _, item in pairs(main.uniqueDB.list) do
    if item.type and not seen[item.type] then seen[item.type] = true; table.insert(out, item.type) end
  end
  table.sort(out)
  return out
end

-- unique_variant_line {title, variant} -> {index, selected, line, raw, type}: the unique's variant of that name (its
-- index), its selected variant, its first implicit or explicit line of that variant, its text and its type.
Q.unique_variant_line = function(args)
  for _, item in pairs(main.uniqueDB.list) do
    if item.title == args.title then
      local index
      for i, name in ipairs(item.variantList) do if name == args.variant then index = i end end
      for _, key in ipairs({ 'implicitModLines', 'explicitModLines' }) do
        for _, ml in ipairs(item[key]) do
          if ml.variantList and ml.variantList[index] then
            return { index = index, selected = item.variant, line = ml.line, raw = item:BuildRaw(), type = item.type }
          end
        end
      end
    end
  end
end

-- unique_line_variants {title, line} -> {names, selected}: the variants (sorted names) of the unique's explicit line
-- with that text, and whether the line is of its selected variant.
Q.unique_line_variants = function(args)
  for _, item in pairs(main.uniqueDB.list) do
    if item.title == args.title then
      for _, ml in ipairs(item.explicitModLines) do
        if ml.line == args.line then
          local names = {}
          for index in pairs(ml.variantList) do table.insert(names, item.variantList[index]) end
          table.sort(names)
          return { names = names, selected = item:CheckModLineVariant(ml) and true or false }
        end
      end
    end
  end
end

-- unique_variants {title} -> {variants, selected, raw}: the first unique with that title: its variant names, its
-- selected variant's name and its text.
Q.unique_variants = function(args)
  for _, item in pairs(main.uniqueDB.list) do
    if item.title == args.title then
      return { variants = item.variantList, selected = item.variantList[item.variant], raw = item:BuildRaw() }
    end
  end
end

-- uniques_of_type {type} -> [{id, name, base, raw}]: PoB's uniques of that item type, by name, then by id (uniques
-- share a name across bases, such as Grand Spectrum).
Q.uniques_of_type = function(args)
  local out = {}
  for key, item in pairs(main.uniqueDB.list) do
    if item.type == args.type then table.insert(out, { id = key, name = item.title, base = item.baseName, raw = item:BuildRaw() }) end
  end
  table.sort(out, function(a, b) if a.name ~= b.name then return a.name < b.name end return a.id < b.id end)
  return out
end

-- unique_lines_matching {query} -> [{id, name, type, lines}]: every unique's mod lines (enchant, rune, implicit,
-- explicit, class requirement) containing the (lower-case) query, each flattened to one line, by C-37's variant rule:
-- a line of the selected variant counts (PoB 0.24's CheckModLineVariant: also its version and base); another variant's line
-- counts when one of its variants isn't a legacy
-- "Pre x.y" one. Uniques with no such line are left out.
Q.unique_lines_matching = function(args)
  local q = args.query
  local function legacy(name)
    return type(name) == 'string' and (name:find('^Pre %d') ~= nil or name:find('%(Pre %d') ~= nil)
  end
  local out = {}
  for key, item in pairs(main.uniqueDB.list) do
    local lines = {}
    for _, list in ipairs(GemRules.UNIQUE_LISTS) do
      for _, ml in ipairs(item[list] or {}) do
        local line = tostring(ml.line):gsub('%s*\n%s*', ' ')
        if line:lower():find(q, 1, true) then
          local counts = item:CheckModLineVariant(ml) and true or false
          if not counts then
            for index in pairs(ml.variantList or {}) do
              if not legacy(item.variantList and item.variantList[index]) then counts = true end
            end
          end
          if counts then table.insert(lines, line) end
        end
      end
    end
    if #lines > 0 then
      table.insert(out, { id = tostring(key), name = item.title or item.name or tostring(key), type = item.type, lines = lines })
    end
  end
  return out
end

-- gem_level_defaults {needle, level} -> {<gem name> = {has, default}}: each live gem whose lower-case name holds the
-- needle: whether its granted effect has that level, and its default level (its natural max level, else the highest
-- of its levels at or below it, else its lowest).
Q.gem_level_defaults = function(args)
  local out = {}
  for _, g in pairs(C.live_gems()) do
    if g.name:lower():find(args.needle, 1, true) then
      local ge = g.grantedEffect
      local natural = g.naturalMaxLevel or 1
      local default = natural
      if not ge.levels[natural] then
        local levels = {}
        for l in pairs(ge.levels) do table.insert(levels, l) end
        table.sort(levels)
        default = levels[1]
        for _, l in ipairs(levels) do if l <= natural then default = l end end
      end
      out[g.name] = { has = ge.levels[args.level] ~= nil, default = default }
    end
  end
  return out
end

-- gem_stat_set_bases {name, level} -> [[line]]: per stat set of the gem's granted effect (the gem of that name with the
-- lowest id), its base attack damage and crit chance lines at that level, from the effect's level overlaid by the
-- stat set's, in the gem tooltip's wording.
Q.gem_stat_set_bases = function(args)
  local gem = C.gem_named(args.name)
  local ge = gem.grantedEffect
  local level = args.level
  local out = {}
  for i, ss in ipairs(ge.statSets) do
    local merged = {}
    for k, v in pairs(ge.levels[level] or {}) do merged[k] = v end
    for k, v in pairs(ss.levels and ss.levels[level] or {}) do merged[k] = v end
    local lines = {}
    if merged.baseMultiplier then table.insert(lines, string.format('Attack Damage: %g%% of base', merged.baseMultiplier * 100)) end
    if merged.critChance then table.insert(lines, string.format('Critical Hit Chance: %.2f%%', merged.critChance)) end
    out[i] = lines
  end
  return out
end

-- gem_names {} -> [{name, support}]: every live gem with a name and a granted effect, and whether PoB makes it a support
-- (its gemType, else its support tag).
Q.gem_names = function(args)
  local out = {}
  for _, g in pairs(C.live_gems()) do
    if type(g.name) == 'string' and g.grantedEffect then
      table.insert(out, { name = g.name, support = g.gemType == 'Support' or (g.tags and g.tags.support == true) or false })
    end
  end
  return out
end

-- unique_names {} -> [{name, type}]: every obtainable unique of PoB's unique database (its title, else its name, else
-- its key): one whose source is "No longer obtainable" or whose league is Race Events is left out, as PoB's own
-- "Obtainable" filter does (`pob:Classes/ItemDBControl.lua#"local obtainable = not (source =="`) and the lookups do (D-384).
Q.unique_names = function(args)
  local out = {}
  for key, item in pairs(main.uniqueDB.list) do
    if not (item.source == 'No longer obtainable' or item.league == 'Race Events') then
      table.insert(out, { name = item.title or item.name or tostring(key), type = item.type })
    end
  end
  return out
end

-- gem_tiers {needle} -> {<gem name> = [Tier]}: the Tier of each live gem with a granted effect whose lower-case name
-- holds the needle.
Q.gem_tiers = function(args)
  local out = {}
  for _, g in pairs(C.live_gems()) do
    if g.grantedEffect and g.name:lower():find(args.needle, 1, true) then
      out[g.name] = out[g.name] or {}
      table.insert(out[g.name], g.Tier)
    end
  end
  return out
end

-- passive_names {} -> [{name, ascendancy?}]: every node of the build's tree with stat lines and a name.
Q.passive_names = function(args)
  local out = {}
  for _, node in pairs(build.spec.tree.nodes) do
    if type(node) == 'table' and type(node.sd) == 'table' and type(node.name) == 'string' and node.name ~= '' then
      table.insert(out, { name = node.name, ascendancy = node.ascendancyName })
    end
  end
  return out
end

-- mod_names {} -> [{name, table}]: every mod id of data.itemMods, with its table.
Q.mod_names = function(args)
  local out = {}
  for tableName, entries in pairs(data.itemMods) do
    if type(entries) == 'table' then
      for id, entry in pairs(entries) do
        if type(entry) == 'table' then table.insert(out, { name = tostring(id), table = tableName }) end
      end
    end
  end
  return out
end

-- essence_names {} -> [name]: the essences with a hit: one of their mods has text (Item, else Exclusive mods).
Q.essence_names = function(args)
  local out = {}
  for _, essence in pairs(data.essences) do
    local hasText = false
    for _, modId in pairs(essence.mods) do
      if data.itemMods.Item[modId] or data.itemMods.Exclusive[modId] then hasText = true end
    end
    if hasText then table.insert(out, essence.name) end
  end
  return out
end

-- implicit_base_names {} -> [{name, type}]: the bases of PoB's base lists with an implicit line.
Q.implicit_base_names = function(args)
  local out = {}
  for _, list in pairs(data.itemBaseLists) do
    for _, entry in ipairs(list) do
      if type(entry.base.implicit) == 'string' and entry.base.implicit:find('[^\n]') then
        table.insert(out, { name = entry.name, type = entry.base.type })
      end
    end
  end
  return out
end

-- constant_names {} -> [{name, table}]: PoB's game, character and monster constants, with their table.
Q.constant_names = function(args)
  local out = {}
  for tableName, key in pairs({ game = 'gameConstants', character = 'characterConstants', monster = 'monsterConstants' }) do
    for name in pairs(data[key]) do table.insert(out, { name = tostring(name), table = tableName }) end
  end
  return out
end

-- mod_base_lists {table, id} -> {text, lists, byTags, weighed}: PoB's own answer for one mod of data.itemMods[table]:
-- every base of PoB's base lists made into a real item, and whether item:GetModSpawnWeight(mod) > 0. `weighed`: PoB's
-- item crafter weighs the mod at all (the item's own affix table, the corrupted-enchant list, desecrated mods with a
-- desecrated tag). lists[] {name, type, subType, bases, can, energyShield, ward}; byTags counts bases by weight alone.
Q.mod_base_lists = function(args)
  local name = args.table
  local tbl = data.itemMods[name]
  local mod = tbl[args.id]
  local tagged = false
  for _, tag in ipairs(mod.modTags or {}) do
    if tag == 'ulaman_mod' or tag == 'amanamu_mod' or tag == 'kurgal_mod' or tag == 'unveiled_mod' then tagged = true end
  end
  local entries, affixTables = {}, {}
  for listName, list in pairs(data.itemBaseLists) do
    for _, entry in ipairs(list) do
      local item = GemRules.baseItems[entry.name] or C.item('Rarity: Rare\nProbe\n' .. entry.name)
      GemRules.baseItems[entry.name] = item
      affixTables[item.affixes] = true
      table.insert(entries, { list = listName, name = entry.name, item = item })
    end
  end
  local weighed = (affixTables[tbl] or name == 'Corruption' or (name == 'Desecrated' and tagged)) and true or false
  local lists, byName, byTags = {}, {}, 0
  for _, e in ipairs(entries) do
    local l = byName[e.list]
    if not l then
      l = { name = e.list, type = e.item.base.type, subType = e.item.base.subType, bases = {}, can = {}, energyShield = {}, ward = {} }
      byName[e.list] = l
      table.insert(lists, l)
    end
    table.insert(l.bases, e.name)
    local weighted = e.item:GetModSpawnWeight(mod) > 0
    if weighted then byTags = byTags + 1 end
    if weighted and weighed and (not affixTables[tbl] or e.item.affixes == tbl) then table.insert(l.can, e.name) end
    if ((e.item.base.armour or {}).EnergyShield or 0) > 0 then table.insert(l.energyShield, e.name) end
    if ((e.item.base.armour or {}).Ward or 0) > 0 then table.insert(l.ward, e.name) end
  end
  return { text = mod[1], lists = lists, byTags = byTags, weighed = weighed }
end

-- essence_mods {name} -> [{id, types, lines, affix}]: each mod (Item, else Exclusive) the essence of that name grants,
-- with the item types it grants it on, its lines and its affix type.
Q.essence_mods = function(args)
  local essence
  for _, e in pairs(data.essences) do if e.name == args.name then essence = e end end
  local byId, out = {}, {}
  for itemType, modId in pairs(essence.mods) do
    local mod = data.itemMods.Item[modId] or data.itemMods.Exclusive[modId]
    if mod then
      if not byId[modId] then
        byId[modId] = { id = modId, types = {}, lines = {}, affix = mod.type }
        for _, line in ipairs(mod) do table.insert(byId[modId].lines, line) end
        table.insert(out, byId[modId])
      end
      table.insert(byId[modId].types, itemType)
    end
  end
  return out
end

-- gems_named {name} -> [{id, support}]: the live gems of that name with a granted effect, by id, and whether each is a
-- support gem.
Q.gems_named = function(args)
  local out = {}
  for _, e in ipairs(C.all_gems()) do
    if e.name == args.name then table.insert(out, { id = e.id, support = GemRules.isSupportGem(e.gem) }) end
  end
  return out
end

-- gem_ids {} -> [id]: every live gem with a name and a granted effect, by name, then id.
Q.gem_ids = function(args)
  local out = {}
  for _, e in ipairs(C.all_gems()) do table.insert(out, e.id) end
  return out
end

-- nodes_with_line {line} -> [{id, name, asc}]: the build's tree nodes with a stat line equal to `line`.
Q.nodes_with_line = function(args)
  local out = {}
  for id, node in pairs(build.spec.tree.nodes) do
    for _, line in ipairs(node.sd or {}) do
      if line == args.line then
        table.insert(out, { id = id, name = node.name, asc = node.ascendancyName })
      end
    end
  end
  return out
end

-- gemling_quality_lines {} -> {<gem id> = {lines, has, empty}}: per gem, its granted effects' altQualityStats described
-- at value x 20 (each line on one line), whether it has any, and the stats that describe to no line.
Q.gemling_quality_lines = function(args)
  local out = {}
  for _, e in ipairs(C.all_gems()) do
    local lines, has, empty = {}, false, {}
    for _, ge in ipairs(C.effects_of(e.gem)) do
      if type(ge.altQualityStats) == 'table' and #ge.altQualityStats > 0 then has = true end
      if type(ge.statSets) == 'table' then
        for _, q in ipairs(ge.altQualityStats or {}) do
          local ss = ge.statSets[((q[3] or {})[1] or 0) + 1] or ge.statSets[1]
          local described = data.describeStats({ [q[1]] = q[2] * 20 }, ss.statDescriptionScope, true) or {}
          local n = 0
          for _, line in ipairs(described) do if line then n = n + 1; table.insert(lines, C.one_line(line)) end end
          if n == 0 then table.insert(empty, q[1]) end
        end
      end
    end
    out[e.id] = { lines = lines, has = has, empty = empty }
  end
  return out
end

-- meta_usable_by {} -> {metas, oneSupportEach, gems}: the meta gems (a granted effect of type Meta), whether each has
-- exactly one support effect, and per gem {active, types, usable, extra}: an active gem's skill type names and the meta
-- gems whose support effect PoB applies to one of its active effects (" (trigger)" for a trigger), and per additional
-- granted effect with stat sets its skill type names (false for a support).
Q.meta_usable_by = function(args)
  local metas, oneEach = {}, true
  for _, e in ipairs(C.all_gems()) do
    local isMeta, sups = false, {}
    for _, ge in ipairs(C.effects_of(e.gem)) do
      if type(ge.skillTypes) == 'table' and ge.skillTypes[SkillType.Meta] then isMeta = true end
      if ge.support then table.insert(sups, ge) end
    end
    if isMeta then
      if #sups ~= 1 then oneEach = false end
      table.insert(metas, { name = e.name, sup = sups[1] })
    end
  end
  local gems = {}
  for _, e in ipairs(C.all_gems()) do
    local entry = { active = not GemRules.isSupportGem(e.gem), types = {}, usable = {}, extra = {} }
    if entry.active then
      entry.types = GemRules.typeNames(e.gem.grantedEffect.skillTypes)
      for _, m in ipairs(metas) do
        if m.sup and GemRules.canAny(m.sup, e.gem) then table.insert(entry.usable, m.name .. (m.sup.isTrigger and ' (trigger)' or '')) end
      end
    end
    for _, ge in ipairs(e.gem.additionalGrantedEffects or {}) do
      if ge.statSets then table.insert(entry.extra, (not ge.support) and GemRules.typeNames(ge.skillTypes) or false) end
    end
    gems[e.id] = entry
  end
  return { metas = #metas, oneSupportEach = oneEach, gems = gems }
end

-- base_implicit_lines {} -> [{name, type, lines}]: PoB's base lists, each base name once, with its implicit lines,
-- lines[] {line, variants?}: a {variant:n} tag removed and named by the base's variant list.
Q.base_implicit_lines = function(args)
  local out, seen = {}, {}
  for _, list in pairs(data.itemBaseLists) do
    for _, entry in ipairs(list) do
      local b = entry.base
      if not seen[entry.name] and type(b.implicit) == 'string' then
        seen[entry.name] = true
        local lines = {}
        for raw in b.implicit:gmatch('[^\n]+') do
          local n, rest = raw:match('^{variant:(%d+)}(.*)$')
          if n then table.insert(lines, { line = rest, variants = { b.variantList[tonumber(n)] } })
          else table.insert(lines, { line = raw }) end
        end
        table.insert(out, { name = entry.name, type = b.type, lines = lines })
      end
    end
  end
  return out
end

-- support_unlocks {id} -> [{name, after}]: for the active gem of that id, each support X that PoB applies alone to none
-- of the gem's active effects, with each support Y such that, socketed as (Y, X) after the one-support-per-family rule,
-- PoB's createActiveSkill applies both to one active effect (X left out when there is none).
Q.support_unlocks = function(args)
  local gem = data.gems[args.id]
  local effects = GemRules.activeEffects(gem)
  local supports = {}
  for _, e in ipairs(C.all_gems()) do if GemRules.isSupportGem(e.gem) then table.insert(supports, e) end end
  local out = {}
  for _, x in ipairs(supports) do
    local xe = x.gem.grantedEffect
    if not GemRules.canAny(xe, gem) then
      local after = {}
      for _, y in ipairs(supports) do
        local ye = y.gem.grantedEffect
        if y.id ~= x.id then
          for _, e in ipairs(effects) do
            local on = GemRules.applied(e, gem, { ye, xe })
            if on[ye] and on[xe] then table.insert(after, y.name) break end
          end
        end
      end
      if #after > 0 then table.insert(out, { name = x.name, after = after }) end
    end
  end
  return out
end

-- skill_type_names {} -> {shared, renamed}: each SkillType value PoB gives more than one name, by value, as {value,
-- names (sorted), chosen} where chosen is the bridge's name for it (API/Util.lua's skill_type_names); and the names
-- Util.SKILL_TYPES_RENAMED lists, sorted, each with whether PoB's SkillType holds it (the v0.26.0 upgrade's U-2).
Q.skill_type_names = function()
  local Util = require('API.Util')
  local byValue = {}
  for name, value in pairs(SkillType) do
    if type(name) == 'string' then
      byValue[value] = byValue[value] or {}
      table.insert(byValue[value], name)
    end
  end
  local values = {}
  for value, names in pairs(byValue) do
    if #names > 1 then values[#values + 1] = value end
  end
  table.sort(values)
  local shared = {}
  for _, value in ipairs(values) do
    local names = byValue[value]
    table.sort(names)
    shared[#shared + 1] = { value = value, names = names, chosen = typeName(value) }
  end
  local renamed = {}
  for name in pairs(Util.SKILL_TYPES_RENAMED) do renamed[#renamed + 1] = name end
  table.sort(renamed)
  local listed = {}
  for i, name in ipairs(renamed) do listed[i] = { name = name, inPoB = SkillType[name] ~= nil } end
  return { shared = shared, renamed = listed }
end

-- renamed_gems {} -> [{old, new, kind, oldIsGem, newIsGem}]: each gem Util.RENAMED_GEMS (kind 'renamed'),
-- REPLACED_GEMS ('replaced') and REMOVED_GEMS ('removed', no new) list (the v0.26.0 upgrade's U-3 and D-9), sorted by old
-- name, with whether a live gem of the pin (C.all_gems) has the old name and the new one.
Q.renamed_gems = function()
  local Util = require('API.Util')
  local names = {}
  for _, g in ipairs(C.all_gems()) do names[g.name] = true end
  local out = {}
  for kind, list in pairs({ renamed = Util.RENAMED_GEMS, replaced = Util.REPLACED_GEMS }) do
    for old, new in pairs(list) do
      out[#out + 1] = { old = old, new = new, kind = kind, oldIsGem = names[old] == true, newIsGem = names[new] == true }
    end
  end
  for old in pairs(Util.REMOVED_GEMS) do
    out[#out + 1] = { old = old, kind = 'removed', oldIsGem = names[old] == true, newIsGem = false }
  end
  table.sort(out, function(a, b) return a.old < b.old end)
  return out
end

-- removed_gem_marks {} -> [{id, listed, name?, pobLegacy}]: for each gem key on BuildOps.REMOVED_AT_1_0 (PG-129), sorted,
-- whether PoB's own gem data lists it and whether PoB marks it legacy (its granted effect's `legacy`), the bridge's list
-- aside.
Q.removed_gem_marks = function()
  local BuildOps = require('API.BuildOps')
  local gems = C.live_gems(true)
  local out = {}
  for id in pairs(BuildOps.REMOVED_AT_1_0) do
    local g = gems[id]
    out[#out + 1] = { id = id, listed = type(g) == 'table', name = type(g) == 'table' and g.name or nil,
      pobLegacy = type(g) == 'table' and type(g.grantedEffect) == 'table' and g.grantedEffect.legacy == true }
  end
  table.sort(out, function(a, b) return a.id < b.id end)
  return out
end

-- support_unlock_facts {gem, support, enabler, skillType} -> {types, req, adds, enablerAlone, supportAlone, pair}: the
-- gem's skill type names, the support's requireSkillTypes names, whether the enabler adds that skill type, whether PoB
-- applies each alone to the gem, and whether it applies both socketed as (enabler, support) to its granted effect.
Q.support_unlock_facts = function(args)
  local gem = GemRules.gemNamed(args.gem)
  local sup, en = GemRules.gemNamed(args.support).grantedEffect, GemRules.gemNamed(args.enabler).grantedEffect
  local req = {}
  for _, t in ipairs(sup.requireSkillTypes) do table.insert(req, typeName(t)) end
  local adds = false
  for _, t in ipairs(en.addSkillTypes) do if t == SkillType[args.skillType] then adds = true end end
  local on = GemRules.applied(gem.grantedEffect, gem, { en, sup })
  return { types = GemRules.typeNames(gem.grantedEffect.skillTypes), req = req, adds = adds, enablerAlone = GemRules.canAny(en, gem),
    supportAlone = GemRules.canAny(sup, gem), pair = on[en] == true and on[sup] == true }
end

-- support_family_facts {gem, first, second} -> {alone, raw, kept, family}: whether PoB applies the second support alone
-- to the gem; whether it applies both, socketed as (first, second), to one active effect without the family rule (raw)
-- and with it (kept); and whether the two share a gem family.
Q.support_family_facts = function(args)
  local gem = GemRules.gemNamed(args.gem)
  local y, x = GemRules.gemNamed(args.first).grantedEffect, GemRules.gemNamed(args.second).grantedEffect
  local raw, kept = false, false
  for _, e in ipairs(GemRules.activeEffects(gem)) do
    local on = GemRules.applied(e, gem, { y, x }, true)
    if on[y] and on[x] then raw = true end
    local fam = GemRules.applied(e, gem, { y, x })
    if fam[y] and fam[x] then kept = true end
  end
  local fam = false
  for _, f in ipairs(x.gemFamily or {}) do for _, g in ipairs(y.gemFamily or {}) do if f == g then fam = true end end end
  return { alone = GemRules.canAny(x, gem), raw = raw, kept = kept, family = fam }
end

-- support_reach {id} -> {yes, no, total}: the active gems (names, by name then id) PoB applies the support gem of that
-- id to alone, the others, and how many active gems there are.
Q.support_reach = function(args)
  local sup = data.gems[args.id].grantedEffect
  local yes, no, total = {}, {}, 0
  for _, e in ipairs(C.all_gems()) do
    if not GemRules.isSupportGem(e.gem) then
      total = total + 1
      table.insert(GemRules.canAny(sup, e.gem) and yes or no, e.name)
    end
  end
  return { yes = yes, no = no, total = total }
end

-- first_additional_effects {gems} -> [{gem, name, label, line}]: per gem name, its first additional granted effect: its
-- name, its first stat set's label, and that stat set's first described line at the gem's natural max level, quality 0
-- (on one line; '' when none).
Q.first_additional_effects = function(args)
  local out = {}
  for _, gemName in ipairs(args.gems) do
    local gem = GemRules.gemNamed(gemName)
    local e = gem.additionalGrantedEffects[1]
    local ss = e.statSets[1]
    local lines = data.describeStats(calcLib.buildSkillInstanceStats({ level = gem.naturalMaxLevel, quality = 0 }, e, ss), ss.statDescriptionScope) or {}
    table.insert(out, { gem = gemName, name = e.name, label = ss.label, line = lines[1] and C.one_line(lines[1]) or '' })
  end
  return out
end

-- hit_children {} -> {other, hit, gems}: the active additional granted effects counted (other) and those that make hits
-- (an Attack, Damage or Projectile type, or a stat set with the hit flag); per gem, its hit-making children as the gem
-- tooltip lists them: `- <effect name> (triggered|granted)`, then `- <skill> (minion <minion>)` for its active effects'
-- minions' hit-making skills, each once.
Q.hit_children = function(args)
  local function hits(e)
    local t = e.skillTypes or {}
    if t[SkillType.Attack] or t[SkillType.Damage] or t[SkillType.Projectile] then return true end
    for _, ss in ipairs(e.statSets or {}) do if ss.baseFlags and ss.baseFlags.hit then return true end end
    return false
  end
  local other, hit, gems = 0, 0, {}
  for _, g in ipairs(C.all_gems()) do
    local out, seen = {}, {}
    local function add(s) if not seen[s] then seen[s] = true table.insert(out, s) end end
    for i, e in ipairs(g.gem.additionalGrantedEffects or {}) do
      if GemRules.isActive(e) then
        other = other + 1
        if hits(e) then
          hit = hit + 1
          local t = e.skillTypes or {}
          local name = GemRules.effectName(e, i + 1)
          add('- ' .. name .. ' (' .. ((t[SkillType.Triggered] or t[SkillType.InbuiltTrigger]) and 'triggered' or 'granted') .. ')')
        end
      end
    end
    for _, e in ipairs(C.effects_of(g.gem)) do
      if GemRules.isActive(e) then
        for _, m in ipairs(e.minionList or {}) do
          local md = data.minions[m]
          if md then
            for _, sid in ipairs(md.skillList or {}) do
              local s = data.skills[sid]
              if s and hits(s) then add('- ' .. s.name .. ' (minion ' .. md.name .. ')') end
            end
          end
        end
      end
    end
    gems[g.id] = out
  end
  return { other = other, hit = hit, gems = gems }
end

-- minion_skill {name} -> [{id, castBy, commanded, grantedBy, cooldown, types, sets}]: each minion skill of that name
-- (by id): who casts it (gem -> minionList -> minion's skillList), whether a stat set lists is_commandable_skill, the
-- tree's nodes with "Grants Skill: <name>", and its cooldown, skill types and described stat sets at its highest level.
Q.minion_skill = function(args)
  local wanted = args.name
  local out = {}
  local byId = {}
  for _, g in ipairs(C.all_gems()) do
    for _, e in ipairs(GemRules.activeEffects(g.gem)) do
      for _, m in ipairs(e.minionList or {}) do
        local md = data.minions[m]
        for _, sid in ipairs(md and md.skillList or {}) do
          local s = data.skills[sid]
          if s and s.name == wanted then
            byId[sid] = byId[sid] or { id = sid, castBy = {} }
            local line = 'Cast by: ' .. md.name .. ' (summoned by ' .. g.name .. ')'
            local seen = false
            for _, l in ipairs(byId[sid].castBy) do if l == line then seen = true end end
            if not seen then table.insert(byId[sid].castBy, line) end
          end
        end
      end
    end
  end
  for sid, entry in pairs(byId) do
    local s = data.skills[sid]
    local commanded = false
    for _, ss in ipairs(s.statSets) do
      for _, st in ipairs(ss.stats or {}) do if st == 'is_commandable_skill' then commanded = true end end
    end
    local nodes = {}
    for id, node in pairs(build.spec.tree.nodes) do
      for _, l in ipairs(node.sd or {}) do
        if l == 'Grants Skill: ' .. wanted then table.insert(nodes, { id = id, line = 'Granted by: ' .. node.name .. ' (' .. (node.ascendancyName and (node.ascendancyName .. ', ') or '') .. 'node ' .. id .. ')' }) end
      end
    end
    table.sort(nodes, function(a, b) return a.id < b.id end)
    local granted = {}
    for i, n in ipairs(nodes) do granted[i] = n.line end
    local top = 0
    for l in pairs(s.levels) do if type(l) == 'number' and l > top then top = l end end
    local sets = {}
    for i, ss in ipairs(s.statSets) do
      local lines = {}
      for _, l in ipairs(data.describeStats(calcLib.buildSkillInstanceStats({ level = top, quality = 0 }, s, ss), ss.statDescriptionScope) or {}) do
        table.insert(lines, '  - ' .. C.one_line(l))
      end
      sets[i] = { header = 'Stat set ' .. i .. ': ' .. ((type(ss.label) == 'string' and ss.label ~= '') and ss.label or s.name), lines = lines }
    end
    table.sort(entry.castBy)
    table.insert(out, {
      id = sid, castBy = entry.castBy, commanded = commanded, grantedBy = granted,
      cooldown = s.levels[top].cooldown, types = GemRules.typeNames(s.skillTypes), sets = sets,
    })
  end
  table.sort(out, function(a, b) return a.id < b.id end)
  return out
end

-- stat_set_lines_hold {checks} -> [boolean]: per check {id, gem, effect?, index, label, line}, whether the gem of that id
-- is named `gem`, its granted effect (or its additional one named `effect`, by the tooltip's naming) has stat set
-- `index` labelled `label` (else the effect's name, else "Stat set <index>"), and that stat set's described lines at
-- the gem's default level, quality 0, hold `line` (on one line). Since PoB v0.26.0 a support's attack and spell versions
-- of a skill share a name (`pob:Modules/Data.lua#"support_context_(%a+)"`), so each effect of that name is tried.
Q.stat_set_lines_hold = function(args)
  local function defaultLevel(gem)
    local ge, natural = gem.grantedEffect, tonumber(gem.naturalMaxLevel) or 1
    if ge.levels[natural] then return natural end
    local best
    for l in pairs(ge.levels) do if type(l) == 'number' and l <= natural and (not best or l > best) then best = l end end
    if best then return best end
    for l in pairs(ge.levels) do if type(l) == 'number' and (not best or l < best) then best = l end end
    return best
  end
  local out = {}
  for i, c in ipairs(args.checks) do
    local gem = data.gems[c.id]
    local effects = {}
    if c.effect == nil then effects = { gem.grantedEffect } else
      for j, e in ipairs(gem.additionalGrantedEffects or {}) do
        local name = GemRules.effectName(e, j + 1)
        if name == c.effect then table.insert(effects, e) end
      end
    end
    local ok = false
    for _, effect in ipairs(effects) do
      local ss = effect and effect.statSets and effect.statSets[c.index]
      if ss and gem.name == c.gem then
        local label = (type(ss.label) == 'string' and ss.label ~= '') and ss.label or ((effect.name ~= '' and effect.name) or ('Stat set ' .. c.index))
        if label == c.label then
          local stats = calcLib.buildSkillInstanceStats({ level = defaultLevel(gem), quality = 0 }, effect, ss)
          for _, line in ipairs(data.describeStats(stats, ss.statDescriptionScope) or {}) do
            if C.one_line(line) == c.line then ok = true end
          end
        end
      end
    end
    out[i] = ok
  end
  return out
end

-- life_tiers {itemType} -> [{id, level, line}]: PoB's own tiers of the "+(a-b) to maximum Life" prefix (the
-- IncreasedLife group of the Item mods) on the first base of that item type (base lists by name): a real item of the
-- base, every mod of the family it gives a non-zero spawn weight, the highest item level first.
Q.life_tiers = function(args)
  local base
  local names = {}
  for n in pairs(data.itemBaseLists) do names[#names + 1] = n end
  table.sort(names)
  for _, name in ipairs(names) do
    for _, e in ipairs(data.itemBaseLists[name]) do
      if not base and e.base.type == args.itemType then base = e end
    end
  end
  local item = C.item('Rarity: RARE\nTier Test\n' .. base.name)
  local out = {}
  for id, mod in pairs(data.itemMods.Item) do
    if mod.group == 'IncreasedLife' and mod.type == 'Prefix' and type(mod[1]) == 'string'
      and mod[1]:match('^%+%(%d+%-%d+%) to maximum Life$') and item:GetModSpawnWeight(mod) > 0 then
      out[#out + 1] = { id = id, level = mod.level, line = mod[1] }
    end
  end
  table.sort(out, function(a, b) return a.level > b.level end)
  return out
end

local Stats = {}

-- Every gem with a name and a granted effect (legacy ones too), by name: its lowest id and the gem ({name = {id, gem}}).
Stats.lowest_by_name = function()
  local byName = {}
  for id, gem in pairs(data.gems) do
    if type(gem) == 'table' and type(gem.name) == 'string' and gem.grantedEffect then
      if not byName[gem.name] or id < byName[gem.name].id then byName[gem.name] = { id = id, gem = gem } end
    end
  end
  return byName
end

-- A stat set's label as the coverage check names it: its label, else the effect's name, else "Stat set <i>".
Stats.label_of = function(ge, ss, i)
  if type(ss.label) == 'string' and ss.label ~= '' then return ss.label end
  return (ge.name ~= '' and ge.name) or ('Stat set ' .. i)
end

-- support_gem_effects {name} -> {found, nonSupportEffects}: the first gem (pairs order) of that name whose granted effect
-- is a support, and how many of its granted effects aren't supports.
Q.support_gem_effects = function(args)
  local gems = (build.data and build.data.gems) or data.gems
  for _, gemData in pairs(gems) do
    if gemData.name == args.name and gemData.grantedEffect and gemData.grantedEffect.support then
      local n = 0
      for _, ge in ipairs(gemData.grantedEffectList or {}) do if not ge.support then n = n + 1 end end
      return { found = true, nonSupportEffects = n }
    end
  end
  return { found = false, nonSupportEffects = 0 }
end

-- minion_skill_names {minionId} -> [name]: the game data's skill list of a minion type, in data order (skills it has).
Q.minion_skill_names = function(args)
  local out = {}
  for _, id in ipairs(data.minions[args.minionId].skillList) do
    if data.skills[id] then out[#out + 1] = data.skills[id].name end
  end
  return out
end

-- skill_stat_set_count {id} -> n: how many stat sets data.skills[id] has.
Q.skill_stat_set_count = function(args)
  return #data.skills[args.id].statSets
end

-- gem_levels {name} -> {support, maxLevel, levels[], costs[]}: the first gem (pairs order) of that name with a granted
-- effect: per level 1..naturalMaxLevel its cost table, spirit reservation, cooldown, stored uses and multipliers; and
-- PoB's data.costs ({resource, text, divisor}).
Q.gem_levels = function(args)
  local gem
  for _, g in pairs(data.gems) do
    if g.name == args.name and g.grantedEffect and (not gem) then gem = g end
  end
  local ge = gem.grantedEffect
  local levels = {}
  for l = 1, gem.naturalMaxLevel do
    local lv = ge.levels[l] or {}
    local cost
    if type(lv.cost) == 'table' then
      cost = {}
      for k, v in pairs(lv.cost) do cost[k] = v end
    end
    levels[l] = { cost = cost, spirit = lv.spiritReservationFlat, cooldown = lv.cooldown, storedUses = lv.storedUses,
      manaMultiplier = lv.manaMultiplier, reservationMultiplier = lv.reservationMultiplier }
  end
  local costs = {}
  for _, c in ipairs(data.costs) do
    table.insert(costs, { resource = c.Resource, text = c.ResourceString, divisor = c.Divisor })
  end
  return { support = ge.support == true, maxLevel = gem.naturalMaxLevel, levels = levels, costs = costs }
end

-- item_bases_of_type {type} -> [{name, type, level, str, dex, int, implicit, armour}]: data.itemBases of that type (each
-- definition, under its id since PoB 0.25, by its display name), hidden ones left out.
Q.item_bases_of_type = function(args)
  local out = {}
  for _, base in pairs(data.itemBases) do
    if base.type == args.type and not base.hidden then
      local req = base.req or {}
      table.insert(out, { name = base.name, type = base.type, level = req.level or 0, str = req.str, dex = req.dex, int = req.int,
        implicit = base.implicit, armour = base.armour })
    end
  end
  return out
end

-- base_list_types {} -> [type]: the item types of data.itemBaseLists' bases, sorted.
Q.base_list_types = function()
  local seen, out = {}, {}
  for _, list in pairs(data.itemBaseLists) do
    for _, entry in ipairs(list) do
      if not seen[entry.base.type] then seen[entry.base.type] = true table.insert(out, entry.base.type) end
    end
  end
  table.sort(out)
  return out
end

-- base_list_sockets {} -> [{name, type, socketLimit, hands}]: each base of data.itemBaseLists once, its socket limit and
-- hands (2 twohand, 1 onehand, else absent) from its tags.
Q.base_list_sockets = function()
  local out, seen = {}, {}
  for _, list in pairs(data.itemBaseLists) do
    for _, entry in ipairs(list) do
      local base = entry.base
      if not seen[entry.name] then
        seen[entry.name] = true
        local tags = base.tags or {}
        table.insert(out, { name = entry.name, type = base.type, socketLimit = base.socketLimit,
          hands = tags.twohand and 2 or (tags.onehand and 1 or nil) })
      end
    end
  end
  return out
end

-- config_option {key} -> {label, type, list?}: the first option of Modules/ConfigOptions with that var; its list as
-- {val (a string), label}. Nil when there is none.
Q.config_option = function(args)
  for _, o in ipairs(LoadModule('Modules/ConfigOptions')) do
    if o.var == args.key then
      local list
      if o.list then
        list = {}
        for _, item in ipairs(o.list) do table.insert(list, { val = tostring(item.val), label = item.label }) end
      end
      return { label = o.label, type = o.type, list = list }
    end
  end
end

-- config_option_fields {key, fields} -> {field = value}: the named fields of the first option with that var, as PoB
-- holds them. Nil when there is none.
Q.config_option_fields = function(args)
  for _, o in ipairs(LoadModule('Modules/ConfigOptions')) do
    if o.var == args.key then
      local out = {}
      for _, field in ipairs(args.fields) do out[field] = o[field] end
      return out
    end
  end
end

-- config_option_labels {} -> [{key, label?}]: each option var of Modules/ConfigOptions once, in order, with its label
-- when that is a string.
Q.config_option_labels = function()
  local out, seen = {}, {}
  for _, o in ipairs(LoadModule('Modules/ConfigOptions')) do
    if o.var and not seen[o.var] then
      seen[o.var] = true
      table.insert(out, { key = o.var, label = type(o.label) == 'string' and o.label or nil })
    end
  end
  return out
end

-- game_constant {name} -> data.gameConstants[name].
Q.game_constant = function(args)
  return data.gameConstants[args.name]
end

-- constants_matching {needle} -> [{table, name, value}]: the game, character and monster constants whose name holds
-- `needle` (case ignored).
Q.constants_matching = function(args)
  local out = {}
  for tableName, key in pairs({ game = 'gameConstants', character = 'characterConstants', monster = 'monsterConstants' }) do
    for name, v in pairs(data[key]) do
      if tostring(name):lower():find(args.needle, 1, true) then table.insert(out, { table = tableName, name = tostring(name), value = v }) end
    end
  end
  return out
end

-- parse_mods {lines} -> [{hasList, n, extra, names}]: modLib.parseMod of each line: whether it gave a list, its length
-- (-1 for none), the unparsed remainder, and every mod name in it (nested `value.mod`s too).
Q.parse_mods = function(args)
  local out = {}
  local function names(list, acc)
    for _, mod in ipairs(list) do
      if type(mod.name) == 'string' then table.insert(acc, mod.name) end
      if type(mod.value) == 'table' and type(mod.value.mod) == 'table' then names({ mod.value.mod }, acc) end
    end
    return acc
  end
  for i, line in ipairs(args.lines) do
    local list, extra = modLib.parseMod(line)
    out[i] = { hasList = list ~= nil, n = list and #list or -1, extra = extra, names = list and names(list, {}) or {} }
  end
  return out
end

-- unique_lines_applied {} -> [{name, raw, applied[]}]: every unique of the database (by name), its BuildRaw() text, and
-- per selected-variant line of its enchant, rune, implicit and explicit lines (an Item built from that text) what
-- BuildModList applies: 'dropped' (a remainder), 'applied' (mods) or 'nothing'.
Q.unique_lines_applied = function()
  local construct = require('API.Util').construct
  local out = {}
  for key, u in pairs(main.uniqueDB.list) do
    local raw = u:BuildRaw()
    local item = construct('Item', raw)
    local applied = {}
    for _, list in ipairs({ 'enchantModLines', 'runeModLines', 'implicitModLines', 'explicitModLines' }) do
      for _, ml in ipairs(item[list] or {}) do
        if item:CheckModLineVariant(ml) then
          table.insert(applied, ml.extra and 'dropped' or (#ml.modList > 0 and 'applied' or 'nothing'))
        end
      end
    end
    table.insert(out, { name = tostring(u.title or key), raw = raw, applied = applied })
  end
  table.sort(out, function(a, b) return a.name < b.name end)
  return out
end

-- gem_red_lines {name} -> {red[], all, level, quality}: PoB's red-tooltip rule for the lowest-id gem of that name with a
-- granted effect, at its first build instance's level and quality (else its natural max level, quality 0): per stat
-- set of each effect, the described lines whose stat neither the stat set's statMap nor data.skillStatMap has
-- ("Gem <name> / <label> | <line>"), and how many lines were described.
Q.gem_red_lines = function(args)
  local gem, gemId
  for id, g in pairs(data.gems) do
    if g.name == args.name and g.grantedEffect and (not gemId or id < gemId) then gem, gemId = g, id end
  end
  local level, quality, found = gem.naturalMaxLevel, 0, false
  for _, group in ipairs(build.skillsTab.socketGroupList) do
    for _, inst in ipairs(group.gemList) do
      if not found and inst.gemData and inst.gemData.name == gem.name then
        level, quality, found = inst.level, inst.quality or 0, true
      end
    end
  end
  local effects = { gem.grantedEffect }
  for _, e in ipairs(gem.additionalGrantedEffects or {}) do table.insert(effects, e) end
  local red, all = {}, 0
  for _, ge in ipairs(effects) do
    for i, ss in ipairs(ge.statSets or {}) do
      local label = (ss.label and ss.label ~= '') and ss.label or ge.name
      local lines, lineMap = data.describeStats(calcLib.buildSkillInstanceStats({ level = level, quality = quality }, ge, ss), ss.statDescriptionScope)
      for _, line in ipairs(lines) do
        all = all + 1
        local stat = lineMap[line]
        if not (stat and ((ss.statMap and ss.statMap[stat]) or build.data.skillStatMap[stat])) then
          table.insert(red, 'Gem ' .. gem.name .. ' / ' .. label .. ' | ' .. line:gsub('%s*\n%s*', ' '))
        end
      end
    end
  end
  return { red = red, all = all, level = level, quality = quality }
end

-- coverage_classify {mods, names, templates} -> the check_coverage classifier's verdict (API/Coverage.classify) on the
-- mods, with a reader over the given scanned names and concatenation templates.
Q.coverage_classify = function(args)
  local Cov = require('API.Coverage')
  return Cov.classify(args.mods, nil, Cov.reader(args.names, args.templates))
end

-- gem_catalogue {} -> [{name, support, meta, energy, additional, effects}]: every gem name (its lowest id with a granted
-- effect), by name: a support, any effect Meta, any effect Meta and GeneratesEnergy, an additional granted effect, and
-- its granted effects' ids (U-9: the test reads which meta gems' Energy PoB models by them).
Q.gem_catalogue = function()
  local out = {}
  for name, rec in pairs(Stats.lowest_by_name()) do
    local gem = rec.gem
    local effects = { gem.grantedEffect }
    for _, e in ipairs(gem.additionalGrantedEffects or {}) do table.insert(effects, e) end
    local meta, energy, ids = false, false, {}
    for _, e in ipairs(effects) do
      local t = e.skillTypes or {}
      table.insert(ids, tostring(e.id))
      if t[SkillType.Meta] then meta = true end
      if t[SkillType.Meta] and t[SkillType.GeneratesEnergy] then energy = true end
    end
    table.insert(out, { name = name, support = gem.grantedEffect.support == true, meta = meta, energy = energy,
      additional = gem.additionalGrantedEffectId1 ~= nil, effects = ids })
  end
  table.sort(out, function(a, b) return a.name < b.name end)
  return out
end

-- skill_data_names {} -> {tags[], limits[], skills[]}: every string a mod tag of the loaded skill data names (any tag
-- field but `type`), every minion and spectre limit, and every skill name without whitespace, each sorted.
Q.skill_data_names = function()
  local names, limits, skills = {}, {}, {}
  local function tags(mod)
    if type(mod) ~= 'table' then return end
    for _, tag in ipairs(mod) do
      if type(tag) == 'table' then
        for k, v in pairs(tag) do
          if k ~= 'type' and type(v) == 'string' then names[v] = true end
          if k ~= 'type' and type(v) == 'table' then
            for _, s in ipairs(v) do if type(s) == 'string' then names[s] = true end end
          end
        end
      end
    end
    if type(mod.value) == 'table' and type(mod.value.mod) == 'table' then tags(mod.value.mod) end
  end
  local function list(l) for _, mod in ipairs(type(l) == 'table' and l or {}) do tags(mod) end end
  for _, skill in pairs(data.skills) do
    list(skill.baseMods)
    for _, ss in ipairs(skill.statSets or {}) do
      for _, entry in pairs(ss.statMap or {}) do list(entry) end
      list(ss.baseMods)
    end
    if type(skill.name) == 'string' and skill.name ~= '' then skills[(skill.name:gsub('%s+', ''))] = true end
  end
  for _, entry in pairs(build.data.skillStatMap) do list(entry) end
  for _, set in ipairs({ data.minions or {}, data.spectres or {} }) do
    for _, m in pairs(set) do if type(m) == 'table' and type(m.limit) == 'string' then limits[m.limit] = true end end
  end
  local function keys(t) local o = {} for k in pairs(t) do table.insert(o, k) end table.sort(o) return o end
  return { tags = keys(names), limits = keys(limits), skills = keys(skills) }
end

-- stat_map_mods {stat} -> [name]: the mod names data.skillStatMap and every skill stat set's statMap give the stat.
Q.stat_map_mods = function(args)
  local out = {}
  for _, mod in ipairs(build.data.skillStatMap[args.stat] or {}) do table.insert(out, mod.name) end
  for _, skill in pairs(data.skills) do
    for _, ss in ipairs(skill.statSets or {}) do
      for _, mod in ipairs((ss.statMap or {})[args.stat] or {}) do table.insert(out, mod.name) end
    end
  end
  return out
end

-- gem_mapped_lines {gems} -> [{source, line, names}]: for each {name, level, quality} (the lowest-id gem of the name),
-- every described line of each effect's stat sets whose stat a stat map maps, with the mod names the map yields.
Q.gem_mapped_lines = function(args)
  local byName = Stats.lowest_by_name()
  local function names(list, acc)
    for _, mod in ipairs(list) do
      if type(mod) == 'table' then
        if type(mod.name) == 'string' then table.insert(acc, mod.name) end
        if type(mod.value) == 'table' and type(mod.value.mod) == 'table' then names({ mod.value.mod }, acc) end
      end
    end
    return acc
  end
  local out = {}
  for _, w in ipairs(args.gems) do
    local gem = byName[w.name].gem
    for _, ge in ipairs(C.effects_of(gem)) do
      for i, ss in ipairs(ge.statSets or {}) do
        local lines, lineMap = data.describeStats(calcLib.buildSkillInstanceStats({ level = w.level, quality = w.quality }, ge, ss), ss.statDescriptionScope)
        for _, line in ipairs(lines) do
          local stat = lineMap[line]
          local entry = stat and ((ss.statMap and ss.statMap[stat]) or build.data.skillStatMap[stat])
          if entry then
            table.insert(out, { source = 'Gem ' .. gem.name .. ' / ' .. Stats.label_of(ge, ss, i),
              line = (line:gsub('%s*\n%s*', ' ')), names = names(entry, {}) })
          end
        end
      end
    end
  end
  return out
end

-- gem_unmapped_stats {gems} -> ["<gem>|<stat>"]: for each {name, level, quality}, the non-zero stats (not display_ or
-- quality_display_) no stat map maps whose removal leaves the described lines unchanged, sorted.
Q.gem_unmapped_stats = function(args)
  local byName = Stats.lowest_by_name()
  local function same(a, b)
    if #a ~= #b then return false end
    for i = 1, #a do if a[i] ~= b[i] then return false end end
    return true
  end
  local out, seen = {}, {}
  for _, w in ipairs(args.gems) do
    local gem = byName[w.name].gem
    for _, ge in ipairs(C.effects_of(gem)) do
      for _, ss in ipairs(ge.statSets or {}) do
        local stats = calcLib.buildSkillInstanceStats({ level = w.level, quality = w.quality }, ge, ss)
        local full = data.describeStats(stats, ss.statDescriptionScope)
        for stat, v in pairs(stats) do
          if type(v) == 'number' and v ~= 0 and not ((ss.statMap and ss.statMap[stat]) or build.data.skillStatMap[stat])
              and not stat:find('^display_') and not stat:find('^quality_display_') then
            local without = {}
            for k, x in pairs(stats) do if k ~= stat then without[k] = x end end
            local key = gem.name .. '|' .. stat
            if not seen[key] and same(full, data.describeStats(without, ss.statDescriptionScope)) then
              seen[key] = true
              table.insert(out, key)
            end
          end
        end
      end
    end
  end
  table.sort(out)
  return out
end

-- The first gem of `name` with a granted effect and the lowest `id` field, as the coverage tests pick it.
Stats.gem_by_id_field = function(name)
  local gem
  for id, g in pairs(data.gems) do
    if type(g) == 'table' and g.name == name and g.grantedEffect and (not gem or id < gem.id) then gem = g end
  end
  return gem
end

-- additional_active_effects {names} -> ["<gem>|<name>|<id>|global|-"]: each named gem's additional granted effects
-- (additionalGrantedEffectId<i>) that are skills, not supports and not hidden from the sidebar, sorted.
Q.additional_active_effects = function(args)
  local out = {}
  for _, name in ipairs(args.names) do
    local gem = Stats.gem_by_id_field(name)
    local i = 1
    while gem['additionalGrantedEffectId' .. i] do
      local id = gem['additionalGrantedEffectId' .. i]
      local e = data.skills[id]
      if e and not e.support and not e.hideFromSideBar then
        table.insert(out, name .. '|' .. ((e.name ~= '' and e.name) or id) .. '|' .. id .. '|' .. (e.hasGlobalEffect and 'global' or '-'))
      end
      i = i + 1
    end
  end
  table.sort(out)
  return out
end

-- undefined_granted_skills {names} -> ["<gem>|<id>"]: each named gem's additional granted effect ids that data.skills
-- lacks, sorted.
Q.undefined_granted_skills = function(args)
  local out = {}
  for _, name in ipairs(args.names) do
    local gem = Stats.gem_by_id_field(name)
    local i = 1
    while gem['additionalGrantedEffectId' .. i] do
      local id = gem['additionalGrantedEffectId' .. i]
      if not data.skills[id] then table.insert(out, name .. '|' .. id) end
      i = i + 1
    end
  end
  table.sort(out)
  return out
end

-- base {name} -> {type, subType, implicit, variantList, tags, req, socketLimit, armour, weapon} | nil: a base as PoB's
-- build data holds it (its name's default, build.data.getItemBase(name)).
Q.base = function(args)
  local b = build.data.getItemBase(args.name)
  if not b then return nil end
  return {
    type = b.type, subType = b.subType, implicit = b.implicit, variantList = b.variantList, tags = b.tags,
    req = b.req, socketLimit = b.socketLimit, armour = b.armour, weapon = b.weapon,
  }
end

-- constant_text {table, name} -> text: a constant of the build's data (else PoB's data), table 'gameConstants' or
-- 'characterConstants', written with '%.14g'.
Q.constant_text = function(args)
  local d = (build and build.data) or data
  return string.format('%.14g', d[args.table][args.name])
end

-- parsed_mod_tags {line} -> {names[], tags[]}: modLib.parseMod's mods for the line: each mod's name, and each of its
-- tags with a `var`, as '<type>:<var>' (in order; the line must parse).
Q.parsed_mod_tags = function(args)
  local out = { names = {}, tags = {} }
  for _, mod in ipairs(modLib.parseMod(args.line)) do
    table.insert(out.names, mod.name)
    for _, tag in ipairs(mod) do
      if type(tag) == 'table' and tag.var then table.insert(out.tags, tag.type .. ':' .. tag.var) end
    end
  end
  return out
end

-- skill_condition_tags {skill} -> [var]: the Condition tags' vars (each once, sorted) of data.skills[skill]'s mods: its
-- base mods, and each stat set's base mods and stat map.
Q.skill_condition_tags = function(args)
  local tags, seen = {}, {}
  local skill = data.skills[args.skill]
  local function fromList(l)
    for _, mod in ipairs(type(l) == 'table' and l or {}) do
      for _, tag in ipairs(mod) do
        if type(tag) == 'table' and tag.type == 'Condition' and tag.var and not seen[tag.var] then
          seen[tag.var] = true
          table.insert(tags, tag.var)
        end
      end
    end
  end
  fromList(skill.baseMods)
  for _, ss in ipairs(skill.statSets or {}) do
    fromList(ss.baseMods)
    for _, entry in pairs(ss.statMap or {}) do fromList(entry) end
  end
  table.sort(tags)
  return tags
end

local Flags = { mods = {} }

-- gem_first_named {name} -> {tier, persistent} or nothing: the first gem of data.gems (in pairs order) with that name,
-- its Tier and whether its tags say persistent
Q.gem_first_named = function(args)
  for _, g in pairs(data.gems) do
    if g.name == args.name then return { tier = g.Tier, persistent = g.tags ~= nil and g.tags.persistent == true } end
  end
end

-- base_requirements {name} -> req: data.getItemBase(name).req (level, str, dex, int as the name's default base gives them)
Q.base_requirements = function(args)
  return data.getItemBase(args.name).req
end

-- emotion_names {} -> [name]: the names of data.emotions' entries that aren't radius jewels (pairs order)
Q.emotion_names = function(args)
  local out = {}
  for _, e in pairs(data.emotions) do if not e.radiusJewel then out[#out + 1] = e.name end end
  return out
end

-- misc_scalars {} -> {key = value}: data.misc's scalar entries, NaN and infinities as strings
Q.misc_scalars = function(args)
  local t = {}
  for k, v in pairs(data.misc) do
    if type(v) == 'number' and (v ~= v or v == math.huge or v == -math.huge) then t[k] = tostring(v)
    elseif type(v) ~= 'table' and type(v) ~= 'function' then t[k] = v end
  end
  return t
end

-- stat_set_flag {skill, label, flag, action} -> n, or true: 'add' puts a test FLAG mod `flag` (one per flag name,
-- made once) on the base mods of data.skills[skill]'s stat sets labelled `label`, returning how many; 'remove' takes
-- it off them again
Q.stat_set_flag = function(args)
  Flags.mods[args.flag] = Flags.mods[args.flag] or modLib.createMod(args.flag, 'FLAG', true, 'Test')
  local mod = Flags.mods[args.flag]
  local n = 0
  for _, set in ipairs(data.skills[args.skill].statSets) do
    if set.label == args.label then
      if args.action == 'add' then
        set.baseMods = set.baseMods or {}
        table.insert(set.baseMods, mod)
        n = n + 1
      elseif args.action == 'remove' then
        for i = #set.baseMods, 1, -1 do
          if set.baseMods[i] == mod then table.remove(set.baseMods, i) end
        end
      else
        error('stat_set_flag: action is add or remove')
      end
    end
  end
  if args.action == 'add' then return n end
  return true
end

return M
