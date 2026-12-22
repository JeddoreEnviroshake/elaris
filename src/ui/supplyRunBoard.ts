import { TICKS_PER_SECOND } from '../config/balance';
import { homesteadTabOpen } from '../content/journal';
import { supplyBand, type SupplyBandId } from '../content/supplyRuns';
import { supplyCargoText, supplyRunOffers, supplyRunWaitTicks } from '../simulation/supplyRuns';
import type { GameState } from '../simulation/state';
import { div, uiButton } from './controls';
import type { InventoryPanel } from './inventoryPanel';
import { shownInline } from './shownInline';

/** The carts to choose from, at the top of the Supply Run page once its starter quest is done. */
export class SupplyRunBoard {
  private readonly panel = div({ color: '#e8f0ea', font: '13px system-ui,sans-serif', lineHeight: '1.4' });
  private signature = '';

  constructor(private readonly state: GameState, private readonly actions: {
    onAccept: (band: SupplyBandId) => void; onAbandon: () => void;
  }) {
    this.panel.dataset.supplyBoard = '';
    this.panel.setAttribute('aria-label', 'Lost carts');
    this.panel.setAttribute('role', 'group');
  }

  attachToMenu(menu: InventoryPanel): void { menu.mountGuide('supply-run', 'Supply Run', this.panel, () => this.refresh(), 'board'); }

  refresh(): void {
    if (this.panel.isConnected && this.panel.parentElement && !shownInline(this.panel.parentElement)) return;
    const { state } = this; const { active, completed, route } = state.supplyRuns;
    const open = homesteadTabOpen(state, 'supply-run');
    const minutes = Math.ceil(supplyRunWaitTicks(state) / TICKS_PER_SECOND / 60);
    const key = JSON.stringify([open, active, completed, route, minutes]);
    if (key === this.signature) return;
    this.signature = key;
    this.panel.replaceChildren();
    if (!open) return;
    const heading = document.createElement('h3');
    heading.textContent = 'Lost carts';
    heading.style.margin = '14px 2px 4px';
    this.panel.append(heading, this.line(active
      ? 'Find the cart and open it. The cargo is yours on the spot.'
      : minutes > 0 ? `No word of new carts yet. Check again in about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`
        : 'Pick one cart to look for. Farther carts carry better cargo.'));
    if (active) {
      const band = supplyBand(active.band);
      const drop = uiButton('Give up', this.actions.onAbandon);
      drop.setAttribute('aria-label', 'Give up this supply run');
      this.panel.append(this.card(`${band.label} cart · region ${active.areaKey}, X ${active.tileX}, Y ${active.tileY}`, supplyCargoText(band), drop, 'active'));
      return;
    }
    if (minutes > 0) return;
    for (const offer of supplyRunOffers(state)) {
      const take = uiButton('Take', () => this.actions.onAccept(offer.band.id));
      take.disabled = offer.lockedFor > 0;
      take.setAttribute('aria-label', `Take the ${offer.band.label.toLowerCase()} supply run`);
      const title = offer.lockedFor > 0 ? `${offer.band.label} · opens after ${offer.lockedFor} more ${offer.lockedFor === 1 ? 'cart' : 'carts'}`
        : `${offer.band.label} · ${offer.areaName} (region ${offer.areaKey})`;
      this.panel.append(this.card(title, supplyCargoText(offer.band), take, offer.band.id));
    }
  }

  private line(text: string): HTMLElement { const p = document.createElement('p'); p.textContent = text; Object.assign(p.style, { margin: '2px', opacity: '0.8' }); return p; }

  private card(title: string, cargo: string, button: HTMLButtonElement, id: string): HTMLElement {
    const row = div({ display: 'flex', gap: '10px', alignItems: 'center', marginTop: '10px', padding: '10px 12px',
      border: '1px solid rgba(255,255,255,0.16)', borderRadius: '9px', background: 'rgba(30,48,37,0.94)' });
    row.className = 'elaris-quest-row'; row.dataset.supplyOffer = id;
    const text = div({ flex: '1', opacity: button.disabled ? '0.65' : '1' });
    const name = document.createElement('strong'); name.textContent = title;
    const detail = div({ marginTop: '3px', fontSize: '12px', color: '#ffe08a' }); detail.textContent = `Cargo: ${cargo}`;
    text.append(name, detail); row.append(text, button);
    return row;
  }

  destroy(): void { this.panel.remove(); }
}
