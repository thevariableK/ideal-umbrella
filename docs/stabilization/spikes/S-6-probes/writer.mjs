// Spike S-6 (S1) prototype: a plan (schema 11) written straight to a PoB2 build XML, one loadout per stage, no engine.
// node writer.mjs <plan.json> <out.xml> <dialect: v023|v025> [classId ascendClassId]
// Covers: tree (nodes, ascendancy nodes, weapon-set tags, attribute choices, tree jewels), items (slots, toggles,
// the item set's weapon set), skill groups (enabled, Full DPS, count, gems by name with level, quality, enabled,
// corruption; a group's weapon set), config (listed options, custom modifiers), level, main selection.
// Leaves out (the bridge does them live today): base implicits (D-435), anoint, companion, minion skill, granted-skill
// copies' adoption, read-plan file config, owned-quality rules.
import fs from 'fs';

const [planPath, outPath, dialect = 'v025', classId = '9', ascendClassId = '3'] = process.argv.slice(2);
const plan = JSON.parse(fs.readFileSync(planPath, "utf8"));
// ITEMS_FROM=<compiled xml>: take each slot item text and tree jewel text from the bridge-compiled file (same loadout title),
// isolating what the writer lacks in items (base implicits, default quality, PoB normalisation) from everything else.
const ITEMS_FROM = process.env.ITEMS_FROM ? fs.readFileSync(process.env.ITEMS_FROM, "utf8") : null;
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const fxItems = new Map(), fxSlots = new Map(), fxSockets = new Map();
if (ITEMS_FROM) {
  for (const m of ITEMS_FROM.matchAll(/<Item id="(\d+)"[^>]*>([\s\S]*?)<\/Item>/g)) fxItems.set(m[1], unesc(m[2].replace(/<ModRange[^>]*\/>/g, "")).split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join("\n"));
  for (const m of ITEMS_FROM.matchAll(/<ItemSet [^>]*title="([^"]*)"[^>]*>([\s\S]*?)<\/ItemSet>/g)) for (const s of m[2].matchAll(/<Slot [^>]*>/g)) { const n=/name="([^"]*)"/.exec(s[0])[1], id=/itemId="(\d+)"/.exec(s[0])[1]; fxSlots.set(unesc(m[1])+"|"+n, id); }
  for (const m of ITEMS_FROM.matchAll(/<Spec [^>]*title="([^"]*)"[^>]*>([\s\S]*?)<\/Spec>/g)) for (const s of m[2].matchAll(/<Socket nodeId="(\d+)" itemId="(\d+)"\/>/g)) fxSockets.set(unesc(m[1])+"|"+s[1], s[2]);
}
const fxText = (key, map, fallback) => { if (!ITEMS_FROM) return fallback; const id = map.get(key); return id && fxItems.has(id) ? fxItems.get(id) : fallback; };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const attrs = (o) => Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
const el = (name, a, children) => (children === undefined ? `<${name}${attrs(a)}/>` : `<${name}${attrs(a)}>${children}</${name}>`);
const ATTR = { strength: 'strNodes', dexterity: 'dexNodes', intelligence: 'intNodes' };
const CORRUPT = { plus_one_level: 1, minus_one_level: -1, corrupted: 0 };

const items = [];
const itemId = (text) => { items.push(text); return items.length; };
const specs = [], itemSets = [], skillSets = [], configSets = [];
plan.stages.forEach((st, k) => {
  const id = k + 1;
  const title = st.loadoutName;
  // Tree
  const t = st.tree;
  const over = { strNodes: [], dexNodes: [], intNodes: [] };
  for (const c of t.attributeChoices ?? []) over[ATTR[c.attribute]].push(c.node);
  const jewels = (st.items.treeJewels ?? []).map((j) => el('Socket', { nodeId: j.node, itemId: itemId(fxText(title + "|" + j.node, fxSockets, j.text)) }));
  const ws = [];
  if (t.weaponSetNodes?.set1?.length) ws.push(el('WeaponSet1', { nodes: t.weaponSetNodes.set1.join(',') }));
  if (t.weaponSetNodes?.set2?.length) ws.push(el('WeaponSet2', { nodes: t.weaponSetNodes.set2.join(',') }));
  specs.push(el('Spec', { title, treeVersion: plan.versions.treeVersion, classId, ascendClassId, nodes: [...t.nodes, ...t.ascendancyNodes].join(',') },
    el('Sockets', {}, jewels.join('')) + ws.join('') +
    el('Overrides', {}, el('AttributeOverride', { strNodes: over.strNodes.join(','), dexNodes: over.dexNodes.join(','), intNodes: over.intNodes.join(',') }))));
  // Items
  const active = new Map((st.items.toggles ?? []).map((x) => [x.slot, x.active]));
  const slots = st.items.slots.map((s) => el('Slot', { name: s.slot, itemId: itemId(fxText(title + "|" + s.slot, fxSlots, s.text)), active: active.has(s.slot) ? String(active.get(s.slot)) : undefined }));
  const set2 = st.items.useSecondWeaponSet === true;
  itemSets.push(el('ItemSet', { id, title, ...(dialect === 'v025' ? { weaponSet: set2 ? 2 : 1 } : { useSecondWeaponSet: String(set2) }) }, slots.join('')));
  // Skills
  const groups = st.skills.groups.map((g, gi) => {
    const named = st.skills.rolledGroup === gi + 1;
    const count = g.count ?? (named ? 1 : undefined);
    let setAttrs = {};
    if (g.weaponSet !== undefined) {
      setAttrs = dialect === 'v025'
        ? { set1: String(g.weaponSet === 1), set2: String(g.weaponSet === 2), set3: 'false' }
        : { slot: g.weaponSet === 2 ? 'Weapon 1 Swap' : 'Weapon 1' };
    }
    const main = st.skills.main.group === gi + 1;
    const gems = g.gems.map((gem) => el('Gem', {
      nameSpec: gem.name, level: gem.level, quality: gem.quality ?? 0, enabled: String(gem.enabled !== false),
      ...(gem.corrupt !== undefined ? { corrupted: 'true', corruptLevel: CORRUPT[gem.corrupt] } : {}),
      ...(main ? { statSetIndex: st.skills.main.statSet ?? 1 } : {}),
    }));
    return el('Skill', { label: g.label ?? '', enabled: String(g.enabled !== false), includeInFullDPS: String(named), groupCount: count,
      mainActiveSkill: main ? st.skills.main.activeSkill : 1, ...setAttrs }, gems.join(''));
  });
  skillSets.push(el('SkillSet', { id, title }, groups.join('')));
  // Config
  const inputs = [];
  for (const e of [...st.config.earned, ...st.config.scenario]) {
    const v = e.value;
    const typeKey = typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'boolean' : 'string';
    inputs.push(el('Input', { name: e.option, [typeKey]: String(v) }));
  }
  const custom = (st.config.customMods ?? []).map((m) => m.text).join('\n');
  if (custom !== '') {
    inputs.push(dialect === 'v025'
      ? el('CustomModifierBlock', { title: 'Default', enabled: 'true' }, esc(custom))
      : el('Input', { name: 'customMods', string: custom }));
  }
  configSets.push(el('ConfigSet', { id, title }, inputs.join('')));
});
const last = plan.stages.length;
const st = plan.stages[last - 1];
const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' + el('PathOfBuilding2', {},
  el('Build', { level: st.level, targetVersion: '0_1', characterLevelAutoMode: 'false', className: plan.roll.className,
    ascendClassName: plan.roll.ascendancy, mainSocketGroup: st.skills.main.group, viewMode: 'TREE' }, '') +
  el('Tree', { activeSpec: last }, specs.join('')) +
  el('Items', { activeItemSet: last }, items.map((text, i) => el('Item', { id: i + 1 }, esc(text))).join('') + itemSets.join('')) +
  el('Skills', { activeSkillSet: last }, skillSets.join('')) +
  el('Config', { activeConfigSet: last }, configSets.join('')));
fs.writeFileSync(outPath, xml);
console.log(outPath, xml.length, 'bytes', items.length, 'items');
