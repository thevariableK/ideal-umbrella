-- API/TestOps/Tree.lua
-- TestOps' `tree` operation (D-534, C-72): the passive tree: allocated nodes, paths, node lookups, node power's pools.
-- Test-only: loaded by API/TestOps.lua under POB_API_TEST_ACTIONS=1. Each query is `Q.<name>(args)`; its args and
-- reply are written above it.

local C = require('API.TestOps.Common')

local M = {}
local Q = {}
M.queries = Q

-- spec_tree_version {} -> build.spec.treeVersion.
Q.spec_tree_version = function()
  return build.spec.treeVersion
end

-- node_ids_named {name} -> [id]: the ids of the spec's nodes named `name`, sorted.
Q.node_ids_named = function(args)
  local ids = {}
  for id, node in pairs(build.spec.nodes) do
    if node.name == args.name then table.insert(ids, id) end
  end
  table.sort(ids)
  return ids
end

-- node_sd {id} -> the stat lines (sd) of node `id` of the spec.
Q.node_sd = function(args)
  return build.spec.nodes[args.id].sd
end

-- node_lines_applied {} -> {"<id>" = [{applied, dummy}]}: per spec node with mods, per mod line what ProcessStats
-- applies ('dropped' without a list or with a remainder, 'applied' or 'nothing'), and whether its list is the empty
-- dummy a join leaves (an empty list and no remainder).
Q.node_lines_applied = function()
  local out = {}
  for id, node in pairs(build.spec.nodes) do
    if node.mods and #node.mods > 0 then
      local lines = {}
      for i, m in ipairs(node.mods) do
        lines[i] = {
          applied = (not m.list or m.extra) and 'dropped' or (#m.list > 0 and 'applied' or 'nothing'),
          dummy = m.list ~= nil and #m.list == 0 and m.extra == nil,
        }
      end
      out[tostring(id)] = lines
    end
  end
  return out
end

-- support_condition_census {} -> {ids[], tie[], majority[]}: the spec's nodes with stat lines (ids, sorted), and each
-- stat line ("Node <id> <name> | <line>", sorted) whose parse has a Condition tag on a MostNumerous<colour>
-- SocketedSupports var (tie) or a Majority...SocketedSupports var (majority).
Q.support_condition_census = function()
  local ids, tie, majority = {}, {}, {}
  local TIE = { MostNumerousRedSocketedSupports = true, MostNumerousGreenSocketedSupports = true, MostNumerousBlueSocketedSupports = true }
  for id, node in pairs(build.spec.nodes) do
    if node.sd and #node.sd > 0 then table.insert(ids, id) end
    for _, sd in ipairs(node.sd or {}) do
      for line in tostring(sd):gmatch('[^\n]+') do
        for _, mod in ipairs((modLib.parseMod(line)) or {}) do
          for _, tag in ipairs(mod) do
            if type(tag) == 'table' and tag.type == 'Condition' and type(tag.var) == 'string' then
              if TIE[tag.var] then table.insert(tie, 'Node ' .. id .. ' ' .. node.name .. ' | ' .. line) end
              if tag.var:match('^Majority.*SocketedSupports$') then table.insert(majority, 'Node ' .. id .. ' ' .. node.name .. ' | ' .. line) end
            end
          end
        end
      end
    end
  end
  table.sort(ids)
  table.sort(tie)
  table.sort(majority)
  return { ids = ids, tie = tie, majority = majority }
end

local Specs = {}

-- The spec a query reads: `args.loadout`'s (build.treeTab.specList at its specId, the loadout left as it is), else
-- the active one.
Specs.spec = function(args)
  if args.loadout ~= nil then
    local l = build:GetLoadoutByName(args.loadout)
    return build.treeTab.specList[l.specId]
  end
  return build.spec
end

-- A set of the ids in a list.
Specs.set = function(ids)
  local out = {}
  for _, id in ipairs(ids or {}) do out[id] = true end
  return out
end

-- allocated_ids {loadout?} -> [id]: the spec's allocated node ids, unsorted
Q.allocated_ids = function(args)
  local ids = {}
  for id in pairs(Specs.spec(args).allocNodes) do ids[#ids + 1] = id end
  return ids
end

-- leaf_nodes {n} -> [id]: up to n allocated non-ascendancy leaf nodes (one allocated neighbour; no class start),
-- lowest ids first
Q.leaf_nodes = function(args)
  local spec = build.spec
  local ids = {}
  for id, node in pairs(spec.allocNodes) do
    if not node.ascendancyName and node.type ~= 'ClassStart' then
      local linked = 0
      for _, other in ipairs(node.linked or {}) do
        if spec.allocNodes[other.id] then linked = linked + 1 end
      end
      if linked == 1 then ids[#ids + 1] = id end
    end
  end
  table.sort(ids)
  local out = {}
  for i = 1, math.min(args.n, #ids) do out[i] = ids[i] end
  return out
end

-- taggable_leaves {} -> [id]: allocated leaf nodes PoB can tag to a weapon set: Normal or Notable, outside any
-- ascendancy, no jewel socket, no attribute node; by id
Q.taggable_leaves = function(args)
  local s = build.spec
  local ids = {}
  for id, node in pairs(s.allocNodes) do
    local linked = 0
    for _, other in ipairs(node.linked) do if other.alloc then linked = linked + 1 end end
    if linked == 1 and (node.type == 'Normal' or node.type == 'Notable') and not node.ascendancyName
        and not node.containJewelSocket and not node.isAttribute then
      ids[#ids + 1] = id
    end
  end
  table.sort(ids)
  return ids
end

-- attribute_choice {except} -> {id, dn}: the first allocated attribute node (by id) whose choice (hashOverrides' dn)
-- isn't `except`, with that choice
Q.attribute_choice = function(args)
  local s = build.spec
  local ids = {}
  for id, node in pairs(s.allocNodes) do
    local o = s.hashOverrides[id]
    if node.isAttribute and o and o.dn ~= args.except then ids[#ids + 1] = id end
  end
  table.sort(ids)
  return { id = ids[1], dn = s.hashOverrides[ids[1]].dn }
end

Specs.ALLOCATED = {
  keystone = function(node) return node.type == 'Keystone' end,
  ascendancy = function(node) return node.ascendancyName and node.type ~= 'AscendClassStart' end,
  socket = function(node) return node.type == 'Socket' end,
  -- a taggable travel node that other nodes connect through
  travel = function(node)
    return node.type == 'Normal' and not node.ascendancyName and not node.containJewelSocket and #node.depends > 2
  end,
}

-- first_allocated {kind} -> id: the first allocated node (by id) of a kind: keystone, ascendancy (not its start),
-- socket, travel (Normal, outside any ascendancy, no jewel socket, more than two nodes depending on it)
Q.first_allocated = function(args)
  local pick = Specs.ALLOCATED[args.kind] or error('first_allocated: unknown kind ' .. tostring(args.kind))
  local ids = {}
  for id, node in pairs(build.spec.allocNodes) do if pick(node) then ids[#ids + 1] = id end end
  table.sort(ids)
  return ids[1]
end

Specs.UNALLOCATED = {
  normal_adjacent = function(node)
    return not node.alloc and node.type == 'Normal' and not node.ascendancyName and node.pathDist == 1
  end,
  attribute = function(node) return not node.alloc and node.isAttribute and not node.ascendancyName end,
  adjacent = function(node)
    return not node.alloc and not node.ascendancyName and node.type ~= 'Mastery' and node.pathDist == 1
  end,
  -- a main-tree notable at least 2 points away whose path starts from an untagged node
  notable_untagged_root = function(node)
    return not node.alloc and not node.ascendancyName and node.type == 'Notable' and node.path and node.pathDist >= 2
      and node.pathDist < 1000 and (node.pathRoot.allocMode or 0) == 0
  end,
}

-- first_unallocated {kind} -> id: the first unallocated node (by id) of a kind: normal_adjacent (Normal, main tree,
-- pathDist 1), attribute (main tree), adjacent (main tree, no mastery, pathDist 1), notable_untagged_root
Q.first_unallocated = function(args)
  local pick = Specs.UNALLOCATED[args.kind] or error('first_unallocated: unknown kind ' .. tostring(args.kind))
  local ids = {}
  for id, node in pairs(build.spec.nodes) do if pick(node) then ids[#ids + 1] = id end end
  table.sort(ids)
  return ids[1]
end

-- tagged_nodes {} -> [{id, mode}]: the allocated nodes with a weapon-set tag (allocMode), by id
Q.tagged_nodes = function(args)
  local rows = {}
  for id, node in pairs(build.spec.allocNodes) do
    if node.allocMode and node.allocMode ~= 0 then rows[#rows + 1] = { id = id, mode = node.allocMode } end
  end
  table.sort(rows, function(a, b) return a.id < b.id end)
  return rows
end

-- detour {} -> {a, t, us} or nil: the first case (by t, then a) of an allocated taggable leaf `a`, an unallocated
-- neighbour `t` whose only allocated neighbour is `a`, and `us`, t's unallocated neighbours next to another allocated
-- node; every node Normal or Notable, outside any ascendancy, no jewel socket, no attribute node
Q.detour = function(args)
  local s = build.spec
  local function plain(n)
    return (n.type == 'Normal' or n.type == 'Notable') and not n.ascendancyName and not n.containJewelSocket
      and not n.isJewelSocket and not n.isAttribute
  end
  local function allocLinks(n)
    local out = {}
    for _, l in ipairs(n.linked) do if l.alloc then out[#out + 1] = l end end
    return out
  end
  local best
  for aId, a in pairs(s.allocNodes) do
    local al = allocLinks(a)
    if plain(a) and #al == 1 and al[1].type ~= 'ClassStart' then
      for _, t in ipairs(a.linked) do
        local tl = allocLinks(t)
        if not t.alloc and plain(t) and #tl == 1 and tl[1] == a then
          local us = {}
          for _, u in ipairs(t.linked) do
            if not u.alloc and u ~= a and plain(u) then
              for _, x in ipairs(u.linked) do
                if x.alloc and x ~= a and x.type ~= 'ClassStart' and not x.ascendancyName then us[#us + 1] = u.id break end
              end
            end
          end
          if #us > 0 and (not best or t.id < best.t or (t.id == best.t and aId < best.a)) then
            table.sort(us)
            best = { a = aId, t = t.id, us = us }
          end
        end
      end
    end
  end
  return best
end

-- tree_sockets {} -> [id]: every jewel socket of the latest tree (ItemsTab's rule: a Socket, or a node containing a
-- jewel socket), by id
Q.tree_sockets = function(args)
  local ids = {}
  for _, node in pairs(build.latestTree.nodes) do
    if node.type == 'Socket' or node.containJewelSocket then ids[#ids + 1] = node.id end
  end
  table.sort(ids)
  return ids
end

-- missing_jewel_slots {ids} -> [id]: the ids with no `Jewel <id>` slot in the items tab, in order
Q.missing_jewel_slots = function(args)
  local missing = {}
  for _, id in ipairs(args.ids) do if not build.itemsTab.slots['Jewel ' .. id] then missing[#missing + 1] = id end end
  return missing
end

-- nearest_open_socket {} -> id: the unallocated jewel socket of the latest tree nearest the active spec (pathDist,
-- then id)
Q.nearest_open_socket = function(args)
  local best
  for _, node in pairs(build.latestTree.nodes) do
    if node.type == 'Socket' or node.containJewelSocket then
      local own = build.spec.nodes[node.id]
      if own and not own.alloc and own.pathDist < 1000
          and (not best or own.pathDist < best.pathDist or (own.pathDist == best.pathDist and own.id < best.id)) then
        best = own
      end
    end
  end
  return best.id
end

-- socket_state {id} -> {alloc, jewel}: whether the socket is allocated, and the item id in it (0 when none)
Q.socket_state = function(args)
  return { alloc = build.spec.allocNodes[args.id] ~= nil, jewel = build.spec.jewels[args.id] or 0 }
end

-- far_notable {} -> {id, pathDist, path}: the first unallocated main-tree notable (by id) at least 3 points away, with
-- its pathDist and path (node.path order)
Q.far_notable = function(args)
  local s = build.spec
  local best
  for id, node in pairs(s.nodes) do
    if not node.alloc and node.type == 'Notable' and not node.ascendancyName and node.path
        and node.pathDist >= 3 and node.pathDist < 1000 and (not best or id < best) then
      best = id
    end
  end
  local path = {}
  for _, p in ipairs(s.nodes[best].path) do path[#path + 1] = p.id end
  return { id = best, pathDist = s.nodes[best].pathDist, path = path }
end

-- node_fields {ids, fields, loadout?} -> [{<field> = value}]: per id, in order, the node's named fields of the spec,
-- those that are no table or function (a nil field is left out)
Q.node_fields = function(args)
  local spec = Specs.spec(args)
  local out = {}
  for i, id in ipairs(args.ids) do
    local node = spec.nodes[id]
    local row = {}
    for _, f in ipairs(args.fields) do
      local v = node[f]
      if type(v) ~= 'table' and type(v) ~= 'function' then row[f] = v end
    end
    out[i] = row
  end
  return out
end

-- node_path {id, loadout?} -> {pathDist, path, root, rootMode}: the node's pathDist, its path's ids (node.path order:
-- the node first), its path root's id and that root's allocMode (0 when none)
Q.node_path = function(args)
  local n = Specs.spec(args).nodes[args.id]
  local path = {}
  for _, p in ipairs(n.path or {}) do path[#path + 1] = p.id end
  return { pathDist = n.pathDist, path = path, root = n.pathRoot and n.pathRoot.id,
    rootMode = n.pathRoot and (n.pathRoot.allocMode or 0) }
end

-- node_paths {ids} -> {<id> = [id]}: each node's path ids (node.path order)
Q.node_paths = function(args)
  local out = {}
  for _, id in ipairs(args.ids) do
    local ids = {}
    for _, n in ipairs(build.spec.nodes[id].path) do ids[#ids + 1] = n.id end
    out[tostring(id)] = ids
  end
  return out
end

-- path_facts {id} -> {pathDist, path, attributes, links}: the node's pathDist, its path's ids but its own, the
-- attribute nodes on the path, and its linked nodes but masteries
Q.path_facts = function(args)
  local n = build.spec.nodes[args.id]
  local path, attributes, links = {}, {}, {}
  for _, p in ipairs(n.path) do
    if p.id ~= args.id then path[#path + 1] = p.id end
    if p.isAttribute then attributes[#attributes + 1] = p.id end
  end
  for _, l in ipairs(n.linked) do if l.type ~= 'Mastery' then links[#links + 1] = l.id end end
  return { pathDist = n.pathDist, path = path, attributes = attributes, links = links }
end

-- root_facts {id} -> {alloc, pathDist, rootMode, untagged}: the node's alloc and pathDist, its path root's allocMode (0
-- when none), and whether PoB has an untagged allocation path to it (GetAllocationPath(n, 0))
Q.root_facts = function(args)
  local n = build.spec.nodes[args.id]
  return { alloc = n.alloc, pathDist = n.pathDist, rootMode = n.pathRoot and n.pathRoot.allocMode or 0,
    untagged = build.spec:GetAllocationPath(n, 0) ~= nil }
end

-- ascendancy_notables {ascendancy} -> [{id, name}]: the ascendancy's Notable nodes, with their dn, by name
Q.ascendancy_notables = function(args)
  local rows = {}
  for id, node in pairs(build.spec.nodes) do
    if node.ascendancyName == args.ascendancy and node.type == 'Notable' then rows[#rows + 1] = { id = id, name = node.dn } end
  end
  table.sort(rows, function(a, b) return a.name < b.name end)
  return rows
end

-- allocated_ascendancy {ascendancy} -> [id]: the ascendancy's allocated nodes but its start, by id
Q.allocated_ascendancy = function(args)
  local ids = {}
  for id, node in pairs(build.spec.allocNodes) do
    if node.ascendancyName == args.ascendancy and node.type ~= 'AscendClassStart' then ids[#ids + 1] = id end
  end
  table.sort(ids)
  return ids
end

-- ascendancy_points {} -> {asc, used, option, nodes}: the ascendancy's name, PoB's ascendancy points used
-- (CountAllocNodes), whether a multiple-choice option is allocated, and the allocated ascendancy nodes but starts
Q.ascendancy_points = function(args)
  local _, ascUsed = build.spec:CountAllocNodes()
  local option = false
  local n = 0
  for _, node in pairs(build.spec.allocNodes) do
    if node.ascendancyName and node.isMultipleChoiceOption then option = true end
    if node.ascendancyName and node.type ~= 'AscendClassStart' then n = n + 1 end
  end
  return { asc = build.spec.curAscendClassName, used = ascUsed, option = option, nodes = n }
end

-- active_class {} -> {cls, asc}: the active spec's class and ascendancy names
Q.active_class = function(args)
  return { cls = build.spec.curClassName, asc = build.spec.curAscendClassName }
end

-- tag_travel_nodes {} -> [id]: tags the first three allocated main-tree Normal non-attribute nodes (by id): the first
-- two to weapon set 1, the third to weapon set 2 (allocMode); their ids
Q.tag_travel_nodes = function(args)
  local ids = {}
  for id, node in pairs(build.spec.allocNodes) do
    if node.type == 'Normal' and not node.isAttribute and not node.ascendancyName then ids[#ids + 1] = id end
  end
  table.sort(ids)
  local pick = { ids[1], ids[2], ids[3] }
  build.spec.nodes[pick[1]].allocMode = 1
  build.spec.nodes[pick[2]].allocMode = 1
  build.spec.nodes[pick[3]].allocMode = 2
  return pick
end

-- set_alloc_mode {id, mode} -> true: sets the node's weapon-set tag (allocMode)
Q.set_alloc_mode = function(args)
  build.spec.nodes[args.id].allocMode = args.mode
  return true
end

-- tag_socket_neighbour {socket} -> id: tags the socket's first allocated non-socket neighbour to weapon set 1; its id
Q.tag_socket_neighbour = function(args)
  local spec = build.spec
  local socket = spec.nodes[args.socket]
  for _, o in ipairs(socket.linked) do
    if o.alloc and o.type ~= 'Socket' then o.allocMode = 1 return o.id end
  end
end

-- jewel_start_layout {className} -> {mine, warrior, exits, socket, target, targetName, targetFromWarrior}: the active
-- class's start, `className`'s start (named warrior) and its main-tree exits, the socket nearest the active start and
-- the notable nearest `className`'s start, in main-tree steps that never pass a start, with that notable's distance
Q.jewel_start_layout = function(args)
  local spec = build.spec
  local function isMain(n) return not n.ascendancyName and n.type ~= 'ClassStart' and n.type ~= 'AscendClassStart' end
  local function bfs(seeds)
    local dist, queue, head = {}, {}, 1
    for _, id in ipairs(seeds) do dist[id] = 0; queue[#queue + 1] = spec.nodes[id] end
    while head <= #queue do
      local n = queue[head]; head = head + 1
      for _, o in ipairs(n.linked or {}) do
        if dist[o.id] == nil and isMain(o) then dist[o.id] = dist[n.id] + 1; queue[#queue + 1] = o end
      end
    end
    return dist
  end
  local mine = spec.curClass.startNodeId
  local warrior = spec.tree.classStartNodeNameMap[args.className]
  local fromMine, fromWarrior = bfs({ mine }), bfs({ warrior })
  local socket, target
  for id, n in pairs(spec.nodes) do
    if n.type == 'Socket' and fromMine[id] and (not socket or fromMine[id] < fromMine[socket] or (fromMine[id] == fromMine[socket] and id < socket)) then socket = id end
    if n.type == 'Notable' and fromWarrior[id] and (not target or fromWarrior[id] < fromWarrior[target] or (fromWarrior[id] == fromWarrior[target] and id < target)) then target = id end
  end
  local exits = {}
  for _, o in ipairs(spec.nodes[warrior].linked) do if isMain(o) then exits[#exits + 1] = o.id end end
  table.sort(exits)
  return { mine = mine, warrior = warrior, exits = exits, socket = socket, target = target, targetName = spec.nodes[target].dn,
    targetFromWarrior = fromWarrior[target] }
end

-- distance_from_allocated {id} -> n: the node's distance from the allocated main tree, in main-tree steps that never
-- pass a start
Q.distance_from_allocated = function(args)
  local spec = build.spec
  local dist, queue, head = {}, {}, 1
  for id, n in pairs(spec.allocNodes) do if not n.ascendancyName then dist[id] = 0; queue[#queue + 1] = n end end
  while head <= #queue do
    local n = queue[head]; head = head + 1
    for _, o in ipairs(n.linked or {}) do
      if dist[o.id] == nil and not o.ascendancyName and o.type ~= 'ClassStart' and o.type ~= 'AscendClassStart' then
        dist[o.id] = dist[n.id] + 1; queue[#queue + 1] = o
      end
    end
  end
  return dist[args.id]
end

-- scratch_spec {loadout?, remove?, add?, nodes?, sort?, tags?, removedTags?, overrides?, masteries?, choices?, pathTo?,
-- attributes?, shape?} -> {list, alloc, path?, attributes?, shape?}: PoB's import of a node list on a throwaway
-- PassiveSpec of the spec's tree version (jewels copied), the spec itself unchanged. The list is `nodes`, else the
-- spec's allocated nodes but `remove`, then `add`; sorted when `sort`. `tags`: the kept nodes' weapon-set tags go with
-- it (with `removedTags`, the removed nodes' too; else none); `overrides`: a copy of the spec's attribute choices (else none); `masteries`: a copy of its mastery selections (else
-- none); `choices` [{id, choice}]: each attribute node switched to that choice first (overrides copied onto the scratch
-- spec). Replies the list imported, the scratch spec's allocated ids (sorted), and on request `pathTo`'s path there
-- (allocation order, the node last), PoB's misc calculator's Str/Dex/Int and requirements on it, and node power's
-- tree_shape of it.
Q.scratch_spec = function(args)
  local spec = Specs.spec(args)
  local ids, tags = {}, {}
  if args.nodes ~= nil then
    for _, id in ipairs(args.nodes) do ids[#ids + 1] = id end
  else
    local gone = Specs.set(args.remove)
    for id, n in pairs(spec.allocNodes) do
      if not gone[id] then ids[#ids + 1] = id end
      if (n.allocMode or 0) ~= 0 and (not gone[id] or args.removedTags) then tags[id] = n.allocMode end
    end
    for _, id in ipairs(args.add or {}) do ids[#ids + 1] = id end
  end
  if args.sort then table.sort(ids) end
  if not args.tags then tags = {} end
  local s = require('API.Util').construct('PassiveSpec', build, spec.treeVersion)
  s.jewels = copyTable(spec.jewels or {})
  local overrides = args.overrides and copyTable(spec.hashOverrides or {}, true) or {}
  if args.choices ~= nil then
    s.hashOverrides = overrides
    for _, c in ipairs(args.choices) do
      local tn = spec.tree.nodes[c.id]
      for i, o in ipairs(tn.options or {}) do
        if tostring(o.dn or o.name):lower() == c.choice then s:SwitchAttributeNode(c.id, i) end
      end
    end
    overrides = s.hashOverrides
  end
  local masteries = args.masteries and copyTable(spec.masterySelections or {}, true) or {}
  s:ImportFromNodeList(nil, spec.curClassId, spec.curAscendClassId, spec.curSecondaryAscendClassId or 0, ids, tags,
    overrides, masteries)
  local alloc = {}
  for id in pairs(s.allocNodes) do alloc[#alloc + 1] = id end
  table.sort(alloc)
  local out = { list = ids, alloc = alloc }
  if args.pathTo ~= nil then
    local path = {}
    local p = s.nodes[args.pathTo].path or {}
    for i = #p, 1, -1 do path[#path + 1] = p[i].id end
    out.path = path
  end
  if args.attributes then
    local calc = build.calcsTab:GetMiscCalculator()
    local o = calc({ spec = s }, false)
    out.attributes = { Str = o.Str, ReqStr = o.ReqStr, Dex = o.Dex, ReqDex = o.ReqDex, Int = o.Int, ReqInt = o.ReqInt }
  end
  if args.shape then out.shape = require('API.NodePower').tree_shape(s) end
  return out
end

-- spec_facts {loadout?} -> {alloc, tagged, ascendancy, depends}: the spec's allocated ids, those with a weapon-set
-- tag, those in an ascendancy, and each one's depends ({<id> = [id]}: the nodes its removal disconnects)
Q.spec_facts = function(args)
  local spec = Specs.spec(args)
  local out = { alloc = {}, tagged = {}, ascendancy = {}, depends = {} }
  for id, n in pairs(spec.allocNodes) do
    out.alloc[#out.alloc + 1] = id
    if (n.allocMode or 0) ~= 0 then out.tagged[#out.tagged + 1] = id end
    if n.ascendancyName then out.ascendancy[#out.ascendancy + 1] = id end
    local d = {}
    for _, x in ipairs(n.depends or {}) do d[#d + 1] = x.id end
    out.depends[tostring(id)] = d
  end
  return out
end

-- depends_of {id, match?} -> {alloc, depends, matching}: the active spec's allocated ids, the node's depends (ids),
-- and the depends' stat lines holding `match` (plain find)
Q.depends_of = function(args)
  local spec = build.spec
  local out = { alloc = {}, depends = {}, matching = {} }
  for _, d in ipairs(spec.nodes[args.id].depends or {}) do
    out.depends[#out.depends + 1] = d.id
    if args.match ~= nil then
      for _, line in ipairs(d.sd or {}) do if line:find(args.match) then out.matching[#out.matching + 1] = line end end
    end
  end
  for id in pairs(spec.allocNodes) do out.alloc[#out.alloc + 1] = id end
  return out
end

-- power_builder {stat, depth} -> {<id> = {s, p}}: PoB's own PowerBuilder for one power stat (data.powerStatList) at
-- that depth, after a BuildOutput, then its PathPowerBuilder over the paths it queued (U-12: PoB v0.25.0 defers them),
-- the calcs tab's own stat and depth put back: each node's singleStat and pathPower (false when none: since v0.25.0 an
-- unallocated node more than 1 point away gets one only when its singleStat is positive)
Q.power_builder = function(args)
  local stat
  for _, s in ipairs(data.powerStatList) do if s.stat == args.stat then stat = s end end
  local calcs = build.calcsTab
  local priorStat, priorDepth = calcs.powerStat, calcs.nodePowerMaxDepth
  calcs:BuildOutput()
  calcs.powerStat = stat
  calcs.nodePowerMaxDepth = args.depth
  calcs:PowerBuilder()
  if calcs.pathPowerQueue and type(calcs.PathPowerBuilder) == 'function' then calcs:PathPowerBuilder() end
  calcs.powerStat, calcs.nodePowerMaxDepth = priorStat, priorDepth
  local out = {}
  for id, n in pairs(build.spec.nodes) do
    if n.power and n.power.singleStat then out[tostring(id)] = { s = n.power.singleStat, p = n.power.pathPower or false } end
  end
  return out
end

-- trail_dead_end {loadout, trail, target, avoid} -> id: off the trail (its nodes after the first), the lowest-id
-- unallocated main-tree Normal non-attribute node with modifiers and no line holding `avoid`, whose only link into
-- the tree, the trail or `target` is that trail node
Q.trail_dead_end = function(args)
  local spec = Specs.spec(args)
  local trailIds = args.trail
  local trail = Specs.set(trailIds)
  local target = args.target
  local best
  for i = 2, #trailIds do
    local t = trailIds[i]
    for _, o in ipairs(spec.nodes[t].linked) do
      local sd = table.concat(o.sd or {}, ' ')
      local alone = true
      for _, x in ipairs(o.linked) do
        if x.id ~= t and (x.alloc or trail[x.id] or x.id == target) then alone = false end
      end
      if alone and not o.alloc and not trail[o.id] and o.id ~= target and o.type == 'Normal' and not o.isAttribute
          and not o.ascendancyName and not sd:find(args.avoid) and o.modKey ~= '' and (not best or o.id < best) then
        best = o.id
      end
    end
  end
  return best
end

-- node_text {ids} -> {<id> = {notable, text}}: whether each node is a notable, and its name, stat lines and mods
-- (tostring) joined by spaces, lowercased
Q.node_text = function(args)
  local out = {}
  for _, id in ipairs(args.ids) do
    local n = build.spec.nodes[id]
    local parts = { n.name or '' }
    for _, s in ipairs(n.sd or {}) do parts[#parts + 1] = tostring(s) end
    for _, m in ipairs(n.modList or {}) do parts[#parts + 1] = tostring(m) end
    out[tostring(id)] = { notable = n.isNotable == true, text = table.concat(parts, ' '):lower() }
  end
  return out
end

-- skill_node_holders {id} -> {grants, alloc, holding}: whether the node grants a skill and is allocated, the allocated
-- ids, and the allocated nodes whose depends hold it
Q.skill_node_holders = function(args)
  local spec = build.spec
  local grants = false
  for _, line in ipairs(spec.nodes[args.id].sd or {}) do if line:match('^Grants Skill:') then grants = true end end
  local out = { grants = grants and spec.allocNodes[args.id] ~= nil, alloc = {}, holding = {} }
  for id, n in pairs(spec.allocNodes) do
    out.alloc[#out.alloc + 1] = id
    for _, d in ipairs(n.depends or {}) do if d.id == args.id then out.holding[#out.holding + 1] = id end end
  end
  return out
end

-- unallocated_givers {patterns} -> [id]: the unallocated nodes that are attribute nodes or have a line matching one of
-- the Lua patterns, by id
Q.unallocated_givers = function(args)
  local out = {}
  for id, node in pairs(build.spec.nodes) do
    local gives = node.isAttribute
    for _, line in ipairs(node.sd or {}) do
      for _, p in ipairs(args.patterns) do
        if tostring(line):match(p) then gives = true end
      end
    end
    if gives and not node.alloc then out[#out + 1] = id end
  end
  table.sort(out)
  return out
end

-- jewelled_sockets {loadout?} -> [id]: the spec's allocated sockets holding a jewel (spec.jewels), unsorted
Q.jewelled_sockets = function(args)
  local spec = Specs.spec(args)
  local out = {}
  for id, item in pairs(spec.jewels or {}) do if item ~= 0 and spec.allocNodes[id] then out[#out + 1] = id end end
  return out
end

-- socket_holder {loadout?, sockets} -> id: the untagged allocated main-tree node, no socket of the list, whose depends
-- hold one of the sockets, with the fewest depends (then the lowest id)
Q.socket_holder = function(args)
  local spec = Specs.spec(args)
  local sockets = Specs.set(args.sockets)
  local best, size
  for id, n in pairs(spec.allocNodes) do
    if not sockets[id] and not n.ascendancyName and n.type ~= 'ClassStart' and n.type ~= 'AscendClassStart' and (n.allocMode or 0) == 0 then
      local holds = false
      for _, d in ipairs(n.depends or {}) do if sockets[d.id] then holds = true end end
      local k = #(n.depends or {})
      if holds and (not best or k < size or (k == size and id < best)) then best, size = id, k end
    end
  end
  return best
end

-- node_facts {ids} -> {<id> = {asc, alloc, dist, name}}: each node's ascendancy (false when none), whether allocated,
-- its pathDist when PoB has a path to it (else false), and its name
Q.node_facts = function(args)
  local out = {}
  for _, id in ipairs(args.ids) do
    local node = build.spec.nodes[id]
    out[tostring(id)] = {
      asc = node.ascendancyName or false,
      alloc = build.spec.allocNodes[id] ~= nil,
      dist = (type(node.path) == 'table' and #node.path > 0 and (node.pathDist or 1000) < 1000) and node.pathDist or false,
      name = node.name,
    }
  end
  return out
end

-- notable_ids {ascendancy} -> {<name> = id}: the ascendancy's notables (isNotable) by name
Q.notable_ids = function(args)
  local out = {}
  for id, node in pairs(build.spec.nodes) do
    if node.ascendancyName == args.ascendancy and node.isNotable then out[node.name] = id end
  end
  return out
end

-- main_pool {} -> [{id, name, path, lines}]: node power's main-tree pool (D-417): every unallocated Normal, Notable or
-- Keystone main-tree node with modifiers, that no item grants and no locked ascendancy node hides, within 6 points
-- (PoB's pathDist, as PowerBuilder reads it); its path in allocation order and its stat line count
Q.main_pool = function(args)
  local spec = build.spec
  local granted = build.calcsTab.mainEnv.grantedPassives or {}
  local types = { Normal = true, Notable = true, Keystone = true }
  local out = {}
  for id, node in pairs(spec.nodes) do
    local hidden = false
    for _, uid in ipairs(node.unlockConstraint and node.unlockConstraint.nodes or {}) do
      local u = spec.nodes[uid]
      if u and u.ascendancyName and not u.alloc then hidden = true end
    end
    local dist = node.pathDist or 1000
    for _, leap in ipairs(node.intuitiveLeapLikesAffecting or {}) do
      if leap.alloc then dist = math.max(math.min(leap.pathDist or 1000, dist), 1) end
    end
    if types[node.type] and not node.ascendancyName and not node.alloc and node.modKey ~= '' and not granted[id]
        and not hidden and dist <= 6 and type(node.path) == 'table' and #node.path > 0 then
      local path = {}
      for i = #node.path, 1, -1 do path[#path + 1] = node.path[i].id end
      out[#out + 1] = { id = id, name = node.name, path = path, lines = #(node.sd or {}) }
    end
  end
  return out
end

-- ascendancy_pool {} -> [{id, name, path, lines}]: every unallocated notable of the build's ascendancy that PoB has a
-- path to; its path (node.path order) and its stat line count
Q.ascendancy_pool = function(args)
  local out = {}
  local asc = build.spec.curAscendClassName
  for id, node in pairs(build.spec.nodes) do
    if node.ascendancyName == asc and node.isNotable and not build.spec.allocNodes[id]
        and type(node.path) == 'table' and #node.path > 0 and (node.pathDist or 1000) < 1000 then
      local path = {}
      for _, p in ipairs(node.path) do path[#path + 1] = p.id end
      out[#out + 1] = { id = id, name = node.name, path = path, lines = #(node.sd or {}) }
    end
  end
  return out
end

-- path_measures {candidates} -> [{id, ok, dps, ehp}]: per candidate {id, path}, PoB's misc calculator with the path's
-- nodes added (Full DPS off): whether it ran, and whether it gave a number for CombinedDPS or TotalDPS, and for
-- TotalEHP or Life
Q.path_measures = function(args)
  local calcFunc = build.calcsTab:GetMiscCalculator()
  local out = {}
  for _, c in ipairs(args.candidates) do
    local add = {}
    for _, id in ipairs(c.path) do add[build.spec.nodes[id]] = true end
    local ok, res = pcall(calcFunc, { addNodes = add }, false)
    local num = function(k) return ok and type(res) == 'table' and type(res[k]) == 'number' end
    out[#out + 1] = { id = c.id, ok = ok and type(res) == 'table',
      dps = num('CombinedDPS') or num('TotalDPS'), ehp = num('TotalEHP') or num('Life') }
  end
  return out
end

-- multiple_choice_notables {} -> [{id, name, lines, options, variant?}]: the build's ascendancy's unallocated
-- multiple-choice notables, with their stat line count and their options: on 0_5 the option nodes linked to them
-- {id, name}; on 1_0 (U-8) a variant node's inline options {effectId, name}, with `variant` true.
Q.multiple_choice_notables = function(args)
  local out = {}
  local asc = build.spec.curAscendClassName
  for id, node in pairs(build.spec.nodes) do
    if node.ascendancyName == asc and node.isNotable and node.isMultipleChoice and not build.spec.allocNodes[id] then
      local options = {}
      for _, other in ipairs(node.linked or {}) do
        if other.isMultipleChoiceOption then options[#options + 1] = { id = other.id, name = other.name } end
      end
      out[#out + 1] = { id = id, name = node.name, lines = #(node.sd or {}), options = options }
    elseif node.ascendancyName == asc and node.isMultipleChoiceVariant and not build.spec.allocNodes[id] then
      local options = {}
      for _, option in ipairs(build.spec.tree.nodes[id].options or {}) do
        options[#options + 1] = { effectId = option.effectId, name = option.name }
      end
      out[#out + 1] = { id = id, name = node.name, lines = #(node.sd or {}), options = options, variant = true }
    end
  end
  return out
end

-- tree_ascendancy_nodes {ascendancy} -> {ids, notables, class}: the passive tree's nodes of that ascendancy and its
-- notables (each by id), and the active spec's ascendancy
Q.tree_ascendancy_nodes = function(args)
  local ids, notables = {}, {}
  for id, node in pairs(build.spec.tree.nodes) do
    if node.ascendancyName == args.ascendancy then
      table.insert(ids, id)
      if node.isNotable then table.insert(notables, id) end
    end
  end
  table.sort(ids)
  table.sort(notables)
  return { ids = ids, notables = notables, class = build.spec.curAscendClassName }
end

-- ascendancy_names {} -> [name]: every ascendancy the passive tree's nodes name, sorted
Q.ascendancy_names = function(args)
  local seen, out = {}, {}
  for _, node in pairs(build.spec.tree.nodes) do
    local name = node.ascendancyName
    if name and not seen[name] then seen[name] = true; table.insert(out, name) end
  end
  table.sort(out)
  return out
end

-- node_power_meets {pairs} -> [bool]: the bridge's node-power judge (API/NodePower.lua's meets) on each [value,
-- target]
Q.node_power_meets = function(args)
  local NP = require('API.NodePower')
  local out = {}
  for i, p in ipairs(args.pairs) do out[i] = NP.meets(p[1], p[2]) end
  return out
end

-- node_power_pace_judge {r, gain?, figures} -> reason or false: the bridge's pace judge (API/NodePower.lua's
-- pace_judge) on an exchange rate, a gain (nil: none measurable) and the figures [{label, loss}]
Q.node_power_pace_judge = function(args)
  local figures = {}
  for i, x in ipairs(args.figures) do figures[i] = { label = x.label, loss = x.loss } end
  return require('API.NodePower').pace_judge(args.r, args.gain, figures) or false
end

-- jewel_tree_shape {text, socket, nodes} -> {alloc, shape}: the bridge's own add_item_text of the jewel `text` into
-- `Jewel <socket>`, then its set_tree of `nodes` on the active class; the allocated ids (sorted) and node power's
-- tree_shape of the active spec
Q.jewel_tree_shape = function(args)
  local BuildOps = require('API.BuildOps')
  local item, err = BuildOps.add_item_text({ text = args.text, slotName = 'Jewel ' .. args.socket })
  if not item then error(err) end
  local spec = build.spec
  local ok, why = BuildOps.set_tree({ classId = spec.curClassId, ascendClassId = spec.curAscendClassId, secondaryAscendClassId = 0,
    nodes = args.nodes, treeVersion = spec.treeVersion })
  if not ok then error(why) end
  local alloc = {}
  for id in pairs(build.spec.allocNodes) do alloc[#alloc + 1] = id end
  table.sort(alloc)
  return { alloc = alloc, shape = require('API.NodePower').tree_shape() }
end

-- alloc_modes {loadout?, mainOnly?} -> {id = allocMode}: each allocated node's weapon-set tag (allocMode, 0 when unset)
-- in the active spec, or in the spec the loadout named `loadout` links; `mainOnly`: main-tree nodes only (no ascendancy
-- node, no class start).
Q.alloc_modes = function(args)
  local spec = build.spec
  if args.loadout then spec = build.treeTab.specList[build:GetLoadoutByName(args.loadout).specId] end
  local out = {}
  for id, n in pairs(spec.allocNodes) do
    if not args.mainOnly or (not n.ascendancyName and n.type ~= 'ClassStart' and n.type ~= 'AscendClassStart') then
      out[tostring(id)] = n.allocMode or 0
    end
  end
  return out
end

-- The tree a query reads: `treeVersion` when given, else the loaded build's spec's, else the pin's latest (tests name
-- their tree: a fixture's tree is not the pin's latest after an upgrade adds one).
local function query_tree(args)
  local version = args.treeVersion or (build and build.spec and build.spec.treeVersion) or latestTreeVersion
  return main:LoadTree(version) or error('tree version ' .. tostring(version) .. ' is not served', 0)
end

-- notable {key, treeVersion?} -> {id, recipe}: the notable whose lowercased name is `key` (notableMap) on the query's
-- tree (query_tree): its node id and its recipe of emotions
Q.notable = function(args)
  local node = query_tree(args).notableMap[args.key]
  return { id = node.id, recipe = node.recipe }
end

-- count_alloc_nodes {} -> [n...]: every value build.spec:CountAllocNodes() returns, in order (used, ascendancy used,
-- ..., then the weapon-set points of sets 1 and 2 at 5 and 6)
Q.count_alloc_nodes = function(args)
  return { build.spec:CountAllocNodes() }
end

-- regular_nodes_from {className, from, count, treeVersion?} -> {nodes, attributes}: `count` connected regular nodes of
-- the query's tree (query_tree), breadth first from node `from` off the class's start (lower link ids first; the
-- start's other exits, ascendancy nodes, starts, masteries, choice options, sockets, jewel-socket holders and nodes an
-- unlock constraint locks left out), and which of them are attribute nodes
Q.regular_nodes_from = function(args)
  local tree = query_tree(args)
  local nodes, start = tree.nodes, nil
  for _, c in pairs(tree.classes) do if c.name == args.className then start = c.startNodeId end end
  local seen = { [start] = true }
  for _, o in ipairs(nodes[start].linkedId) do seen[o] = true end
  local picked, attributes, queue, qi = { args.from }, {}, { args.from }, 1
  while qi <= #queue and #picked < args.count do
    local id = queue[qi]; qi = qi + 1
    local links = {}
    for _, o in ipairs(nodes[id].linkedId or {}) do links[#links + 1] = o end
    table.sort(links)
    for _, o in ipairs(links) do
      local n = nodes[o]
      if n and not seen[o] and #picked < args.count and not n.ascendancyName and n.type ~= 'ClassStart'
          and n.type ~= 'AscendClassStart' and n.type ~= 'Mastery' and not n.isMultipleChoiceOption and n.type ~= 'Socket'
          and not n.containJewelSocket and not n.unlockConstraint then
        seen[o] = true
        queue[#queue + 1] = o
        picked[#picked + 1] = o
        if n.isAttribute then attributes[#attributes + 1] = o end
      end
    end
  end
  return { nodes = picked, attributes = attributes }
end

return M
