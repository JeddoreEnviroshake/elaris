import { RUNES, RUNE_IDS, RUNE_MAX_LEVEL, runeName, runeSummary, type RuneId } from '../content/runes';
import { magicAbility } from '../simulation/magicStatus';
import { chooseRune, knowsRune, magicBarProgress, runeBalance, runeChoices, runeLevel, runeProgress } from '../simulation/runes';
import type { GameState } from '../simulation/state';
import { div, uiButton } from './controls';
import { shownInline } from './shownInline';

type Result = { ok: boolean; message: string };
const small = (text: string): HTMLDivElement => {
  const line = div({ fontSize: '11px', opacity: '.85', lineHeight: '1.4' });
  line.textContent = text;
  return line;
};
export const runeFitsText = (id: RuneId): string => RUNES[id].fits.map(spell => magicAbility(spell).label).join(', ');

export function xpBar(label: string, progress: { into: number; needed: number } | null, color = '#8fc1ff'): HTMLDivElement {
  const track = div({ height: '6px', borderRadius: '3px', background: 'rgba(0,0,0,.4)', overflow: 'hidden' });
  track.setAttribute('role', 'progressbar');
  track.setAttribute('aria-label', label);
  track.setAttribute('aria-valuemin', '0');
  track.setAttribute('aria-valuemax', String(progress?.needed ?? 1));
  track.setAttribute('aria-valuenow', String(progress?.into ?? 1));
  track.appendChild(div({ height: '100%', borderRadius: '3px', background: progress ? color : '#ffd24a',
    width: progress ? `${Math.min(100, Math.floor(progress.into / progress.needed * 100))}%` : '100%' }));
  return track;
}

/** One rune: its level and XP once unlocked, or an Unlock button while a choice waits. */
export function runeCard(state: GameState, id: RuneId, apply: (result: Result) => void): HTMLDivElement {
  const level = runeLevel(state, id), known = knowsRune(state, id), N = runeBalance(state), progress = runeProgress(state, id);
  const card = div({ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px', borderRadius: '8px', background: 'rgba(255,255,255,.04)' });
  card.dataset.rune = id;
  card.dataset.level = String(level);
  const icon = div({ fontSize: '18px', width: '24px', textAlign: 'center', flex: '0 0 auto', opacity: known ? '1' : '.55' });
  icon.textContent = RUNES[id].icon;
  icon.setAttribute('aria-hidden', 'true');
  const text = div({ flex: '1', minWidth: '0', display: 'flex', flexDirection: 'column', gap: '3px' });
  const name = div({ fontWeight: '700' });
  name.textContent = known ? runeName(id, level) : RUNES[id].label;
  text.append(name, small(known ? runeSummary(N, id, level) : runeSummary(N, id, 1)));
  if (known) {
    text.append(xpBar(`${RUNES[id].label} XP`, progress), small(progress
      ? `${progress.into}/${progress.needed} XP · level ${level + 1}: ${runeSummary(N, id, level + 1)}` : 'Top level'));
  }
  text.append(small(`Works with ${runeFitsText(id)}`));
  card.append(icon, text);
  if (!known) {
    const button = uiButton('Unlock', () => apply(chooseRune(state, id)));
    button.dataset.runeUnlock = id;
    button.setAttribute('aria-label', `Unlock the ${RUNES[id].label} rune`);
    button.disabled = runeChoices(state) <= 0;
    if (button.disabled) button.title = 'Use your spells to fill the magic bar first';
    card.append(button);
  }
  return card;
}

/** Menu → Magic → Runes: the magic bar, the choices it has earned, and every rune's level. */
export class RunesPanel {
  private readonly root = div({ display: 'flex', flexDirection: 'column', gap: '8px', color: '#e8f0ea', font: '13px system-ui, sans-serif' });
  private readonly status = div({ fontSize: '12px', minHeight: '16px', opacity: '.85' });
  private readonly body = div({ display: 'flex', flexDirection: 'column', gap: '6px' });
  /** Rebuilt only when what it shows changes, so a tap never lands on a replaced button. */
  private signature = '';

  constructor(private readonly state: GameState, private readonly onChanged: (message: string, ok: boolean) => void) {
    this.root.dataset.runesTab = '';
    this.status.setAttribute('role', 'status');
    this.root.append(this.status, this.body);
  }

  get element(): HTMLDivElement { return this.root; }

  open(): void {
    this.status.textContent = '';
    this.signature = '';
    this.render();
  }

  destroy(): void { this.root.remove(); }

  render(): void {
    if (!shownInline(this.root)) return;
    const signature = JSON.stringify([this.state.runeBook, this.state.gameBalance.runes]);
    if (signature === this.signature) return;
    this.signature = signature;
    const choices = runeChoices(this.state), progress = magicBarProgress(this.state);
    const known = RUNE_IDS.filter(id => knowsRune(this.state, id)), locked = RUNE_IDS.filter(id => !knowsRune(this.state, id));
    const bar = div({ display: 'flex', flexDirection: 'column', gap: '4px', padding: '8px', borderRadius: '8px', background: 'rgba(143,193,255,.1)' });
    bar.dataset.magicBar = '';
    const title = div({ fontWeight: '700' });
    title.textContent = choices ? `${choices} rune${choices === 1 ? '' : 's'} to unlock · pick below` : locked.length ? 'Magic bar' : 'Every rune is unlocked';
    bar.append(title);
    if (progress) bar.append(xpBar('Magic bar', progress, '#c9a2ff'), small(`${progress.into}/${progress.needed} XP to your next rune. Every spell you use fills this bar.`));
    bar.append(small(`A rune earns its own XP from each spell it is in, up to level ${RUNE_MAX_LEVEL}. Damage and defeats give the most. Practice dummies give none. Runes never cost extra MP.`));
    const heading = (text: string) => {
      const line = div({ fontSize: '11px', letterSpacing: '.08em', textTransform: 'uppercase', opacity: '.65', marginTop: '4px' });
      line.textContent = text;
      return line;
    };
    const cards = (ids: readonly RuneId[]) => ids.map(id => runeCard(this.state, id, result => this.apply(result)));
    const yours = known.length ? [heading(`Your runes · ${known.length}/${RUNE_IDS.length}`), ...cards(known)] : [];
    const others = locked.length ? [heading(choices ? 'Choose a rune' : 'Locked'), ...cards(locked)] : [];
    this.body.replaceChildren(bar, ...(choices ? [...others, ...yours] : [...yours, ...others]));
  }

  private apply(result: Result): void {
    this.status.textContent = result.message;
    this.status.style.color = result.ok ? '#cfe9d4' : '#ff9d8a';
    this.signature = '';
    this.onChanged(result.message, result.ok);
    this.render();
  }
}
