import { questChallenge } from '../content/questChallenges';
import { questChallengeFailureText, type QuestChallengeView } from '../simulation/questChallenges';
import type { GameState } from '../simulation/state';
import { uiButton } from './controls';

export interface QuestChallengeCardActions {
  begin(id: string): void;
  retry(): void;
  dismiss(): void;
}

/**
 * Timed quest challenges on screen: the countdown under the compass while one
 * runs, and one card for the intro (Begin / Not yet) and for the result (a win,
 * or what went wrong with Retry from the start).
 *
 * Comfort rule: nothing animates. The timer number changes once a second and
 * turns red for the last ten; that is all.
 */
export class QuestChallengePanel {
  private readonly timer: HTMLDivElement;
  private readonly timerClock: HTMLElement;
  private readonly timerGoal: HTMLElement;
  private readonly timerProgress: HTMLElement;
  private readonly overlay: HTMLDivElement;
  private readonly card: HTMLDivElement;
  private timerSignature = '';
  /** What the card is showing: an intro for a challenge id, or a result. */
  private shown: { kind: 'intro' | 'result'; id: string } | null = null;

  constructor(parent: HTMLElement, private readonly state: GameState, private readonly actions: QuestChallengeCardActions) {
    this.timer = document.createElement('div');
    this.timer.dataset.questChallengeTimer = '';
    this.timer.setAttribute('role', 'timer');
    this.timer.setAttribute('aria-live', 'off');
    Object.assign(this.timer.style, {
      display: 'none', alignSelf: 'center', boxSizing: 'border-box', maxWidth: '100%',
      padding: '6px 14px', borderRadius: '9px', textAlign: 'center', pointerEvents: 'none',
      background: 'rgba(14,27,21,0.84)', border: '1px solid rgba(255,210,63,0.6)', color: '#f1e6c8',
      font: '12px/1.3 system-ui, sans-serif',
    } satisfies Partial<CSSStyleDeclaration>);
    this.timerClock = document.createElement('strong');
    Object.assign(this.timerClock.style, { display: 'block', font: '800 22px/1.1 system-ui, sans-serif', color: '#ffe08a', fontVariantNumeric: 'tabular-nums' });
    this.timerGoal = document.createElement('span');
    Object.assign(this.timerGoal.style, { display: 'block', fontWeight: '600' });
    this.timerProgress = document.createElement('small');
    Object.assign(this.timerProgress.style, { display: 'block', color: '#bfe0c2' });
    this.timer.append(this.timerClock, this.timerGoal, this.timerProgress);
    parent.appendChild(this.timer);

    this.overlay = document.createElement('div');
    this.overlay.dataset.questChallengeCard = '';
    Object.assign(this.overlay.style, {
      position: 'absolute', inset: '0', display: 'none', alignItems: 'center', justifyContent: 'center',
      zIndex: '40', background: 'rgba(6,12,9,0.45)', pointerEvents: 'auto', padding: '16px', boxSizing: 'border-box',
    } satisfies Partial<CSSStyleDeclaration>);
    this.card = document.createElement('div');
    this.card.classList.add('elaris-panel');
    this.card.setAttribute('role', 'dialog');
    this.card.setAttribute('aria-modal', 'true');
    Object.assign(this.card.style, {
      width: 'min(420px, 100%)', maxHeight: '100%', overflowY: 'auto', boxSizing: 'border-box', padding: '18px 20px',
      borderRadius: '12px', background: 'rgba(18,36,28,0.97)', border: '1px solid rgba(255,210,63,0.6)',
      color: '#e8f0ea', font: '14px/1.45 system-ui, sans-serif',
    } satisfies Partial<CSSStyleDeclaration>);
    this.overlay.appendChild(this.card);
    this.overlay.addEventListener('pointerdown', (event) => event.stopPropagation());
  }

  /** The timer joins the navigation column, under the compass and the event banner. */
  attachToHud(host: HTMLElement): void { host.appendChild(this.timer); }

  /** The card lives above the whole HUD, not inside the navigation column. */
  mountCard(host: HTMLElement): void { host.appendChild(this.overlay); }

  get cardOpen(): boolean { return this.shown !== null; }

  /** Called every frame; does DOM work only when the second or the text changes. */
  update(view: QuestChallengeView | null): void {
    const signature = view ? `${view.secondsLeft}|${view.progressText}|${view.goalText}` : '';
    if (signature !== this.timerSignature) {
      this.timerSignature = signature;
      this.timer.style.display = view ? 'block' : 'none';
      if (view) {
        const minutes = Math.floor(view.secondsLeft / 60);
        this.timerClock.textContent = `${minutes}:${String(view.secondsLeft % 60).padStart(2, '0')}`;
        this.timerClock.style.color = view.urgent ? '#ff8a7a' : '#ffe08a';
        this.timerGoal.textContent = view.goalText;
        this.timerProgress.textContent = view.progressText;
        this.timer.setAttribute('aria-label', `${view.title}: ${view.secondsLeft} seconds left, ${view.progressText}`);
      }
    }
    // A finished run shows its result once, unless the player is reading an intro.
    const result = this.state.questChallenges.lastResult;
    if (result && !result.seen && this.shown?.kind !== 'intro'
      && !(this.shown?.kind === 'result' && this.shown.id === result.id)) this.showResult();
    if (this.shown?.kind === 'result' && (!result || result.seen)) this.close();
  }

  showIntro(id: string, rewardText: string | null): void {
    const challenge = questChallenge(id);
    if (!challenge) return;
    this.shown = { kind: 'intro', id };
    this.card.textContent = '';
    this.card.append(
      this.eyebrow('Challenge'),
      this.heading(challenge.title),
      this.paragraph(challenge.intro),
      this.facts([
        ['Goal', challenge.goalText],
        ['Time', `${challenge.seconds} seconds`],
        ...(challenge.goal.kind === 'defeat' && challenge.goal.using ? [['Needs', `Only ${challenge.goal.using.label}`] as [string, string]] : []),
        ...(rewardText ? [['Reward', rewardText] as [string, string]] : []),
      ]),
      this.paragraph('If it goes wrong, nothing is lost: you can try again from here.', true),
      this.buttons([
        ['Begin', () => { this.close(); this.actions.begin(id); }, true],
        ['Not yet', () => this.close(), false],
      ]),
    );
    this.open();
  }

  private showResult(): void {
    const result = this.state.questChallenges.lastResult;
    const challenge = result ? questChallenge(result.id) : null;
    if (!result || !challenge) return;
    this.shown = { kind: 'result', id: result.id };
    this.card.textContent = '';
    if (result.outcome === 'won') {
      this.card.append(
        this.eyebrow('Challenge complete'),
        this.heading(challenge.title),
        this.paragraph(challenge.winText),
        this.paragraph('Collect your reward from the quest banner.', true),
        this.buttons([['Continue', () => this.actions.dismiss(), true]]),
      );
    } else {
      const sameRegion = this.state.currentArea.key === challenge.start.areaKey;
      this.card.append(
        this.eyebrow('Challenge failed'),
        this.heading(challenge.title),
        this.paragraph(questChallengeFailureText(result.failure, result.id)),
        this.paragraph(sameRegion
          ? 'Nothing is lost. Go back to the start and try again whenever you are ready.'
          : `Nothing is lost. Go back to ${challenge.start.label} (region ${challenge.start.areaKey}, X ${challenge.start.tileX}, Y ${challenge.start.tileY}) to try again.`, true),
        this.buttons(sameRegion
          ? [['Retry from the start', () => this.actions.retry(), true], ['Later', () => this.actions.dismiss(), false]]
          : [['OK', () => this.actions.dismiss(), true]]),
      );
    }
    this.open();
  }

  private open(): void {
    this.overlay.style.display = 'flex';
    (this.card.querySelector('button') as HTMLButtonElement | null)?.focus();
  }

  close(): void {
    this.shown = null;
    this.overlay.style.display = 'none';
  }

  private eyebrow(text: string): HTMLElement {
    const element = document.createElement('div');
    element.textContent = text;
    Object.assign(element.style, { color: '#ffd23f', font: '800 11px system-ui, sans-serif', letterSpacing: '0.08em', textTransform: 'uppercase' });
    return element;
  }

  private heading(text: string): HTMLElement {
    const element = document.createElement('h2');
    element.textContent = text;
    Object.assign(element.style, { margin: '4px 0 10px', color: '#f0d69c', font: '700 20px system-ui, sans-serif' });
    return element;
  }

  private paragraph(text: string, quiet = false): HTMLElement {
    const element = document.createElement('p');
    element.textContent = text;
    Object.assign(element.style, { margin: '0 0 10px', opacity: quiet ? '0.75' : '1', fontSize: quiet ? '13px' : '14px' });
    return element;
  }

  private facts(rows: readonly [string, string][]): HTMLElement {
    const list = document.createElement('dl');
    Object.assign(list.style, { display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '3px 12px', margin: '0 0 12px' });
    for (const [term, value] of rows) {
      const dt = document.createElement('dt');
      dt.textContent = term;
      Object.assign(dt.style, { color: '#b8e6c5', fontWeight: '700' });
      const dd = document.createElement('dd');
      dd.textContent = value;
      dd.style.margin = '0';
      if (term === 'Reward') dd.style.color = '#ffe08a';
      list.append(dt, dd);
    }
    return list;
  }

  private buttons(entries: readonly [string, () => void, boolean][]): HTMLElement {
    const row = document.createElement('div');
    Object.assign(row.style, { display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '6px' });
    for (const [label, onClick, primary] of entries) {
      const button = uiButton(label, onClick);
      button.dataset.questChallengeAction = label;
      // The theme styles .elaris-button with !important, so the gold primary needs it too.
      if (primary) for (const [property, value] of [['background', 'linear-gradient(#ffe88a, #e0b232)'], ['color', '#2a1f06'],
        ['font-weight', '800'], ['border', '1px solid rgba(255,210,63,0.75)']] as const) button.style.setProperty(property, value, 'important');
      button.style.flex = '1';
      row.appendChild(button);
    }
    return row;
  }

  destroy(): void {
    this.timer.remove();
    this.overlay.remove();
  }
}
