# S-8 probes

`order.lua` is the review verifier's engine-free check for cluster K5 of `../S-8-upgrades-design-review.md`. Node power
relies on `pairs(spec.nodes)` running in PowerBuilder's order, because `modKey` twins are cached first-measured
(`pob-api/API/NodePower.lua:625-640`). The script fills a table with 4,914 random integer keys in 1..65535 (the size of
the 0_5 tree), then copies it into a plain table twice: once in the original's own `pairs` order, once in sorted order.
It prints how many positions of each copy's `pairs` order differ from the original's. It loads no PoB tree and no bridge
code. Run it from a temp folder with plain LuaJIT: `luajit order.lua`. On 2026-12-12, with the checkout's LuaJIT 2.1, it
printed 1,593 and 1,706. The exact counts depend on LuaJIT's version and hashing; any non-zero count makes the point.
