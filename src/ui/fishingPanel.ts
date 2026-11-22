import { fishDefinition } from '../content/fish';
import { fishPull, TENSION_DANGER_BPS, TENSION_MAX_BPS } from '../simulation/fishing';
import type { FishingSession } from '../simulation/state';
import { isTypingTarget } from './typingGuard';

export interface FishingPanelActions {
  onHook: () => void;
  onReel: (holding: boolean) => void;
  onStop: () => void;
}

/**
 * The fishing controls (fishing-and-cooking-plan.md, Phase 1). One thumb spot
 * that changes with the cast: a quiet "waiting" note with a Reel in button,
 * then a flashing Hook button the moment the fish bites, then a hold-to-Reel
 * button beside a vertical tension bar while the fish fights.
 *
 * Holding E on a keyboard reels too. Nothing here moves the camera: the bar,
 * button and text are the only things that react to the fish.
 */
export class FishingPanel {
  private readonly root: HTMLDivElement;
  private readonly title: HTMLElement;
  private readonly status: HTMLElement;
  private readonly bar: HTMLDivElement;
  private readonly fill: HTMLDivElement;
  private readonly progress: HTMLDivElement;
  private readonly progressFill: HTMLDivElement;
  private readonly button: HTMLButtonElement;
  private readonly stop: HTMLButtonElement;
  private stage: FishingSession['stage'] | null = null;
  private holding = false;
  private signature = '';

  constructor(parent: HTMLElement, private readonly actions: FishingPanelActions) {
    this.root = document.createElement('div');
    this.root.dataset.fishingPanel = '';
    this.root.setAttribute('role', 'group');
    this.root.setAttribute('aria-label', 'Fishing');
    Object.assign(this.root.style, {
      position: 'absolute', right: 'max(16px, env(safe-area-inset-right))', bottom: '168px', zIndex: '14',
      display: 'none', alignItems: 'flex-end', gap: '10px', pointerEvents: 'none',
      font: '12px/1.35 system-ui, sans-serif', color: '#f1e6c8',
    });

    const column = document.createElement('div');
    Object.assign(column.style, {
      display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px',
    });
    const card = document.createElement('div');
    Object.assign(card.style, {
      padding: '6px 10px', borderRadius: '8px', background: 'rgba(14, 27, 21, .84)',
      border: '1px solid rgba(182, 149, 80, .7)', maxWidth: '220px', textAlign: 'right',
    });
    this.title = document.createElement('strong');
    Object.assign(this.title.style, { display: 'block', color: '#e9d5a0', fontSize: '14px' });
    this.status = document.createElement('span');
    this.status.dataset.fishingStatus = '';
    Object.assign(this.status.style, { display: 'block' });
    this.progress = document.createElement('div');
    Object.assign(this.progress.style, {
      marginTop: '5px', height: '6px', borderRadius: '3px', background: 'rgba(255,255,255,.15)', overflow: 'hidden', display: 'none',
    });
    this.progressFill = document.createElement('div');
    Object.assign(this.progressFill.style, { height: '100%', width: '0%', background: '#8fd18a' });
    this.progress.append(this.progressFill);
    card.append(this.title, this.status, this.progress);

    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.dataset.fishingButton = '';
    Object.assign(this.button.style, {
      width: '96px', height: '96px', borderRadius: '50%', border: '3px solid #e9d5a0',
      background: 'rgba(32, 72, 58, .92)', color: '#fff6dc', font: '700 18px/1 system-ui, sans-serif',
      pointerEvents: 'auto', touchAction: 'none', userSelect: 'none', cursor: 'pointer',
    });
    this.button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (this.stage === 'bite') this.actions.onHook();
      else if (this.stage === 'fight') this.setHolding(true);
      try { this.button.setPointerCapture(event.pointerId); } catch { /* jsdom and some browsers */ }
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.button.addEventListener(type, () => this.setHolding(false));
    }
    this.button.addEventListener('contextmenu', (event) => event.preventDefault());

    this.stop = document.createElement('button');
    this.stop.type = 'button';
    this.stop.dataset.fishingStop = '';
    this.stop.textContent = 'Reel in';
    Object.assign(this.stop.style, {
      pointerEvents: 'auto', padding: '4px 10px', borderRadius: '6px', border: '1px solid rgba(182,149,80,.7)',
      background: 'rgba(14, 27, 21, .84)', color: '#f1e6c8', font: '12px system-ui, sans-serif', cursor: 'pointer',
    });
    this.stop.addEventListener('click', (event) => { event.stopPropagation(); this.actions.onStop(); });
    column.append(card, this.stop, this.button);

    this.bar = document.createElement('div');
    this.bar.dataset.fishingTension = '';
    this.bar.setAttribute('role', 'meter');
    this.bar.setAttribute('aria-label', 'Line tension');
    this.bar.setAttribute('aria-valuemin', '0');
    this.bar.setAttribute('aria-valuemax', String(TENSION_MAX_BPS));
    Object.assign(this.bar.style, {
      position: 'relative', width: '18px', height: '150px', borderRadius: '9px', overflow: 'hidden',
      border: '2px solid #e9d5a0', display: 'none',
      // The red zone is the top slice above the danger line.
      background: `linear-gradient(to top, rgba(20,40,30,.85) ${TENSION_DANGER_BPS / 100}%, rgba(150,40,30,.9) ${TENSION_DANGER_BPS / 100}%)`,
    });
    this.fill = document.createElement('div');
    Object.assign(this.fill.style, {
      position: 'absolute', left: '0', right: '0', bottom: '0', height: '0%', background: '#8fd18a',
    });
    this.bar.append(this.fill);
    this.root.append(this.bar, column);
    parent.appendChild(this.root);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.stage !== 'fight' || event.repeat || isTypingTarget(event.target)) return;
    if (event.key === 'e' || event.key === 'E') this.setHolding(true);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    if (event.key === 'e' || event.key === 'E') this.setHolding(false);
  };

  private readonly onBlur = (): void => this.setHolding(false);

  private setHolding(holding: boolean): void {
    if (holding && this.stage !== 'fight') return;
    if (holding === this.holding) return;
    this.holding = holding;
    this.actions.onReel(holding);
  }

  /** Called every frame with the live session, or null when the line is in. */
  update(session: FishingSession | null): void {
    const stage = session?.stage ?? null;
    if (stage !== this.stage) {
      this.stage = stage;
      if (stage !== 'fight') this.holding = false;
    }
    if (!session) {
      if (this.signature !== '') { this.signature = ''; this.root.style.display = 'none'; }
      return;
    }
    const pull = session.stage === 'fight' ? fishPull(session) : null;
    const signature = `${session.stage}|${session.tensionBps}|${session.progressBps}|${pull?.spiking}|${pull?.telegraph}|${session.reeling}`;
    if (signature === this.signature) return;
    this.signature = signature;
    this.root.style.display = 'flex';
    // Phones stack Bolt, Jump and the action button higher; sit clear above them.
    this.root.style.bottom = window.matchMedia?.('(max-width: 600px)').matches ? '250px' : '168px';
    const fighting = session.stage === 'fight';
    this.bar.style.display = fighting ? 'block' : 'none';
    this.progress.style.display = fighting ? 'block' : 'none';
    this.button.style.display = session.stage === 'waiting' ? 'none' : 'block';
    this.stop.style.display = fighting ? 'none' : 'block';
    if (session.stage === 'waiting') {
      this.title.textContent = 'Line out';
      this.status.textContent = 'Wait for a bite · hooking early spooks it';
      return;
    }
    if (session.stage === 'bite') {
      this.title.textContent = 'Bite!';
      this.status.textContent = 'Tap Hook now';
      this.button.textContent = 'Hook!';
      this.button.style.background = 'rgba(176, 112, 32, .95)';
      return;
    }
    const danger = session.tensionBps >= TENSION_DANGER_BPS;
    this.title.textContent = 'On the line';
    this.status.textContent = pull?.spiking ? 'It is running · ease off'
      : pull?.telegraph ? 'Splash! A run is coming'
        : danger ? 'Too tight · let go' : session.reeling ? 'Reeling…' : `Hold Reel · ${patternHint(session)}`;
    this.button.textContent = session.reeling ? 'Reeling' : 'Reel';
    this.button.style.background = session.reeling ? 'rgba(46, 104, 82, .95)' : 'rgba(32, 72, 58, .92)';
    const tensionPct = Math.min(100, session.tensionBps / 100);
    this.fill.style.height = `${tensionPct}%`;
    this.fill.style.background = danger ? '#f08a5d' : '#8fd18a';
    this.bar.setAttribute('aria-valuenow', String(session.tensionBps));
    this.progressFill.style.width = `${session.progressBps / 100}%`;
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.root.remove();
  }
}

function patternHint(session: FishingSession): string {
  switch (fishDefinition(session.fishId).pattern) {
    case 'gentle': return 'a gentle pull';
    case 'steady': return 'a steady pull';
    case 'darting': return 'it darts · watch for spikes';
    case 'surging': return 'it surges · release on the splash';
  }
}
