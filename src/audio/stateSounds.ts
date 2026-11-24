import type { GameState } from '../simulation/state';
import type { SfxCue } from './sfxCatalog';

export type SoundSurface = 'grass' | 'wood' | 'stone';
export type SoundStrikeKind = 'melee' | 'ranged' | 'magic';

/**
 * The handful of numbers the sound layer reads each frame. Sounds come from
 * comparing two frames rather than from hooks inside the simulation, so the
 * simulation stays silent and deterministic and the sound layer only needs
 * one call in the scene.
 */
export interface SoundFrame {
  readonly x: number;
  readonly y: number;
  /** In a boat, jumping or levitating: no footsteps. */
  readonly offFoot: boolean;
  readonly surface: SoundSurface;
  readonly hp: number;
  readonly maxHp: number;
  readonly coins: number;
  readonly level: number;
  readonly claimedQuests: number;
  readonly knownBlueprints: number;
  readonly carriedBlueprints: number;
  readonly ownedCreatures: number;
  readonly gatheredWood: number;
  readonly gatheredStone: number;
  readonly gatheredFiber: number;
  readonly defeated: boolean;
  /** Changes every time the player starts a swing, shot or cast. */
  readonly strikeId: number | null;
  readonly strikeKind: SoundStrikeKind | null;
}

export interface SoundFrameContext {
  readonly indoors: boolean;
  readonly strike: { readonly id: number; readonly kind: SoundStrikeKind } | null;
}

export function soundFrameFrom(state: GameState, context: SoundFrameContext): SoundFrame {
  const player = state.player;
  const collected = state.resourcesCollected;
  return {
    x: player.x,
    y: player.y,
    offFoot: player.traversalMode === 'boat' || (player.elevation ?? 0) > 0,
    surface: context.indoors ? 'wood' : state.templeInstance ? 'stone' : 'grass',
    hp: player.hp,
    maxHp: player.maxHp,
    coins: state.coins,
    level: player.level,
    claimedQuests: state.claimedQuestRewardIds.length,
    knownBlueprints: state.unlockedItemIds.length,
    carriedBlueprints: state.carriedBlueprints.length,
    ownedCreatures: state.ownedCreatures.length,
    gatheredWood: collected.wood,
    gatheredStone: collected.stone + collected['iron-ore'],
    gatheredFiber: collected.fiber,
    defeated: state.pendingRespawn !== null,
    strikeId: context.strike?.id ?? null,
    strikeKind: context.strike?.kind ?? null,
  };
}

/** Source pixels walked per footstep (a tile is 16). */
export const FOOTSTEP_STRIDE_PX = 18;
/** A single-frame move longer than this is a teleport, area swap or respawn. */
const TELEPORT_PX = 64;
/** Health drops smaller than this share of max are drains (fog, hunger), not hits. */
const HURT_FRACTION = 0.03;

/** Turns frame-to-frame changes into sound cues. Never plays on the first frame. */
export class StateSoundWatcher {
  private previous: SoundFrame | null = null;
  private stride = 0;

  observe(frame: SoundFrame): SfxCue[] {
    const before = this.previous;
    this.previous = frame;
    if (!before) return [];
    const cues: SfxCue[] = [];

    if (frame.defeated && !before.defeated) {
      this.stride = 0;
      return ['defeat'];
    }

    const moved = Math.hypot(frame.x - before.x, frame.y - before.y);
    if (moved > TELEPORT_PX || frame.offFoot || frame.defeated) this.stride = 0;
    else if (moved > 0) {
      this.stride += moved;
      if (this.stride >= FOOTSTEP_STRIDE_PX) {
        this.stride %= FOOTSTEP_STRIDE_PX;
        cues.push(`footstep-${frame.surface}`);
      }
    }

    if (frame.strikeId !== null && frame.strikeId !== before.strikeId && frame.strikeKind) {
      cues.push(`strike-${frame.strikeKind}`);
    }
    if (frame.gatheredWood > before.gatheredWood) cues.push('gather-wood');
    if (frame.gatheredStone > before.gatheredStone) cues.push('gather-stone');
    if (frame.gatheredFiber > before.gatheredFiber) cues.push('gather-fiber');

    const hurt = before.hp - frame.hp;
    if (hurt > 0 && hurt >= Math.max(1, frame.maxHp * HURT_FRACTION)) cues.push('player-hurt');

    // One jingle at a time; a jingle covers the coins it hands out.
    if (frame.level > before.level) cues.push('level-up');
    else if (frame.claimedQuests > before.claimedQuests) cues.push('quest-claim');
    else if (frame.ownedCreatures > before.ownedCreatures) cues.push('tamed');
    else if (frame.knownBlueprints > before.knownBlueprints || frame.carriedBlueprints > before.carriedBlueprints) cues.push('blueprint');
    else if (frame.coins !== before.coins) cues.push('coins');

    return cues;
  }
}
