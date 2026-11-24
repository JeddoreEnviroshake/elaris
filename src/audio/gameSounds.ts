import type { GameState, ResourceNodeKind } from '../simulation/state';
import { SfxPlayer } from './sfxPlayer';
import { soundFrameFrom, StateSoundWatcher, type SoundFrameContext } from './stateSounds';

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

  constructor(private readonly player: SfxPlayer = new SfxPlayer(), root: Document | null = typeof document === 'undefined' ? null : document) {
    this.root = root;
    this.root?.addEventListener('pointerdown', this.onPointerDown, { capture: true, passive: true });
    this.root?.addEventListener('keydown', this.onKeyDown, { capture: true, passive: true });
  }

  /** Call once per frame after the simulation has advanced. */
  observe(state: GameState, context: SoundFrameContext): void {
    for (const cue of this.watcher.observe(soundFrameFrom(state, context))) this.player.play(cue);
  }

  /** A gather swing that landed; the yield itself only arrives when the node breaks. */
  resourceHit(kind: ResourceNodeKind): void {
    this.player.play(kind === 'tree' ? 'gather-wood' : kind === 'stone' || kind === 'metal' ? 'gather-stone' : 'gather-fiber');
  }

  dispose(): void {
    this.root?.removeEventListener('pointerdown', this.onPointerDown, { capture: true });
    this.root?.removeEventListener('keydown', this.onKeyDown, { capture: true });
    this.player.dispose();
  }

  private readonly onPointerDown = (event: Event): void => {
    this.player.unlock();
    const target = event.target;
    if (!(target instanceof Element) || target.closest(SILENT_ZONE)) return;
    const control = target.closest(CLICKABLE);
    if (!control || control.matches(':disabled') || control.getAttribute('aria-disabled') === 'true') return;
    this.player.play('ui-click');
  };

  private readonly onKeyDown = (): void => {
    this.player.unlock();
  };
}
