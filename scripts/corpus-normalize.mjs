/**
 * The corpus's normalization rules (amendment 17 §4, D-527, C-68, Appendix A.1), all of them, each named. A rule hides
 * what moves between two runs of the same code on the same pin for a reason that isn't the code: the clock, the
 * temporary folders, the run's date, the stamps in snapshot and backup names, and the ids PoB gives items (§4's five),
 * and the order of what PoB writes from a `pairs` loop (`pob-table-order`, added at WU-170's capture: LuaJIT seeds its
 * string hash per process, so the order of a table keyed by name changes between two runs, as two captures showed in
 * every saved build and build code; it reorders, and never changes a line or a figure). Nothing else is hidden: a
 * figure that moves is a finding, never a new rule.
 *
 * `normalize(value, ctx)` walks a raw reply (strings, numbers, arrays, objects) and returns `{ value, applied }`, the
 * names of the rules that changed something, in RULES' order. `ctx` is the run's context, as the corpus harness
 * records it: `{ tmpRoots: [<folder>], tmpDir: <os.tmpdir()>, dates: [<YYYY-MM-DD>], window: [<from ms>, <to ms>] }`
 * (`contextOf` builds it from a section's raw file).
 *
 * Each rule has `text(s, ctx)` for a string, and may have `member(key, value, ctx)` for an object's member: it returns
 * the member's replacement value, or undefined to leave the member to the walk.
 */
import os from 'node:os';
import zlib from 'node:zlib';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A folder's spellings: as given, with the other slash, and the drive letter in both cases. */
function spellings(dir) {
  const out = new Set();
  for (const d of [dir, dir.replace(/\\/g, '/'), dir.replace(/\//g, '\\')]) {
    out.add(d);
    if (/^[A-Za-z]:/.test(d)) {
      out.add(d[0].toLowerCase() + d.slice(1));
      out.add(d[0].toUpperCase() + d.slice(1));
    }
  }
  return [...out].sort((a, b) => b.length - a.length);
}

/** The members that hold a duration in milliseconds: a compile record's `timing` and a stage's `elapsedMs` (C-33). */
const TIMING_KEYS = /^(?:elapsedMs|totalMs|checkMs|finishMs|exportMs)$/;

/** A stamp of the snapshot and backup id format (C-16): an ISO time with `:` and `.` as `-`, and a same-millisecond suffix. */
const STAMP = /\b\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z(?:-\d+)?/g;

export const RULES = [
  {
    name: 'snapshot-and-backup-names',
    what: "the time stamp in a snapshot's id and a backup's file name (`2026-12-13T10-11-12-345Z_tag.xml`)",
    text: (s) => s.replace(STAMP, '<stamp>'),
  },
  {
    name: 'temporary-paths',
    what: 'a temporary folder the run made (its builds, guides and state folders, a script\'s copy), and any other under the system\'s temporary folder',
    text: (s, ctx) => {
      let out = s;
      for (const root of ctx.tmpRoots ?? []) for (const sp of spellings(root)) out = out.split(sp).join('<tmp>');
      for (const sp of spellings(ctx.tmpDir ?? os.tmpdir())) {
        out = out.replace(new RegExp(`${esc(sp)}[\\\\/][A-Za-z0-9._~-]+`, 'g'), '<tmp>');
      }
      return out;
    },
  },
  {
    name: 'timings',
    what: 'a duration the run took: a timing member in milliseconds, "in 1.2 s" (a compile), "11.4 s CPU, 0.3 s of it" (node power), the watcher\'s "5s ago"',
    member: (key, value) => (TIMING_KEYS.test(key) && typeof value === 'number' ? '<ms>' : undefined),
    text: (s) =>
      s
        .replace(/\b(in|took|after|elapsed:?|wall)\s+\d+(?:\.\d+)?\s?(ms|s)\b/gi, (_, w, u) => `${w} <${u.toLowerCase()}>`)
        .replace(/\b\d+(?:\.\d+)?\s?s CPU\b/g, '<s> CPU')
        .replace(/\b\d+(?:\.\d+)?\s?s of it\b/g, '<s> of it')
        .replace(/\b\d+(?:\.\d+)?\s?(?:ms|s|m|h|d)(?= ago\b)/g, '<s>')
        .replace(/"(elapsedMs|totalMs|durationMs)":\s*\d+(?:\.\d+)?/g, '"$1": "<ms>"'),
  },
  {
    name: 'dates',
    what: "the run's own date and time: an ISO time or a date on a day the run ran, a run folder's date (`<slug>/2026-12-13-1`)",
    text: (s, ctx) => {
      let out = s;
      for (const day of ctx.dates ?? []) {
        const d = esc(day);
        out = out
          .replace(new RegExp(`${d}T\\d{2}:\\d{2}(?::\\d{2}(?:\\.\\d+)?)?(?:Z|[+-]\\d{2}:?\\d{2})?`, 'g'), '<date>')
          .replace(new RegExp(`${d}(?: \\d{2}:\\d{2}(?::\\d{2})?(?: UTC)?)?`, 'g'), '<date>');
        const compact = day.replace(/-/g, '');
        out = out.replace(new RegExp(`\\b${compact}(?:[-T]?\\d{6})?\\b`, 'g'), '<date>');
        // The locale's form, as a snapshot's list shows it: `12/13/2026, 11:12:21 AM`.
        const [y, m, dd] = day.split('-').map(Number);
        out = out.replace(new RegExp(`\\b${m}/${dd}/${y}(?:, \\d{1,2}:\\d{2}(?::\\d{2})?(?: [AP]M)?)?`, 'g'), '<date>');
      }
      return out;
    },
  },
  {
    name: 'item-ids',
    what: 'the ids PoB gives items in a build (`<Item id="3">`, `itemId="3"`, a slot\'s `id 3`), and a pasted jewel\'s `jewel_<ms>`',
    text: (s) =>
      s
        .replace(/(<Item\b[^>]*?\bid=")\d+(")/g, '$1<id>$2')
        .replace(/(\bitemId=")\d+(")/g, '$1<id>$2')
        .replace(/\bjewel_\d{10,}\b/g, 'jewel_<id>'),
  },
];

// ---------------------------------------------------------------------------------------------------------------
// PoB's table order

/** PoB's build code (C-42) decoded to its XML: base64url, then zlib. Null when it isn't one. */
export function decodeBuildCode(code) {
  if (typeof code !== 'string' || code.length < 100 || !/^[A-Za-z0-9_-]+=*$/.test(code)) return null;
  try {
    const xml = zlib.inflateSync(Buffer.from(code.replace(/-/g, '+').replace(/_/g, '/'), 'base64')).toString('utf8');
    return xml.includes('<PathOfBuilding2') ? xml : null;
  } catch {
    return null;
  }
}

/** XML as a build code: zlib, then base64url. */
export function encodeBuildCode(xml) {
  return zlib.deflateSync(Buffer.from(xml, 'utf8'), { level: 9 }).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
}

/**
 * The parents whose children PoB writes from a `pairs` loop over a table keyed by name: the build file's sections
 * (`Modules/Build.lua`, `SaveDB`'s loop over the savers), a config set's inputs and placeholders (`Classes/ConfigTab.lua`,
 * `Save`), the calcs tab's inputs and sections (`Classes/CalcsTab.lua`, `Save`), and an item set's slots and jewel
 * sockets (`Classes/ItemsTab.lua`, `Save`'s loop over `self.slots`), and a spec's tree jewel sockets (`Classes/PassiveSpec.lua`, `Save`'s loop over
 * `self.jewels`). The order of their children means
 * nothing to PoB's load, which reads each by name.
 */
const PAIRS_PARENTS = new Set(['PathOfBuilding2', 'ConfigSet', 'Calcs', 'ItemSet', 'Sockets']);

/**
 * The attribute lists PoB writes from a `pairs` loop, by element: a spec's allocated nodes and mastery effects, and a
 * weapon set's nodes (`pob:Classes/PassiveSpec.lua#PassiveSpecClass:Save`, its loops over `self.allocNodes` and
 * `self.masterySelections`). Each is a set to PoB's load; its order moves between runs (found at M-31's acceptance, in
 * three compile records' import codes). Sorted: node ids as numbers, mastery effects (`{mastery,effect}`) as text.
 */
const PAIRS_LISTS = { nodes: 'ids', masteryEffects: 'pairs' };
const sortPairsList = (kind, value) => {
  if (value === '') return value;
  if (kind === 'ids') {
    const ids = value.split(',');
    return ids.every((x) => /^\d+$/.test(x)) ? ids.sort((a, b) => Number(a) - Number(b)).join(',') : value;
  }
  const items = value.match(/\{[^}]*\}/g);
  return items && items.join(',') === value ? items.sort().join(',') : value;
};
const sortListAttr = (element, attr) => {
  if (element !== 'Spec' && !/^WeaponSet\d+$/.test(element)) return attr;
  const m = /^([\w:.-]+)="([^"]*)"$/.exec(attr);
  if (!m || !(m[1] in PAIRS_LISTS)) return attr;
  return `${m[1]}="${sortPairsList(PAIRS_LISTS[m[1]], m[2])}"`;
};

const TOKEN = /<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*"[^"]*")*)\s*(\/?)>/g;

/**
 * PoB's XML with every element's attributes sorted, PAIRS_PARENTS' children sorted and PAIRS_LISTS' lists sorted; the
 * XML itself when it can't be read.
 */
export function canonicalPobXml(xml) {
  const root = { name: null, children: [] };
  const stack = [root];
  let last = 0;
  let m;
  TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(xml)) !== null) {
    const top = stack[stack.length - 1];
    if (m.index > last) top.children.push({ text: xml.slice(last, m.index) });
    last = TOKEN.lastIndex;
    if (m[1] !== undefined) {
      if (top.name !== m[1]) return xml;
      stack.pop();
      continue;
    }
    if (m[2] === undefined) {
      top.children.push({ text: m[0] });
      continue;
    }
    const attrs = (m[3].match(/[\w:.-]+\s*=\s*"[^"]*"/g) ?? []).map((a) => sortListAttr(m[2], a.replace(/\s*=\s*/, '='))).sort();
    const el = { name: m[2], open: `<${m[2]}${attrs.map((a) => ` ${a}`).join('')}`, selfClosing: m[4] === '/', children: [] };
    top.children.push(el);
    if (!el.selfClosing) stack.push(el);
  }
  if (stack.length !== 1) return xml;
  if (last < xml.length) root.children.push({ text: xml.slice(last) });
  const render = (node) => {
    if (node.text !== undefined) return node.text;
    let kids = node.children;
    if (PAIRS_PARENTS.has(node.name)) {
      // Each element with the whitespace before it, sorted; the whitespace after the last stays last.
      const units = [];
      let lead = '';
      for (const k of kids) {
        if (k.text !== undefined && /^\s*$/.test(k.text)) lead += k.text;
        else {
          units.push({ lead, body: render(k) });
          lead = '';
        }
      }
      units.sort((a, b) => (a.body < b.body ? -1 : a.body > b.body ? 1 : 0));
      return `${node.open}>${units.map((u) => u.lead + u.body).join('')}${lead}</${node.name}>`;
    }
    const inner = kids.map(render).join('');
    if (node.name === null) return inner;
    return node.selfClosing ? `${node.open}/>` : `${node.open}>${inner}</${node.name}>`;
  };
  return render(root);
}

/**
 * A unique's base lines, sorted: PoB writes them from its two `pairs(self.baseLines)` loops
 * (`pob:Classes/Item.lua#ItemClass:BuildRaw`), each line led by its selection tags. Before PoB 0.24 those were
 * `{variant:N}` lines after `Selected Variant:`; from PoB 0.24 a unique with rune-forged bases also has
 * `{base:N}` lines (with or before their `{variant:N}`, `{version:N}` or `{group:N}`), after
 * `Selected Variant:`, or after `Selected Base Variant:` when it has no variants, or (PoB 0.25, a unique with variant
 * groups) after the last `Selected Variant Group: N=N`. The run is the lines led only by those tags right after the
 * selection line; the next line PoB writes (`Quality:`, `LevelReq:`, `Implicits:`) ends it.
 */
function sortVariantBases(s) {
  return s.replace(/(Selected (?:Base Variant|Variant(?: Group)?): \d+(?:=\d+)?\r?\n)((?:(?:\{(?:base|variant|version|group):[\d,]+\})+[^{\r\n][^\r\n]*\r?\n)+)/g, (_, head, run) => {
    const lines = run.split(/(?<=\n)/);
    return head + [...lines].sort().join('');
  });
}

RULES.push({
  name: 'pob-table-order',
  what:
    "the order of what PoB writes from a `pairs` loop over a table keyed by name, which LuaJIT's per-process string-hash seed " +
    "changes from one process to the next: a saved build's attributes, sections, config inputs and calcs inputs (PAIRS_PARENTS), " +
    "a spec's allocated nodes and mastery effects (PAIRS_LISTS), " +
    "the same in a build code (decoded, ordered, encoded again) and the hash of the saved file (`pobFile.sha1`), a unique's base " +
    "lines after `Selected Variant:`, `Selected Base Variant:` or (PoB 0.25) `Selected Variant Group:` (`{variant:N}` and, from PoB 0.24, `{base:N}`), and a support's matched skill tags (`matches skill attack/melee`)",
  member: (key, value) => (key === 'pobFile' && value && typeof value === 'object' && typeof value.sha1 === 'string' ? { ...value, sha1: '<sha1>' } : undefined),
  text: (s) => {
    let out = s;
    if (out.includes('<PathOfBuilding2')) out = canonicalPobXml(out);
    out = out.replace(/[A-Za-z0-9_-]{100,}={0,2}/g, (tok) => {
      const xml = decodeBuildCode(tok);
      return xml === null ? tok : encodeBuildCode(sortVariantBases(canonicalPobXml(xml)));
    });
    out = sortVariantBases(out);
    out = out.replace(/\bmatches skill ([a-z_]+(?:\/[a-z_]+)+)/g, (_, tags) => `matches skill ${tags.split('/').sort().join('/')}`);
    return out;
  },
});

export const RULE_NAMES = RULES.map((r) => r.name);

/**
 * The rules that only reorder and need no run context (`pob-table-order`): the diff applies them to both sides, so a
 * committed entry captured before a reordering was added to them compares in the same order (M-31's acceptance).
 */
export function reorderOnly(value) {
  return normalize(value, {}, RULES.filter((r) => r.name === 'pob-table-order')).value;
}

/** The run's days, local and UTC, from the section's start and end times (ISO strings). */
export function daysBetween(fromIso, toIso) {
  const days = new Set();
  const from = Date.parse(fromIso);
  const to = Date.parse(toIso);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return [];
  const pad = (n) => String(n).padStart(2, '0');
  for (const t of [...Array.from({ length: Math.ceil((to - from) / 3_600_000) }, (_, i) => from + i * 3_600_000), to]) {
    const d = new Date(t);
    days.add(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`);
    days.add(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
  }
  return [...days].sort();
}

/** A section's normalization context, from its raw file's `startedAt`, `finishedAt` and `tmpRoots`. */
export function contextOf(raw, tmpDir = os.tmpdir()) {
  return { tmpRoots: raw.tmpRoots ?? [], tmpDir, dates: daysBetween(raw.startedAt, raw.finishedAt) };
}

/** One rule over a value: `{ value, changed }`. */
function applyRule(rule, value, ctx) {
  let changed = false;
  const walk = (v) => {
    if (typeof v === 'string') {
      const out = rule.text ? rule.text(v, ctx) : v;
      if (out !== v) changed = true;
      return out;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      const out = {};
      for (const [k, x] of Object.entries(v)) {
        const replaced = rule.member ? rule.member(k, x, ctx) : undefined;
        if (replaced !== undefined) {
          if (replaced !== x) changed = true;
          out[k] = replaced;
        } else out[k] = walk(x);
      }
      return out;
    }
    return v;
  };
  return { value: walk(value), changed };
}

/** Every rule, in order, over a raw reply: `{ value, applied: [rule names] }`. */
export function normalize(value, ctx, rules = RULES) {
  let v = value;
  const applied = [];
  for (const rule of rules) {
    const r = applyRule(rule, v, ctx);
    v = r.value;
    if (r.changed) applied.push(rule.name);
  }
  return { value: v, applied };
}
