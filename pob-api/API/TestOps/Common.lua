-- API/TestOps/Common.lua
-- Helpers shared by TestOps' query modules (D-534, C-72). Test-only: loaded only under POB_API_TEST_ACTIONS=1.
--
--   rebuild()                 wipe PoB's global cache and rebuild the outputs (buildFlag, calcsTab:BuildOutput())
--   build_output()            calcsTab:BuildOutput() alone, as PoB's own refresh runs it
--   set_loadout(name)         activate the loadout named `name` (build:GetLoadoutByName)
--   item(text)                an Item parsed from its text, through API/Util's construct
--   live_gems()               data.gems without legacy gems ({id = gem}): PoB's mark, and PG-129's gems the game took out
--                             at 1.0 (BuildOps.REMOVED_AT_1_0), as the lookups leave them out; live_gems(true): every gem
--   gem_named(name)           the live gem of that name with the lowest id, and its id
--   all_gems()                every live gem with a name and a granted effect, {id, name, gem}, by name then id
--   effects_of(gem)           the gem's granted effect and its additional granted effects, in order
--   unique_named(title)       the first unique of PoB's unique database with that title
--   finite(v)                 v is a number and neither NaN nor infinite
--   finite_numbers(t)         t's string keys whose values are finite numbers ({key = value})
--   sorted_keys(t)            t's keys, sorted
--   one_line(s)               s with each line break (and the space around it) made one space

local Util = require('API.Util')

local M = {}

M.rebuild = function()
  wipeGlobalCache()
  build.buildFlag = true
  build.calcsTab:BuildOutput()
end

M.build_output = function()
  build.calcsTab:BuildOutput()
end

M.set_loadout = function(name)
  build:SetActiveLoadout(build:GetLoadoutByName(name))
end

M.item = function(text)
  return Util.construct('Item', text)
end

M.live_gems = function(all)
  local removed = require('API.BuildOps').REMOVED_AT_1_0
  local out = {}
  for id, g in pairs(data.gems) do
    if all or not (type(g) == 'table' and type(g.grantedEffect) == 'table' and g.grantedEffect.legacy) and not removed[id] then
      out[id] = g
    end
  end
  return out
end

M.gem_named = function(name)
  local gem, gemId
  for id, g in pairs(M.live_gems()) do
    if g.name == name and (not gemId or id < gemId) then gem, gemId = g, id end
  end
  return gem, gemId
end

M.all_gems = function()
  local out = {}
  for id, g in pairs(M.live_gems()) do
    if type(g) == 'table' and type(g.name) == 'string' and g.grantedEffect then
      table.insert(out, { id = id, name = g.name, gem = g })
    end
  end
  table.sort(out, function(a, b) if a.name ~= b.name then return a.name < b.name end return a.id < b.id end)
  return out
end

M.effects_of = function(gem)
  local out = { gem.grantedEffect }
  for _, e in ipairs(gem.additionalGrantedEffects or {}) do table.insert(out, e) end
  return out
end

M.unique_named = function(title)
  for _, item in pairs(main.uniqueDB.list) do
    if item.title == title then return item end
  end
end

M.finite = function(v)
  return type(v) == 'number' and v == v and v ~= math.huge and v ~= -math.huge
end

M.finite_numbers = function(t)
  local out = {}
  for k, v in pairs(t or {}) do
    if type(k) == 'string' and M.finite(v) then out[k] = v end
  end
  return out
end

M.sorted_keys = function(t)
  local out = {}
  for k in pairs(t or {}) do out[#out + 1] = k end
  table.sort(out)
  return out
end

M.one_line = function(s)
  return (tostring(s):gsub('%s*\n%s*', ' '))
end

return M
