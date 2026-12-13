/**
 * A brief red pulse at the screen edges when the player takes a real hit.
 *
 * This replaces screen shake: the camera never moves on a hit (motion
 * sickness — see combat-feel-plan.md), so being struck has to read through
 * colour at the edges instead. One shared element, reused for every pulse;
 * opacity is the only property animated, so it is compositor-only and costs
 * nothing on a phone.
 */

const ELEMENT_ID = 'hurt-vignette';
/** Health drops smaller than this share of max are drains, not hits. */
const HIT_FRACTION = 0.03;
const FADE_MS = 420;

export class HurtVignette {
  private lastHp: number | null = null;
  private element: HTMLDivElement | null = null;

  /** Call once per frame with the player's health; pulses on a real hit. */
  observe(hp: number, maxHp: number, defeated: boolean): void {
    const before = this.lastHp;
    this.lastHp = hp;
    if (before === null || defeated) return;
    const lost = before - hp;
    if (lost <= 0 || lost < Math.max(1, maxHp * HIT_FRACTION)) return;
    // Bigger hits glow harder, up to a third of max health in one blow.
    this.pulse(Math.min(1, 0.45 + (lost / Math.max(1, maxHp)) * 1.6));
  }

  pulse(strength: number): void {
    const element = this.ensureElement();
    if (!element) return;
    element.style.transition = 'none';
    element.style.opacity = String(strength);
    // Force the jump to full strength before the fade starts.
    void element.offsetWidth;
    element.style.transition = `opacity ${FADE_MS}ms ease-out`;
    element.style.opacity = '0';
  }

  private ensureElement(): HTMLDivElement | null {
    if (this.element?.isConnected) return this.element;
    if (typeof document === 'undefined') return null;
    let element = document.getElementById(ELEMENT_ID) as HTMLDivElement | null;
    if (!element) {
      element = document.createElement('div');
      element.id = ELEMENT_ID;
      element.setAttribute('aria-hidden', 'true');
      Object.assign(element.style, {
        position: 'fixed',
        inset: '0',
        pointerEvents: 'none',
        // Over the world canvas, under every panel and dialog (40+).
        zIndex: '30',
        opacity: '0',
        background: 'radial-gradient(ellipse at center, rgba(160, 0, 0, 0) 55%, rgba(190, 20, 20, 0.55) 100%)',
      });
      document.body.appendChild(element);
    }
    this.element = element;
    return element;
  }
}
