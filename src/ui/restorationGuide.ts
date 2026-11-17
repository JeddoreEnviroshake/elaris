import { MARA_CHAPTER_STEPS, MARA_OLD_FORGE, MARA_REBUILD_STONE, MARA_REBUILD_WOOD, MARA_STAGES } from '../content/restoration';
import { hasElarisFallen } from '../simulation/elarisFall';
import { maraChapterStep, withinRestorationTarget, type MaraAction, type RestorationResult } from '../simulation/restoration';
import type { GameState } from '../simulation/state';
import type { InventoryPanel } from './inventoryPanel';
import { div, uiButton } from './controls';

export class RestorationGuide {
  private readonly panel = div({ color: '#e8f0ea', font: '14px system-ui,sans-serif', lineHeight: '1.5' });
  private signature = '';
  private message = '';

  constructor(private readonly state: GameState, private readonly onAction: (action: MaraAction) => RestorationResult) {
    this.panel.setAttribute('aria-label', 'Rebuilding Elaris with Mara');
    this.panel.tabIndex = -1;
  }

  attachToMenu(menu: InventoryPanel): void {
    menu.registerTab('restoration', 'Rebuild Elaris', this.panel, () => this.refresh());
  }

  refresh(): void {
    const state = this.state;
    const atForge = withinRestorationTarget(state, MARA_OLD_FORGE);
    const signature = JSON.stringify([hasElarisFallen(state), state.restoration, atForge, state.inventory.wood,
      state.inventory.stone, state.inventory['iron-ore'], !!state.pendingRespawn, this.message]);
    if (signature === this.signature) return;
    this.signature = signature;
    this.panel.replaceChildren();
    const heading = document.createElement('h2'); heading.textContent = 'A Fire for Elaris'; this.panel.append(heading);
    const intro = document.createElement('p');
    intro.textContent = !hasElarisFallen(state)
      ? 'Elaris still stands. When its residents need a way home, their stories will appear here.'
      : state.restoration.maraStage === 'returned'
        ? 'Mara is home. Her restored forge and the public workbench are open again. Cinderpost Forge is now unattended. The other districts remain in ruins; restoring one hearth has not repaired the town’s defences.'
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
      directions.textContent = step.destination.areaKey === '-3,0'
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
        hearth: 'Install fittings and welcome Mara home',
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
          : stage === 'hearth' ? 'The fittings were paid for at Cinderpost. Welcoming Mara home costs no further materials.' : 'No bag space or tools are required to recover the roll.';
      this.panel.append(supplies);
    }
    const status = document.createElement('p'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    status.textContent = this.message; this.panel.append(status);
  }

  destroy(): void { this.panel.remove(); }
}
