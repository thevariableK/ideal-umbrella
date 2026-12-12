-- Shared helpers for spike S-6's engine probes (dofile'd by each probe through PROBE_LIB; run.mjs sets it).
local BuildOps = require('API.BuildOps')
L = {}
function L.readf(p) local f = assert(io.open(p, 'rb')) local s = f:read('*a') f:close() return s end
function L.writef(p, s) local f = assert(io.open(p, 'wb')) f:write(s) f:close() end
function L.now() return os.clock() * 1000 end
function L.split(s, sep)
  local out = {}
  for part in (s .. sep):gmatch('(.-)' .. sep:gsub('%p', '%%%0')) do if part ~= '' then out[#out + 1] = part end end
  return out
end
function L.median(t)
  local c = {}
  for i, v in ipairs(t) do c[i] = v end
  table.sort(c)
  local n = #c
  if n == 0 then return nil end
  if n % 2 == 1 then return c[(n + 1) / 2] end
  return (c[n / 2] + c[n / 2 + 1]) / 2
end
function L.round(v) return math.floor(v * 10 + 0.5) / 10 end
-- PoB's load, as Handlers.load_build_xml makes it (the raw call; the handler's checks are cheap).
function L.load(xml, name)
  launch.promptMsg = nil
  local t = L.now()
  loadBuildFromXML(xml, name or 'probe')
  local ms = L.now() - t
  if launch.promptMsg then error('load raised: ' .. tostring(launch.promptMsg)) end
  if build.targetVersion == nil then error('conversion popup') end
  return ms
end
function L.rebuild()
  wipeGlobalCache()
  build.buildFlag = true
  return BuildOps.get_main_output()
end
L.KEYS = { 'Life', 'EnergyShield', 'Mana', 'Spirit', 'SpiritUnreserved', 'TotalDPS', 'CombinedDPS', 'FullDPS', 'TotalEHP',
  'FireResist', 'ColdResist', 'LightningResist', 'ChaosResist', 'Str', 'Dex', 'Int', 'Evasion', 'Armour', 'MovementSpeedMod' }
function L.keys(out)
  local k = {}
  out = out or build.calcsTab.mainOutput or {}
  for _, f in ipairs(L.KEYS) do
    local v = out[f]
    if type(v) == 'number' and v == v and v ~= math.huge and v ~= -math.huge then k[f] = math.floor(v * 1000 + 0.5) / 1000 end
  end
  return k
end
function L.diff(a, b)
  local d = {}
  for f, v in pairs(a) do if b[f] ~= v then d[#d + 1] = f .. ':' .. tostring(v) .. '->' .. tostring(b[f]) end end
  for f, v in pairs(b) do if a[f] == nil then d[#d + 1] = f .. ':nil->' .. tostring(v) end end
  table.sort(d)
  return d
end
-- The loadouts PoB lists for the loaded build, by name.
function L.loadouts()
  build:SyncLoadouts()
  local names = {}
  local control = build.controls and build.controls.buildLoadouts
  for _, entry in ipairs(control and control.list or {}) do
    if type(entry) == 'string' and entry:sub(1, 4) ~= '^7^7' then names[#names + 1] = entry end
  end
  return names
end
function L.export()
  local xml, err = BuildOps.export_build_xml()
  if xml == nil then
    -- Some bridge versions return {xml=...}
    error('export failed: ' .. tostring(err))
  end
  return type(xml) == 'table' and (xml.xml or xml[1]) or xml
end
function L.groups()
  local g = {}
  for i, sg in ipairs(build.skillsTab.socketGroupList or {}) do
    local gems = {}
    for _, gem in ipairs(sg.gemList or {}) do gems[#gems + 1] = (gem.gemData and gem.gemData.name) or gem.nameSpec or '?' end
    g[#g + 1] = (sg.source and ('[' .. sg.source .. '] ') or '') .. (sg.label or '') .. ': ' .. table.concat(gems, ',')
      .. (sg.enabled and '' or ' (off)')
  end
  return g
end
return L
