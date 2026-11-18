import { TILE_SIZE, WORLD_TILES } from '../config/platform';
import { canTravelToWorldArea } from '../content/world';
import { describeArea } from '../simulation/areas';
import { hasElarisFallen } from '../simulation/elarisFall';
import type { GameState } from '../simulation/state';

/** Cardinal labels stay unambiguous when either camera rotates. */
export function areaApproachLabels(state: GameState): string[] {
  const { currentArea: area, player } = state;
  const x = player.x / TILE_SIZE, y = player.y / TILE_SIZE;
  const edges = [
    { dx: -1, dy: 0, distance: x, label: 'West' },
    { dx: 1, dy: 0, distance: WORLD_TILES - x, label: 'East' },
    { dx: 0, dy: -1, distance: y, label: 'North' },
    { dx: 0, dy: 1, distance: WORLD_TILES - y, label: 'South' },
  ];
  return edges.filter(edge => edge.distance <= 12
    && canTravelToWorldArea(area.x, area.y, area.x + edge.dx, area.y + edge.dy))
    .sort((a, b) => a.distance - b.distance)
    .map(edge => {
      const destination = describeArea(state.seed, area.x + edge.dx, area.y + edge.dy);
      const name = destination.key === '0,0' && hasElarisFallen(state) ? 'Ruins of Elaris' : destination.name;
      return `${edge.label}: ${name} ahead`;
    });
}
