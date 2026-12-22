import { CIVIC_BUILDING_IDS, civicBuilding, civicBuildingTotalLays, isCivicBuildingId } from '../../src/content/civicBuild';
import type { GameState } from '../../src/simulation/state';

/** The rest of the town finished this building: fill its ledger outright. */
export function completeCivic(state: GameState, id: string): void {
  if (!isCivicBuildingId(id)) throw new Error(`not a civic building: ${id}`);
  const total = civicBuildingTotalLays(civicBuilding(id));
  state.civic.lays[id] = total;
  state.civic.yourLays[id] = Math.min(state.civic.yourLays[id], total);
}

/** Every shop and district building. The reunion projects (town protections) and the Globe Key stay unbuilt. */
export function completeAllCivic(state: GameState): void {
  for (const id of CIVIC_BUILDING_IDS) if (!civicBuilding(id).protection && !civicBuilding(id).project) completeCivic(state, id);
}

/** One lay short of complete, with the last stage open (not curing). */
export function civicOneLayShort(state: GameState, id: string): void {
  if (!isCivicBuildingId(id)) throw new Error(`not a civic building: ${id}`);
  state.civic.lays[id] = civicBuildingTotalLays(civicBuilding(id)) - 1;
  state.civic.filledOnDay[id] = null;
}
