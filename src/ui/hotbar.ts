import { setTempleRuneIcon } from './templeIcons';
import { MAGIC_LOADOUT_SLOTS, magicAbility, magicDescription, drawnWand } from '../simulation/magicStatus';
import { SpellbookPanel } from './spellbookPanel';
import { setAttr } from './domWrites';
import type { InventoryPanel } from './inventoryPanel';
import { OLD_MODIFIERS_ENABLED, RUNES, runeName } from '../content/runes';
import { activeSlotIndex, runeChoices, slotRunes } from '../simulation/runes';
import { RunesPanel } from './runesPanel';
import { toolDefinition } from '../config/balance';
import type { GameState, ResourceId } from '../simulation/state';
import { isHotbarItem, QUICK_ITEM_IDS } from '../simulation/hotbarItems';
import { durabilityColor, inventorySlotEntries, type SlotEntry } from './inventorySlots';
import { createUiIcon, setUiIcon } from './icons';
import { RESOURCE_ART } from './resourceArt';
import { setKeyHint } from './inputModality';
import { wandName } from '../simulation/wands';
import { BAG_ITEM_LABELS } from '../config/balance';

export const HOTBAR_SLOTS = 5;

/** Hold duration before a slot can be dragged, matching the world long-press. */
const DRAG_HOLD_MS = 550;
/** Preference-sized, so localStorage rather than the save repository. */
const LAYOUT_STORAGE_KEY = 'elaris.hotbar-layout';

/** Layout entries for items are prefixed so the hidden list can hold them beside tool instance ids. */
const ITEM_PREFIX = 'item:';
const itemResource = (id: string): ResourceId => id.slice(ITEM_PREFIX.length) as ResourceId;

/** The hotbar's pages, in the order Tab and the page button walk them. */
const PAGES = ['tools', 'magic', 'items'] as const;
type HotbarPage = typeof PAGES[number];
const PAGE_LABELS: Readonly<Record<HotbarPage, string>> = { tools: 'Tools', magic: 'Magic', items: 'Items' };

type ToolSlot = Extract<SlotEntry, { kind: 'tool' }>;
type HotbarEntry = { kind: 'tool'; entry: ToolSlot } | { kind: 'item'; resource: ResourceId; count: number };

export interface HotbarActions {
  /** Select a rune without casting or replacing the equipped tool. */
  /** Take a magic slot (0-3, keys 6-9) in hand. */
  onSelectMagic?: (slot: number) => void;
  /** Draw the next wand on the belt, or put the last one away. */
  onCycleWand?(): void;
  /** A slot holding a tool was selected (tap/click or 1–5 key). */
  onEquipTool: (toolId: string) => void;
  /** A slot holding a usable item (food, snare) was selected: use it now. */
  onUseItem?: (resource: ResourceId) => void;
  /** An empty slot on the Items page was selected. */
  onEmptyItemSlot?: () => void;
  /** An empty tool slot or the dedicated 0 shortcut was selected. */
  onEquipBareHands: () => void;
  /** The spellbook changed the rune bar (or refused to); save and say so. */
  onLoadoutChanged?: (message: string, ok: boolean) => void;
}

/**
 * Bottom-center hotbar with three pages: Tools, Magic and Items. Tools mirrors
 * the first HOTBAR_SLOTS tool slots of the inventory; Items holds what is used
 * up on use (potions, berries, snares) and fills itself from the Bag. Both draw
 * into the same five slots, so 1–5 act on whichever is showing (Tools while
 * Magic is up, whose runes have their own keys). Selecting an equipped tool switches to bare hands; selecting
 * another equips it. Hold to drag a slot into a new position, or drop it above
 * the bar to remove it. Removal only hides the tool here — it stays in
 * the inventory, and equipping it there puts it back on the bar. Slots shrink
 * via CSS clamp on narrow phones so the strip clears the joystick and the
 * Gather button; it hides while a build ghost is out because the placement
 * action bar owns that screen region.
 */
interface SlotElements {
  slot: HTMLButtonElement;
  icon: HTMLSpanElement;
  bar: HTMLSpanElement;
  fill: HTMLSpanElement;
}

export class Hotbar {
  private readonly column: HTMLDivElement;
  private readonly root: HTMLDivElement;
  private readonly runeBar: HTMLDivElement;
  /** The fifth rune: shown only while the player carries a wand. */
  private readonly wandRune: HTMLButtonElement;
  private readonly wandCharges: HTMLElement;
  private readonly pages: HTMLDivElement;
  private menuRunes: RunesPanel | null = null;
  private menu: InventoryPanel | null = null;
  private readonly pageToggle: HTMLButtonElement;
  private page: HotbarPage = 'tools';
  private swipe: { pointerId: number; x: number; y: number } | null = null;
  /** Arrow readout above the strip; only on screen while a Bow is equipped. */
  private readonly quiver: HTMLDivElement;
  private readonly quiverCount: HTMLSpanElement;
  private readonly runes: HTMLButtonElement[] = [];
  /** Every spell; the rune bar carries four of them. */
  readonly spellbook: SpellbookPanel;
  /** The same spellbook, embedded as the menu's Magic tab. */
  private menuSpellbook: SpellbookPanel | null = null;
  private readonly spellbookButton: HTMLButtonElement;
  private readonly slots: SlotElements[] = [];
  private readonly slotSignatures:string[]=Array(HOTBAR_SLOTS).fill('');
  private quiverSignature='';
  private suppressed = false;
  /** Tool instance ids, and prefixed items, the player dragged off the bar. */
  private readonly hidden: Set<string>;
  /** Tool instance ids assigned from the Bag, in slot order. */
  private assigned: string[];
  /** Prefixed items the player placed on the Items page, in slot order. */
  private assignedItems: string[];
  /**
   * Prefixed items the page picked up by itself, after the placed ones. They
   * keep their slot at ×0 for the session, so drinking the last potion never
   * slides another item under the same key.
   */
  private autoItems: string[] = [];
  private holdTimer = 0;
  private gesture: { index: number; id: string; pointerId: number; x: number; y: number;
    startX: number; startY: number; dragging: boolean } | null = null;
  private dragPreview: HTMLButtonElement | null = null;
  private dragHint: HTMLDivElement | null = null;
  /** Consume the click generated after a drag or cancelled gesture. */
  private suppressClick = false;

  constructor(
    parent: HTMLElement,
    private readonly state: GameState,
    private readonly actions: HotbarActions,
  ) {
    const layout = readLayout();
    this.hidden = new Set(layout.hidden);
    this.assigned = layout.assigned.slice(0, HOTBAR_SLOTS);
    this.assignedItems = layout.items.slice(0, HOTBAR_SLOTS);
    this.column = document.createElement('div');
    this.column.dataset.hotbarDock='';
    Object.assign(this.column.style, {
      position: 'absolute',
      left: '50%',
      bottom: 'calc(env(safe-area-inset-bottom) + 6px)',
      transform: 'translateX(-50%)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '6px',
      zIndex: '11',
      pointerEvents: 'none',
    } satisfies Partial<CSSStyleDeclaration>);

    this.quiver = document.createElement('div');
    this.quiver.classList.add('elaris-panel');
    this.quiver.dataset.quiverCount = '';
    Object.assign(this.quiver.style, {
      display: 'none',
      alignItems: 'center',
      gap: '5px',
      padding: '3px 8px',
      borderRadius: '9px',
      color: '#e8f0ea',
      font: '600 12px system-ui, sans-serif',
    } satisfies Partial<CSSStyleDeclaration>);
    this.quiverCount = document.createElement('span');
    this.quiver.append(createUiIcon('bow', 14), this.quiverCount);
    this.column.appendChild(this.quiver);

    this.root = document.createElement('div');
    Object.assign(this.root.style, {
      display: 'flex',
      gap: '6px',
      pointerEvents: 'none',
    } satisfies Partial<CSSStyleDeclaration>);
    this.root.setAttribute('role', 'toolbar');
    this.root.setAttribute('aria-label', 'Hotbar');
    this.root.classList.add('elaris-panel');
    this.root.style.padding = '4px';

    for (let index = 0; index < HOTBAR_SLOTS; index += 1) {
      const slot = document.createElement('button');
      slot.classList.add('elaris-button');
      Object.assign(slot.style, {
        position: 'relative',
        width: 'clamp(30px, calc((100vw - 240px) / 5), 46px)',
        aspectRatio: '1',
        padding: '0',
        border: '1px solid rgba(255,255,255,0.16)',
        borderRadius: '9px',
        color: '#e8f0ea',
        background: 'rgba(9,20,14,0.82)',
        font: '600 11px system-ui, sans-serif',
        pointerEvents: 'auto',
        touchAction: 'none',
        cursor: 'pointer',
      } satisfies Partial<CSSStyleDeclaration>);

      const key = document.createElement('span');
      key.textContent = String(index + 1);
      Object.assign(key.style, {
        position: 'absolute',
        top: '2px',
        left: '4px',
        fontSize: '9px',
        opacity: '0.65',
      } satisfies Partial<CSSStyleDeclaration>);

      const icon = document.createElement('span');
      Object.assign(icon.style, { fontSize: '15px', lineHeight: '1' } satisfies Partial<CSSStyleDeclaration>);

      const bar = document.createElement('span');
      Object.assign(bar.style, {
        position: 'absolute',
        left: '4px',
        right: '4px',
        bottom: '3px',
        height: '3px',
        borderRadius: '2px',
        background: 'rgba(255,255,255,0.14)',
        overflow: 'hidden',
        display: 'none',
      } satisfies Partial<CSSStyleDeclaration>);
      const fill = document.createElement('span');
      Object.assign(fill.style, {
        position: 'absolute',
        left: '0',
        top: '0',
        bottom: '0',
        borderRadius: '2px',
      } satisfies Partial<CSSStyleDeclaration>);
      bar.appendChild(fill);

      slot.append(key, icon, bar);
      slot.addEventListener('click', (event) => {
        event.stopPropagation();
        if (this.suppressClick) { this.suppressClick = false; return; }
        this.select(index);
      });
      slot.addEventListener('pointerdown', (event) => {
        event.stopPropagation();
        if (event.button !== 0 || event.isPrimary === false) return;
        this.beginHold(index, event);
      });
      slot.addEventListener('contextmenu', (event) => event.preventDefault());
      slot.addEventListener('lostpointercapture', this.cancelDrag);
      this.slots.push({ slot, icon, bar, fill });
      this.root.appendChild(slot);
    }

    const runeBar = document.createElement('div');
    runeBar.className = 'elaris-panel';
    runeBar.setAttribute('role', 'toolbar');
    runeBar.setAttribute('aria-label', 'Magic slots');
    this.runeBar = runeBar;
    Object.assign(runeBar.style, { display: 'none', gap: '6px', padding: '4px', pointerEvents: 'auto', borderRadius: '9px' });
    // Four loadout slots. What each holds comes from the saved loadout on every
    // refresh; an empty slot opens the spellbook instead of selecting.
    for (let index = 0; index < MAGIC_LOADOUT_SLOTS; index += 1) {
      const rune = document.createElement('button');
      rune.className = 'elaris-button';
      rune.dataset.magicRune = '';
      rune.dataset.runeSlot = String(index);
      // ChatGPT's rune icon (src/ui/templeIcons.ts) lives in its own span so the key hint survives.
      const icon = document.createElement('span');
      icon.dataset.runeIcon = '';
      Object.assign(icon.style, { display: 'inline-flex', pointerEvents: 'none' });
      rune.appendChild(icon);
      Object.assign(rune.style, { position: 'relative', flex: '1', minWidth: '0', padding: '2px', fontSize: '18px', touchAction: 'none' });
      const keyHint = document.createElement('small');
      keyHint.dataset.runeKey = '';
      keyHint.textContent = String(index + 6);
      Object.assign(keyHint.style, { position: 'absolute', top: '1px', left: '3px', fontSize: '9px', opacity: '.65' });
      rune.appendChild(keyHint);
      // One dot per rune in the slot, so two Bolts with different runes read apart from an empty one.
      const pips = document.createElement('span');
      pips.dataset.runePips = '';
      Object.assign(pips.style, { position: 'absolute', bottom: '2px', left: '0', right: '0', display: 'flex', justifyContent: 'center',
        gap: '1px', font: '700 8px/1 system-ui, sans-serif', color: '#ffe08a', pointerEvents: 'none' });
      rune.appendChild(pips);
      rune.addEventListener('pointerdown', event => event.stopPropagation());
      rune.addEventListener('click', event => {
        event.stopPropagation();
        if (this.suppressClick) { this.suppressClick = false; return; }
        this.selectRune(index);
      });
      this.runes.push(rune);
      runeBar.appendChild(rune);
    }
    const wand = document.createElement('button');
    wand.className = 'elaris-button';
    wand.dataset.wandRune = '';
    wand.style.display = 'none';
    Object.assign(wand.style, { position: 'relative', flex: '1', minWidth: '0', padding: '2px', fontSize: '18px', touchAction: 'none' });
    const wandIcon = document.createElement('span');
    wandIcon.append(createUiIcon('staff', 22));
    wandIcon.style.display = 'inline-flex';
    wandIcon.style.pointerEvents = 'none';
    this.wandCharges = document.createElement('small');
    Object.assign(this.wandCharges.style, { position: 'absolute', bottom: '1px', right: '3px', fontSize: '9px', pointerEvents: 'none' });
    wand.append(wandIcon, this.wandCharges);
    setKeyHint(wand, 'X');
    wand.addEventListener('pointerdown', event => event.stopPropagation());
    wand.addEventListener('click', event => {
      event.stopPropagation();
      if (this.suppressClick) { this.suppressClick = false; return; }
      this.cycleWand();
    });
    runeBar.appendChild(wand);
    this.wandRune = wand;
    const book = document.createElement('button');
    book.className = 'elaris-button';
    book.dataset.spellbookOpen = '';
    book.textContent = '📖';
    book.title = 'Spellbook · fill your four magic slots';
    book.setAttribute('aria-label', 'Open spellbook');
    Object.assign(book.style, { flex: '0 0 auto', minWidth: '34px', padding: '2px', fontSize: '16px', touchAction: 'none' });
    book.addEventListener('pointerdown', event => event.stopPropagation());
    book.addEventListener('click', event => {
      event.stopPropagation();
      if (this.suppressClick) { this.suppressClick = false; return; }
      this.spellbook.toggle();
    });
    runeBar.appendChild(book);
    this.spellbookButton = book;
    this.spellbook = new SpellbookPanel(parent, state, (message, ok) => {
      this.actions.onLoadoutChanged?.(message, ok);
      this.refresh();
    });
    const pages = document.createElement('div');
    pages.dataset.hotbarPages = '';
    this.pages = pages;
    Object.assign(pages.style, { width: '200px', height: '42px', pointerEvents: 'auto', touchAction: 'none' });
    this.root.style.height = runeBar.style.height = '100%';
    this.root.style.boxSizing = runeBar.style.boxSizing = 'border-box';
    pages.append(this.root, runeBar);
    pages.addEventListener('pointerdown', this.beginSwipe, true);
    pages.addEventListener('pointerdown', event => event.stopPropagation());
    this.pageToggle = document.createElement('button');
    this.pageToggle.className = 'elaris-button';
    this.pageToggle.dataset.hotbarPageToggle = '';
    // Beside the strip, not under it, so the whole bar hugs the bottom edge.
    Object.assign(this.pageToggle.style, {
      pointerEvents: 'auto', padding: '0 6px', minWidth: '34px', minHeight: '0', alignSelf: 'stretch',
      fontSize: '10px', lineHeight: '1.1', touchAction: 'none', whiteSpace: 'normal',
    });
    this.pageToggle.addEventListener('pointerdown', event => event.stopPropagation());
    this.pageToggle.addEventListener('click', event => { event.stopPropagation(); this.stepPage(1); });
    // Desktop: the mouse is usually captured, so Tab turns the page (WorldScene).
    setKeyHint(this.pageToggle, 'Tab');
    this.showPage('tools');
    const strip = document.createElement('div');
    strip.dataset.hotbarStrip = '';
    Object.assign(strip.style, { display: 'flex', alignItems: 'stretch', gap: '4px', pointerEvents: 'none' });
    strip.append(pages, this.pageToggle);
    this.column.append(strip);
    this.column.dataset.tutorialGate = 'hotbar';
    parent.appendChild(this.column);
    this.refresh();
  }

  private showPage(page: HotbarPage): void {
    // Tools and Items share the slots, so a hold must not carry over to the other page.
    this.cancelHold();
    this.page = page;
    const magic = page === 'magic';
    this.root.dataset.hotbarPage = page;
    this.root.style.display = magic ? 'none' : 'flex';
    this.runeBar.style.display = magic ? 'flex' : 'none';
    this.pageToggle.textContent = `${PAGE_LABELS[page]} ${PAGES.indexOf(page) + 1}/${PAGES.length}`;
    this.pageToggle.setAttribute('aria-label', `Show ${this.pageAt(1)} hotbar`);
    this.pageToggle.title = 'Swipe left or right on the hotbar, or press Tab, to switch';
    this.refresh();
  }

  private pageAt(step: 1 | -1): HotbarPage {
    return PAGES[(PAGES.indexOf(this.page) + step + PAGES.length) % PAGES.length]!;
  }

  private stepPage(step: 1 | -1): void {
    this.showPage(this.pageAt(step));
  }

  /** Turn to the next page, Tools → Magic → Items; the desktop Tab key. */
  togglePage(): void {
    if (this.suppressed) return;
    this.stepPage(1);
  }

  /** Whether the magic (rune) page is the one showing. */
  get showingMagic(): boolean {
    return this.page === 'magic';
  }

  private beginSwipe = (event: PointerEvent): void => {
    if (event.button !== 0 || event.isPrimary === false || this.swipe) return;
    this.suppressClick = false;
    this.swipe = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    window.addEventListener('pointerup', this.finishSwipe, true);
    window.addEventListener('pointercancel', this.cancelSwipe);
    window.addEventListener('blur', this.cancelSwipe);
  };

  private finishSwipe = (event: PointerEvent): void => {
    if (!this.swipe || event.pointerId !== this.swipe.pointerId) return;
    const dx = event.clientX - this.swipe.x;
    const dy = event.clientY - this.swipe.y;
    if (!this.gesture?.dragging && Math.abs(dx) >= 32 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      event.preventDefault();
      event.stopPropagation();
      this.cancelHold();
      this.suppressClick = true;
      // Like turning a page: dragging left brings in the next one.
      this.stepPage(dx < 0 ? 1 : -1);
    }
    this.cancelSwipe();
  };

  private cancelSwipe = (): void => {
    this.swipe = null;
    window.removeEventListener('pointerup', this.finishSwipe, true);
    window.removeEventListener('pointercancel', this.cancelSwipe);
    window.removeEventListener('blur', this.cancelSwipe);
  };

  /** Keys 6–9: the spell in that loadout slot (simulation/magicStatus). */
  selectRuneKey(keyIndex: number): void {
    if (this.state.magicSlots[keyIndex]) this.selectRune(keyIndex);
  }

  /** Take a slot in hand; an empty one opens the spellbook at that slot. */
  selectRune(index: number): void {
    if (this.suppressed) return;
    if (!this.state.magicSlots[index]) { this.spellbook.open(index); return; }
    this.actions.onSelectMagic?.(index);
    this.refresh();
  }

  /** The wand rune and X: the next wand, then back to the selected rune. */
  cycleWand(): void {
    if (this.suppressed || !OLD_MODIFIERS_ENABLED) return;
    this.actions.onCycleWand?.();
    this.refresh();
  }

  /** Touches the DOM only when the belt, the wand in hand or its charges change. */
  private wandSignature = '';
  private refreshWandRune(wand: ReturnType<typeof drawnWand>): void {
    const held = OLD_MODIFIERS_ENABLED ? this.state.wands.length : 0;
    const signature = wand ? `${held}:${wand.id}:${wand.charges}` : String(held);
    if (signature === this.wandSignature) return;
    this.wandSignature = signature;
    this.wandRune.style.display = held ? '' : 'none';
    this.pages.toggleAttribute('data-has-wand', held > 0);
    this.wandRune.setAttribute('aria-pressed', String(wand !== null));
    this.wandRune.style.border = wand ? '2px solid #b9d9ff' : '1px solid rgba(255,255,255,.2)';
    this.wandRune.style.background = wand ? '#344b78' : 'rgba(9,20,14,.9)';
    this.wandCharges.textContent = wand ? String(wand.charges) : `×${held}`;
    const label = wand ? `${wandName(this.state, wand)} wand in hand, ${wand.charges} charges left. Next wand, or put it away` : `Draw a wand, ${held} on your belt`;
    this.wandRune.title = label;
    this.wandRune.setAttribute('aria-label', label);
  }

  /** Act on a slot of the showing page: use an item, equip a tool, or go bare-handed on an empty tool slot. */
  select(index: number): void {
    const entry = this.entries()[index];
    if (entry?.kind === 'item') this.actions.onUseItem?.(entry.resource);
    else if (entry?.entry.equipped) this.selectBareHands();
    else if (entry) this.actions.onEquipTool(entry.entry.tool.instanceId);
    else if (this.page === 'items') this.actions.onEmptyItemSlot?.();
    else this.selectBareHands();
  }

  /** Switch to bare hands without targeting a particular hotbar slot. */
  selectBareHands(): void {
    this.actions.onEquipBareHands();
  }

  /**
   * Drop the tool or item in the given 0-based slot off the bar. It stays in
   * the Bag, whose hotbar action puts it back.
   */
  removeSlot(index: number): void {
    const slot = this.entries()[index];
    if (!slot) return;
    if (slot.kind === 'item') {
      const id = ITEM_PREFIX + slot.resource;
      this.assignedItems = this.assignedItems.filter((entry) => entry !== id);
      this.autoItems = this.autoItems.filter((entry) => entry !== id);
      this.hidden.add(id);
    } else {
      const entry = slot.entry;
      if (entry.equipped) this.actions.onEquipBareHands();
      this.assigned = this.assigned.filter((id) => id !== entry.tool.instanceId);
      this.hidden.add(entry.tool.instanceId);
    }
    this.persist();
    this.refresh();
  }

  /**
   * Put a usable item (food, a potion, a snare) on the Items page from the Bag
   * and show that page. It takes the first slot, like an assigned tool, and
   * stays there when the stack runs out so restocking puts it straight back
   * into reach.
   */
  assignItem(resource: ResourceId): void {
    if (!isHotbarItem(resource)) return;
    const id = ITEM_PREFIX + resource;
    this.hidden.delete(id);
    this.assignedItems = [id, ...this.assignedItems.filter((entry) => entry !== id)].slice(0, HOTBAR_SLOTS);
    this.persist();
    this.showPage('items');
  }

  isItemAssigned(resource: ResourceId): boolean {
    return this.itemIds().includes(ITEM_PREFIX + resource);
  }

  /**
   * Put a tool on the bar from the Bag. It takes the first slot rather than
   * appending, because a tool sitting past the fifth auto-filled slot would
   * otherwise be "assigned" and still nowhere on screen.
   */
  assign(instanceId: string): void {
    this.hidden.delete(instanceId);
    this.assigned = [instanceId, ...this.assigned.filter((id) => id !== instanceId)].slice(0, HOTBAR_SLOTS);
    this.persist();
    this.refresh();
  }

  /** Whether the tool currently occupies one of the visible slots. */
  isAssigned(instanceId: string): boolean {
    return this.toolEntries().some((entry) => entry.kind === 'tool' && entry.entry.tool.instanceId === instanceId);
  }

  private entryId(entry: HotbarEntry): string {
    return entry.kind === 'item' ? ITEM_PREFIX + entry.resource : entry.entry.tool.instanceId;
  }

  private beginHold(index: number, event: PointerEvent): void {
    this.cancelHold();
    this.suppressClick = false;
    const entry = this.entries()[index];
    if (!entry) return;
    this.gesture = { index, id: this.entryId(entry), pointerId: event.pointerId,
      x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, dragging: false };
    const slot = this.slots[index]!.slot;
    slot.setPointerCapture?.(event.pointerId);
    slot.style.transition = `transform ${DRAG_HOLD_MS}ms linear`;
    slot.style.transform = 'scale(0.9)';
    window.addEventListener('pointermove', this.moveDrag);
    window.addEventListener('pointerup', this.finishDrag);
    window.addEventListener('pointercancel', this.cancelDrag);
    window.addEventListener('blur', this.cancelDrag);
    this.holdTimer = window.setTimeout(() => {
      this.holdTimer = 0;
      if (!this.gesture) return;
      this.gesture.dragging = true;
      this.suppressClick = true;
      this.dragPreview = slot.cloneNode(true) as HTMLButtonElement;
      Object.assign(this.dragPreview.style, { position: 'fixed', width: `${slot.getBoundingClientRect().width}px`,
        pointerEvents: 'none', zIndex: '1000', margin: '0', transition: 'none', transform: 'translate(-50%, -50%) scale(1.1)' });
      this.dragPreview.setAttribute('aria-hidden', 'true');
      this.dragPreview.tabIndex = -1;
      document.body.appendChild(this.dragPreview);
      this.dragHint = document.createElement('div');
      this.dragHint.textContent = 'Drag to rearrange · Drag up to remove';
      Object.assign(this.dragHint.style, { position: 'absolute', bottom: '100%', marginBottom: '12px',
        whiteSpace: 'nowrap', padding: '6px 10px', borderRadius: '8px', background: '#09140e',
        color: '#ffe08a', font: '600 12px system-ui', pointerEvents: 'none' });
      this.column.appendChild(this.dragHint);
      slot.style.visibility = 'hidden';
      this.updateDrag();
    }, DRAG_HOLD_MS);
  }

  private moveDrag = (event: PointerEvent): void => {
    const gesture = this.gesture;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    gesture.x = event.clientX;
    gesture.y = event.clientY;
    if (!gesture.dragging) {
      if (Math.hypot(gesture.x - gesture.startX, gesture.y - gesture.startY) > 10) this.cancelDrag();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.updateDrag();
  };

  private dropTarget(x: number, y: number): number {
    return this.slots.findIndex(({ slot }) => {
      const rect = slot.getBoundingClientRect();
      return x >= rect.left - 3 && x <= rect.right + 3 && y >= rect.top && y <= rect.bottom;
    });
  }

  private updateDrag(): void {
    const gesture = this.gesture;
    if (!gesture || !this.dragPreview) return;
    this.dragPreview.style.left = `${gesture.x}px`;
    this.dragPreview.style.top = `${gesture.y}px`;
    const remove = gesture.y < this.root.getBoundingClientRect().top - 16;
    this.dragPreview.style.outline = remove ? '2px solid #ff9d8a' : '2px solid #ffe08a';
    if (this.dragHint) this.dragHint.textContent = remove ? 'Release to remove from hotbar' : 'Drag to rearrange · Drag up to remove';
    const target = remove ? -1 : this.dropTarget(gesture.x, gesture.y);
    this.slots.forEach(({ slot }, index) => { slot.style.outline = index === target ? '2px solid #ffe08a' : ''; });
  }

  private finishDrag = (event: PointerEvent): void => {
    const gesture = this.gesture;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    if (gesture.dragging) {
      event.stopPropagation();
      const entries = this.entries();
      const source = entries.findIndex((entry) => this.entryId(entry) === gesture.id);
      if (source !== -1) {
        if (event.clientY < this.root.getBoundingClientRect().top - 16) this.removeSlot(source);
        else {
          const target = this.dropTarget(event.clientX, event.clientY);
          if (target !== -1 && target !== source) {
            const ids = entries.map((entry) => this.entryId(entry));
            ids.splice(source, 1);
            ids.splice(Math.min(target, ids.length), 0, gesture.id);
            if (this.page === 'items') this.assignedItems = ids;
            else this.assigned = ids;
            this.persist();
            this.refresh();
          }
        }
      }
    }
    this.cancelHold();
  };

  private cancelDrag = (event?: Event): void => {
    if (!this.gesture || (event && 'pointerId' in event && event.pointerId !== this.gesture.pointerId)) return;
    this.suppressClick = true;
    this.cancelHold();
  };

  private cancelHold(): void {
    if (this.holdTimer) {
      window.clearTimeout(this.holdTimer);
      this.holdTimer = 0;
    }
    window.removeEventListener('pointermove', this.moveDrag);
    window.removeEventListener('pointerup', this.finishDrag);
    window.removeEventListener('pointercancel', this.cancelDrag);
    window.removeEventListener('blur', this.cancelDrag);
    const gesture = this.gesture;
    this.gesture = null;
    if (gesture) {
      const slot = this.slots[gesture.index]!.slot;
      if (slot.hasPointerCapture?.(gesture.pointerId)) slot.releasePointerCapture(gesture.pointerId);
      slot.style.transition = 'transform 120ms ease-out';
      slot.style.transform = '';
      slot.style.visibility = '';
    }
    this.slots.forEach(({ slot }) => { slot.style.outline = ''; });
    this.dragPreview?.remove();
    this.dragPreview = null;
    this.dragHint?.remove();
    this.dragHint = null;
  }

  private runeBalance: GameState['gameBalance'] | null = null;

  refresh(): void {
    const held = activeSlotIndex(this.state);
    const wand = drawnWand(this.state);
    this.refreshWandRune(wand);
    // A published Global Values change swaps the whole balance object, so the
    // rune tooltips re-read their costs only then, never every frame.
    const retuned = this.runeBalance !== this.state.gameBalance;
    this.runeBalance = this.state.gameBalance;
    this.runes.forEach((rune, index) => {
      const id = this.state.magicSlots[index]?.spell ?? null;
      const runes = slotRunes(this.state, index);
      const signature = `${id}:${runes.map(({ id: rune, level }) => `${rune}${level}`).join('+')}`;
      if (retuned || rune.dataset.slotSignature !== signature) {
        rune.dataset.slotSignature = signature;
        rune.dataset.magicRune = id ?? '';
        rune.dataset.slotRunes = runes.map(entry => entry.id).join(',');
        rune.querySelector('[data-rune-pips]')!.replaceChildren(...runes.map(entry => {
          const pip = document.createElement('span');
          pip.textContent = RUNES[entry.id].icon;
          return pip;
        }));
        rune.dataset.locked = 'false';
        const icon = rune.querySelector<HTMLElement>('[data-rune-icon]');
        if (icon) { if (id) setTempleRuneIcon(icon, id, false, 22); else { icon.replaceChildren(); icon.textContent = '+'; } }
        const ability = id ? magicAbility(id) : null;
        const description = id ? [...runes.map(entry => runeName(entry.id, entry.level)), magicDescription(this.state, id)].join(' · ') : '';
        rune.title = ability ? `${index + 6}: ${ability.label} · ${description}` : `${index + 6}: empty · open the spellbook`;
        rune.setAttribute('aria-label', ability ? `Select ${ability.label}: ${description}` : `Empty magic slot ${index + 6}: open the spellbook`);
        rune.style.opacity = id ? '1' : '.55';
      }
      const active = id !== null && index === held && !wand;
      setAttr(rune, 'aria-pressed', String(active));
      rune.style.border = active ? '2px solid #b9d9ff' : '1px solid rgba(255,255,255,.2)';
      rune.style.background = active ? '#344b78' : 'rgba(9,20,14,.9)';
    });
    this.spellbook.render();
    this.menuSpellbook?.render();
    this.menuRunes?.render();
    // A rune choice waiting marks the spellbook button and the menu's Runes tab.
    const choices = runeChoices(this.state);
    this.menu?.setTabBadge('runes', choices);
    if (this.spellbookButton.dataset.runeChoices !== String(choices)) {
      this.spellbookButton.dataset.runeChoices = String(choices);
      this.spellbookButton.textContent = choices ? '📖!' : '📖';
      this.spellbookButton.title = choices ? 'Spellbook · you can unlock a new rune' : 'Spellbook · fill your four magic slots';
    }
    this.collectItems();
    const entries = this.entries();
    this.refreshQuiver();
    for (let index = 0; index < HOTBAR_SLOTS; index += 1) {
      const { slot, icon, bar, fill } = this.slots[index]!;
      const current = entries[index];
      const signature=JSON.stringify(current?.kind==='item'?['item',current.resource,current.count]:
        current?['tool',current.entry.tool,current.entry.equipped]:['empty']);
      if(signature===this.slotSignatures[index])continue;
      this.slotSignatures[index]=signature;slot.dataset.hotbarKind=current?.kind??'empty';
      delete slot.dataset.hotbarItem;
      if (current?.kind === 'item') {
        const label = BAG_ITEM_LABELS[current.resource];
        slot.disabled = false;
        slot.dataset.hotbarItem = current.resource;
        slot.style.opacity = current.count > 0 ? '1' : '0.45';
        slot.style.borderColor = 'rgba(255,224,138,0.45)';
        slot.setAttribute('aria-pressed', 'false');
        slot.setAttribute('aria-label', `Hotbar slot ${index + 1}: ${label} ×${current.count}. Tap to use. Hold and drag to rearrange; drag up to remove from the bar.`);
        setUiIcon(icon, RESOURCE_ART[current.resource] ?? 'bag', 19);
        bar.style.display = 'none';
        let count = slot.querySelector<HTMLSpanElement>('[data-item-count]');
        if (!count) {
          count = document.createElement('span');
          count.dataset.itemCount = '';
          Object.assign(count.style, {
            position: 'absolute', right: '3px', bottom: '1px', fontSize: '10px', fontWeight: '700',
          } satisfies Partial<CSSStyleDeclaration>);
          slot.appendChild(count);
        }
        count.textContent = String(current.count);
        continue;
      }
      slot.querySelector('[data-item-count]')?.remove();
      const entry = current?.entry;
      if (!entry) {
        slot.disabled = false;
        slot.style.opacity = '0.5';
        slot.style.borderColor = 'rgba(255,255,255,0.16)';
        slot.setAttribute('aria-pressed', 'false');
        slot.setAttribute('aria-label', `Hotbar slot ${index + 1}: empty`);
        icon.replaceChildren();
        bar.style.display = 'none';
        continue;
      }
      const { tool, equipped } = entry;
      slot.disabled = false;
      slot.style.opacity = tool.durability > 0 ? '1' : '0.7';
      slot.style.borderColor = equipped ? '#ffe08a' : 'rgba(255,255,255,0.16)';
      slot.setAttribute('aria-pressed', equipped ? 'true' : 'false');
      slot.setAttribute(
        'aria-label',
        `Hotbar slot ${index + 1}: ${toolDefinition(tool.definitionId).displayName} ${tool.durability}/${tool.maxDurability}. Tap to ${equipped ? 'switch to bare hands' : tool.durability > 0 ? 'equip' : 'repair and equip'}. Hold and drag to rearrange; drag up to remove from the bar.`,
      );
      setUiIcon(icon, toolDefinition(tool.definitionId).kind, 19);
      bar.style.display = 'block';
      const ratio = tool.durability / tool.maxDurability;
      fill.style.width = `${Math.round(ratio * 100)}%`;
      fill.style.background = durabilityColor(ratio);
    }
  }

  /**
   * Ammunition left, shown only while a Bow is equipped — the one loadout whose
   * next attack can fail for a reason the durability bars cannot show. It reads
   * off the whole inventory rather than the visible slots so a bow equipped
   * from beyond the five hotbar slots still counts.
   */
  private refreshQuiver(): void {
    const equipped=this.state.tools.find(tool=>tool.instanceId===this.state.equippedToolId);
    const bowEquipped=!!equipped&&toolDefinition(equipped.definitionId).kind==='bow';
    const signature=`${bowEquipped}:${this.state.inventory.arrow}`;
    if(signature===this.quiverSignature)return;this.quiverSignature=signature;
    this.quiver.style.display = bowEquipped ? 'flex' : 'none';
    if (!bowEquipped) return;
    const arrows = this.state.inventory.arrow;
    this.quiverCount.textContent = `${arrows} ${arrows === 1 ? 'arrow' : 'arrows'}`;
    // Empty is a blocked shot, not a low warning: colour it like a failed cost.
    this.quiver.style.color = arrows > 0 ? '#e8f0ea' : '#ff9d8a';
    this.quiver.dataset.quiverCount = String(arrows);
  }

  /** Hide while build placement's action bar occupies the bottom-center. */
  setSuppressed(suppressed: boolean): void {
    if (suppressed === this.suppressed) return;
    this.suppressed = suppressed;
    if (suppressed) { this.cancelDrag(); this.cancelSwipe(); }
    this.column.style.display = suppressed ? 'none' : 'flex';
  }

  /** What the five slots hold on the showing page. */
  private entries(): HotbarEntry[] {
    return this.page === 'items'
      ? this.itemIds().map((id) => ({ kind: 'item', resource: itemResource(id), count: this.carried(id) }))
      : this.toolEntries();
  }

  private carried(id: string): number {
    return this.state.inventory[itemResource(id)] ?? 0;
  }

  private itemIds(): string[] {
    return [...this.assignedItems, ...this.autoItems.filter((id) => !this.assignedItems.includes(id))].slice(0, HOTBAR_SLOTS);
  }

  /**
   * Give newly carried consumables a slot on the Items page: a free one, or
   * one the page filled itself whose stack has run out. Slots the player
   * placed are never taken.
   */
  private collectItems(): void {
    const auto = this.autoItems.filter((id) => !this.assignedItems.includes(id))
      .slice(0, HOTBAR_SLOTS - this.assignedItems.length);
    for (const resource of QUICK_ITEM_IDS) {
      const id = ITEM_PREFIX + resource;
      if (!this.carried(id) || this.hidden.has(id) || this.assignedItems.includes(id) || auto.includes(id)) continue;
      if (auto.length + this.assignedItems.length < HOTBAR_SLOTS) { auto.push(id); continue; }
      const spent = auto.findIndex((entry) => !this.carried(entry));
      if (spent === -1) break;
      auto[spent] = id;
    }
    this.autoItems = auto;
  }

  /**
   * Slot order: tools the player assigned from the Bag first, then the tools
   * they never touched, so a fresh save still auto-fills the bar and a removed
   * tool stays off it until it is assigned again.
   */
  private toolEntries(): HotbarEntry[] {
    const tools = inventorySlotEntries(this.state)
      .filter((entry): entry is ToolSlot => entry.kind === 'tool');
    this.forgetUnownedTools(tools);
    const byId = new Map(tools.map((entry) => [entry.tool.instanceId, entry]));
    const assigned: HotbarEntry[] = [];
    for (const id of this.assigned) {
      const tool = byId.get(id);
      if (tool) assigned.push({ kind: 'tool', entry: tool });
    }
    const rest = tools.filter((entry) => !this.assigned.includes(entry.tool.instanceId)
      && !this.hidden.has(entry.tool.instanceId))
      .map((entry): HotbarEntry => ({ kind: 'tool', entry }));
    return [...assigned, ...rest].slice(0, HOTBAR_SLOTS);
  }

  /** Ids for tools the player no longer owns, so neither list grows unbounded. */
  private forgetUnownedTools(tools: ToolSlot[]): void {
    if (!this.hidden.size && !this.assigned.length) return;
    const owned = new Set(tools.map((entry) => entry.tool.instanceId));
    const kept = this.assigned.filter((id) => owned.has(id));
    let changed = kept.length !== this.assigned.length;
    this.assigned = kept;
    for (const id of [...this.hidden]) {
      // An item stays off the bar even with none carried; only tools can be lost.
      if (id.startsWith(ITEM_PREFIX) || owned.has(id)) continue;
      this.hidden.delete(id);
      changed = true;
    }
    if (changed) this.persist();
  }

  private persist(): void {
    try {
      if (!this.hidden.size && !this.assigned.length && !this.assignedItems.length) window.localStorage.removeItem(LAYOUT_STORAGE_KEY);
      else {
        window.localStorage.setItem(
          LAYOUT_STORAGE_KEY,
          JSON.stringify({ hidden: [...this.hidden], assigned: this.assigned, items: this.assignedItems } satisfies HotbarLayout),
        );
      }
    } catch {
      // Private-mode storage failures only cost the preference across reloads.
    }
  }

  /** Mount the menu's Magic pages: Spells (the spellbook) and Runes. */
  attachMagicTab(menu: InventoryPanel): void {
    const holder = document.createElement('div');
    this.menuSpellbook = new SpellbookPanel(holder, this.state, (message, ok) => {
      this.actions.onLoadoutChanged?.(message, ok);
      this.refresh();
    }, true);
    menu.registerTab('magic', 'Magic', this.menuSpellbook.element, () => this.menuSpellbook?.open());
    this.menu = menu;
    this.menuRunes = new RunesPanel(this.state, (message, ok) => {
      this.actions.onLoadoutChanged?.(message, ok);
      this.refresh();
    });
    menu.registerTab('runes', 'Runes', this.menuRunes.element, () => this.menuRunes?.open());
  }

  destroy(): void {
    this.cancelSwipe();
    this.cancelHold();
    this.column.remove();
    this.spellbook.destroy();
    this.menuSpellbook?.destroy();
    this.menuRunes?.destroy();
  }
}

interface HotbarLayout {
  /** Tools and prefixed items dragged off the bar. */
  hidden: string[];
  /** Tools assigned from the Bag, in slot order. */
  assigned: string[];
  /** Prefixed items placed on the Items page, in slot order. */
  items: string[];
}

function readLayout(): HotbarLayout {
  const empty: HotbarLayout = { hidden: [], assigned: [], items: [] };
  try {
    const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return empty;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return empty;
    const record = parsed as Partial<Record<keyof HotbarLayout, unknown>>;
    // Layouts from before the Items page kept items among the assigned tools.
    const isItem = (id: string): boolean => id.startsWith(ITEM_PREFIX);
    const assigned = stringList(record.assigned);
    const items = [...stringList(record.items), ...assigned].filter((id) => isItem(id) && isHotbarItem(itemResource(id)));
    return {
      hidden: stringList(record.hidden),
      assigned: assigned.filter((id) => !isItem(id)),
      items: [...new Set(items)],
    };
  } catch {
    return empty;
  }
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
}
