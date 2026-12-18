/**
 * The file dialect's model (amendment 17 §12, D-535, C-74): what our readers of PoB's saved files make of one, read with
 * read-back's parser (`parsePobXml`, `loadoutsOf`, src/services/readBack.ts) and the file reader's file parts
 * (`readItem`, `withModRanges` and the pin's game data, src/services/fileReader.ts), projected onto what a file means.
 *
 * The dialect test compares a fixture's model with its re-save's (PoB's own load and save of it, `scripts/pin-compat.mjs
 * resave`). PoB's save writes the same content in its own layout, so the projection leaves out what is layout, each rule
 * named here:
 * - `nodes`: a spec's nodes as a set (PoB writes them in its own order);
 * - `starts`: a spec's nodes without the class and ascendancy starts (PoB allocates them itself and saves them; the file
 *   reader leaves them out the same way, by the tree's `isClassStart` and `isAscendancyStart`);
 * - `item`: an item by its rarity, name, base line and the base the reader matches, and its ranged lines with their rolls
 *   (PoB rewrites an item's text: its own line order, `Item Level`, `Quality`, `Spirit` and `Implicits` lines, each roll as
 *   a `{range:}` tag and a `<ModRange>` copy); a ranged line with no roll reads as PoB's default roll, 0.5;
 * - `granted`: only the plain groups (PoB rebuilds its granted groups, `source="…"`, at calculation and saves them, PG-108;
 *   the reader handles them apart);
 * - `adopted`: but a group the re-save holds as granted where the fixture holds a plain group with the same first gem, at
 *   the same place in the skill set, counts as that plain group on both sides. Since PoB v0.24.0 a plain group whose first
 *   gem is a skill an item, a passive or a weapon's default attack grants is adopted as the granted group: PoB keeps the
 *   user's group where it was, with its label and gems, sets its `source` and `slot` (so its slot is not compared), and
 *   drops the granted group it replaces (`pob:Modules/CalcSetup.lua#"legacyGroup = socketGroup"`). Pass the re-save's
 *   text to read the fixture's model (`dialectModel(fixture, data, starts, resave)`) and the fixture's to read the
 *   re-save's;
 * - `gem`: a gem by the name the reader resolves from its ids or name (PoB writes each gem's ids and name), its level,
 *   quality, `count` and corruption with PoB's defaults (1, 0, 1, 0) when absent;
 * - `defaults`: `<Import exportParty>` absent reads as "false"; a `<Build>`'s text and PoB's computed elements are not read.
 */
import { loadoutsOf, parsePobXml, type PobFile, type PobGem, type PobGroup } from '../../src/services/readBack';
import { readItem, withModRanges, type ReaderGameData } from '../../src/services/fileReader';

export const DIALECT_RULES = ['nodes', 'starts', 'item', 'granted', 'adopted', 'gem', 'defaults'] as const;

const int = (v: string, fallback: number): number => (/^-?\d+$/.test(v.trim()) ? Number(v) : fallback);
const RANGED = /\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/;

/** An item's identity and rolls, or a marker when the id names no item. */
function itemModel(file: PobFile, id: string | undefined, data: ReaderGameData): unknown {
  const lines = id === undefined ? undefined : file.items.get(id);
  if (lines === undefined) return '(no item)';
  const read = readItem(lines, data);
  const rolls = withModRanges(lines, file.modRanges.get(id!), read)
    .filter((l) => RANGED.test(l))
    .map((l) => {
      const roll = /\{range:([\d.]+)\}/.exec(l)?.[1];
      return `${l.replace(/\{[^}]*\}/g, '').trim()} @${roll === undefined ? 0.5 : Number(roll)}`;
    })
    .sort();
  return { rarity: read.rarity, name: read.name, baseLine: read.baseLine, base: read.base?.name ?? null, rolls };
}

/** A gem's name as the file reader resolves it (fileReader.ts, readGem): by its ids, then its skill, then its name. */
function gemName(g: PobGem, data: ReaderGameData): string {
  let gem = g.gemId !== '' ? data.gemsByGameId.get(g.gemId)?.find((v) => v.variantId === g.variantId) ?? data.gemsByGameId.get(g.gemId)?.[0] : undefined;
  const skill = data.skills.get(gem?.skillId || g.skillId);
  if (gem === undefined && skill !== undefined) gem = data.gemsBySkillId.get(skill.id);
  if (gem === undefined && skill === undefined && g.nameSpec !== '') gem = data.gemsByName.get(g.nameSpec.toLowerCase());
  const effect = skill ?? data.skills.get(gem?.skillId ?? '');
  return gem?.name ?? effect?.name ?? (g.nameSpec || g.skillId || g.gemId || 'unnamed gem');
}

function groupModel(group: PobGroup, data: ReaderGameData, adopted = false): unknown {
  return {
    label: group.label,
    // `adopted`: PoB sets an adopted group's slot to its grant's.
    slot: adopted ? null : group.slot,
    // The file reader's rule: a group is on when its `enabled` or `active` is "true".
    enabled: group.enabledAttr === 'true' || group.activeAttr === 'true',
    gems: group.gems.map((g) => ({
      name: gemName(g, data),
      level: Math.max(1, int(g.level, 1)),
      quality: Math.max(0, int(g.quality, 0)),
      enabled: g.enabledAttr === '' ? true : g.enabledAttr === 'true',
      count: int(g.count, 1),
      corruptLevel: int(g.corruptLevel, 0),
    })),
  };
}

const sorted = <T>(xs: Iterable<T>): T[] => [...xs].sort((a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0));

/**
 * The `adopted` rule: the places in a skill set's group list where one file holds a plain group and the other a granted
 * group with the same first gem.
 */
function adoptedPlaces(mine: readonly PobGroup[], theirs: readonly PobGroup[], data: ReaderGameData): Set<number> {
  const first = (g: PobGroup | undefined): string | undefined => (g === undefined || g.gems.length === 0 ? undefined : gemName(g.gems[0], data));
  const out = new Set<number>();
  mine.forEach((g, i) => {
    const other = theirs[i];
    if (other === undefined || (g.source === '') === (other.source === '')) return;
    if (first(g) !== undefined && first(g) === first(other)) out.add(i);
  });
  return out;
}

/** A PoB file's dialect model: its build, active sets, import and party, and each loadout as PoB pairs it. */
/**
 * `starts`: the start nodes of every tree the pin serves (the `starts` rule); `other`: the file it is compared with, for
 * the `adopted` rule (none: only the plain groups).
 */
export function dialectModel(xml: string, data: ReaderGameData, starts: ReadonlySet<number>, other?: string): Record<string, unknown> {
  const file = parsePobXml(xml);
  const otherLoadouts = other === undefined ? undefined : loadoutsOf(parsePobXml(other));
  const loadouts: Record<string, unknown> = {};
  for (const [title, l] of loadoutsOf(file)) {
    const theirs = otherLoadouts?.get(title)?.skillSet?.groups ?? [];
    const adopted = l.skillSet === null ? new Set<number>() : adoptedPlaces(l.skillSet.groups, theirs, data);
    loadouts[title] = {
      spec: {
        title: l.spec.title,
        treeVersion: l.spec.treeVersion,
        nodes: sorted(l.spec.nodes.filter((n) => !starts.has(n))),
        sockets: sorted([...l.spec.sockets].map(([node, id]) => `${node}: ${JSON.stringify(itemModel(file, id, data))}`)),
        attributes: sorted([...l.spec.attributes].map(([node, a]) => `${node}: ${a}`)),
        weaponSets: { set1: sorted(l.spec.weaponSets.set1), set2: sorted(l.spec.weaponSets.set2), set3: sorted(l.spec.weaponSets.set3) },
      },
      itemSet:
        l.itemSet === null
          ? null
          : {
              title: l.itemSet.title,
              useSecondWeaponSet: l.itemSet.useSecondWeaponSet,
              weaponSet: l.itemSet.weaponSet,
              slots: Object.fromEntries(sorted(l.itemSet.slots.keys()).map((s) => [s, itemModel(file, l.itemSet!.slots.get(s), data)])),
              active: Object.fromEntries(sorted(l.itemSet.active.keys()).map((s) => [s, l.itemSet!.active.get(s)])),
            },
      skillSet: l.skillSet === null ? null : { title: l.skillSet.title, groups: l.skillSet.groups.flatMap((g, i) => (g.source === '' || adopted.has(i) ? [groupModel(g, data, adopted.has(i))] : [])) },
      configSet: l.configSet === null ? null : { title: l.configSet.title, inputs: Object.fromEntries(sorted(l.configSet.typed.keys()).map((k) => [k, l.configSet!.typed.get(k)])) },
    };
  }
  return {
    build: { className: file.build.className, ascendClassName: file.build.ascendClassName, level: file.build.level, mainSocketGroup: file.build.mainSocketGroup },
    active: file.active,
    importInfo: { lastLeague: file.importInfo?.lastLeague ?? null, exportParty: file.importInfo?.exportParty ?? 'false' },
    partyFilled: file.partyFilled,
    loadouts,
  };
}

/** Each leaf path where two models differ, with both values. */
export function modelDiff(a: unknown, b: unknown, at = ''): Array<{ path: string; fixture: unknown; resave: unknown }> {
  const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
  if (isObj(a) && isObj(b) && Array.isArray(a) === Array.isArray(b)) {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
    return keys.flatMap((k) => modelDiff(a[k], b[k], at === '' ? k : `${at}.${k}`));
  }
  return JSON.stringify(a) === JSON.stringify(b) ? [] : [{ path: at, fixture: a, resave: b }];
}
