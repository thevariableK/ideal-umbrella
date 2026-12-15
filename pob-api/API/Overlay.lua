-- API/Overlay.lua
-- The league overlay (C-66, D-523, amendment 16 §19): the new league's socketables and uniques, added to PoB's data from
-- the sidecars league-digest.mjs writes beside each digest (`<slug>.overlay.json`, Appendix A.11), so the engine measures
-- them before our pin knows them. PoB's own files in vendor/ stay unmodified.
--
-- The server lists the sidecars in Node (headless PoB can't list a folder: NewFileSearch is a stub,
-- `pob:_SimpleGraphic.def.lua#NewFileSearch`[:362]) and passes their absolute paths in POB2_OVERLAY_SIDECARS, a JSON list. bootstrap.lua's step 5e
-- (after the patches, 5d) calls M.apply_env() in a pcall, and reads only those files, each in its own pcall:
--   * a socketable goes into data.itemMods.Runes[<name>][<slot key>], which PoB reads live (`pob:Classes/Item.lua#"if rune ~= "None" and"`[:1436],
--     `pob:Classes/Item.lua#"for runeName, runeMods in pairs(data.itemMods.Runes)"`[:1570-1604], `pob:Classes/Item.lua#ItemClass:UpdateRunes`[:2274-2346]), in PoB 0.24's
--     shape (`pob:Data/ModRunes.lua`): its type, its lines as the array part with their statOrder, its Bonded lines
--     apart in `bonded = { <line>..., statOrder = {...} }`, levelReq (the sidecar's rank), localMod, and isSocketBound, limit,
--     limitId and the canSocketIn* flags when set (an entry without levelReq breaks every item of its slot type,
--     `pob:Classes/Item.lua#"local runeData = data.itemMods.Runes[runeName"`[:1768-1771]); and into the items tab's rune list, a
--     file-local PoB builds once (`pob:Classes/ItemsTab.lua#"runeModLines = { {"`[:2258-2292]), each entry as PoB writes it
--     (its display lines, modLines and parsed mods too), reached through debug.getupvalue on GetValidRunesForItem; failing
--     that it is logged, and only the items tab's rune choices lack them;
--   * a unique, as raw text, into data.uniques[<base type>] and main.uniqueDB.list, built as PoB builds its own, through
--     Util.construct, with its rune-forged base variants (`pob:Modules/Main.lua#"for type, typeList in pairsYield(data.uniques)"`[:156-168]).
-- Retirement: an entry whose name the pin already defines (PoB's own rune or unique) is skipped and logged.
--
--   M.ENV               the child variable's name
--   M.apply_env()       step 5e: every file the variable names; returns M.apply's result
--   M.apply(paths)      { added = {name...}, retired = {name...}, failed = {{file, error}...} }
--   M.is_overlay(name)  whether the overlay added an entry of that name (the lookups mark it "not in PoB's release")
--   M.names()           the names it added, sorted

local Util = require('API.Util')

local M = {}

M.ENV = 'POB2_OVERLAY_SIDECARS'

-- name -> 'socketable' | 'unique', for the entries this module added.
local added = {}

local function log(msg)
  io.stderr:write('[Overlay] ' .. msg .. '\n')
end

local json
local function decoder()
  if json then return json end
  local ok, mod = pcall(require, 'dkjson')
  if not ok or type(mod) ~= 'table' then error('dkjson not found', 0) end
  json = mod
  return json
end

local function decode(text)
  local value, _, err = decoder().decode(text, 1, nil)
  if err then error(err, 0) end
  return value
end

local function readFile(p)
  local f, err = io.open(p, 'rb')
  if not f then error('cannot read ' .. tostring(p) .. ': ' .. tostring(err), 0) end
  local text = f:read('*a')
  f:close()
  return text
end

-- The items tab's rune list (`pob:Classes/ItemsTab.lua#"local runeModLines"`[:42], filled at `pob:Classes/ItemsTab.lua#"runeModLines = { { name = "None""`[:2258-2293]), or nil with why.
local function runeList()
  local classes = _G.common and common.classes
  local itemsTab = classes and rawget(classes, 'ItemsTab')
  if type(itemsTab) ~= 'table' then return nil, 'the ItemsTab class is not loaded yet; it builds its list from data.itemMods.Runes when it loads' end
  local fn = rawget(itemsTab, 'GetValidRunesForItem')
  if type(fn) ~= 'function' then return nil, 'ItemsTabClass.GetValidRunesForItem is missing' end
  for i = 1, 200 do
    local name, value = debug.getupvalue(fn, i)
    if name == nil then break end
    if name == 'runeModLines' and type(value) == 'table' then return value end
  end
  return nil, 'GetValidRunesForItem has no runeModLines upvalue'
end

-- PoB's order for the list (`pob:Classes/ItemsTab.lua#"table.sort(runeModLines"`[:2285-2292]).
local function sortRunes(list)
  table.sort(list, function(a, b)
    if a.order == b.order then
      return a.req < b.req
    elseif a.group == b.group then
      return a.order < b.order
    else
      return a.group < b.group
    end
  end)
end

-- A socketable's socketing fields, as PoB 0.24 writes them (`pob:Data/ModRunes.lua`): localMod always, the rest only when
-- set (a flag only when true). A sidecar may give each (`localMod`, `limit`, `limitId`, `canSocketInUniqueItems`,
-- `canSocketInJewellery`, `canSocketInChakraSlots`, `canSocketInCorruptedSanctified`); without them, what most of PoB's own
-- entries carry: not local, no limit, socketable in unique items, jewellery and corrupted or sanctified items, and a Rune
-- (not a socket-bound one) in the character's rune slots. A field of the wrong type refuses the entry.
local function socketFields(e)
  local function flag(key, default)
    local v = e[key]
    if v == nil then v = default end
    if type(v) ~= 'boolean' then error(e.name .. ': its ' .. key .. ' is not true or false', 0) end
    return v
  end
  if e.limit ~= nil and (type(e.limit) ~= 'number' or e.limit < 1) then error(e.name .. ': its limit is not a number', 0) end
  if e.limitId ~= nil and (type(e.limitId) ~= 'string' or e.limitId == '') then error(e.name .. ': its limitId is not a string', 0) end
  local socketBound = e.socketBound == true
  return {
    isSocketBound = socketBound or nil,
    localMod = flag('localMod', false),
    limit = e.limit,
    limitId = e.limit and e.limitId or nil,
    canSocketInUniqueItems = flag('canSocketInUniqueItems', true) or nil,
    canSocketInJewellery = flag('canSocketInJewellery', true) or nil,
    canSocketInChakraSlots = flag('canSocketInChakraSlots', e.type == 'Rune' and not socketBound) or nil,
    canSocketInCorruptedSanctified = flag('canSocketInCorruptedSanctified', true) or nil,
  }
end

-- One socketable's PoB entry: { [slot key] = { type, <lines>, statOrder, tradeHashes, bonded, levelReq, and the socketing
-- fields } }, PoB 0.24's shape. The sidecar keeps PoB 0.23's (Appendix A.11): its level requirement as `rank = { n }`,
-- each slot's lines in one list with a statOrder each, a Bonded line prefixed `Bonded: `; here a Bonded line goes, without
-- its prefix, into the slot's `bonded = { <line>..., statOrder = {...} }`, as PoB keeps it apart for calculation
-- (`pob:Classes/ItemsTab.lua#"Bonded stats are stored separately"`[:2262-2263]). An entry is refused whole unless its type is
-- a string, its rank a number, and every slot has keys and lines, each line a string with a number for its statOrder: PoB
-- reads `order = statOrder[1]` (or the Bonded lines' first) of every rune of a slot type, and a nil there would break the
-- rune list's sort and every item of that type.
local function socketableData(e)
  if type(e.name) ~= 'string' or e.name == '' then error('a socketable with no name', 0) end
  if type(e.type) ~= 'string' or e.type == '' then error(e.name .. ': its type is not a string', 0) end
  if type(e.slots) ~= 'table' or #e.slots == 0 then error(e.name .. ' has no slots', 0) end
  local rank = type(e.rank) == 'table' and e.rank[1] or e.rank
  if type(rank) ~= 'number' then error(e.name .. ': its rank is not a number', 0) end
  local f = socketFields(e)
  local out = {}
  for _, slot in ipairs(e.slots) do
    if type(slot.keys) ~= 'table' or #slot.keys == 0 or type(slot.lines) ~= 'table' or type(slot.statOrder) ~= 'table' or #slot.lines ~= #slot.statOrder or #slot.lines == 0 then
      error(e.name .. ': a slot needs keys, and lines with a statOrder each', 0)
    end
    for i, line in ipairs(slot.lines) do
      if type(line) ~= 'string' then error(e.name .. ': a line is not a string', 0) end
      if type(slot.statOrder[i]) ~= 'number' then error(e.name .. ': the statOrder of "' .. line .. '" is not a number', 0) end
    end
    for _, key in ipairs(slot.keys) do
      if type(key) ~= 'string' then error(e.name .. ': a slot key is not a string', 0) end
    end
    for _, key in ipairs(slot.keys) do
      local mod = out[key]
      if not mod then
        mod = { type = e.type, statOrder = {}, tradeHashes = {}, bonded = { statOrder = {} }, levelReq = rank, isSocketBound = f.isSocketBound, localMod = f.localMod, limit = f.limit, limitId = f.limitId, canSocketInUniqueItems = f.canSocketInUniqueItems, canSocketInJewellery = f.canSocketInJewellery, canSocketInChakraSlots = f.canSocketInChakraSlots, canSocketInCorruptedSanctified = f.canSocketInCorruptedSanctified }
        out[key] = mod
      end
      for i, line in ipairs(slot.lines) do
        local bonded = line:match('^Bonded: (.+)$')
        local into = bonded and mod.bonded or mod
        table.insert(into, bonded or line)
        table.insert(into.statOrder, slot.statOrder[i])
      end
    end
  end
  -- As PoB's own: no statOrder without a line, no bonded table without a Bonded line.
  for _, mod in pairs(out) do
    if #mod == 0 then mod.statOrder = nil end
    if #mod.bonded == 0 then mod.bonded = nil end
  end
  return out
end

-- The items tab's rune list entries for one socketable, as PoB builds each from its entry
-- (`pob:Classes/ItemsTab.lua#"for name, runeMods in pairs(data.itemMods.Runes)"`[:2259-2283]): its display lines (the Bonded
-- ones prefixed), its modLines, its parsed mods (the lines outside `bonded`), and the fields GetValidRunesForItem reads.
local function listEntries(name, entry)
  local out = {}
  for slotType, runeMod in pairs(entry) do
    local lines, modLines, mods = {}, {}, {}
    for _, line in ipairs(runeMod) do
      table.insert(lines, line)
      table.insert(modLines, { line = line, bonded = false })
    end
    for _, line in ipairs(runeMod.bonded or {}) do
      table.insert(lines, 'Bonded: ' .. line)
      table.insert(modLines, { line = line, bonded = true })
    end
    for _, line in ipairs(runeMod) do
      local modList = modLib.parseMod(line)
      for _, mod in ipairs(modList or {}) do table.insert(mods, modLib.setSource(mod, 'Rune:' .. name)) end
    end
    local order = (runeMod.statOrder and runeMod.statOrder[1]) or (runeMod.bonded and runeMod.bonded.statOrder and runeMod.bonded.statOrder[1]) or 0
    table.insert(out, { name = name, label = runeMod[1], lines = lines, modLines = modLines, mods = mods, req = runeMod.levelReq, order = order, slot = slotType, type = runeMod.type, group = #lines, isSocketBound = runeMod.isSocketBound, localMod = runeMod.localMod, limit = runeMod.limit, canSocketInChakraSlots = runeMod.canSocketInChakraSlots, canSocketInUniqueItems = runeMod.canSocketInUniqueItems, canSocketInJewellery = runeMod.canSocketInJewellery })
  end
  return out
end

-- A unique's raw text, as PoB's Data/Uniques texts are written.
local function uniqueRaw(e)
  local lines = { e.name, e.base }
  if tonumber(e.level) and tonumber(e.level) > 0 then table.insert(lines, 'Requires Level ' .. tostring(math.floor(tonumber(e.level)))) end
  local implicits = type(e.implicits) == 'table' and e.implicits or {}
  table.insert(lines, 'Implicits: ' .. #implicits)
  for _, l in ipairs(implicits) do table.insert(lines, tostring(l)) end
  for _, l in ipairs(type(e.explicits) == 'table' and e.explicits or {}) do table.insert(lines, tostring(l)) end
  return table.concat(lines, '\n')
end

-- The pin's unique names (uniqueDB titles not added here).
local function pinUniqueTitles()
  local titles = {}
  local db = _G.main and main.uniqueDB and main.uniqueDB.list or {}
  for _, item in pairs(db) do
    if item.title and added[item.title] ~= 'unique' then titles[item.title] = true end
  end
  return titles
end

local function applyFile(file, result, list, titles)
  local sidecar = decode(readFile(file))
  if type(sidecar) ~= 'table' then error('not a sidecar', 0) end
  local runes = data.itemMods.Runes
  for _, e in ipairs(sidecar.socketables or {}) do
    local ok, err = pcall(function()
      if runes[e.name] and added[e.name] ~= 'socketable' then
        table.insert(result.retired, e.name)
        log(e.name .. ' is in PoB\'s release: skipped (retired)')
        return
      end
      local entry = socketableData(e)
      local entries = list and listEntries(e.name, entry)
      runes[e.name] = entry
      added[e.name] = 'socketable'
      table.insert(result.added, e.name)
      if list then
        for i = #list, 1, -1 do
          if list[i].name == e.name then table.remove(list, i) end
        end
        for _, row in ipairs(entries) do table.insert(list, row) end
      end
    end)
    if not ok then table.insert(result.failed, { file = file, error = tostring(err) }) log(file .. ': ' .. tostring(err)) end
  end
  for _, e in ipairs(sidecar.uniques or {}) do
    local ok, err = pcall(function()
      if type(e.name) ~= 'string' or type(e.base) ~= 'string' then error('a unique needs a name and a base', 0) end
      if titles[e.name] then
        table.insert(result.retired, e.name)
        log(e.name .. ' is in PoB\'s release: skipped (retired)')
        return
      end
      local base = data.getItemBase(e.base)
      if not base then error(e.name .. ': its base ' .. e.base .. ' is not in the pin', 0) end
      local raw = uniqueRaw(e)
      local item = Util.construct('Item', raw, 'UNIQUE', true)
      if not item.base then error(e.name .. ': PoB does not read it as an item', 0) end
      if _G.itemLib and itemLib.addRuneforgingBaseVariants then itemLib.addRuneforgingBaseVariants(item) end
      local key = tostring(base.type or 'overlay'):lower()
      data.uniques[key] = data.uniques[key] or {}
      table.insert(data.uniques[key], raw)
      if _G.main and main.uniqueDB and main.uniqueDB.list then main.uniqueDB.list[item.name] = item end
      added[e.name] = 'unique'
      table.insert(result.added, e.name)
    end)
    if not ok then table.insert(result.failed, { file = file, error = tostring(err) }) log(file .. ': ' .. tostring(err)) end
  end
end

function M.apply(paths)
  local result = { added = {}, retired = {}, failed = {} }
  if type(paths) ~= 'table' or #paths == 0 then return result end
  local list, why = runeList()
  if not list then log('the items tab\'s rune list was not reached (' .. why .. '): the trade rune list lacks the overlay\'s socketables') end
  local titles = pinUniqueTitles()
  for _, file in ipairs(paths) do
    local ok, err = pcall(applyFile, tostring(file), result, list, titles)
    if not ok then
      table.insert(result.failed, { file = tostring(file), error = tostring(err) })
      log(tostring(file) .. ' not read: ' .. tostring(err))
    end
  end
  if list then
    local ok, err = pcall(sortRunes, list)
    if not ok then log('the items tab\'s rune list was not sorted: ' .. tostring(err)) end
  end
  if #result.added > 0 then log('added ' .. #result.added .. ' entr' .. (#result.added == 1 and 'y' or 'ies') .. ' from ' .. #paths .. ' sidecar' .. (#paths == 1 and '' or 's')) end
  return result
end

function M.apply_env()
  local value = os.getenv(M.ENV)
  if value == nil or value == '' then return M.apply({}) end
  local paths = decode(value)
  if type(paths) ~= 'table' then error(M.ENV .. ' is not a JSON list of paths', 0) end
  return M.apply(paths)
end

function M.is_overlay(name)
  return added[name] ~= nil
end

function M.names()
  local out = {}
  for name in pairs(added) do table.insert(out, name) end
  table.sort(out)
  return out
end

return M
