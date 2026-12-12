-- Loads a build XML in headless PoB, reports its spec's tree version, then runs PoB's own
-- "Convert to <latest>" and reports what is left. Survey A of spike S-5.
-- usage (cwd = the src/ folder of a COPY of the pin): luajit loadprobe.lua <build.xml>
-- PoB's chatter goes to stderr; the report goes to stdout.
do local stderr = io.stderr; print = function(...) local p = {} for i = 1, select('#', ...) do p[i] = tostring((select(i, ...))) end stderr:write(table.concat(p, '\t') .. '\n') end end
package.path = '../runtime/lua/?.lua;../runtime/lua/?/init.lua;' .. package.path; package.cpath = '../runtime/?.dll;' .. package.cpath
local xmlPath = arg[1]
if not xmlPath then io.stderr:write('usage: luajit loadprobe.lua <build.xml>\n') os.exit(2) end
local ok, err = pcall(dofile, 'HeadlessWrapper.lua'); if not ok then io.stdout:write('boot failed ' .. tostring(err) .. '\n') os.exit(1) end
local function count(t) local n = 0 for _ in pairs(t or {}) do n = n + 1 end return n end
local out = io.stdout
out:write('latestTreeVersion=' .. tostring(latestTreeVersion) .. '\n')
newBuild()
out:write('newBuild spec.treeVersion=' .. tostring(build.spec.treeVersion) .. '\n')
local f = assert(io.open(xmlPath, 'rb')); local xml = f:read('*a'); f:close()
loadBuildFromXML(xml, 'probe')
local spec = build.spec
out:write(string.format('loaded: spec.treeVersion=%s class=%s asc=%s allocNodes=%d showConvert=%s\n', tostring(spec.treeVersion), tostring(spec.curClassName), tostring(spec.curAscendClassName), count(spec.allocNodes), tostring(build.treeTab.showConvert)))
-- PoB's own conversion, as the Convert button does it (TreeTab:ConvertToVersion(version, remove=false, success=false))
build.treeTab:ConvertToVersion(latestTreeVersion, false, false)
local c = build.spec
out:write(string.format('converted: spec.treeVersion=%s class=%s asc=%s allocNodes=%d specs=%d\n', tostring(c.treeVersion), tostring(c.curClassName), tostring(c.curAscendClassName), count(c.allocNodes), #build.treeTab.specList))
