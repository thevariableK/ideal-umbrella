# The shake-down's scoring key

The scoring key of amendment 17's shake-down (§15, D-538; C-73): the code root causes of the port draft's breaks (its
§3–§14) and S-5's clusters, each tagged with the port it belongs to, non-breaks removed, and those M-31's structure
absorbed marked so. The port draft's §15–§17 (the rule-changer index, the digests, `pob-gaps.md`) are listed apart,
tagged "content", and not counted in the code measure.

**Who fills it, and when.** The coordinator commits the key's lines before the first port (v0.24.0) starts, from the
port draft's branch `pin/v0.25.0` and S-5 (a17 §15). WU-178 commits only the form; the lines are not written yet.
Blind porting agents never see this file: the isolated repository leaves `docs/upgrades/` out.

**How it scores.** A scorer agent that took no part in the ports compares each port's root causes, from its upgrade
record's measures, with these lines. A root cause is **named by a check** when an item of that check's report points at
it; a tie between a check and the gate goes to the check. A root cause first named in the coordinator's edit to a brief
scores "coordinator".

## The line form (a17 Appendix A.7)

One line per root cause:

```
<id> | <port: v0.24.0, v0.25.0 or either> | <cause> | <source: port draft § or S-5 cluster> | <absorbed by M-31?>
```

`<id>` is `K-<n>`, numbered in order; `<absorbed by M-31?>` is "absorbed by M-31" or "no". A content line (the port
draft's §15–§17) has "content" in place of the port, and is not counted.

## Code root causes

(none yet: the coordinator commits them before the first port starts)

## Content (not counted)

(none yet)
