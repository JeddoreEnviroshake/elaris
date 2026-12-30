import { TILE_SIZE } from '../config/platform';
import { DUNGEONS, dungeonBossFor, dungeonForInstance, isDungeonTreasure } from '../content/dungeons';
import { hasElarisFallen } from './elarisFall';
import { enterDungeonArea, enterVisitedArea } from './areas';
import { nearestUnopenedContainer, openNearestContainer } from './worldContainers';
import type { GameState } from './state';

export function nearbyDungeonInteraction(state: GameState) {
  if (state.pendingRespawn || state.player.traversalMode === 'boat') return null;
  const active = dungeonForInstance(state.currentArea.key);
  for (const dungeon of active ? [active] : DUNGEONS) {
    if (!active && dungeon.entrance.areaKey !== state.currentArea.key) continue;
    const point = active ? dungeon.exit : dungeon.entrance;
    const x = (point.x + .5) * TILE_SIZE;
    const y = (point.y + .5) * TILE_SIZE;
    if (Math.hypot(state.player.x - x, state.player.y - y) > 2.5 * TILE_SIZE) continue;
    return { kind: 'passage' as const, dungeon, x, y, partId: `dungeon-${dungeon.instance.key}`, leaving: !!active,
      label: active ? 'Return to the surface' : dungeon.style === 'bastion' ? 'Enter Bastion'
        : dungeon.style === 'crypt' ? 'Enter Crypt' : dungeon.style === 'vault' ? 'Enter Vault' : `Enter ${dungeon.name}`,
      hint: active ? 'Follow the light to the surface' : `Explore ${dungeon.name}` };
  }
  const chest = active?.treasure ? nearestUnopenedContainer(state) : null;
  if (chest && isDungeonTreasure(chest.kind)) {
    const enemies = state.wildCreatures.filter(creature => creature.hp > 0);
    // While fighting at the chest, keep the attack button available.
    if (enemies.some(creature => creature.aggroUntilTick > state.tick)) return null;
    const boss = enemies.map(creature => dungeonBossFor(state.currentArea.key, creature.id)).find(Boolean);
    return { kind: 'treasure' as const, x: chest.x, y: chest.y, partId: chest.id,
      label: enemies.length ? 'Inspect Chest' : 'Open Chest',
      hint: boss ? `Defeat ${boss.name}` : enemies.length ? `${enemies.length} guard${enemies.length === 1 ? '' : 's'} remaining` : 'Claim the treasure' };
  }
  const evidence = active?.evidence;
  if (active && evidence && (!active.boss || hasElarisFallen(state))) {
    const x = (evidence.x + .5) * TILE_SIZE;
    const y = (evidence.y + .5) * TILE_SIZE;
    if (Math.hypot(state.player.x - x, state.player.y - y) > 1.5 * TILE_SIZE) return null;
    const enemies = state.wildCreatures.filter(creature => creature.hp > 0);
    if (enemies.some(creature => creature.aggroUntilTick > state.tick)) return null;
    const guard = enemies.find(creature => dungeonBossFor(active.instance.key, creature.id));
    const guardian = dungeonBossFor(active.instance.key, guard?.id);
    const read = state.completedQuestIds.includes(evidence.questId);
    return { kind: 'evidence' as const, evidence, guarded: !!guardian, x, y, partId: evidence.questId,
      label: read ? 'Review the evidence' : evidence.action,
      hint: guardian ? `${guardian.name} guards this chamber` : evidence.title };
  }
  return null;
}

export function performDungeonInteraction(state: GameState) {
  const action = nearbyDungeonInteraction(state);
  if (!action) return { ok: false, message: 'Move closer to the passage, chest, or clue.' };
  if (action.kind === 'treasure') return openNearestContainer(state);
  if (action.kind === 'evidence') {
    if (action.guarded) return { ok: false, message: action.hint };
    const { questId, clue } = action.evidence;
    if (!state.completedQuestIds.includes(questId)) state.completedQuestIds.push(questId);
    return { ok: true, message: clue };
  }
  const { dungeon, leaving } = action;
  const moved = leaving ? enterVisitedArea(state, dungeon.entrance.areaKey) : enterDungeonArea(state, dungeon.instance.key);
  if (!moved) return { ok: false, message: 'The passage could not be opened.' };

  const target = leaving ? dungeon.returnTile : dungeon.spawn;
  state.player.x = (target.x + .5) * TILE_SIZE;
  state.player.y = (target.y + .5) * TILE_SIZE;
  state.player.facing = leaving ? 'down' : 'up';
  state.player.traversalMode = 'foot';
  delete state.player.elevation;
  delete state.player.verticalVelocity;
  delete state.player.hoverElevation;
  delete state.levitationPaidUntilTick;
  state.playerArrowFlight = null;
  state.spellField = null;
  state.dangerExposureStartedAtTick = null;
  return { ok: true, message: leaving ? `You step out of ${dungeon.name}.` : `You enter ${dungeon.name}.` };
}
