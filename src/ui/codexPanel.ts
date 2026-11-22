import { BAG_ITEM_LABELS, gameCreatureDefinition } from '../config/balance';
import { RESOURCE_FIELD_NOTES } from '../content/codex';
import { SELL_PRICES, TEMPER_COSTS } from '../content/economy';
import { FACILITY_LEVEL_COSTS } from '../content/facilityLevels';
import type { GameState } from '../simulation/state';
import { BLUEPRINTS } from './blueprintCatalog';
import { div, uiButton } from './controls';
import { FISH_DEFINITIONS, FISH_IDS, isFishId } from '../content/fish';
import { formatFishSize } from '../simulation/fishing';
import { bramFishPrice } from '../simulation/economy';
import type { InventoryPanel } from './inventoryPanel';

/** A quiet, searchable field guide. Reading it never grants items or knowledge. */
export class CodexPanel {
  private readonly panel = div({});
  private readonly list = div({});
  private readonly summary = div({});
  private readonly search = document.createElement('input');
  private filter: 'resources' | 'creatures' | 'fish' = 'resources';
  private signature = '';
  private readonly filters: HTMLButtonElement[] = [];

  constructor(private readonly state: GameState) {
    this.panel.setAttribute('aria-label', 'Discovery Codex');
    const title = document.createElement('h2'); title.textContent = 'Field Codex';
    const intro = document.createElement('p');
    intro.textContent = 'A record of the resources and creatures you have found. Explore nearby, gather supplies and meet creatures to add entries.';
    this.search.type = 'search'; this.search.placeholder = 'Search discoveries';
    this.search.setAttribute('aria-label', 'Search Codex');
    this.search.addEventListener('input', () => this.refresh());
    const toolbar = div({ display: 'flex', flexWrap: 'wrap', gap: '8px', margin: '14px 0' });
    for (const filter of ['resources', 'creatures', 'fish'] as const) {
      const button = uiButton(filter === 'resources' ? 'Resources' : filter === 'creatures' ? 'Creatures' : 'Fish', () => { this.filter = filter; this.refresh(); });
      button.dataset.codexFilter = filter; this.filters.push(button); toolbar.append(button);
    }
    toolbar.append(this.search);
    this.list.className = 'elaris-codex-list';
    this.summary.setAttribute('role', 'status');
    this.panel.append(title, intro, toolbar, this.summary, this.list);
  }
  attachToMenu(menu: InventoryPanel): void { menu.registerTab('codex', 'Codex', this.panel, () => this.refresh()); }
  refresh(): void {
    const query = this.search.value.trim().toLowerCase();
    const signature = JSON.stringify([this.state.codex, this.filter, query, this.state.gameBalance.creatures, this.state.fishing.journal]);
    if (signature === this.signature) return;
    this.signature = signature;
    for (const button of this.filters) button.setAttribute('aria-pressed', String(button.dataset.codexFilter === this.filter));
    this.summary.textContent = `${this.state.codex.resources.length} resource${this.state.codex.resources.length === 1 ? '' : 's'} and ${this.state.codex.creatures.length} creature${this.state.codex.creatures.length === 1 ? '' : 's'} discovered`;
    this.list.replaceChildren();
    if (this.filter === 'fish') {
      // Every species is listed: unknown ones as a silhouette with a hint, so
      // the journal says where to go next without giving the fish away.
      const caught = FISH_IDS.filter((id) => (this.state.fishing.journal[id]?.caught ?? 0) > 0).length;
      this.summary.textContent = `${caught} of ${FISH_IDS.length} fish caught`;
      for (const id of FISH_IDS) {
        const fish = FISH_DEFINITIONS[id];
        const entry = this.state.fishing.journal[id];
        if (entry && entry.caught > 0) {
          this.addCard(id, fish.label, [
            `Caught ${entry.caught} · best ${formatFishSize(entry.bestMm)} (up to ${formatFishSize(fish.maxMm)})`,
            fish.hint,
            `Sells for ${SELL_PRICES[id]} coins at Tavi's market, ${bramFishPrice(id)} at Bram's tavern.`,
          ], query);
        } else {
          this.addCard(id, '???', [fish.hint, 'Not caught yet.'], query, true);
        }
      }
    } else if (this.filter === 'resources') {
      for (const id of this.state.codex.resources.filter((resource) => !isFishId(resource))) {
        const label = BAG_ITEM_LABELS[id], notes = RESOURCE_FIELD_NOTES[id];
        const recipes = BLUEPRINTS.filter(entry => (entry.cost[id] ?? 0) > 0).map(entry => entry.displayName);
        const food = this.state.codex.creatures.map(species => gameCreatureDefinition(this.state, species)).filter(def => def.tame.favourite === id).map(def => def.displayName);
        const details = [notes, recipes.length ? `Recipe uses: ${recipes.slice(0,6).join(', ')}${recipes.length > 6 ? ` and ${recipes.length-6} other recipes` : ''}.` : '',
          TEMPER_COSTS.some(cost => (cost[id] ?? 0) > 0) ? 'Used for tempering equipment at a Workbench.' : '',
          Object.values(FACILITY_LEVEL_COSTS).some(costs => costs.some(cost => (cost[id] ?? 0) > 0)) ? 'Used for facility upgrades.' : '',
          food.length ? `Favourite food of: ${food.join(', ')}.` : '',
          SELL_PRICES[id] > 0 ? `Market sale value: ${SELL_PRICES[id]} gold each.` : ''].filter(Boolean);
        this.addCard(id, label, details, query);
      }
    } else {
      for (const id of this.state.codex.creatures) {
        const def = gameCreatureDefinition(this.state, id);
        this.addCard(id, def.displayName, [`${def.temperament[0]!.toUpperCase()+def.temperament.slice(1)} · ${def.habitat}`,
          `Favourite food: ${BAG_ITEM_LABELS[def.tame.favourite]}.${def.tame.favourite === 'berry' ? ' Offer berries for the favourite-food bonus.' : ' Berries can provide a smaller food bonus.'}`,
          'Offer food, weaken the creature if needed, then throw a Taming Snare. A Reinforced Snare improves your chance.',
          `As a follower: ${def.followRole}.`], query);
      }
    }
    if (!this.list.childElementCount) {
      const empty = document.createElement('p');
      empty.textContent = query ? 'No discoveries match your search.' : `No ${this.filter} recorded yet. Keep exploring; discoveries stay here even after you leave or spend an item.`;
      this.list.append(empty);
    }
  }
  private addCard(id: string, title: string, details: string[], query: string, unknown = false): void {
    if (query && ![title, ...details].join(' ').toLowerCase().includes(query)) return;
    const card = document.createElement('article'); card.dataset.codexEntry = id;
    if (unknown) { card.dataset.codexUnknown = ''; card.style.opacity = '0.62'; }
    const heading = document.createElement('h3'); heading.textContent = title; card.append(heading);
    for (const detail of details) { const text = document.createElement('p'); text.textContent = detail; card.append(text); }
    this.list.append(card);
  }
  destroy(): void { this.panel.remove(); }
}
