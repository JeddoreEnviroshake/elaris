/**
 * Keeps keyboard focus off the HUD while the player is in the world.
 *
 * Clicking a HUD button leaves it focused, and closing a panel used to hand
 * focus back to one. A focused button treats Space and Enter as a click, so
 * the next jump could open the Menu instead: Phaser only cancels that click
 * for a bare key, not with Shift held to sprint. HUD buttons all have their
 * own shortcut keys and Tab turns the hotbar, so none of them needs focus.
 *
 * Dialogs and menus keep theirs: they are navigated with Tab, arrows and Enter.
 */
const KEEPS_FOCUS = '[role="dialog"],[role="menu"],dialog,main,[role="main"]';
const HUD_CONTROL = 'button,[role="button"],[tabindex]';

/** Whether this is an on-screen control that must not hold keyboard focus. */
export function isHudControl(target: EventTarget | null): target is HTMLElement {
  return target instanceof HTMLElement && target.matches(HUD_CONTROL) && target.closest(KEEPS_FOCUS) === null;
}

/** Install while a world is being played; returns a disposer. */
export function installHudFocusGuard(target: Document = document): () => void {
  const release = (event: FocusEvent): void => {
    if (isHudControl(event.target)) event.target.blur();
  };
  if (isHudControl(target.activeElement)) target.activeElement.blur();
  target.addEventListener('focusin', release);
  return () => target.removeEventListener('focusin', release);
}
