-- Load-and-calculate time, boss-variant reload time, in-place boss flip time, loadout switch time, export time.
-- Env: PROBE_FILES (files joined by ;), PROBE_N (runs per figure, default 7), PROBE_MANUAL=1 to load in manual level mode.
dofile(os.getenv('PROBE_LIB'))
local files = L.split(os.getenv('PROBE_FILES'), ';')
local N = tonumber(os.getenv('PROBE_N') or '7')
local out = {}

-- Put `<Input name="enemyIsBoss" string="Pinnacle"/>` into the active config set (a boss-measure variant file).
local function boss_variant(xml)
  local active = xml:match('<Config[^>]-activeConfigSet="(%d+)"') or '1'
  xml = xml:gsub('<Input name="enemyIsBoss"[^>]*/>', '')
  local n
  xml, n = xml:gsub('(<ConfigSet[^>]-id="' .. active .. '"[^>]->)', '%1\n<Input name="enemyIsBoss" string="Pinnacle"/>', 1)
  if n == 0 then error('no active ConfigSet ' .. active) end
  return xml
end

for _, f in ipairs(files) do
  local xml = L.readf(f)
  local autoXml = xml
  if os.getenv("PROBE_MANUAL") == "1" then xml = xml:gsub("characterLevelAutoMode=\"true\"", "characterLevelAutoMode=\"false\"") end
  local r = { file = f:match('fixtures/(.*)$') or f, bytes = #xml, load = {}, rebuild = {}, variantLoad = {}, flip = {},
    export = {} }
  -- Loads, each a full Build:Init and the first calculation.
  for i = 1, N do r.load[i] = L.round(L.load(xml, 'probe')) end
  local afterLoad = L.keys()
  L.rebuild()
  r.loadVsRebuild = L.diff(afterLoad, L.keys())
  L.load(xml, "probe")
  r.calculatedOnLoad = build.calcsTab.mainOutput ~= nil and build.calcsTab.mainOutput.Life ~= nil
  local t = L.now()
  r.keys = L.keys()
  r.readMs = L.round(L.now() - t)
  for i = 1, N do
    local t0 = L.now()
    L.rebuild()
    r.rebuild[i] = L.round(L.now() - t0)
  end
  for i = 1, N do
    local t0 = L.now()
    L.export()
    r.export[i] = L.round(L.now() - t0)
  end
  -- The boss measure as a file: load a variant with only enemyIsBoss set.
  local vxml = boss_variant(xml)
  for i = 1, N do r.variantLoad[i] = L.round(L.load(vxml, 'probe-v')) end
  r.variantKeys = L.keys()
  -- The boss measure in place, as Compile's with_config makes it: set the input, BuildModList, rebuild.
  L.load(xml, 'probe')
  local ct = build.configTab
  local cs = ct.configSets[ct.activeConfigSetId]
  for i = 1, N do
    local t0 = L.now()
    cs.input.enemyIsBoss = 'Pinnacle'
    ct:BuildModList()
    L.rebuild()
    r.flip[i] = L.round(L.now() - t0)
    if i == N then r.flipKeys = L.keys() end
    cs.input.enemyIsBoss = nil
    ct:BuildModList()
    L.rebuild()
  end
  r.variantVsFlip = L.diff(r.variantKeys, r.flipKeys)
  -- Loadouts: select each and calculate.
  local names = L.loadouts()
  r.loadouts = #names
  r.switch = {}
  for k, name in ipairs(names) do
    local lo = build:GetLoadoutByName(name)
    local t0 = L.now()
    build:SetActiveLoadout(lo)
    L.rebuild()
    r.switch[k] = L.round(L.now() - t0)
  end
  r.med = { load = L.median(r.load), rebuild = L.median(r.rebuild), variantLoad = L.median(r.variantLoad),
    flip = L.median(r.flip), export = L.median(r.export), switch = L.median(r.switch) }
  out[#out + 1] = r
end
return out
