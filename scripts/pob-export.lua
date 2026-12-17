-- scripts/pob-export.lua: the PoB2 data exporter (amendment 17 §6, D-529, C-67).
--
-- Run with cwd = a PoB checkout's src/, as the engine runs, with LUA_PATH and LUA_CPATH pointing at that checkout's
-- runtime/ as the bridge sets them:
--   luajit <repo>/scripts/pob-export.lua <outDir>
-- scripts/pob-export.mjs runs it as a one-shot child process, from temporary POB_DIRECTORY, XDG_STATE_HOME and TMPDIR
-- folders, then normalizes what it wrote (sorted keys, stable numbers) and manages the key. It is not the engine (D-59):
-- it boots the vanilla HeadlessWrapper on its own path, as scripts/pob-internals.lua does, with none of the bridge's
-- parse fixes or patches, and writes JSON with PoB's own loaders.
--
-- One file per section in <outDir>: meta.json, tree-<v>.json per version of treeVersionList, bases.json, gems.json,
-- skills.json, uniques.json, socketables.json, config-options.json, misc.json, quests.json; and sections.json, each
-- section's status: { "<name>": { "status": "ok", "count": <n> } | { "status": "failed", "error": "<why>" } }. Sections
-- are independent: one that fails is reported by name and the others are written. A boot that fails writes nothing and
-- exits 1 with `FAIL: <why>` on stdout.
--
-- POB_EXPORT_FAIL_SECTIONS (a comma list of section names) makes those sections fail, for the tests of the failure route.
--
-- Numbers are written with %.17g (exact for a double), integers as integers; the .mjs re-serializes them in JavaScript's
-- shortest round-trip form. Lua functions are left out; a table reached twice on one path (a cycle) fails its section.

local outDir = arg[1]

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

if not outDir then fail('usage: luajit pob-export.lua <outDir>') end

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

-- ---------------------------------------------------------------------------------------------------------------
-- PoB's loader, watched: HeadlessWrapper's _SimpleGraphic.def.lua defines the global LoadModule. A Data/Bases/ or
-- Data/Skills/ module returns a function that fills the table it is called with (`LoadModule("Data/Bases/" .. type)
-- (data.itemBases)` in Modules/Data.lua; PoB 0.24's convention, kept in 0.25). The watcher wraps that function so it
-- fills a proxy of the table: watching the assignments records every base definition in PoB's own load order, each
-- under its key (since PoB 0.25 GGG's base-type id, `Metadata/Items/...`), and the skill files each skill comes from. A
-- module that returns anything else (Data/Skills/SkillAssets, a table) is passed through.

local baseDefs = {}   -- { name = <PoB's key: the base-type id>, file, def } in load order
local skillFile = {}  -- skill id -> its Data/Skills file
do
  local function watched(orig)
    return function(fileName, ...)
      local baseFile = type(fileName) == 'string' and fileName:match('^Data/Bases/([%w_]+)')
      local skillsFile = type(fileName) == 'string' and fileName:match('^Data/Skills/([%w_]+)')
      -- Any other module is PoB's call as it is, every value it returns kept (Modules/ModParser returns two).
      if not (baseFile or skillsFile) then return orig(fileName, ...) end
      local loaded = orig(fileName, ...)
      if type(loaded) ~= 'function' then return loaded end
      return function(target, ...)
        if type(target) ~= 'table' then return loaded(target, ...) end
        local proxy = setmetatable({}, {
          __index = target,
          __newindex = function(_, k, v)
            if baseFile then
              baseDefs[#baseDefs + 1] = { name = k, file = baseFile, def = v }
            else
              skillFile[k] = skillsFile
            end
            target[k] = v
          end,
        })
        return loaded(proxy, ...)
      end
    end
  end
  setmetatable(_G, {
    __newindex = function(t, k, v)
      if k == 'LoadModule' and type(v) == 'function' then v = watched(v) end
      rawset(t, k, v)
    end,
  })
end

local okBoot, bootErr = pcall(dofile, 'HeadlessWrapper.lua')
setmetatable(_G, nil)
if not okBoot then fail('HeadlessWrapper.lua did not boot: ' .. tostring(bootErr)) end
if _G.main then main.disableDevAutoSave = true end
if type(_G.data) ~= 'table' then fail('PoB did not leave a global data table') end
if type(_G.main) ~= 'table' then fail('PoB did not leave a global main') end
if type(_G.treeVersionList) ~= 'table' then fail('PoB did not leave a global treeVersionList') end

-- ---------------------------------------------------------------------------------------------------------------
-- JSON

-- A table marked as an array is written `[]` when empty (an unmarked empty table is `{}`).
local ARRAY_MT = {}
local function array(t)
  return setmetatable(t or {}, ARRAY_MT)
end

local function is_integer(n)
  return n == math.floor(n) and n >= -9007199254740992 and n <= 9007199254740992
end

local function encode_number(n)
  if n ~= n or n == math.huge or n == -math.huge then return 'null' end
  if is_integer(n) then return string.format('%d', n) end
  return string.format('%.17g', n)
end

local ESCAPES = { ['"'] = '\\"', ['\\'] = '\\\\', ['\b'] = '\\b', ['\f'] = '\\f', ['\n'] = '\\n', ['\r'] = '\\r', ['\t'] = '\\t' }
local function encode_string(s)
  return '"' .. s:gsub('[%c"\\]', function(c)
    return ESCAPES[c] or string.format('\\u%04x', c:byte())
  end) .. '"'
end

local function key_string(k)
  if type(k) == 'number' then return encode_number(k) end
  return tostring(k)
end

-- A Lua value as JSON. A table whose keys are exactly 1..n is an array; an empty table is `{}` unless it is marked as
-- an array (`array`); any other table is an object with its keys as strings. Functions and userdata are left out of
-- objects and written as null in arrays.
local encode
encode = function(v, out, onPath)
  local t = type(v)
  if t == 'nil' then out[#out + 1] = 'null'
  elseif t == 'boolean' then out[#out + 1] = v and 'true' or 'false'
  elseif t == 'number' then out[#out + 1] = encode_number(v)
  elseif t == 'string' then out[#out + 1] = encode_string(v)
  elseif t == 'table' then
    if onPath[v] then error('a cycle in the data (a table reached twice on one path)') end
    onPath[v] = true
    local n, count = #v, 0
    for _ in pairs(v) do count = count + 1 end
    if count == 0 then
      out[#out + 1] = getmetatable(v) == ARRAY_MT and '[]' or '{}'
    elseif n > 0 and count == n then
      out[#out + 1] = '['
      for i = 1, n do
        if i > 1 then out[#out + 1] = ',' end
        local item = v[i]
        local it = type(item)
        if it == 'function' or it == 'userdata' or it == 'thread' then out[#out + 1] = 'null'
        else encode(item, out, onPath) end
      end
      out[#out + 1] = ']'
    else
      local keys = {}
      for k, item in pairs(v) do
        local it = type(item)
        if it ~= 'function' and it ~= 'userdata' and it ~= 'thread' and (type(k) == 'string' or type(k) == 'number') then
          keys[#keys + 1] = k
        end
      end
      table.sort(keys, function(a, b) return key_string(a) < key_string(b) end)
      out[#out + 1] = '{'
      for i, k in ipairs(keys) do
        if i > 1 then out[#out + 1] = ',' end
        out[#out + 1] = encode_string(key_string(k))
        out[#out + 1] = ':'
        encode(v[k], out, onPath)
      end
      out[#out + 1] = '}'
    end
    onPath[v] = nil
  else
    out[#out + 1] = 'null'
  end
end

local function to_json(v)
  local out = {}
  encode(v, out, {})
  return table.concat(out)
end

-- A plain copy of a data table: strings, numbers, booleans and tables of them, functions left out.
local function plain(v, depth)
  depth = depth or 0
  if depth > 40 then error('the data nests deeper than 40 levels') end
  local t = type(v)
  if t == 'table' then
    local c = {}
    for k, item in pairs(v) do
      local it = type(item)
      if (type(k) == 'string' or type(k) == 'number') and it ~= 'function' and it ~= 'userdata' and it ~= 'thread' then
        c[k] = plain(item, depth + 1)
      end
    end
    return c
  end
  return v
end

local function string_list(v)
  if type(v) ~= 'table' then return nil end
  local out = array()
  for _, s in ipairs(v) do if type(s) == 'string' then out[#out + 1] = s end end
  return out
end

local function sorted_keys(t)
  local keys = array()
  for k in pairs(t) do keys[#keys + 1] = k end
  table.sort(keys, function(a, b) return key_string(a) < key_string(b) end)
  return keys
end

local function count_keys(t)
  local n = 0
  for _ in pairs(t) do n = n + 1 end
  return n
end

-- SkillType numbers as names, one name per number on every run: the bridge's own inversion (pob-api/API/Util.lua's
-- skill_type_names, the v0.26.0 upgrade's U-2), which names a number two names share by its 1.0 name. Read from the
-- repository, as the utf8 fallback is; scripts/pob-export.json lists the file among the export's sources.
local skillTypeName = {}
if type(_G.SkillType) == 'table' then
  local okUtil, Util = pcall(dofile, REPO .. '/pob-api/API/Util.lua')
  if not okUtil then fail('pob-api/API/Util.lua: ' .. tostring(Util)) end
  skillTypeName = Util.skill_type_names(SkillType)
end
local function skill_type_names(set)
  if type(set) ~= 'table' then return nil end
  local out = array()
  for k, v in pairs(set) do
    if v == true and skillTypeName[k] then out[#out + 1] = skillTypeName[k] end
  end
  table.sort(out)
  return out
end
-- A support's requirement lists mix SkillType numbers and the words AND, OR, NOT, kept in order.
local function skill_type_expr(list)
  if type(list) ~= 'table' then return nil end
  local out = array()
  for _, v in ipairs(list) do
    if type(v) == 'number' then out[#out + 1] = skillTypeName[v] or tostring(v)
    elseif type(v) == 'string' then out[#out + 1] = v end
  end
  return out
end

-- ---------------------------------------------------------------------------------------------------------------
-- The sections

local sections = {}
local order = {}
local function section(name, fn)
  sections[name] = fn
  order[#order + 1] = name
end

-- meta: PoB's version, treeVersionList, the latest tree, and PoB's output keys (the keys of a blank build's main
-- output, with every name Modules/Calc*.lua assigns as `output.<Name> =` or `output["<Name>"] =`, and each damaging
-- ailment's `<Ailment>DPS`, which PoB 0.25 writes only as `output[ailment .. "DPS"] =`).
local DAMAGING_AILMENTS = { 'Bleed', 'Poison', 'Ignite' }
local function output_keys()
  local keys = {}
  local b = _G.build
  local mainOutput = b and b.calcsTab and b.calcsTab.mainOutput
  if type(mainOutput) == 'table' then
    for k in pairs(mainOutput) do if type(k) == 'string' then keys[k] = true end end
  end
  for _, file in ipairs({ 'CalcActiveSkill', 'CalcBreakdown', 'CalcDefence', 'CalcMirages', 'CalcOffence', 'CalcPerform',
                          'CalcSetup', 'CalcTriggers', 'CalcTools', 'Calcs' }) do
    local text = read_file('Modules/' .. file .. '.lua')
    if text then
      for name in text:gmatch('[^%w_%.]output%.([%a_][%w_]*)%s*=[^=]') do keys[name] = true end
      for name in text:gmatch('[^%w_%.]output%[%s*"([%a_][%w_]*)"%s*%]%s*=[^=]') do keys[name] = true end
      if text:find('[^%w_%.]output%[%s*ailment%s*%.%.%s*"DPS"%s*%]%s*=[^=]') then
        for _, ailment in ipairs(DAMAGING_AILMENTS) do keys[ailment .. 'DPS'] = true end
      end
    end
  end
  return sorted_keys(keys)
end

section('meta', function()
  local versionNumber = _G.launch and launch.versionNumber or nil
  return {
    pobVersion = versionNumber,
    treeVersionList = string_list(treeVersionList),
    latestTreeVersion = latestTreeVersion,
    outputKeys = output_keys(),
  }, 1
end)

-- tree-<v>: the passive tree through PoB's own loader (main:LoadTree), its nodes with links both ways (`out`, the
-- tree data's connections; `linked`, PoB's adjacency both ways), attribute options, recipes, classes and
-- ascendancies, and jewel sockets (PoB's `sockets`: every Socket node and every ascendancy notable that contains one).
local NODE_STRINGS = { name = true, icon = true, type = true, ascendancyName = true }
local NODE_LISTS = { recipe = true, classesStart = true, flavourText = true, reminderText = true }

local function option_entry(opt)
  local o = {}
  for k, v in pairs(opt) do
    local t = type(v)
    if k == 'stats' then o.stats = string_list(v)
    elseif k == 'id' and t == 'number' then o.id = v
    -- U-8 (the v0.25.0 upgrade): a 1_0 multiple-choice variant node's option is named by its effectId (PoB's
    -- SwitchVariantNode, the saved VariantOverride); an attribute option PoB v0.25.0 adds lists the nodes unlocking it.
    elseif k == 'effectId' and t == 'number' then o.effectId = v
    elseif k == 'unlockedBy' and t == 'table' then o.unlockedBy = plain(v)
    elseif t == 'string' and k ~= 'dn' and k ~= 'modKey' then o[k] = v
    elseif t == 'boolean' then o[k] = v
    end
  end
  return o
end

local function node_entry(node)
  local n = { id = node.id }
  for k, v in pairs(node) do
    local t = type(v)
    if t == 'boolean' then n[k] = v
    elseif NODE_STRINGS[k] and t == 'string' then n[k] = v
    elseif NODE_LISTS[k] and t == 'table' then n[k] = string_list(v)
    end
  end
  n.group = node.g
  n.orbit = node.o
  n.orbitIndex = node.oidx
  n.stats = string_list(node.sd) or array()
  if type(node.options) == 'table' then
    local opts = {}
    for k, opt in pairs(node.options) do
      if type(opt) == 'table' then opts[k] = option_entry(opt) end
    end
    n.options = opts
  end
  if type(node.unlockConstraint) == 'table' then n.unlockConstraint = plain(node.unlockConstraint) end
  -- `out` keeps the tree data's order (PoB's node.connections, each id once): the tree service builds its adjacency
  -- from it, and a path search's choice between equal paths follows that order.
  local out, seen = array(), {}
  for _, c in ipairs(node.connections or {}) do
    local id = type(c) == 'table' and c.id or c
    if type(id) == 'number' and not seen[id] then
      seen[id] = true
      out[#out + 1] = id
    end
  end
  n.out = out
  local linked, seenL = array(), {}
  for _, id in ipairs(node.linkedId or {}) do
    if not seenL[id] then
      seenL[id] = true
      linked[#linked + 1] = id
    end
  end
  table.sort(linked)
  n.linked = linked
  return n
end

local function tree_section(version)
  return function()
    local tree = main:LoadTree(version)
    if type(tree) ~= 'table' then error('main:LoadTree("' .. version .. '") returned nothing') end
    local nodes, count = {}, 0
    for id, node in pairs(tree.nodes) do
      if type(id) == 'number' and type(node) == 'table' then
        nodes[tostring(id)] = node_entry(node)
        count = count + 1
      end
    end
    local classes = array()
    for _, classId in ipairs(sorted_keys(tree.classes)) do
      local class = tree.classes[classId]
      local asc = array()
      for i, a in ipairs(class.ascendancies or {}) do
        asc[i] = { id = a.id, name = a.name, internalId = a.internalId, startNodeId = a.startNodeId }
      end
      classes[#classes + 1] = {
        name = class.name,
        integerId = class.integerId,
        startNodeId = class.startNodeId,
        base_str = class.base_str,
        base_dex = class.base_dex,
        base_int = class.base_int,
        ascendancies = asc,
      }
    end
    local sockets = array()
    for id in pairs(tree.sockets or {}) do sockets[#sockets + 1] = id end
    table.sort(sockets)
    return {
      version = version,
      display = treeVersions and treeVersions[version] and treeVersions[version].display or version,
      nodes = nodes,
      classes = classes,
      jewelSlots = plain(tree.jewelSlots or {}),
      jewelSockets = sockets,
    }, count
  end
end
for _, v in ipairs(treeVersionList) do section('tree-' .. v, tree_section(v)) end

-- The base files PoB ships but its Modules/Data.lua list (`itemTypes`) leaves out, so data.itemBases never holds
-- them: `traptool` (the 13 trap bases). The repository's readers took them from PoB's source before the export, and
-- the user chose to keep them (M-31's acceptance, 2026-12-14): they are loaded here through the same watched loader,
-- after PoB's own load, and each definition is marked `loadedByPoB = false`. A file PoB starts to load is skipped
-- (its definitions are already PoB's), as PoB v0.26.0 does `traptool`; a file a release removes is skipped too.
local UNLOADED_BASE_FILES = { 'traptool' }

-- PoB's order of the bases sharing a name (`pob:Modules/Data.lua#"data.itemBasesByName = { }"`): visible first, then by
-- required level, then by id; the first is the name's default (`pob:Modules/Data.lua#data.getItemBase`).
local function base_order(a, b)
  if not a.hidden ~= not b.hidden then return not a.hidden end
  local la, lb = (a.req and a.req.level) or 1, (b.req and b.req.level) or 1
  if la ~= lb then return la < lb end
  return a.id < b.id
end

-- bases: every definition PoB loads, under PoB's own key, GGG's base-type id (PoB 0.25 keys data.itemBases by it),
-- each with its display `name`, its `id`, `implicitLines` (PoB's split of `implicit`), its `file`, `loadedByPoB`, and
-- `default` when it is its name's default; byName lists each display name's ids in PoB's order, its default first
-- (`data.itemBasesByName`). Then the definitions of UNLOADED_BASE_FILES, `loadedByPoB = false`, each given an id and
-- implicitLines as PoB gives its own, and ordered within its name as PoB orders a name's bases. PoB v0.26.0 also lists
-- each old name of a base it renamed (data.renamedBases, `pob:Modules/Data.lua#"data.renamedBases = LoadModule"`) as
-- an alias of the new name's list, kept out of its base lists (`pob:Modules/Data.lua#"-- Old names resolve to the renamed base"`):
-- byName leaves those aliases out, and `renamed` maps each old name to its new one, so a reader resolves an old name
-- as PoB's ParseRaw does, never takes it for a base of its own (the v0.26.0 upgrade's U-4).
section('bases', function()
  if #baseDefs == 0 then error('no base definitions were seen loading (Data/Bases/ through LoadModule)') end
  local pobDefs = #baseDefs
  local loadedFiles = {}
  for _, d in ipairs(baseDefs) do loadedFiles[d.file] = true end
  for _, file in ipairs(UNLOADED_BASE_FILES) do
    if not loadedFiles[file] then
      local ok = pcall(function() LoadModule('Data/Bases/' .. file)({}) end)
      if not ok then
        -- A release without the file: nothing to add. Definitions recorded before the error are dropped.
        for i = #baseDefs, pobDefs + 1, -1 do
          if baseDefs[i].file == file then table.remove(baseDefs, i) end
        end
      end
    end
  end
  if type(data.itemBasesByName) ~= 'table' then error('PoB has no data.itemBasesByName (its by-name index of the bases)') end
  local byKey, count = {}, 0
  for i, d in ipairs(baseDefs) do
    local id = d.name
    if type(id) ~= 'string' then error('a base was defined under a ' .. type(id) .. ' key, not an id') end
    if byKey[id] then error('the base id "' .. id .. '" is defined twice (' .. byKey[id].file .. ', ' .. d.file .. ')') end
    if type(d.def) ~= 'table' or type(d.def.name) ~= 'string' then error('the base "' .. id .. '" has no name') end
    local loaded = i <= pobDefs
    if loaded and data.itemBases[id] ~= d.def then error('data.itemBases does not hold the base "' .. id .. '" its load defined') end
    local entry = plain(d.def)
    entry.id = id
    entry.implicitLines = array()
    for line in (d.def.implicit or ''):gmatch('[^\n]+') do entry.implicitLines[#entry.implicitLines + 1] = line end
    entry.file = d.file
    entry.loadedByPoB = loaded
    entry.default = false
    byKey[id] = entry
    count = count + 1
  end
  local renamed = {}
  for old, newName in pairs(type(data.renamedBases) == 'table' and data.renamedBases or {}) do
    if type(old) ~= 'string' or type(newName) ~= 'string' then error('data.renamedBases maps a ' .. type(old) .. ' to a ' .. type(newName)) end
    if data.itemBasesByName[old] ~= data.itemBasesByName[newName] or data.itemBasesByName[newName] == nil then
      error('data.renamedBases["' .. old .. '"]: PoB does not list it as an alias of "' .. newName .. '"')
    end
    renamed[old] = newName
  end
  local byName = {}
  for name, list in pairs(data.itemBasesByName) do
    if not renamed[name] then
      local ids = array()
      for _, base in ipairs(list) do
        if not (base.id and byKey[base.id]) then error('data.itemBasesByName["' .. tostring(name) .. '"] lists a base no watched load defined') end
        ids[#ids + 1] = base.id
      end
      byName[name] = ids
    end
  end
  for id in pairs(data.itemBases) do
    if not byKey[id] then error('data.itemBases has "' .. tostring(id) .. '", which no watched load defined') end
  end
  local extras = {}
  for i = pobDefs + 1, #baseDefs do
    local entry = byKey[baseDefs[i].name]
    extras[entry.name] = extras[entry.name] or {}
    table.insert(extras[entry.name], entry)
  end
  for name, list in pairs(extras) do
    table.sort(list, base_order)
    local ids = byName[name] or array()
    for _, entry in ipairs(list) do ids[#ids + 1] = entry.id end
    byName[name] = ids
  end
  for _, ids in pairs(byName) do byKey[ids[1]].default = true end
  return { byKey = byKey, byName = byName, renamed = renamed }, count
end)

-- gems: Data/Gems.lua as PoB loads it, each entry's own fields.
section('gems', function()
  local raw = LoadModule('Data/Gems')
  local gems = {}
  for id, g in pairs(raw) do gems[id] = plain(g) end
  return { gems = gems }, count_keys(gems)
end)

-- The string literals passed to a mod-list read (`:Sum(`, `:Flag(`, `:List(`, ...) anywhere in a skill data file
-- (D-336's call literals), as src/engine/pobSourceNames.ts' modListCallLiterals reads them.
local READ_METHODS = { 'Sum', 'More', 'Flag', 'Override', 'Max', 'Min', 'List', 'Tabulate', 'HasMod' }
local function quoted_literals(text, into)
  local i, len = 1, #text
  while i <= len do
    local c = text:sub(i, i)
    if c == '"' or c == "'" then
      local j = i + 1
      while j <= len do
        local cj = text:sub(j, j)
        if cj == c or cj == '\n' then break end
        j = j + (cj == '\\' and 2 or 1)
      end
      into[text:sub(i + 1, j - 1)] = true
      i = j + 1
    else
      i = i + 1
    end
  end
end
local function call_literals(text, into)
  local len = #text
  local pos = 1
  while true do
    local s, e
    for _, m in ipairs(READ_METHODS) do
      local ms, me = text:find(':' .. m .. '%s*%(', pos)
      if ms and (not s or ms < s) then s, e = ms, me end
    end
    if not s then break end
    local start = e + 1
    local i, depth = start, 1
    while i <= len and depth > 0 do
      local c = text:sub(i, i)
      if c == '"' or c == "'" then
        local j = i + 1
        while j <= len do
          local cj = text:sub(j, j)
          if cj == c or cj == '\n' then break end
          j = j + (cj == '\\' and 2 or 1)
        end
        i = j + 1
      else
        if c == '(' then depth = depth + 1 elseif c == ')' then depth = depth - 1 end
        i = i + 1
      end
    end
    local args = text:sub(start, depth == 0 and i - 2 or i - 1)
    quoted_literals(args, into)
    pos = e + 1
  end
end

-- skills: the fields the readers use (name, support, legacy, the skill types, whether it reserves Spirit), with the
-- skill file each comes from, and D-336's call literals.
section('skills', function()
  local skills, count = {}, 0
  for id, s in pairs(data.skills) do
    if type(id) == 'string' and type(s) == 'table' then
      local spiritFlat, spiritPercent, freeReservation = false, false, false
      for _, level in pairs(s.levels or {}) do
        if type(level) == 'table' then
          if level.spiritReservationFlat ~= nil then spiritFlat = true end
          if level.spiritReservationPercent ~= nil then spiritPercent = true end
          if level.reservationMultiplier == -100 then freeReservation = true end
        end
      end
      local hasReservation = false
      local reservationType = _G.SkillType and SkillType.HasReservation
      for _, set in ipairs({ s.skillTypes, s.addSkillTypes, s.minionSkillTypes }) do
        if type(set) == 'table' and reservationType and set[reservationType] then hasReservation = true end
      end
      skills[id] = {
        id = id,
        name = s.name,
        baseTypeName = s.baseTypeName,
        file = skillFile[id],
        support = s.support == true,
        legacy = s.legacy == true,
        hidden = s.hidden == true,
        color = s.color,
        skillTypes = skill_type_names(s.skillTypes),
        addSkillTypes = skill_type_names(s.addSkillTypes),
        minionSkillTypes = skill_type_names(s.minionSkillTypes),
        requireSkillTypes = skill_type_expr(s.requireSkillTypes),
        excludeSkillTypes = skill_type_expr(s.excludeSkillTypes),
        levelCount = #(s.levels or {}),
        spiritReservation = { flat = spiritFlat, percent = spiritPercent, free = freeReservation, hasReservationType = hasReservation },
        reservesSpirit = spiritFlat or spiritPercent or (hasReservation and not freeReservation),
      }
      count = count + 1
    end
  end
  local files, literals = {}, {}
  for _, f in pairs(skillFile) do files[f] = true end
  for _, f in ipairs(sorted_keys(files)) do
    local text = read_file('Data/Skills/' .. f .. '.lua')
    if not text then error('cannot read Data/Skills/' .. f .. '.lua') end
    call_literals(text, literals)
  end
  return { skills = skills, callLiterals = sorted_keys(literals) }, count
end)

-- uniques: data.uniques as PoB loads it, by its key (the item type, `race`, `generated`, `new`), each text whole with
-- its first line (the name) and second (the base).
section('uniques', function()
  local byType, count = {}, 0
  for kind, list in pairs(data.uniques) do
    if type(list) == 'table' then
      local entries = array()
      for i, text in ipairs(list) do
        if type(text) == 'string' then
          local lines = {}
          for l in text:gmatch('[^\r\n]+') do
            local t = l:gsub('^%s+', ''):gsub('%s+$', '')
            if t ~= '' then lines[#lines + 1] = t end
          end
          entries[#entries + 1] = { name = lines[1], base = lines[2], text = text }
          count = count + 1
        end
      end
      byType[kind] = entries
    end
  end
  return { byType = byType }, count
end)

-- socketables: Data/ModRunes.lua as PoB loads it: name -> slot key -> every field PoB's rune entry carries, the mod
-- lines (the entry's array part) as `lines`, and its Bonded lines (PoB 0.24 keeps them apart, `bonded = { <line>...,
-- statOrder = {...} }`) as `bonded = { lines, statOrder }`, without the `Bonded: ` prefix PoB shows them with. `order` lists
-- each [name, slot key] in the file's order, which the loaded table loses: the overlay's statOrder of a rune line is the
-- first one the file gives it (overlay.mjs). The file's entries are found by their lines (`\t["<name>"] = {`,
-- `\t\t["<slot>"] = {`); an entry the scan misses goes after them, sorted.
local function lua_unescape(s)
  return (s:gsub('\\(.)', '%1'))
end
section('socketables', function()
  local raw = LoadModule('Data/ModRunes')
  local out, count = {}, 0
  for name, slots in pairs(raw) do
    local entry = {}
    for slotKey, mod in pairs(slots) do
      if type(mod) == 'table' then
        local m = { lines = array() }
        for k, v in pairs(mod) do
          if type(k) == 'number' then
            if type(v) == 'string' then m.lines[k] = v end
          elseif k == 'bonded' and type(v) == 'table' then
            m.bonded = { lines = string_list(v), statOrder = plain(v.statOrder) }
          elseif type(v) ~= 'function' then
            m[k] = plain(v)
          end
        end
        entry[slotKey] = m
      end
    end
    out[name] = entry
    count = count + 1
  end
  local order, listed = array(), {}
  local text = read_file('Data/ModRunes.lua') or ''
  local current
  for line in text:gmatch('[^\r\n]+') do
    local name = line:match('^\t%["(.-)"%] = {$')
    local slot = line:match('^\t\t%["(.-)"%] = {$')
    if name then
      current = lua_unescape(name)
    elseif slot and current then
      slot = lua_unescape(slot)
      local key = current .. '\0' .. slot
      if out[current] and out[current][slot] and not listed[key] then
        listed[key] = true
        order[#order + 1] = array({ current, slot })
      end
    end
  end
  for _, name in ipairs(sorted_keys(out)) do
    for _, slot in ipairs(sorted_keys(out[name])) do
      if not listed[name .. '\0' .. slot] then order[#order + 1] = array({ name, slot }) end
    end
  end
  return { socketables = out, order = order }, count
end)

-- config-options: Modules/ConfigOptions.lua as ConfigTab loads it, in its order: each option's var, type, label, list,
-- defaults, placeholder and every gate key (`^if%u`), SkillType numbers as names; and the section each sits in. Not
-- visibility: what a gate means is ConfigTab code over the live build.
section('config-options', function()
  local list = LoadModule('Modules/ConfigOptions')
  if type(list) ~= 'table' then error('Modules/ConfigOptions returned no list') end
  local options, currentSection = array(), nil
  for _, entry in ipairs(list) do
    if type(entry) == 'table' then
      if entry.section and not entry.var then
        currentSection = entry.section
      elseif type(entry.var) == 'string' then
        local o = { var = entry.var, section = currentSection }
        for k, v in pairs(entry) do
          local t = type(v)
          if type(k) == 'string' and t ~= 'function' then
            if k == 'type' or k == 'label' or k:match('^default') or k:match('^placeholder') then
              o[k] = plain(v)
            elseif k == 'list' and t == 'table' then
              local items = array()
              for i, item in ipairs(v) do
                if type(item) == 'table' then items[i] = { val = item.val, label = item.label } end
              end
              o.list = items
            elseif k:match('^if%u') then
              if k == 'ifSkillType' then
                local names = array()
                for i, x in ipairs(type(v) == 'table' and v or { v }) do names[i] = skillTypeName[x] or x end
                o[k] = names
              else
                o[k] = plain(v)
              end
            end
          end
        end
        options[#options + 1] = o
      end
    end
  end
  return { options = options }, #options
end)

-- misc: Data/Misc.lua's tables (the monster tables among them) and data.costs, as PoB loads them.
section('misc', function()
  local tables = plain(LoadModule('Data/Misc'))
  tables.costs = plain(LoadModule('Data/Costs'))
  return { tables = tables }, count_keys(tables)
end)

-- quests: Data/QuestRewards.lua as PoB loads it, in its order.
section('quests', function()
  local rewards = plain(LoadModule('Data/QuestRewards'))
  return { rewards = rewards }, #rewards
end)

-- ---------------------------------------------------------------------------------------------------------------
-- Write

local forced = {}
for name in (os.getenv('POB_EXPORT_FAIL_SECTIONS') or ''):gmatch('[^,%s]+') do forced[name] = true end

local status = {}
for _, name in ipairs(order) do
  local ok, err = pcall(function()
    if forced[name] then error('made to fail (POB_EXPORT_FAIL_SECTIONS)', 0) end
    local value, count = sections[name]()
    local text = to_json(value)
    local f = io.open(outDir .. '/' .. name .. '.json', 'wb')
    if not f then error('cannot write ' .. outDir .. '/' .. name .. '.json') end
    f:write(text)
    f:close()
    status[name] = { status = 'ok', count = count }
  end)
  if not ok then
    -- This script's own path is machine-specific: the report names it by its file name.
    err = tostring(err):gsub('^[^\n]-pob%-export%.lua:', 'pob-export.lua:')
    status[name] = { status = 'failed', error = err }
    io.stderr:write('[pob-export] section ' .. name .. ' failed: ' .. tostring(err) .. '\n')
  end
end

local f = io.open(outDir .. '/sections.json', 'wb')
if not f then fail('cannot write ' .. outDir .. '/sections.json') end
f:write(to_json({ order = order, sections = status }))
f:close()
io.stdout:write('OK\n')
io.stdout:flush()
os.exit(0)
