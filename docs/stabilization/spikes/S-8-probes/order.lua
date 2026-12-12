-- Does a plain-table copy of an integer-keyed hash table iterate in the same pairs order as the original?
math.randomseed(7)
local ids, seen = {}, {}
while #ids < 4914 do local k = math.random(1, 65535); if not seen[k] then seen[k] = true; ids[#ids+1] = k end end
local orig = {}
for _, k in ipairs(ids) do orig[k] = { id = k } end
local function order(t) local o = {} for k in pairs(t) do o[#o+1] = k end return o end
local function same(a, b) local d = 0 for i = 1, #a do if a[i] ~= b[i] then d = d + 1 end end return d end
local o1 = order(orig)
local copy = {} for k, v in pairs(orig) do copy[k] = { id = v.id } end
print('copy in pairs order: positions differing', same(o1, order(copy)))
local copy2 = {} local s = {} for k in pairs(orig) do s[#s+1] = k end table.sort(s) for _, k in ipairs(s) do copy2[k] = true end
print('copy in sorted order: positions differing', same(o1, order(copy2)))
