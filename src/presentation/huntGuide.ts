import { hollowHunt, hollowHuntInArea, huntPlaces, huntRegionLabel, type HollowHunt, type HollowHuntKind } from '../content/hollowHunts';
import { siteKind } from '../content/sites';
import { authoredWorldAreaByKey } from '../content/world';
import { TILE_SIZE } from '../config/platform';
import { currentSiteProgress, cyclesUntilRestock, liveAreaSites, siteRestockIndex, type SiteDefinition } from '../simulation/sites';
import type { GameState } from '../simulation/state';
import type { CompassTarget } from './compass';
import { surfaceAreaCoords, trackedQuestCompassTarget, type TrackedQuestSpot } from './questCompass';

/**
 * Where a regional Hollow can be hunted right now, for the lesson cards, the
 * maps and the compass. Read from the same table and records that post the
 * guards and pay the drops, so a hint can never send the player to an empty
 * ruin.
 */

/** A ruin's regional guard. `down` waits for the refill; `later` is an older save's roster. */
export type HuntGuardStatus = 'waiting' | 'down' | 'later' | 'off';

export function siteHuntGuard(state: GameState, site: Pick<SiteDefinition, 'id' | 'kind' | 'areaKey'>): { hunt: HollowHunt; status: HuntGuardStatus } | null {
  const hunt = site.kind === 'warden-vault' ? null : hollowHuntInArea(site.areaKey);
  if (!hunt) return null;
  if (state.gameBalance.outlands.guardsPerSite < 1) return { hunt, status: 'off' };
  const older = state.hollowHunts.legacySites;
  if (older && older.restockIndex === siteRestockIndex(state) && older.siteIds.includes(site.id)) return { hunt, status: 'later' };
  return { hunt, status: currentSiteProgress(state, site.id).regionalDefeated ? 'down' : 'waiting' };
}

/** "next cycle", or how many cycles away the refill is. */
export function refillWords(state: GameState): string {
  const cycles = cyclesUntilRestock(state);
  return cycles <= 1 ? 'next cycle' : `in ${cycles} cycles`;
}

/** A ruin's guard beside its chest status: "Breaker here" or "Breaker down, back next cycle". */
export function huntGuardLabel(state: GameState, site: Pick<SiteDefinition, 'id' | 'kind' | 'areaKey'>): string | null {
  const guard = siteHuntGuard(state, site);
  if (!guard || guard.status === 'off') return null;
  if (guard.status === 'waiting') return `${guard.hunt.name} here`;
  return guard.status === 'down' ? `${guard.hunt.name} down, back ${refillWords(state)}` : `${guard.hunt.name} from ${refillWords(state)}`;
}

/** `blocked` means the player's buildings cover every ruin there. */
export type HuntRegionStatus = 'ready' | 'down' | 'later' | 'blocked' | 'off';

export interface HuntRegionView {
  readonly areaKey: string;
  readonly name: string;
  /** "Cinderpost (−3, 0)" */
  readonly label: string;
  readonly status: HuntRegionStatus;
}

export function huntRegion(state: GameState, areaKey: string): HuntRegionView {
  const view = (status: HuntRegionStatus): HuntRegionView => ({
    areaKey, name: authoredWorldAreaByKey(areaKey)!.name, label: huntRegionLabel(areaKey), status });
  if (state.gameBalance.outlands.guardsPerSite < 1) return view('off');
  // Nobody has touched a region the player never entered, so its map is not built just to say so.
  if (areaKey !== state.currentArea.key && !state.visitedAreas[areaKey]) return view('ready');
  const guards = liveAreaSites(state, areaKey).map((site) => siteHuntGuard(state, site)?.status).filter((status) => status !== undefined);
  if (guards.length === 0) return view('blocked');
  return view(guards.includes('waiting') ? 'ready' : guards.includes('later') ? 'later' : 'down');
}

export function huntRegions(state: GameState, hunt: HollowHunt): HuntRegionView[] {
  return hunt.regions.map((areaKey) => huntRegion(state, areaKey));
}

/** Why a region has nothing to hunt, as a sentence, or null when it does. */
function closedReason(state: GameState, hunt: HollowHunt, region: HuntRegionView): string | null {
  switch (region.status) {
    case 'ready': return null;
    case 'down': return `${region.name}’s ${hunt.name}s are down until the refill ${refillWords(state)}.`;
    case 'later': return `${region.name} gets its ${hunt.name}s at the refill ${refillWords(state)}.`;
    case 'blocked': return `Your buildings cover the ruins in ${region.name}.`;
    case 'off': return 'No Hollow guard the ruins in this world.';
  }
}

/**
 * Where to hunt, in a sentence or two. A region with nothing left says when it
 * refills, and when neither has anything the quiet source takes over.
 */
export function huntAdvice(state: GameState, hunt: HollowHunt, quiet = hunt.quietSource): string {
  const regions = huntRegions(state, hunt);
  const open = regions.filter((region) => region.status === 'ready');
  if (open.length === regions.length) return `Hunt a ${hunt.name} at a ruin in ${huntPlaces(hunt)}.`;
  const reasons = [...new Set(regions.map((region) => closedReason(state, hunt, region)).filter((reason) => reason !== null))];
  return open.length > 0
    ? `Hunt a ${hunt.name} at a ruin in ${open[0]!.label}. ${reasons.join(' ')}`
    : `${reasons.join(' ')} ${quiet}`;
}

/** What the player asked the compass and map to lead to. */
export interface TrackedHunt {
  readonly kindId: HollowHuntKind;
  readonly areaKey: string;
}

/**
 * The tracked hunt as a place: the region from anywhere else, then the nearest
 * ruin there whose guard still stands. Null when nothing is left to hunt.
 */
export function trackedHuntSpot(state: GameState, tracked: TrackedHunt | null): TrackedQuestSpot | null {
  if (!tracked) return null;
  const area = surfaceAreaCoords(tracked.areaKey);
  const region = huntRegion(state, tracked.areaKey);
  if (!area || region.status !== 'ready') return null;
  const name = hollowHunt(tracked.kindId).name;
  const spot = (title: string, tile: TrackedQuestSpot['tile']): TrackedQuestSpot => ({
    questId: 'hunt', title, label: region.label, areaX: area.x, areaY: area.y, tile });
  if (state.currentArea.key !== tracked.areaKey) return spot(`${name} · ${region.name}`, null);
  let best: SiteDefinition | null = null, bestDistance = Infinity;
  for (const site of liveAreaSites(state)) {
    if (siteHuntGuard(state, site)?.status !== 'waiting') continue;
    const distance = Math.hypot(site.x - state.player.x, site.y - state.player.y);
    if (distance < bestDistance) { best = site; bestDistance = distance; }
  }
  // A ruin nobody has found yet is only a direction, so it keeps its name to itself.
  const found = best && state.siteProgress[best.id] !== undefined;
  return best && spot(`${name} · ${found ? siteKind(best.kind).label : 'ruin'}`,
    { x: Math.floor(best.x / TILE_SIZE), y: Math.floor(best.y / TILE_SIZE) });
}

/** The hunt as its own compass pip, beside whatever quest is tracked. */
export function huntCompassTarget(spot: TrackedQuestSpot | null, currentAreaKey: string, tileSize: number, regionTiles: number): CompassTarget | null {
  const target = trackedQuestCompassTarget(spot, currentAreaKey, tileSize, regionTiles);
  return target && { ...target, id: 'tracked-hunt', kind: 'hunt' };
}

/** Add the hunt pip, in place of the plain marker of the same ruin. */
export function withTrackedHunt(targets: readonly CompassTarget[], hunt: CompassTarget | null, tileSize: number): CompassTarget[] {
  if (!hunt) return [...targets];
  return [...targets.filter((target) => target.kind !== 'site' || Math.hypot(target.x - hunt.x, target.y - hunt.y) > tileSize * 2), hunt];
}
