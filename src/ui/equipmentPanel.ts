import { shownInline } from './shownInline';
import { EQUIPMENT_RECIPES, EQUIPMENT_SLOTS, EQUIPMENT_SLOT_LABELS, equipmentDefinition, formatEquipmentBonus, type EquipmentSlot, type EquipmentBonuses } from '../content/equipment';
import { equipmentBonuses, equipmentCraftCost, equipmentStats, spareEquipment, wornEquipment, type EquipmentInstance } from '../simulation/equipment';
import type { GameState } from '../simulation/state';
import { div, uiButton } from './controls';
import { canAffordCost, stockedCostText } from './costs';

export interface EquipmentPanelActions {
  onEquipEquipment?: (id: string) => void;
  onUnequipEquipment?: (slot: EquipmentSlot) => void;
  onDropEquipment?: (id: string) => void;
  onCraftEquipment?: (id: string) => void;
}
const qualityColor = { common: '#d9dfc9', uncommon: '#a9dca6', rare: '#c8b4ef' };
export class EquipmentPanel {
  readonly root = div({});
  private selectedSlot: EquipmentSlot = 'head';
  private signature = '';
  private selectedId: string | null = null;
  private balanceSeen: unknown = null;
  constructor(private readonly state: GameState, private readonly actions: EquipmentPanelActions) {
    this.root.setAttribute('aria-label', 'Equipment');
    this.refresh();
  }
  selectItem(item: EquipmentInstance): void {
    this.selectedSlot = equipmentDefinition(item.definitionId).slot;
    this.selectedId = item.instanceId;
    this.signature = '';
    this.refresh();
  }
  refresh(): void {
    // Rebuilt only while its page shows; opening the menu refreshes it again.
    if (!shownInline(this.root)) return;
    const recipeStock = EQUIPMENT_RECIPES.map(recipe => Object.keys(recipe.cost).map(resource => this.state.inventory[resource as keyof typeof recipe.cost]));
    // A published Global Values revision swaps the whole balance object, so identity is enough to notice it.
    if (this.state.gameBalance.equipment !== this.balanceSeen) { this.balanceSeen = this.state.gameBalance.equipment; this.signature = ''; }
    const signature = JSON.stringify([recipeStock, this.state.equipment, this.state.equippedEquipment, this.selectedSlot, this.selectedId, !!this.state.pendingRespawn]);
    if (signature === this.signature) return;
    this.signature = signature;
    this.root.replaceChildren();
    const title = document.createElement('h2'); title.textContent = 'Equipment'; title.style.margin = '0 0 8px';
    const hint = div({ fontSize: '12px', opacity: '0.8', lineHeight: '1.5', marginBottom: '10px' });
    hint.textContent = 'Choose a slot to compare gear. Worn pieces use these six slots; spare pieces use your Bag. Craft cloth pieces below, or find better gear in guarded caches and strongboxes.';
    const slots = div({ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' });
    slots.setAttribute('role', 'group'); slots.setAttribute('aria-label', 'Equipment slots');
    for (const slot of EQUIPMENT_SLOTS) {
      const item = wornEquipment(this.state, slot);
      const definition = item ? equipmentDefinition(item.definitionId) : null;
      const button = uiButton('', () => { this.selectedSlot = slot; this.selectedId = null; this.signature = ''; this.refresh(); });
      button.dataset.equipmentSlot = slot;
      button.setAttribute('aria-pressed', String(slot === this.selectedSlot));
      button.setAttribute('aria-label', `${EQUIPMENT_SLOT_LABELS[slot]}: ${definition?.name ?? 'Empty'}`);
      Object.assign(button.style, { minHeight: '68px', whiteSpace: 'normal', textAlign: 'left', padding: '10px', minWidth: '0', borderColor: slot === this.selectedSlot ? '#ffe08a' : '#64744d' });
      const name = div({ fontSize: '11px', opacity: '0.75' }); name.textContent = EQUIPMENT_SLOT_LABELS[slot];
      const value = div({ marginTop: '4px', fontWeight: '700', color: definition ? qualityColor[definition.quality] : '#a7b1a5' });
      value.textContent = definition?.name ?? 'Empty';
      button.append(name, value); slots.append(button);
    }
    const totals = div({ margin: '10px 0', padding: '10px', background: '#1c3023', borderRadius: '8px', lineHeight: '1.6', fontSize: '12px' });
    totals.dataset.equipmentTotals = '';
    const bonuses = equipmentBonuses(this.state);
    const lines = Object.entries(bonuses).filter(([, value]) => value !== 0).map(([key, value]) => formatEquipmentBonus(key as keyof EquipmentBonuses, value));
    totals.textContent = `Equipment bonuses: ${lines.length ? lines.join(' · ') : 'None yet'}. Permanent attributes are on the Stats tab. Physical protection reduces each physical hit; it does not protect against the Whiteout or the Shake.`;
    this.root.append(title, hint, slots, totals);
    const current = wornEquipment(this.state, this.selectedSlot);
    const heading = document.createElement('h3'); heading.textContent = `${EQUIPMENT_SLOT_LABELS[this.selectedSlot]} · Choose equipment`; heading.style.fontSize = '14px';
    this.root.append(heading);
    if (current) this.root.append(this.itemCard(current, true));
    const available = spareEquipment(this.state).filter(item => equipmentDefinition(item.definitionId).slot === this.selectedSlot);
    for (const item of available) this.root.append(this.itemCard(item, false));
    if (!available.length) {
      const empty = div({ opacity: '0.7', fontSize: '12px', padding: '8px 0' }); empty.textContent = 'No spare pieces for this slot in your Bag.'; this.root.append(empty);
    }
    this.root.append(this.craftSection());
  }
  /** Every craftable piece, one row each: what it gives, carried/required cost, Craft. */
  private craftSection(): HTMLElement {
    const section = div({ marginTop: '20px', paddingTop: '14px', borderTop: '1px solid #65754c' });
    section.dataset.equipmentCraft = '';
    section.setAttribute('role', 'group'); section.setAttribute('aria-label', 'Craft equipment');
    const heading = document.createElement('h3'); heading.textContent = 'Craft equipment'; heading.style.cssText = 'font-size:14px;margin:0 0 4px';
    const hint = div({ fontSize: '12px', opacity: '0.8', lineHeight: '1.5' });
    hint.textContent = 'Cloth pieces, woven by hand from fiber anywhere. Each one goes to your Bag; equip it from its slot above.';
    section.append(heading, hint);
    for (const recipe of EQUIPMENT_RECIPES) {
      const definition = equipmentDefinition(recipe.equipmentId);
      const row = div({ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px', marginTop: '8px', border: `1px solid ${definition.slot === this.selectedSlot ? '#ffe08a' : '#53674e'}`, borderRadius: '8px', background: '#14291c', lineHeight: '1.45' });
      row.dataset.equipmentRecipe = definition.id;
      const text = div({ flex: '1', minWidth: '0' });
      const name = document.createElement('strong'); name.textContent = definition.name; name.style.color = qualityColor[definition.quality];
      const slot = div({ fontSize: '11px', opacity: '0.75' }); slot.textContent = EQUIPMENT_SLOT_LABELS[definition.slot];
      const stats = div({ fontSize: '12px', color: '#e6dba5' });
      stats.textContent = Object.entries(equipmentStats(this.state, definition.id)).map(([key, value]) => formatEquipmentBonus(key as keyof EquipmentBonuses, value)).join(' · ');
      const cost = div({ fontSize: '12px', opacity: '0.85' }); const live = equipmentCraftCost(this.state, definition.id) ?? recipe.cost; cost.textContent = Object.keys(live).length ? stockedCostText(this.state, live) : 'Free';
      text.append(name, slot, stats, cost);
      const craft = uiButton('Craft', () => { this.actions.onCraftEquipment?.(definition.id); this.signature = ''; this.refresh(); });
      craft.setAttribute('aria-label', `Craft ${definition.name}`);
      craft.disabled = !!this.state.pendingRespawn || !this.actions.onCraftEquipment || !canAffordCost(this.state, equipmentCraftCost(this.state, definition.id) ?? recipe.cost);
      row.append(text, craft); section.append(row);
    }
    return section;
  }
  private itemCard(item: EquipmentInstance, equipped: boolean): HTMLElement {
    const definition = equipmentDefinition(item.definitionId);
    const card = div({ padding: '12px', marginTop: '8px', border: `1px solid ${this.selectedId === item.instanceId ? '#ffe08a' : '#53674e'}`, borderRadius: '8px', background: '#14291c', lineHeight: '1.5' });
    card.dataset.equipmentItem = item.instanceId;
    const name = document.createElement('strong'); name.textContent = `${definition.name}${equipped ? ' · Worn' : ''}`; name.style.color = qualityColor[definition.quality];
    const detail = div({ fontSize: '12px', opacity: '0.8' }); detail.textContent = `${definition.quality[0]!.toUpperCase()}${definition.quality.slice(1)} · ${definition.description}`;
    const stats = div({ fontSize: '12px', margin: '6px 0', color: '#e6dba5' });
    stats.textContent = Object.entries(equipmentStats(this.state, definition.id)).map(([key, value]) => formatEquipmentBonus(key as keyof EquipmentBonuses, value)).join(' · ');
    card.append(name, detail, stats);
    if (!equipped) {
      const oldItem = wornEquipment(this.state, definition.slot);
      const old = oldItem ? equipmentStats(this.state, oldItem.definitionId) : {};
      const next = equipmentStats(this.state, definition.id);
      const comparison = div({ fontSize: '12px', marginBottom: '8px' }); comparison.dataset.equipmentComparison = '';
      const keys = new Set([...Object.keys(old), ...Object.keys(next)]) as Set<keyof EquipmentBonuses>;
      comparison.textContent = `Change from ${oldItem ? equipmentDefinition(oldItem.definitionId).name : 'empty slot'}: ` + [...keys].filter(key => (next[key] ?? 0) !== (old[key] ?? 0)).map(key => formatEquipmentBonus(key, (next[key] ?? 0) - (old[key] ?? 0))).join(' · ');
      if (![...keys].some(key => (next[key] ?? 0) !== (old[key] ?? 0))) comparison.textContent += 'Same bonuses';
      card.append(comparison);
    }
    const controls = div({ display: 'flex', flexWrap: 'wrap', gap: '8px' });
    const use = uiButton(equipped ? 'Remove' : 'Equip', () => {
      if (equipped) this.actions.onUnequipEquipment?.(definition.slot); else this.actions.onEquipEquipment?.(item.instanceId);
      this.refresh();
    });
    use.setAttribute('aria-label', `${equipped ? 'Remove' : 'Equip'} ${definition.name}`);
    use.disabled = !!this.state.pendingRespawn || !(equipped ? this.actions.onUnequipEquipment : this.actions.onEquipEquipment);
    const drop = uiButton('Drop', () => { this.actions.onDropEquipment?.(item.instanceId); this.refresh(); });
    drop.setAttribute('aria-label', `Drop ${definition.name}`); drop.disabled = !!this.state.pendingRespawn || !this.actions.onDropEquipment;
    controls.append(use, drop); card.append(controls);
    return card;
  }
}
