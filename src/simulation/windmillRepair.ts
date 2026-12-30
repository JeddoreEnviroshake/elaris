import { TILE_SIZE } from '../config/platform';
import { regionalIdentityForArea } from '../content/regions';
import type { CommandResult } from './gameplayCommands';
import { npcServiceBlockedReason } from './npcConsequences';
import type { GameState } from './state';
import { townBuildingAroundPlayer } from './town';

export function windmillObjective(state: GameState): string | null {
  const stage = state.regionalProgress.windmill;
  if (!stage) return null;
  if (stage === 'repaired') return 'The sails are turning west of the Farm.';
  const closed = npcServiceBlockedReason(state, 'orin-stockkeeper');
  if (closed) return closed;
  return stage === 'searching'
    ? 'Follow the spilled grain east from the Farm to the stone wheel at Sunwheel Orchard (104, 68).'
    : 'Return the leather drive belt to Orin at Verdant Reach Farm (78, 81).';
}

export function helpOrin(state: GameState, action: 'accept' | 'repair'): CommandResult {
  const closed = npcServiceBlockedReason(state, 'orin-stockkeeper');
  if (closed) return {ok:false, message:closed};
  if (!state.currentArea.verdantMill || state.currentArea.key !== '1,0' || state.pendingRespawn
    || state.player.hp <= 0 || townBuildingAroundPlayer(state)?.npcId !== 'orin-stockkeeper')
    return {ok:false, message:'Meet Orin inside Verdant Reach Farm.'};
  const progress = state.regionalProgress;
  if (action === 'accept' && progress.windmill === undefined) {
    progress.windmill = 'searching';
    return {ok:true, critical:true, message:'Follow the grain to Sunwheel Orchard, X 104, Y 68.'};
  }
  if (action === 'repair' && progress.windmill === 'belt') {
    progress.windmill = 'repaired';
    return {ok:true, critical:true, message:'The belt catches. West of the Farm, the sails start to turn.'};
  }
  return {ok:false, message:'Check the mill job in Orin’s ledger.'};
}

// A quest flag, never a droppable item or a second source of discovery coins.
export function recoverMillBelt(state: GameState): boolean {
  if (state.regionalProgress.windmill !== 'searching' || state.currentArea.key !== '1,0'
    || !state.currentArea.verdantMill || state.pendingRespawn || state.player.hp <= 0 || (state.player.elevation ?? 0) > 0) return false;
  const {tileX,tileY} = regionalIdentityForArea('1,0')!.landmark;
  if (Math.hypot(state.player.x / TILE_SIZE - (tileX+.5), state.player.y / TILE_SIZE - (tileY+.5)) > 2.8) return false;
  state.regionalProgress.windmill = 'belt';
  return true;
}
