-- API/Util.lua (PoE2)
-- Version-portable helpers over PoB internals.
--
-- construct(className, ...): build a PoB class instance across PoB's two constructor styles.
--   * Old style (v0.23.1 and before): `new(className, ...)` forwards constructor args to the class
--     constructor, e.g. `new('Item', raw)`.
--   * New style (from v0.24.0; the pin is v0.25.0): `new(className)` takes no constructor args, and the constructor
--     is a method named after the class: `new('Item'):Item(raw)`.
-- The style is detected from `new` itself (spike S-2): the old `new` is vararg, the new one isn't.
--
-- RENAMED_STATS, renamed_stat(name, ignoreCase), renamed_stat_message(old, new): the sort stats PoB renamed, for the
-- callers that take a stat id (Trade.lua's weights and report stats, NodePower.lua's stats).
--
-- SKILL_TYPES_RENAMED, skill_type_names(skillType): PoB's SkillType numbers as names, one name per number on every run
-- (the v0.26.0 upgrade's U-2), for every reader of a skill's types (Compile.lua, Lookup.lua, TestOps, the data export).

local M = {}

local NEW_STYLE = nil

local function is_new_style()
  if NEW_STYLE == nil then
    if type(new) ~= 'function' then
      error('construct: PoB global new() is not available (HeadlessWrapper not booted)')
    end
    NEW_STYLE = not debug.getinfo(new, 'u').isvararg
  end
  return NEW_STYLE
end

function M.construct(className, ...)
  if is_new_style() then
    local object = new(className)
    object[className](object, ...)
    return object
  end
  return new(className, ...)
end

-- The sort stats PoB v0.25.0 renamed with its leech rewrite (`pob:Modules/Data.lua#"stat="LifeLeechRateTotal""`): the
-- old id named a figure that is gone, so a caller's old id is refused with its new one, never taken as an alias. The
-- minion forms are PoB's copies of the same entries, `Minion` before the id.
M.RENAMED_STATS = {
  LifeLeechRate = 'LifeLeechRateTotal',
  ManaLeechRate = 'ManaLeechRateTotal',
  EnergyShieldLeechRate = 'EnergyShieldLeechRateTotal',
  MinionLifeLeechRate = 'MinionLifeLeechRateTotal',
  MinionManaLeechRate = 'MinionManaLeechRateTotal',
  MinionEnergyShieldLeechRate = 'MinionEnergyShieldLeechRateTotal',
}

-- renamed_stat(name, ignoreCase): the old id `name` names and its new one, or nil when `name` isn't a renamed id.
function M.renamed_stat(name, ignoreCase)
  if type(name) ~= 'string' then return nil end
  if M.RENAMED_STATS[name] then return name, M.RENAMED_STATS[name] end
  if ignoreCase then
    local wanted = name:lower()
    for old, newId in pairs(M.RENAMED_STATS) do
      if old:lower() == wanted then return old, newId end
    end
  end
  return nil
end

-- The refusal's text: `LifeLeechRate is LifeLeechRateTotal since PoB v0.25.0`.
function M.renamed_stat_message(old, newId)
  return old .. ' is ' .. newId .. ' since PoB v0.25.0'
end

-- The config options PoB v0.26.0 renamed with Darkness's rename to Nightguard (the v0.26.0 upgrade's U-8). PoB's load
-- moves a saved build's old input to the new one (`pob:Classes/ConfigTab.lua#"configSet.input.reservedNightguard = configSet.input.reservedNightguard or"`),
-- and the server's file readers do the same (src/services/readBack.ts RENAMED_CONFIG_INPUTS); an old name given to
-- set_config or in a plan is refused with its new one, as a renamed sort stat is.
M.RENAMED_CONFIG_OPTIONS = { reservedDarkness = 'reservedNightguard' }

-- renamed_config_option(name): the refusal's text for an old config option name, `reservedDarkness is
-- reservedNightguard since PoB v0.26.0`, or nil when `name` isn't one.
function M.renamed_config_option(name)
  local newName = type(name) == 'string' and M.RENAMED_CONFIG_OPTIONS[name] or nil
  if not newName then return nil end
  return name .. ' is ' .. newName .. ' since PoB v0.26.0'
end

-- The skill types PoB v0.26.0 renamed for 1.0, each kept beside its old name with the old name's value
-- (`pob:Data/Global.lua#"-- Renamed in 1.0, sharing the value of the old name"`): Hit (Damage), ShieldSkill
-- (RequiresShield), Strike (MeleeSingleTarget), TriggersOtherSkill (Triggers) and TriggeredByTrap (Trapped). PoB's own
-- data writes the new names. tests/integration/skillTypeNames.test.ts fails when a value of the pin's SkillType has
-- several names and not exactly one of them here.
M.SKILL_TYPES_RENAMED = { Hit = true, ShieldSkill = true, Strike = true, TriggersOtherSkill = true, TriggeredByTrap = true }

-- Whether name `a` is kept over name `b` for one SkillType value: a 1.0 name over its old one, else the first in byte
-- order, so the choice never depends on `pairs`' order (LuaJIT seeds its string hash per process).
local function skill_type_name_before(a, b)
  local ra, rb = M.SKILL_TYPES_RENAMED[a] == true, M.SKILL_TYPES_RENAMED[b] == true
  if ra ~= rb then return ra end
  return a < b
end

-- skill_type_names(skillType): PoB's SkillType table (Data/Global.lua's global) inverted, each value to one name, the same
-- on every run: where two names share a value, its 1.0 name (M.SKILL_TYPES_RENAMED). PoB's own inversion, the global
-- SkillTypeName (`pob:Data/Global.lua#"SkillTypeName[v] = k"`), takes either by hash order, so the bridge reads this one.
function M.skill_type_names(skillType)
  local out = {}
  for name, value in pairs(type(skillType) == 'table' and skillType or {}) do
    if type(name) == 'string' then
      local held = out[value]
      if held == nil or skill_type_name_before(name, held) then out[value] = name end
    end
  end
  return out
end

return M
