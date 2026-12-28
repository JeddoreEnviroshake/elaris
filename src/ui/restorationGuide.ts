import { RESIDENT_CHAPTERS, type ResidentId } from '../content/residentRestoration';
import { MARA_CHAPTER_STEPS, MARA_OLD_FORGE, MARA_STAGES } from '../content/restoration';
import {
  CHARTER_PLEDGE_TARGET, CIVIC_LAYS_PER_DAY, CORE_CIVIC_BUILDINGS, FIXED_DISTRICT_IDS, civicBuildingForChapter, civicBuildingsInDistrict, districtDefinition,
  protectionCivicBuilding,
  type CivicBuildingDefinition, type CivicBuildingId, type DistrictId,
} from '../content/civicBuild';
import { districtOpensWhen, hasElarisFallen, isCharterVoteOpen, isCivicRebuilt, isDistrictOpen, isElarisCoreRebuilt } from '../simulation/elarisFall';
import { PROTECTION_CHAPTERS } from '../content/elarisProtections';
import { civicBuilding } from '../content/civicBuild';
import { globeKeyOpen } from '../simulation/keeperChapter';
import {
  ELARIUM_SOURCES_TEXT, charterPledgeBlockedReason, civicDay, civicLayBlockedReason, civicLayCostAmounts, civicLaysLeftToday, civicNextAction, civicProgress,
  nearbyCharterStones, nearbyCivicBuilding, nearbyCivicWorksite, openCharters,
} from '../simulation/civicBuild';
import { stockedCostText } from './costs';
import { maraChapterStep, protectionChapterStep, residentChapterStepAt, withinRestorationTarget, companionVictoryCount, nearbyRestorationWorksite, type RestorationAction, type RestorationResult } from '../simulation/restoration';
import type { GameState } from '../simulation/state';
import type { InventoryPanel } from './inventoryPanel';
import { div, uiButton } from './controls';
import { SPITTERS_PER_ELARIUM, hollowHunt } from '../content/hollowHunts';
import { huntAdvice, huntRegions } from '../presentation/huntGuide';
import { tutorialRunning } from '../simulation/tutorial';
import { HuntTrackRow } from './huntTrackRow';
import { npcIsDead, residentAnger } from '../simulation/npcConsequences';
import { npcDefinition, type NpcId } from '../content/npcs';

export class RestorationGuide {
  private readonly panel = div({ color: '#e8f0ea', font: '14px system-ui,sans-serif', lineHeight: '1.5' });
  private signature = '';
  private message = '';
  private selected: 'town' | 'mara' | 'defences' | ResidentId = 'town';
  private lastWorksite = '';
  /** Shown wherever a stage waits on Elarium the bag does not hold. */
  private readonly elariumHunt: HuntTrackRow;
  /** A Track button was pressed; the scene says so. */
  onTrackedHunt: ((message: string) => void) | null = null;

  constructor(private readonly state: GameState, private readonly onAction: (action: RestorationAction) => RestorationResult) {
    this.elariumHunt = new HuntTrackRow(state, (message) => this.onTrackedHunt?.(message));
    this.elariumHunt.element.style.margin = '8px 0';
    this.panel.setAttribute('aria-label', 'Rebuilding Elaris');
    this.panel.tabIndex = -1;
  }

  attachToMenu(menu: InventoryPanel): void {
    menu.registerTab('restoration', 'Rebuild Elaris', this.panel, () => this.refresh());
  }

  refresh(): void {
    const state = this.state;
    const worksite = nearbyRestorationWorksite(state);
    const worksiteKey = worksite ? JSON.stringify(worksite) : '';
    // A chapter worksite opens that resident. Arriving at an unfinished civic
    // building (from nowhere in particular) opens the Town view; finishing a
    // chapter step beside one keeps the chapter on screen.
    const civicNear = nearbyCivicWorksite(state) ?? nearbyCharterStones(state);
    const civicKey = civicNear ? `civic:${civicNear.id}` : '';
    if (worksiteKey && worksiteKey !== this.lastWorksite) {
      const resident = RESIDENT_CHAPTERS.find(chapter => chapter.steps[state.restoration.residents[chapter.id].step]?.target === worksite);
      const defence = PROTECTION_CHAPTERS.some(chapter => protectionChapterStep(state, chapter.id)?.target === worksite);
      this.selected = defence ? 'defences' : resident?.id ?? 'mara';
    } else if (!worksiteKey && civicKey && this.lastWorksite === '') this.selected = 'town';
    this.lastWorksite = worksiteKey || civicKey;
    const atForge = withinRestorationTarget(state, MARA_OLD_FORGE);
    this.refreshElariumHunt();
    const signature = JSON.stringify([hasElarisFallen(state), state.restoration, state.npcConsequences, atForge, state.inventory.wood,
      state.inventory.stone, state.inventory.fiber, state.inventory['iron-ore'], !!state.pendingRespawn, this.message, this.selected, state.currentArea.key, worksiteKey,
      RESIDENT_CHAPTERS.map(chapter => { const step = chapter.steps[state.restoration.residents[chapter.id].step]; return step && withinRestorationTarget(state, step.target); }), companionVictoryCount(state),
      state.civic, state.keeper, state.inventory.cornerstone, state.inventory['iron-ingot'], civicNear?.id ?? null, civicDay(state)]);
    if (signature === this.signature) return;
    this.signature = signature;
    this.panel.replaceChildren();
    const dead = Object.keys(state.npcConsequences.deaths) as NpcId[];
    if (dead.length) {
      const memory = document.createElement('p'); memory.dataset.residentConsequences = '';
      memory.style.color = '#e5a4a0';
      memory.textContent = `Killed by you: ${dead.map(id => npcDefinition(id).name).join(', ')}. Surviving residents are ${['', 'wary', 'angry', 'furious'][residentAnger(state)]}.${residentAnger(state) >= 3 ? ' They refuse trade and training.' : ''} Deaths are permanent.${hasElarisFallen(state) ? ' The ghosts can continue their personal stories; their shops stay closed.' : ' Their ghosts and personal stories will return after Elaris falls.'}`;
      this.panel.append(memory);
    }
    if (hasElarisFallen(state)) {
      const picker = div({ display: 'flex', flexWrap: 'wrap', gap: '6px' });
      for (const [id, name] of [['town', 'Town'], ['mara', 'Mara'], ...RESIDENT_CHAPTERS.map(chapter => [chapter.id, chapter.name]), ['defences', 'Defences']] as const) {
        const button = uiButton(name!, () => { this.selected = id as 'town' | 'mara' | 'defences' | ResidentId; this.message = ''; this.signature = ''; this.refresh(); });
        button.setAttribute('aria-pressed', String(this.selected === id)); button.style.minHeight = '44px'; picker.append(button);
      }
      this.panel.append(picker);
      if (this.selected === 'town') { this.renderTown(); return; }
      if (this.selected === 'defences') { this.renderDefences(); return; }
      if (this.selected !== 'mara') { this.renderResident(this.selected); return; }
    }
    const heading = document.createElement('h2'); heading.textContent = 'A Fire for Elaris'; this.panel.append(heading);
    const ghost = npcIsDead(state, 'mara-smith');
    if (ghost && !hasElarisFallen(state)) { this.renderWaitingResident('Mara'); return; }
    const intro = document.createElement('p');
    intro.textContent = !hasElarisFallen(state)
      ? 'Elaris still stands. When its residents need a way home, their stories will appear here.'
      : ghost ? state.restoration.maraStage === 'returned'
        ? 'Mara’s forge is restored and her story is complete. She remains a ghost; smithing stays closed. Other residents can still rebuild their own districts.'
        : 'Mara’s ghost waits in her old Elaris forge. Her unfinished rebuilding story can still be played. Speak to her here instead of travelling to Cinderpost.'
      : state.restoration.maraStage === 'returned'
        ? 'Mara is home. Her restored forge and the public workbench are open again. Cinderpost Forge is now unattended. Choose another resident above to continue rebuilding. The town’s defences remain breached.'
        : 'The people of Elaris are scattered. Bring Mara home by recovering what she lost and rebuilding her forge. Your own home, creatures, and stored supplies remain yours.';
    this.panel.append(intro);
    if (!hasElarisFallen(state)) return;
    const list = document.createElement('ol');
    const stageIndex = MARA_STAGES.indexOf(state.restoration.maraStage);
    MARA_CHAPTER_STEPS.forEach((step, index) => {
      const row = document.createElement('li');
      row.textContent = `${stageIndex > index ? '✓' : '○'} ${step.title}`;
      row.style.color = stageIndex > index ? '#b8e6c5' : stageIndex === index ? '#ffe08a' : '#a9b5ac';
      list.append(row);
    });
    this.panel.append(list);
    const step = maraChapterStep(state);
    if (step) {
      const objective = document.createElement('p'); objective.textContent = step.objective; objective.setAttribute('data-restoration-objective', ''); this.panel.append(objective);
      const directions = document.createElement('p');
      directions.textContent = ghost && (step.stage === 'unmet' || step.stage === 'fittings')
        ? `Speak to Mara’s ghost inside the old Elaris forge, region 0, 0, X ${step.destination.tileX}, Y ${step.destination.tileY}.`
        : step.destination.areaKey === '-3,0'
        ? 'Cinderpost is three regions west of Elaris. Follow the world map’s quest marker to region -3, 0, then find the forge at X 79, Y 73 and talk to Mara inside.'
        : 'Return to region 0, 0. The worksite is just outside the old forge’s south doorway at X 76, Y 80. A cyan beacon marks it. Stand nearby to work.';
      this.panel.append(directions);
    }
    if (stageIndex > 0 && stageIndex < 5) {
      const keepsakes = document.createElement('p');
      keepsakes.textContent = stageIndex >= 3 ? 'Replacement fittings are secured in this journal. Defeat and a full bag cannot lose them.'
        : stageIndex >= 2 ? 'Mara’s tool roll is secured in this journal. Defeat and a full bag cannot lose it.'
          : 'Recovered quest keepsakes will stay safe in this journal.';
      this.panel.append(keepsakes);
    }
    const action = { tools: 'recover-tools', rebuild: 'repair-forge', hearth: 'light-forge' } as const;
    const stage = state.restoration.maraStage;
    if (stage === 'tools' || stage === 'rebuild' || stage === 'hearth') {
      const forgeStands = isCivicRebuilt(state, 'weaponsmith');
      const label = {
        tools: 'Recover Mara’s tool roll',
        rebuild: forgeStands ? 'The forge already stands · continue' : 'Lay a piece of the forge',
        hearth: ghost ? 'Install fittings and finish Mara’s story' : 'Install fittings and welcome Mara home',
      }[stage];
      const button = uiButton(label, () => {
        const result = this.onAction(action[stage]);
        this.message = result.message; this.refresh();
        (this.panel.querySelector('button') ?? this.panel).focus({ preventScroll: true });
      });
      button.disabled = !atForge || !!state.pendingRespawn || stage === 'rebuild' && !forgeStands && civicLayBlockedReason(state, 'weaponsmith') !== null
        || stage === 'hearth' && !forgeStands;
      button.style.minHeight = '44px'; button.style.whiteSpace = 'normal';
      this.panel.append(button);
      const supplies = document.createElement('p'); supplies.textContent = !atForge ? 'Move to the old forge doorway to work.'
        : stage === 'rebuild' ? this.civicCostLine('weaponsmith')
          : stage === 'hearth' ? forgeStands ? 'The fittings are already secured. Installing them costs no further materials.' : this.civicUnfinishedLine('weaponsmith', 'Mara')
            : 'No bag space or tools are required to recover the roll.';
      this.panel.append(supplies);
      if (stage !== 'tools' && !forgeStands) this.panel.append(this.elariumHunt.element);
    }
    const status = document.createElement('p'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    status.textContent = this.message; this.panel.append(status);
  }

  private renderResident(id: ResidentId): void {
    const chapter = RESIDENT_CHAPTERS.find(chapter => chapter.id === id)!;
    const progress = this.state.restoration.residents[id];
    const expectedStep = progress.step;
    const heading = document.createElement('h2'); heading.textContent = chapter.title; this.panel.append(heading);
    const ghost = npcIsDead(this.state, chapter.npcId);
    const list = document.createElement('ol');
    chapter.steps.forEach((step, index) => {
      const row = document.createElement('li'); row.textContent = `${progress.step > index ? '✓' : '○'} ${step.title}`;
      row.style.color = progress.step > index ? '#b8e6c5' : progress.step === index ? '#ffe08a' : '#a9b5ac'; list.append(row);
    });
    this.panel.append(list);
    const step = residentChapterStepAt(this.state, id, progress.step);
    const story = document.createElement('p'); story.textContent = step?.text ?? (ghost
      ? `${chapter.name}’s building is restored and their story is complete. They remain a ghost; their services stay closed.` : chapter.returnedText); this.panel.append(story);
    if (step) {
      const objective = document.createElement('p'); objective.textContent = step.objective; objective.setAttribute('data-restoration-objective', ''); this.panel.append(objective);
      const directions = document.createElement('p'); directions.textContent = `Region ${step.target.areaKey} · X ${step.target.tileX}, Y ${step.target.tileY}. ${step.conversation ? `Speak to ${chapter.name}${ghost ? '’s ghost in Elaris' : ' inside'}.` : 'Stand nearby and use Rebuild Elaris.'}`; this.panel.append(directions);
      if (!step.conversation) {
        const costs = Object.entries(step.cost ?? {});
        const civic = civicBuildingForChapter(id);
        const civicLay = civic && step.id === 'rebuild' && !isCivicRebuilt(this.state, civic.id);
        const civicWaiting = civic && step.id === 'return' && !isCivicRebuilt(this.state, civic.id);
        const button = uiButton(step.action, () => {
          const result = this.onAction({ resident: id, step: expectedStep }); this.message = result.message; this.refresh();
          (this.panel.querySelector('button[aria-pressed="true"]') as HTMLElement | null)?.focus({ preventScroll: true });
        });
        button.disabled = !withinRestorationTarget(this.state, step.target) || !!this.state.pendingRespawn
          || costs.some(([resource, amount]) => this.state.inventory[resource as 'wood' | 'stone' | 'fiber' | 'iron-ore'] < amount)
          || !!civicLay && civicLayBlockedReason(this.state, civic.id) !== null || !!civicWaiting;
        button.style.minHeight = '44px'; button.style.whiteSpace = 'normal'; this.panel.append(button);
        const supplies = document.createElement('p'); supplies.textContent = civicLay ? this.civicCostLine(civic.id)
          : civicWaiting ? this.civicUnfinishedLine(civic.id, chapter.name)
          : costs.length
          ? costs.map(([resource, amount]) => `${this.state.inventory[resource as 'wood' | 'stone' | 'fiber' | 'iron-ore']}/${amount} ${resource}`).join(' · ') + '. Spent only when you choose Repair.'
          : 'This action needs no materials or bag space.'; this.panel.append(supplies);
        if (civicLay || civicWaiting) this.panel.append(this.elariumHunt.element);
      }
      if (step.challenge) {
        const wins = document.createElement('p'); wins.textContent = `Companion lesson: ${companionVictoryCount(this.state) > (progress.challengeWinsAtStart ?? Infinity) ? '1/1' : '0/1'} new victory. Report to Kael when ready.`; this.panel.append(wins);
      }
      const keepsakes = document.createElement('p'); keepsakes.textContent = 'Quest records and keepsakes stay safe through defeat and full bags. Each resident can return independently. Your home, creatures, and stored supplies remain yours.'; this.panel.append(keepsakes);
    }
    const status = document.createElement('p'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite'); status.textContent = this.message; this.panel.append(status);
  }

  private refreshElariumHunt(): void {
    const state = this.state;
    const short = hasElarisFallen(state) && state.inventory.cornerstone < 1 && !tutorialRunning(state);
    const spitter = hollowHunt('spitter');
    // The sources line already names both regions, so this adds the count, and the reason when one is empty.
    const open = huntRegions(state, spitter).every(region => region.status === 'ready');
    this.elariumHunt.update(short ? spitter : null, `Spitters toward your next Elarium: ${state.hollowHunts.spitters}/${SPITTERS_PER_ELARIUM}.`
      + (open ? '' : ` ${huntAdvice(state, spitter, 'Commissions, strongboxes, temples and Kael’s daily trial pay Elarium too.')}`));
  }

  /** Carried-over-required copy for a building's next stage, or why it cannot take one now. */
  private civicCostLine(id: CivicBuildingId): string {
    const progress = civicProgress(this.state, id);
    if (!progress.nextStage) return `The ${progress.building.name} is complete.`;
    const blocked = civicLayBlockedReason(this.state, id);
    const cost = `${progress.nextStage.label}: ${stockedCostText(this.state, civicLayCostAmounts(progress.nextStage))}.`;
    return blocked && !blocked.startsWith('Needs') ? `${cost} ${blocked}` : `${cost} Spent only when you lay it.`;
  }

  private civicUnfinishedLine(id: CivicBuildingId, keeper: string): string {
    return `${keeper} comes home when every stage stands. ${civicNextAction(this.state, id)}`;
  }

  /** Every civic building at once: its stages, the next cost, and a Lay button where you stand. */
  private renderTown(): void {
    const state = this.state;
    const heading = document.createElement('h2'); heading.textContent = 'Rebuild the town'; this.panel.append(heading);
    const intro = document.createElement('p');
    intro.textContent = `Each building rises in four stages. A stage needs its material and one Elarium, then the mortar sets until after the next danger phase. `
      + `${ELARIUM_SOURCES_TEXT} `
      + `In your bag: ${state.inventory.cornerstone} Elarium. Pieces left today: ${civicLaysLeftToday(state)}/${CIVIC_LAYS_PER_DAY}.`;
    this.panel.append(intro, this.elariumHunt.element);
    this.renderCharterVote();
    const near = nearbyCivicBuilding(state);
    const list = div({ display: 'grid', gap: '8px' }); list.dataset.civicBuildings = '';
    // Elaris first, then each district in opening order: the fixed two, the
    // chartered ones in the order they filled, then the rest. A locked district shows one line.
    const order: DistrictId[] = [...FIXED_DISTRICT_IDS, ...state.civic.charterOrder, ...openCharters(state)];
    const groups: { title: string; district: DistrictId | 'defences' | 'globe-key' | null }[] = [
      { title: 'Elaris', district: null }, { title: 'Elaris defences', district: 'defences' as const }, { title: 'Globe Key', district: 'globe-key' as const }, ...order.map(id => ({ title: `${districtDefinition(id).name} · ${districtDefinition(id).craft}`, district: id })),
    ];
    for (const group of groups) {
      const header = document.createElement('h3'); header.textContent = group.title; header.style.margin = '10px 0 2px';
      list.append(header);
      if (group.district === 'defences') {
        if (!isElarisCoreRebuilt(state)) {
          const locked = document.createElement('div'); locked.dataset.civicDefencesLocked = '';
          locked.style.color = '#a9b5ac'; locked.textContent = this.defencesLockedLine(); list.append(locked);
        } else for (const chapter of PROTECTION_CHAPTERS) this.renderCivicRow(list, protectionCivicBuilding(chapter.id), near);
        continue;
      }
      // Selene's "Letters on the Pane" opens it (snow-globe-plan.md Phase 6).
      if (group.district === 'globe-key') {
        if (!globeKeyOpen(state)) {
          const locked = document.createElement('div'); locked.dataset.civicGlobeKeyLocked = '';
          locked.style.color = '#a9b5ac';
          locked.textContent = 'A brass shaft sticks up beside the arena lane. Selene at the Sylvaren Arcanum (region 2, 0) knows what it is for.';
          list.append(locked);
        } else this.renderCivicRow(list, civicBuilding('globe-key'), near);
        continue;
      }
      if (group.district && !isDistrictOpen(state, group.district)) {
        const locked = document.createElement('div'); locked.dataset.civicDistrictLocked = group.district;
        locked.style.color = '#a9b5ac'; locked.textContent = `Opens when ${districtOpensWhen(state, group.district)}. Travel to ${districtDefinition(group.district).name} to see its outlines.`;
        list.append(locked);
        continue;
      }
      for (const building of civicBuildingsInDistrict(group.district)) this.renderCivicRow(list, building, near);
    }
    this.panel.append(list);
    const status = document.createElement('p'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite'); status.textContent = this.message; this.panel.append(status);
  }

  /**
   * The charter vote (shared-elaris-plan.md, Phase 6): one row per unchartered
   * district with its pledges, and a Pledge button while the player stands
   * among the charter stones in the Elaris square.
   */
  private renderCharterVote(): void {
    const state = this.state;
    if (!isCharterVoteOpen(state)) return;
    const open = openCharters(state);
    if (open.length === 0) return;
    const section = div({ display: 'grid', gap: '8px', margin: '8px 0' }); section.dataset.charterVote = '';
    const heading = document.createElement('h3'); heading.textContent = 'Charter vote'; heading.style.margin = '6px 0 0';
    const intro = document.createElement('p'); intro.style.margin = '0';
    const at = nearbyCharterStones(state);
    intro.textContent = `Choose which district opens next. Pledge Elarium at its charter stone; the first charter to reach ${CHARTER_PLEDGE_TARGET} opens, and pledges at the others stay.`
      + (at ? '' : ' Stand among the charter stones in the Elaris square to pledge.');
    section.append(heading, intro);
    for (const id of open) {
      const district = districtDefinition(id);
      const pledged = state.civic.charterPledges[id];
      const row = div({ border: '1px solid rgba(255,255,255,.16)', borderRadius: '8px', padding: '8px 10px' });
      row.dataset.charter = id;
      const title = document.createElement('strong'); title.textContent = `${district.name} · ${pledged}/${CHARTER_PLEDGE_TARGET} pledged`;
      const craft = document.createElement('div'); craft.textContent = district.craft; craft.style.color = '#a9b5ac'; craft.style.fontSize = '13px';
      row.append(title, craft);
      if (at) {
        const button = uiButton(`Pledge 1 Elarium (${state.inventory.cornerstone} carried)`, () => {
          const result = this.onAction({ charter: id }); this.message = result.message; this.refresh();
          (this.panel.querySelector(`[data-charter-pledge="${id}"]`) as HTMLElement | null ?? this.panel.querySelector('[data-charter-vote] button') as HTMLElement | null ?? this.panel).focus({ preventScroll: true });
        });
        button.dataset.charterPledge = id;
        button.setAttribute('aria-label', `Pledge 1 Elarium to ${district.name}`);
        button.disabled = charterPledgeBlockedReason(state, id) !== null;
        button.style.minHeight = '44px'; button.style.whiteSpace = 'normal'; button.style.marginTop = '6px';
        row.append(button);
      }
      section.append(row);
    }
    this.panel.append(section);
  }

  private renderCivicRow(list: HTMLElement, building: CivicBuildingDefinition, near: CivicBuildingDefinition | null): void {
    const state = this.state;
    {
      const progress = civicProgress(state, building.id);
      const row = div({ border: '1px solid rgba(255,255,255,.16)', borderRadius: '8px', padding: '8px 10px' });
      row.dataset.civicBuilding = building.id;
      const title = document.createElement('strong');
      const keeper = building.npcId ? npcDefinition(building.npcId).name : null;
      title.textContent = keeper ? `${building.name} · ${keeper}` : building.name;
      const stages = document.createElement('div');
      stages.textContent = building.stages.map((stage, index) => `${index < progress.stagesDone ? '✓' : '○'} ${stage.label}`).join('  ');
      stages.style.color = '#a9b5ac'; stages.style.fontSize = '13px';
      const status = document.createElement('div');
      const protection = building.protection ? PROTECTION_CHAPTERS.find(chapter => chapter.id === building.protection)! : null;
      status.textContent = progress.complete
        ? protection ? `Standing · ${protection.restores}`
        : building.project ? 'Wound · the music box plays across the world'
        : !building.npcId ? 'Standing · linked to the waystone network'
          : building.district ? npcIsDead(state, building.npcId) ? `Built · ${keeper} is dead; closed` : `Built · ${keeper} is at the counter`
            : `Restored · ${npcIsDead(state, building.npcId) ? `${keeper}’s ghost keeps it` : `${keeper} is home`}`
        : progress.curesOnDay !== null ? `${progress.stagesDone}/${building.stages.length} · Mortar setting until after the next danger phase`
          : `${progress.stagesDone}/${building.stages.length} · ${this.civicCostLine(building.id)}`;
      status.style.color = progress.complete ? '#b8e6c5' : '#ffe08a';
      row.append(title, stages, status);
      if (!progress.complete && near?.id === building.id) {
        const button = uiButton(`Lay: ${progress.nextStage!.label}`, () => {
          const result = this.onAction({ civic: building.id }); this.message = result.message; this.refresh();
          (this.panel.querySelector('[data-civic-lay]') as HTMLElement | null ?? this.panel).focus({ preventScroll: true });
        });
        button.dataset.civicLay = building.id;
        button.disabled = !!state.pendingRespawn || civicLayBlockedReason(state, building.id) !== null;
        button.style.minHeight = '44px'; button.style.whiteSpace = 'normal'; button.style.marginTop = '6px';
        row.append(button);
      } else if (!progress.complete) {
        const hint = document.createElement('div'); hint.style.fontSize = '13px'; hint.style.color = '#a9b5ac';
        hint.textContent = `Stand beside the ${building.name}${building.district ? '' : ' in Elaris'} to lay a piece.`; row.append(hint);
      }
      list.append(row);
    }
  }

  private defencesLockedLine(): string {
    const standing = CORE_CIVIC_BUILDINGS.filter(building => isCivicRebuilt(this.state, building.id)).length;
    return `Opens when every resident is home: ${standing}/${CORE_CIVIC_BUILDINGS.length} Elaris buildings rebuilt. Then the walls, the Great Purifier and the Ward of Elaris can be rebuilt, each restoring one of the town’s protections.`;
  }

  /**
   * The reunion quests (elaris-protections-plan.md): one section per quest,
   * each with its steps, the current objective and an action where you stand.
   */
  private renderDefences(): void {
    const state = this.state;
    const heading = document.createElement('h2'); heading.textContent = 'Defend Elaris'; this.panel.append(heading);
    if (!isElarisCoreRebuilt(state)) {
      const locked = document.createElement('p'); locked.dataset.restorationDefencesLocked = ''; locked.textContent = this.defencesLockedLine();
      this.panel.append(locked);
      return;
    }
    const intro = document.createElement('p');
    intro.textContent = 'Every resident is home. Rebuild the town’s three protections. Each one works for everyone inside the walls as soon as its project is complete.';
    this.panel.append(intro);
    for (const chapter of PROTECTION_CHAPTERS) {
      const section = div({ border: '1px solid rgba(255,255,255,.16)', borderRadius: '8px', padding: '8px 10px', margin: '8px 0' });
      section.dataset.protectionQuest = chapter.id;
      const title = document.createElement('h3'); title.style.margin = '0 0 4px';
      title.textContent = `${chapter.title} · ${chapter.leaderName}`;
      const restores = document.createElement('div'); restores.style.color = '#a9b5ac'; restores.style.fontSize = '13px';
      const projectDone = isCivicRebuilt(state, chapter.civicId);
      restores.textContent = `${projectDone ? '✓ ' : ''}${chapter.restores}`;
      section.append(title, restores);
      const progress = state.restoration.protections[chapter.id];
      const list = document.createElement('ol'); list.style.margin = '6px 0';
      chapter.steps.forEach((step, index) => {
        const row = document.createElement('li'); row.textContent = `${progress.step > index ? '✓' : '○'} ${step.title}`;
        row.style.color = progress.step > index ? '#b8e6c5' : progress.step === index ? '#ffe08a' : '#a9b5ac'; list.append(row);
      });
      section.append(list);
      const step = protectionChapterStep(state, chapter.id);
      const story = document.createElement('p'); story.textContent = step ? step.objective : chapter.completedText;
      if (step) story.setAttribute('data-restoration-objective', '');
      section.append(story);
      if (step && !step.conversation) {
        const expected = progress.step;
        const civicLay = step.id === 'rebuild' && !projectDone;
        const waiting = step.id === 'return' && !projectDone;
        const costs = Object.entries(step.cost ?? {});
        const here = withinRestorationTarget(state, step.target);
        const button = uiButton(step.action, () => {
          const result = this.onAction({ protection: chapter.id, step: expected }); this.message = result.message; this.refresh();
          (this.panel.querySelector(`[data-protection-quest="${chapter.id}"] button`) as HTMLElement | null ?? this.panel).focus({ preventScroll: true });
        });
        button.disabled = !here || !!state.pendingRespawn || waiting
          || costs.some(([resource, amount]) => state.inventory[resource as 'wood' | 'stone' | 'fiber' | 'iron-ore'] < amount)
          || civicLay && civicLayBlockedReason(state, chapter.civicId) !== null;
        button.style.minHeight = '44px'; button.style.whiteSpace = 'normal';
        const supplies = document.createElement('p');
        supplies.textContent = !here ? `Go to ${step.target.label}: region ${step.target.areaKey}, X ${step.target.tileX}, Y ${step.target.tileY}.`
          : civicLay ? this.civicCostLine(chapter.civicId)
            : waiting ? civicNextAction(state, chapter.civicId)
              : costs.length ? `${stockedCostText(state, step.cost!)}. Spent only when you choose it.` : 'No materials needed.';
        section.append(button, supplies);
        if (here && civicLay || waiting) section.append(this.elariumHunt.element);
      } else if (step) {
        const talk = document.createElement('p'); talk.style.color = '#a9b5ac';
        talk.textContent = `Speak to ${chapter.leaderName}${npcIsDead(state, chapter.npcId) ? '’s ghost' : ''} in Elaris.`;
        section.append(talk);
      }
      this.panel.append(section);
    }
    const status = document.createElement('p'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite'); status.textContent = this.message; this.panel.append(status);
  }

  private renderWaitingResident(name: string): void {
    const message = document.createElement('p'); message.dataset.restorationWaiting = '';
    message.textContent = `${name} is gone until Elaris falls. Their ghost will appear in Elaris afterward, and their personal story can still be played.`;
    this.panel.append(message);
  }

  destroy(): void { this.panel.remove(); }
}
