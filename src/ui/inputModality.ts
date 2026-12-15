/**
 * Which kind of input the player is using right now: mouse and keyboard, or
 * touch. Buttons that have a desktop shortcut show it as a small key badge
 * only while the root carries `elaris-kbm`, so phones never see them.
 *
 * Presentation only; the simulation never reads this.
 */
const KBM_CLASS = 'elaris-kbm';

let mouseAndKeyboard = false;
let started = false;

function set(next: boolean): void {
  if (next === mouseAndKeyboard) return;
  mouseAndKeyboard = next;
  document.documentElement.classList.toggle(KBM_CLASS, next);
}

const onPointer = (event: PointerEvent): void => { set(event.pointerType === 'mouse'); };
const onKey = (): void => { set(true); };

/** Start tracking (idempotent). A fine hovering pointer starts out as desktop. */
export function startInputModality(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  set(window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false);
  // Capture phase: buttons stop propagation of their own events.
  window.addEventListener('pointerdown', onPointer, { capture: true, passive: true });
  window.addEventListener('keydown', onKey, { capture: true, passive: true });
}

/** True while the last input came from a mouse or a keyboard. */
export function usingMouseAndKeyboard(): boolean {
  return mouseAndKeyboard;
}

/**
 * Mark a button with its desktop shortcut ("R", "Q", "LMB"). The badge is a
 * CSS pseudo-element with empty alt text, so the button's text and accessible
 * name stay exactly as they were.
 */
export function setKeyHint(button: HTMLElement, key: string | null): void {
  if (key) button.dataset.keyHint = key;
  else delete button.dataset.keyHint;
}
