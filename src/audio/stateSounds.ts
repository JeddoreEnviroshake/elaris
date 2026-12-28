import type { GameState } from '../simulation/state';
import { castingMagic } from '../simulation/magicStatus';
import { survivalSchedule } from '../simulation/survivalCycle';
import { templeTelegraphs } from '../simulation/temples';
import { SPELL_CUES, type SfxCue } from './sfxCatalog';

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
  /**
   * Newest telegraph timers across live hostiles (simulation/enemyWindup). Each
   * only ever rises when a new wind-up starts, a swing is dodged (the raider
   * opens) or a counter lands (it staggers), so a rise is the event.
   */
  readonly latestWindupTick: number;
  readonly latestOpenTick: number;
  readonly latestStaggerTick: number;
  readonly latestShardId?: number;
  readonly mana: number;
  /** The rune a magic strike casts. */
  readonly spell: string;
  /** Changes every time the player starts a swing, shot or cast. */
  readonly strikeId: number | null;
  readonly strikeKind: SoundStrikeKind | null;
  /** The storm danger phase is running: in the snow globe, the Shake. */
  readonly shaking?: boolean;
  /**
   * Temple boss and keeper telegraphs (temple-signs-plan.md Phase 2): a locked
   * charge, a rising hammer or falling stone; a shining seal, glowing vein or
   * open core. The rising edge sounds, in place of the old goal-panel callouts.
   */
  readonly templeDanger?: boolean;
  readonly templeOpening?: boolean;
}

export interface SoundFrameContext {
  readonly indoors: boolean;
  readonly strike: { readonly id: number; readonly kind: SoundStrikeKind } | null;
}

export function soundFrameFrom(state: GameState, context: SoundFrameContext): SoundFrame {
  const player = state.player;
  const collected = state.resourcesCollected;
  let latestWindupTick = 0, latestOpenTick = 0, latestStaggerTick = 0;
  for (const raider of state.raiders) {
    latestWindupTick = Math.max(latestWindupTick, raider.windupStartTick ?? 0);
    if (raider.kindId !== 'spitter') latestOpenTick = Math.max(latestOpenTick, raider.openUntilTick ?? 0);
    latestStaggerTick = Math.max(latestStaggerTick, raider.staggerUntilTick ?? 0);
  }
  for (const creature of state.wildCreatures) {
    latestWindupTick = Math.max(latestWindupTick, creature.windupStartTick ?? 0);
    latestOpenTick = Math.max(latestOpenTick, creature.openUntilTick ?? 0);
    // Countered or worn down: either way it reels, with the same thud.
    latestStaggerTick = Math.max(latestStaggerTick, creature.staggerUntilTick ?? 0);
  }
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
    latestWindupTick,
    latestOpenTick,
    latestStaggerTick,
    latestShardId: (state.hollowShards ?? []).reduce((latest, shard) => Math.max(latest, shard.id), 0),
    mana: player.mana,
    spell: castingMagic(state),
    strikeId: context.strike?.id ?? null,
    strikeKind: context.strike?.kind ?? null,
    shaking: stormRunning(state),
    ...telegraphFlags(state),
  };
}

function telegraphFlags(state: GameState): { templeDanger: boolean; templeOpening: boolean } {
  if (!state.templeInstance) return { templeDanger: false, templeOpening: false };
  const flags = templeTelegraphs(state);
  return { templeDanger: flags.danger, templeOpening: flags.opening };
}

function stormRunning(state: GameState): boolean {
  const schedule = survivalSchedule(state);
  return schedule.phase === 'danger' && schedule.threat === 'storm';
}

/** Source pixels walked per footstep (a tile is 16): ~2 steps/s walking, ~3 sprinting. */
export const FOOTSTEP_STRIDE_PX = 48;
/** A single-frame move longer than this is a teleport, area swap or respawn. */
const TELEPORT_PX = 64;
/** Health drops smaller than this share of max are drains (fog, hunger), not hits. */
const HURT_FRACTION = 0.03;
/** A hit taking at least this share of max health gets the medium grunt. */
export const HURT_MEDIUM_FRACTION = 0.08;
/** A hit taking at least this share of max health gets the heavy grunt. */
export const HURT_HEAVY_FRACTION = 0.2;

/** Turns frame-to-frame changes into sound cues. Never plays on the first frame. */
export interface StateSoundOptions {
  /** Play the snow globe's Shake sounds (`?globe=1`). */
  readonly globe?: boolean;
}

export class StateSoundWatcher {
  private previous: SoundFrame | null = null;
  private stride = 0;

  constructor(private readonly options: StateSoundOptions = {}) {}

  observe(frame: SoundFrame): SfxCue[] {
    const before = this.previous;
    this.previous = frame;
    if (!before) return [];
    const cues: SfxCue[] = [];

    if (before.defeated && !frame.defeated) {
      this.stride = 0;
      return ['respawn'];
    }
    if (frame.defeated && !before.defeated) {
      this.stride = 0;
      return ['defeat'];
    }

    if (this.options.globe) {
      if (frame.shaking && !before.shaking) cues.push('globe-shake');
      else if (!frame.shaking && before.shaking) cues.push('globe-settle');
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
      // A cast spends mana (Levitation toggles free); a staff swing doesn't.
      const spellCue = SPELL_CUES[frame.spell as keyof typeof SPELL_CUES];
      const cast = frame.strikeKind === 'magic' && spellCue && (frame.mana < before.mana || frame.spell === 'levitation');
      cues.push(cast ? spellCue : `strike-${frame.strikeKind}`);
    }
    if (frame.latestWindupTick > before.latestWindupTick || (frame.templeDanger && !before.templeDanger)) cues.push('enemy-windup');
    if (frame.templeOpening && !before.templeOpening) cues.push('hollow-shard');
    if ((frame.latestShardId ?? 0) > (before.latestShardId ?? 0)) cues.push('hollow-shard');
    if (frame.latestOpenTick > before.latestOpenTick) cues.push('dodge');
    if (frame.latestStaggerTick > before.latestStaggerTick) cues.push('counter');
    if (frame.gatheredWood > before.gatheredWood) cues.push('gather-wood');
    // Stone and ore only yield when the node breaks; each swing is resourceHit.
    if (frame.gatheredStone > before.gatheredStone) cues.push('stone-break');
    if (frame.gatheredFiber > before.gatheredFiber) cues.push('gather-fiber');

    const hurt = before.hp - frame.hp;
    if (hurt > 0 && hurt >= Math.max(1, frame.maxHp * HURT_FRACTION)) {
      const share = hurt / Math.max(1, frame.maxHp);
      cues.push('player-hurt', share >= HURT_HEAVY_FRACTION ? 'grunt-heavy' : share >= HURT_MEDIUM_FRACTION ? 'grunt-medium' : 'grunt-light');
    }

    // One jingle at a time; a jingle covers the coins it hands out.
    if (frame.level > before.level) cues.push('level-up');
    else if (frame.claimedQuests > before.claimedQuests) cues.push('quest-claim');
    else if (frame.ownedCreatures > before.ownedCreatures) cues.push('tamed');
    else if (frame.knownBlueprints > before.knownBlueprints || frame.carriedBlueprints > before.carriedBlueprints) cues.push('blueprint');
    else if (frame.coins !== before.coins) cues.push('coins');

    return cues;
  }
}
