import { pendingQuestRewards, type QuestView } from '../simulation/progression';
import type { GameState } from '../simulation/state';
import { createUiIcon } from './icons';
import { div } from './controls';
import { usingMouseAndKeyboard } from './inputModality';

/** How long the payout animation owns the banner before the next quest queues up. */
const BURST_MS = 1000;
const SPARK_COUNT = 10;
/** A mouse-and-keyboard player left the banner alone this long: fold it to a small chip. */
export const QUEST_BANNER_FOLD_MS = 6000;
/** The desktop key that collects the banner's reward (wired in WorldScene). */
export const QUEST_CLAIM_KEY = 'G';

/**
 * The reward moment for a finished quest. Completion used to be a one-line
 * toast that scrolled past while the player was still swinging an axe, so the
 * coins are now held back until the player taps this banner and watches them
 * land.
 */
export class QuestCelebration {
  private readonly strip: HTMLDivElement;
  private readonly card: HTMLButtonElement;
  private readonly eyebrow: HTMLDivElement;
  private readonly title: HTMLDivElement;
  private readonly objective: HTMLDivElement;
  private readonly rewardLine: HTMLDivElement;
  private readonly cta: HTMLDivElement;
  private readonly queueBadge: HTMLDivElement;
  private readonly sparkLayer: HTMLDivElement;
  private shown: QuestView | null = null;
  private claiming = false;
  private hidden = false;
  private burstTimer: ReturnType<typeof setTimeout> | null = null;
  private foldTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    parent: HTMLElement,
    private readonly state: GameState,
    private readonly onClaim: (questId: string) => boolean,
  ) {
    this.strip = div({
      display: 'none',
      justifyContent: 'center',
      pointerEvents: 'none',
      zIndex: '4',
    });

    this.strip.dataset.questCelebration = '';

    this.card = document.createElement('button');
    this.card.type = 'button';
    this.card.dataset.testid = 'quest-complete-banner';
    Object.assign(this.card.style, {
      position: 'relative',
      width: 'min(320px, calc(100vw - 28px))',
      padding: '9px 14px 10px',
      border: '2px solid rgba(255,210,63,0.55)',
      borderRadius: '10px',
      color: '#fff5cf',
      background: 'linear-gradient(rgba(58,42,8,0.97), rgba(20,32,22,0.97))',
      font: '600 13px system-ui, sans-serif',
      textAlign: 'center',
      lineHeight: '1.3',
      cursor: 'pointer',
      pointerEvents: 'auto',
      touchAction: 'manipulation',
      webkitTapHighlightColor: 'transparent',
    });
    // Assertive: this is the payoff, and it should not queue behind the running
    // commentary on the polite status line.
    this.strip.setAttribute('aria-live', 'assertive');
    this.strip.setAttribute('aria-atomic', 'true');

    this.eyebrow = div({
      font: '800 10px system-ui, sans-serif', letterSpacing: '0.16em',
      color: '#ffd23f', textTransform: 'uppercase',
    });
    this.title = div({ marginTop: '3px', font: '800 15px "Trebuchet MS", system-ui, sans-serif', color: '#fff8e2' });
    // The task the player just finished, so the payout names what earned it
    // rather than leaving the title to carry the whole story.
    this.objective = div({
      marginTop: '2px', font: '600 11px system-ui, sans-serif', color: '#dfe8dc', opacity: '0.85',
    });
    this.rewardLine = div({
      marginTop: '4px', font: '800 15px system-ui, sans-serif', color: '#ffe88a',
      fontVariantNumeric: 'tabular-nums',
    });
    this.cta = div({ marginTop: '5px', font: '700 11px system-ui, sans-serif', color: '#e8f0ea', opacity: '0.82' });
    this.queueBadge = div({
      position: 'absolute', top: '-9px', right: '-6px', display: 'none',
      padding: '2px 7px', borderRadius: '999px', border: '1px solid rgba(255,210,63,0.7)',
      background: '#2a1f06', color: '#ffd23f', font: '800 10px system-ui, sans-serif',
    });
    this.sparkLayer = div({
      position: 'absolute', inset: '0', overflow: 'visible', pointerEvents: 'none',
    });

    this.eyebrow.dataset.rewardKind = '';
    this.title.dataset.rewardTitle = '';
    this.cta.dataset.rewardAction = '';
    // Touch reads "Collect"; mouse and keyboard read the key, since a captured
    // mouse cannot click the card (the CSS swaps them on .elaris-kbm).
    const touchCta = document.createElement('span');
    touchCta.dataset.touchOnly = '';
    touchCta.textContent = 'Collect';
    const keyCta = document.createElement('span');
    keyCta.dataset.kbmOnly = '';
    const key = document.createElement('kbd');
    key.className = 'elaris-quest-key';
    key.textContent = QUEST_CLAIM_KEY;
    keyCta.append(key, ' Collect');
    keyCta.style.whiteSpace = 'nowrap';
    this.cta.append(touchCta, keyCta);
    this.objective.dataset.rewardDetail = '';
    this.rewardLine.dataset.rewardValue = '';
    this.sparkLayer.setAttribute('aria-hidden','true');
    const text = div({ flex: '1', minWidth: '0' });
    text.append(this.eyebrow, this.title, this.objective, this.rewardLine);
    this.card.append(createUiIcon('quest',20),text,this.cta,this.queueBadge,this.sparkLayer);
    this.card.addEventListener('click', () => this.claim());
    this.strip.appendChild(this.card);
    parent.appendChild(this.strip);
  }

  /** A modal dialog owns the display, so the banner waits its turn. */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    if (hidden) this.strip.style.display = 'none';
    else if (this.shown) this.strip.style.display = 'flex';
  }

  /** Show the oldest unclaimed reward; called after every state change. */
  sync(): void {
    if (this.claiming) return;
    const pending = pendingQuestRewards(this.state);
    const next = pending[0] ?? null;
    if (!next) {
      this.shown = null;
      this.strip.style.display = 'none';
      this.card.classList.remove('elaris-quest-banner');
      return;
    }
    if (next.id !== this.shown?.id) {
      this.shown = next;
      this.eyebrow.textContent = 'Quest complete';
      this.title.textContent = next.title;
      this.objective.textContent = next.objective;
      this.objective.style.display = next.objective ? 'block' : 'none';
      this.rewardLine.textContent = next.reward ?? 'Reward ready';
      this.card.title = [next.title,next.objective,this.rewardLine.textContent].join(' - ');
      this.card.setAttribute(
        'aria-label',
        `Quest complete: ${next.title}. ${next.objective} Collect ${next.reward ?? 'your reward'}.`,
      );
      // Restart the arrival animation for each new quest.
      this.card.classList.remove('elaris-quest-banner', 'elaris-quest-claimed', 'elaris-quest-folded');
      void this.card.offsetWidth;
      this.card.classList.add('elaris-quest-banner');
      this.scheduleFold();
    }
    this.queueBadge.textContent = `+${pending.length - 1}`;
    this.queueBadge.style.display = pending.length > 1 ? 'block' : 'none';
    this.card.disabled = false;
    if (!this.hidden) this.strip.style.display = 'flex';
  }

  /**
   * The desktop key: collect the reward on screen. False when there is none,
   * or a dialog has the banner tucked away.
   */
  claimShown(): boolean {
    if (!this.shown || this.claiming || this.hidden) return false;
    return this.claim();
  }

  /**
   * After a while a mouse-and-keyboard player gets a small chip in place of
   * the card, so it stops covering the view; the reward still waits there,
   * on G, and in the Journal. Touch keeps the full card: a tap is easy there.
   */
  private scheduleFold(): void {
    if (this.foldTimer) clearTimeout(this.foldTimer);
    const quest = this.shown;
    this.foldTimer = setTimeout(() => {
      this.foldTimer = null;
      if (this.shown !== quest || this.claiming) return;
      if (usingMouseAndKeyboard()) this.card.classList.add('elaris-quest-folded');
      else this.scheduleFold();
    }, QUEST_BANNER_FOLD_MS);
  }

  private claim(): boolean {
    const quest = this.shown;
    if (!quest || this.claiming) return false;
    this.claiming = true;
    if (!this.onClaim(quest.id)) {
      // The credit was refused (a full purse); leave the banner up to retry.
      this.claiming = false;
      return false;
    }
    if (this.foldTimer) { clearTimeout(this.foldTimer); this.foldTimer = null; }
    this.card.classList.remove('elaris-quest-folded');
    this.card.disabled = true;
    this.eyebrow.textContent = 'Collected';
    this.card.setAttribute('aria-label', `Collected ${quest.reward ?? 'reward'} for ${quest.title}`);
    this.rewardLine.textContent = quest.reward ? `+ ${quest.reward}` : 'Reward collected';
    this.rewardLine.style.font = '900 22px system-ui, sans-serif';
    this.cta.style.display = 'none';
    this.card.classList.remove('elaris-quest-banner');
    void this.card.offsetWidth;
    this.card.classList.add('elaris-quest-claimed');
    this.spark();
    if (this.burstTimer) clearTimeout(this.burstTimer);
    this.burstTimer = setTimeout(() => {
      this.burstTimer = null;
      this.claiming = false;
      this.shown = null;
      this.rewardLine.style.font = '800 15px system-ui, sans-serif';
      this.cta.style.display = 'block';
      this.card.classList.remove('elaris-quest-claimed');
      this.strip.style.display = 'none';
      this.sync();
    }, BURST_MS);
    return true;
  }

  private spark(): void {
    this.sparkLayer.textContent = '';
    for (let index = 0; index < SPARK_COUNT; index += 1) {
      const angle = (Math.PI * index) / (SPARK_COUNT - 1) + (Math.random() - 0.5) * 0.3;
      const distance = 42 + Math.random() * 34;
      const spark = div({
        position: 'absolute', left: '50%', top: '52%', font: '900 13px system-ui, sans-serif',
        color: index % 2 === 0 ? '#ffd23f' : '#fff8e2',
      });
      spark.textContent = '\u2726';
      spark.style.setProperty('--spark-x', `${Math.round(Math.cos(angle) * distance)}px`);
      spark.style.setProperty('--spark-y', `${Math.round(-Math.sin(angle) * distance)}px`);
      spark.style.animationDelay = `${index * 18}ms`;
      spark.classList.add('elaris-quest-spark');
      this.sparkLayer.appendChild(spark);
    }
    setTimeout(() => { this.sparkLayer.textContent = ''; }, BURST_MS);
  }

  destroy(): void {
    if (this.burstTimer) clearTimeout(this.burstTimer);
    if (this.foldTimer) clearTimeout(this.foldTimer);
    this.strip.remove();
  }
}
