import { firstPersonView } from './firstPersonView';

/**
 * Desktop mouse look. A left click on the world captures the mouse (pointer
 * lock); while captured, moving the mouse turns the view with no dragging and
 * the buttons act: left is the action (E), right is the selected spell, middle
 * locks what sits under the crosshair. Esc, or any panel opening, lets go.
 *
 * Touch and pen never come here: the look pad stays exactly as it is. When the
 * browser refuses the lock, the existing drag-to-look keeps working.
 */
export type MouseButtonIntent = 'primary-down' | 'primary-up' | 'secondary-down' | 'secondary-up' | 'middle-down';

export interface MouseLookHooks {
  /** May the mouse be captured right now (first person, no panel open)? */
  canCapture(): boolean;
  onButton(intent: MouseButtonIntent): void;
  /** The capture began or ended; the renderer drops any drag it started. */
  onCaptureChange(captured: boolean): void;
}

/** A mouse reports far more counts than a finger drags; scale the finger-tuned sensitivity down. */
export const MOUSE_LOOK_SCALE = 0.5;
/** Windows occasionally reports a huge one-event jump under pointer lock; never turn on one. */
const MAX_EVENT_MOVEMENT_PX = 250;

const BUTTON_INTENTS: Readonly<Record<number, readonly [MouseButtonIntent, MouseButtonIntent | null]>> = {
  0: ['primary-down', 'primary-up'],
  1: ['middle-down', null],
  2: ['secondary-down', 'secondary-up'],
};

/** The live MouseLook, so a menu button click can hand the mouse straight back to the world. */
let activeMouseLook: MouseLook | null = null;

/**
 * True while Alt is held to free the cursor over the HUD. A capture lost to
 * this is not Esc, so build mode must not treat it as leaving.
 */
export function mouseCursorFreed(): boolean {
  return activeMouseLook?.cursorFreed ?? false;
}

/**
 * Re-capture the mouse from inside a click handler (picking a blueprint, for
 * one): browsers only grant pointer lock during a user gesture. Does nothing
 * when capture is not allowed right now or the browser refuses.
 */
export function captureMouseNow(): void {
  activeMouseLook?.capture();
}

export class MouseLook {
  private readonly held = new Set<number>();
  /** Alt is down: the cursor stays free so HUD buttons can be clicked. */
  cursorFreed = false;
  /** Alt took the mouse from a capture, so letting go of Alt gives it back. */
  private recaptureOnAltUp = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly hooks: MouseLookHooks) {
    // Listening on the canvas runs before the renderer's window listeners, so
    // while captured nothing reaches the touch look pad underneath.
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.swallowWhileCaptured);
    canvas.addEventListener('mousedown', this.onMouseDown);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('mouseup', this.onMouseUp);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onLockChange);
    window.addEventListener('keydown', this.onKeyDown, { capture: true });
    window.addEventListener('keyup', this.onKeyUp, { capture: true });
    window.addEventListener('blur', this.onBlur);
    activeMouseLook = this;
  }

  get captured(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  /** Let go of the mouse (a panel opened, the view left first person). */
  release(): void {
    if (this.captured) document.exitPointerLock();
  }

  /** Ask for the lock now; only works inside a user gesture. */
  capture(): void {
    if (this.captured || this.cursorFreed || !firstPersonView.active || !this.hooks.canCapture()) return;
    try {
      const request = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      request?.catch?.(() => { /* refused: the next world click captures */ });
    } catch { /* refused: the next world click captures */ }
  }

  dispose(): void {
    if (activeMouseLook === this) activeMouseLook = null;
    this.release();
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.swallowWhileCaptured);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('mouseup', this.onMouseUp);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    window.removeEventListener('keydown', this.onKeyDown, { capture: true });
    window.removeEventListener('keyup', this.onKeyUp, { capture: true });
    window.removeEventListener('blur', this.onBlur);
  }

  /**
   * Hold Alt to free the cursor and click the HUD (a quest banner, a button);
   * let go to look around again. Re-locking needs no click because the page
   * itself gave the lock up (Pointer Lock lets a page re-lock after its own
   * exitPointerLock). preventDefault keeps Windows from moving focus to the
   * browser's menu on a lone Alt press.
   */
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Alt') return;
    event.preventDefault();
    if (event.repeat || this.cursorFreed) return;
    this.cursorFreed = true;
    this.recaptureOnAltUp = this.captured;
    this.release();
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    if (event.key !== 'Alt' || !this.cursorFreed) return;
    event.preventDefault();
    this.cursorFreed = false;
    const recapture = this.recaptureOnAltUp;
    this.recaptureOnAltUp = false;
    if (recapture) this.capture();
  };

  /** Alt+Tab: the window lost focus mid-hold, so never re-lock behind the player's back. */
  private readonly onBlur = (): void => {
    this.cursorFreed = false;
    this.recaptureOnAltUp = false;
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse') return;
    if (this.captured) {
      event.stopPropagation();
      event.preventDefault();
      return;
    }
    if (event.button !== 0 || this.cursorFreed || !firstPersonView.active || !this.hooks.canCapture()) return;
    // The click still reaches the look pad, so a refused lock leaves drag-to-look.
    try {
      const request = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      request?.catch?.(() => { /* refused: drag-to-look stays */ });
    } catch { /* refused: drag-to-look stays */ }
  };

  private readonly swallowWhileCaptured = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse' && this.captured) event.stopPropagation();
  };

  /** mousedown fires for every button, even while another is held; pointerdown does not. */
  private readonly onMouseDown = (event: MouseEvent): void => {
    if (!this.captured) return;
    event.preventDefault();
    const intents = BUTTON_INTENTS[event.button];
    if (!intents || this.held.has(event.button)) return;
    if (intents[1]) this.held.add(event.button);
    this.hooks.onButton(intents[0]);
  };

  private readonly onMouseUp = (event: MouseEvent): void => {
    if (!this.held.delete(event.button)) return;
    const up = BUTTON_INTENTS[event.button]?.[1];
    if (up) this.hooks.onButton(up);
  };

  private readonly onMouseMove = (event: MouseEvent): void => {
    if (!this.captured || !firstPersonView.active) return;
    const dx = event.movementX, dy = event.movementY;
    if (Math.abs(dx) > MAX_EVENT_MOVEMENT_PX || Math.abs(dy) > MAX_EVENT_MOVEMENT_PX) return;
    if (dx || dy) firstPersonView.look.turn(dx, dy, firstPersonView.sensitivity * MOUSE_LOOK_SCALE);
  };

  private readonly onContextMenu = (event: MouseEvent): void => {
    // Right click is the spell over the world; panels keep their own menus.
    event.preventDefault();
  };

  private readonly onLockChange = (): void => {
    const captured = this.captured;
    if (!captured) this.releaseHeld();
    this.hooks.onCaptureChange(captured);
  };

  private releaseHeld(): void {
    for (const button of [...this.held]) {
      this.held.delete(button);
      const up = BUTTON_INTENTS[button]?.[1];
      if (up) this.hooks.onButton(up);
    }
  }
}
