// Group churn.json by surface (S-7 §1.1). Usage: node surfaces.mjs <churn.json> <scripts/pob-internals.symbols.json>
import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const symbols = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const C = (c) => `src/Classes/${c}.lua`, M = (m) => `src/Modules/${m}.lua`;
const ctorNorm = (k) => k.replace(/^(\w+)Class:\1$/, '<ctor>');
const S = {
  '1 headless': { files: ['src/HeadlessWrapper.lua', 'src/_SimpleGraphic.def.lua'], whole: true },
  '2 save/load': { fns: { [C('ItemsTab')]: ['ItemsTabClass:Load', 'ItemsTabClass:Save', 'loadWeaponSet'], [C('SkillsTab')]: ['SkillsTabClass:Load', 'SkillsTabClass:Save', 'SkillsTabClass:LoadSkill'], [C('ConfigTab')]: ['ConfigTabClass:Load', 'ConfigTabClass:Save'], [C('TreeTab')]: ['TreeTabClass:Load', 'TreeTabClass:Save', 'TreeTabClass:PostLoad'], [C('PassiveSpec')]: ['PassiveSpecClass:Load', 'PassiveSpecClass:Save', 'PassiveSpecClass:PostLoad'], [M('Build')]: ['buildMode:Load', 'buildMode:Save', 'buildMode:LoadDB', 'buildMode:LoadDBFile', 'buildMode:SaveDB', 'buildMode:SaveDBFile'], [C('CalcsTab')]: ['CalcsTabClass:Load', 'CalcsTabClass:Save'] } },
  '3 calc entry': { fns: { [C('CalcsTab')]: ['CalcsTabClass:BuildOutput', 'CalcsTabClass:GetMiscCalculator'], [M('Calcs')]: '*' } },
  '4 UI-tab internals': { fns: { [C('ConfigTab')]: ['<ctor>', 'ConfigTabClass:BuildModList', 'ConfigTabClass:UpdateControls', 'ConfigTabClass:GetDefaultState', 'ConfigTabClass:SetActiveConfigSet'], [C('SkillsTab')]: ['<ctor>', 'SkillsTabClass:ProcessSocketGroup', 'SkillsTabClass:UpdateGlobalGemCountAssignments', 'SkillsTabClass:ProcessGemLevel', 'SkillsTabClass:SetActiveSkillSet'], [C('ItemsTab')]: ['<ctor>', 'ItemsTabClass:AddItem', 'ItemsTabClass:PopulateSlots', 'ItemsTabClass:SetActiveItemSet', 'ItemsTabClass:IsItemValidForSlot', 'ItemsTabClass:UpdateSockets', 'ItemsTabClass:CopyAnointsAndAugments', 'ItemsTabClass:GetValidRunesForItem', 'ItemsTabClass:IsSocketBoundRune'], [C('TreeTab')]: ['TreeTabClass:SetActiveSpec'], [M('Build')]: ['buildMode:Init', 'buildMode:SyncLoadouts', 'buildMode:SetActiveLoadout', 'buildMode:GetLoadoutByName', 'buildMode:RefreshStatList'] } },
  '5a Item class': { fns: { [C('Item')]: '*' } },
  '5b PassiveSpec class': { fns: { [C('PassiveSpec')]: '*' } },
  '7 trade classes': { fns: { [C('TradeQuery')]: '*', [C('TradeQueryGenerator')]: '*', [C('TradeQueryRequests')]: '*', [C('TradeHelpers')]: '*' } },
  '8 class system': { fns: { [M('Common')]: ['new', 'newClass', 'getClass', 'addSuperParents', 'parentCall', 'parentIndex', 'makeUnconstructedMeta', 'wrapConstructor'] } },
};
// The bridge's own symbol list (methods only), mapped to files.
const MAP = { itemsTab: C('ItemsTab'), skillsTab: C('SkillsTab'), calcsTab: C('CalcsTab'), configTab: C('ConfigTab'), treeTab: C('TreeTab'), spec: C('PassiveSpec'), tree: C('PassiveTree'), main: M('Main'), build: M('Build') };
const bridge = {};
for (const g of Object.values(symbols.groups)) for (const s of g) {
  const m = s.match(/([\w.]+):(\w+)$/); if (!m) continue;
  const owner = m[1].split('.').pop(); const meth = m[2];
  let file = MAP[owner] || (s.startsWith('common.classes.') ? C(s.split('.')[2].split(':')[0]) : null);
  if (!file) continue;
  (bridge[file] ||= []).push(meth);
}
S['B bridge symbols (methods)'] = { fns: Object.fromEntries(Object.entries(bridge).map(([f, ms]) => [f, ms.map((m) => new RegExp(`:${m}$`))])) };

const match = (want, k) => want === '*' || want.some((w) => (w instanceof RegExp ? w.test(k) : w === k));
const rows = [];
for (const [name, s] of Object.entries(S)) {
  const row = { name, per: [] };
  for (const iv of d.intervals) {
    let changed = 0, added = 0, removed = 0, lines = 0, details = [];
    if (s.whole) {
      for (const f of s.files) { const x = iv.files[f]; if (!x) continue; const n = x.numstat.add + x.numstat.del; if (n || x.exists[0] !== x.exists[1]) { changed++; lines += n; details.push(`${f.split('/').pop()}${x.exists[0] ? '' : '(new)'} +${x.numstat.add}/-${x.numstat.del}`); } }
    } else {
      for (const [f, want] of Object.entries(s.fns)) {
        const x = iv.files[f]; if (!x) continue;
        const ch = x.changed.map(ctorNorm), ad = x.added.map(ctorNorm), rm = x.removed.map(ctorNorm);
        // a ctor renamed between styles counts as changed
        const adS = new Set(ad), rmS = new Set(rm);
        for (const k of adS) if (rmS.has(k)) { adS.delete(k); rmS.delete(k); ch.push(k); }
        const c = ch.filter((k) => match(want, k)), a = [...adS].filter((k) => match(want, k) && !k.includes('#')), r = [...rmS].filter((k) => match(want, k) && !k.includes('#'));
        changed += c.length; added += a.length; removed += r.length;
        if (c.length + a.length + r.length) details.push(`${f.split('/').pop()}: ${[...c, ...a.map((k) => '+' + k), ...r.map((k) => '-' + k)].map((k) => k.replace(/^\w+Class:|^buildMode:/, '')).join(',')}`);
        if (c.length + a.length + r.length) lines += x.numstat.add + x.numstat.del;
      }
    }
    row.per.push({ iv: `${iv.from}..${iv.to}`, changed, added, removed, lines, details });
  }
  rows.push(row);
}
const short = d.intervals.map((iv) => iv.to.replace('v0.', ''));
console.log('| Surface | ' + short.join(' | ') + ' | intervals touched |');
console.log('|---|' + short.map(() => '---:').join('|') + '|---:|');
for (const r of rows) {
  const cells = r.per.map((p) => (p.changed + p.added + p.removed) ? String(p.changed + p.added + p.removed) : '·');
  console.log(`| ${r.name} | ${cells.join(' | ')} | ${r.per.filter((p) => p.changed + p.added + p.removed).length}/15 |`);
}
console.log('\nDETAILS');
for (const r of rows) { console.log('## ' + r.name); for (const p of r.per) if (p.details.length) console.log(`  ${p.iv}: ${p.details.join(' ; ')}`.slice(0, 700)); }
