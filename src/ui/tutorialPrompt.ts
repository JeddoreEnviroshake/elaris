import { usingMouseAndKeyboard } from './inputModality';
import { activeTutorialBeat, tutorialHiddenGates, tutorialObjective } from '../simulation/tutorial';
import type { GameState } from '../simulation/state';

/**
 * The opening tutorial's prompt card and HUD gating (tutorial-plan.md Phase 2).
 *
 * One card under the compass says what to do now, why, and which key or
 * button does it on this device. Controls the player hasn't been taught are
 * hidden, and the one this beat teaches pulses. Both are pure CSS keyed off
 * two attributes on <html>, so gating costs nothing per frame and never fights
 * the HUD code that sets `style.display` on the same buttons.
 *
 * Plain stand-in look (visuals-go-to-chatgpt): contract for a restyle is the
 * `data-tutorial-prompt` card with `[data-tutorial-title]`, `[data-tutorial-lead]`, `[data-tutorial-text]`,
 * `[data-tutorial-hint]` and the `Skip tutorial` button, plus the
 * `elaris-tutorial-pulse` keyframes.
 */

const STYLE_ID = 'elaris-tutorial-style';
const GATED = ['timer', 'action', 'magic', 'craft', 'menu', 'hotbar', 'build', 'creatures', 'character'] as const;

function installStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  const hide = GATED.map((key) => `html[data-tutorial-hide~="${key}"] [data-tutorial-gate="${key}"]`)
    .concat('html[data-tutorial-hide~="compass"] [data-compass-strip]').join(',\n');
  const pulse = [...GATED, 'axe-recipe'].map((key) => `html[data-tutorial-pulse~="${key}"] [data-tutorial-gate="${key}"]`)
    .concat('html[data-tutorial-pulse~="compass"] [data-compass-strip]', 'html[data-tutorial-pulse~="make-tab"] [data-menu-group="make"]').join(',\n');
  // The field theme pins box-shadows with !important, so the pulse is an
  // outline (pinned the same way) plus an animated glow filter.
  style.textContent = `${hide} { display: none !important; }
${pulse} { outline: 3px solid #ffd666 !important; outline-offset: 3px !important; animation: elaris-tutorial-pulse 1.1s ease-in-out infinite; }
@keyframes elaris-tutorial-pulse {
  0%, 100% { filter: drop-shadow(0 0 0 rgba(255, 214, 102, 0)); }
  50% { filter: drop-shadow(0 0 10px rgba(255, 214, 102, .95)); }
}
@media (prefers-reduced-motion: reduce) {
  ${pulse} { animation: none; }
}`;
  document.head.appendChild(style);
}

export class TutorialPrompt {
  private readonly root: HTMLDivElement;
  private readonly title: HTMLElement;
  private readonly lead: HTMLElement;
  private readonly text: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly skip: HTMLButtonElement;
  private signature = '';

  constructor(parent: HTMLElement, onSkip: () => void) {
    installStyle();
    this.root = document.createElement('div');
    this.root.dataset.tutorialPrompt = '';
    this.root.setAttribute('role', 'status');
    this.root.setAttribute('aria-label', 'Tutorial');
    Object.assign(this.root.style, {
      position: 'absolute', top: 'calc(env(safe-area-inset-top) + 92px)', left: '50%', transform: 'translateX(-50%)',
      zIndex: '13', width: 'min(360px, calc(100% - 32px))', boxSizing: 'border-box', padding: '10px 14px',
      borderRadius: '10px', background: 'rgba(14, 27, 21, .88)', border: '1px solid rgba(255, 214, 102, .75)',
      color: '#f1e6c8', font: '13px/1.4 system-ui, sans-serif', textAlign: 'center', display: 'none', pointerEvents: 'none',
    });
    this.title = document.createElement('strong');
    this.title.dataset.tutorialTitle = '';
    Object.assign(this.title.style, { display: 'block', color: '#ffd666', fontSize: '15px' });
    this.lead = document.createElement('span');
    this.lead.dataset.tutorialLead = '';
    Object.assign(this.lead.style, { display: 'none', margin: '2px 0 6px', fontStyle: 'italic', color: '#e9dcb8' });
    this.text = document.createElement('span');
    this.text.dataset.tutorialText = '';
    Object.assign(this.text.style, { display: 'block', marginTop: '2px' });
    this.hint = document.createElement('span');
    this.hint.dataset.tutorialHint = '';
    Object.assign(this.hint.style, { display: 'block', marginTop: '6px', color: '#bfe0c2', fontWeight: '600' });
    this.skip = document.createElement('button');
    this.skip.type = 'button';
    this.skip.textContent = 'Skip tutorial';
    Object.assign(this.skip.style, {
      marginTop: '8px', padding: '4px 10px', borderRadius: '6px', border: '1px solid rgba(241, 230, 200, .4)',
      background: 'transparent', color: 'rgba(241, 230, 200, .75)', font: '12px system-ui, sans-serif', pointerEvents: 'auto', cursor: 'pointer',
    });
    this.skip.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.skip.addEventListener('click', (event) => { event.stopPropagation(); onSkip(); });
    this.root.append(this.title, this.lead, this.text, this.hint, this.skip);
    parent.appendChild(this.root);
  }

  /**
   * Cheap enough per frame: it only touches the DOM when the beat, text or
   * device changes. `docked` moves the card to the bottom edge while the Menu
   * or a box panel is open, so it never covers the tabs it is pointing at.
   */
  update(state: GameState, suppressed = false, docked = false): void {
    const beat = suppressed ? null : activeTutorialBeat(state);
    const desktop = usingMouseAndKeyboard();
    const objective = beat ? tutorialObjective(state, beat) : '';
    const signature = beat ? `${beat.id}|${objective}|${desktop}|${docked}` : (suppressed ? 'suppressed' : '');
    if (signature === this.signature) return;
    this.signature = signature;
    // Gating follows the save even while a panel hides the card.
    const hidden = tutorialHiddenGates(state);
    const html = document.documentElement;
    if (hidden.length) html.dataset.tutorialHide = hidden.join(' ');
    else delete html.dataset.tutorialHide;
    if (beat?.pulse?.length) html.dataset.tutorialPulse = beat.pulse.join(' ');
    else delete html.dataset.tutorialPulse;
    this.root.style.display = beat ? 'block' : 'none';
    if (!beat) return;
    // Phones stack the minimap on the left under the compass; sit below it there.
    this.root.style.top = docked ? 'auto' : window.matchMedia?.('(max-width: 600px)').matches
      ? 'calc(env(safe-area-inset-top) + 236px)' : 'calc(env(safe-area-inset-top) + 92px)';
    this.root.style.bottom = docked ? 'calc(env(safe-area-inset-bottom) + 12px)' : 'auto';
    this.title.textContent = beat.title;
    this.lead.textContent = beat.lead ?? '';
    // Docked over a panel, the card keeps only the step: the panel is the lesson.
    this.lead.style.display = beat.lead && !docked ? 'block' : 'none';
    this.text.textContent = objective;
    this.hint.textContent = beat.hint ? (desktop ? beat.hint.desktop : beat.hint.mobile) : '';
    this.hint.style.display = beat.hint && !docked ? 'block' : 'none';
    // Skip is offered while the player is still deciding, on the first two beats.
    this.skip.style.display = beat.id === 'look' || beat.id === 'walk' ? 'inline-block' : 'none';
  }

  destroy(): void {
    this.root.remove();
    delete document.documentElement.dataset.tutorialHide;
    delete document.documentElement.dataset.tutorialPulse;
  }
}
