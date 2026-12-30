import { FLYERS, type FlyerId } from '../simulation/flight';
import { uiButton } from './controls';

/**
 * The flight test's switch and its two thumb buttons. `?flight=1` lends
 * and is remembered on this device (`?flight=0` turns it off); Admin has the
 * same switch for an installed game with no address bar. Rules: simulation/flight.ts.
 */
const STORAGE_KEY = 'elaris.flightTest';

/** '1' is the first test's switch, when the Quillfinch was the only choice. */
const flyerFrom = (value: string | null): FlyerId | null =>
  value === '1' ? 'quillfinch' : FLYERS.find((id) => id === value) ?? null;

function readSwitch(): FlyerId | null {
  if (typeof window === 'undefined') return null;
  const flag = new URLSearchParams(window.location.search).get('flight');
  try {
    const asked = flyerFrom(flag);
    if (asked) localStorage.setItem(STORAGE_KEY, asked);
    else if (flag === '0') localStorage.removeItem(STORAGE_KEY);
    return flyerFrom(localStorage.getItem(STORAGE_KEY));
  } catch {
    return flyerFrom(flag);
  }
}

let picked = readSwitch();
/** The creature on loan, or null while the test is off. */
export const flightTestMount = (): FlyerId | null => picked;
/** Off, then each flyer in turn, then off again. */
export function cycleFlightTest(): FlyerId | null {
  picked = FLYERS[picked ? FLYERS.indexOf(picked) + 1 : 0] ?? null;
  try {
    if (picked) localStorage.setItem(STORAGE_KEY, picked);
    else localStorage.removeItem(STORAGE_KEY);
  } catch { /* Not remembered, still switched. */ }
  return picked;
}

export class FlightControls {
  private readonly root = document.createElement('div');
  private readonly down: HTMLButtonElement;
  private held: -1 | 0 | 1 = 0;
  private shown = '';
  private readonly rise: HTMLButtonElement;

  constructor(parent: HTMLElement) {
    this.root.dataset.flightControls = '';
    Object.assign(this.root.style, {
      position: 'absolute', right: 'calc(env(safe-area-inset-right, 0px) + 12px)', top: '38%', display: 'none',
      flexDirection: 'column', gap: '10px', zIndex: '20', pointerEvents: 'none',
    } satisfies Partial<CSSStyleDeclaration>);
    this.root.append(this.rise = this.button('▲', 'Fly up', 1), this.down = this.button('▼', 'Fly down and land', -1));
    parent.appendChild(this.root);
  }

  private button(text: string, label: string, climb: -1 | 1): HTMLButtonElement {
    const button = uiButton(text, () => {});
    button.setAttribute('aria-label', label);
    Object.assign(button.style, { width: '56px', height: '56px', padding: '0', fontSize: '22px', touchAction: 'none', pointerEvents: 'auto' });
    button.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
      button.setPointerCapture(event.pointerId);
      this.held = climb;
    });
    const release = (): void => { if (this.held === climb) this.held = 0; };
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) button.addEventListener(end, release);
    return button;
  }

  /** Which way the thumb or the keyboard asks to go; hidden controls ask for nothing. */
  read(visible: boolean, flying: boolean, rise: boolean, sink: boolean, exhausted = false): -1 | 0 | 1 {
    const shown = visible ? `${flying ? 'flying' : 'ground'}${exhausted ? ' exhausted' : ''}` : 'hidden';
    if (shown !== this.shown) {
      this.shown = shown;
      this.root.style.display = visible ? 'flex' : 'none';
      // A spent bird can't climb; the button stays, dimmed, so a press can say why.
      this.rise.style.opacity = exhausted ? '.45' : '1';
      this.down.style.visibility = flying ? 'visible' : 'hidden';
      if (!visible || (!flying && this.held < 0)) this.held = 0;
    }
    if (!visible) return 0;
    return this.held || (rise ? 1 : sink ? -1 : 0);
  }

  destroy(): void { this.root.remove(); }
}
