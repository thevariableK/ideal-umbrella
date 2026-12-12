-- usage: luajit tojson.lua <runtime/lua dir> <tree.lua> <out.json>
package.path = arg[1] .. "/?.lua;" .. package.path
local json = require("dkjson")
local t0 = os.clock()
local tree = dofile(arg[2])
local t1 = os.clock()
-- nodes is a table keyed by integer ids (and maybe "root"); convert keys to strings
local nodes = {}
for id, n in pairs(tree.nodes) do nodes[tostring(id)] = n end
local out = { classes = tree.classes, nodes = nodes, groups = tree.groups, jewelSlots = tree.jewelSlots, constants = tree.constants, tree = tree.tree }
local s = json.encode(out)
local t2 = os.clock()
local f = io.open(arg[3], "wb"); f:write(s); f:close()
io.stderr:write(string.format("load %.3fs encode %.3fs bytes %d\n", t1 - t0, t2 - t1, #s))
