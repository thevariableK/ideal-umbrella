-- API/Patches.lua
-- The bridge's function patches (C-60, D-509, amendment 16 §5): each corrects a PoB bug that changes our numbers or
-- breaks the pipeline, without modifying PoB's own files in vendor/. Data fixes (parse-cache entries) live in
-- API/ParseFixes.lua; this module holds the patches that wrap a PoB method.
--
-- Every patch is a wrap set on PoB's class table, `common.classes.<Class>` (`pob:Modules/Common.lua#newClass`[:83-87]), so it reaches
-- every instance and caller; its `revert` restores PoB's method. A class not yet loaded is loaded once with
-- LoadModule. A wrap refuses when the method it wraps is missing, so a renamed method fails loudly. Two kinds of target
-- aren't classes: PoB's build mode (PG-119) and a global function of PoB's host (PG-123), each wrapped the same way.
-- One patch wraps no function: PG-126 answers a key PoB reads from a data table that lacks it, through the table's
-- metatable, with the same apply and revert.
--
-- bootstrap.lua applies the list at step 5d, after the parse fixes (5c), before the server starts: each entry's
-- `apply` in its own pcall. A failure writes `[Patches] <pg> not applied: <error>` to stderr, the engine starts
-- without that patch, and the patch's retirement test then fails.
--
-- Each entry (Appendix A.3):
--   pg            its PoB gap (docs/build-guide/pob-gaps.md)
--   fingerprints  the PoB code it relies on, each { file, func, sha1 } (a function), { file, line, sha1 } (a data
--                 line) or { file, from, to, sha1 } (a block); checked by tests/static/patchFingerprints.test.ts and
--                 the upgrade script through scripts/patch-fingerprints.mjs, which says how each is cut and hashed
--   test          its retirement test, { file, case }: the case that turns the patch off and shows the pin's own code
--                 still has the bug; it holds only that assertion, and its title says to remove the entry when it fails
--   apply, revert set and remove the wrap
--   stub          (only while a unit hasn't built it) laid out, not applied
--
-- On a pin upgrade a patch retires only when its retirement test fails on that case; a changed fingerprint alone
-- means re-check the patch, never retire it (amendment 16 §4, step 7).
--
--   M.SWITCHED        the mark the compile sets on a PoB socket group it writes disabled but switched as needed
--   M.PATCHES         the list
--   M.wrap(c, m, f)   wraps PoB's method `m` of class `c` with f(pobMethod); returns the function that restores it
--   M.wrap_build_mode(m, f)   the same for a method of PoB's build mode (Modules/Build.lua's buildMode, not a class)
--   M.wrap_global(n, f)       the same for a global function of PoB's host (_SimpleGraphic.def.lua's ConPrintf)
--   M.DROPPED_FORMATS         PG-123's ConPrintf formats that are dropped, by format string
--   M.apply_all()     bootstrap's step 5d; returns { applied = {pg…}, failed = {{pg, error}…} }
--   M.apply(pg), M.revert(pg), M.applied()   one entry on or off, and which are on (for tests)
--   M.switched_group_count(groups)           PG-118's count of the groups marked switched
--   M.planner_set_list_empty(build)          PG-117's test: whether a build-planner export list would be empty
--   M.relist_loadouts(build)                 PG-119's relisting of PoB's loadout list (title-paired loadouts off the latest tree)

local M = {}

-- D-510, D-518: the field the compile sets on a PoB socket group it writes disabled because the plan switches it as
-- needed (`switch`, amendment 16 §14). PoB counts only enabled groups against the skill slots, but a skill switched
-- off in the game still fills its slot, so PG-118's wrap counts a marked group as if enabled. PoB doesn't save the
-- field, so a reload loses it and the compile sets it at every compile.
M.SWITCHED = 'pob2Switched'

-- PoB's class table `name`, loading its file once when it isn't loaded yet (as API/Lookup.lua loads Item).
local function class(name)
  local c = common.classes[name]
  if not c then
    LoadModule('Classes/' .. name)
    c = common.classes[name]
  end
  if type(c) ~= 'table' then error('PoB class ' .. name .. ' is not defined', 0) end
  return c
end

-- Wraps the method `method` that the table `t` (named `label` in errors) holds itself.
local function wrap_on(t, label, method, make)
  local pob = rawget(t, method)
  if type(pob) ~= 'function' then
    error('PoB method ' .. label .. '.' .. method .. ' is missing', 0)
  end
  local wrapped = make(pob)
  if type(wrapped) ~= 'function' then error('the wrap of ' .. label .. '.' .. method .. ' is not a function', 0) end
  t[method] = wrapped
  return function()
    if rawget(t, method) == wrapped then t[method] = pob end
  end
end

function M.wrap(className, method, make)
  return wrap_on(class(className), className, method, make)
end

-- PoB's build mode, `buildMode` (`pob:Modules/Build.lua#"local buildMode = new("ControlHost")"`): one table, made once
-- when PoB starts (main.modes.BUILD), whose methods every build load keeps, so a wrap on it reaches every build. PoB's
-- launch object is `__mainObject__` since v0.24.0 (K-27), `mainObject` before.
local function build_mode()
  local launch = rawget(_G, '__mainObject__') or rawget(_G, 'mainObject')
  local modes = type(launch) == 'table' and type(launch.main) == 'table' and launch.main.modes or nil
  local b = type(modes) == 'table' and modes.BUILD or rawget(_G, 'build')
  if type(b) ~= 'table' then error('PoB build mode is not loaded', 0) end
  return b
end

-- M.wrap_build_mode(m, f): wraps PoB's build-mode method `m` with f(pobMethod), as M.wrap a class's.
function M.wrap_build_mode(method, make)
  return wrap_on(build_mode(), 'buildMode', method, make)
end

-- M.wrap_global(name, f): wraps PoB's global function `name` (one its host defines, such as ConPrintf) with
-- f(pobFunction), as M.wrap a class's method. PoB's modules call such a global by name, so the wrap reaches every caller.
function M.wrap_global(name, make)
  return wrap_on(_G, 'global', name, make)
end

-- PG-109's helpers: whether an <Item> node's text carries a `{range:` tag, and a copy of the node without its
-- <ModRange> children. PoB's XML nodes (runtime/lua/xml.lua) hold `elem`, `attrib`, `empty` and their children in
-- order, the item's text as a string child.
local function item_text_has_range(node)
  for _, child in ipairs(node) do
    if type(child) == 'string' and child:find('{range:', 1, true) then return true end
  end
  return false
end

local function without_mod_ranges(node)
  local out = { elem = node.elem, attrib = node.attrib, empty = node.empty }
  for _, child in ipairs(node) do
    if not (type(child) == 'table' and child.elem == 'ModRange') then out[#out + 1] = child end
  end
  return out
end

-- PG-109 (D-511, amendment 16 §7): a saved item's ranged rolls move to other lines. PoB's save writes each line's
-- roll twice: as the `{range:<r>}` tag on the item text's line (`pob:Classes/Item.lua#"if modLine.range and line:match("`[:2098-2100]) and as a <ModRange>,
-- numbered by position across the enchant, rune, implicit and explicit lines (`pob:Classes/ItemsTab.lua#"local id = #item.buffModLines"`[:1378-1402]); its load
-- sets each <ModRange> roll over the text's, by the same count
-- (`pob:Classes/ItemsTab.lua#"for _, list in ipairs{ item.buffModLines"`), so a roll lands on another line whenever the
-- lists' order at the load differs from the save's. Until v0.26.0 the load skipped the rune lines, so on an item with
-- rune lines each roll landed that many lines further down; v0.26.0's load counts them (the only change to Load), so
-- PoB's own save and load on one release now agree. But PoB orders an item's explicit lines by their stat order
-- (`pob:Classes/Item.lua#sortCraftedModLines`, `pob:Classes/Item.lua#"modLine.order = uniqueModStatOrder.exact[exactLine]"`), which is game data: 1.0's renumbered it
-- (Liminal Coil's per-curse lines, `pob:Data/ModItemExclusive.lua#UniqueSpellDamageAsExtraChaosPerCurse1`, 9306 in v0.25.0,
-- 924 now, moved ahead of its Spell Damage and Cast Speed), so a file an earlier release saved loads with its rolls on
-- other lines. Both sides are wrapped:
-- - the save: PoB's own Save, then every <Item> it built loses its <ModRange> children, so every file the engine
--   composes (export_build_xml's: the compile's files, the saved builds, export_build with notes, the snapshots, the
--   tree-state reads) carries each roll once, in the text, which an unpatched PoB reads right on its first open;
-- - the load: every <Item> whose text carries a `{range:` tag loses its <ModRange> children before PoB's own Load,
--   so the rolls come from the text on every load, reload, temporary load and snapshot restore. An item with no
--   `{range:` tag (an older PoB's, whose rolls live only in <ModRange>) loads as before. The load gets a copy of
--   the <Items> node; PoB's parsed node is left as it was.
local restorePG109
local PG109 = {
  pg = 'PG-109',
  fingerprints = {
    { file = 'Classes/ItemsTab.lua',
      func = 'function ItemsTabClass:Load(xml, dbFileName)',
      sha1 = '5a34fcdcdf73032afccebec2c7fbd301ef4a49a4' },
    { file = 'Classes/ItemsTab.lua',
      func = 'function ItemsTabClass:Save(xml)',
      sha1 = '5d2bb31e47d84e8f18ac3d397df6622bcb9d5f78' },
  },
  test = { file = 'tests/integration/pg109.test.ts',
    case = "with both wraps reverted, PoB's own load of the wand an earlier PoB saved moves its rolls onto other lines (if this fails, PoB no longer moves a saved item's rolls: remove PG-109's entry from pob-api/API/Patches.lua)" },
  apply = function()
    local restoreSave = M.wrap('ItemsTab', 'Save', function(pob)
      return function(self, xml, ...)
        pob(self, xml, ...)
        for i, child in ipairs(xml) do
          if type(child) == 'table' and child.elem == 'Item' then xml[i] = without_mod_ranges(child) end
        end
      end
    end)
    -- Both wraps or neither: a refused Load wrap takes the Save wrap back off.
    local ok, restoreLoad = pcall(M.wrap, 'ItemsTab', 'Load', function(pob)
      return function(self, xml, ...)
        local items = { elem = xml.elem, attrib = xml.attrib, empty = xml.empty }
        for i, child in ipairs(xml) do
          if type(child) == 'table' and child.elem == 'Item' and item_text_has_range(child) then
            items[i] = without_mod_ranges(child)
          else
            items[i] = child
          end
        end
        return pob(self, items, ...)
      end
    end)
    if not ok then
      restoreSave()
      error(restoreLoad, 0)
    end
    restorePG109 = function()
      restoreLoad()
      restoreSave()
    end
  end,
  revert = function()
    if restorePG109 then restorePG109() end
    restorePG109 = nil
  end,
}

-- PG-114 (D-512, amendment 16 §8): a granted skill gets quality 0. PoB sets a granted skill's gem to quality 0 on
-- every calculation and never gives it one (`pob:Modules/CalcSetup.lua#"local activeGemInstance = group.gemList[1"`[:2028-2033]); since PoB 0.24 a value a file saved
-- on the group doesn't stand either. The game's rule
-- (the user's, 2026-11-08): a granted skill gains base quality only on a wand, a staff or a sceptre, and it is the
-- item's own quality (raised with Arcanist's Etchers). A quarterstaff passes none: PoB's staff bases with subType
-- "Warstaff" (`pob:Data/Bases/staff.lua#"name = "Wrapped Quarterstaff""`[:191-193]). A skill another item or a passive grants has no quality of its own; quality
-- modifiers (PoB's GemProperty) apply on top as PoB applies them.
--
-- M.gives_quality(item): whether `item`'s base passes its quality to the skills it grants (a wand, a staff that isn't a
-- quarterstaff, a sceptre). The compile's refusal of a quality on a granted skill's gem (API/Compile.lua) reads it too.
function M.gives_quality(item)
  local base = type(item) == 'table' and item.base or nil
  if type(base) ~= 'table' then return false end
  return base.type == 'Wand' or base.type == 'Sceptre' or (base.type == 'Staff' and base.subType ~= 'Warstaff')
end

-- The wrap: PoB's calculation setup calls ProcessSocketGroup on every granted group right after it makes or updates it,
-- `sourceItem` and the gem's `fromItem` set (`pob:Modules/CalcSetup.lua#"group.sourceItem = grantedSkill.sourceItem"`[:2026-2045]), so the wrap reaches every calculation, the first
-- included, by every path. For a group whose source item gives quality, it sets each item-granted gem's quality to the
-- item's, then runs PoB's method: an import's 0 never hides the item's, and a value saved on the group doesn't stand.
-- Every other group (no source item, another base, a passive's skill, a default attack: PoB 0.24 marks its gem
-- `fromItem` but gives its group no source item) keeps PoB's value. v0.26.0 changed the block only where it finds an
-- old group to carry over (the default attacks' `legacySource`, `legacySlot` and `legacySkillId`, the removed-group
-- key, the support migration's slot); the lines the wrap relies on are as before, and a default attack's granted
-- skill still has no `sourceItem` (`pob:Modules/CalcSetup.lua#"skillId = gemData.grantedEffectId, nameSpec = gemData.name"`).
local restorePG114
local PG114 = {
  pg = 'PG-114',
  fingerprints = {
    { file = 'Classes/SkillsTab.lua',
      func = 'function SkillsTabClass:ProcessSocketGroup(socketGroup)',
      sha1 = '65913fa62ee4e95d26246d366b72cf576415f18e' },
    { file = 'Modules/CalcSetup.lua',
      from = '-- Process extra skills granted by items or tree nodes',
      to = 'build.skillsTab:ProcessSocketGroup(group)',
      sha1 = '19debb73543f42c3238c45088c9f8b520bbb2585' },
  },
  test = { file = 'tests/integration/pg114.test.ts',
    case = "with the wrap reverted, PoB's own quality of the quality 20 Shrine Sceptre's Purity of Ice is 0 (if this fails, PoB gives a granted skill its item's quality: remove PG-114's entry from pob-api/API/Patches.lua)" },
  apply = function()
    restorePG114 = M.wrap('SkillsTab', 'ProcessSocketGroup', function(pob)
      return function(self, socketGroup, ...)
        local item = type(socketGroup) == 'table' and socketGroup.sourceItem or nil
        if item and M.gives_quality(item) then
          local quality = tonumber(item.quality) or 0
          for _, gem in ipairs(socketGroup.gemList or {}) do
            if gem.fromItem then gem.quality = quality end
          end
        end
        return pob(self, socketGroup, ...)
      end
    end)
  end,
  revert = function()
    if restorePG114 then restorePG114() end
    restorePG114 = nil
  end,
}

-- PG-117's test: whether one of the three lists PoB's RefreshBuildPlannerSets fills would be empty, each built as PoB
-- builds it (`pob:Classes/ImportTab.lua#ImportTabClass:RefreshBuildPlannerSets`[:494-531]): every spec, every
-- skill set and every item set its order list names and its table holds.
function M.planner_set_list_empty(build)
  if #(build.treeTab.specList or {}) == 0 then return true end
  local function none(order, sets)
    for _, setId in ipairs(order or {}) do
      if sets and sets[setId] then return false end
    end
    return true
  end
  return none(build.skillsTab.skillSetOrderList, build.skillsTab.skillSets)
    or none(build.itemsTab.itemSetOrderList, build.itemsTab.itemSets)
end

-- PG-117 (T-06 of the v0.24.0 upgrade): a load after a load PoB raised on fails in the import tab. Build:Init makes
-- its import tab before its tree, items and skills tabs (`pob:Modules/Build.lua#"self.importTab = new("ImportTab")"`[:523]),
-- and the import tab's constructor fills its build-planner export dropdowns from the build's tabs
-- (`pob:Classes/ImportTab.lua#"self:RefreshBuildPlannerSets()"`[:389]), so it reads the previous build's. When that build
-- raised mid-load, a tab it was loading holds an empty list (the tree tab's spec list, for a spec PoB refused), and
-- `SetSel(1)` on an empty dropdown calls the select function with no entry
-- (`pob:Classes/DropDownControl.lua#DropDownClass:SetSel`[:166-175]), whose `value.key` raises.
-- Every later load then raises the same way. The wrap skips the refresh when a list would be empty, as PoB's own
-- guard skips it when a tab is missing; the load's last step, SyncLoadouts, refreshes the dropdowns again from the new
-- build's tabs (`pob:Modules/Build.lua#"self.importTab:RefreshBuildPlannerSets()"`[:735]).
local restorePG117
local PG117 = {
  pg = 'PG-117',
  fingerprints = {
    { file = 'Classes/ImportTab.lua',
      func = 'function ImportTabClass:RefreshBuildPlannerSets()',
      sha1 = '6175260840cecbb13a8b5052222c6f9ba9b9ca89' },
    { file = 'Classes/DropDownControl.lua',
      func = 'function DropDownClass:SetSel(newSel, noCallSelFunc)',
      sha1 = '3f6fd97c92748156daf98f2f6bcd16df760d85a0' },
    { file = 'Modules/Build.lua',
      from = 'self.importTab = new("ImportTab"):ImportTab(self)',
      to = 'self.skillsTab = new("SkillsTab"):SkillsTab(self)',
      sha1 = 'a53a5d9923c2a3931ba847318b1b6d01285fb4dc' },
  },
  test = { file = 'tests/integration/pg117.test.ts',
    case = "with the wrap reverted, a load after a load PoB raised on fails in PoB's import tab (if this fails, PoB no longer reads an empty build-planner list after a failed load: remove PG-117's entry from pob-api/API/Patches.lua)" },
  apply = function()
    restorePG117 = M.wrap('ImportTab', 'RefreshBuildPlannerSets', function(pob)
      return function(self, ...)
        local build = self.build
        if build and build.treeTab and build.skillsTab and build.itemsTab and M.planner_set_list_empty(build) then
          return
        end
        return pob(self, ...)
      end
    end)
  end,
  revert = function()
    if restorePG117 then restorePG117() end
    restorePG117 = nil
  end,
}

-- PG-118's count (D-518): the disabled groups marked switched that PoB's own rule would count were they enabled. PoB
-- counts an enabled group once any enabled gem in it that isn't a support is granted by neither an item nor the tree
-- (`pob:Classes/SkillsTab.lua#"if not (grantedEffect and grantedEffect.support) then"`); a gem PoB can't resolve (no
-- granted effect) counts, as there. An enabled group is PoB's to count, so this counts only the disabled ones.
function M.switched_group_count(groups)
  local count = 0
  for _, group in ipairs(groups or {}) do
    if not group.enabled and group[M.SWITCHED] then
      for _, gem in ipairs(group.gemList or {}) do
        local effect = gem.grantedEffect or (gem.gemData and gem.gemData.grantedEffect)
        if gem.enabled and not (effect and effect.support)
          and not (gem.fromItem or gem.fromTree or (effect and (effect.fromItem or effect.fromTree))) then
          count = count + 1
          break
        end
      end
    end
  end
  return count
end

-- PG-118 (D-518; the v0.24.0 upgrade, U-9b): a group the compile writes disabled because the plan switches it as needed
-- still fills its skill slot in the game, but PoB counts only enabled groups against the skill slots
-- (`pob:Classes/SkillsTab.lua#"if socketGroup.enabled then"`). The wrap runs PoB's own count, so its lineage
-- bookkeeping (GlobalGemAssignments[<gem>]) and its total stay PoB's, then adds the marked groups; only PoB's
-- skill-slot warning reads the total (`pob:Modules/CalcPerform.lua#"if gemName == "GemGroupCount" then"`). Both callers
-- reach it: UpdateGemSlots and BuildOps.get_main_output's refresh (D-428). (PG-106's recount, the wrap this replaces,
-- retired with v0.24.0, whose own count skips supports.)
local restorePG118
local PG118 = {
  pg = 'PG-118',
  fingerprints = {
    { file = 'Classes/SkillsTab.lua',
      func = 'function SkillsTabClass:UpdateGlobalGemCountAssignments()',
      sha1 = '6d1b14b74dcb7b1b58263ed427cab642d2e33704' },
  },
  test = { file = 'tests/integration/pg118.test.ts',
    case = "with the patch reverted, PoB's own count with the disabled group marked switched is 9 (if this fails, PoB counts a switched group itself: remove PG-118's entry from pob-api/API/Patches.lua)" },
  apply = function()
    restorePG118 = M.wrap('SkillsTab', 'UpdateGlobalGemCountAssignments', function(pob)
      return function(self, ...)
        pob(self, ...)
        local assignments = GlobalGemAssignments
        assignments.GemGroupCount = (assignments.GemGroupCount or 0) + M.switched_group_count(self.socketGroupList)
      end
    end)
  end,
  revert = function()
    if restorePG118 then restorePG118() end
    restorePG118 = nil
  end,
}

-- PG-119's helpers. A title's loadout link, as PoB reads it (`%{([%w,]+)%}`), and the label PoB lists a spec under: its
-- title, prefixed "[<tree>] " when the spec isn't on the latest tree (`pob:Classes/TreeTab.lua#TreeTabClass:GetSpecList`).
local LOADOUT_LINK = '%{([%w,]+)%}'

local function tree_prefix(spec)
  local version = type(treeVersions) == 'table' and spec.treeVersion and treeVersions[spec.treeVersion]
  if spec.treeVersion ~= latestTreeVersion and version then return '[' .. tostring(version.display) .. '] ' end
  return ''
end

-- The titles of a tab's sets that link to no loadout, as SyncLoadouts' identifyLinks collects them.
local function unlinked_titles(order, sets)
  local out = {}
  for _, id in ipairs(order or {}) do
    local title = (sets and sets[id] and sets[id].title) or 'Default'
    if not title:match(LOADOUT_LINK) then out[title] = true end
  end
  return out
end

-- M.relist_loadouts(b): after PoB's SyncLoadouts on build `b`, its list's loadouts of specs with no link, paired as PoB
-- pairs a spec on the latest tree: with the item, skill and config sets of the spec's own title (or the type's one set),
-- each listed under PoB's label. A pairing PoB made by its label stays. The linked loadouts, the menu rows and the
-- selected entry are PoB's. Returns whether the list changed.
function M.relist_loadouts(b)
  local control = b.controls and b.controls.buildLoadouts
  if not (control and b.treeTab and b.itemsTab and b.skillsTab and b.configTab) then return false end
  local list = control.list
  if type(list) ~= 'table' or list[1] ~= '^7^7Loadouts:' then return false end
  local tabs = {
    { b.itemsTab.itemSetOrderList, b.itemsTab.itemSets },
    { b.skillsTab.skillSetOrderList, b.skillsTab.skillSets },
    { b.configTab.configSetOrderList, b.configTab.configSets },
  }
  local function paired(title, label)
    for _, t in ipairs(tabs) do
      local titles = unlinked_titles(t[1], t[2])
      if not (#(t[1] or {}) == 1 or titles[title] or titles[label]) then return false end
    end
    return true
  end
  local labels, specs = {}, {}
  for _, spec in ipairs(b.treeTab.specList or {}) do
    local title = spec.title or 'Default'
    if not title:match(LOADOUT_LINK) then
      local label = tree_prefix(spec) .. title
      if paired(title, label) then
        labels[#labels + 1] = label
        specs[#specs + 1] = spec
      end
    end
  end
  local pobSpecs = b.loadoutsList or {}
  local same = #specs == #pobSpecs
  for i = 1, #specs do
    if specs[i] ~= pobSpecs[i] then same = false end
  end
  if same then return false end
  local selected = control.selIndex and control.selIndex > 1 and list[control.selIndex] or nil
  local relisted = { list[1] }
  for _, label in ipairs(labels) do relisted[#relisted + 1] = label end
  for i = #pobSpecs + 2, #list do relisted[#relisted + 1] = list[i] end
  control.list = relisted
  b.loadoutsList = specs
  if selected ~= nil then
    control:SelByValue(selected)
    b.activeLoadout = control.selIndex - 1
    return true
  end
  -- PoB selects the active spec's loadout when the active sets' titles hold its title (or the type has one set); its
  -- comparison is with the plain title, so a labelled loadout is selected here, by the same rule, without a callback.
  local active = b.treeTab.specList[b.treeTab.activeSpec]
  local function holds(order, sets, activeId, title)
    if #(order or {}) == 1 then return true end
    local set = sets and sets[activeId]
    return set ~= nil and ((set.title or 'Default'):find(title, 1, true)) ~= nil
  end
  for i, spec in ipairs(specs) do
    local title = spec.title or 'Default'
    if spec == active
      and holds(tabs[1][1], tabs[1][2], b.itemsTab.activeItemSetId, title)
      and holds(tabs[2][1], tabs[2][2], b.skillsTab.activeSkillSetId, title)
      and holds(tabs[3][1], tabs[3][2], b.configTab.activeConfigSetId, title) then
      control:SelByValue(labels[i])
      b.activeLoadout = control.selIndex - 1
      break
    end
  end
  return true
end

-- PG-119 (the v0.25.0 upgrade; D-509): a file whose specs are on an older tree lists none of its title-paired loadouts.
-- PoB lists a spec with no `{id}` link under its label, "[<tree>] <title>" off the latest tree, and looks that label up
-- among the item, skill and config sets' titles, which hold the plain title
-- (`pob:Modules/Build.lua#"t_insert(treeList, (spec.treeVersion ~= latestTreeVersion"`), so with more than one set of a
-- type such a loadout never pairs; its loadout lookup by that label finds the spec but no set of those types
-- (`pob:Modules/Build.lua#buildMode:GetLoadoutByName`). Since v0.25.0 made 1_0 the latest tree, every 0_5 file with
-- several title-paired loadouts lists none. Two wraps on PoB's build mode:
-- - SyncLoadouts: PoB's own, then M.relist_loadouts, which pairs those specs by their plain title and lists them under
--   PoB's label;
-- - GetLoadoutByName: PoB's own, then for a label "[<tree>] <title>" that found its spec, a set PoB found none of is
--   the one PoB's lookup of the plain title finds, so a select by PoB's label reaches the loadout's sets.
-- Brace-linked loadouts ("<name> {<id>}") are PoB's, unchanged.
local restorePG119
local PG119 = {
  pg = 'PG-119',
  fingerprints = {
    { file = 'Modules/Build.lua',
      func = 'function buildMode:SyncLoadouts(skipBuildPlannerSync)',
      sha1 = '66114c641df48f9851b087e9b6741d15200ed27f' },
    { file = 'Modules/Build.lua',
      func = 'function buildMode:GetLoadoutByName(loadoutName)',
      sha1 = 'ae264cbfe75fb2011aa75468898366e07b847ee5' },
    { file = 'Classes/TreeTab.lua',
      func = 'function TreeTabClass:GetSpecList()',
      sha1 = 'ea08b3479d535a1ef40951f3f97ea2dc092d7d3a' },
  },
  test = { file = 'tests/integration/pg119.test.ts',
    case = "with the patch reverted, PoB's own loadout list of imported-character.xml, two title-paired loadouts on tree 0_5, holds neither (if this fails, PoB pairs an older tree's loadout by its title: remove PG-119's entry from pob-api/API/Patches.lua)" },
  apply = function()
    local restoreSync = M.wrap_build_mode('SyncLoadouts', function(pob)
      return function(self, ...)
        local a, b, c, d = pob(self, ...)
        M.relist_loadouts(self)
        return a, b, c, d
      end
    end)
    -- Both wraps or neither: a refused GetLoadoutByName wrap takes the SyncLoadouts wrap back off.
    local ok, restoreGet = pcall(M.wrap_build_mode, 'GetLoadoutByName', function(pob)
      return function(self, name, ...)
        local loadout = pob(self, name, ...)
        local spec = type(loadout) == 'table' and loadout.specId and self.treeTab and self.treeTab.specList[loadout.specId]
        if not spec or type(name) ~= 'string' then return loadout end
        local prefix = tree_prefix(spec)
        local title = spec.title or 'Default'
        if prefix == '' or name ~= prefix .. title or title:match(LOADOUT_LINK) then return loadout end
        local sets = pob(self, title, ...)
        if type(sets) == 'table' then
          loadout.itemSetId = loadout.itemSetId or sets.itemSetId
          loadout.skillSetId = loadout.skillSetId or sets.skillSetId
          loadout.configSetId = loadout.configSetId or sets.configSetId
        end
        return loadout
      end
    end)
    if not ok then
      restoreSync()
      error(restoreGet, 0)
    end
    restorePG119 = function()
      restoreGet()
      restoreSync()
    end
  end,
  revert = function()
    if restorePG119 then restorePG119() end
    restorePG119 = nil
  end,
}

-- PG-123 (the v0.26.0 upgrade's D-1; D-509): PoB v0.26.0 left a debug print in calcs.perform's loop over the active
-- skills (`pob:Modules/CalcPerform.lua#"ConPrintf("minionTypes: %d, undeadMinionTypes %d""`), so every calculation
-- prints one line per active skill: about 870 lines for one get_stats of the golden build, 23 000 for one node_power.
-- ConPrintf is the headless host's global, `print` of the formatted line (`pob:_SimpleGraphic.def.lua#ConPrintf`), and
-- bootstrap routes `print` to stderr. The wrap drops a call whose format string is that print's before anything is
-- formatted, so the line costs one table lookup: no string.format, no write to the pipe, no line for the server to split
-- or hold in its stderr ring (where it would push out the lines an engine error quotes). Every other ConPrintf call is
-- PoB's. Done here rather than in the server, which since D-1 only keeps engine stderr unless POB_DEBUG is set, because
-- the print runs on every calculation and the cheapest line is one never written.
M.DROPPED_FORMATS = { ['minionTypes: %d, undeadMinionTypes %d'] = true }
local restorePG123
local PG123 = {
  pg = 'PG-123',
  fingerprints = {
    { file = 'Modules/CalcPerform.lua',
      line = 'ConPrintf("minionTypes: %d, undeadMinionTypes %d", minionTypeCount, undeadMinionTypeCount)',
      sha1 = '59f86df096fc33a16ee2b1871b0d8a7773cd038b' },
    { file = '_SimpleGraphic.def.lua',
      func = 'function ConPrintf(fmt, ...)',
      sha1 = 'e02bd037dd6cb08fd773ba5387625f8c3b2ed908' },
  },
  test = { file = 'tests/integration/pg123.test.ts',
    case = "with the patch reverted, PoB's own calculation of the golden build prints its minionTypes: line (if this fails, PoB no longer prints it: remove PG-123's entry from pob-api/API/Patches.lua)" },
  apply = function()
    local dropped = M.DROPPED_FORMATS
    restorePG123 = M.wrap_global('ConPrintf', function(pob)
      return function(fmt, ...)
        if dropped[fmt] then return end
        return pob(fmt, ...)
      end
    end)
  end,
  revert = function()
    if restorePG123 then restorePG123() end
    restorePG123 = nil
  end,
}

-- PG-126 (the v0.26.0 upgrade's D-5; D-509): PoB v0.26.0 reads the trap limit from the wrong table, so every skill's
-- ActiveTrapLimit is 0. 1.0's data dropped the character constant the limit read (`base_number_of_traps_allowed`, 15 in
-- v0.25.0), and the calculation falls back to `data.characterConstants["TrapBaseLimit"]`
-- (`pob:Modules/CalcSetup.lua#"modDB:NewMod("ActiveTrapLimit""`), but TrapBaseLimit (5) is a game constant
-- (`pob:Data/Misc.lua#"["TrapBaseLimit"]"`), in `data.gameConstants`, so the read is nil and the limit 0. The patch
-- wraps no function: it gives `data.characterConstants` a metatable whose `__index` answers TrapBaseLimit, and only
-- that key, with PoB's own `data.gameConstants.TrapBaseLimit`, so PoB's own fallback reads the game constant on every
-- calculation, at no cost to it. A key PoB holds itself is never asked of `__index`, and a walk over the table
-- (`pairs`: the constants `lookup_game_data` lists, the data export) doesn't see the answer. The mine limit, also 0
-- (no fallback: `pob:Modules/CalcSetup.lua#"modDB:NewMod("ActiveMineLimit""`), stays PoB's: 1.0's data has no mine
-- constant to read and no mine skill (PG-127).
local restorePG126
local PG126 = {
  pg = 'PG-126',
  fingerprints = {
    { file = 'Modules/CalcSetup.lua',
      line = 'modDB:NewMod("ActiveTrapLimit", "BASE",',
      sha1 = '2d10a0aef11a0abb543acc9af851505340f70b69' },
    { file = 'Data/Misc.lua',
      line = '["TrapBaseLimit"] =',
      sha1 = '26fa546ae64b4e82bf8a103a2c82d6f444f3e1dc' },
  },
  test = { file = 'tests/integration/pg126.test.ts',
    case = "with the patch reverted, PoB's own active trap limit of the golden build's main skill is 0 (if this fails, PoB reads the trap limit itself: remove PG-126's entry from pob-api/API/Patches.lua)" },
  apply = function()
    local d = data
    local constants = type(d) == 'table' and d.characterConstants or nil
    local gameConstants = type(d) == 'table' and d.gameConstants or nil
    if type(constants) ~= 'table' or type(gameConstants) ~= 'table' then
      error("PoB's data.characterConstants or data.gameConstants is missing", 0)
    end
    if type(gameConstants.TrapBaseLimit) ~= 'number' then error("PoB's data.gameConstants.TrapBaseLimit is missing", 0) end
    if getmetatable(constants) ~= nil then error("PoB's data.characterConstants already has a metatable", 0) end
    local mt = {
      __index = function(_, key)
        if key == 'TrapBaseLimit' then return gameConstants.TrapBaseLimit end
      end,
    }
    setmetatable(constants, mt)
    restorePG126 = function()
      if getmetatable(constants) == mt then setmetatable(constants, nil) end
    end
  end,
  revert = function()
    if restorePG126 then restorePG126() end
    restorePG126 = nil
  end,
}

M.PATCHES = { PG109, PG114, PG117, PG118, PG119, PG123, PG126 }

local applied = {}

local function entry(pg)
  for _, e in ipairs(M.PATCHES) do
    if e.pg == pg then return e end
  end
  error('no patch ' .. tostring(pg), 0)
end

function M.apply(pg)
  local e = entry(pg)
  if applied[e.pg] then return false end
  e.apply()
  applied[e.pg] = true
  return true
end

function M.revert(pg)
  local e = entry(pg)
  if not applied[e.pg] then return false end
  e.revert()
  applied[e.pg] = nil
  return true
end

function M.applied()
  local out = {}
  for _, e in ipairs(M.PATCHES) do
    if applied[e.pg] then out[#out + 1] = e.pg end
  end
  return out
end

function M.apply_all()
  local out = { applied = {}, failed = {} }
  for _, e in ipairs(M.PATCHES) do
    if not e.stub then
      local ok, err = pcall(M.apply, e.pg)
      if ok then
        out.applied[#out.applied + 1] = e.pg
      else
        out.failed[#out.failed + 1] = { pg = e.pg, error = tostring(err) }
        io.stderr:write('[Patches] ' .. tostring(e.pg) .. ' not applied: ' .. tostring(err) .. '\n')
      end
    end
  end
  return out
end

return M
