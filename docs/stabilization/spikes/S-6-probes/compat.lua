-- Q3: does PoB's promise to load old files hold? For each file: (A) the file as written (v0.23.1 output), (B) the same
-- content hand-rewritten in v0.25.0's forms (weaponSet=, <CustomModifierBlock>), the stand-in for a TS writer, and (C)
-- PoB's own re-save of A, reloaded. Each loadout's figures and state are read after selecting it and recalculating.
-- Env: PROBE_FILES (files joined by ;); PROBE_TREE=new runs B and C (on the old pin only A is measured).
-- Known miss: A and C are both loaded by the same pin, so a form that pin reads differently compares equal (see S-6).
dofile(os.getenv('PROBE_LIB'))
local files = L.split(os.getenv('PROBE_FILES'), ';')
local NEW = os.getenv('PROBE_TREE') == 'new'

local function xml_unescape_attr(s) return s end

-- v0.25.0's own forms for the two migrated legacy shapes.
local function native(xml)
  xml = xml:gsub('useSecondWeaponSet="true"', 'weaponSet="2"'):gsub('useSecondWeaponSet="false"', 'weaponSet="1"')
  xml = xml:gsub('<Input name="customMods" string="(.-)"/>', function(text)
    return '<CustomModifierBlock title="Default" enabled="true">' .. text .. '</CustomModifierBlock>'
  end)
  return xml
end

local function state()
  local s = {}
  local spec = build.spec
  s.treeVersion = spec and spec.treeVersion
  local n = 0
  for _ in pairs(spec and spec.allocNodes or {}) do n = n + 1 end
  s.alloc = n
  local set = build.itemsTab.activeItemSet
  s.weaponSet = set and set.weaponSet
  s.useSecond = set and tostring(set.useSecondWeaponSet)
  s.envWeaponSet = build.calcsTab.mainEnv and build.calcsTab.mainEnv.weaponSet
  local ct = build.configTab
  local cs = ct.configSets[ct.activeConfigSetId]
  s.inputCustomMods = cs and cs.input.customMods
  if cs and cs.customModsList then
    local b = {}
    for _, blk in ipairs(cs.customModsList) do b[#b + 1] = (blk.title or '?') .. '|' .. tostring(blk.enabled) .. '|' .. (blk.text or '') end
    s.customBlocks = b
  end
  s.groups = L.groups()
  return s
end

local function measure(xml, name)
  L.load(xml, name)
  local per = {}
  local names = L.loadouts()
  if #names == 0 then
    L.rebuild()
    per['(only)'] = { keys = L.keys(), state = state() }
  else
    for _, n in ipairs(names) do
      build:SetActiveLoadout(build:GetLoadoutByName(n))
      L.rebuild()
      per[n] = { keys = L.keys(), state = state() }
    end
  end
  return per
end

local function cmp(a, b)
  local out = {}
  for n, x in pairs(a) do
    local y = b[n]
    if not y then out[n] = 'missing loadout' else
      local d = L.diff(x.keys, y.keys)
      local sd = {}
      for _, f in ipairs({ 'treeVersion', 'alloc', 'weaponSet', 'useSecond', 'envWeaponSet', 'inputCustomMods' }) do
        if tostring(x.state[f]) ~= tostring(y.state[f]) then sd[#sd + 1] = f .. ':' .. tostring(x.state[f]) .. '->' .. tostring(y.state[f]) end
      end
      if table.concat(x.state.groups, '\n') ~= table.concat(y.state.groups, '\n') then sd[#sd + 1] = 'groups differ' end
      if table.concat(x.state.customBlocks or {}, '\n') ~= table.concat(y.state.customBlocks or {}, '\n') then sd[#sd + 1] = 'customBlocks differ' end
      out[n] = { figures = d, state = sd }
    end
  end
  return out
end

local res = {}
for _, f in ipairs(files) do
  local xml = L.readf(f):gsub('characterLevelAutoMode="true"', 'characterLevelAutoMode="false"')
  local r = { file = f:match('fixtures/(.*)$') or f }
  local ok, err = pcall(function()
    r.A = measure(xml, 'A')
    if NEW then
      local nx = native(xml)
      r.nativeChanged = nx ~= xml
      r.B = measure(nx, 'B')
      L.load(xml, 'A')
      local saved = L.export()
      r.savedHasLegacy = { useSecond = saved:find('useSecondWeaponSet', 1, true) ~= nil,
        inputCustomMods = saved:find('name="customMods"', 1, true) ~= nil,
        blocks = select(2, saved:gsub('<CustomModifierBlock', '')), weaponSetAttr = select(2, saved:gsub(' weaponSet="', '')) }
      r.C = measure(saved:gsub('characterLevelAutoMode="true"', 'characterLevelAutoMode="false"'), 'C')
      r.AvsB = cmp(r.A, r.B)
      r.AvsC = cmp(r.A, r.C)
    end
  end)
  if not ok then r.error = tostring(err) end
  res[#res + 1] = r
end
return res
