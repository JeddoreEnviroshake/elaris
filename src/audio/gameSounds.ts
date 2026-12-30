import { TILE_SIZE, WORLD_TILES } from '../config/platform';
import { terrainWithoutBridgesAt } from '../simulation/landscape';
import type { GameState, ResourceNodeKind } from '../simulation/state';
import type { SfxCue } from './sfxCatalog';
import { SfxPlayer } from './sfxPlayer';
import { soundFrameFrom, StateSoundWatcher, type SoundFrameContext } from './stateSounds';
import { globeModeWanted } from '../presentation/globeMode';
import { isPlayerSheltered, survivalSchedule } from '../simulation/survivalCycle';
import { AmbienceBeds, type AmbienceInput } from './ambienceBeds';
import { dungeonForInstance } from '../content/dungeons';
import { hasElarisFallen, isCivicRebuilt } from '../simulation/elarisFall';
import { globeCrackStage } from '../presentation/globeCrack';
import { isElaris } from '../simulation/areas';

/** Ambience follows the clock and shelter, which change slowly; four looks a second is plenty. */
const AMBIENCE_INTERVAL_MS = 250;

// Sample a small patch under bridges too. Keep the building list out of terrain queries.
function nearbySounds(state: GameState): NonNullable<AmbienceInput['nearby']> {
  const x = Math.floor(state.player.x / TILE_SIZE);
  const y = Math.floor(state.player.y / TILE_SIZE);
  let water = 5;
  let tree = 6;
  let furnace = 4;
  for (const node of state.resourceNodes) {
    if (node.kind !== 'tree' || node.hp <= 0) continue;
    tree = Math.min(tree, Math.max(Math.abs(node.x - state.player.x), Math.abs(node.y - state.player.y)) / TILE_SIZE);
  }
  for (const building of state.buildings) {
    if (building.definitionId !== 'water' && building.definitionId !== 'furnace') continue;
    const distance = Math.hypot(building.tileX - x, building.tileY - y);
    if (building.definitionId === 'water') water = Math.min(water, distance);
    if (building.definitionId === 'furnace' && building.furnace?.queue.length) furnace = Math.min(furnace, distance);
  }
  for (let dx = -4; dx <= 4; dx += 2) {
    for (let dy = -4; dy <= 4; dy += 2) {
      const distance = Math.hypot(dx, dy);
      if (distance >= water || x + dx < 0 || y + dy < 0 || x + dx >= WORLD_TILES || y + dy >= WORLD_TILES) continue;
      const terrain = terrainWithoutBridgesAt(state.seed, state.currentArea, x + dx, y + dy);
      if (terrain === 'shallow-water' || terrain === 'deep-water') water = distance;
    }
  }
  return { brook: 1 - water / 5, leaves: 1 - tree / 6, embers: 1 - furnace / 4 };
}

/** What the outdoor beds need from the world, read from the same clock the sky uses. */
export function ambienceInputFrom(state: GameState, indoors: boolean): AmbienceInput {
  const timer = survivalSchedule(state);
  const safeSeconds = Math.max(1, state.gameBalance.raid.safePhaseSeconds);
  const safeProgress = timer.openingPhase === 'waiting' ? 0.4 : timer.phase === 'safe'
    ? Math.max(0, Math.min(1, 1 - (timer.secondsRemaining + 1) / safeSeconds))
    : 1;
  const inTemple = state.templeInstance !== null;
  return {
    phase: timer.phase,
    threat: timer.threat,
    safeProgress,
    indoors,
    inTemple,
    ...(!inTemple && timer.phase === 'safe' ? { nearby: nearbySounds(state) } : {}),
    // Shelter only changes the fog hiss, so skip its cell scan on other nights.
    sheltered: timer.phase === 'danger' && timer.threat === 'fog' && !inTemple && isPlayerSheltered(state),
    ...musicBoxPlace(state),
  };
}

/**
 * The globe's music box (snow-globe-plan.md Phase 5): heard faintly below
 * ground, where its works are, and in Elaris once the fall is mended, when the
 * crack in the Pane is down to a scar. Once the town winds the Globe Key
 * (Phase 6) it plays faintly everywhere. Only with the globe on.
 */
function musicBoxPlace(state: GameState): Pick<AmbienceInput, 'musicBox'> {
  if (!globeModeWanted()) return {};
  if (dungeonForInstance(state.currentArea.key)) return { musicBox: 'underground' };
  if (isElaris(state) && globeCrackStage(state) === 1) return { musicBox: 'sanctuary' };
  if (hasElarisFallen(state) && isCivicRebuilt(state, 'globe-key')) return { musicBox: 'world' };
  return {};
}

/** Buttons and button-like controls; the movement pad, action and magic buttons are excluded. */
const CLICKABLE = 'button, [role="button"], summary, select, input[type="checkbox"], input[type="radio"]';
const SILENT_ZONE = '[data-move-zone], [data-action-button], [data-magic-attack]';

/**
 * The scene's one handle on recorded sound effects: a click on every enabled
 * button, plus world sounds derived from state changes each frame.
 */
export class GameSoundEffects {
  private readonly watcher = new StateSoundWatcher({ globe: globeModeWanted() });
  private readonly root: Document | null;
  private nextAmbienceAt = 0;

  constructor(
    private readonly player: SfxPlayer = new SfxPlayer(),
    root: Document | null = typeof document === 'undefined' ? null : document,
    private readonly ambience: AmbienceBeds = new AmbienceBeds(),
  ) {
    this.root = root;
    this.root?.addEventListener('pointerdown', this.onPointerDown, { capture: true, passive: true });
    this.root?.addEventListener('keydown', this.onKeyDown, { capture: true, passive: true });
  }

  /** Call once per frame after the simulation has advanced. */
  observe(state: GameState, context: SoundFrameContext): void {
    for (const cue of this.watcher.observe(soundFrameFrom(state, context))) this.player.play(cue);
    const now = typeof performance === 'undefined' ? Date.now() : performance.now();
    if (now >= this.nextAmbienceAt) {
      this.nextAmbienceAt = now + AMBIENCE_INTERVAL_MS;
      this.ambience.update(ambienceInputFrom(state, context.indoors));
    }
  }

  /** Levels the outdoor beds were last sent, after volume; read by the e2e probe. */
  ambienceSnapshot(): ReturnType<AmbienceBeds['getSnapshot']> {
    return this.ambience.getSnapshot();
  }

  /** A gather swing that landed; the yield itself only arrives when the node breaks. */
  resourceHit(kind: ResourceNodeKind): void {
    this.player.play(kind === 'tree' ? 'gather-wood' : kind === 'stone' || kind === 'metal' ? 'gather-stone' : 'gather-fiber');
  }

  play(cue: SfxCue): void {
    this.player.play(cue);
  }

  /** Where a spell or fireball lands: Meteor and Fireball thump, burning enemies crackle. */
  impacts(hits: readonly { readonly spell?: string; readonly projectileKind?: string; readonly burn?: boolean }[]): void {
    for (const hit of hits) {
      if (hit.burn) this.player.play('burn-tick');
      else if (hit.spell === 'meteor') this.player.play('impact-meteor');
      else if (hit.projectileKind === 'fireball') this.player.play('impact-fireball');
    }
  }

  /** Recorded splashes for the cast, bite and catch; false leaves the cue to the synth. */
  fishing(cue: 'cast' | 'bite' | 'hook' | 'landed' | 'snap'): boolean {
    if (cue === 'cast') this.player.play('fish-cast');
    else if (cue === 'bite') this.player.play('fish-bite');
    else if (cue === 'landed') this.player.play('fish-landed');
    else return false;
    return true;
  }

  dispose(): void {
    this.root?.removeEventListener('pointerdown', this.onPointerDown, { capture: true });
    this.root?.removeEventListener('keydown', this.onKeyDown, { capture: true });
    this.player.dispose();
    this.ambience.dispose();
  }

  private readonly onPointerDown = (event: Event): void => {
    this.player.unlock();
    this.ambience.unlock();
    const target = event.target;
    if (!(target instanceof Element) || target.closest(SILENT_ZONE)) return;
    const control = target.closest(CLICKABLE);
    if (!control || control.matches(':disabled') || control.getAttribute('aria-disabled') === 'true') return;
    this.player.play('ui-click');
  };

  private readonly onKeyDown = (): void => {
    this.player.unlock();
    this.ambience.unlock();
  };
}
