import type { TempleGuidance } from '../simulation/temples';

/**
 * Elemental temples: a small panel under the minimap naming the chamber
 * the player stands in, its goal, and live progress (lit sigils, the countdown,
 * a companion holding a plate, masks and arrows left). Plain placeholder look;
 * ChatGPT may restyle it. The text comes from simulation/temples.ts templeGuidance.
 */
export class TempleObjectivePanel {
  private readonly root: HTMLDivElement;
  private readonly title: HTMLElement;
  private readonly goal: HTMLElement;
  private readonly status: HTMLElement;
  private signature = '';

  constructor(parent: HTMLElement, kind: 'temple' | 'adventure' = 'temple') {
    this.root = document.createElement('div');
    if (kind === 'temple') this.root.dataset.templeObjective = '';
    else this.root.dataset.adventureObjective = '';
    this.root.setAttribute('role', 'status');
    this.root.setAttribute('aria-label', kind === 'temple' ? 'Temple chamber goal' : 'Adventure trail goal');
    Object.assign(this.root.style, {
      // Left, under the minimap: clear of the area title and quest pop-ups at the top centre.
      position: 'absolute', top: '206px', left: '18px', zIndex: '12',
      width: 'min(300px, calc(100% - 32px))', boxSizing: 'border-box', padding: '8px 12px', borderRadius: '8px',
      background: 'rgba(14, 27, 21, .82)', border: '1px solid rgba(182, 149, 80, .7)', color: '#f1e6c8',
      font: '12px/1.35 system-ui, sans-serif', pointerEvents: 'none', display: 'none', textAlign: 'left',
    });
    this.title = document.createElement('strong');
    Object.assign(this.title.style, { display: 'block', color: '#e9d5a0', fontSize: '14px' });
    this.goal = document.createElement('span');
    Object.assign(this.goal.style, { display: 'block' });
    this.status = document.createElement('small');
    Object.assign(this.status.style, { display: 'block', marginTop: '3px', color: '#bfe0c2' });
    this.root.append(this.title, this.goal, this.status);
    parent.appendChild(this.root);
  }

  update(guidance: TempleGuidance | null): void {
    const signature = guidance ? `${guidance.title}|${guidance.goal}|${guidance.status}` : '';
    if (signature === this.signature) return;
    this.signature = signature;
    this.root.style.display = guidance ? 'block' : 'none';
    if (!guidance) return;
    // The phone minimap is taller; sit below it there.
    this.root.style.top = window.matchMedia?.('(max-width: 600px)').matches ? '250px' : '206px';
    this.title.textContent = guidance.title;
    this.goal.textContent = guidance.goal;
    this.status.textContent = guidance.status;
  }

  destroy(): void { this.root.remove(); }
}
