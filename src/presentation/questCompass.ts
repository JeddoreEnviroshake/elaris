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

/** The spot a quest leads to, or null when it names no place. */
export function trackedQuestSpot(quest: QuestView | null): TrackedQuestSpot | null {
  if (!quest || quest.complete || quest.failed || quest.paused || !quest.mapAreaKey) return null;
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
