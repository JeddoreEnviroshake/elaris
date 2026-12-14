import { activeQuest, pendingQuestRewards, questViews, openingQuestViews, type QuestView } from '../simulation/progression';
import type { GameState } from '../simulation/state';
import { pinQuest, pinnedQuestId } from './questPin';
import { uiButton } from './controls';
import type { InventoryPanel } from './inventoryPanel';

type FoldId = 'later' | 'completed' | 'paused' | 'failed';

const FOLD_LABELS: Record<FoldId, string> = {
  later: 'Later steps',
  completed: 'Completed',
  paused: 'Waiting for the fall',
  failed: 'Failed',
};

/**
 * Data-driven quest log displayed inside the shared gameplay menu.
 *
 * The log reads top-down as "what can I do right now": rewards waiting to be
 * collected, then the quest the journey points at, then every other open
 * quest. Finished, paused and failed quests fold away into closed sections so
 * the list shrinks as the player progresses instead of growing.
 */
export class ProgressionGuide {
  private readonly panel: HTMLElement;
  private readonly summary: HTMLSpanElement;
  private readonly list: HTMLDivElement;
  private renderedSignature = '';
  /** Quest rewards banked but not yet collected, as of the last refresh. */
  rewardsWaiting = 0;
  /** Which folded sections the player opened; survives re-renders. */
  private readonly openFolds = new Set<FoldId>();

  constructor(
    parent: HTMLElement,
    private readonly state: GameState,
    private readonly onClaimReward: (questId: string) => boolean = () => false,
  ) {
    this.panel = document.createElement('section');
    Object.assign(this.panel.style, {
      width: '100%',
      padding: '0',
      color: '#e8f0ea',
      font: '13px system-ui, sans-serif',
      pointerEvents: 'auto',
    } satisfies Partial<CSSStyleDeclaration>);
    this.panel.setAttribute('aria-label', 'Quest log');

    const header = document.createElement('div');
    Object.assign(header.style, {
      display: 'flex', flexWrap: 'wrap', width: '100%', minHeight: '36px', alignItems: 'center', gap: '4px 10px',
      justifyContent: 'space-between', font: '600 13px system-ui, sans-serif',
    } satisfies Partial<CSSStyleDeclaration>);
    const hint = document.createElement('span');
    hint.textContent = 'Pin a quest to show it beside the map';
    hint.style.opacity = '0.72';
    this.summary = document.createElement('span');
    this.summary.dataset.questSummary = '';
    header.append(hint, this.summary);

    this.list = document.createElement('div');
    Object.assign(this.list.style, { paddingBottom: '8px' } satisfies Partial<CSSStyleDeclaration>);
    this.list.id = 'quest-log';
    this.panel.append(header, this.list);
    parent.appendChild(this.panel);
    this.refresh();
  }

  attachToMenu(menu: InventoryPanel): void {
    menu.registerTab('quests', 'Quests', this.panel, () => this.refresh());
  }

  refresh(): void {
    const quests = [...openingQuestViews(this.state), ...questViews(this.state)];
    const next = activeQuest(this.state);
    const unclaimed = pendingQuestRewards(this.state);
    const unclaimedIds = new Set(unclaimed.map((quest) => quest.id));
    this.rewardsWaiting = unclaimedIds.size;
    const signature = JSON.stringify([quests, next?.id, [...unclaimedIds], pinnedQuestId()]);
    if (signature === this.renderedSignature) return;
    this.renderedSignature = signature;

    const open = quests.filter((quest) => !quest.complete && !quest.failed && !quest.paused);
    const completed = quests.filter((quest) => quest.complete && !unclaimedIds.has(quest.id));
    const paused = quests.filter((quest) => quest.paused && !quest.complete);
    const failed = quests.filter((quest) => quest.failed && !quest.complete);

    this.summary.textContent = unclaimedIds.size > 0
      ? `${unclaimedIds.size} reward${unclaimedIds.size === 1 ? '' : 's'} waiting`
      : `${completed.length} done`;
    this.summary.style.color = unclaimedIds.size > 0 ? '#ffd23f' : '';
    this.summary.style.opacity = unclaimedIds.size > 0 ? '1' : '0.78';
    this.list.textContent = '';

    // 1. Rewards waiting: the payout comes first so it is never buried.
    if (unclaimed.length > 0) {
      this.list.appendChild(this.sectionHeading('Ready to collect'));
      for (const quest of unclaimed) this.list.appendChild(this.row(quest, { claimable: true }));
    }

    // 2. The quest the journey points at, as one large card.
    const current = next && !next.complete ? next : null;
    if (current) {
      this.list.appendChild(this.sectionHeading('Up next'));
      const card = this.row(current, { featured: true });
      card.classList.add('elaris-quest-objective');
      this.list.appendChild(card);
    } else if (open.length === 0 && unclaimed.length === 0) {
      const done = document.createElement('div');
      done.className = 'elaris-quest-objective';
      done.dataset.questEmpty = '';
      done.textContent = 'Every quest you know of is done. Residents of Elaris may have more to ask.';
      Object.assign(done.style, { marginTop: '10px', padding: '12px 14px', borderRadius: '9px', color: '#b8e6c5' });
      this.list.appendChild(done);
    }

    // 3. The next step of every other questline. Later steps of each line
    // wait in a fold: a fresh world has hundreds of open steps, and listing
    // them all buries the handful the player can act on.
    const nextOfLine = new Set<QuestView['category']>(current ? [current.category] : []);
    const later: QuestView[] = [];
    let headed = false;
    for (const quest of open) {
      if (quest.id === current?.id) continue;
      if (nextOfLine.has(quest.category)) { later.push(quest); continue; }
      nextOfLine.add(quest.category);
      if (!headed) { this.list.appendChild(this.sectionHeading('Other questlines')); headed = true; }
      this.list.appendChild(this.row(quest, { line: quest.categoryLabel }));
    }

    // 4. Everything else folds away, closed unless the player opened it.
    this.appendFold('later', later);
    this.appendFold('paused', paused);
    this.appendFold('failed', failed);
    this.appendFold('completed', completed);
  }

  private sectionHeading(text: string): HTMLHeadingElement {
    const heading = document.createElement('h3');
    heading.textContent = text;
    Object.assign(heading.style, {
      margin: '18px 2px 4px', color: '#b8e6c5', font: '700 13px system-ui, sans-serif',
      letterSpacing: '0.02em',
    } satisfies Partial<CSSStyleDeclaration>);
    return heading;
  }

  private appendFold(id: FoldId, quests: readonly QuestView[]): void {
    if (quests.length === 0) return;
    const fold = document.createElement('details');
    fold.className = 'elaris-quest-fold';
    fold.dataset.questFold = id;
    fold.open = this.openFolds.has(id);
    fold.addEventListener('toggle', () => {
      if (fold.open) this.openFolds.add(id);
      else this.openFolds.delete(id);
    });
    const summary = document.createElement('summary');
    summary.textContent = `${FOLD_LABELS[id]} (${quests.length})`;
    fold.appendChild(summary);
    for (const quest of quests) fold.appendChild(this.row(quest, {}));
    this.list.appendChild(fold);
  }

  private row(quest: QuestView, options: { claimable?: boolean; featured?: boolean; line?: string }): HTMLDivElement {
    // Only rewards the sim has actually banked can be collected, so the
    // button never appears for a predicate that reconciliation has not seen.
    const claimable = options.claimable === true;
    const featured = options.featured === true;
    const row = document.createElement('div');
    row.classList.add('elaris-quest-row');
    row.dataset.current = String(featured);
    row.dataset.complete = String(quest.complete);
    row.dataset.questId = quest.id;
    Object.assign(row.style, {
      display: 'flex', gap: '10px', marginTop: '10px', padding: featured ? '14px' : '10px 12px',
      border: `1px solid ${claimable ? 'rgba(255,210,63,0.55)' : featured ? '#ffe08a' : 'rgba(255,255,255,0.16)'}`,
      borderRadius: '9px',
      background: claimable ? 'rgba(58,42,8,0.96)' : featured ? 'rgba(47,107,67,0.96)' : 'rgba(30,48,37,0.94)',
      color: quest.complete && !claimable ? 'rgba(232,240,234,0.58)' : '#e8f0ea', lineHeight: '1.35',
    } satisfies Partial<CSSStyleDeclaration>);
    if (claimable) row.classList.add('elaris-quest-ready');
    const mark = document.createElement('span');
    mark.textContent = claimable ? '★' : quest.complete ? '✓' : quest.failed ? '✕' : quest.paused ? '…' : featured ? '➤' : '○';
    mark.setAttribute('aria-hidden', 'true');
    Object.assign(mark.style, {
      color: claimable ? '#ffd23f' : quest.complete ? '#b8e6c5' : featured ? '#ffe08a' : 'rgba(232,240,234,0.58)',
      fontWeight: '700',
    });
    const text = document.createElement('span');
    text.style.flex = '1';
    if (options.line) {
      const line = document.createElement('div');
      line.textContent = options.line;
      Object.assign(line.style, { fontSize: '11px', letterSpacing: '0.04em', textTransform: 'uppercase', color: '#b8e6c5', opacity: '0.85' });
      text.append(line);
    }
    const title = document.createElement('strong');
    title.textContent = quest.title;
    if (quest.failed) title.style.color = '#e5a4a0';
    if (featured) title.style.fontSize = '15px';
    text.append(title);
    // A settled quest keeps only its title and what it paid: the objective
    // is history, and repeating it made the finished list read like a to-do.
    if (!quest.complete || claimable) {
      const objective = document.createElement('div');
      Object.assign(objective.style, { marginTop: '3px', fontSize: featured ? '13px' : '12px', opacity: featured ? '0.92' : '0.72' });
      objective.textContent = quest.objective;
      text.append(objective);
      if (featured && quest.locationLabel) {
        const where = document.createElement('div');
        Object.assign(where.style, { marginTop: '3px', fontSize: '12px', opacity: '0.72' });
        where.textContent = `Where: ${quest.locationLabel}`;
        text.append(where);
      }
    }
    if (quest.reward) {
      const reward = document.createElement('div');
      Object.assign(reward.style, { marginTop: '3px', fontSize: '12px', color: '#ffe08a', opacity: quest.rewardClaimed ? '0.62' : '0.9' });
      reward.textContent = quest.rewardClaimed ? `Earned: ${quest.reward}` : `Reward: ${quest.reward}`;
      text.append(reward);
    }
    row.append(mark, text);
    if (!quest.complete && !quest.failed && !quest.paused) {
      const pinned = pinnedQuestId() === quest.id;
      const pin = uiButton(pinned ? 'Unpin' : 'Pin', () => {
        pinQuest(pinned ? null : quest.id);
        this.refresh();
      });
      pin.dataset.pinQuest = quest.id;
      pin.setAttribute('aria-label', `${pinned ? 'Unpin' : 'Pin'} ${quest.title}`);
      pin.setAttribute('aria-pressed', String(pinned));
      pin.style.alignSelf = 'center';
      row.append(pin);
    }
    if (claimable) row.append(this.claimButton(quest.id, quest.reward!));
    return row;
  }

  /** The log's own payout control, for rewards the player let the banner scroll past. */
  private claimButton(questId: string, reward: string): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Collect';
    button.dataset.claimQuest = questId;
    button.setAttribute('aria-label', `Collect ${reward} for this quest`);
    Object.assign(button.style, {
      alignSelf: 'center', minHeight: '38px', padding: '8px 12px', flexShrink: '0',
      border: '1px solid rgba(255,210,63,0.75)', borderRadius: '7px',
      color: '#2a1f06', background: 'linear-gradient(#ffe88a, #e0b232)',
      font: '800 12px system-ui, sans-serif', cursor: 'pointer',
      touchAction: 'manipulation',
    } satisfies Partial<CSSStyleDeclaration>);
    button.addEventListener('click', () => {
      if (this.onClaimReward(questId)) this.refresh();
    });
    return button;
  }

  destroy(): void {
    this.panel.remove();
  }
}
