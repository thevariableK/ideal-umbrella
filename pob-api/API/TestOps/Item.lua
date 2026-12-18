-- API/TestOps/Item.lua
-- TestOps' `item` operation (D-534, C-72): items: one built from text, crafted from a base or read from a slot, and the item and rune lists.
-- Test-only: loaded by API/TestOps.lua under POB_API_TEST_ACTIONS=1. Each query is `Q.<name>(args)`; its args and
-- reply are written above it.

local C = require('API.TestOps.Common')

local M = {}
local Q = {}
M.queries = Q

-- skill_variant_lines {text} -> {count, bad, lines, selected}: an item parsed from the text: its variant count, its
-- explicit lines' (variant, line) pairs counted, those whose line doesn't name "of all <variant> Skills" (as
-- "<variant>: <line>"), and its selected variant's name.
Q.skill_variant_lines = function(args)
  local item = C.item(args.text)
  local bad, lines = {}, 0
  for _, ml in ipairs(item.explicitModLines) do
    if ml.variantList then
      for i in pairs(ml.variantList) do
        lines = lines + 1
        if not ml.line:find('of all ' .. item.variantList[i] .. ' Skills', 1, true) then bad[#bad + 1] = item.variantList[i] .. ': ' .. ml.line end
      end
    end
  end
  return { count = #item.variantList, bad = bad, lines = lines, selected = item.variantList[item.variant] }
end

-- base_mods_and_line_parse {text, line} -> {applied[], partial[]}: an Item built from `text`: its baseModList as
-- "<name> <type> <value>"; and the mod names of modLib.parseMod(`line`).
Q.base_mods_and_line_parse = function(args)
  local item = require('API.Util').construct('Item', args.text)
  local applied = {}
  for _, mod in ipairs(item.baseModList) do table.insert(applied, mod.name .. ' ' .. mod.type .. ' ' .. tostring(mod.value)) end
  local partial = {}
  for _, mod in ipairs((modLib.parseMod(args.line))) do table.insert(partial, mod.name) end
  return { applied = applied, partial = partial }
end

-- lines_processed {text, needle} -> [{extra, mods, rangedFails, zero}]: an Item built from `text`: per selected-variant
-- implicit or explicit line holding `needle`, whether it has a remainder, its mod count, whether its range-1 text
-- (itemLib.applyRange) fails to parse, and whether that text is a zero-value line.
Q.lines_processed = function(args)
  local item = require('API.Util').construct('Item', args.text)
  local out = {}
  for _, list in ipairs({ 'implicitModLines', 'explicitModLines' }) do
    for _, ml in ipairs(item[list]) do
      if item:CheckModLineVariant(ml) and ml.line:find(args.needle, 1, true) then
        local ranged = itemLib.applyRange(ml.line, ml.range, 1)
        local _, rangedExtra = modLib.parseMod(ranged)
        table.insert(out, { extra = ml.extra ~= nil, mods = #ml.modList, rangedFails = rangedExtra ~= nil, zero = itemLib.isZeroValueLine(ranged) and true or false })
      end
    end
  end
  return out
end

local Items = {}

-- An item's implicit and explicit lines, its granted skills and its numeric mods (sorted by name and type), comparable
-- across items.
Items.facts = function(item)
  local out = { implicits = {}, explicits = {}, granted = {}, mods = {}, rarity = item.rarity, base = item.baseName }
  for _, l in ipairs(item.implicitModLines or {}) do out.implicits[#out.implicits + 1] = { line = l.line, range = l.range } end
  for _, l in ipairs(item.explicitModLines or {}) do out.explicits[#out.explicits + 1] = { line = l.line, range = l.range } end
  for _, g in ipairs(item.grantedSkills or {}) do out.granted[#out.granted + 1] = { skillId = g.skillId, level = g.level } end
  for _, m in ipairs(item.modList or (item.slotModList and item.slotModList[1]) or {}) do
    if type(m.value) == 'number' then out.mods[#out.mods + 1] = { name = m.name, type = m.type, value = m.value } end
  end
  table.sort(out.mods, function(a, b) return a.name .. a.type < b.name .. b.type end)
  return out
end

-- facts {text} | {loadout, slot} | {craft} -> {rarity, base, implicits[{line, range}], explicits[{line, range}],
-- granted[{skillId, level}], mods[{name, type, value}]}: an item's facts. `text`: PoB's parse of the text, its quality
-- normalised and its mods built as PoB's paste path does (ItemsTab:CreateDisplayItemFromRaw). `loadout`, `slot`: the
-- item the loadout (activated) holds in the active item set's slot, or {missing = true}. `craft`: the Normal item PoB's
-- crafting window makes from that base (ItemsTab:CraftItem, its popup's rarity, type and base controls, then Create).
Q.facts = function(args)
  if args.text then
    local item = C.item(args.text)
    item:NormaliseQuality()
    item:BuildModList()
    return Items.facts(item)
  end
  if args.craft then
    local itemsTab = build.itemsTab
    local d = build.data
    local wanted = d.getItemBase(args.craft)
    local typeName = wanted.type .. (wanted.subType and (': ' .. wanted.subType) or '')
    itemsTab:CraftItem()
    local c = main.popups[1].controls
    c.rarity.selIndex = 1
    for i, t in ipairs(d.itemBaseTypeList) do
      if t == typeName then c.type.selIndex = i; c.type.selFunc(i, t) end
    end
    for i, b in ipairs(c.base.list) do
      if b.id == wanted.id then c.base.selIndex = i end
    end
    c.save.onClick()
    local item = itemsTab.displayItem
    itemsTab:SetDisplayItem(nil)
    return Items.facts(item)
  end
  C.set_loadout(args.loadout)
  local sel = build.itemsTab.activeItemSet[args.slot].selItemId
  local item = sel ~= 0 and build.itemsTab.items[sel] or nil
  return item and Items.facts(item) or { missing = true }
end

-- default_affix_quality {} -> number: PoB's default roll of an item's ranges (main.defaultItemAffixQuality).
Q.default_affix_quality = function(args)
  return main.defaultItemAffixQuality
end

-- slot_active {slot} -> {slot, set}: whether the slot control is active, and whether the active item set's entry for
-- the slot is.
Q.slot_active = function(args)
  return {
    slot = build.itemsTab.slots[args.slot].active == true,
    set = build.itemsTab.activeItemSet[args.slot].active == true,
  }
end

-- set_slot_active {slot, slotActive?, setActive?} -> true: sets the slot control's `active`, then the active item set's
-- entry's, each only when given.
Q.set_slot_active = function(args)
  if args.slotActive ~= nil then build.itemsTab.slots[args.slot].active = args.slotActive end
  if args.setActive ~= nil then build.itemsTab.activeItemSet[args.slot].active = args.setActive end
  return true
end

-- count {} -> number: the items the items tab holds.
Q.count = function(args)
  local n = 0
  for _ in pairs(build.itemsTab.items) do n = n + 1 end
  return n
end

-- add {text, slot} -> {slot, inactive}: an item parsed from `text` added through ItemsTab:AddItem (which auto-equips
-- it without ItemSlotControl:Populate); `slot` is "true" when `slot`'s control holds it, `inactive` the slot's first
-- jewel socket's flag.
Q.add = function(args)
  local item = C.item(args.text)
  build.itemsTab:AddItem(item, false)
  local slot = build.itemsTab.slots[args.slot]
  return { slot = tostring(slot.selItemId == item.id), inactive = slot.jewelSocketList[1].inactive == true }
end

-- jewel_sockets {parents} -> {counts = {parent = n}, alloc[], allocSockets[]}: each socket parent's equipped item's
-- jewelSocketCount (0 without an item), the allocated nodes, and the allocated nodes that are jewel sockets.
Q.jewel_sockets = function(args)
  local out = { counts = {}, alloc = {}, allocSockets = {} }
  for _, name in ipairs(args.parents) do
    local slot = build.itemsTab.slots[name]
    local item = slot and slot.selItemId and build.itemsTab.items[slot.selItemId]
    out.counts[name] = item and item.jewelSocketCount or 0
  end
  for id, node in pairs(build.spec.allocNodes) do
    out.alloc[#out.alloc + 1] = id
    if build.itemsTab.sockets[id] then out.allocSockets[#out.allocSockets + 1] = id end
  end
  return out
end

-- item_sets {slots?} -> [{id, title, useSecondWeaponSet, weaponSet, slots = {slot = selItemId}}]: the item sets in their
-- order, each with its weapon set (PoB v0.25.0's `weaponSet`; useSecondWeaponSet, whether it is 2) and the selected item
-- id of the given slots.
Q.item_sets = function(args)
  local out = {}
  for _, id in ipairs(build.itemsTab.itemSetOrderList) do
    local set = build.itemsTab.itemSets[id]
    local slots = {}
    for _, name in ipairs(args.slots or {}) do slots[name] = set[name].selItemId end
    out[#out + 1] = { id = id, title = set.title, useSecondWeaponSet = set.weaponSet == 2, weaponSet = set.weaponSet, slots = slots }
  end
  return out
end

-- slot_sockets {slot} -> {sockets, runes, socketsLine}: the slot control's item's socket and rune counts and its text's
-- Sockets line ('' when none).
Q.slot_sockets = function(args)
  local item = build.itemsTab.items[build.itemsTab.slots[args.slot].selItemId]
  return {
    sockets = #item.sockets,
    runes = #item.runes,
    socketsLine = item.raw:match('Sockets:[^\n]*') or '',
  }
end

-- overlay_state {keys, rune, pinCore, unique, bondedRune?} -> {added, isOverlay, pinCore, slots[], runeListHas, runeListBad,
-- runeListSorted, badInData, unique, andvarius, bonded?}: the league overlay (API/Overlay.lua) as PoB holds it. `added` the
-- overlay's names; `isOverlay` for the rune, the pin's soul core and Andvarius; `pinCore` the pin's soul core's helmet
-- line; per slot key, the first base (by name) whose broad or specific augment type is the key, whether PoB's plain item
-- of it parses and whether one holding the rune parses, its rebuilt rune lines, and whether the items tab's rune choices
-- for it (GetValidRunesForItem) are built and offer the rune; the items tab's rune list (its
-- file-local upvalue `runeModLines`): holds the rune, holds a malformed entry, every entry has a numeric order; the
-- malformed entries in data.itemMods.Runes; the overlay unique in PoB's unique database ({base, explicit, implicit}
-- counts, or false), and how many Andvarius it holds; `bonded`, for `bondedRune`, its helmet entry in PoB 0.24's shape
-- ({lines, bonded, bondedOrder, levelReq, limit, limitId, socketBound}) and its rune list entry's display lines.
Q.overlay_state = function(args)
  local Overlay = require('API.Overlay')
  local out = { added = Overlay.names(), slots = {}, pinCore = data.itemMods.Runes[args.pinCore].helmet[1],
    isOverlay = { rune = Overlay.is_overlay(args.rune), pinCore = Overlay.is_overlay(args.pinCore), andvarius = Overlay.is_overlay('Andvarius') } }
  local names = {}
  for name in pairs(data.itemBasesByName) do names[#names + 1] = name end
  table.sort(names)
  local byKey = {}
  for _, name in ipairs(names) do
    local ok, item = pcall(C.item, 'Rarity: Normal\n' .. name)
    if ok and item and item.base and (item.base.weapon or item.base.armour or item.base.tags.wand or item.base.tags.staff or item.base.tags.sceptre) then
      local broad, specific = item:GetSocketedAugmentTypes()
      for _, k in ipairs({ broad, specific }) do
        if k and not byKey[k] then byKey[k] = name end
      end
    end
  end
  for _, k in ipairs(args.keys) do
    local base = byKey[k]
    local row = { key = k, base = base }
    if base then
      local okPlain, plain = pcall(C.item, 'Rarity: Normal\n' .. base .. '\nSockets: S')
      row.plain = okPlain and plain.base ~= nil
      local okRune, item = pcall(function()
        local it = C.item('Rarity: Normal\n' .. base .. '\nSockets: S\nRune: ' .. args.rune .. '\n{rune}+1 to maximum Life')
        it:UpdateRunes()
        return it
      end)
      row.parsed = okRune
      row.lines = {}
      if okRune then for _, l in ipairs(item.runeModLines or {}) do row.lines[#row.lines + 1] = l.line end end
      -- The items tab's rune choices for the item, as find_upgrades and the trade rune list read them: built without error
      -- and offering the rune.
      local okValid, valid = pcall(common.classes.ItemsTab.GetValidRunesForItem, nil, okPlain and plain or item)
      row.offered = false
      if okValid then for _, r in ipairs(valid) do if r.name == args.rune then row.offered = true end end else row.offeredError = tostring(valid) end
    end
    out.slots[#out.slots + 1] = row
  end
  local itemsTab = common.classes.ItemsTab
  local list
  for i = 1, 200 do
    local n, v = debug.getupvalue(itemsTab.GetValidRunesForItem, i)
    if n == nil then break end
    if n == 'runeModLines' then list = v end
  end
  out.runeListHas = false
  out.runeListBad = false
  out.runeListSorted = true
  for _, r in ipairs(list or {}) do
    if r.name == args.rune then out.runeListHas = true end
    if r.name == 'Bad Order Rune' or r.name == 'Bad Type Rune' or r.name == 'Bad Rank Rune' then out.runeListBad = true end
    if type(r.order) ~= 'number' then out.runeListSorted = false end
  end
  out.badInData = data.itemMods.Runes['Bad Order Rune'] ~= nil or data.itemMods.Runes['Bad Type Rune'] ~= nil or data.itemMods.Runes['Bad Rank Rune'] ~= nil
  local unique
  for _, it in pairs(main.uniqueDB.list) do if it.title == args.unique then unique = it end end
  out.unique = unique and { base = unique.baseName, explicit = #unique.explicitModLines, implicit = #unique.implicitModLines } or false
  local andvarius = 0
  for _, it in pairs(main.uniqueDB.list) do if it.title == 'Andvarius' then andvarius = andvarius + 1 end end
  out.andvarius = andvarius
  local bonded = args.bondedRune and data.itemMods.Runes[args.bondedRune]
  if bonded and bonded.helmet then
    local h = bonded.helmet
    local lines = {}
    for _, l in ipairs(h) do lines[#lines + 1] = l end
    local display
    for _, r in ipairs(list or {}) do if r.name == args.bondedRune and r.slot == 'helmet' then display = r.lines end end
    out.bonded = { lines = lines, bonded = h.bonded and h.bonded[1] or false, bondedOrder = h.bonded and h.bonded.statOrder and h.bonded.statOrder[1] or false,
      levelReq = h.levelReq, limit = h.limit or false, limitId = h.limitId or false, socketBound = h.isSocketBound or false, display = display or false }
  end
  return out
end

-- item_sets_weapon2 {} -> [{id, weapon2}]: each item set, in order, and the name of its Weapon 2 item ('' when empty)
Q.item_sets_weapon2 = function(args)
  local o = {}
  for _, id in ipairs(build.itemsTab.itemSetOrderList) do
    local s = build.itemsTab.itemSets[id]
    local it = build.itemsTab.items[s['Weapon 2'].selItemId]
    o[#o + 1] = { id = id, weapon2 = it and it.name or '' }
  end
  return o
end

-- equipped_raw {slot} -> text: the raw text (BuildRaw) of the item the slot holds
Q.equipped_raw = function(args)
  local slot = build.itemsTab.slots[args.slot]
  return build.itemsTab.items[slot.selItemId]:BuildRaw()
end

-- allocated_tree_jewel_slots {} -> [name]: the items tab's tree jewel slots ('Jewel <nodeId>') whose node is
-- allocated, sorted
Q.allocated_tree_jewel_slots = function(args)
  local names = {}
  for name in pairs(build.itemsTab.slots) do
    local id = name:match('^Jewel (%d+)$')
    if id and build.spec.allocNodes[tonumber(id)] then names[#names + 1] = name end
  end
  table.sort(names)
  return names
end

-- items_have_base {texts} -> [boolean]: for each item text, whether the item PoB parses from it has a base
Q.items_have_base = function(args)
  local out = {}
  for i, text in ipairs(args.texts) do
    out[i] = C.item(text).base ~= nil
  end
  return out
end

-- rune_binding {text} -> {unbound, boundRuneLines, runeLines}: of the item parsed from `text`, how many of its runes
-- PoB's IsSocketBoundRune calls unbound and bound, and how many rune mod lines it has
Q.rune_binding = function(args)
  local item = C.item(args.text)
  local valid = build.itemsTab:GetValidRunesForItem(item)
  local unbound, bound = 0, 0
  for _, rune in ipairs(item.runes or {}) do
    if rune ~= 'None' then
      if build.itemsTab:IsSocketBoundRune(item, rune, valid) then bound = bound + 1 else unbound = unbound + 1 end
    end
  end
  local runeLines = 0
  for _, line in ipairs(item.runeModLines or {}) do runeLines = runeLines + 1 end
  return { unbound = unbound, boundRuneLines = bound, runeLines = runeLines }
end

-- trade_reference_scores {response} -> [{id, score, itemText}]: PoB's own "Find best" route for the Body Armour slot
-- over a trade fetch response's text (`pob:Classes/TradeQuery.lua#"function(items, errMsg)"`[:1143-1183]): FetchResultBlock, FilterToSafeItems, "Copy Current"
-- (CopyAnointsAndAugments, then BuildRaw), then GetResultEvaluation with Full DPS 1 and Effective Hit Pool 0.5
Q.trade_reference_scores = function(args)
  local construct = require('API.Util').construct
  build.calcsTab:BuildOutput()
  local parser = construct('TradeQueryRequests')
  local parsed, perr
  parser:FetchResultBlock('reference://', function(items, errMsg) parsed, perr = items, errMsg end)
  local queued = table.remove(parser.requestQueue.fetch)
  queued.callback(args.response, nil)
  if perr then error(perr) end
  local tq = construct('TradeQuery', build.itemsTab)
  tq.tradeQueryGenerator = construct('TradeQueryGenerator', { itemsTab = build.itemsTab })
  tq.statSortSelectionList = {
    { stat = 'FullDPS', label = 'Full DPS', weightMult = 1.0 },
    { stat = 'TotalEHP', label = 'Effective Hit Pool', weightMult = 0.5 },
  }
  local safe = tq:FilterToSafeItems(parsed, 'Body Armour')
  for i in ipairs(safe) do
    local item = construct('Item', safe[i].item_string)
    if item.base and item.type then
      build.itemsTab:CopyAnointsAndAugments(item, true, true, 'Body Armour')
      safe[i].item_string = item:BuildRaw()
    end
  end
  tq.slotTables[1] = { slotName = 'Body Armour' }
  tq.resultTbl[1] = safe
  local calcFunc, baseOutput = build.calcsTab:GetMiscCalculator()
  local out = {}
  for i, entry in ipairs(safe) do
    out[i] = {
      id = entry.id,
      score = tq:GetResultEvaluation(1, i, calcFunc, baseOutput)[1].weight,
      itemText = entry.item_string,
    }
  end
  return out
end

-- trade_cache_bound {} -> {generator, generatorQueryTab, tradeQuery, tradeQueryGenerator}: whether API/Trade's cached
-- PoB instances (its upvalues) are bound to the loaded build's items tab, and the TradeQuery to the cached generator
Q.trade_cache_bound = function(args)
  local T = require('API.Trade')
  local function upvalue(fn, name)
    local i = 1
    while true do
      local n, v = debug.getupvalue(fn, i)
      if n == nil then error('no upvalue ' .. name) end
      if n == name then return v end
      i = i + 1
    end
  end
  local gen = upvalue(upvalue(T.generate_query, 'getGenerator'), 'generator')
  local tq = upvalue(upvalue(T.evaluate_items, 'getTradeQuery'), 'tradeQuery')
  return {
    generator = gen.itemsTab == build.itemsTab,
    generatorQueryTab = gen.queryTab.itemsTab == build.itemsTab,
    tradeQuery = tq.itemsTab == build.itemsTab,
    tradeQueryGenerator = tq.tradeQueryGenerator == gen,
  }
end

return M
