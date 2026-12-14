import { EquipmentPanel, type EquipmentPanelActions } from './equipmentPanel';
import { equipmentDefinition, EQUIPMENT_SLOT_LABELS } from '../content/equipment';
import { isHotbarItem } from '../simulation/hotbarItems';
import { BAG_ITEM_LABELS, INVENTORY_SLOTS, toolDefinition } from '../config/balance';
import { nextRepairCost, usedInventorySlots } from '../simulation/gameplayCommands';
import { bagItemWeightHundredths, bagWeightHundredths, effectiveBagCapacityHundredths, formatWeight, isBagOverweight } from '../simulation/bagWeight';
import type { GameState, ResourceId, ToolInstance } from '../simulation/state';
import { canAffordCost, stockedCostText } from './costs';
import { RAIL_BOTTOMS, div, railButton, uiButton, wireDisclosure } from './controls';
import { durabilityColor, inventorySlotEntries } from './inventorySlots';
import { createUiIcon, setUiIcon, type UiIconName } from './icons';
import { characterPortrait } from './portraits';
import { createGraphicsControl } from './graphicsControl';
import { createSoundControl } from './soundControl';

export interface InventoryPanelActions extends EquipmentPanelActions {
  /** A tool cell was tapped; equipping stays explicit. */
  onEquipTool: (toolId: string) => void;
  /** Restore a worn tool to full, charged at the same price the Craft panel used. */
  onRepairTool: (toolId: string) => void;
  /** Put a tool on the ground, wear and ranks intact. */
  onDropTool: (toolId: string) => void;
  /** Put a tool on the hotbar — the way back after one was long-pressed off. */
  onAssignHotbar?: (toolId: string) => void;
  /** Whether a tool already occupies a hotbar slot, so the card can say so. */
  isOnHotbar?: (toolId: string) => boolean;
  /** Put a usable item (food, a snare) on the hotbar. */
  onAssignHotbarItem?: (resource: ResourceId) => void;
  /** Whether that item already has a hotbar slot. */
  isItemOnHotbar?: (resource: ResourceId) => boolean;
  /** Split one resource stack at a selected slot boundary. */
  onSplitStack: (resource: ResourceId, stackIndex: number, amount: number) => void;
  /** Drop the whole selected resource stack into the world. */
  onDropStack: (resource: ResourceId, stackIndex: number) => void;
  /** File a carried blueprint at a workbench, making it permanent. */
  /** Put a carried blueprint on the ground — a trade handoff, or shedding heat. */
  onDropBlueprint?: (instanceId: string) => void;
  /** The panel opened; the scene closes competing panels (craft/build). */
  onOpened: () => void;
  /** Save this world and return to the device's world list. */
  onQuitToMenu?: () => void | Promise<void>;
  /** Durably save this world right now; resolves to the message to show. */
  onSaveNow?: () => Promise<string>;
}

export type MenuTabId = 'settings' | 'codex' | 'bag' | 'craft' | 'build' | 'blueprints' | 'quests' | 'creatures' | 'character' | 'shelter' | 'paddock' | 'supply-run' | 'garden' | 'restoration' | 'magic';

interface MenuTab {
  label:string;
  button: HTMLButtonElement;
  badge: HTMLSpanElement;
  content: HTMLElement;
  onActivate: (() => void) | undefined;
}

const TAB_ORDER: readonly MenuTabId[] = ['bag', 'craft', 'build', 'blueprints', 'magic', 'quests', 'restoration', 'creatures', 'codex', 'character', 'shelter', 'paddock', 'supply-run', 'garden', 'settings'];
const TAB_ART:Record<MenuTabId,{icon:UiIconName;description:string}>={
  settings:{icon:'gear',description:'Graphics & device preferences'},
  codex:{icon:'quest',description:'Discoveries, uses & creature foods'},
  restoration:{icon:'shelter',description:'Bring the people of Elaris home'},
  magic:{icon:'staff',description:'Spells, ranks, paths & glyphs'},
  bag:{icon:'bag',description:'Equipment & supplies'},craft:{icon:'craft',description:'Tools, equipment & supplies'},build:{icon:'build',description:'Structures, furniture & workstations'},
  blueprints:{icon:'blueprint',description:'Your collected knowledge'},quests:{icon:'quest',description:'Stories worth following'},
  creatures:{icon:'creature',description:'Wild hearts, shared paths'},character:{icon:'character',description:'Grow into your journey'},
  shelter:{icon:'shelter',description:'A place to weather the fog'},paddock:{icon:'creature',description:'A home for your companions'},
  'supply-run':{icon:'compass',description:'Beyond the town gates'},garden:{icon:'garden',description:'A little care takes root'},
};
const RESOURCE_ART:Partial<Record<ResourceId,UiIconName>>={wood:'wood',stone:'stone',fiber:'fiber',berry:'berry',
  'iron-ore':'ore','iron-ingot':'ingot',arrow:'arrow','taming-snare':'snare','reinforced-snare':'snare','cloth-mask':'mask',
  'draft-parchment':'blueprint'};

const MENU_REOPEN_GUARD_MS=450;

/** A gold count pip; hidden from AT, which hears the count via aria-description instead. */
function attentionBadge(): HTMLSpanElement {
  const badge = document.createElement('span');
  badge.className = 'elaris-attention-badge';
  badge.setAttribute('aria-hidden', 'true');
  badge.hidden = true;
  return badge;
}

function paintBadge(badge: HTMLSpanElement, count: number): void {
  badge.hidden = count <= 0;
  badge.textContent = count > 9 ? '9+' : String(count);
}

/**
 * Shared gameplay menu: a Menu toggle plus a centered, tabbed panel whose Bag
 * tab contains the slot grid mirroring the
 * simulation's slot accounting — resource stacks, one cell per tool (with a
 * durability bar; tap for its action card), and dimmed empties. Tapping any
 * occupied cell asks what to do with it: split/drop for a stack, repair/drop
 * for a tool. Equipping stays on the hotbar and the Craft tool list.
 */
export class InventoryPanel {
  private readonly root: HTMLDivElement;
  private readonly menuButton: HTMLButtonElement;
  private readonly panel: HTMLDivElement;
  private readonly slotCount: HTMLSpanElement;
  private readonly grid: HTMLDivElement;
  private readonly heading: HTMLElement;
  private readonly tabs: HTMLDivElement;
  private readonly bagContent: HTMLDivElement;
  private readonly tabViews = new Map<MenuTabId, MenuTab>();
  /** Things waiting on the player per tab; the Menu button shows their sum. */
  private readonly badgeCounts = new Map<MenuTabId, number>();
  private readonly menuBadge: HTMLSpanElement;
  private readonly backdrop:HTMLDivElement;
  private readonly subtitle:HTMLDivElement;
  private readonly headerActions: HTMLDivElement;
  private readonly identityLevel:HTMLSpanElement;
  private readonly identityCoins:HTMLSpanElement;
  private readonly location:HTMLSpanElement;
  private activeTab: MenuTabId = 'bag';
  /** The tap that closes the menu must never land on the Menu toggle beneath it and reopen it. */
  private toggleBlockedUntil = 0;
  private actionOverlay: HTMLDivElement | null = null;
  private inventorySignature='';
  private readonly equipmentPanel: EquipmentPanel;

  constructor(
    parent: HTMLElement,
    private readonly state: GameState,
    private readonly actions: InventoryPanelActions,
  ) {
    this.equipmentPanel = new EquipmentPanel(state, actions);
    this.root = div({ position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '13' });
    this.backdrop=div({position:'absolute',inset:'0',display:'none',pointerEvents:'auto'});
    this.backdrop.className='elaris-menu-backdrop';
    this.backdrop.addEventListener('click',event=>{event.stopPropagation();this.close();});

    this.menuButton = railButton('bag', 'Menu', () => this.toggle());
    this.menuButton.style.bottom = RAIL_BOTTOMS.menu;
    this.menuButton.dataset.gameplayMenuButton = '';
    this.menuBadge = attentionBadge();
    this.menuBadge.dataset.menuBadge = '';
    this.menuButton.append(this.menuBadge);

    this.panel = div({
      position: 'absolute',
      left: '50%',
      top: '50%',
      transform: 'translate(-50%, -50%)',
      width: 'min(560px, calc(100vw - 24px))',
      height: 'min(570px, calc(100vh - 48px))',
      maxHeight: '76vh',
      overflow: 'hidden',
      overscrollBehavior: 'contain',
      padding: '14px',
      boxSizing: 'border-box',
      borderRadius: '12px',
      background: 'rgba(9,20,14,0.97)',
      border: '1px solid rgba(255,255,255,0.18)',
      boxShadow: '0 6px 22px rgba(0,0,0,0.4)',
      display: 'none',
      pointerEvents: 'auto',
      font: '14px system-ui, sans-serif',
      color: '#e8f0ea',
    });
    this.panel.classList.add('elaris-panel','elaris-menu');

    this.panel.setAttribute('aria-label', 'Game menu');
    this.panel.setAttribute('role','dialog');
    this.panel.setAttribute('aria-modal','true');
    this.panel.addEventListener('keydown',this.onKeyDown);
    wireDisclosure(this.menuButton, this.panel, 'game-menu-panel');

    const header = div({ display: 'flex', alignItems: 'center', gap: '10px' });
    header.className='elaris-menu-header';
    const crest=characterPortrait('player',62);crest.className='elaris-journal-avatar';
    const identity=div({minWidth:'0',flex:'1'});
    const overline=div({});overline.className='elaris-menu-overline';overline.textContent='Elaris · Field journal';
    this.heading = document.createElement('h1');
    this.heading.textContent = 'Bag';
    this.heading.className='elaris-menu-title';
    this.subtitle=div({});this.subtitle.className='elaris-menu-subtitle';this.subtitle.textContent=TAB_ART.bag.description;
    identity.append(overline,this.heading,this.subtitle);
    this.slotCount = document.createElement('span');
    Object.assign(this.slotCount.style, { flex: '1', opacity: '0.75', fontSize: '13px' });
    const close = uiButton('Close', () => this.close());
    close.setAttribute('aria-label','Close');close.classList.add('elaris-menu-close');
    close.replaceChildren(createUiIcon('close',20));
    Object.assign(close.style, { minHeight: '44px', background: 'rgba(30,48,37,0.94)' });
    this.headerActions = div({ display: 'flex', alignItems: 'center', gap: '8px', alignSelf: 'flex-start' });
    this.headerActions.append(close);
    const status=div({});status.className='elaris-journal-status';status.setAttribute('role','group');status.setAttribute('aria-label','Character summary');
    const level=document.createElement('span'),coins=document.createElement('span');
    this.identityLevel=document.createElement('span');this.identityCoins=document.createElement('span');
    level.append(createUiIcon('crest',15),this.identityLevel);coins.dataset.menuGold = '';
    coins.append(createUiIcon('coin',20),this.identityCoins);
    identity.append(coins);
    status.append(level);header.append(crest,identity,status,this.headerActions);

    this.tabs = div({
      display: 'flex',
      flexWrap: 'nowrap',
      overflowX: 'auto',
      touchAction: 'pan-x',
      gap: '5px',
      marginTop: '10px',
      paddingBottom: '10px',
      borderBottom: '1px solid rgba(255,255,255,0.12)',
    });
    this.tabs.className='elaris-menu-nav';
    this.tabs.setAttribute('role','tablist');this.tabs.setAttribute('aria-label','Journal sections');
    this.updateNavOrientation();
    window.addEventListener('resize',this.updateNavOrientation);

    this.bagContent = div({
      height: 'calc(100% - 104px)', overflowY: 'auto', overscrollBehavior: 'contain', touchAction: 'pan-y',
    });
    this.bagContent.style.setProperty('-webkit-overflow-scrolling', 'touch');

    this.grid = div({
      display: 'grid',
      gridTemplateColumns: 'repeat(5, 1fr)',
      gap: '8px',
      marginTop: '12px',
    });
    this.grid.className='elaris-inventory-grid';
    const bagSummary=div({});bagSummary.className='elaris-bag-summary';
    const bagCopy=div({});const bagTitle=document.createElement('h2');bagTitle.textContent='Ready for the road';
    const bagHint=document.createElement('p');bagHint.textContent='Choose an item to inspect, repair or share it.';
    bagCopy.append(bagTitle,bagHint);this.slotCount.className='elaris-bag-capacity';bagSummary.append(bagCopy,this.slotCount);

    this.bagContent.append(bagSummary,this.grid);
    const footer=div({});footer.className='elaris-menu-footer';
    const motto=document.createElement('span');motto.className='elaris-menu-location';this.location=document.createElement('span');
    motto.append(createUiIcon('compass',14),this.location);
    const hint=document.createElement('span');hint.className='elaris-menu-key-hint';hint.textContent='Arrow keys · Browse     Esc · Return';
    footer.append(motto,hint);
    const footerActions=div({display:'flex',alignItems:'center',gap:'8px'});
    if (this.actions.onSaveNow) {
      const save = uiButton('Save', () => {
        if (save.disabled) return;
        save.disabled = true; save.textContent = 'Saving…';
        void this.actions.onSaveNow!().then(message => {
          save.textContent = message;
          window.setTimeout(() => { save.textContent = 'Save'; save.disabled = false; }, 1_400);
        });
      });
      save.dataset.menuSave = '';
      footerActions.append(save);
    }
    if (this.actions.onQuitToMenu) {
      const quit = uiButton('Quit to Menu', () => { void this.actions.onQuitToMenu?.(); });
      footerActions.append(quit);
    }
    if (footerActions.childElementCount) hint.replaceWith(footerActions);
    this.panel.append(header, this.tabs, this.bagContent,footer);
    this.root.append(this.menuButton,this.backdrop,this.panel);
    parent.appendChild(this.root);
    this.registerTab('bag', 'Bag', this.bagContent, () => this.refresh());
    const settings = div({});
    const graphicsHeading = document.createElement('h2'); graphicsHeading.textContent = 'Graphics';
    const graphicsHint = document.createElement('p');
    graphicsHint.textContent = 'Automatic chooses Performance when software rendering is detected. Choose Performance on slower computers for a softer world image, simpler effects and up to 30 FPS. Interface text, controls and gameplay stay the same.';
    Object.assign(graphicsHint.style, { lineHeight: '1.6', maxWidth: '520px' });
    const soundHeading = document.createElement('h2'); soundHeading.textContent = 'Sound';
    settings.append(soundHeading, createSoundControl(), graphicsHeading, createGraphicsControl(), graphicsHint);
    this.registerTab('settings', 'Settings', settings);
  }

  get open(): boolean {
    return this.panel.style.display !== 'none';
  }

  /** Place a global action at the top of the Menu, before its Close button. */
  addHeaderAction(button: HTMLButtonElement): void {
    this.headerActions.prepend(button);
  }

  toggle(): void {
    if (!this.open && performance.now() < this.toggleBlockedUntil) return;
    if (this.open) this.close();
    else {
      this.openTab(this.activeTab);
    }
  }

  close(): void {
    const wasOpen=this.open;
    this.closeItemActions();
    this.panel.style.display = 'none';
    this.backdrop.style.display='none';
    document.documentElement.classList.remove('elaris-journal-open');
    this.menuButton.setAttribute('aria-expanded', 'false');
    if(wasOpen){
      // Close sits over the top-right Menu toggle; swallow the rest of this tap (and a ghost click) so it only closes.
      this.toggleBlockedUntil=performance.now()+MENU_REOPEN_GUARD_MS;
      this.menuButton.style.pointerEvents='none';
      window.setTimeout(()=>{this.menuButton.style.pointerEvents='auto';},MENU_REOPEN_GUARD_MS);
      this.menuButton.focus({preventScroll:true});
    }
  }

  /** Add one of the existing gameplay panels to the shared menu popup. */
  registerTab(id: MenuTabId, label: string, content: HTMLElement, onActivate?: () => void): void {
    if (id === 'character') content.prepend(this.equipmentPanel.root);
    const button = uiButton(label, () => this.openTab(id));
    button.dataset.menuTab=id;
    const copy=div({});copy.className='elaris-menu-nav-copy';
    const name=document.createElement('span');name.textContent=label;
    const detail=document.createElement('small');detail.textContent=TAB_ART[id].description;detail.setAttribute('aria-hidden','true');
    copy.append(name,detail);
    const badge=attentionBadge();badge.dataset.tabBadge=id;
    button.replaceChildren(createUiIcon(TAB_ART[id].icon,22),copy,badge);
    Object.assign(button.style, {
      flex: '0 0 auto', minWidth: '64px', minHeight: '42px', padding: '6px 8px', fontSize: '12px',
      background: 'rgba(30,48,37,0.94)',
    });
    button.setAttribute('role', 'tab');
    button.id=`game-menu-${id}-tab`;button.tabIndex=-1;
    content.setAttribute('role', 'tabpanel');
    content.id ||= `game-menu-${id}-view`;
    content.setAttribute('aria-labelledby',button.id);button.setAttribute('aria-controls',content.id);
    content.classList.add('elaris-menu-content');content.dataset.menuView=id;
    content.style.position = 'static';
    content.style.width = 'auto';
    content.style.maxHeight = 'none';
    content.style.height = 'calc(100% - 104px)';
    content.style.boxSizing = 'border-box';
    content.style.margin = '0';
    content.style.padding = id === 'bag' ? '0' : '12px 2px 2px';
    content.style.border = '0';
    content.style.borderRadius = '0';
    content.style.boxShadow = 'none';
    content.style.background = 'transparent';
    content.style.overflowY = 'auto';
    content.style.overscrollBehavior = 'contain';
    content.style.touchAction = 'pan-y';
    content.style.setProperty('-webkit-overflow-scrolling', 'touch');
    content.style.display = 'none';
    if (content.parentElement !== this.panel) this.panel.appendChild(content);
    this.tabs.appendChild(button);
    this.tabViews.set(id, { label,button,badge, content, onActivate });
    this.paintTabBadge(id);
    for (const tabId of TAB_ORDER) {
      const tab = this.tabViews.get(tabId);
      if (tab) this.tabs.appendChild(tab.button);
    }
  }

  /**
   * Mark how many things on a tab are waiting for the player (rewards to
   * collect, points to spend). Called every HUD frame, so it only touches the
   * DOM when a count actually changes.
   */
  setTabBadge(id: MenuTabId, count: number): void {
    const next = Math.max(0, Math.floor(count));
    if ((this.badgeCounts.get(id) ?? 0) === next) return;
    if (next === 0) this.badgeCounts.delete(id);
    else this.badgeCounts.set(id, next);
    this.paintTabBadge(id);
    let total = 0;
    for (const value of this.badgeCounts.values()) total += value;
    paintBadge(this.menuBadge, total);
    if (total > 0) this.menuButton.setAttribute('aria-description', `${total} waiting`);
    else this.menuButton.removeAttribute('aria-description');
  }

  private paintTabBadge(id: MenuTabId): void {
    const tab = this.tabViews.get(id);
    if (!tab) return;
    const count = this.badgeCounts.get(id) ?? 0;
    paintBadge(tab.badge, count);
    if (count > 0) tab.button.setAttribute('aria-description', `${count} waiting`);
    else tab.button.removeAttribute('aria-description');
  }

  /** Open the popup directly to a tab; calling it for the active open tab toggles it closed. */
  toggleTab(id: MenuTabId): void {
    if (this.open && this.activeTab === id) this.close();
    else this.openTab(id);
  }

  openTab(id: MenuTabId): void {
    const next = this.tabViews.get(id);
    if (!next) return;
    this.actions.onOpened();
    const wasOpen=this.open;
    this.activeTab = id;
    this.panel.style.display = 'grid';this.backdrop.style.display='block';
    document.documentElement.classList.add('elaris-journal-open');
    this.menuButton.setAttribute('aria-expanded', 'true');
    this.heading.textContent = next.label;
    this.subtitle.textContent=TAB_ART[id].description;
    this.refreshIdentity();
    this.slotCount.style.display = id === 'bag' ? '' : 'none';
    for (const [tabId, tab] of this.tabViews) {
      const selected = tabId === id;
      tab.content.style.display = selected ? 'block' : 'none';
      tab.button.setAttribute('aria-selected', selected ? 'true' : 'false');
      tab.button.tabIndex=selected?0:-1;
      tab.button.style.background = selected ? '#2f6b43' : 'rgba(30,48,37,0.94)';
      tab.button.style.borderColor = selected ? '#ffe08a' : 'rgba(255,255,255,0.16)';
    }
    next.button.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    this.equipmentPanel.refresh();
    next.onActivate?.();
    if(!wasOpen)next.button.focus({preventScroll:true});
  }

  private readonly updateNavOrientation=():void=>{
    this.tabs.setAttribute('aria-orientation',window.innerWidth>700||(window.innerWidth>window.innerHeight&&window.innerHeight<=500)?'vertical':'horizontal');
  };

  private readonly onKeyDown=(event:KeyboardEvent):void=>{
    if(!this.open)return;
    if(event.key==='Escape'){
      event.preventDefault();event.stopPropagation();
      if(this.actionOverlay)this.closeItemActions();else this.close();return;
    }
    if(event.target instanceof HTMLElement&&event.target.closest('[role="tab"]')&&['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'].includes(event.key)){
      event.preventDefault();event.stopPropagation();
      const ids=TAB_ORDER.filter(id=>this.tabViews.has(id)),index=ids.indexOf(this.activeTab);
      const step=event.key==='ArrowDown'||event.key==='ArrowRight'?1:-1;
      const id=ids[event.key==='Home'?0:event.key==='End'?ids.length-1:(index+step+ids.length)%ids.length]!;
      this.openTab(id);this.tabViews.get(id)!.button.focus({preventScroll:true});return;
    }
    if(event.key==='Tab'){
      const container=this.actionOverlay??this.panel;
      const controls=Array.from(container.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]'))
        .filter(element=>element.getClientRects().length>0&&element.tabIndex>=0);
      const first=controls[0],last=controls.at(-1);if(!first||!last)return;
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
  };

  private refreshIdentity():void {
    const level=`Level ${this.state.player.level}`,coins=`Gold ${this.state.coins.toLocaleString('en-US')}`;
    const location=`${this.state.currentArea.name} · ${Math.floor(this.state.player.x/16)}, ${Math.floor(this.state.player.y/16)}`;
    if(this.identityLevel.textContent!==level)this.identityLevel.textContent=level;
    if(this.identityCoins.textContent!==coins)this.identityCoins.textContent=coins;
    if(this.location.textContent!==location)this.location.textContent=location;
  }

  /** Rebuild the grid from state; cheap at INVENTORY_SLOTS cells. */
  refresh(): void {
    this.equipmentPanel.refresh();
    if (!this.open) return;
    this.refreshIdentity();
    const currentWeight = bagWeightHundredths(this.state);
    const capacity = effectiveBagCapacityHundredths(this.state);
    const summary = `${usedInventorySlots(this.state)}/${INVENTORY_SLOTS} slots · Weight ${formatWeight(currentWeight)}/${formatWeight(capacity)}`;
    if (this.slotCount.textContent !== summary) {
      this.slotCount.textContent = summary;
      this.slotCount.style.color = isBagOverweight(this.state) ? '#ff9b7b' : '';
      this.slotCount.style.setProperty('--weight', Math.min(100,100*currentWeight/Math.max(1,capacity))+'%');
    }
    const entries=inventorySlotEntries(this.state);
    const signature=JSON.stringify([entries,entries.map(entry=>entry.kind==='resource'?bagItemWeightHundredths(this.state,entry.resource):0)]);
    if(signature===this.inventorySignature)return;
    this.inventorySignature=signature;
    this.grid.textContent = '';
    for (const entry of entries) {
      if (entry.kind === 'resource') {
        const cell = this.cell('button') as HTMLButtonElement;
        cell.dataset.itemKind='resource';
        cell.dataset.resource=entry.resource;
        const icon=createUiIcon(RESOURCE_ART[entry.resource]??'bag',32);
        cell.setAttribute('aria-label', `${BAG_ITEM_LABELS[entry.resource]} stack, ${entry.amount}`);
        cell.addEventListener('click', (event) => {
          event.stopPropagation();
          this.openItemActions(entry.resource, entry.stackIndex, entry.amount);
        });
        const name = div({ fontSize: '12px', fontWeight: '600' });
        name.textContent = BAG_ITEM_LABELS[entry.resource];
        const amount = div({ fontSize: '12px', opacity: '0.8' });
        const totalWeight = entry.amount * bagItemWeightHundredths(this.state, entry.resource);
        amount.textContent = `×${entry.amount} · Weight ${formatWeight(totalWeight)}`;
        name.className='elaris-slot-name';amount.className='elaris-slot-amount';
        cell.append(icon,name, amount);
      } else if (entry.kind === 'equipment') {
        const definition = equipmentDefinition(entry.item.definitionId);
        const cell = this.cell('button') as HTMLButtonElement;
        cell.dataset.itemKind = 'equipment';
        cell.dataset.quality = definition.quality;
        cell.setAttribute('aria-label', `${definition.name}, ${EQUIPMENT_SLOT_LABELS[definition.slot]}, ${definition.quality}`);
        cell.style.borderColor = definition.quality === 'rare' ? '#b99be4' : definition.quality === 'uncommon' ? '#91bd83' : '#a2ab93';
        const icon = createUiIcon('character', 32);
        const name = div({ fontSize: '12px', fontWeight: '600' }); name.textContent = definition.name;
        const hint = div({ fontSize: '10px', opacity: '0.8' }); hint.textContent = `${EQUIPMENT_SLOT_LABELS[definition.slot]} · Compare / equip`;
        cell.append(icon, name, hint);
        cell.addEventListener('click', () => { this.equipmentPanel.selectItem(entry.item); this.openTab('character'); });
      } else if (entry.kind === 'blueprint') {
        // Unregistered, so it reads as cargo rather than as knowledge: the
        // name is plain, and the cell says what it is still waiting for.
        const cell = this.cell('button') as HTMLButtonElement;
        cell.dataset.itemKind='blueprint';
        cell.style.borderColor = '#ffd18a';
        const name = entry.carried.blueprintId.replace(/-/g, ' ');
        cell.setAttribute('aria-label', `Blueprint: ${name}, unregistered`);
        cell.addEventListener('click', (event) => {
          event.stopPropagation();
          this.openBlueprintActions(entry.carried.instanceId, name);
        });
        const icon = div({ display: 'grid', placeItems: 'center', lineHeight: '1' });
        setUiIcon(icon, 'blueprint', 20);
        const label = div({ fontSize: '11px', fontWeight: '600', textTransform: 'capitalize' });
        label.textContent = name;
        const hint = div({ fontSize: '10px', opacity: '0.8', color: '#ffd18a' });
        hint.textContent = 'Register at a workbench';
        cell.append(icon, label, hint);
      } else if (entry.kind === 'tool') {
        const cell = this.cell('button') as HTMLButtonElement;
        const { tool, equipped } = entry;
        cell.dataset.itemKind='tool';cell.dataset.equipped=String(equipped);
        cell.style.borderColor = equipped ? '#ffe08a' : 'rgba(255,255,255,0.16)';
        // A tool cell opens the same action card a resource stack does, so it is
        // a menu button rather than the equip toggle it used to be.
        cell.setAttribute('aria-haspopup', 'dialog');
        cell.setAttribute(
          'aria-label',
          `${toolDefinition(tool.definitionId).displayName} ${tool.durability}/${tool.maxDurability}${equipped ? ', equipped' : ''}`,
        );
        cell.addEventListener('click', (event) => {
          event.stopPropagation();
          this.openToolActions(tool);
        });
        const icon = div({ display: 'grid', placeItems: 'center', lineHeight: '1' });
        setUiIcon(icon, toolDefinition(tool.definitionId).kind, 34);
        const name=div({});name.className='elaris-slot-name';name.textContent=toolDefinition(tool.definitionId).displayName;
        const bar = div({
          width: '80%',
          height: '4px',
          marginTop: '5px',
          borderRadius: '2px',
          background: 'rgba(255,255,255,0.14)',
          overflow: 'hidden',
        });
        const ratio = tool.durability / tool.maxDurability;
        const fill = div({
          width: `${Math.round(ratio * 100)}%`,
          height: '100%',
          borderRadius: '2px',
          background: durabilityColor(ratio),
        });
        bar.appendChild(fill);
        bar.className='elaris-slot-durability';cell.append(icon,name,bar);
      } else {
        const cell = this.cell('div');
        cell.dataset.itemKind='empty';cell.setAttribute('aria-hidden','true');
        cell.style.opacity = '0.35';
      }
    }
  }

  private cell(tag: 'div' | 'button'): HTMLElement {
    const cell = document.createElement(tag);
    cell.className='elaris-inventory-slot';
    Object.assign(cell.style, {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      aspectRatio: '1',
      padding: '2px',
      border: '1px solid rgba(255,255,255,0.16)',
      borderRadius: '9px',
      color: '#e8f0ea',
      background: 'rgba(30,48,37,0.94)',
      font: '600 12px system-ui, sans-serif',
      cursor: tag === 'button' ? 'pointer' : 'default',
      touchAction: 'manipulation',
    } satisfies Partial<CSSStyleDeclaration>);
    this.grid.appendChild(cell);
    return cell;
  }

  private openItemActions(resource: ResourceId, stackIndex: number, amount: number): void {
    this.closeItemActions();
    const overlay = div({
      position: 'absolute', inset: '0', zIndex: '4', display: 'grid', placeItems: 'center',
      padding: '18px', background: 'rgba(3,8,5,0.72)', borderRadius: '12px',
    });
    overlay.classList.add('elaris-item-backdrop');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', `${BAG_ITEM_LABELS[resource]} stack actions`);
    const card = div({
      width: 'min(320px, 100%)', padding: '18px', borderRadius: '12px',
      background: '#13271a', border: '1px solid rgba(255,255,255,0.2)',
      boxShadow: '0 8px 30px rgba(0,0,0,0.55)', boxSizing: 'border-box',
    });
    card.classList.add('elaris-item-card');
    const title = document.createElement('strong');
    title.textContent = `${BAG_ITEM_LABELS[resource]} ×${amount}`;
    const actions = div({ display: 'grid', gap: '9px', marginTop: '14px' });
    const split = uiButton('Split Stack', () => this.showSplitPrompt(card, resource, stackIndex, amount));
    split.disabled = amount < 2;
    const drop = uiButton('Drop', () => {
      this.closeItemActions();
      this.actions.onDropStack(resource, stackIndex);
    });
    drop.dataset.tone='danger';
    drop.style.background = '#71392f';
    const cancel = uiButton('Cancel', () => this.closeItemActions());
    // Food and snares are used straight from the hotbar, mid-fight, so the
    // card offers to put them there.
    if (isHotbarItem(resource) && this.actions.onAssignHotbarItem) {
      const onBar = this.actions.isItemOnHotbar?.(resource) ?? false;
      const assign = uiButton(onBar ? 'On Hotbar' : 'Add to Hotbar', () => {
        this.closeItemActions();
        this.actions.onAssignHotbarItem?.(resource);
      });
      assign.disabled = onBar;
      actions.append(assign);
    }
    actions.append(split, drop, cancel);
    card.append(title, actions);
    overlay.appendChild(card);
    overlay.addEventListener('click', (event) => { if (event.target === overlay) this.closeItemActions(); });
    this.panel.appendChild(overlay);
    this.actionOverlay = overlay;
    (split.disabled?drop:split).focus();
  }

  /**
   * The tool popup, opened by tapping a tool cell — the same gesture and the
   * same card a resource stack uses, so one tap on anything in the Bag asks
   * what to do with it.
   *
   * Repair is priced carried-over-required and disabled when the bag is short,
   * exactly as the Craft panel priced it, so the button never fails on click.
   * Assign Hotbar is the counterpart to the bar's press-and-hold removal, and
   * the only way back onto the bar for a tool sitting past the fifth slot.
   */
  private openToolActions(tool: ToolInstance): void {
    this.closeItemActions();
    const definition = toolDefinition(tool.definitionId);
    const overlay = div({
      position: 'absolute', inset: '0', zIndex: '4', display: 'grid', placeItems: 'center',
      padding: '18px', background: 'rgba(3,8,5,0.72)', borderRadius: '12px',
    });
    overlay.classList.add('elaris-item-backdrop');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', `${definition.displayName} actions`);
    const card = div({
      width: 'min(320px, 100%)', padding: '18px', borderRadius: '12px',
      background: '#13271a', border: '1px solid rgba(255,255,255,0.2)',
      boxShadow: '0 8px 30px rgba(0,0,0,0.55)', boxSizing: 'border-box',
    });
    card.classList.add('elaris-item-card');
    const title = document.createElement('strong');
    const equipped = tool.instanceId === this.state.equippedToolId;
    title.textContent = `${definition.displayName}${equipped ? ' · equipped' : ''}`;
    const note = div({ marginTop: '6px', fontSize: '12px', opacity: '0.8' });
    note.textContent = `Durability ${tool.durability}/${tool.maxDurability}`;
    const actions = div({ display: 'grid', gap: '9px', marginTop: '14px' });

    const worn = tool.durability < tool.maxDurability;
    const cost = nextRepairCost(this.state, tool);
    const repair = uiButton(worn ? `Repair (${stockedCostText(this.state, cost)})` : 'Repair', () => {
      this.closeItemActions();
      this.actions.onRepairTool(tool.instanceId);
    });
    repair.disabled = !worn || !canAffordCost(this.state, cost);
    // Already-assigned tools keep the button on screen, disabled, so the card
    // answers "is this on my bar?" without the player having to go look.
    const onHotbar = this.actions.isOnHotbar?.(tool.instanceId) ?? false;
    const assign = uiButton(onHotbar ? 'On Hotbar' : 'Assign Hotbar', () => {
      this.closeItemActions();
      this.actions.onAssignHotbar?.(tool.instanceId);
    });
    assign.disabled = onHotbar || !this.actions.onAssignHotbar;
    const drop = uiButton('Drop', () => {
      this.closeItemActions();
      this.actions.onDropTool(tool.instanceId);
    });
    drop.dataset.tone='danger';
    drop.style.background = '#71392f';
    const cancel = uiButton('Cancel', () => this.closeItemActions());
    actions.append(repair, assign, drop, cancel);
    card.append(title, note, actions);
    overlay.appendChild(card);
    overlay.addEventListener('click', (event) => { if (event.target === overlay) this.closeItemActions(); });
    this.panel.appendChild(overlay);
    this.actionOverlay = overlay;
    ([repair, assign, drop].find((button) => !button.disabled) ?? cancel).focus();
  }

  /**
   * Put it down. Registering and scrapping live in the Workbench menu. Dropping is a real choice rather than a mistake:
   * it is how a trade is handed over, and how a player sheds the raider heat
   * when a run home has stopped being survivable.
   */
  private openBlueprintActions(instanceId: string, name: string): void {
    this.closeItemActions();
    const overlay = div({
      position: 'absolute', inset: '0', zIndex: '4', display: 'grid', placeItems: 'center',
      padding: '18px', background: 'rgba(3,8,5,0.72)', borderRadius: '12px',
    });
    overlay.classList.add('elaris-item-backdrop');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', `Blueprint actions: ${name}`);
    const card = div({
      width: 'min(320px, 100%)', padding: '18px', borderRadius: '12px',
      background: '#13271a', border: '1px solid rgba(255,255,255,0.2)',
      boxShadow: '0 8px 30px rgba(0,0,0,0.55)', boxSizing: 'border-box',
    });
    card.classList.add('elaris-item-card');
    const title = document.createElement('strong');
    title.textContent = name;
    title.style.textTransform = 'capitalize';
    const note = div({ marginTop: '6px', fontSize: '12px', opacity: '0.8' });
    note.textContent = 'Unregistered. The Hollow are drawn to it until it is filed at a workbench. '
      + 'Open a Workbench to register or scrap it. Tavi buys it anywhere.';
    const actions = div({ display: 'grid', gap: '9px', marginTop: '14px' });
    const drop = uiButton('Drop', () => {
      this.closeItemActions();
      this.actions.onDropBlueprint?.(instanceId);
    });
    drop.dataset.tone='danger';
    drop.style.background = '#71392f';
    const cancel = uiButton('Cancel', () => this.closeItemActions());
    actions.append(drop, cancel);
    card.append(title, note, actions);
    overlay.appendChild(card);
    overlay.addEventListener('click', (event) => { if (event.target === overlay) this.closeItemActions(); });
    this.panel.appendChild(overlay);
    this.actionOverlay = overlay;
    drop.focus();
  }

  private showSplitPrompt(card: HTMLDivElement, resource: ResourceId, stackIndex: number, amount: number): void {
    card.textContent = '';
    const label = document.createElement('label');
    label.textContent = `How many ${BAG_ITEM_LABELS[resource]} would you like to split?`;
    Object.assign(label.style, { display: 'block', fontWeight: '700', marginBottom: '10px' });
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '1';
    input.max = String(amount - 1);
    input.step = '1';
    input.value = String(Math.max(1, Math.floor(amount / 2)));
    input.setAttribute('aria-label', 'Split amount');
    Object.assign(input.style, {
      width: '100%', minHeight: '44px', padding: '8px 10px', boxSizing: 'border-box',
      borderRadius: '8px', border: '1px solid rgba(255,255,255,0.25)',
      background: '#08150d', color: '#e8f0ea', font: '16px system-ui, sans-serif',
    });
    const actions = div({ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '9px', marginTop: '12px' });
    const confirm = uiButton('Split', () => {
      const splitAmount = Number(input.value);
      if (!Number.isInteger(splitAmount) || splitAmount < 1 || splitAmount >= amount) {
        input.setCustomValidity(`Enter a whole number from 1 to ${amount - 1}`);
        input.reportValidity();
        return;
      }
      this.closeItemActions();
      this.actions.onSplitStack(resource, stackIndex, splitAmount);
    });
    const cancel = uiButton('Cancel', () => this.closeItemActions());
    actions.append(confirm, cancel);
    card.append(label, input, actions);
    input.focus();
    input.select();
  }

  private closeItemActions(): void {
    const hadOverlay=this.actionOverlay!==null;
    this.actionOverlay?.remove();
    this.actionOverlay = null;
    if(hadOverlay)this.tabViews.get(this.activeTab)?.button.focus({preventScroll:true});
  }

  destroy(): void {
    if(this.open)document.documentElement.classList.remove('elaris-journal-open');
    window.removeEventListener('resize',this.updateNavOrientation);
    this.root.remove();
  }
}
