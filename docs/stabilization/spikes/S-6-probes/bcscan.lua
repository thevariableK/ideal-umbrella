-- Walk the bytecode of each Lua file (loadfile, never run) and emit every global read/write
-- and every constant-string table key (t.k, t:k) with its line. Output TSV: file line kind name
-- Usage: luajit bcscan.lua <file.lua>... > bc.tsv   (e.g. pob-api/API/*.lua pob-api/bootstrap.lua)
-- It sees GGET of a name only: _G.x shows as GGET _G then TGETS x, and rawget(_G, 'x') as GGET rawget.
local jutil = require('jit.util')
local bit = require('bit')
local function opof(src)
  local f = assert(loadstring(src))
  local child = jutil.funck(f, -1)
  local ins = jutil.funcbc(child, 1)
  return bit.band(ins, 0xff), child
end
-- Each opcode is read from a one-instruction function, so the numbers follow the LuaJIT build.
local OP = {}
OP.GGET = opof('local function f() return foo end')
OP.GSET = opof('local function f(a) foo = a end')
OP.TGETS = opof('local function f(t) return t.abc end')
OP.TSETS = opof('local function f(t, a) t.abc = a end')
io.stderr:write(string.format('GGET=%d GSET=%d TGETS=%d TSETS=%d\n', OP.GGET, OP.GSET, OP.TGETS, OP.TSETS))
local function walk(fn, file, out)
  local info = jutil.funcinfo(fn)
  local pc = 1
  while true do
    local ins = jutil.funcbc(fn, pc)
    if not ins then break end
    local op = bit.band(ins, 0xff)
    local kind
    if op == OP.GGET then kind = 'GGET' elseif op == OP.GSET then kind = 'GSET'
    elseif op == OP.TGETS then kind = 'TGETS' elseif op == OP.TSETS then kind = 'TSETS' end
    if kind then
      local d = bit.rshift(ins, 16)
      local c = bit.band(bit.rshift(ins, 16), 0xff)
      local idx = (kind == 'GGET' or kind == 'GSET') and d or c
      local name = jutil.funck(fn, -idx - 1)
      local line = jutil.funcinfo(fn, pc).currentline
      out[#out + 1] = file .. '\t' .. tostring(line) .. '\t' .. kind .. '\t' .. tostring(name)
    end
    pc = pc + 1
  end
  for i = 1, info.gcconsts or 0 do
    local k = jutil.funck(fn, -i)
    if type(k) == 'proto' then walk(k, file, out) end
  end
end
local out = {}
for i = 1, #arg do
  local f = assert(loadfile(arg[i]))
  walk(f, arg[i], out)
end
io.write(table.concat(out, '\n'), '\n')
