-- API/TestOps.lua
-- The test-only surface (D-534, C-72; under C-2's test gate): the reads and probes of PoB's state that the tests
-- need and no tool action gives. Tests reach PoB only through the bridge (amendment 17 §11): what a test asks of
-- PoB's internals is written here, once, so a PoB upgrade that moves them is fixed in the bridge, not in the tests,
-- and the ratchet (tests/fixtures/pob-reads.json, D-533) counts these reads with the rest of the bridge's.
--
-- Registered by Handlers.lua only when the engine runs with POB_API_TEST_ACTIONS=1, as the test action
--   __test_ops {op, query, args?}   -> {result = <the query's value>}
--   __test_ops {op, list = true}    -> {result = [<the op's query names, sorted>]}
-- Without the flag `__test_ops` is UNKNOWN_ACTION, like every test action.
--
-- An operation is a family of named queries, one module each under API/TestOps/ (loaded on its first call, so one
-- module's fault doesn't stop the others):
--   build   the build as a whole: level, loadouts, sets, configuration, the calculated output and its environment
--   data    PoB's game data: gems and their effects, skills, minions, mods, bases, uniques, essences, the tree's nodes
--   item    items: one built from text, crafted from a base or read from a slot, and the item and rune lists
--   skills  socket groups, their gems and active skills, minions, and support application
--   tree    the passive tree: allocated nodes, paths, node lookups, node power's pools
-- Shared helpers are API/TestOps/Common.lua. A query is `function(args) ... return value end`, `args` the request's
-- decoded `args` object ({} when absent); a query that raises fails the request with EXCEPTION. An unknown op or
-- query fails with FAILED, naming the known ones. The TypeScript side lists the ops as TEST_OPS
-- (src/engine/schemas.ts) and calls them through tests/helpers/testOps.ts; each op has a contract test,
-- `testops.<op>: ...` in tests/integration/contract.testops.test.ts.

local M = {}

-- The operations, each with its module under API/TestOps/.
M.OPS = {
  build = 'API.TestOps.Build',
  data = 'API.TestOps.Data',
  item = 'API.TestOps.Item',
  skills = 'API.TestOps.Skills',
  tree = 'API.TestOps.Tree',
}

local function sorted_keys(t)
  local out = {}
  for k in pairs(t) do out[#out + 1] = k end
  table.sort(out)
  return out
end

M.names = function()
  return sorted_keys(M.OPS)
end

-- The op's query table, loading its module on first use; nil and a message when it can't be loaded.
local loaded = {}
local function queries_of(op)
  if loaded[op] then return loaded[op] end
  local ok, mod = pcall(require, M.OPS[op])
  if not ok then return nil, 'TestOps ' .. op .. ' failed to load: ' .. tostring(mod) end
  if type(mod) ~= 'table' or type(mod.queries) ~= 'table' then
    return nil, 'TestOps ' .. op .. ' has no query table'
  end
  loaded[op] = mod.queries
  return mod.queries
end

M.queries_of = queries_of

-- The __test_ops handler.
M.handle = function(params)
  local op = params.op
  if type(op) ~= 'string' or not M.OPS[op] then
    return { ok = false, error = 'unknown TestOps operation ' .. tostring(op) .. '; operations: ' .. table.concat(M.names(), ', ') }
  end
  local queries, err = queries_of(op)
  if not queries then return { ok = false, error = err } end
  if params.list == true then return { ok = true, result = sorted_keys(queries) } end
  local fn = type(params.query) == 'string' and queries[params.query] or nil
  if type(fn) ~= 'function' then
    return { ok = false, error = 'unknown ' .. op .. ' query ' .. tostring(params.query) .. '; queries: ' .. table.concat(sorted_keys(queries), ', ') }
  end
  local args = type(params.args) == 'table' and params.args or {}
  return { ok = true, result = fn(args) }
end

return M
