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

return M
