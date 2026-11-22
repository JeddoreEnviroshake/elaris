import { RESIDENT_CHAPTERS, type ResidentId } from '../content/residentRestoration';
import { MARA_CHAPTER_STEPS, MARA_OLD_FORGE, MARA_REBUILD_STONE, MARA_REBUILD_WOOD, MARA_STAGES } from '../content/restoration';
import { hasElarisFallen } from '../simulation/elarisFall';
import { maraChapterStep, residentChapterStepAt, withinRestorationTarget, companionVictoryCount, nearbyRestorationWorksite, type RestorationAction, type RestorationResult } from '../simulation/restoration';
import type { GameState } from '../simulation/state';
import type { InventoryPanel } from './inventoryPanel';
import { div, uiButton } from './controls';
import { npcIsDead, residentAnger } from '../simulation/npcConsequences';
import { npcDefinition, type NpcId } from '../content/npcs';

export class RestorationGuide {
  private readonly panel = div({ color: '#e8f0ea', font: '14px system-ui,sans-serif', lineHeight: '1.5' });
  private signature = '';
  private message = '';
  private selected: 'mara' | ResidentId = 'mara';
  private lastWorksite = '';

  constructor(private readonly state: GameState, private readonly onAction: (action: RestorationAction) => RestorationResult) {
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
    if (worksiteKey && worksiteKey !== this.lastWorksite) {
      const resident = RESIDENT_CHAPTERS.find(chapter => chapter.steps[state.restoration.residents[chapter.id].step]?.target === worksite);
      this.selected = resident?.id ?? 'mara';
    }
    this.lastWorksite = worksiteKey;
    const atForge = withinRestorationTarget(state, MARA_OLD_FORGE);
    const signature = JSON.stringify([hasElarisFallen(state), state.restoration, state.npcConsequences, atForge, state.inventory.wood,
      state.inventory.stone, state.inventory.fiber, state.inventory['iron-ore'], !!state.pendingRespawn, this.message, this.selected, state.currentArea.key, worksiteKey,
      RESIDENT_CHAPTERS.map(chapter => { const step = chapter.steps[state.restoration.residents[chapter.id].step]; return step && withinRestorationTarget(state, step.target); }), companionVictoryCount(state)]);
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
      for (const [id, name] of [['mara', 'Mara'], ...RESIDENT_CHAPTERS.map(chapter => [chapter.id, chapter.name])] as const) {
        const button = uiButton(name!, () => { this.selected = id as 'mara' | ResidentId; this.message = ''; this.signature = ''; this.refresh(); });
        button.setAttribute('aria-pressed', String(this.selected === id)); button.style.minHeight = '44px'; picker.append(button);
      }
      this.panel.append(picker);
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
      const label = {
        tools: 'Recover Mara’s tool roll',
        rebuild: 'Repair frame and hearth · 12 wood + 8 stone',
        hearth: ghost ? 'Install fittings and finish Mara’s story' : 'Install fittings and welcome Mara home',
      }[stage];
      const button = uiButton(label, () => {
        const result = this.onAction(action[stage]);
        this.message = result.message; this.refresh();
        (this.panel.querySelector('button') ?? this.panel).focus({ preventScroll: true });
      });
      button.disabled = !atForge || !!state.pendingRespawn || stage === 'rebuild' && (state.inventory.wood < MARA_REBUILD_WOOD || state.inventory.stone < MARA_REBUILD_STONE);
      button.style.minHeight = '44px'; button.style.whiteSpace = 'normal';
      this.panel.append(button);
      const supplies = document.createElement('p'); supplies.textContent = !atForge ? 'Move to the old forge doorway to work.'
        : stage === 'rebuild' ? `In your bag: ${state.inventory.wood}/12 wood · ${state.inventory.stone}/8 stone. Materials are spent only when you choose Repair.`
          : stage === 'hearth' ? 'The fittings are already secured. Installing them costs no further materials.' : 'No bag space or tools are required to recover the roll.';
      this.panel.append(supplies);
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
        const button = uiButton(step.action, () => {
          const result = this.onAction({ resident: id, step: expectedStep }); this.message = result.message; this.refresh();
          (this.panel.querySelector('button[aria-pressed="true"]') as HTMLElement | null)?.focus({ preventScroll: true });
        });
        button.disabled = !withinRestorationTarget(this.state, step.target) || !!this.state.pendingRespawn
          || costs.some(([resource, amount]) => this.state.inventory[resource as 'wood' | 'stone' | 'fiber' | 'iron-ore'] < amount);
        button.style.minHeight = '44px'; button.style.whiteSpace = 'normal'; this.panel.append(button);
        const supplies = document.createElement('p'); supplies.textContent = costs.length
          ? costs.map(([resource, amount]) => `${this.state.inventory[resource as 'wood' | 'stone' | 'fiber' | 'iron-ore']}/${amount} ${resource}`).join(' · ') + '. Spent only when you choose Repair.'
          : 'This action needs no materials or bag space.'; this.panel.append(supplies);
      }
      if (step.challenge) {
        const wins = document.createElement('p'); wins.textContent = `Companion lesson: ${companionVictoryCount(this.state) > (progress.challengeWinsAtStart ?? Infinity) ? '1/1' : '0/1'} new victory. Report to Kael when ready.`; this.panel.append(wins);
      }
      const keepsakes = document.createElement('p'); keepsakes.textContent = 'Quest records and keepsakes stay safe through defeat and full bags. Each resident can return independently. Your home, creatures, and stored supplies remain yours.'; this.panel.append(keepsakes);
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
