-- scripts/pob-internals.lua: the PoB internals probe of spike S-2, committed (amendment 16 §4, step 2; D-508).
--
-- Run with cwd = a PoB checkout's src/, as the engine runs (HeadlessWrapper.lua loads Launch.lua and PoB's modules
-- relative to it), with LUA_PATH and LUA_CPATH pointing at that checkout's runtime/ as the bridge sets them:
--   luajit <repo>/scripts/pob-internals.lua <symbols.json> <out.json> [<build.xml>] [--inject <file.lua>]
-- scripts/pin-upgrade.mjs runs it on the pin's tree and on the new release's, from temporary POB_DIRECTORY,
-- XDG_STATE_HOME and TMPDIR folders, and lists every symbol whose result differs and every shape probe that fails.
--
-- It boots the vanilla HeadlessWrapper (none of the bridge's parse fixes or patches, so a patched method reads as
-- PoB's own), loads the build, and resolves each symbol of the list inside it. A symbol is a path from the globals:
-- `build.skillsTab:ProcessSocketGroup` (a method, looked up as a call would look it up), `build.spec.allocNodes`
-- (a field), `common.classes.Item:BuildRaw` (a class's method; a class not yet loaded is loaded once, as
-- pob-api/API/Patches.lua loads one). For each it writes the value's type; for a Lua function also the file and lines
-- that define it and the sha1 of those lines after whitespace normalization (each line trimmed, runs of blanks made
-- one space, empty lines dropped), as S-2 compared bodies (docs/stabilization/spikes/S-2-pin-v0.23.1.md).
--
-- <out.json>: { "version": <launch.versionNumber>, "build": <the build's file name or null>, "symbols": { <symbol>:
--   { "type": <Lua type>, "file", "line", "lastLine", "sha1" } } }; a path that stops at a nil reads
--   { "type": "nil", "at": <the part that was nil> }, and "stderr", the lines PoB printed by phase (below). Exit 0
--   written, 1 a failure (on stdout as `FAIL: <why>`).
--
-- The shape probes (D-533, amendment 17 §10), when the list has a "shapes" section: facts about the shape of PoB's data
-- and code the bridge relies on, which a body hash can't see, each run in its own pcall after the symbols, inside the
-- loaded build. <out.json> gains "shapes": { <id>: { "ok": <boolean>, "detail": <what was found> } }, the ids:
--   itemBasesByName   a base is found by its display name: data.itemBasesByName lists each listed name's bases, and
--                     data.getItemBase gives the first, of its type, held in data.itemBases under its id (PoB 0.25);
--   configOptions     every config option the bridge writes is one of Modules/ConfigOptions' vars, of its type, a list
--                     offering the value written;
--   runeFields        every entry of data.itemMods.Runes, and of the items tab's rune list, carries the fields
--                     pob-api/API/Overlay.lua writes, of their types (one listed `<type>?`, which PoB sets only on
--                     some entries, may be absent), and no field it doesn't write;
--   upvalue.<id>      each debug.getupvalue read resolves to a value of a type the bridge takes (innerShown on a
--                     conditional config option's control.shown, through the wrappers the read's `via` names,
--                     pob-api/API/Compile.lua; runeModLines on
--                     ItemsTabClass.GetValidRunesForItem, pob-api/API/Overlay.lua);
--   finishQuery       TradeQueryGenerator:FinishQuery's callback, driven as pob-api/API/Trade.lua drives it, receives
--                     (context, the query table, nil or an error string), the table holding what Trade.lua wraps into
--                     the search body (since PoB 0.24 the query itself, not its JSON).
-- `--inject <file.lua>` runs that file after the build loads and before the shape probes: the tests' way to give a probe
-- the PoB it must fail on (tests/integration/pobInternals.test.ts). The upgrade script never passes it.

local symbolsPath, outPath, buildPath, injectPath
do
  local positional = {}
  local i = 1
  while i <= #arg do
    if arg[i] == '--inject' then
      injectPath = arg[i + 1]
      i = i + 2
    else
      positional[#positional + 1] = arg[i]
      i = i + 1
    end
  end
  symbolsPath, outPath, buildPath = positional[1], positional[2], positional[3]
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

-- PoB is chatty on stdout during init; keep stdout for this script's own failure line.
-- Each line PoB prints (print, and ConPrintf through it) is counted by the phase that printed it, `boot`, `load`,
-- `symbols` and `shapes`, with its most repeated text (digits as #): <out.json>'s "stderr", { <phase>: { lines, top,
-- topCount } }. The upgrade script compares the two trees' counts, so a release that floods the engine's stderr is named
-- at once (the v0.26.0 upgrade's U-20: PoB 0.26's "minionTypes: %d, undeadMinionTypes %d" in CalcPerform, PG-123).
local PHASES = { 'boot', 'load', 'symbols', 'shapes' }
local printed = {}
for _, p in ipairs(PHASES) do printed[p] = { lines = 0, texts = {} } end
local phase = 'boot'
local function set_phase(p) phase = p end
do
  local stderr = io.stderr
  print = function(...)
    local parts = {}
    for i = 1, select('#', ...) do parts[i] = tostring((select(i, ...))) end
    local text = table.concat(parts, '\t')
    stderr:write(text .. '\n')
    local tally = printed[phase]
    for line in (text .. '\n'):gmatch('([^\n]*)\n') do
      tally.lines = tally.lines + 1
      local key = line:gsub('%d+', '#')
      tally.texts[key] = (tally.texts[key] or 0) + 1
    end
  end
end

-- The phases' counts, as <out.json> carries them.
local function printed_counts()
  local out = {}
  for _, p in ipairs(PHASES) do
    local top, topCount = nil, 0
    for text, n in pairs(printed[p].texts) do
      if n > topCount or (n == topCount and top ~= nil and text < top) then top, topCount = text, n end
    end
    out[p] = { lines = printed[p].lines, top = top, topCount = topCount }
  end
  return out
end

local function fail(msg)
  io.stdout:write('FAIL: ' .. msg .. '\n')
  os.exit(1)
end

if not symbolsPath or not outPath then fail('usage: luajit pob-internals.lua <symbols.json> <out.json> [<build.xml>] [--inject <file.lua>]') end

local function read_file(p)
  local f = io.open(p, 'rb')
  if not f then return nil end
  local text = f:read('*a')
  f:close()
  return text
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

local okJson, json = pcall(require, 'dkjson')
if not okJson then fail('dkjson not found under ../runtime/lua: ' .. tostring(json)) end
local okSha, sha1 = pcall(require, 'sha1')
if not okSha then fail('sha1 not found under ../runtime/lua: ' .. tostring(sha1)) end

local listText = read_file(symbolsPath)
if not listText then fail('cannot read ' .. symbolsPath) end
local list = json.decode(listText)
if type(list) ~= 'table' or type(list.groups) ~= 'table' then fail(symbolsPath .. ' has no "groups" object') end

local okBoot, bootErr = pcall(dofile, 'HeadlessWrapper.lua')
if not okBoot then fail('HeadlessWrapper.lua did not boot: ' .. tostring(bootErr)) end
if _G.main then main.disableDevAutoSave = true end
if type(_G.build) ~= 'table' then fail('HeadlessWrapper did not leave a global build') end

set_phase('load')
local buildName = nil
if buildPath then
  local xml = read_file(buildPath)
  if not xml then fail('cannot read ' .. buildPath) end
  buildName = buildPath:match('[^/\\]+$')
  local okLoad, loadErr = pcall(function()
    if type(_G.loadBuildFromXML) == 'function' then
      loadBuildFromXML(xml, buildName)
    else
      main:SetMode('BUILD', false, buildName, xml)
      runCallback('OnFrame')
    end
  end)
  if not okLoad then fail('the build did not load: ' .. tostring(loadErr)) end
  if _G.main and main.modes and main.modes['BUILD'] then _G.build = main.modes['BUILD'] end
end

-- Lines of a source file, read once each.
local sources = {}
local function lines_of(file)
  if sources[file] == nil then
    local text = read_file(file)
    local out = false
    if text then
      out = {}
      for l in (text .. '\n'):gmatch('([^\n]*)\r?\n') do out[#out + 1] = l end
    end
    sources[file] = out
  end
  return sources[file] or nil
end

local function body_sha1(file, first, last)
  local lines = lines_of(file)
  if not lines or not first or not last or first < 1 or last < first then return nil end
  local kept = {}
  for i = first, math.min(last, #lines) do
    local l = lines[i]:gsub('\r$', ''):gsub('^%s+', ''):gsub('%s+$', ''):gsub('%s+', ' ')
    if l ~= '' then kept[#kept + 1] = l end
  end
  return sha1.sha1(table.concat(kept, '\n'))
end

-- Split `a.b.c:d` into its parts.
local function parts_of(symbol)
  local out = {}
  for name in symbol:gsub(':', '.'):gmatch('[^.]+') do out[#out + 1] = name end
  return out
end

local function resolve(symbol)
  local parts = parts_of(symbol)
  local value = _G
  for i, name in ipairs(parts) do
    if type(value) ~= 'table' then return nil, table.concat(parts, '.', 1, i - 1) end
    local nextValue = value[name]
    -- common.classes.<Class>: load the class once when it isn't loaded yet.
    if nextValue == nil and i == 3 and parts[1] == 'common' and parts[2] == 'classes' then
      pcall(LoadModule, 'Classes/' .. name)
      nextValue = value[name]
    end
    if nextValue == nil then return nil, table.concat(parts, '.', 1, i) end
    value = nextValue
  end
  return value
end

set_phase('symbols')
local results = {}
for _, group in pairs(list.groups) do
  if type(group) == 'table' then
    for _, symbol in ipairs(group) do
      local ok, value, at = pcall(resolve, symbol)
      if not ok then
        results[symbol] = { type = 'error', error = tostring(value) }
      elseif value == nil then
        results[symbol] = { type = 'nil', at = at }
      else
        local r = { type = type(value) }
        if r.type == 'function' then
          local info = debug.getinfo(value, 'S')
          if info and info.what == 'Lua' and type(info.source) == 'string' and info.source:sub(1, 1) == '@' then
            r.file = info.source:sub(2):gsub('^%./', '')
            r.line = info.linedefined
            r.lastLine = info.lastlinedefined
            r.sha1 = body_sha1(info.source:sub(2), info.linedefined, info.lastlinedefined)
          else
            r.what = info and info.what or 'unknown'
          end
        end
        results[symbol] = r
      end
    end
  end
end

-- ---------------------------------------------------------------------------------------------------------------
-- The shape probes (D-533)

set_phase('shapes')
if injectPath then
  local okInject, injectErr = pcall(dofile, injectPath)
  if not okInject then fail('the injected file failed: ' .. tostring(injectErr)) end
end

local SHAPES = type(list.shapes) == 'table' and list.shapes or nil

-- The value's keys, sorted, as text.
local function sorted_keys(set)
  local out = {}
  for k in pairs(set) do out[#out + 1] = tostring(k) end
  table.sort(out)
  return out
end

-- A table's string-keyed fields (its array part left out).
local function named_fields(t)
  local out = {}
  for k, v in pairs(t) do
    if type(k) == 'string' then out[k] = type(v) end
  end
  return out
end

-- Each of the entry's fields against `want` (field -> type, `<type>?` for a field PoB sets only on some entries, which
-- may be absent but not of another type): the missing or mistyped ones, and the fields it has that `want` doesn't name,
-- each counted into `tally`.
local function tally_fields(entry, want, tally)
  local have = named_fields(entry)
  for field, spec in pairs(want) do
    local ty, optional = spec:match('^(.-)(%??)$')
    optional = optional == '?'
    if have[field] ~= ty and not (optional and have[field] == nil) then
      local key = have[field] == nil and (field .. ' missing') or (field .. ' a ' .. have[field] .. ', not a ' .. ty)
      tally[key] = (tally[key] or 0) + 1
    end
  end
  for field, ty in pairs(have) do
    if want[field] == nil then
      local key = 'an unwritten field ' .. field .. ' (a ' .. ty .. ')'
      tally[key] = (tally[key] or 0) + 1
    end
  end
end

local function tally_text(tally)
  local out = {}
  for _, k in ipairs(sorted_keys(tally)) do out[#out + 1] = k .. ' (' .. tally[k] .. ')' end
  return table.concat(out, '; ')
end

-- The named upvalue of `fn`: found, value.
local function upvalue(fn, wanted)
  if type(fn) ~= 'function' then return false, nil end
  local i = 1
  while true do
    local name, value = debug.getupvalue(fn, i)
    if name == nil then return false, nil end
    if name == wanted then return true, value end
    i = i + 1
  end
end

local function type_in(value, types)
  for _, t in ipairs(types or {}) do
    if type(value) == t then return true end
  end
  return false
end

local function game_data()
  return (build and build.data) or data
end

local probes = {}

-- A base is found by its display name (PoB 0.25: data.itemBasesByName lists a name's bases, data.getItemBase gives its
-- default, and data.itemBases holds each under its id).
function probes.itemBasesByName(spec)
  local d = game_data()
  if type(d.itemBasesByName) ~= 'table' then return false, 'data.itemBasesByName is a ' .. type(d.itemBasesByName) end
  if type(d.getItemBase) ~= 'function' then return false, 'data.getItemBase is a ' .. type(d.getItemBase) end
  local bad = {}
  for _, b in ipairs(spec.bases or {}) do
    local list = d.itemBasesByName[b.name]
    local base = d.getItemBase(b.name)
    if type(list) ~= 'table' or #list == 0 then
      bad[#bad + 1] = b.name .. ' is not a name'
    elseif base ~= list[1] then
      bad[#bad + 1] = b.name .. "'s default is not the first of its list"
    elseif base.name ~= b.name or base.type ~= b.type then
      bad[#bad + 1] = b.name .. "'s default is " .. tostring(base.name) .. ' of type ' .. tostring(base.type) .. ', not ' .. b.type
    elseif type(d.itemBases) ~= 'table' or base.id == nil or d.itemBases[base.id] ~= base then
      bad[#bad + 1] = b.name .. "'s default is not data.itemBases[" .. tostring(base.id) .. ']'
    end
  end
  if #bad > 0 then return false, table.concat(bad, '; ') end
  return true, #(spec.bases or {}) .. ' bases found by name'
end

-- Every config option the bridge writes is one of ConfigOptions' vars, of its type, a list offering the value written.
function probes.configOptions(spec)
  local okList, varList = pcall(LoadModule, 'Modules/ConfigOptions')
  if not okList or type(varList) ~= 'table' then return false, 'Modules/ConfigOptions did not load: ' .. tostring(varList) end
  local byVar = {}
  for _, varData in ipairs(varList) do
    if type(varData) == 'table' and varData.var ~= nil then byVar[varData.var] = varData end
  end
  local bad = {}
  for _, o in ipairs(spec.options or {}) do
    local varData = byVar[o.var]
    if not varData then
      bad[#bad + 1] = o.var .. ' (' .. tostring(o.writer) .. ') is not an option'
    elseif o.type and varData.type ~= o.type then
      bad[#bad + 1] = o.var .. ' is a ' .. tostring(varData.type) .. ', not a ' .. o.type
    elseif o.value ~= nil then
      local offered = false
      for _, entry in ipairs(type(varData.list) == 'table' and varData.list or {}) do
        if entry.val == o.value then offered = true end
      end
      if not offered then bad[#bad + 1] = o.var .. "'s list doesn't offer " .. tostring(o.value) end
    end
  end
  if #bad > 0 then return false, table.concat(bad, '; ') end
  return true, #(spec.options or {}) .. ' options found'
end

-- The rune list the items tab builds once (the upvalue the overlay reads), or nil.
local function rune_list()
  local classes = _G.common and common.classes
  local itemsTab = classes and rawget(classes, 'ItemsTab')
  if type(itemsTab) ~= 'table' then
    pcall(LoadModule, 'Classes/ItemsTab')
    itemsTab = classes and rawget(classes, 'ItemsTab')
  end
  local fn = type(itemsTab) == 'table' and rawget(itemsTab, 'GetValidRunesForItem') or nil
  local found, value = upvalue(fn, 'runeModLines')
  return found and value or nil, fn
end

-- Every rune entry, and every entry of the items tab's rune list, carries the overlay's fields and no other.
function probes.runeFields(spec)
  local runes = game_data().itemMods and game_data().itemMods.Runes
  if type(runes) ~= 'table' then return false, 'data.itemMods.Runes is a ' .. type(runes) end
  local tally, count = {}, 0
  for name, slots in pairs(runes) do
    if type(slots) ~= 'table' then
      tally['a rune that is a ' .. type(slots)] = (tally['a rune that is a ' .. type(slots)] or 0) + 1
    else
      for _, mod in pairs(slots) do
        count = count + 1
        if type(mod) ~= 'table' then
          tally['a slot entry that is a ' .. type(mod)] = (tally['a slot entry that is a ' .. type(mod)] or 0) + 1
        else
          -- A line in its array part, or (PoB 0.24) only Bonded ones.
          if type(mod[1]) ~= 'string' and not (type(mod.bonded) == 'table' and type(mod.bonded[1]) == 'string') then tally['no line'] = (tally['no line'] or 0) + 1 end
          tally_fields(mod, spec.entry or {}, tally)
        end
      end
    end
  end
  if count == 0 then return false, 'data.itemMods.Runes has no entry' end
  local listTally, listCount = {}, 0
  local list = rune_list()
  if type(list) == 'table' then
    for _, e in ipairs(list) do
      -- PoB's first entry is its "None" choice, which carries no rune.
      if type(e) == 'table' and e.name ~= 'None' then
        listCount = listCount + 1
        tally_fields(e, spec.listEntry or {}, listTally)
      end
    end
  end
  local problems = {}
  if next(tally) then problems[#problems + 1] = 'Runes entries: ' .. tally_text(tally) end
  -- A list the probe can't reach is upvalue.runeModLines' failure, not this one's.
  if type(list) == 'table' and listCount == 0 then
    problems[#problems + 1] = 'the rune list has no entry'
  elseif next(listTally) then
    problems[#problems + 1] = 'rune list entries: ' .. tally_text(listTally)
  end
  if #problems > 0 then return false, table.concat(problems, '; ') end
  if type(list) ~= 'table' then return true, count .. ' Runes entries carry the overlay\'s fields (the rune list not reached: upvalue.runeModLines)' end
  return true, count .. ' Runes entries and ' .. listCount .. ' rune list entries carry the overlay\'s fields'
end

-- Each debug.getupvalue read resolves to a value of a type the bridge takes.
local upvalueReads = {}

-- The named upvalue of `fn`, or of the function it wraps: each wrapper reached through an upvalue named in `via` (in
-- the list's order, as Compile.lua's invalid_options follows SHOWN_WRAPPERS). Found, value.
local function upvalue_via(fn, wanted, via)
  for _ = 1, #via + 1 do
    local ok, value = upvalue(fn, wanted)
    if ok then return ok, value end
    local wrapped = nil
    for _, name in ipairs(via) do
      local okWrap, inner = upvalue(fn, name)
      if okWrap and type(inner) == 'function' then wrapped = inner break end
    end
    if wrapped == nil then return false, nil end
    fn = wrapped
  end
  return false, nil
end

-- Compile.lua's invalid_options: `innerShown` on each conditional option's control.shown, through the wrappers the
-- read names (`via`: PoB 0.24 keeps the shown it wraps for collapsible sections as eligibleShown, U-6).
function upvalueReads.innerShown(read)
  local ct = build.configTab
  if type(ct) ~= 'table' or type(ct.varControls) ~= 'table' then return false, 'build.configTab.varControls is missing' end
  local okList, varList = pcall(LoadModule, 'Modules/ConfigOptions')
  if not okList or type(varList) ~= 'table' then return false, 'Modules/ConfigOptions did not load' end
  local conditional, found, missing = 0, 0, {}
  local seen = {}
  for _, varData in ipairs(varList) do
    local gated = false
    for k in pairs(type(varData) == 'table' and varData or {}) do
      if type(k) == 'string' and k:match('^if%u') then gated = true end
    end
    -- PoB wraps `shown` (keeping the gate as innerShown) on every option but those hidden when invalid.
    if gated and varData.var and not varData.hideIfInvalid and not seen[varData.var] and ct.varControls[varData.var] then
      seen[varData.var] = true
      conditional = conditional + 1
      local ok, value = upvalue_via(ct.varControls[varData.var].shown, read.id, type(read.via) == 'table' and read.via or {})
      if ok and type_in(value, read.types) then found = found + 1 else missing[#missing + 1] = varData.var end
    end
  end
  if conditional == 0 then return false, 'no conditional option has a control' end
  if #missing > 0 then
    table.sort(missing)
    return false, #missing .. ' of ' .. conditional .. ' conditional options have no ' .. read.id .. ' upvalue of type '
      .. table.concat(read.types, ' or ') .. ' (' .. table.concat(missing, ', ', 1, math.min(5, #missing)) .. (#missing > 5 and ', …' or '') .. ')'
  end
  return true, found .. ' conditional options read ' .. read.id
end

-- Overlay.lua's runeList: `runeModLines` on ItemsTabClass.GetValidRunesForItem.
function upvalueReads.runeModLines(read)
  local _, fn = rune_list()
  if type(fn) ~= 'function' then return false, 'ItemsTabClass.GetValidRunesForItem is missing' end
  local ok, value = upvalue(fn, read.id)
  if not ok then return false, 'GetValidRunesForItem has no ' .. read.id .. ' upvalue' end
  if not type_in(value, read.types) then return false, read.id .. ' is a ' .. type(value) .. ', not a ' .. table.concat(read.types, ' or ') end
  return true, read.id .. ' is a ' .. type(value) .. ' of ' .. #value .. ' entries'
end

-- FinishQuery's callback receives the shape Trade.lua decodes.
function probes.finishQuery(spec)
  local Util = dofile(REPO .. '/pob-api/API/Util.lua')
  local slot = build.itemsTab.slots[spec.slot]
  if not slot then return false, 'the build has no slot ' .. tostring(spec.slot) end
  local weight
  for _, entry in ipairs(data.powerStatList or {}) do
    if entry.stat == 'FullDPS' then weight = { stat = entry.stat, label = entry.label, transform = entry.transform, weightMult = 1 } end
  end
  if not weight then return false, "data.powerStatList has no FullDPS" end
  build.calcsTab:BuildOutput()
  local gen = Util.construct('TradeQueryGenerator', { itemsTab = build.itemsTab })
  gen.lastMaxPrice, gen.lastMaxPriceTypeIndex, gen.lastMaxLevel = nil, nil, nil
  gen.tradeTypeIndex = 1
  local got
  gen.requesterContext = {}
  gen.requesterCallback = function(...)
    got = { n = select('#', ...), ... }
  end
  gen.calcContext = {}
  gen:StartQuery(slot, { statWeights = { weight }, includeCorrupted = true, includeMirrored = true, includeRunes = false })
  local co = gen.calcContext.co
  if not co then return false, 'StartQuery started no generation for ' .. spec.slot end
  while coroutine.status(co) ~= 'dead' do
    local okResume, err = coroutine.resume(co, gen)
    if not okResume then return false, 'the generation failed: ' .. tostring(err) end
  end
  gen.calcContext.co = nil
  gen:FinishQuery()
  if not got then return false, 'the callback was not called' end
  local query, errMsg = got[2], got[3]
  if type(query) ~= 'table' then return false, 'the callback received a ' .. type(query) .. ' for the query, not a table' end
  if errMsg ~= nil and type(errMsg) ~= 'string' then return false, 'the callback received a ' .. type(errMsg) .. ' for the error' end
  if query.query ~= nil then return false, 'the query table is a search body (it holds query), not the query' end
  if type(query.filters) ~= 'table' then return false, 'the query has no filters table' end
  local stats = query.stats
  if type(stats) ~= 'table' or type(stats[1]) ~= 'table' or type(stats[1].filters) ~= 'table' then return false, 'the query has no stats[1] with filters' end
  if type(stats[1].value) ~= 'table' or type(stats[1].value.min) ~= 'number' then return false, 'the query\'s stats[1] has no value.min' end
  -- No filter count: the generator's order over pairs() isn't stable between processes (D-55), and two runs agree.
  return true, 'a query table with a weighted stats group' .. (errMsg and (', and the error ' .. errMsg) or '')
end

local shapes = nil
if SHAPES then
  shapes = {}
  local function record(id, fn, spec)
    local okRun, ok, detail = pcall(fn, spec)
    if not okRun then
      shapes[id] = { ok = false, detail = 'the probe failed: ' .. tostring(ok) }
    else
      shapes[id] = { ok = ok == true, detail = tostring(detail) }
    end
  end
  for _, id in ipairs({ 'itemBasesByName', 'configOptions', 'runeFields' }) do
    if type(SHAPES[id]) == 'table' then record(id, probes[id], SHAPES[id]) end
  end
  for _, read in ipairs(type(SHAPES.upvalues) == 'table' and SHAPES.upvalues.reads or {}) do
    local fn = upvalueReads[read.id]
    if fn then
      record('upvalue.' .. read.id, fn, read)
    else
      shapes['upvalue.' .. tostring(read.id)] = { ok = false, detail = 'the probe has no check for this upvalue' }
    end
  end
  if type(SHAPES.finishQuery) == 'table' then record('finishQuery', probes.finishQuery, SHAPES.finishQuery) end
end

local out = {
  version = _G.launch and launch.versionNumber or json.null,
  build = buildName or json.null,
  symbols = results,
  stderr = printed_counts(),
  shapes = shapes,
}
local f = io.open(outPath, 'wb')
if not f then fail('cannot write ' .. outPath) end
f:write(json.encode(out, { indent = true }))
f:write('\n')
f:close()
os.exit(0)
