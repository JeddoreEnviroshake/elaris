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
import { RESOURCE_ART } from './resourceArt';
import { characterPortrait } from './portraits';
import { createFullscreenControl } from './fullscreenControl';
import { createGraphicsControl } from './graphicsControl';
import { createSoundControl } from './soundControl';
import { setKeyHint } from './inputModality';
import { MenuSearchBar } from './menuSearch';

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
  /** Settings → Replay tutorial (tutorial-plan.md): start the opening tutorial again. */
  onReplayTutorial?: () => void;
  /** Durably save this world right now; resolves to the message to show. */
  onSaveNow?: () => Promise<string>;
}

export type MenuTabId = 'settings' | 'codex' | 'bag' | 'equipment' | 'craft' | 'build' | 'blueprints' | 'quests' | 'creatures' | 'character' | 'shelter' | 'paddock' | 'supply-run' | 'garden' | 'goals' | 'restoration' | 'magic' | 'runes';

interface MenuTab {
  label:string;
  button: HTMLButtonElement;
  badge: HTMLSpanElement;
  content: HTMLElement;
  onActivate: (() => void) | undefined;
}

const TAB_ART:Record<MenuTabId,{icon:UiIconName;description:string}>={
  settings:{icon:'gear',description:'Save, fullscreen, sound & graphics'},
  codex:{icon:'quest',description:'Discoveries, uses & creature foods'},
  restoration:{icon:'shelter',description:'Bring the people of Elaris home'},
  magic:{icon:'staff',description:'Spell slots, spells & levels'},
  runes:{icon:'mana',description:'Unlock runes & see their levels'},
  bag:{icon:'bag',description:'Equipment & supplies'},equipment:{icon:'crest',description:'Wear, compare & craft gear'},craft:{icon:'craft',description:'Tools, equipment & supplies'},build:{icon:'build',description:'Structures, furniture & workstations'},
  blueprints:{icon:'blueprint',description:'Your collected knowledge'},quests:{icon:'quest',description:'Stories worth following'},
  creatures:{icon:'creature',description:'Wild hearts, shared paths'},character:{icon:'character',description:'Grow into your journey'},
  shelter:{icon:'shelter',description:'A place to weather the Whiteout'},paddock:{icon:'creature',description:'A home for your companions'},
  'supply-run':{icon:'compass',description:'Beyond the town gates'},garden:{icon:'garden',description:'A little care takes root'},
  goals:{icon:'crest',description:'Optional goals for every trade'},
};
export type MenuGroupId = 'bag' | 'make' | 'magic' | 'journal' | 'companions' | 'settings';

interface MenuGroup {
  id: MenuGroupId;
  label: string;
  icon: UiIconName;
  description: string;
  /** Sections in the order their sub-tabs appear; the first is the default. */
  sections: readonly MenuTabId[];
}

/**
 * The sidebar shows six groups instead of fifteen tabs. A group with more
 * than one section shows its sections as a row of sub-tabs above the page.
 */
export const MENU_GROUPS: readonly MenuGroup[] = [
  { id: 'bag', label: 'Bag', icon: 'bag', description: 'Items, gear & stats', sections: ['bag', 'equipment', 'character'] },
  { id: 'make', label: 'Make', icon: 'craft', description: 'Craft, build & blueprints', sections: ['craft', 'build', 'blueprints'] },
  { id: 'magic', label: 'Magic', icon: 'staff', description: 'Spells & runes', sections: ['magic', 'runes'] },
  { id: 'journal', label: 'Journal', icon: 'quest', description: 'Quests, Elaris & discoveries', sections: ['quests', 'shelter', 'supply-run', 'garden', 'goals', 'restoration', 'codex'] },
  { id: 'companions', label: 'Companions', icon: 'creature', description: 'Creatures & paddock', sections: ['creatures', 'paddock'] },
  { id: 'settings', label: 'Settings', icon: 'gear', description: 'Save, fullscreen, sound & graphics', sections: ['settings'] },
];

const GROUP_OF = new Map<MenuTabId, MenuGroup>(MENU_GROUPS.flatMap((group) => group.sections.map((section) => [section, group] as const)));

/** Sub-tab labels that would otherwise repeat their group's name. */
const SECTION_LABELS: Partial<Record<MenuTabId, string>> = { bag: 'Items', magic: 'Spells' };

interface MenuGroupView {
  button: HTMLButtonElement;
  badge: HTMLSpanElement;
}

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

/** Desktop controls, listed in Settings. Keep in step with WorldScene.setupInput and three/mouseLook.ts. */
export const KEYBOARD_REFERENCE: readonly (readonly [string, string])[] = [
  ['Click the world', 'Capture the mouse to look around · Esc lets go'],
  ['Left click', 'Act, like E (hold to keep going)'],
  ['Right click', 'Cast the selected spell'],
  ['Middle click', 'Lock onto what is under the crosshair'],
  ['Hold Alt', 'Free the cursor to click the screen · let go to look again'],
  ['Scroll wheel', 'Zoom · out of first person into third, back in to return'],
  ['W A S D / arrows', 'Move · Shift toggles sprint · Space jumps'],
  ['E', 'Act on what is ahead'],
  ['1–5 · 0', 'Hotbar slots (tools or items) · bare hands'],
  ['6–9', 'Spell runes'],
  ['Tab', 'Switch the hotbar: Tools, Magic, Items'],
  ['F', 'Throw a snare'],
  ['G', 'Close a temple sign · collect a finished quest\u2019s reward'],
  ['V', 'Switch first / third person'],
  ['I · C · B', 'Bag · Make'],
  ['M', 'World map'],
  ['J', 'Journal'],
  ['K', 'Magic'],
  ['P', 'Companions'],
  ['Left click · R · Z', 'Building: place at the crosshair · rotate · undo'],
  ['Q · Right click · Esc', 'Building: leave build mode'],
];

function keyboardReference(): HTMLElement[] {
  const heading = document.createElement('h2');
  heading.textContent = 'Keyboard & mouse';
  const list = document.createElement('dl');
  list.dataset.keyboardReference = '';
  Object.assign(list.style, { display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '4px 14px', maxWidth: '520px', margin: '0' });
  for (const [keys, action] of KEYBOARD_REFERENCE) {
    const term = document.createElement('dt');
    term.textContent = keys;
    Object.assign(term.style, { fontWeight: '700', whiteSpace: 'nowrap' });
    const detail = document.createElement('dd');
    detail.textContent = action;
    detail.style.margin = '0';
    list.append(term, detail);
  }
  return [heading, list];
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
  private readonly groupViews = new Map<MenuGroupId, MenuGroupView>();
  /** The section each group reopens to: the one the player last used there. */
  private readonly groupSection = new Map<MenuGroupId, MenuTabId>();
  /** Holds the sub-tab row and every section page, in the menu's body area. */
  private readonly body: HTMLDivElement;
  private readonly subnav: HTMLDivElement;
  /** Things waiting on the player per tab; the Menu button shows their sum. */
  private readonly badgeCounts = new Map<MenuTabId, number>();
  /** Pages left out of their group's sub-tabs for now (setTabHidden). */
  private readonly hiddenTabs = new Set<MenuTabId>();
  private readonly menuBadge: HTMLSpanElement;
  private readonly backdrop:HTMLDivElement;
  private readonly subtitle:HTMLDivElement;
  private readonly headerActions: HTMLDivElement;
  private readonly identityLevel:HTMLSpanElement;
  private readonly identityCoins:HTMLSpanElement;
  private activeTab: MenuTabId = 'bag';
  /** The tap that closes the menu must never land on the Menu toggle beneath it and reopen it. */
  private toggleBlockedUntil = 0;
  private actionOverlay: HTMLDivElement | null = null;
  private inventorySignature='';
  /** Search and kind chips over the bag grid. */
  private readonly bagSearch: MenuSearchBar;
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
    this.menuButton.dataset.tutorialGate = 'menu';
    setKeyHint(this.menuButton, 'I');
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

    const kind=(id:string)=>(entry:HTMLElement)=>entry.dataset.itemKind===id;
    this.bagSearch=new MenuSearchBar('Bag',()=>this.grid,[
      {id:'materials',label:'Materials',test:kind('resource')},
      {id:'tools',label:'Tools',test:kind('tool')},
      {id:'gear',label:'Gear',test:kind('equipment')},
      {id:'blueprints',label:'Blueprints',test:kind('blueprint')},
    ]);
    this.bagContent.append(bagSummary,this.bagSearch.element,this.grid,this.bagSearch.emptyNote);
    // Save and Quit live at the top of the Settings page so every page gets the full height.
    const gameActions=div({display:'flex',flexWrap:'wrap',alignItems:'center',gap:'8px',marginBottom:'18px'});
    gameActions.dataset.menuGameActions='';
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
      gameActions.append(save);
    }
    if (this.actions.onReplayTutorial) {
      const replay = uiButton('Replay tutorial', () => { this.close(); this.actions.onReplayTutorial?.(); });
      replay.dataset.replayTutorial = '';
      gameActions.append(replay);
    }
    if (this.actions.onQuitToMenu) {
      const quit = uiButton('Quit to Menu', () => { void this.actions.onQuitToMenu?.(); });
      gameActions.append(quit);
    }
    this.subnav = div({});
    this.subnav.className = 'elaris-menu-subnav';
    this.subnav.setAttribute('role', 'tablist');
    this.subnav.setAttribute('aria-label', 'Pages');
    this.subnav.setAttribute('aria-orientation', 'horizontal');
    this.body = div({});
    this.body.className = 'elaris-menu-body';
    this.body.append(this.subnav, this.bagContent);
    this.panel.append(header, this.tabs, this.body);
    this.root.append(this.menuButton,this.backdrop,this.panel);
    parent.appendChild(this.root);
    this.registerTab('bag', 'Bag', this.bagContent, () => this.refresh());
    this.registerTab('equipment', 'Equipment', this.equipmentPanel.root, () => this.equipmentPanel.refresh());
    const settings = div({});
    const graphicsHeading = document.createElement('h2'); graphicsHeading.textContent = 'Graphics';
    const graphicsHint = document.createElement('p');
    graphicsHint.textContent = 'Automatic chooses Performance when software rendering is detected. Choose Performance on slower computers for a softer world image, simpler effects and up to 30 FPS. Interface text, controls and gameplay stay the same.';
    Object.assign(graphicsHint.style, { lineHeight: '1.6', maxWidth: '520px' });
    const displayHeading = document.createElement('h2'); displayHeading.textContent = 'Display';
    const soundHeading = document.createElement('h2'); soundHeading.textContent = 'Sound';
    if (gameActions.childElementCount) {
      const gameHeading = document.createElement('h2'); gameHeading.textContent = 'Game';
      settings.append(gameHeading, gameActions);
    }
    settings.append(displayHeading, createFullscreenControl(), soundHeading, createSoundControl(), graphicsHeading, createGraphicsControl(), graphicsHint);
    // Keyboard and mouse reference; phones never see a keyboard, so only fine pointers get it.
    if (window.matchMedia?.('(pointer: fine)').matches) settings.append(...keyboardReference());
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
      // Focus goes back to the world, never to Menu: a focused button would take Space from the jump.
      const focused=document.activeElement;
      if(focused instanceof HTMLElement&&this.panel.contains(focused))focused.blur();
    }
  }

  /** Add one of the existing gameplay panels to the shared menu popup. */
  registerTab(id: MenuTabId, label: string, content: HTMLElement, onActivate?: () => void): void {
    const group = GROUP_OF.get(id)!;
    this.ensureGroup(group);
    const subLabel = SECTION_LABELS[id] ?? label;
    const button = uiButton(subLabel, () => this.openTab(id));
    button.dataset.menuTab=id;
    button.classList.add('elaris-menu-subtab');
    const name=document.createElement('span');name.textContent=subLabel;
    const badge=attentionBadge();badge.dataset.tabBadge=id;
    button.replaceChildren(createUiIcon(TAB_ART[id].icon,16),name,badge);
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
    if (content.parentElement !== this.body) this.body.appendChild(content);
    this.tabViews.set(id, { label,button,badge, content, onActivate });
    this.paintTabBadge(id);
    for (const g of MENU_GROUPS) for (const tabId of g.sections) {
      const tab = this.tabViews.get(tabId);
      if (tab) this.subnav.appendChild(tab.button);
    }
  }

  /**
   * Put a walkthrough into the slot its page left for it (`data-guide-slot`),
   * so the page's quests stay above it. A page nobody registered yet becomes
   * the walkthrough's own tab.
   */
  mountGuide(id: MenuTabId, label: string, guide: HTMLElement, onActivate: () => void, place: 'guide' | 'board' = 'guide'): void {
    const tab = this.tabViews.get(id);
    const slot = tab?.content.querySelector<HTMLElement>(`[data-${place}-slot]`);
    if (!tab || !slot) { this.registerTab(id, label, guide, onActivate); return; }
    slot.replaceChildren(guide);
    const activatePage = tab.onActivate;
    tab.onActivate = () => { activatePage?.(); onActivate(); };
  }

  /** Leave a page out of its group's sub-tabs until it means something; opening it directly still works. */
  setTabHidden(id: MenuTabId, hidden: boolean): void {
    if (this.hiddenTabs.has(id) === hidden) return;
    if (hidden) this.hiddenTabs.add(id); else this.hiddenTabs.delete(id);
    const tab = this.tabViews.get(id);
    if (tab && GROUP_OF.get(id) === GROUP_OF.get(this.activeTab)) tab.button.hidden = hidden && this.activeTab !== id;
  }

  /** The sidebar button for a group, created when its first section registers. */
  private ensureGroup(group: MenuGroup): void {
    if (this.groupViews.has(group.id)) return;
    const button = uiButton(group.label, () => this.openTab(this.groupSection.get(group.id) ?? this.firstSection(group)));
    button.dataset.menuGroup = group.id;
    const copy=div({});copy.className='elaris-menu-nav-copy';
    const name=document.createElement('span');name.textContent=group.label;
    const detail=document.createElement('small');detail.textContent=group.description;detail.setAttribute('aria-hidden','true');
    copy.append(name,detail);
    const badge=attentionBadge();badge.dataset.groupBadge=group.id;
    button.replaceChildren(createUiIcon(group.icon,22),copy,badge);
    Object.assign(button.style, {
      flex: '0 0 auto', minWidth: '64px', minHeight: '42px', padding: '6px 8px', fontSize: '12px',
      background: 'rgba(30,48,37,0.94)',
    });
    button.setAttribute('role', 'tab');
    button.id = `game-menu-group-${group.id}`;
    button.tabIndex = -1;
    button.setAttribute('aria-selected', 'false');
    this.groupViews.set(group.id, { button, badge });
    for (const g of MENU_GROUPS) {
      const view = this.groupViews.get(g.id);
      if (view) this.tabs.appendChild(view.button);
    }
  }

  private firstSection(group: MenuGroup): MenuTabId {
    return group.sections.find((id) => this.tabViews.has(id)) ?? group.sections[0]!;
  }

  private registeredSections(group: MenuGroup): MenuTabId[] {
    return group.sections.filter((id) => this.tabViews.has(id) && (!this.hiddenTabs.has(id) || id === this.activeTab));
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
    const group = GROUP_OF.get(id)!;
    const view = this.groupViews.get(group.id);
    if (!view) return;
    let groupCount = 0;
    for (const section of group.sections) groupCount += this.badgeCounts.get(section) ?? 0;
    paintBadge(view.badge, groupCount);
    if (groupCount > 0) view.button.setAttribute('aria-description', `${groupCount} waiting`);
    else view.button.removeAttribute('aria-description');
  }

  /** Open the popup directly to a tab; calling it for the active open tab toggles it closed. */
  toggleTab(id: MenuTabId): void {
    if (this.open && this.activeTab === id) this.close();
    else this.openTab(id);
  }

  /**
   * Open a page already narrowed to `query` through its own search bar (the
   * quest Go button: "Build Air Purifier" lands on the Air Purifier). A page
   * with no search bar just opens.
   */
  openTabSearching(id: MenuTabId, query = ''): void {
    this.openTab(id);
    const input = this.tabViews.get(id)?.content.querySelector<HTMLInputElement>('[data-menu-search-bar] input[type="search"]');
    if (!input) return;
    input.value = query;
    input.dispatchEvent(new Event('input'));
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
    const group = GROUP_OF.get(id)!;
    this.groupSection.set(group.id, id);
    const sections = this.registeredSections(group);
    const multi = sections.length > 1;
    this.heading.textContent = multi ? group.label : next.label;
    this.subtitle.textContent=TAB_ART[id].description;
    this.refreshIdentity();
    this.slotCount.style.display = id === 'bag' ? '' : 'none';
    for (const [groupId, view] of this.groupViews) {
      const selected = groupId === group.id;
      view.button.setAttribute('aria-selected', selected ? 'true' : 'false');
      view.button.tabIndex = selected ? 0 : -1;
      view.button.style.background = selected ? '#2f6b43' : 'rgba(30,48,37,0.94)';
      view.button.style.borderColor = selected ? '#ffe08a' : 'rgba(255,255,255,0.16)';
      const target = this.tabViews.get(this.groupSection.get(groupId) ?? this.firstSection(MENU_GROUPS.find((g) => g.id === groupId)!));
      if (target) view.button.setAttribute('aria-controls', target.content.id);
    }
    this.subnav.hidden = !multi;
    for (const [tabId, tab] of this.tabViews) {
      const selected = tabId === id;
      tab.content.style.display = selected ? 'block' : 'none';
      tab.button.hidden = GROUP_OF.get(tabId) !== group || (this.hiddenTabs.has(tabId) && !selected);
      tab.button.setAttribute('aria-selected', selected ? 'true' : 'false');
      tab.button.tabIndex=selected && multi?0:-1;
    }
    const groupButton = this.groupViews.get(group.id)!.button;
    groupButton.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    if (multi) next.button.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    this.equipmentPanel.refresh();
    next.onActivate?.();
    if(!wasOpen)groupButton.focus({preventScroll:true});
  }

  /** The tab that should hold focus for the open section: its sub-tab, or its group when it stands alone. */
  private focusTarget(): HTMLButtonElement | undefined {
    const tab = this.tabViews.get(this.activeTab);
    if (tab && !this.subnav.hidden) return tab.button;
    const group = GROUP_OF.get(this.activeTab);
    return group ? this.groupViews.get(group.id)?.button : undefined;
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
      const step=event.key==='ArrowDown'||event.key==='ArrowRight'?1:-1;
      const pick=<T,>(items:readonly T[],index:number):T=>items[event.key==='Home'?0:event.key==='End'?items.length-1:(index+step+items.length)%items.length]!;
      if(this.subnav.contains(event.target)){
        // Within a group's sub-tabs, arrows move between that group's pages.
        const ids=this.registeredSections(GROUP_OF.get(this.activeTab)!);
        const id=pick(ids,ids.indexOf(this.activeTab));
        this.openTab(id);this.tabViews.get(id)!.button.focus({preventScroll:true});return;
      }
      const groups=MENU_GROUPS.filter(group=>this.groupViews.has(group.id));
      const current=GROUP_OF.get(this.activeTab)!;
      const group=pick(groups,groups.indexOf(current));
      this.openTab(this.groupSection.get(group.id)??this.firstSection(group));
      this.groupViews.get(group.id)!.button.focus({preventScroll:true});return;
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
    if(this.identityLevel.textContent!==level)this.identityLevel.textContent=level;
    if(this.identityCoins.textContent!==coins)this.identityCoins.textContent=coins;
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
        cell.addEventListener('click', () => { this.equipmentPanel.selectItem(entry.item); this.openTab('equipment'); });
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
    // Empty slots step aside while searching; every filled one answers to its kind too.
    const KIND_WORDS:Record<string,string>={resource:'material',tool:'tool',equipment:'gear equipment',blueprint:'blueprint'};
    for(const cell of this.grid.children as HTMLCollectionOf<HTMLElement>){
      const kind=cell.dataset.itemKind??'empty';
      if(kind==='empty')cell.dataset.menuSearchHelp='';
      else cell.dataset.menuSearch=KIND_WORDS[kind]??'';
    }
    this.bagSearch.apply();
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
    if(hadOverlay)this.focusTarget()?.focus({preventScroll:true});
  }

  destroy(): void {
    if(this.open)document.documentElement.classList.remove('elaris-journal-open');
    window.removeEventListener('resize',this.updateNavOrientation);
    this.root.remove();
  }
}
