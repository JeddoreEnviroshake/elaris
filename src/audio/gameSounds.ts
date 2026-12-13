import type { GameState, ResourceNodeKind } from '../simulation/state';
import type { SfxCue } from './sfxCatalog';
import { SfxPlayer } from './sfxPlayer';
import { soundFrameFrom, StateSoundWatcher, type SoundFrameContext } from './stateSounds';
import { isPlayerSheltered, survivalSchedule } from '../simulation/survivalCycle';
import { AmbienceBeds, type AmbienceInput } from './ambienceBeds';

/** Ambience follows the clock and shelter, which change slowly; four looks a second is plenty. */
const AMBIENCE_INTERVAL_MS = 250;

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
    // Shelter only changes the fog hiss, so skip its cell scan on other nights.
    sheltered: timer.phase === 'danger' && timer.threat === 'fog' && !inTemple && isPlayerSheltered(state),
  };
}

/** Buttons and button-like controls; the movement pad is excluded. */
const CLICKABLE = 'button, [role="button"], summary, select, input[type="checkbox"], input[type="radio"]';
const SILENT_ZONE = '[data-move-zone]';

/**
 * The scene's one handle on recorded sound effects: a click on every enabled
 * button, plus world sounds derived from state changes each frame.
 */
export class GameSoundEffects {
  private readonly watcher = new StateSoundWatcher();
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
