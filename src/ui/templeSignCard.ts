import type { TempleSignRead } from '../simulation/temples';
import { uiButton } from './controls';
import { setKeyHint } from './inputModality';

/**
 * A temple sign, read on demand (temple-signs-plan.md). The only temple text
 * the player sees, and only because they walked up and asked for it.
 *
 * Not modal: the player keeps moving, and the card closes when they walk away
 * (WorldScene checks the distance), tap Close or press G. "Read closer" reveals the next
 * hint line, from landmark to ability to solution. Nothing animates.
 */
export class TempleSignCard {
  private readonly root: HTMLDivElement;
  private readonly title: HTMLElement;
  private readonly lines: HTMLElement;
  private readonly closer: HTMLButtonElement;
  private shown: { read: TempleSignRead; level: number } | null = null;

  constructor(parent: HTMLElement, private readonly onCloser: (read: TempleSignRead) => void) {
    this.root = document.createElement('div');
    this.root.dataset.templeSign = '';
    this.root.classList.add('elaris-panel');
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Temple sign');
    Object.assign(this.root.style, {
      position: 'absolute', left: '50%', bottom: '128px', transform: 'translateX(-50%)', zIndex: '30',
      width: 'min(420px, calc(100% - 32px))', boxSizing: 'border-box', padding: '14px 16px', borderRadius: '10px',
      background: 'rgba(30, 32, 26, .95)', border: '1px solid rgba(182, 149, 80, .75)', color: '#efe6cf',
      font: '15px/1.45 Georgia, "Times New Roman", serif', display: 'none', pointerEvents: 'auto',
    } satisfies Partial<CSSStyleDeclaration>);
    this.root.addEventListener('pointerdown', event => event.stopPropagation());
    this.title = document.createElement('strong');
    Object.assign(this.title.style, { display: 'block', marginBottom: '6px', color: '#e9d5a0', font: '600 13px/1.3 system-ui, sans-serif', letterSpacing: '.04em', textTransform: 'uppercase' });
    this.lines = document.createElement('div');
    const buttons = document.createElement('div');
    Object.assign(buttons.style, { display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '10px' });
    this.closer = uiButton('Read closer', () => { if (this.shown) this.onCloser(this.shown.read); });
    this.closer.dataset.templeSignCloser = '';
    const close = uiButton('Close', () => this.close());
    close.style.background = '#3c4237';
    setKeyHint(close, 'G');
    buttons.append(this.closer, close);
    this.root.append(this.title, this.lines, buttons);
    parent.appendChild(this.root);
  }

  get openSign(): TempleSignRead | null { return this.shown?.read ?? null; }

  show(read: TempleSignRead, level: number): void {
    this.shown = { read, level };
    // Phones: sit above the joystick and action buttons, never over them.
    const phone = window.matchMedia?.('(max-width: 600px)').matches;
    Object.assign(this.root.style, phone
      ? { bottom: '300px', maxHeight: 'calc(100% - 420px)', overflowY: 'auto' }
      : { bottom: '128px', maxHeight: '', overflowY: '' });
    this.title.textContent = read.chamber;
    this.lines.replaceChildren(...read.sign.lines.slice(0, Math.max(1, level)).map((line, index) => {
      const p = document.createElement('p');
      p.textContent = line;
      Object.assign(p.style, { margin: index ? '8px 0 0' : '0', opacity: index === level - 1 || level <= 1 ? '1' : '.78' });
      return p;
    }));
    this.closer.style.display = level < read.sign.lines.length ? '' : 'none';
    this.root.style.display = 'block';
  }

  /** False when no sign was open, so the G key can fall through to its other jobs. */
  close(): boolean {
    if (!this.shown) return false;
    this.shown = null;
    this.root.style.display = 'none';
    return true;
  }

  destroy(): void { this.root.remove(); }
}
