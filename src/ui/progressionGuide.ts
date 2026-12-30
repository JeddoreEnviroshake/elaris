import { windmillObjective } from '../simulation/windmillRepair';
import { activeQuest, pendingQuestRewards, questViews, openingQuestViews, type QuestView } from '../simulation/progression';
import { QUEST_DEFINITIONS, type QuestGuide } from '../content/quests';
import { HOMESTEAD_STARTERS, JOURNAL_TABS, homesteadTabOpen, isHomesteadTab, journalPlace, type HomesteadTab, type JournalTab } from '../content/journal';
import { SUPPLY_RUN_QUEST_ID } from '../content/supplyRuns';
import { ELARIS_LAST_SAFE_LEVEL, hasElarisFallen } from '../simulation/elarisFall';
import { openingFogGuidance } from '../simulation/openingFog';
import { activeTutorialBeat } from '../simulation/tutorial';
import type { GameState } from '../simulation/state';
import { pinQuest, pinnedQuestId } from './questPin';
import { uiButton } from './controls';
import { shownInline } from './shownInline';
import type { InventoryPanel } from './inventoryPanel';

type FoldId = 'later' | 'completed' | 'paused' | 'failed';

const FOLD_LABELS: Record<FoldId, string> = {
  later: 'Later steps',
  completed: 'Completed',
  paused: 'Waiting for the fall',
  failed: 'Failed',
};

const TAB_LABELS: Record<JournalTab, string> = {
  quests: 'Quests', shelter: 'Shelter', 'supply-run': 'Supply Run', garden: 'Garden', goals: 'Goals',
};

/** The walkthrough each homestead tab keeps below its quests (shelterGuide, supplyRunGuide, gardenGuide). */
const GUIDE_LABELS: Record<HomesteadTab, string> = {
  shelter: 'Shelter guide', 'supply-run': 'Supply cart guide', garden: 'Garden guide',
};

/** How many quests wait behind each homestead tab's starter. */
const TAB_SIZES = new Map<JournalTab, number>();
for (const quest of QUEST_DEFINITIONS) {
  if (quest.id === SUPPLY_RUN_QUEST_ID) continue;
  const { tab } = journalPlace(quest);
  TAB_SIZES.set(tab, (TAB_SIZES.get(tab) ?? 0) + 1);
}

interface JournalPage {
  tab: JournalTab;
  panel: HTMLElement;
  summary: HTMLSpanElement;
  list: HTMLDivElement;
  signature: string;
  /** The homestead tabs' walkthrough, folded away once its lesson is over. */
  guide: HTMLDetailsElement | null;
  /** Whether the lesson was running at the last refresh; the fold only moves when this changes. */
  guideRunning: boolean | null;
}

/**
 * Data-driven quest log displayed inside the shared gameplay menu: one page
 * per Journal tab that holds quests (content/journal.ts). Quests is the story
 * alone, and also always shows the quest the compass follows.
 *
 * The log reads top-down as "what can I do right now": rewards waiting to be
 * collected, then the quest the journey points at, then every other open
 * quest. Finished, paused and failed quests fold away into closed sections so
 * the list shrinks as the player progresses instead of growing.
 */
export class ProgressionGuide {
  private readonly pages = new Map<JournalTab, JournalPage>();
  private readonly waiting = new Map<JournalTab, number>();
  /** Quest rewards banked but not yet collected, as of the last refresh. */
  rewardsWaiting = 0;
  /** Which folded sections the player opened on each page; survives re-renders. */
  private readonly openFolds = new Set<`${JournalTab}:${FoldId}`>();

  constructor(
    private readonly parent: HTMLElement,
    private readonly state: GameState,
    private readonly onClaimReward: (questId: string) => boolean = () => false,
  ) {
    this.addPage('quests');
    this.refresh();
  }

  /** Rewards waiting on one Journal tab, for its count pip. */
  rewardsWaitingOn(tab: JournalTab): number { return this.waiting.get(tab) ?? 0; }

  private addPage(tab: JournalTab): JournalPage {
    const panel = document.createElement('section');
    Object.assign(panel.style, {
      width: '100%',
      padding: '0',
      color: '#e8f0ea',
      font: '13px system-ui, sans-serif',
      pointerEvents: 'auto',
    } satisfies Partial<CSSStyleDeclaration>);
    panel.setAttribute('aria-label', tab === 'quests' ? 'Quest log' : `${TAB_LABELS[tab]} quests`);

    const header = document.createElement('div');
    Object.assign(header.style, {
      display: 'flex', flexWrap: 'wrap', width: '100%', minHeight: '36px', alignItems: 'center', gap: '4px 10px',
      justifyContent: 'space-between', font: '600 13px system-ui, sans-serif',
    } satisfies Partial<CSSStyleDeclaration>);
    const hint = document.createElement('span');
    hint.textContent = 'Track a quest to point the gold compass marker at it and show it beside the map';
    hint.style.opacity = '0.72';
    const summary = document.createElement('span');
    summary.dataset.questSummary = '';
    header.append(hint, summary);

    const list = document.createElement('div');
    Object.assign(list.style, { paddingBottom: '8px' } satisfies Partial<CSSStyleDeclaration>);
    list.id = tab === 'quests' ? 'quest-log' : `quest-log-${tab}`;
    if (tab === 'supply-run') {
      const board = document.createElement('div');
      board.dataset.boardSlot = tab;
      panel.append(header, board, list);
    } else panel.append(header, list);
    const guide = isHomesteadTab(tab) ? this.guideFold(tab) : null;
    if (guide) panel.append(guide);
    this.parent.appendChild(panel);
    const page: JournalPage = { tab, panel, summary, list, signature: '', guide, guideRunning: null };
    this.pages.set(tab, page);
    return page;
  }

  private guideFold(tab: HomesteadTab): HTMLDetailsElement {
    const fold = document.createElement('details');
    fold.className = 'elaris-quest-fold';
    fold.dataset.tabGuide = tab;
    const summary = document.createElement('summary');
    summary.textContent = GUIDE_LABELS[tab];
    const slot = document.createElement('div');
    slot.dataset.guideSlot = tab;
    fold.append(summary, slot);
    return fold;
  }

  attachToMenu(menu: InventoryPanel): void {
    this.menu = menu;
    for (const tab of JOURNAL_TABS) {
      const page = this.pages.get(tab) ?? this.addPage(tab);
      menu.registerTab(tab, TAB_LABELS[tab], page.panel, () => { this.refresh(); page.panel.scrollTop = 0; });
    }
  }

  private menu: InventoryPanel | null = null;

  /** The quest's Go button: open the page where its work happens. */
  private go(guide: Extract<QuestGuide, { kind: 'page' }>): void {
    this.menu?.openTabSearching(guide.page, guide.query ?? '');
  }

  refresh(): void {
    const unclaimed = pendingQuestRewards(this.state);
    const unclaimedIds = new Set(unclaimed.map((quest) => quest.id));
    this.rewardsWaiting = unclaimedIds.size;
    this.waiting.clear();
    for (const quest of unclaimed) {
      const { tab } = journalPlace(quest);
      this.waiting.set(tab, (this.waiting.get(tab) ?? 0) + 1);
    }
    // The full log is hundreds of quests: build it only while a page shows.
    // Opening the page refreshes it again.
    for (const page of this.pages.values()) if (shownInline(page.panel)) this.refreshPage(page, unclaimed);
  }

  private refreshPage(page: JournalPage, allUnclaimed: readonly QuestView[]): void {
    const { tab } = page;
    this.refreshGuideFold(page);
    const story = tab === 'quests';
    const everything = [...openingQuestViews(this.state), ...questViews(this.state)];
    const quests = everything.filter((quest) => journalPlace(quest).tab === tab);
    const unclaimed = allUnclaimed.filter((quest) => journalPlace(quest).tab === tab);
    const unclaimedIds = new Set(unclaimed.map((quest) => quest.id));
    const active = activeQuest(this.state);
    // Quests always shows what the compass follows, whichever tab it lives on.
    const next = active && (story || journalPlace(active).tab === tab) ? active : null;
    const pinnedId = pinnedQuestId();
    const pinnedView = pinnedId ? everything.find((quest) => quest.id === pinnedId && !quest.complete && !quest.failed && !quest.paused) ?? null : null;
    const locked = isHomesteadTab(tab) && !homesteadTabOpen(this.state, tab);
    const mill = tab === 'goals' ? windmillObjective(this.state) : null;
    const repaired = !!mill && this.state.regionalProgress.windmill === 'repaired';
    const signature = JSON.stringify([quests, next, unclaimed, pinnedView, locked, this.state.player.level, hasElarisFallen(this.state), mill]);
    if (signature === page.signature) return;
    page.signature = signature;

    const open = quests.filter((quest) => !quest.complete && !quest.failed && !quest.paused);
    const completed = quests.filter((quest) => quest.complete && !unclaimedIds.has(quest.id));
    const paused = quests.filter((quest) => quest.paused && !quest.complete);
    const failed = quests.filter((quest) => quest.failed && !quest.complete);

    page.summary.textContent = unclaimedIds.size > 0
      ? `${unclaimedIds.size} reward${unclaimedIds.size === 1 ? '' : 's'} waiting`
      : `${completed.length + Number(repaired)} done`;
    page.summary.style.color = unclaimedIds.size > 0 ? '#ffd23f' : '';
    page.summary.style.opacity = unclaimedIds.size > 0 ? '1' : '0.78';
    page.list.textContent = '';

    // 1. Rewards waiting: the payout comes first so it is never buried.
    if (unclaimed.length > 0) {
      page.list.appendChild(this.sectionHeading('Ready to collect'));
      for (const quest of unclaimed) page.list.appendChild(this.row(quest, { claimable: true }));
    }

    // 2. The tracked quest — the one the gold compass marker follows — as one
    // large card: the pinned quest, or the journey's Up next when none is pinned.
    const current = next && !next.complete ? next : null;
    const pinned = pinnedView && pinnedView.id !== current?.id && (story || journalPlace(pinnedView).tab === tab) ? pinnedView : null;
    if (pinned) {
      page.list.appendChild(this.sectionHeading('Tracking'));
      const card = this.row(pinned, { featured: true, tracked: true });
      card.classList.add('elaris-quest-objective');
      page.list.appendChild(card);
    }
    if (current) {
      page.list.appendChild(this.sectionHeading('Up next'));
      // A quest pinned from another tab holds the compass even when it is not on this page.
      const tracked = !pinnedView || pinnedView.id === current.id;
      const card = this.row(current, { featured: !pinned, tracked });
      if (!pinned) card.classList.add('elaris-quest-objective');
      page.list.appendChild(card);
    } else if (!mill && !pinned && open.length === 0 && unclaimed.length === 0) {
      const done = document.createElement('div');
      done.className = 'elaris-quest-objective';
      done.dataset.questEmpty = '';
      done.textContent = story ? 'Every quest you know of is done. Residents of Elaris may have more to ask.'
        : 'Everything here is done.';
      Object.assign(done.style, { marginTop: '10px', padding: '12px 14px', borderRadius: '9px', color: '#b8e6c5' });
      page.list.appendChild(done);
    }

    if (mill) {
      page.list.appendChild(this.sectionHeading('Verdant Reach · The slipped belt' + (repaired ? ' · Complete' : '')));
      const detail = document.createElement('div');
      detail.dataset.millJob = this.state.regionalProgress.windmill!;
      detail.textContent = mill;
      page.list.appendChild(detail);
    }

    // 3. The next step of every other line. Later steps of each line wait in
    // a fold: a fresh world has hundreds of open steps, and listing them all
    // buries the handful the player can act on.
    const lineOf = (quest: QuestView): string => journalPlace(quest).line;
    const nextOfLine = new Set<string>([current, pinned].flatMap((quest) => quest ? [lineOf(quest)] : []));
    // While the tutorial teaches one thing at a time, the other stories wait.
    const teaching = story && activeTutorialBeat(this.state) !== null;
    const later: QuestView[] = [];
    let headed = false;
    for (const quest of open) {
      if (quest.id === current?.id || quest.id === pinned?.id) continue;
      const line = lineOf(quest);
      if (teaching || nextOfLine.has(line)) { later.push(quest); continue; }
      nextOfLine.add(line);
      if (!headed) {
        const heading = story ? 'Other stories' : locked ? 'Start here' : current || pinned ? 'Also open' : 'Open now';
        page.list.appendChild(this.sectionHeading(heading)); headed = true;
      }
      page.list.appendChild(this.row(quest, locked ? { featured: true } : { line }));
    }
    if (locked && isHomesteadTab(tab)) {
      const settled = quests.filter((quest) => quest.id !== HOMESTEAD_STARTERS[tab].questId).length;
      page.list.appendChild(this.note(`Finish “${HOMESTEAD_STARTERS[tab].title}” to open ${(TAB_SIZES.get(tab) ?? 1) - 1 - settled} more quests here.`, 'locked'));
    }
    if (story && !teaching && !hasElarisFallen(this.state) && !open.some((quest) => lineOf(quest) !== 'First steps')) {
      const level = ELARIS_LAST_SAFE_LEVEL + 1;
      page.list.appendChild(this.note(`The story continues at level ${level}. You are level ${this.state.player.level}/${level}.`, 'level'));
    }

    // 4. Everything else folds away, closed unless the player opened it.
    this.appendFold(page, 'later', later);
    this.appendFold(page, 'paused', paused);
    this.appendFold(page, 'failed', failed);
    this.appendFold(page, 'completed', completed);
  }

  /** Open while the tab's lesson runs, closed after it; the player's own choice holds in between. */
  private refreshGuideFold(page: JournalPage): void {
    if (!page.guide || !isHomesteadTab(page.tab)) return;
    const { onboarding } = this.state;
    // The garden walkthrough ends on the journey recap, which asks for a choice.
    const recap = page.tab === 'garden' && onboarding.status === 'complete' && onboarding.garden?.recapAcknowledged === false;
    // The shelter walkthrough ends on the Whiteout notice, which waits for Continue.
    const notice = page.tab === 'shelter' && openingFogGuidance(this.state)?.notice === true;
    const running = onboarding.status !== 'legacy'
      && (recap || notice || !onboarding.completedMilestoneIds.includes(HOMESTEAD_STARTERS[page.tab].guideUntil));
    if (running === page.guideRunning) return;
    page.guideRunning = running;
    page.guide.open = running;
  }

  private note(text: string, kind: string): HTMLDivElement {
    const note = document.createElement('div');
    note.dataset.questNote = kind;
    note.textContent = text;
    Object.assign(note.style, {
      marginTop: '10px', padding: '12px 14px', borderRadius: '9px', color: '#ffe4a6',
      border: '1px dashed rgba(255,224,138,0.45)',
    } satisfies Partial<CSSStyleDeclaration>);
    return note;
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

  private appendFold(page: JournalPage, id: FoldId, quests: readonly QuestView[]): void {
    if (quests.length === 0) return;
    const fold = document.createElement('details');
    fold.className = 'elaris-quest-fold';
    fold.dataset.questFold = id;
    const key = `${page.tab}:${id}` as const;
    fold.open = this.openFolds.has(key);
    fold.addEventListener('toggle', () => {
      if (fold.open) this.openFolds.add(key);
      else this.openFolds.delete(key);
    });
    const summary = document.createElement('summary');
    summary.textContent = `${FOLD_LABELS[id]} (${quests.length})`;
    fold.appendChild(summary);
    for (const quest of quests) fold.appendChild(this.row(quest, {}));
    page.list.appendChild(fold);
  }

  private row(quest: QuestView, options: { claimable?: boolean; featured?: boolean; tracked?: boolean; line?: string }): HTMLDivElement {
    // Only rewards the sim has actually banked can be collected, so the
    // button never appears for a predicate that reconciliation has not seen.
    const claimable = options.claimable === true;
    const featured = options.featured === true;
    const row = document.createElement('div');
    row.classList.add('elaris-quest-row');
    row.dataset.current = String(featured);
    row.dataset.tracked = String(options.tracked === true);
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
    // The same gold as the compass marker, so the card and the marker read as one thing.
    if (options.tracked) {
      const tag = document.createElement('span');
      tag.dataset.trackedTag = '';
      tag.textContent = '◆ On your compass';
      Object.assign(tag.style, {
        marginLeft: '8px', padding: '1px 7px', borderRadius: '999px', fontSize: '11px', fontWeight: '700',
        color: '#2a1f04', background: '#ffd23f', verticalAlign: 'middle', whiteSpace: 'nowrap',
      } satisfies Partial<CSSStyleDeclaration>);
      text.append(tag);
    }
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
      const pin = uiButton(pinned ? 'Untrack' : 'Track', () => {
        pinQuest(pinned ? null : quest.id);
        this.refresh();
      });
      pin.dataset.pinQuest = quest.id;
      pin.setAttribute('aria-label', `${pinned ? 'Stop tracking' : 'Track'} ${quest.title}`);
      pin.setAttribute('aria-pressed', String(pinned));
      pin.style.alignSelf = 'center';
      row.append(pin);
    }
    if (claimable) row.append(this.claimButton(quest.id, quest.reward!));
    // A quest with no place leads with a button to the page where it happens,
    // unless that is the page it is already on.
    const guide = quest.guide;
    if (guide?.kind === 'page' && !quest.complete && !(guide.page === 'supply-run' && !options.tracked && !featured)) {
      const go = uiButton(guide.label, () => this.go(guide));
      go.dataset.questGo = quest.id;
      go.setAttribute('aria-label', `${guide.label} for ${quest.title}`);
      Object.assign(go.style, { alignSelf: 'center', borderColor: '#ffd23f' } satisfies Partial<CSSStyleDeclaration>);
      row.insertBefore(go, row.querySelector('[data-pin-quest]'));
    }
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
    for (const page of this.pages.values()) page.panel.remove();
  }
}
