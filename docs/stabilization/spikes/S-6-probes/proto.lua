-- Compare the bridge-compiled fixture with the prototype writer's file(s), loadout by loadout.
-- Env: PROBE_FILES (the fixture first, then writer.mjs outputs, joined by ;).
dofile(os.getenv('PROBE_LIB'))
local files = L.split(os.getenv('PROBE_FILES'), ';')
local res = {}
local function measure(xml, name)
  L.load(xml:gsub('characterLevelAutoMode="true"', 'characterLevelAutoMode="false"'), name)
  local per = {}
  for _, n in ipairs(L.loadouts()) do
    build.itemsTab.lastWeaponFlagState = nil
    build:SetActiveLoadout(build:GetLoadoutByName(n))
    L.rebuild()
    local items = {}
    for _, s in ipairs({ 'Weapon 1', 'Weapon 2', 'Weapon 1 Swap', 'Weapon 2 Swap' }) do
      local sel = build.itemsTab.activeItemSet[s] and build.itemsTab.activeItemSet[s].selItemId or 0
      local it = build.itemsTab.items[sel]
      items[#items + 1] = s .. '=' .. (it and it.name or '-')
    end
    local alloc = 0
    for _ in pairs(build.spec.allocNodes) do alloc = alloc + 1 end
    per[n] = { keys = L.keys(), groups = L.groups(), items = items, alloc = alloc, main = build.mainSocketGroup }
  end
  return per
end
for i, f in ipairs(files) do res[i] = { file = f, per = measure(L.readf(f), 'f' .. i) } end
return res
