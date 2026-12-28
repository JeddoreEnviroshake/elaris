import { TILE_SIZE } from '../config/platform';
import { activeTutorialBeat } from '../simulation/tutorial';
import { elarisPublicStorageCenterPx } from '../simulation/elarisStorage';
import { siteKind } from '../content/sites';
import {
  siteById,
  currentSiteProgress, cyclesUntilRestock, isSiteDiscovered, liveAreaSites, type SiteDefinition,
} from '../simulation/sites';
import type { GameState } from '../simulation/state';
import type { CompassTarget } from './compass';
import { huntGuardLabel } from './huntGuide';
import { restorationWaypoints } from '../simulation/restoration';
import { lyraMissionTarget } from '../simulation/npcQuestLocations';
import { LYRA_SHOP_REBUILD, LYRA_SHOP_RETURN, LYRA_TEMPLE_STEPS } from '../content/lyraTempleChapter';

/** One container as the renderer and HUD see it. */
export interface SiteContainerView {
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly strongbox: boolean;
  readonly searched: boolean;
}

/** A live site with everything presentation needs, read fresh from state. */
export interface SiteView {
  readonly id: string;
  readonly label: string;
  /** CSS colour of the kind's banner. */
  readonly color: string;
  readonly x: number;
  readonly y: number;
  readonly anchorTileX: number;
  readonly anchorTileY: number;
  readonly discovered: boolean;
  readonly searchedCount: number;
  readonly containerCount: number;
  /** The chests: "Ready", "Searched 2/4" or "Refills next cycle". */
  readonly status: string;
  /** The region's Hollow: "Breaker here" or "Breaker down, back next cycle". Null where none is posted. */
  readonly guard: string | null;
  readonly containers: readonly SiteContainerView[];
}

function viewFor(state: GameState, site: SiteDefinition): SiteView {
  const kind = siteKind(site.kind);
  const searched = currentSiteProgress(state, site.id).searched;
  return {
    id: site.id,
    label: kind.label,
    color: kind.color,
    x: site.x,
    y: site.y,
    anchorTileX: site.anchorTileX,
    anchorTileY: site.anchorTileY,
    discovered: isSiteDiscovered(state, site.id),
    searchedCount: searched.length,
    containerCount: site.containers.length,
    status: siteStatusLabel(state, searched.length, site.containers.length),
    guard: huntGuardLabel(state, site),
    containers: site.containers.map((container) => ({ ...container, searched: searched.includes(container.index) })),
  };
}

/** The map label for a site's refill state. */
export function siteStatusLabel(state: GameState, searched: number, total: number): string {
  if (searched <= 0) return 'Ready';
  if (searched < total) return `Searched ${searched}/${total}`;
  const cycles = cyclesUntilRestock(state);
  return cycles <= 1 ? 'Refills next cycle' : `Refills in ${cycles} cycles`;
}

/** Every live site in an area, discovered or not. */
export function siteViewsForArea(state: GameState, areaKey = state.currentArea.key): SiteView[] {
  return liveAreaSites(state, areaKey).map((site) => viewFor(state, site));
}

/** Discovered sites in every area the player has records for, grouped by area key. */
export function discoveredSitesByArea(state: GameState): Map<string, SiteView[]> {
  const areas = new Set(Object.keys(state.siteProgress).map((id) => id.slice(0, id.indexOf(':site-'))));
  const grouped = new Map<string, SiteView[]>();
  for (const areaKey of areas) {
    const views = siteViewsForArea(state, areaKey).filter((view) => view.discovered);
    if (views.length > 0) grouped.set(areaKey, views);
  }
  return grouped;
}

/**
 * What the compass points at: discovered sites in this area, the death cache
 * while it lies here, and the nearest bed the player owns here.
 */
/** Tutorial beats that show the sell and store markers. */
const TUTORIAL_BAG_BEATS = new Set(['gather-wood', 'craft-axe']);
/** The Elaris Market door (townBuildings.ts), where the markers point for Tavi. */
const MARKET_DOOR_TILE = { x: 81, y: 92 } as const;

export function compassTargets(state: GameState): CompassTarget[] {
  const targets: CompassTarget[] = siteViewsForArea(state)
    .filter((view) => view.discovered)
    .map((view) => ({ id: view.id, kind: 'site' as const, label: [view.label, view.status, view.guard].filter(Boolean).join(' · '), x: view.x, y: view.y }));
  for (const [index, quest] of restorationWaypoints(state).entries()) targets.push({ id: `resident-chapter-${index}`, kind: 'quest', label: quest.label, x: (quest.tileX + .5) * TILE_SIZE, y: (quest.tileY + .5) * TILE_SIZE });
  const lyraStep = state.elementalTemples.lyraStep;
  const lyraStepId = LYRA_TEMPLE_STEPS[lyraStep]?.id;
  if (lyraStepId === LYRA_SHOP_REBUILD || lyraStepId === LYRA_SHOP_RETURN) {
    const target = lyraMissionTarget(state, lyraStep);
    if (target?.areaKey === state.currentArea.key) targets.push({ id: lyraStepId, kind: 'quest', label: target.label,
      x: (target.tileX + .5) * TILE_SIZE, y: (target.tileY + .5) * TILE_SIZE });
  }
  for (const target of commissionSiteTargets(state)) {
    if (target.areaKey === state.currentArea.key) targets.push({ id: `commission-${target.key}`, kind: 'quest', label: target.label, x: target.x, y: target.y });
  }
  // The tutorial's bag lesson: where to sell and where to store (tutorial-plan.md Phase 4).
  if (state.currentArea.key === '0,0' && TUTORIAL_BAG_BEATS.has(activeTutorialBeat(state)?.id ?? '')) {
    const box = elarisPublicStorageCenterPx();
    targets.push({ id: 'tutorial-storage', kind: 'site', label: 'Storage Box', x: box.x, y: box.y });
    targets.push({ id: 'tutorial-tavi', kind: 'site', label: 'Tavi · sells and buys', x: (MARKET_DOOR_TILE.x + 1) * TILE_SIZE, y: MARKET_DOOR_TILE.y * TILE_SIZE });
  }
  const cache = state.deathCache;
  if (cache && cache.areaKey === state.currentArea.key) {
    targets.push({ id: cache.id, kind: 'cache', label: 'Your cache', x: cache.x, y: cache.y });
  }
  let bed: CompassTarget | null = null;
  let bedDistance = Number.POSITIVE_INFINITY;
  for (const building of state.buildings) {
    if (building.definitionId !== 'bed') continue;
    const x = (building.tileX + 0.5) * TILE_SIZE;
    const y = (building.tileY + 0.5) * TILE_SIZE;
    const distance = Math.hypot(x - state.player.x, y - state.player.y);
    if (distance < bedDistance) {
      bed = { id: building.id, kind: 'bed', label: 'Bed', x, y };
      bedDistance = distance;
    }
  }
  if (bed) targets.push(bed);
  return targets;
}

/** Where each active site commission points, in any area: for the compass and the world map. */
export function commissionSiteTargets(state: GameState): Array<{ key: string; areaKey: string; label: string; x: number; y: number }> {
  const targets: Array<{ key: string; areaKey: string; label: string; x: number; y: number }> = [];
  for (const commission of state.commissions.active) {
    if (!commission.siteId || commission.progress >= commission.target) continue;
    const site = siteById(state.seed, commission.siteId);
    if (!site) continue;
    const label = commission.type === 'recover' ? 'Commission · strongbox' : 'Commission · survey';
    targets.push({ key: commission.key, areaKey: site.areaKey, label, x: site.x, y: site.y });
  }
  return targets;
}
