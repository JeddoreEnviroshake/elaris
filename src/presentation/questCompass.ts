/**
 * Where the tracked quest is, for the compass strip.
 *
 * The tracked quest is the one the player pinned, or the journey's "Up next"
 * quest when nothing is pinned. Its destination is resolved into an absolute
 * world spot (region + tile) at most a few times a second by the caller; each
 * frame only `trackedQuestCompassTarget` runs, which is a subtraction, so a
 * target in another region costs nothing extra (no-lag rule).
 *
 * Regions tile the surface world: region (x, y) starts at x·WORLD_PX, y·WORLD_PX,
 * with +y south, so a target two regions east is simply 2·WORLD_PX to the right.
 * Temples and dungeons are off-map instances: there is no bearing from inside
 * one, so no tracked pip is drawn there.
 */
import { WORLD_BOUNDS } from '../content/world';
import { dungeonForInstance } from '../content/dungeons';
import { templeForInstanceKey } from '../content/temples';
import type { QuestView } from '../simulation/progression';
import type { QuestGuide } from '../content/quests';
import { TILE_SIZE } from '../config/platform';
import { BAG_ITEM_LABELS } from '../config/balance';
import { creatureDefinition } from '../content/creatures';
import { buildableById } from '../content/buildingParts';
import { npcDefinition } from '../content/npcs';
import { npcServiceTarget } from '../simulation/npcQuestLocations';
import type { GameState, ResourceId, ResourceNodeKind } from '../simulation/state';
import type { CompassTarget } from './compass';

export interface TrackedQuestSpot {
  readonly questId: string;
  readonly title: string;
  readonly label: string;
  readonly areaX: number;
  readonly areaY: number;
  /** Destination tile, or null when the quest only names the region. */
  readonly tile: { readonly x: number; readonly y: number } | null;
}

/** Surface region coordinates from an area key, or null for instances and bad keys. */
export function surfaceAreaCoords(areaKey: string): { x: number; y: number } | null {
  const match = /^(-?\d+),(-?\d+)$/.exec(areaKey);
  if (!match) return null;
  const x = Number(match[1]);
  const y = Number(match[2]);
  if (x < WORLD_BOUNDS.minX || x > WORLD_BOUNDS.maxX || y < WORLD_BOUNDS.minY || y > WORLD_BOUNDS.maxY) return null;
  if (dungeonForInstance(areaKey) || templeForInstanceKey(areaKey)) return null;
  return { x, y };
}

/**
 * The spot a quest leads to, or null when it names no place. A quest with no
 * fixed place but a compass guide (gather, creature, own building, NPC,
 * explore) resolves to the nearest match now; pass `state` for that. The
 * caller runs this twice a second, so the scans here never run per frame.
 */
export function trackedQuestSpot(quest: QuestView | null, state?: GameState): TrackedQuestSpot | null {
  if (!quest || quest.complete || quest.failed || quest.paused) return null;
  if (!quest.mapAreaKey) return state && quest.guide ? guideSpot(quest, quest.guide, state) : null;
  const area = surfaceAreaCoords(quest.mapAreaKey);
  if (!area) return null;
  return {
    questId: quest.id,
    title: quest.title,
    label: quest.locationLabel ?? quest.title,
    areaX: area.x,
    areaY: area.y,
    tile: quest.mapTile ?? null,
  };
}

const NODE_RESOURCE: Partial<Record<ResourceNodeKind, ResourceId>> = {
  tree: 'wood', stone: 'stone', metal: 'iron-ore', plant: 'fiber', 'berry-bush': 'berry',
};

function nearest<T extends { x: number; y: number }>(state: GameState, items: Iterable<T>): T | null {
  let best: T | null = null, bestDistance = Infinity;
  for (const item of items) {
    const distance = Math.hypot(item.x - state.player.x, item.y - state.player.y);
    if (distance < bestDistance) { best = item; bestDistance = distance; }
  }
  return best;
}

function* filtered<T>(items: readonly T[], keep: (item: T) => boolean): Iterable<T> {
  for (const item of items) if (keep(item)) yield item;
}

/** A guide resolved to a place, or null when nothing matches in reach. */
export function guideSpot(quest: QuestView, guide: QuestGuide, state: GameState): TrackedQuestSpot | null {
  const here = surfaceAreaCoords(state.currentArea.key);
  const spot = (label: string, areaX: number, areaY: number, tile: { x: number; y: number } | null): TrackedQuestSpot =>
    ({ questId: quest.id, title: quest.title, label, areaX, areaY, tile });
  const inRegion = (label: string, point: { x: number; y: number } | null): TrackedQuestSpot | null => here && point
    ? spot(label, here.x, here.y, { x: Math.floor(point.x / TILE_SIZE), y: Math.floor(point.y / TILE_SIZE) }) : null;
  switch (guide.kind) {
    case 'gather': {
      const wanted = new Set(guide.resources);
      const node = nearest(state, filtered(state.resourceNodes, node => node.hp > 0 && wanted.has(NODE_RESOURCE[node.kind]!)));
      const resource = node ? NODE_RESOURCE[node.kind]! : null;
      return inRegion(`Nearest ${resource ? (BAG_ITEM_LABELS as Record<string, string>)[resource] ?? resource : ''}`.trim(), node);
    }
    case 'creature': {
      const tamed = new Set(state.firstTamedSpeciesIds);
      const wild = guide.species
        ? nearest(state, filtered(state.wildCreatures, wild => wild.speciesId === guide.species))
        : nearest(state, filtered(state.wildCreatures, wild => !tamed.has(wild.speciesId)))
          ?? nearest(state, state.wildCreatures);
      return inRegion(wild ? `Nearest ${creatureDefinition(wild.speciesId).displayName}` : '', wild);
    }
    case 'building': {
      const owned = nearest(state, [...filtered(state.buildings, building => building.definitionId === guide.definitionId)]
        .map(building => ({ x: (building.tileX + .5) * TILE_SIZE, y: (building.tileY + .5) * TILE_SIZE })));
      return inRegion(`Your ${buildableById(guide.definitionId).displayName}`, owned);
    }
    case 'npc': {
      const target = npcServiceTarget(state, guide.npc);
      const area = target ? surfaceAreaCoords(target.areaKey) : null;
      return target && area ? spot(npcDefinition(guide.npc).name, area.x, area.y, { x: target.tileX, y: target.tileY }) : null;
    }
    case 'explore': {
      if (!here) return null;
      const visited = new Set(state.questProgress.areaKeysVisited);
      let best: { x: number; y: number } | null = null, bestDistance = Infinity;
      for (let y = WORLD_BOUNDS.minY; y <= WORLD_BOUNDS.maxY; y++) for (let x = WORLD_BOUNDS.minX; x <= WORLD_BOUNDS.maxX; x++) {
        const distance = Math.abs(x - here.x) + Math.abs(y - here.y);
        if (distance === 0 || visited.has(`${x},${y}`) || distance >= bestDistance) continue;
        best = { x, y }; bestDistance = distance;
      }
      return best ? spot(`Unexplored region ${best.x}, ${best.y}`, best.x, best.y, null) : null;
    }
    case 'page': return null;
  }
}

/**
 * The tile the world beam stands on (quest-clarity-plan.md Phase 3): the
 * tracked spot's tile when it lies in the region you are in, else null. A
 * spot that names only a region, or lies in another one, has no beam; the
 * compass leads you there first.
 */
export function trackedQuestBeamTile(spot: TrackedQuestSpot | null, currentAreaKey: string): { x: number; y: number } | null {
  if (!spot?.tile) return null;
  const here = surfaceAreaCoords(currentAreaKey);
  return here && here.x === spot.areaX && here.y === spot.areaY ? { x: spot.tile.x, y: spot.tile.y } : null;
}

/** The tracked quest as a compass target in the current region's pixels. */
export function trackedQuestCompassTarget(
  spot: TrackedQuestSpot | null,
  currentAreaKey: string,
  tileSize: number,
  regionTiles: number,
): CompassTarget | null {
  if (!spot) return null;
  const here = surfaceAreaCoords(currentAreaKey);
  if (!here) return null;
  const sameRegion = here.x === spot.areaX && here.y === spot.areaY;
  // A quest that names only a region has done its job once you are in it.
  if (!spot.tile && sameRegion) return null;
  const tileX = spot.tile?.x ?? regionTiles / 2;
  const tileY = spot.tile?.y ?? regionTiles / 2;
  const regionPx = regionTiles * tileSize;
  return {
    id: `tracked-${spot.questId}`,
    kind: 'tracked',
    label: spot.title,
    x: (spot.areaX - here.x) * regionPx + (tileX + 0.5) * tileSize,
    y: (spot.areaY - here.y) * regionPx + (tileY + 0.5) * tileSize,
  };
}

/**
 * Adds the tracked target to the strip's targets, dropping the plain quest pip
 * that marks the same spot so one place never shows two markers.
 */
export function withTrackedQuest(targets: readonly CompassTarget[], tracked: CompassTarget | null, tileSize: number): CompassTarget[] {
  if (!tracked) return [...targets];
  const kept = targets.filter((target) => target.kind !== 'quest'
    || Math.hypot(target.x - tracked.x, target.y - tracked.y) > tileSize);
  kept.push(tracked);
  return kept;
}

export interface TrackedCounter { readonly questId: string; readonly done: number; readonly target: number }

/** The first "3/5" counter in a quest's objective, or null when it has none. */
export function trackedCounter(quest: QuestView | null): TrackedCounter | null {
  if (!quest || quest.complete || quest.failed || quest.paused) return null;
  const match = /(\d+)\/(\d+)/.exec(quest.objective);
  return match ? { questId: quest.id, done: Number(match[1]), target: Number(match[2]) } : null;
}

/**
 * The short note ("First Materials · 3/5") shown when the tracked quest's
 * counter moves up. Only a rise on the same quest counts: switching quests,
 * spending, or a counter that resets says nothing.
 */
export function trackedProgressNote(previous: TrackedCounter | null, quest: QuestView | null): string | null {
  const now = trackedCounter(quest);
  if (!previous || !now || previous.questId !== now.questId || now.target !== previous.target || now.done <= previous.done) return null;
  return `${quest!.title} · ${now.done}/${now.target}`;
}
