import type { LocalWorld } from '../persistence/localWorlds';
import { uiButton } from './controls';
import { createUiIcon } from './icons';
import './sessionMenu.css';

/** Decorative only. CSS stops the animation while the menu is hidden. */
function globeSnow(): HTMLElement {
  const layer = document.createElement('div');
  layer.className = 'elaris-snow-layer';
  layer.setAttribute('aria-hidden', 'true');
  const scene = document.createElement('div');
  const glass = document.createElement('div');
  glass.className = 'elaris-snow-glass';
  for (let i = 0; i < 90; i++) {
    const flake = document.createElement('i');
    const depth = Math.random();
    const seconds = 19 - 9 * depth;
    flake.style.left = Math.random() * 100 + '%';
    flake.style.width = 0.18 + 0.43 * depth + 'cqw';
    flake.style.opacity = String(0.38 + depth * 0.48);
    flake.style.animationDuration = seconds + 's';
    flake.style.animationDelay = -Math.random() * seconds + 's';
    flake.style.setProperty('--drift', (Math.random() - 0.5) * 9 + 'cqw');
    glass.append(flake);
  }
  scene.append(glass);
  layer.append(scene);
  return layer;
}

export interface SessionMenuActions {
  onContinue: (world: LocalWorld) => Promise<void>;
  onCreate: (name: string) => Promise<void>;
  onRetry: () => Promise<void>;
}

/** The menu owns focus until a world has loaded successfully. */
export class SessionMenu {
  private readonly root = document.createElement('main');
  private readonly saves = document.createElement('section');
  private readonly buttons = document.createElement('div');
  private readonly list = document.createElement('div');
  private readonly message = document.createElement('p');
  private readonly form = document.createElement('form');
  private readonly name = document.createElement('input');
  private readonly newGame: HTMLButtonElement;
  private readonly retry: HTMLButtonElement;
  private busy = false;

  constructor(parent: HTMLElement, private readonly actions: SessionMenuActions) {
    this.root.className = 'elaris-session';
    this.root.style.display = 'none';
    this.root.dataset.sessionMenu = '';
    this.root.setAttribute('aria-label', 'World menu');
    const inner = document.createElement('div'); inner.className = 'elaris-session-inner';
    const brand = document.createElement('header'); brand.className = 'elaris-session-brand';
    const heading = document.createElement('h1'); heading.textContent = 'Elaris';
    const ornament = document.createElement('span');
    ornament.setAttribute('aria-hidden', 'true');
    ornament.textContent = '✦';
    brand.append(heading, ornament);
    const continueHeading = document.createElement('h2'); continueHeading.textContent = 'Continue';
    this.list.className = 'elaris-world-list';
    this.list.setAttribute('aria-label', 'Your local worlds');
    this.saves.append(continueHeading, this.list);
    const choices = document.createElement('section');
    this.buttons.className = 'elaris-session-actions';
    const setCreating = (creating: boolean) => {
      this.saves.hidden = creating || !this.list.childElementCount;
      this.buttons.hidden = creating;
      this.form.hidden = !creating;
      this.message.textContent = '';
      (creating ? this.name : this.newGame).focus();
    };
    this.newGame = uiButton('New Game', () => setCreating(true));
    this.newGame.dataset.tone='primary';
    const join = uiButton('Join Game', () => {
      this.message.setAttribute('role', 'status');
      this.message.textContent = 'Online play is not available yet. Create or continue a local world to play offline.';
    });
    this.newGame.prepend(createUiIcon('compass', 23));
    join.prepend(createUiIcon('character', 21));
    const availability = document.createElement('small');
    availability.textContent = 'Coming soon';
    join.append(availability);
    this.buttons.append(this.newGame, join);
    this.form.hidden = true; this.form.className = 'elaris-session-form';
    const label = document.createElement('label'); label.htmlFor = 'local-world-name'; label.textContent = 'World name';
    this.name.id = 'local-world-name'; this.name.name = 'worldName'; this.name.required = true; this.name.maxLength = 64;
    this.name.autocomplete = 'off'; this.name.placeholder = 'Frostmere';
    const formActions = document.createElement('div'); formActions.className = 'elaris-session-actions';
    const create = uiButton('Create world', () => {}); create.type = 'submit';
    create.dataset.tone='primary';
    const cancel = uiButton('Cancel', () => setCreating(false)); cancel.type = 'button';
    this.form.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !this.busy) setCreating(false);
    });
    formActions.append(create, cancel); this.form.append(label, this.name, formActions);
    this.form.addEventListener('submit', event => {
      event.preventDefault();
      void this.run(() => this.actions.onCreate(this.name.value));
    });
    this.message.setAttribute('role', 'status'); this.message.setAttribute('aria-live', 'polite');
    this.retry = uiButton('Try again', () => { void this.run(() => this.actions.onRetry()); });
    this.retry.hidden = true;
    choices.append(this.buttons, this.form, this.message, this.retry);
    const note = document.createElement('p'); note.className = 'elaris-session-note';
    note.textContent = 'Worlds are saved on this device and playable offline.';
    inner.append(brand, this.saves, choices, note);
    this.root.append(globeSnow(), inner);
    parent.append(this.root);
  }

  show(worlds: readonly LocalWorld[], error?: string): void {
    this.list.replaceChildren();
    for (const world of worlds) {
      const button = uiButton('', () => { void this.run(() => this.actions.onContinue(world)); });
      button.setAttribute('aria-label', `Continue ${world.name}`);
      const name = document.createElement('strong'); name.textContent = world.name;
      const detail = document.createElement('small');
      detail.textContent = `Last played ${new Date(world.lastPlayedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`;
      const art = createUiIcon('shelter', 24);
      art.classList.add('elaris-world-emblem');
      const copy = document.createElement('span');
      copy.className = 'elaris-world-copy';
      copy.append(name, detail);
      const arrow = document.createElement('span');
      arrow.textContent = '›';
      arrow.className = 'elaris-world-enter';
      arrow.setAttribute('aria-hidden', 'true');
      button.append(art, copy, arrow);
      this.list.append(button);
    }
    this.saves.hidden = !worlds.length;
    this.buttons.hidden = false;
    this.form.hidden = true; this.name.value = '';
    this.message.textContent = error ?? '';
    this.message.setAttribute('role', error ? 'alert' : 'status');
    this.retry.hidden = !error;
    this.root.style.display = 'flex';
    this.root.querySelector<HTMLButtonElement>('button')?.focus();
  }

  hide(): void { this.root.style.display = 'none'; }

  private async run(action: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true; this.root.setAttribute('aria-busy', 'true');
    for (const control of this.root.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input,button')) control.disabled = true;
    this.message.textContent = 'Loading…'; this.message.setAttribute('role', 'status');
    try { await action(); }
    catch (error) {
      this.message.setAttribute('role', 'alert');
      this.message.textContent = error instanceof Error ? error.message : String(error);
    } finally {
      this.busy = false; this.root.removeAttribute('aria-busy');
      for (const control of this.root.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input,button')) control.disabled = false;
    }
  }
}
