-- scripts/pob-reads.lua: the ratchet's scanner (D-533, C-71, amendment 17 §10 and Appendix A.6), from spike S-6's
-- bytecode scanner (docs/stabilization/spikes/S-6-probes/bcscan.lua).
--
--   luajit scripts/pob-reads.lua [--names] <root> <file.lua>...
--
-- Each <file> (a path relative to <root>, with forward slashes) is compiled with loadfile, never run, and its bytecode
-- walked, every nested function included. Two counts per file:
--   globals  each read of a global by name (a GGET) that isn't one of Lua 5.1's or LuaJIT's own (STANDARD below): in
--            the bridge, a read of PoB's globals (`build`, `main`, `data`, `SkillType`, `copyTable`, …);
--   _G       each read of `_G` itself: `_G.x` (a GGET of `_G`, then a TGETS of x), `_G[x]`, and `rawget(_G, 'x')` (a
--            GGET of `rawget`, then one of `_G`), the forms the globals count can't see (S-6 S3 §1).
-- A write of a global (GSET) isn't a read and isn't counted; nor is a field of a local or an upvalue (`local b = build`
-- counts once, where it reads `build`).
--
-- Prints JSON to stdout: { "modules": { "<file>": { "globals": n, "_G": n } } }, files in the order given; with
-- `--names`, each module also gets "names": { "<global>": n } for the globals count. Exit 0, or 1 when a file can't be
-- compiled (on stderr). scripts/pob-reads.mjs runs it on every module of pob-api/ and compares the counts with
-- tests/fixtures/pob-reads.json.

local jutil = require('jit.util')
local bit = require('bit')

-- Lua 5.1's and LuaJIT's own globals: a read of any other name is a read of what PoB (or its runtime) defines.
local STANDARD = {}
for name in ([[
  _G _VERSION arg assert collectgarbage coroutine debug dofile error gcinfo getfenv getmetatable io ipairs jit load
  loadfile loadstring math module newproxy next os package pairs pcall print rawequal rawget rawset require select
  setfenv setmetatable string table tonumber tostring type unpack xpcall bit
]]):gmatch('%S+') do STANDARD[name] = true end

-- Each opcode is read from a one-instruction function, so the numbers follow the LuaJIT build (S-6: GGET 54 there).
local function opof(src)
  local f = assert(loadstring(src))
  local child = jutil.funck(f, -1)
  return bit.band(jutil.funcbc(child, 1), 0xff)
end
local GGET = opof('local function f() return foo end')

local function walk(fn, counts)
  local info = jutil.funcinfo(fn)
  local pc = 1
  while true do
    local ins = jutil.funcbc(fn, pc)
    if not ins then break end
    if bit.band(ins, 0xff) == GGET then
      local name = jutil.funck(fn, -bit.rshift(ins, 16) - 1)
      if name == '_G' then
        counts._G = counts._G + 1
      elseif not STANDARD[name] then
        counts.globals = counts.globals + 1
        counts.names[name] = (counts.names[name] or 0) + 1
      end
    end
    pc = pc + 1
  end
  for i = 1, info.gcconsts or 0 do
    local k = jutil.funck(fn, -i)
    if type(k) == 'proto' then walk(k, counts) end
  end
end

local function quote(s)
  return '"' .. tostring(s):gsub('[%c"\\]', function(c)
    if c == '"' then return '\\"' elseif c == '\\' then return '\\\\' end
    return string.format('\\u%04x', c:byte())
  end) .. '"'
end

local names, root = false, nil
local files = {}
for i = 1, #arg do
  if arg[i] == '--names' then
    names = true
  elseif root == nil then
    root = arg[i]
  else
    files[#files + 1] = arg[i]
  end
end
if root == nil or #files == 0 then
  io.stderr:write('usage: luajit scripts/pob-reads.lua [--names] <root> <file.lua>...\n')
  os.exit(1)
end

local out = {}
for _, file in ipairs(files) do
  local fn, err = loadfile(root .. '/' .. file)
  if not fn then
    io.stderr:write('[pob-reads] ' .. file .. ' does not compile: ' .. tostring(err) .. '\n')
    os.exit(1)
  end
  local counts = { globals = 0, _G = 0, names = {} }
  walk(fn, counts)
  local entry = '    ' .. quote(file) .. ': { "globals": ' .. counts.globals .. ', "_G": ' .. counts._G
  if names then
    local keys = {}
    for k in pairs(counts.names) do keys[#keys + 1] = k end
    table.sort(keys)
    local parts = {}
    for _, k in ipairs(keys) do parts[#parts + 1] = quote(k) .. ': ' .. counts.names[k] end
    entry = entry .. ', "names": { ' .. table.concat(parts, ', ') .. ' }'
  end
  out[#out + 1] = entry .. ' }'
end
io.write('{\n  "modules": {\n', table.concat(out, ',\n'), '\n  }\n}\n')
os.exit(0)
