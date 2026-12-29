import { adminMenuEnabled } from '../config/adminAccess';
import { MAGIC_ABILITIES, magicAbility } from '../simulation/magicStatus';
import { AREA_SPELLS, AREA_SPELL_IDS } from '../content/spells';
import { EQUIPMENT, EQUIPMENT_BONUS_KEYS, EQUIPMENT_BONUS_LABELS, EQUIPMENT_CRAFT_RESOURCES, EQUIPMENT_SLOTS, EQUIPMENT_SLOT_LABELS, formatEquipmentBonus, type EquipmentBonuses } from '../content/equipment';
import { GLYPHS, GLYPH_IDS, glyphSummary } from '../content/glyphs';
import { MASTERWORKS, MASTERWORK_FIELDS, MASTERWORK_IDS, masterworkSummary } from '../content/masterworks';
import { MAX_WAND_CHARGES } from '../content/wands';
import { OLD_MODIFIERS_ENABLED, RUNES, RUNE_IDS, runeSummary } from '../content/runes';
import { CORE_MODIFIERS, modifierSummary, type CoreModifierId } from '../content/spellModifiers';
import { EQUIPMENT_BONUS_LIMIT } from '../simulation/admin';
import {
  AREA_THEME_IDS,
  BAG_ITEM_IDS, BAG_ITEM_LABELS, BAG_WEIGHT_SCALE, RAIDER_TARGET_PRIORITIES, RESOURCE_NODE_KINDS, STRIKE_TARGETS, STRUCTURE_FACILITY_IDS, TICKS_PER_SECOND,
  type StrikeTarget,
  TOOL_DEFINITIONS, TOOL_TIER_RANK, VARIANT_TOOL_GRADES, WALL_MATERIAL_IDS,
  variantToolGrade, type ToolDefinition,
} from '../config/balance';
import { CREATURE_DEFINITIONS } from '../content/creatures';
import {
  DANGER_ONBOARDING_THREATS, DANGER_ROTATION_THREATS, DANGER_THREAT_IDS, DANGER_THREAT_NAMES,
} from '../content/dangerThreats';
import { RAIDER_DEFINITIONS, raiderBounty } from '../content/raiders';
import { TILE_SIZE, WORLD_PX } from '../config/platform';
import type { GlobalBalanceService } from '../platform/globalBalance';
import {
  ATTRIBUTE_GAIN_FIELDS, ATTRIBUTE_GAIN_SCALE, ATTRIBUTE_IDS, ATTRIBUTE_LABELS, attributePointDetail,
} from '../simulation/characterProgression';
import { applyGameBalance, applyLocalAdminUpdate, createAdminDraft, validateGameBalance, type AdminDraft } from '../simulation/admin';
import { scaleByLevel } from '../simulation/enemyLevels';
import type { Facing, GameBalanceState, GameState, GatherableResourceId, RaidTargetPriority, RaiderTargetPriority } from '../simulation/state';
import { startDangerPhaseNow, survivalSchedule } from '../simulation/survivalCycle';
import {
  CAMERA_TENTHS_PER_DEGREE, ELARIS_CAMERA_DEFAULT_TENTHS, ELARIS_CAMERA_PITCH_RANGE, ELARIS_CAMERA_YAW_RANGE,
  cameraOrientationFromTenths,
  type ElarisCameraOrientation, type ElarisCameraTenths,
} from '../three/cameraControls';
import { BLUEPRINT_ITEM_IDS } from '../simulation/blueprintKnowledge';
import { applyAdminGrant, carryIntoDraft, snapshotDraftFields } from '../simulation/adminGive';
import { ADMIN_PRESETS, ADMIN_TELEPORTS, adminTeleport, applyAdminPreset } from '../simulation/adminPresets';
import type { AdminUpdateResult } from '../simulation/admin';
import { AdminGivePanel } from './adminGivePanel';
import { ADMIN_FIELD, ADMIN_HEADING, filterAdminFields, searchTerms } from './adminSearch';
import { div, uiButton, wireDisclosure } from './controls';
import type { InventoryPanel } from './inventoryPanel';

/** System-level controls the Admin menu hosts (previously top-of-screen chrome). */
export interface AdminSystemControls {
  /**
   * Preview the live 3D overworld camera while a Global Values slider moves.
   * The published angles are the authority; this only shows an edit in flight.
   */
  camera?: { set: (orientation: ElarisCameraOrientation) => void };
  /** Whether the service worker has precached the app for offline launch. */
  getOfflineReady?: () => boolean;
  /** Open the About/Diagnostics panel (build id, live metrics, save actions). */
  openDiagnostics?: () => void;
  /** The on-screen frame-time strip for checking stutter on a phone. */
  frameGraph?: { isOn: () => boolean; toggle: () => boolean };
  /** The flight test, on this device only: the name of the creature on loan, or null while off. */
  flightTest?: { mount: () => string | null; cycle: () => string | null };
  /** Wipe the save and restart the world from a fresh character. */
  resetGame?: () => void | Promise<void>;
  /** Save and close the current local session. */
  quitToMenu?: () => void | Promise<void>;
  /** Durably save the open world now; resolves to a short result label. */
  saveNow?: () => Promise<string>;
}

const GATHERABLE_RESOURCE_IDS: readonly GatherableResourceId[] = ['wood', 'stone', 'fiber', 'iron-ore', 'iron-ingot'];
const TARGET_LABELS: Readonly<Record<StrikeTarget, string>> = {
  tree: 'Tree → wood', stone: 'Stone → stone', metal: 'Metal → iron ore',
  plant: 'Plant → fiber', 'berry-bush': 'Berry Bush → fiber + berries',
  raider: 'Hollow (combat)', creature: 'Wild Creature (combat)',
  structure: 'Structure (walls, facilities)',
};

type AdminView = 'give' | 'local' | 'global';

const VIEW_LABELS: Readonly<Record<AdminView, string>> = { give: 'Give', local: 'Character', global: 'Balance' };

type BalanceCategoryId = 'stats' | 'spells' | 'tools' | 'gear' | 'creatures' | 'hollow' | 'danger' | 'world' | 'blueprints' | 'camera';

/** The Balance tab's sidebar, in the order it lists them. */
const BALANCE_CATEGORIES: readonly { id: BalanceCategoryId; label: string }[] = [
  { id: 'stats', label: 'Stats & levels' },
  { id: 'spells', label: 'Spells & magic' },
  { id: 'tools', label: 'Tools & combat' },
  { id: 'gear', label: 'Gear' },
  { id: 'creatures', label: 'Creatures' },
  { id: 'hollow', label: 'The Hollow' },
  { id: 'danger', label: 'Danger & raids' },
  { id: 'world', label: 'World' },
  { id: 'blueprints', label: 'Blueprint finds' },
  { id: 'camera', label: 'Camera' },
];

/** Where a change with no field of its own (a side effect of another edit) is listed. */
const BALANCE_KEY_CATEGORY: Readonly<Record<keyof GameBalanceState, BalanceCategoryId>> = {
  characterDefaults: 'stats', attributeGains: 'stats', levelUp: 'stats', bagWeight: 'stats',
  camera: 'camera', hands: 'tools', tools: 'tools', lightning: 'spells', spells: 'spells', runes: 'spells', modifiers: 'spells',
  masterworks: 'spells', wands: 'spells', spellLevels: 'spells', glyphs: 'spells', equipment: 'gear',
  objects: 'world', world: 'world', outlands: 'world', raiders: 'hollow', raid: 'danger', storm: 'danger',
  defense: 'danger', structures: 'danger', creatures: 'creatures', blueprints: 'blueprints',
};

type DraftPath = readonly string[];

/** A field the panel can compare with where it started and put back. */
interface TrackedField {
  label: string;
  category: BalanceCategoryId | 'character';
  /** Set for fields that edit one value in the draft; checkboxes over a list have none. */
  path?: DraftPath;
  read: (draft: AdminDraft) => unknown;
  write: (draft: AdminDraft, value: unknown) => void;
  format: (value: unknown) => string;
  /** Heading and card it sits under, captured while it is on screen, for the review list. */
  context: string;
}

interface BalanceChange { path: DraftPath; from: unknown; to: unknown }

/** Read reports go here: the path of the last plain value read through a tracked draft. */
const PATH = Symbol('draft path');

function readPath(root: unknown, path: DraftPath): unknown {
  let value = root;
  for (const key of path) {
    if (value === null || typeof value !== 'object') return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

function writePath(root: unknown, path: DraftPath, value: unknown): void {
  let parent = root as Record<string, unknown>;
  for (const key of path.slice(0, -1)) parent = parent[key] as Record<string, unknown>;
  const last = path[path.length - 1]!;
  if (value === undefined) delete parent[last];
  else parent[last] = structuredClone(value);
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Every value that differs, leaf by leaf. */
function diffValues(from: unknown, to: unknown, path: string[], out: BalanceChange[]): void {
  const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object';
  if (object(from) && object(to) && Array.isArray(from) === Array.isArray(to)) {
    for (const key of new Set([...Object.keys(from), ...Object.keys(to)])) diffValues(from[key], to[key], [...path, key], out);
  } else if (!same(from, to)) out.push({ path, from, to });
}

/** Save-backed, staged editor for authoritative character and equipment data. */
export class AdminPanel {
  private readonly root: HTMLDivElement;
  private readonly button: HTMLButtonElement;
  private readonly overlay: HTMLDivElement;
  private readonly panel: HTMLDivElement;
  private readonly content: HTMLDivElement;
  private readonly status: HTMLDivElement;
  private readonly pushButton: HTMLButtonElement;
  private readonly systemBar: HTMLDivElement;
  private cameraCard: HTMLElement | undefined;
  private readonly cameraSliders: ((tenths: ElarisCameraTenths) => void)[] = [];
  private readonly hiddenContent = new Map<HTMLElement, string>();
  private peekTimer: number | undefined;
  private peekSource: HTMLElement | undefined;
  private readonly nav = new Map<AdminView, HTMLButtonElement>();
  private draft: AdminDraft;
  /** What the draft started from, for Character's changed markers. Balance compares with the published values. */
  private baseline: AdminDraft;
  private activeView: AdminView = 'give';
  private readonly tracked = new Map<HTMLElement, TrackedField>();
  private lastRead: DraftPath | undefined;
  /** Where the section renderers append: the content box, or one Balance category. */
  private sink: HTMLElement;
  private renderingCategory: BalanceCategoryId | 'character' = 'character';
  private balanceCategory: BalanceCategoryId = 'stats';
  private changedOnly = false;
  private reviewing = false;
  private readonly categoryButtons = new Map<BalanceCategoryId, HTMLButtonElement>();
  private readonly categorySections = new Map<BalanceCategoryId, HTMLElement>();
  private changedToggle: HTMLButtonElement | undefined;
  private emptyNote: HTMLElement | undefined;
  private readonly givePanel: AdminGivePanel;
  private readonly searchInput: HTMLInputElement;
  private readonly searchCount: HTMLSpanElement;
  private readonly discardButton: HTMLButtonElement;
  private systemTimer: number | undefined;
  /** Titles of the cards left open, so a re-render does not close them. */
  private readonly openDetails = new Set<string>();
  private offlineDot: HTMLDivElement | undefined;
  private offlineLabel: HTMLSpanElement | undefined;
  private raidButton: HTMLButtonElement | undefined;
  private menu: InventoryPanel | undefined;
  private firebaseAccessCard: HTMLDivElement | undefined;

  constructor(
    parent: HTMLElement,
    private readonly state: GameState,
    /** Called after anything lands on the running game; `previousAreaKey` says where the character was. */
    private readonly onPushed: (previousAreaKey?: string) => void,
    private readonly globalBalance: GlobalBalanceService,
    private readonly system: AdminSystemControls = {},
  ) {
    this.draft = createAdminDraft(state);
    this.baseline = createAdminDraft(state);
    this.root = div({ position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '30' });
    this.button = uiButton('Admin', () => {
      this.menu?.close();
      this.toggle();
    });
    this.button.style.minHeight = '44px';
    this.button.style.background = 'rgba(99,56,32,0.96)';

    this.overlay = div({
      position: 'fixed', inset: '0', display: 'none', placeItems: 'center', padding: '12px',
      boxSizing: 'border-box', background: 'rgba(0,0,0,0.58)', pointerEvents: 'auto', zIndex: '1',
    });
    this.panel = div({
      display: 'flex', flexDirection: 'column', width: 'min(920px, 100%)', height: 'min(760px, 94vh)',
      border: '1px solid rgba(255,255,255,0.2)', borderRadius: '14px', overflow: 'hidden',
      boxShadow: '0 18px 60px rgba(0,0,0,0.55)', background: 'rgba(9,20,14,0.99)', color: '#e8f0ea',
      font: '14px system-ui, sans-serif',
    });
    this.panel.classList.add('elaris-panel');
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');
    this.panel.setAttribute('aria-label', 'Admin stat editor');
    wireDisclosure(this.button, this.panel, 'admin-panel');

    const title = document.createElement('strong');
    title.textContent = 'Admin';
    Object.assign(title.style, { fontSize: '17px', flex: '1' });
    const close = uiButton('Close', () => this.close());
    close.style.minHeight = '42px';
    const header = div({ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 14px', borderBottom: '1px solid rgba(255,255,255,0.12)' });
    header.append(title, close);

    this.systemBar = div({
      display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px',
      padding: '10px 14px 0',
    });
    const nav = div({ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', padding: '10px 14px 0' });
    for (const view of ['give', 'local', 'global'] as const) {
      const tab = uiButton(VIEW_LABELS[view], () => this.showView(view));
      tab.setAttribute('role', 'tab');
      tab.style.minHeight = '42px';
      this.nav.set(view, tab);
      nav.appendChild(tab);
    }
    const search = div({ display: 'flex' });
    search.dataset.adminSearch = '';
    this.searchInput = document.createElement('input');
    this.searchInput.type = 'search';
    this.searchInput.placeholder = 'Search items, spells, settings…';
    this.searchInput.autocomplete = 'off';
    this.searchInput.setAttribute('aria-label', 'Search Admin');
    this.searchInput.addEventListener('input', () => { this.applySearch(); this.content.scrollTop = 0; });
    this.searchCount = document.createElement('span');
    this.searchCount.setAttribute('role', 'status');
    search.append(this.searchInput, this.searchCount);
    this.givePanel = new AdminGivePanel(state, {
      apply: (grant, amount, mode) => this.act(() => applyAdminGrant(this.state, grant, amount, mode)),
      report: (message, ok) => this.setStatus(message, ok),
      searchValues: (view) => this.showView(view),
    });
    this.content = div({ flex: '1', overflowY: 'auto', overscrollBehavior: 'contain', padding: '12px 14px 18px' });
    this.sink = this.content;
    this.status = div({ flex: '1', minHeight: '20px', fontSize: '12px', lineHeight: '1.4', color: '#c9d6cc' });
    const reset = uiButton('Discard changes', () => {
      if (this.reviewing) {
        this.reviewing = false;
        this.render();
        this.setStatus(this.viewHint(), true);
        return;
      }
      this.resetDraft();
      // The camera previews unpublished angles live, so dropping the draft has
      // to put the world back on the published ones.
      this.previewCamera(this.draft.gameBalance.camera);
      this.render();
      this.setStatus('Staged changes discarded', true);
    });
    reset.style.background = '#4e514f';
    this.discardButton = reset;
    this.pushButton = uiButton('Push Character', () => { void this.push(); });
    this.pushButton.style.background = '#765d28';
    this.pushButton.style.fontWeight = '700';
    const footer = div({ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', borderTop: '1px solid rgba(255,255,255,0.12)', background: 'rgba(15,31,22,0.98)' });
    footer.append(this.status, reset, this.pushButton);
    // Hooks for the short-landscape layout in hudLayout.css, where the whole
    // panel scrolls as one so the editor is not squeezed into a sliver.
    this.panel.dataset.adminPanel = '';
    this.content.dataset.adminContent = '';
    footer.dataset.adminFooter = '';
    this.panel.append(header, this.systemBar, nav, search, this.givePanel.toolbar, this.content, footer);
    this.overlay.appendChild(this.panel);
    this.root.append(this.overlay);
    parent.appendChild(this.root);
    // Only a press that began outside the panel closes it: a camera slider moves
    // out from under the pointer, so its release can land out here.
    let pressedOutside = false;
    this.overlay.addEventListener('pointerdown', (event) => { pressedOutside = event.target === this.overlay; });
    this.overlay.addEventListener('click', (event) => { if (pressedOutside && event.target === this.overlay) this.close(); });
  }

  get open(): boolean { return this.overlay.style.display !== 'none'; }
  get worldPreviewActive(): boolean { return this.peekSource !== undefined; }

  attachToMenu(menu: InventoryPanel): void {
    this.menu = menu;
    if (adminMenuEnabled()) menu.addHeaderAction(this.button);
  }

  toggle(): void { if (this.open) this.close(); else this.openPanel(); }

  private resetDraft(): void {
    this.draft = createAdminDraft(this.state);
    this.baseline = createAdminDraft(this.state);
  }

  /**
   * Run something that lands on the running game at once (Give, presets,
   * teleport) and carry its change into the staged draft and its baseline, so
   * a later push cannot undo it and it never shows as a staged change.
   */
  private act(run: () => AdminUpdateResult): AdminUpdateResult {
    const area = this.state.currentArea.key;
    const before = snapshotDraftFields(this.state);
    const result = run();
    carryIntoDraft(this.draft, before, this.state);
    carryIntoDraft(this.baseline, before, this.state);
    if (result.ok) this.onPushed(area);
    return result;
  }

  private openPanel(): void {
    this.resetDraft();
    this.reviewing = false;
    this.overlay.style.display = 'grid';
    this.button.setAttribute('aria-expanded', 'true');
    this.render();
    this.setStatus(this.viewHint(), true);
    this.renderSystemBar();
    // Offline readiness settles after the panel opens, and the cycle phase moves
    // on its own; poll so both labels stay honest without reopening the panel.
    if (this.systemTimer === undefined) {
      this.systemTimer = window.setInterval(() => this.syncSystemBar(), 1000);
    }
    void this.globalBalance.waitForAuth().then(() => {
      if (this.open && this.activeView === 'global') this.renderFirebaseAccess();
    });
  }

  close(): void {
    this.setPeeking(false);
    // A camera angle dragged but never published was only ever a preview.
    this.previewCamera(this.state.gameBalance.camera);
    this.overlay.style.display = 'none';
    this.button.setAttribute('aria-expanded', 'false');
    if (this.systemTimer !== undefined) {
      window.clearInterval(this.systemTimer);
      this.systemTimer = undefined;
    }
  }

  /**
   * Build the system strip once: offline-readiness status and diagnostics.
   * (Start Raid lives in Character → Travel & world.) Built rather than re-rendered because the strip
   * refreshes on a one-second poll, and replacing a live button every second
   * would drop the press the user is in the middle of making.
   */
  private renderSystemBar(): void {
    if (this.systemBar.childElementCount > 0) { this.syncSystemBar(); return; }

    if (this.system.getOfflineReady) {
      const status = div({
        display: 'flex', alignItems: 'center', gap: '7px', flex: '1', minWidth: '140px',
        fontSize: '12px', color: '#c9d6cc',
      });
      this.offlineDot = div({ width: '9px', height: '9px', borderRadius: '50%', flex: '0 0 auto' });
      this.offlineLabel = document.createElement('span');
      status.append(this.offlineDot, this.offlineLabel);
      this.systemBar.appendChild(status);
    }

    if (this.system.openDiagnostics) {
      const openDiagnostics = this.system.openDiagnostics;
      const diagnostics = uiButton('Diagnostics', () => openDiagnostics());
      diagnostics.setAttribute('aria-label', 'App status and diagnostics');
      diagnostics.style.minHeight = '42px';
      diagnostics.style.background = 'rgba(30,48,37,0.94)';
      this.systemBar.appendChild(diagnostics);
    }
    if (this.system.frameGraph) {
      const control = this.system.frameGraph;
      const label = (on: boolean) => `Frame graph: ${on ? 'on' : 'off'}`;
      const button = uiButton(label(control.isOn()), () => {
        const on = control.toggle();
        button.textContent = label(on);
        button.setAttribute('aria-pressed', String(on));
      });
      button.dataset.frameGraphToggle = '';
      button.setAttribute('aria-pressed', String(control.isOn()));
      button.title = 'Show frame times, spikes and whether the CPU or GPU limits the frame';
      button.style.minHeight = '42px';
      button.style.background = 'rgba(30,48,37,0.94)';
      this.systemBar.appendChild(button);
    }
    if (this.system.flightTest) {
      const control = this.system.flightTest;
      const label = (mount: string | null) => `Flight test: ${mount ?? 'off'}`;
      const button = uiButton(label(control.mount()), () => {
        const mount = control.cycle();
        button.textContent = label(mount);
        button.setAttribute('aria-pressed', String(mount !== null));
      });
      button.dataset.flightTestToggle = '';
      button.setAttribute('aria-pressed', String(control.mount() !== null));
      button.title = 'Borrow a Quillfinch, then a Mistmoth, and fly it on this device';
      button.style.minHeight = '42px';
      button.style.background = 'rgba(30,48,37,0.94)';
      this.systemBar.appendChild(button);
    }
    this.syncSystemBar();
  }

  /** Refresh the strip's labels against state that moves on its own. */
  private syncSystemBar(): void {
    if (this.offlineDot && this.offlineLabel && this.system.getOfflineReady) {
      const ready = this.system.getOfflineReady();
      this.offlineDot.style.background = ready ? '#4cc07f' : '#c9a227';
      this.offlineLabel.textContent = ready ? 'Ready offline' : 'Online only';
    }
    if (this.raidButton?.isConnected) {
      const timer = survivalSchedule(this.state);
      const running = timer.phase === 'danger';
      const label = this.raidButton.querySelector('strong') ?? this.raidButton;
      label.textContent = timer.openingPhase !== null ? 'Finish Whiteout Lesson First' : running ? 'Raid Running' : 'Start Raid Now';
      this.raidButton.disabled = running || timer.openingPhase !== null;
      this.raidButton.style.background = running ? 'rgba(30,48,37,0.94)' : '#8a3a2a';
    }
  }

  /**
   * Camera angle as a Global Value: how the game is framed is one decision for
   * everyone, published with the rest of the balance rather than kept per
   * device. Edits preview live so the tilt can be judged, but only a publish
   * makes them the angle every client loads.
   */
  private renderCameraValues(): void {
    const camera = this.draft.gameBalance.camera;
    this.sink.append(this.heading('Camera angle (3D world)'));

    const card = div({
      display: 'grid', gap: '10px', padding: '11px 12px', borderRadius: '11px',
      border: '1px solid rgba(255,255,255,0.14)', background: 'rgba(20,38,28,0.97)',
    });
    this.cameraCard = card;
    const title = div({ display: 'flex', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' });
    const reset = uiButton('Reset', () => {
      camera.yawTenths = ELARIS_CAMERA_DEFAULT_TENTHS.yawTenths;
      camera.pitchTenths = ELARIS_CAMERA_DEFAULT_TENTHS.pitchTenths;
      this.previewCamera(camera);
      this.syncCameraSliders();
      this.refreshChanges();
      this.setStatus('Camera angle staged at the default tilt — publish to apply it everywhere', true);
    });
    reset.dataset.testid = 'admin-camera-reset';
    reset.style.minHeight = '36px';
    reset.style.background = 'rgba(30,48,37,0.94)';

    const help = div({ flex: '1', minWidth: '200px', fontSize: '12px', lineHeight: '1.45', opacity: '0.78' });
    help.textContent = 'How far the camera sits around and above the character, for every player. '
      + 'Side angle is the tilt you feel walking left or right — 0° looks straight down the map so the view slides flat across, '
      + 'and the default 20° is what makes the world lean. Higher overhead angle is closer to top-down. '
      + 'Dragging previews the angle on this screen; Publish Global Values sends it to every client.';

    title.append(help, reset);
    card.append(title);
    card.appendChild(this.cameraSlider(
      'Side angle (left/right tilt)', 'admin-camera-yaw', 'yawTenths',
      ELARIS_CAMERA_YAW_RANGE.min, ELARIS_CAMERA_YAW_RANGE.max,
      (tenths) => tenths.yawTenths,
      (yawTenths) => { camera.yawTenths = yawTenths; this.previewCamera(camera); },
    ));
    card.appendChild(this.cameraSlider(
      'Overhead angle (pitch)', 'admin-camera-pitch', 'pitchTenths',
      ELARIS_CAMERA_PITCH_RANGE.min, ELARIS_CAMERA_PITCH_RANGE.max,
      (tenths) => tenths.pitchTenths,
      (pitchTenths) => { camera.pitchTenths = pitchTenths; this.previewCamera(camera); },
    ));
    this.sink.appendChild(card);
    this.syncCameraSliders();
  }

  /**
   * One angle: a slider for sweeping and a number box for an exact value. Both
   * read and write whole degrees — the stored tenths exist so the default
   * 47.4° pitch survives a save, not so an admin can dial a tenth of a degree.
   */
  private cameraSlider(
    label: string,
    testid: string,
    key: keyof ElarisCameraTenths,
    minDegrees: number,
    maxDegrees: number,
    read: (tenths: ElarisCameraTenths) => number,
    write: (tenths: number) => void,
  ): HTMLElement {
    const min = minDegrees; const max = maxDegrees; const step = 1;
    const row = div({ display: 'grid', gridTemplateColumns: 'minmax(120px, 1fr) minmax(120px, 2fr) 78px', gap: '9px', alignItems: 'center' });
    row.dataset[ADMIN_FIELD] = label;
    const name = div({ fontSize: '12px', color: 'rgba(232,240,234,0.86)' });
    name.textContent = label;

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = String(min); slider.max = String(max); slider.step = String(step);
    slider.dataset.testid = testid;
    slider.setAttribute('aria-label', label);
    Object.assign(slider.style, { width: '100%', minHeight: '40px', accentColor: '#ffe08a', touchAction: 'none' });

    const exact = document.createElement('input');
    exact.type = 'number';
    exact.min = String(min); exact.max = String(max); exact.step = String(step);
    exact.setAttribute('aria-label', `${label} in degrees`);
    Object.assign(exact.style, this.inputStyle(), { textAlign: 'right' });

    const apply = (raw: string, source: HTMLInputElement): void => {
      if (raw === '') return;
      const degrees = Math.max(min, Math.min(max, Number(raw)));
      if (!Number.isFinite(degrees)) return;
      write(Math.round(degrees * CAMERA_TENTHS_PER_DEGREE));
      const other = source === slider ? exact : slider;
      other.value = String(degrees);
      this.refreshChanges();
    };
    slider.addEventListener('input', () => apply(slider.value, slider));
    exact.addEventListener('input', () => apply(exact.value, exact));
    // Dragging is the only way to judge a tilt, and the tilt is behind the menu.
    const startPeek = (): void => { this.peekSource = slider; this.setPeeking(true); };
    slider.addEventListener('pointerdown', (press) => {
      startPeek();
      // The panel has just moved, so the release may miss the slider: hear it anywhere.
      const release = (event: PointerEvent): void => {
        if (event.pointerId !== press.pointerId) return;
        window.removeEventListener('pointerup', release, true);
        window.removeEventListener('pointercancel', release, true);
        if (this.peekSource === slider) this.schedulePeekEnd();
      };
      window.addEventListener('pointerup', release, true);
      window.addEventListener('pointercancel', release, true);
    });
    slider.addEventListener('keydown', startPeek);
    slider.addEventListener('keyup', () => this.schedulePeekEnd());
    // Only the slider that opened the peek may close it: pressing one angle
    // blurs the other, and that blur lands after the new drag has begun.
    slider.addEventListener('blur', () => { if (this.peekSource === slider) this.setPeeking(false); });

    // Snap to the slider's own step: the default pitch is 47.4°, and a range
    // input silently rounds that, leaving the two boxes disagreeing on open.
    this.cameraSliders.push((tenths) => {
      const value = Math.round(read(tenths) / CAMERA_TENTHS_PER_DEGREE / step) * step;
      slider.value = String(value);
      exact.value = String(value);
    });
    row.append(name, slider, exact);
    this.lastRead = undefined;
    this.track(row, label, ['gameBalance', 'camera', key], value => `${Math.round(Number(value) / CAMERA_TENTHS_PER_DEGREE)}°`);
    return row;
  }

  private syncCameraSliders(): void {
    const camera = this.draft.gameBalance.camera;
    for (const sync of this.cameraSliders) sync(camera);
  }

  /** Show a staged angle on the running world without publishing it. */
  private previewCamera(tenths: ElarisCameraTenths): void {
    this.system.camera?.set(cameraOrientationFromTenths(tenths));
  }

  /**
   * Fade everything but the camera sliders so the angle being dragged is judged
   * against the running world rather than described in a help line.
   */
  private setPeeking(peeking: boolean): void {
    if (this.peekTimer !== undefined) { window.clearTimeout(this.peekTimer); this.peekTimer = undefined; }
    if (!peeking) this.peekSource = undefined;
    this.overlay.style.background = peeking ? 'transparent' : 'rgba(0,0,0,0.58)';
    this.overlay.style.placeItems = peeking ? 'start center' : 'center';
    this.panel.style.height = peeking ? 'auto' : 'min(760px, 94vh)';
    this.panel.style.background = peeking ? 'transparent' : 'rgba(9,20,14,0.99)';
    this.panel.style.border = peeking ? 'none' : '1px solid rgba(255,255,255,0.2)';
    this.panel.style.boxShadow = peeking ? 'none' : '0 18px 60px rgba(0,0,0,0.55)';
    this.panel.toggleAttribute('data-peeking', peeking);
    // Everything but the camera card goes: at each level from the card up to
    // the panel, its siblings hide (header, tabs, sidebar, other sections).
    // Rows carry inline displays, so each original value is remembered.
    if (peeking) {
      this.hiddenContent.clear();
      let node: HTMLElement | undefined = this.cameraCard;
      while (node && node !== this.panel && node.parentElement) {
        for (const sibling of Array.from(node.parentElement.children) as HTMLElement[]) {
          if (sibling === node || this.hiddenContent.has(sibling)) continue;
          this.hiddenContent.set(sibling, sibling.style.display);
          sibling.style.display = 'none';
        }
        node = node.parentElement;
      }
    } else {
      for (const [child, display] of this.hiddenContent) child.style.display = display;
      this.hiddenContent.clear();
    }
    this.content.style.overflowY = peeking ? 'visible' : 'auto';
  }

  /** Hold the peek briefly after a drag so the settled camera can be judged. */
  private schedulePeekEnd(): void {
    if (this.peekTimer !== undefined) window.clearTimeout(this.peekTimer);
    this.peekTimer = window.setTimeout(() => { this.peekTimer = undefined; this.setPeeking(false); }, 1200);
  }

  private showView(view: AdminView): void {
    this.activeView = view;
    this.reviewing = false;
    this.render();
    this.content.scrollTop = 0;
    this.setStatus(this.viewHint(), true);
  }

  private viewHint(): string {
    if (this.activeView === 'give') return 'Tap anything to change this character now';
    if (this.activeView === 'local') return 'Edited values wait for Push';
    return this.reviewing ? 'Check every change, then publish' : 'Staged until you publish';
  }

  /** Narrow the open tab to the search box. The text carries over between tabs. */
  private applySearch(): void {
    const query = this.searchInput.value;
    if (this.activeView === 'give') {
      this.searchCount.textContent = '';
      this.givePanel.setQuery(query);
      return;
    }
    const isOpen = (card: HTMLDetailsElement): boolean => this.openDetails.has(card.dataset.adminCard ?? '');
    const searching = searchTerms(query).length > 0;
    if (this.activeView === 'local' || this.reviewing) {
      const found = filterAdminFields(this.content, query, isOpen);
      this.searchCount.textContent = searching ? `${found} found` : '';
      return;
    }
    // Balance: search and changed-only look across every category; otherwise
    // only the chosen category shows.
    const filtering = searching || this.changedOnly;
    const keep = this.changedOnly
      ? (field: HTMLElement): boolean => field.hasAttribute('data-admin-changed') || !!field.querySelector('[data-admin-changed]')
      : undefined;
    let total = 0;
    for (const [id, section] of this.categorySections) {
      const found = filterAdminFields(section.querySelector<HTMLElement>('[data-category-body]')!, query, isOpen, keep);
      total += found;
      section.style.display = (filtering ? found > 0 : id === this.balanceCategory) ? '' : 'none';
      const button = this.categoryButtons.get(id)!;
      button.setAttribute('aria-current', String(!filtering && id === this.balanceCategory));
      button.dataset.found = filtering ? String(found) : '';
      button.classList.toggle('elaris-admin-none', filtering && found === 0);
    }
    if (this.emptyNote) {
      this.emptyNote.style.display = filtering && total === 0 ? '' : 'none';
      this.emptyNote.textContent = this.changedOnly
        ? searching ? 'No changed value matches the search.' : 'Nothing has changed yet. Edited values show here.'
        : 'No setting matches the search.';
    }
    this.searchCount.textContent = searching ? `${total} found` : '';
    this.refreshCategoryBadges();
  }

  private render(): void {
    this.content.replaceChildren();
    // The camera card and the rows peeking hides are both rebuilt below.
    this.cameraCard = undefined;
    this.hiddenContent.clear();
    this.cameraSliders.length = 0;
    this.emptyNote = undefined;
    this.changedToggle = undefined;
    for (const [view, button] of this.nav) {
      const selected = view === this.activeView;
      button.setAttribute('aria-selected', String(selected));
      button.style.background = selected ? '#2f6b43' : 'rgba(30,48,37,0.94)';
      button.style.borderColor = selected ? '#ffe08a' : 'rgba(255,255,255,0.16)';
    }
    // Give acts at once, so it has nothing to push and uses the room for the grid.
    const giving = this.activeView === 'give';
    this.systemBar.style.display = giving ? 'none' : 'flex';
    this.givePanel.toolbar.style.display = giving ? 'block' : 'none';
    this.discardButton.style.display = this.pushButton.style.display = giving ? 'none' : '';
    this.content.dataset.adminView = this.activeView;
    if (giving) {
      this.applySearch();
      this.givePanel.render();
      this.sink.appendChild(this.givePanel.root);
      return;
    }
    if (this.reviewing) {
      // The review reads the fields captured by the last Balance render.
      this.renderReview();
    } else {
      this.tracked.clear();
      this.categoryButtons.clear();
      this.categorySections.clear();
      // Render through a draft that reports what each field reads, so every
      // field knows the value it edits without being told by hand.
      const raw = this.draft;
      this.draft = this.trackReads(raw);
      try {
        if (this.activeView === 'local') this.renderLocalValues(); else this.renderBalance();
      } finally {
        this.draft = raw;
        this.lastRead = undefined;
        this.sink = this.content;
        this.renderingCategory = 'character';
      }
      this.captureContexts();
    }
    this.refreshChanges();
    this.applySearch();
  }

  /** Render again where the reader was, after a reset or a preset. */
  private rerender(): void {
    const top = this.content.scrollTop;
    const panelTop = this.panel.scrollTop;
    this.render();
    this.content.scrollTop = top;
    this.panel.scrollTop = panelTop;
  }

  /** A view of the draft whose plain-value reads are reported to `lastRead`. */
  private trackReads<T extends object>(target: T): T {
    const proxies = new WeakMap<object, object>();
    const wrap = (object: object, path: readonly string[]): object => {
      const cached = proxies.get(object);
      if (cached) return cached;
      const proxy = new Proxy(object, {
        get: (inner, key) => {
          if (key === PATH) return path;
          const value: unknown = Reflect.get(inner, key);
          if (typeof key === 'symbol') return value;
          if (value !== null && typeof value === 'object') return wrap(value, [...path, key]);
          if (typeof value !== 'function') this.lastRead = [...path, key];
          return value;
        },
      });
      proxies.set(object, proxy);
      return proxy;
    };
    return wrap(target, []) as T;
  }

  /** The path of the value the field being built just read, once. */
  private consumeRead(): DraftPath | undefined {
    const path = this.lastRead;
    this.lastRead = undefined;
    return path;
  }

  private track(host: HTMLElement, label: string, path: DraftPath, format: (value: unknown) => string): void {
    this.tracked.set(host, {
      label, category: this.renderingCategory, path, format, context: '',
      read: draft => readPath(draft, path),
      write: (draft, value) => writePath(draft, path, value),
    });
  }

  /** Remember each field's heading and card while they are on screen. */
  private captureContexts(): void {
    for (const [host, field] of this.tracked) {
      const card = host.closest('details')?.dataset.adminCard;
      let top: Element | null = host;
      while (top?.parentElement && !top.parentElement.matches('[data-category-body], [data-admin-content]')) top = top.parentElement;
      let heading: Element | null = top;
      while (heading && !(heading instanceof HTMLElement && heading.dataset[ADMIN_HEADING] !== undefined)) heading = heading.previousElementSibling;
      const parts = [heading?.textContent ?? '', card ?? ''].filter(Boolean);
      // A card named like its heading (Bolt under Bolt) says it once.
      field.context = [...new Set(parts.map(part => part.trim()))].join(' › ');
    }
  }

  /** Where a tracked value started: the published balance, or the character as the draft began. */
  private startingValue(field: TrackedField): unknown {
    return field.path?.[0] === 'gameBalance' ? readPath({ gameBalance: this.state.gameBalance }, field.path) : field.read(this.baseline);
  }

  /** Every balance value that differs from the published document. */
  private balanceChanges(): BalanceChange[] {
    const changes: BalanceChange[] = [];
    diffValues(this.state.gameBalance, this.draft.gameBalance, ['gameBalance'], changes);
    return changes;
  }

  private changeCategory(change: BalanceChange): BalanceCategoryId {
    const field = this.fieldAt(change.path);
    if (field && field.category !== 'character') return field.category;
    return BALANCE_KEY_CATEGORY[change.path[1] as keyof GameBalanceState] ?? 'stats';
  }

  private fieldAt(path: DraftPath): TrackedField | undefined {
    const key = path.join('/');
    for (const field of this.tracked.values()) if (field.path?.join('/') === key) return field;
    return undefined;
  }

  /**
   * Mark every changed field with "old → new" and its own reset, and keep the
   * counts in the sidebar, the changed-only toggle and the footer current.
   */
  private refreshChanges(): void {
    for (const [host, field] of this.tracked) {
      if (!host.isConnected) continue;
      const from = this.startingValue(field);
      const to = field.read(this.draft);
      const changed = !same(from, to);
      host.toggleAttribute('data-admin-changed', changed);
      let marker = host.querySelector<HTMLElement>(':scope > .elaris-admin-change');
      if (!changed) { marker?.remove(); continue; }
      if (!marker) {
        marker = div({});
        marker.className = 'elaris-admin-change';
        const text = document.createElement('span');
        const reset = uiButton('Reset', () => this.resetField(field));
        reset.title = `Put ${field.label} back`;
        marker.append(text, reset);
        host.appendChild(marker);
      }
      marker.querySelector('span')!.textContent = `${field.format(from)} → ${field.format(to)}`;
    }
    this.refreshCategoryBadges();
    this.syncFooter();
  }

  private refreshCategoryBadges(): void {
    if (this.activeView !== 'global') return;
    const changes = this.balanceChanges();
    const counts = new Map<BalanceCategoryId, number>();
    for (const change of changes) {
      const id = this.changeCategory(change);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    for (const [id, button] of this.categoryButtons) {
      const badge = button.querySelector<HTMLElement>('.elaris-admin-badge')!;
      const found = button.dataset.found;
      badge.textContent = found ? found : counts.get(id) ? String(counts.get(id)) : '';
      badge.title = found ? `${found} found` : counts.get(id) ? `${counts.get(id)} changed` : '';
      badge.classList.toggle('elaris-admin-badge-changed', !found && !!counts.get(id));
    }
    if (this.changedToggle) {
      this.changedToggle.textContent = `Changed only (${changes.length})`;
      this.changedToggle.setAttribute('aria-pressed', String(this.changedOnly));
    }
  }

  private syncFooter(): void {
    if (this.activeView === 'local') {
      this.pushButton.textContent = 'Push Character';
      this.discardButton.textContent = 'Discard changes';
      this.pushButton.disabled = false;
      return;
    }
    if (this.activeView !== 'global') return;
    const count = this.balanceChanges().length;
    this.discardButton.textContent = this.reviewing ? 'Back to editing' : 'Discard changes';
    this.pushButton.textContent = this.reviewing
      ? `Publish ${count} change${count === 1 ? '' : 's'}`
      : `Review & Publish (${count})`;
    this.pushButton.disabled = count === 0;
  }

  private resetField(field: TrackedField): void {
    field.write(this.draft, this.startingValue(field));
    this.previewCamera(this.draft.gameBalance.camera);
    this.rerender();
    this.setStatus(`${field.label} put back`, true);
  }

  private renderLocalValues(): void {
    const player = this.draft.player;
    const help = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    help.textContent = 'This character only. Presets, teleport and Start Raid act at once; edited values wait for Push Character.';
    this.sink.appendChild(help);
    this.renderCharacterActions();
    this.sink.append(this.heading('Vitals & progression'));
    const vitals = this.grid();
    vitals.append(
      this.numberField('HP', player.hp, (v) => { player.hp = v; }, 0),
      this.numberField('Max HP', player.maxHp, (v) => { player.maxHp = v; }, 1),
      this.numberField('Stamina', player.stamina, (v) => { player.stamina = v; }, 0),
      this.numberField('Max stamina', player.maxStamina, (v) => { player.maxStamina = v; }, 1),
      this.numberField('Mana', player.mana, (v) => { player.mana = v; }, 0),
      this.numberField('Max mana', player.maxMana, (v) => { player.maxMana = v; }, 1),
      this.numberField('Level', player.level, (v) => { player.level = v; }, 1),
      this.numberField('XP', player.xp, (v) => { player.xp = v; }, 0),
      this.numberField('Attribute points', player.attributePoints, (v) => { player.attributePoints = v; }, 0),
    );
    this.sink.appendChild(vitals);

    this.sink.append(this.heading('Attributes'));
    const attributes = this.grid();
    for (const id of ATTRIBUTE_IDS) attributes.appendChild(this.numberField(ATTRIBUTE_LABELS[id], player.attributes[id], (v) => { player.attributes[id] = v; }, 0));
    this.sink.appendChild(attributes);

    this.sink.append(this.heading('Position'));
    const position = this.grid();
    position.append(
      this.numberField('X', player.x, (v) => { player.x = v; }, 0, WORLD_PX),
      this.numberField('Y', player.y, (v) => { player.y = v; }, 0, WORLD_PX),
      this.selectField('Facing', player.facing, ['up', 'down', 'left', 'right'], (v) => { player.facing = v as Facing; }),
    );
    this.sink.appendChild(position);

    this.sink.append(this.heading('Inventory & currency'));
    const inventory = this.grid();
    for (const item of BAG_ITEM_IDS) inventory.appendChild(this.numberField(BAG_ITEM_LABELS[item], this.draft.inventory[item], (v) => { this.draft.inventory[item] = v; }, 0));
    inventory.append(
      this.numberField('Coins', this.draft.coins, (v) => { this.draft.coins = v; }, 0),
    );
    this.sink.appendChild(inventory);

    this.sink.append(this.heading('Known blueprints'));
    const unlocks = this.grid();
    for (const id of BLUEPRINT_ITEM_IDS) {
      const set = (draft: AdminDraft, checked: boolean): void => {
        draft.unlockedItemIds = checked
          ? [...new Set([...draft.unlockedItemIds, id])]
          : draft.unlockedItemIds.filter((candidate) => candidate !== id);
      };
      unlocks.appendChild(this.checkboxField(this.pretty(id), this.draft.unlockedItemIds.includes(id), (checked) => set(this.draft, checked),
        { read: draft => draft.unlockedItemIds.includes(id), write: (draft, value) => set(draft, value === true) }));
    }
    this.sink.appendChild(unlocks);

    this.sink.append(this.heading('Known spells'));
    const spells = this.grid();
    for (const ability of MAGIC_ABILITIES) {
      const set = (draft: AdminDraft, checked: boolean): void => {
        draft.unlockedMagic = checked
          ? [...new Set([...draft.unlockedMagic, ability.id])]
          : draft.unlockedMagic.filter((candidate) => candidate !== ability.id);
      };
      spells.appendChild(this.checkboxField(ability.label, this.draft.unlockedMagic.includes(ability.id), (checked) => set(this.draft, checked),
        { read: draft => draft.unlockedMagic.includes(ability.id), write: (draft, value) => set(draft, value === true) }));
    }
    this.sink.appendChild(spells);

    this.renderResetGame();
  }

  /**
   * One-tap presets, teleport and the raid trigger. They act on the running
   * game at once, like Give, and are carried into the staged draft.
   */
  private renderCharacterActions(): void {
    const actionCard = (label: string, detail: string, run: () => void, testid?: string): HTMLElement => {
      const button = uiButton('', run);
      button.classList.add('elaris-admin-action');
      const name = document.createElement('strong'); name.textContent = label;
      const note = document.createElement('small'); note.textContent = detail;
      button.append(name, note);
      if (testid) button.dataset.testid = testid;
      const cell = div({});
      cell.dataset[ADMIN_FIELD] = `${label} ${detail}`;
      cell.appendChild(button);
      return cell;
    };
    const actions = (): HTMLElement => { const grid = div({}); grid.className = 'elaris-admin-actions'; return grid; };

    this.sink.append(this.heading('Quick presets'));
    const presets = actions();
    for (const preset of ADMIN_PRESETS) {
      presets.appendChild(actionCard(preset.label, preset.detail, () => {
        const result = this.act(() => applyAdminPreset(this.state, preset.id));
        this.rerender();
        this.setStatus(result.message, result.ok);
      }, `admin-preset-${preset.id}`));
    }
    this.sink.appendChild(presets);

    this.sink.append(this.heading('Travel & world'));
    const world = actions();
    const raid = actionCard('Start Raid Now', 'Skip to the next danger phase', () => {
      const result = startDangerPhaseNow(this.state);
      this.setStatus(result.message, result.ok);
      if (result.ok) this.onPushed();
      this.syncSystemBar();
    }, 'admin-start-raid');
    this.raidButton = raid.querySelector('button')!;
    this.raidButton.setAttribute('aria-label', 'Start the danger phase now');
    world.appendChild(raid);
    for (const destination of ADMIN_TELEPORTS) {
      world.appendChild(actionCard(`Teleport: ${destination.label}`, destination.detail, () => {
        const result = this.act(() => adminTeleport(this.state, destination.id));
        this.setStatus(result.message, result.ok);
        if (result.ok) this.close();
      }));
    }
    this.sink.appendChild(world);
    this.syncSystemBar();
  }

  /**
   * The one Local Value that cannot be staged and pushed: it throws the save
   * away, so it acts immediately and asks first.
   */
  private renderResetGame(): void {
    const resetGame = this.system.resetGame;
    if (!resetGame) return;
    this.sink.append(this.heading('Reset game'));
    const card = div({
      display: 'flex', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px',
      padding: '11px 12px', borderRadius: '11px',
      border: '1px solid rgba(255,140,120,0.35)', background: 'rgba(48,22,18,0.97)',
    });
    const help = div({ flex: '1', minWidth: '200px', fontSize: '12px', lineHeight: '1.45', opacity: '0.82' });
    help.textContent = 'Permanently clears this save — character, inventory, blueprints, buildings, and the world — '
      + 'and starts a brand new game. Staged changes are discarded. This cannot be undone.';
    const button = uiButton('Reset Game', () => { void this.confirmResetGame(resetGame); });
    button.dataset.testid = 'admin-reset-game';
    button.setAttribute('aria-label', 'Reset the entire game');
    button.style.minHeight = '42px';
    button.style.background = '#8a3a2a';
    button.style.fontWeight = '700';
    card.append(help, button);
    this.sink.appendChild(card);
  }

  private async confirmResetGame(resetGame: () => void | Promise<void>): Promise<void> {
    if (!window.confirm('Reset the entire game? This permanently clears this character, everything built, and all progress. This cannot be undone.')) {
      this.setStatus('Game reset cancelled', true);
      return;
    }
    this.setStatus('Resetting the game…', true);
    try {
      await resetGame();
    } catch (error) {
      this.setStatus(`Reset failed: ${error instanceof Error ? error.message : String(error)}`, false);
      return;
    }
    // The old draft points at wiped values, and the scene restarts underneath.
    this.resetDraft();
    this.close();
  }

  /**
   * Balance: a sidebar of categories beside one category at a time. Every
   * category is built (so search, changed-only and the review see all of it);
   * only the chosen one shows unless a filter is on.
   */
  private renderBalance(): void {
    this.renderFirebaseAccess();
    const help = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    help.textContent = 'Shared by every player. Edits are staged here; Review & Publish lists them before they go out.';
    this.sink.appendChild(help);

    const layout = div({});
    layout.className = 'elaris-admin-layout';
    const sidebar = document.createElement('nav');
    sidebar.className = 'elaris-admin-sidebar';
    sidebar.setAttribute('aria-label', 'Balance categories');
    const toggle = uiButton('Changed only', () => {
      this.changedOnly = !this.changedOnly;
      this.applySearch();
      this.content.scrollTop = 0;
    });
    toggle.classList.add('elaris-admin-changed-toggle');
    this.changedToggle = toggle;
    sidebar.appendChild(toggle);
    const main = div({ minWidth: '0' });
    main.className = 'elaris-admin-main';
    this.emptyNote = div({ padding: '18px 4px', opacity: '0.8', fontSize: '13px' });
    main.appendChild(this.emptyNote);

    const renderers: Record<BalanceCategoryId, () => void> = {
      stats: () => this.renderStatsValues(),
      spells: () => this.renderMagicValues(),
      tools: () => this.renderToolValues(),
      gear: () => this.renderEquipmentValues(),
      creatures: () => this.renderCreatureValues(),
      hollow: () => this.renderHollowValues(),
      danger: () => this.renderRaidValues(),
      world: () => this.renderWorldCategory(),
      blueprints: () => this.renderBlueprintValues(),
      camera: () => this.renderCameraValues(),
    };
    for (const category of BALANCE_CATEGORIES) {
      const button = uiButton('', () => this.selectCategory(category.id));
      button.classList.add('elaris-admin-category-button');
      button.dataset.adminCategory = category.id;
      const name = document.createElement('span'); name.textContent = category.label;
      const badge = document.createElement('span'); badge.className = 'elaris-admin-badge'; badge.setAttribute('aria-hidden', 'true');
      button.append(name, badge);
      button.setAttribute('aria-label', category.label);
      this.categoryButtons.set(category.id, button);
      sidebar.appendChild(button);

      const section = div({});
      section.className = 'elaris-admin-category';
      section.dataset.balanceCategory = category.id;
      const title = div({});
      title.className = 'elaris-admin-category-title';
      title.textContent = category.label;
      const body = div({});
      body.dataset.categoryBody = '';
      section.append(title, body);
      this.categorySections.set(category.id, section);
      this.sink = body;
      this.renderingCategory = category.id;
      renderers[category.id]();
      main.appendChild(section);
    }
    this.sink = this.content;
    layout.append(sidebar, main);
    this.sink.appendChild(layout);
  }

  private selectCategory(id: BalanceCategoryId): void {
    this.balanceCategory = id;
    const filtering = searchTerms(this.searchInput.value).length > 0 || this.changedOnly;
    if (filtering) {
      // Every match is already showing; jump to this category's share of them.
      this.categorySections.get(id)?.scrollIntoView({ block: 'start' });
      return;
    }
    this.applySearch();
    this.content.scrollTop = 0;
    this.panel.scrollTop = 0;
  }

  private renderStatsValues(): void {
    const defaults = this.draft.gameBalance.characterDefaults;
    this.sink.append(this.heading('Character starting values'));
    const startingHelp = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    startingHelp.textContent = 'Starting values apply when a character is created; Walk Speed and the Sprint values apply at once. '
      + 'Sprint Speed is in tenths of walking speed — 15 is 1.5x.';
    this.sink.appendChild(startingHelp);
    const startingValues = this.grid();
    startingValues.append(
      this.numberField('Starting HP', defaults.startingHp, (v) => { defaults.startingHp = v; }, 1),
      this.numberField('Starting Stamina', defaults.startingStamina, (v) => { defaults.startingStamina = v; }, 1),
      this.numberField('Starting Mana', defaults.startingMana, (v) => { defaults.startingMana = v; }, 1),
      this.numberField('Starting Attribute Points', defaults.startingAttributePoints, (v) => { defaults.startingAttributePoints = v; }, 0),
      this.scaledField('Out-of-combat HP Regen (per second)', defaults.hpRegenBaseHundredths, ATTRIBUTE_GAIN_SCALE, (v) => { defaults.hpRegenBaseHundredths = v; }),
      this.scaledField('Walking SP Regen (per second; 3x standing still)', defaults.staminaRegenBaseHundredths, ATTRIBUTE_GAIN_SCALE, (v) => { defaults.staminaRegenBaseHundredths = v; }),
      this.scaledField('Base MP Regen (per second)', defaults.manaRegenBaseHundredths, ATTRIBUTE_GAIN_SCALE, (v) => { defaults.manaRegenBaseHundredths = v; }),
      this.numberField('Walk Speed (px/s)', defaults.walkSpeed, (v) => { defaults.walkSpeed = v; }, 1),
      this.numberField('Sprint Speed (tenths of walk speed)', defaults.sprintSpeedTenths, (v) => { defaults.sprintSpeedTenths = v; }, 1),
      this.numberField('Sprint SP per second', defaults.sprintStaminaPerSecond, (v) => { defaults.sprintStaminaPerSecond = v; }, 0),
    );
    this.sink.appendChild(startingValues);

    this.sink.append(this.heading('On level up'));
    const levelUp = this.draft.gameBalance.levelUp;
    const levelUpHelp = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    levelUpHelp.textContent = 'Applied once per level gained. Automatic points increase every attribute; spendable points and gold are granted to the player.';
    this.sink.appendChild(levelUpHelp);
    const levelUpValues = this.grid();
    levelUpValues.append(
      this.numberField('Points added to every attribute', levelUp.attributePointsPerStat, (v) => { levelUp.attributePointsPerStat = v; }, 0),
      this.numberField('Spendable Attribute Points', levelUp.spendableAttributePoints, (v) => { levelUp.spendableAttributePoints = v; }, 0),
      this.numberField('Gold', levelUp.coins, (v) => { levelUp.coins = v; }, 0),
    );
    this.sink.appendChild(levelUpValues);

    this.renderAttributeGainValues();

    this.sink.append(this.heading('Bag weight'));
    const bagWeights = this.grid();
    const weightBalance = this.draft.gameBalance.bagWeight;
    bagWeights.appendChild(this.weightField('Weight Limit', weightBalance.capacityHundredths, (v) => { weightBalance.capacityHundredths = v; }, 0.01));
    for (const item of BAG_ITEM_IDS) {
      bagWeights.appendChild(this.weightField(`${BAG_ITEM_LABELS[item]} Weight`, weightBalance.itemHundredths[item], (v) => {
        weightBalance.itemHundredths[item] = v;
      }));
    }
    this.sink.appendChild(bagWeights);

  }

  /** Every spell setting together: Bolt, spells, levels and runes. */
  private renderMagicValues(): void {
    this.sink.append(this.heading('Bolt'));
    const boltHelp = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    boltHelp.textContent = 'Damage = target base × damage multiplier: 1 is normal, 1.5 is 50% more, 0 disables that target.';
    this.sink.appendChild(boltHelp);
    const lightning = this.draft.gameBalance.lightning;
    const spell = this.details('Bolt', `${lightning.manaCost} MP per shot`);
    const spellBody = spell.querySelector('[data-body]')!;
    spellBody.append(
      this.numberField('MP per shot', lightning.manaCost, v => { lightning.manaCost = v; }, 0),
      this.numberField('Shot cooldown (ticks, lower is faster)', lightning.cooldownTicks, v => { lightning.cooldownTicks = v; }, 1),
      this.numberField('Range (pixels)', lightning.rangePx, v => { lightning.rangePx = v; }, 1),
      this.numberField('Bolt speed (pixels per second)', lightning.speedPxPerSecond, v => { lightning.speedPxPerSecond = v; }, 1),
    );
    for (const target of STRIKE_TARGETS) spellBody.appendChild(this.damageTargetEditor(target, lightning));
    this.sink.appendChild(spell);
    this.renderSpellValues();
    this.renderSpellLevelValues();
    this.renderRuneValues();
    if (OLD_MODIFIERS_ENABLED) {
      this.renderModifierValues();
      this.renderMasterworkValues();
      this.renderWandValues();
      this.renderGlyphValues();
    }
  }

  /** Where things are and how dangerous: enemy levels, field sites and resource objects. */
  private renderWorldCategory(): void {
    this.renderWorldValues();
    this.renderOutlandsValues();
    this.sink.append(this.heading('Resource objects'));
    const help = div({ margin: '6px 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    help.textContent = 'Tier 0 = Bare Hands, 1 = Wooden, 2 = Stone, 3 = Iron. Damage 0 disables a target relationship. '
      + `Range is in world pixels, where one tile is ${TILE_SIZE}px — it is how far a tool reaches to strike or gather, `
      + 'and for the Bow how far it can shoot.';
    this.sink.appendChild(help);
    const tiers = this.grid();
    for (const kind of RESOURCE_NODE_KINDS) {
      const object = this.draft.gameBalance.objects[kind];
      const details = this.details(TARGET_LABELS[kind], `${object.resource} · ${object.maxHp} HP`);
      const body = details.querySelector('[data-body]')!;
      const values = this.grid();
      values.append(
        this.selectField('Drops', object.resource, GATHERABLE_RESOURCE_IDS, (v) => { object.resource = v as GatherableResourceId; }),
        this.numberField('Max HP', object.maxHp, (v) => { object.maxHp = v; }, 1),
        this.numberField('Minimum yield', object.yieldMin, (v) => { object.yieldMin = v; }, 0),
        this.numberField('Maximum yield', object.yieldMax, (v) => { object.yieldMax = v; }, 0),
        this.numberField('Worker yield', object.yieldAmount, (v) => { object.yieldAmount = v; }, 0),
        this.numberField('Respawn ticks', object.respawnTicks, (v) => { object.respawnTicks = v; }, 0),
        this.numberField('Hardness', object.hardness, (v) => { object.hardness = v; }, 1),
        this.numberField('Minimum tool tier', object.minimumToolTier, (v) => { object.minimumToolTier = v; }, 0, 3),
        this.numberField('Bonus berries', object.berryYield, (v) => { object.berryYield = v; }, 0),
      );
      body.appendChild(values);
      tiers.appendChild(details);
    }
    this.sink.appendChild(tiers);

  }

  private renderToolValues(): void {
    const damageHelp = div({ margin: '12px 0', fontSize: '12px', lineHeight: '1.5' });
    damageHelp.textContent = 'Damage = (base damage + stat and equipment bonuses) × damage multiplier. '
      + 'Base damage is set per target, in whole HP. '
      + 'Use 1 for normal damage, 1.5 for 50% more, 2 for double, or 0.25 for a quarter. '
      + 'Zero disables that target. Damage rounds to whole HP, with a minimum of 1 for an enabled hit. '
      + 'Each bow has one base shot damage for every target. The Magic Staff\'s base damage against the Hollow also strengthens spells.';
    this.sink.appendChild(damageHelp);
    this.sink.append(this.heading('Bare Hands'));
    const hands = this.details('Bare Hands', `Speed ${this.draft.gameBalance.hands.actionTicks} ticks`);
    const handBody = hands.querySelector('[data-body]')!;
    handBody.appendChild(this.numberField('Action ticks (lower is faster)', this.draft.gameBalance.hands.actionTicks, (v) => { this.draft.gameBalance.hands.actionTicks = v; }, 1));
    handBody.appendChild(this.numberField('Range (pixels)', this.draft.gameBalance.hands.rangePx, (v) => { this.draft.gameBalance.hands.rangePx = v; }, 1));
    for (const kind of STRIKE_TARGETS) handBody.appendChild(this.damageTargetEditor(kind, this.draft.gameBalance.hands, 'editable'));
    this.sink.appendChild(hands);

    // Base tiers first, then one heading per variant grade. Variants all carry
    // the Iron tier so they gate like Iron tools, but folding fifteen of them
    // into the Iron list would bury the four rows anyone actually retunes.
    const sections: { label: string; tools: readonly ToolDefinition[] }[] = [
      ...(['wooden', 'stone', 'iron'] as const).map((tier) => ({
        label: `${this.pretty(tier)} tier`,
        tools: TOOL_DEFINITIONS.filter(
          (candidate) => candidate.tier === tier && variantToolGrade(candidate.definitionId) === null,
        ),
      })),
      ...VARIANT_TOOL_GRADES.map((grade) => ({
        label: `${grade.label} variants`,
        tools: TOOL_DEFINITIONS.filter(
          (candidate) => variantToolGrade(candidate.definitionId) === grade.quality,
        ),
      })),
    ];
    for (const section of sections) {
      this.sink.append(this.heading(section.label));
      for (const definition of section.tools) {
        const editable = this.draft.gameBalance.tools[definition.definitionId];
        const details = this.details(definition.displayName, `${definition.kind} · tier ${TOOL_TIER_RANK[definition.tier]}`);
        const body = details.querySelector('[data-body]')!;
        const basics = this.grid();
        basics.append(
          this.numberField('Max durability', editable.maxDurability, (v) => { editable.maxDurability = v; }, 1),
          this.numberField('Action ticks (lower is faster)', editable.actionTicks, (v) => { editable.actionTicks = v; }, 1),
          this.numberField('Base wear per hit', editable.wearPerHit, (v) => { editable.wearPerHit = v; }, 0),
          // The Bow's Range is the distance it can shoot; every other tool's is
          // how far its swing reaches, which is also how far it gathers from.
          this.numberField(
            definition.kind === 'bow' ? 'Shot range (pixels)' : 'Range (pixels)',
            editable.rangePx,
            (v) => { editable.rangePx = v; },
            1,
          ),
        );
        if (definition.kind === 'bow') {
          basics.appendChild(this.numberField('Base shot damage', editable.shotDamage!, (v) => { editable.shotDamage = v; }, 0));
        }
        body.appendChild(basics);
        body.appendChild(this.subheading('Crafting cost'));
        const costs = this.grid();
        for (const resource of GATHERABLE_RESOURCE_IDS) costs.appendChild(this.numberField(this.pretty(resource), editable.craftCost[resource], (v) => { editable.craftCost[resource] = v; }, 0));
        body.appendChild(costs);
        body.appendChild(this.subheading('Valid objects, damage & target wear'));
        for (const kind of STRIKE_TARGETS) body.appendChild(this.damageTargetEditor(kind, editable, definition.kind === 'bow' ? 'hidden' : 'editable'));
        this.sink.appendChild(details);
      }
    }
  }

  /**
   * What one attribute point is worth. Every per-point number sits next to the
   * sentence the character sheet shows the player, and that sentence is built
   * from these values, so the promise and the simulation cannot disagree.
   */
  /**
   * Every spell but Bolt (which sits just above with its per-target damage).
   * Times are ticks (60 = one second) and distances pixels, like Bolt, so the
   * saved document stays whole-numbered; each summary shows the friendly form.
   */
  private renderSpellValues(): void {
    const spells = this.draft.gameBalance.spells;
    this.sink.append(this.heading('Spells'));
    const help = div({ margin: '6px 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    help.textContent = `60 ticks = 1 second; one tile is ${TILE_SIZE}px; one block of height is 1000. `
      + 'Area spell damage = base damage + Magic bonus × bonus scale (1 = the full Magic bonus). '
      + 'Burn deals its damage once every half second for the given number of pulses; 0 switches burn or stun off. '
      + 'Changes apply to the next cast.';
    this.sink.appendChild(help);
    const seconds = (ticks: number) => `${Math.round(ticks / 6) / 10}s`;

    const { fireball, levitation, shield } = spells;
    const fire = this.details('Fireball', `all MP × ${fireball.damagePerManaBps * fireball.enemyDamageBps / 100_000_000} damage to enemies · ${seconds(fireball.cooldownTicks)} cooldown`);
    fire.querySelector('[data-body]')!.appendChild(this.gridOf(
      this.scaledField('Damage per MP spent', fireball.damagePerManaBps, 10_000, v => { fireball.damagePerManaBps = v; }, 0),
      this.scaledField('Enemy damage multiplier', fireball.enemyDamageBps, 10_000, v => { fireball.enemyDamageBps = v; }, 0),
      this.numberField('Cooldown (ticks)', fireball.cooldownTicks, v => { fireball.cooldownTicks = v; }, 1),
      this.numberField('Range (pixels)', fireball.rangePx, v => { fireball.rangePx = v; }, 1),
      this.numberField('Speed (pixels per second)', fireball.speedPxPerSecond, v => { fireball.speedPxPerSecond = v; }, 1),
    ));

    const lev = this.details('Levitation', `${levitation.manaPerSecond} MP/s · ${levitation.liftMilliblocks / 1000} blocks up`);
    lev.querySelector('[data-body]')!.appendChild(this.gridOf(
      this.numberField('MP per second (0 = free, max 60)', levitation.manaPerSecond, v => { levitation.manaPerSecond = v; }, 0, 60),
      this.scaledField('Float height (blocks)', levitation.liftMilliblocks, 1000, v => { levitation.liftMilliblocks = v; }, 0.001),
      this.numberField('Toggle cooldown (ticks)', levitation.cooldownTicks, v => { levitation.cooldownTicks = v; }, 1),
    ));

    const guard = this.details('Shield', `${shield.manaCost} MP · ${seconds(shield.durationTicks)} invincible`);
    guard.querySelector('[data-body]')!.appendChild(this.gridOf(
      this.numberField('MP cost', shield.manaCost, v => { shield.manaCost = v; }, 0),
      this.numberField('Duration (ticks)', shield.durationTicks, v => { shield.durationTicks = v; }, 1),
      this.numberField('Cooldown (ticks)', shield.cooldownTicks, v => { shield.cooldownTicks = v; }, 1),
    ));
    this.sink.append(fire, lev, guard);

    for (const id of AREA_SPELL_IDS) {
      const spell = spells.area[id];
      const shape = AREA_SPELLS[id].shape;
      const label = magicAbility(id).label;
      const details = this.details(label, `${spell.manaCost} MP · ${spell.baseDamage} base damage · ${seconds(spell.cooldownTicks)} cooldown`);
      const fields = [
        this.numberField('MP cost', spell.manaCost, v => { spell.manaCost = v; }, 0),
        this.numberField('Cooldown (ticks)', spell.cooldownTicks, v => { spell.cooldownTicks = v; }, 1),
        this.numberField('Base damage', spell.baseDamage, v => { spell.baseDamage = v; }, 0),
        this.scaledField('Magic bonus scale', spell.bonusScaleBps, 10_000, v => { spell.bonusScaleBps = v; }, 0),
        this.numberField('Max targets', spell.maxTargets, v => { spell.maxTargets = v; }, 1),
      ];
      if (shape !== 'self') fields.push(this.numberField(shape === 'chain' ? 'Range to first target (pixels)' : 'Cast range (pixels)', spell.rangePx, v => { spell.rangePx = v; }, 0));
      fields.push(this.numberField(shape === 'chain' ? 'Hop distance (pixels)' : 'Blast radius (pixels)', spell.radiusPx, v => { spell.radiusPx = v; }, 1));
      if (shape === 'chain') fields.push(this.scaledField('Damage kept per hop (%)', spell.hopFalloffBps, 100, v => { spell.hopFalloffBps = v; }, 0));
      if (shape === 'ground') fields.push(this.numberField('Impact delay (ticks)', spell.delayTicks, v => { spell.delayTicks = v; }, 0));
      // Chains stun; novas and meteors burn. A field the shape never reads stays hidden.
      if (shape === 'chain') fields.push(this.numberField('Stun (ticks)', spell.stunTicks, v => { spell.stunTicks = v; }, 0));
      else fields.push(
        this.numberField('Burn damage per pulse', spell.burnDamage, v => { spell.burnDamage = v; }, 0),
        this.numberField('Burn pulses (half seconds)', spell.burnPulses, v => { spell.burnPulses = v; }, 0),
      );
      details.querySelector('[data-body]')!.appendChild(this.gridOf(...fields));
      this.sink.appendChild(details);
    }
  }

  /** What each rune does per level (content/runes.ts). XP per level stays in code. */
  private renderRuneValues(): void {
    const runes = this.draft.gameBalance.runes;
    this.sink.append(this.heading('Runes'));
    const help = div({ margin: '6px 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    help.textContent = '"Per level" counts from level 1, so 15% per level is 15% at level 1 and 75% at level 5. 60 ticks = 1 second. '
      + 'Runes never change MP. Changes apply to the next cast.';
    this.sink.appendChild(help);
    const labels: Readonly<Record<string, string>> = {
      perLevelBps: 'Per level', shotsPerLevel: 'Extra shots per level', spreadDegrees: 'Angle between shots (degrees)', damageBps: 'Damage of each extra shot',
      delayTicks: 'Second shot after (ticks)', jumpsPerLevel: 'Jumps per level', seekPx: 'Jumps within', enemiesPerLevel: 'Enemies passed through per level',
      ticksPerLevel: 'Stun per level (ticks)', pxPerLevel: 'Distance per level', radiusPx: 'Reach', hpPerLevel: 'HP per hit per level', maxBodies: 'Most hits that heal per cast',
    };
    for (const id of RUNE_IDS) {
      const numbers = runes[id] as Record<string, number>;
      const details = this.details(RUNES[id].label, `Level 1: ${runeSummary(runes, id, 1)}`);
      details.dataset.adminRune = id;
      details.querySelector('[data-body]')!.append(this.gridOf(...Object.keys(numbers).map(key => {
        const set = (value: number) => { numbers[key] = value; };
        const label = id === 'double-shot' && key === 'damageBps' ? 'Damage at level 1'
          : id === 'double-shot' && key === 'perLevelBps' ? 'More damage per level' : labels[key] ?? key;
        return key.endsWith('Bps') ? this.scaledField(`${label} (%)`, numbers[key]!, 100, set, 0)
          : key === 'seekPx' || key === 'pxPerLevel' || key === 'radiusPx' ? this.scaledField(`${label} (tiles)`, numbers[key]!, TILE_SIZE, set, 0)
          : this.numberField(label, numbers[key]!, set, 0);
      })));
      this.sink.appendChild(details);
    }
  }

  /**
   * Spell modifier numbers (spell-modifiers-plan.md). None changes a spell's MP.
   * What each modifier does, and which spells it fits, stays in code.
   */
  private renderModifierValues(): void {
    const modifiers = this.draft.gameBalance.modifiers;
    this.sink.append(this.heading('Spell Modifiers'));
    const help = div({ margin: '6px 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    help.textContent = '60 ticks = 1 second. Distances are in tiles. Percentages: 70 means 70% of the hit. '
      + 'Recovery time: 125 means the spell takes 125% as long to be ready. Modifiers never change MP. Changes apply to the next cast.';
    this.sink.appendChild(help);
    const ticks = (label: string, get: number, set: (v: number) => void, min = 1) => this.numberField(`${label} (ticks)`, get, set, min);
    const count = (label: string, get: number, set: (v: number) => void, min = 1) => this.numberField(label, get, set, min);
    const tiles = (label: string, get: number, set: (v: number) => void) => this.scaledField(`${label} (tiles)`, get, TILE_SIZE, set, 1 / TILE_SIZE);
    const percent = (label: string, get: number, set: (v: number) => void) => this.scaledField(`${label} (%)`, get, 100, set, 0);
    const card = (id: CoreModifierId, ...fields: HTMLElement[]) => {
      const details = this.details(CORE_MODIFIERS[id].label, modifierSummary(modifiers, id));
      details.dataset.adminModifier = id;
      details.querySelector('[data-body]')!.append(this.gridOf(...fields));
      this.sink.appendChild(details);
    };
    const { chain, fork, pierce, ricochet, stun, knockback, burst, linger, fire, frost, storm, earth, water, air, rapid, cluster, echo, mine, carry } = modifiers;
    card('chain', count('Jumps', chain.hops, v => { chain.hops = v; }), tiles('Jump reach', chain.radiusPx, v => { chain.radiusPx = v; }),
      percent('Each jump keeps', chain.falloffBps, v => { chain.falloffBps = v; }));
    card('fork', count('Projectiles', fork.count, v => { fork.count = v; }), count('Spread (degrees)', fork.spreadDegrees, v => { fork.spreadDegrees = v; }, 0),
      percent('Damage each', fork.damageBps, v => { fork.damageBps = v; }));
    card('pierce', count('Enemies passed through', pierce.through, v => { pierce.through = v; }));
    card('ricochet', count('Bounces', ricochet.bounces, v => { ricochet.bounces = v; }), tiles('Seeks within', ricochet.seekPx, v => { ricochet.seekPx = v; }));
    card('stun', ticks('Stun', stun.ticks, v => { stun.ticks = v; }));
    card('knockback', tiles('Throw distance', knockback.px, v => { knockback.px = v; }));
    card('burst', tiles('Radius', burst.radiusPx, v => { burst.radiusPx = v; }), percent('Damage', burst.damageBps, v => { burst.damageBps = v; }));
    card('linger', ticks('Zone lasts', linger.ticks, v => { linger.ticks = v; }), ticks('Strikes every', linger.pulseTicks, v => { linger.pulseTicks = v; }),
      tiles('Radius', linger.radiusPx, v => { linger.radiusPx = v; }), percent('Damage per strike', linger.damageBps, v => { linger.damageBps = v; }), percent('Recovery time', linger.cooldownBps, v => { linger.cooldownBps = v; }));
    card('fire', count('Burn damage per pulse', fire.burnDamage, v => { fire.burnDamage = v; }, 0), count('Burn pulses', fire.burnPulses, v => { fire.burnPulses = v; }));
    card('frost', ticks('Chill', frost.chillTicks, v => { frost.chillTicks = v; }));
    card('storm', ticks('Shock', storm.shockTicks, v => { storm.shockTicks = v; }), tiles('Arc reach', storm.arcRadiusPx, v => { storm.arcRadiusPx = v; }),
      percent('Arc damage', storm.arcDamageBps, v => { storm.arcDamageBps = v; }));
    card('earth', ticks('Stagger', earth.staggerTicks, v => { earth.staggerTicks = v; }));
    card('water', ticks('Soak', water.soakTicks, v => { water.soakTicks = v; }));
    card('air', tiles('Gust push', air.gustPx, v => { air.gustPx = v; }));
    card('rapid', percent('Recovery time', rapid.cooldownBps, v => { rapid.cooldownBps = v; }), percent('Damage', rapid.damageBps, v => { rapid.damageBps = v; }));
    card('cluster', count('Blasts', cluster.count, v => { cluster.count = v; }), percent('Damage each', cluster.damageBps, v => { cluster.damageBps = v; }),
      tiles('Blast radius', cluster.radiusPx, v => { cluster.radiusPx = v; }), tiles('Scatter', cluster.spreadPx, v => { cluster.spreadPx = v; }),
      ticks('Fall time', cluster.delayTicks, v => { cluster.delayTicks = v; }, 0), percent('Recovery time', cluster.cooldownBps, v => { cluster.cooldownBps = v; }));
    card('echo', ticks('Delay', echo.delayTicks, v => { echo.delayTicks = v; }), percent('Recovery time', echo.cooldownBps, v => { echo.cooldownBps = v; }));
    card('mine', tiles('Trigger reach', mine.triggerPx, v => { mine.triggerPx = v; }), ticks('Arming', mine.armTicks, v => { mine.armTicks = v; }, 0),
      ticks('Waits', mine.lifeTicks, v => { mine.lifeTicks = v; }));
    card('carry', percent('Carried spell damage', carry.damageBps, v => { carry.damageBps = v; }));
  }

  /** What each hidden Masterwork adds on top of its modifiers; 0 switches the bonus off. */
  private renderMasterworkValues(): void {
    const works = this.draft.gameBalance.masterworks;
    this.sink.append(this.heading('Masterworks'));
    const help = div({ margin: '6px 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    help.textContent = 'The hidden bonus each combo gets on top of its modifiers. 0 turns it off; the combo can still be found.';
    const details = this.details('Masterwork bonuses', `${MASTERWORK_IDS.length} combos`);
    details.dataset.adminMasterworks = '';
    details.querySelector('[data-body]')!.append(this.gridOf(...MASTERWORK_IDS.map(id => {
      const { unit, label } = MASTERWORK_FIELDS[id];
      const title = `${MASTERWORKS[id].label} · ${label}`;
      const set = (v: number) => { works[id] = v; };
      const field = unit === 'px' ? this.scaledField(`${title} (tiles)`, works[id], TILE_SIZE, set, 0)
        : unit === 'bps' ? this.scaledField(`${title} (%)`, works[id], 100, set, 0)
        : this.numberField(unit === 'ticks' ? `${title} (ticks)` : title, works[id], set, 0);
      field.title = `${MASTERWORKS[id].modifiers.map(modifier => CORE_MODIFIERS[modifier].label).join(' + ')}: ${masterworkSummary(works, id)}`;
      return field;
    })));
    this.sink.append(help, details);
  }

  /** What a spell level adds and how XP is earned. The XP each level needs stays in code (content/spellLevels.ts). */
  private renderSpellLevelValues(): void {
    const levels = this.draft.gameBalance.spellLevels;
    this.sink.append(this.heading('Spell levels'));
    const details = this.details('Spell levels', `+${levels.damagePerLevelBps / 100}% damage a level · ${levels.xpPerDefeat} XP a defeat`);
    details.dataset.adminSpellLevels = '';
    details.querySelector('[data-body]')!.append(this.gridOf(
      this.scaledField('Base damage per level (%)', levels.damagePerLevelBps, 100, v => { levels.damagePerLevelBps = v; }, 0),
      this.scaledField('Shield time per level (%)', levels.shieldPerLevelBps, 100, v => { levels.shieldPerLevelBps = v; }, 0),
      this.scaledField('Levitation height per level (%)', levels.liftPerLevelBps, 100, v => { levels.liftPerLevelBps = v; }, 0),
      this.scaledField('XP per point of damage (%)', levels.xpPerDamageBps, 100, v => { levels.xpPerDamageBps = v; }, 0),
      this.numberField('XP per defeat', levels.xpPerDefeat, v => { levels.xpPerDefeat = v; }, 0),
      this.numberField('XP per Shield raised in combat', levels.xpPerShield, v => { levels.xpPerShield = v; }, 0),
      this.numberField('XP per second aloft', levels.xpPerSecondAloft, v => { levels.xpPerSecondAloft = v; }, 0),
    ));
    this.sink.appendChild(details);
  }

  /** Charges and how often wands turn up. */
  private renderWandValues(): void {
    const wands = this.draft.gameBalance.wands;
    this.sink.append(this.heading('Wands'));
    const details = this.details('Wands', `${wands.lightningCharges}/${wands.novaCharges}/${wands.meteorCharges} charges`);
    details.dataset.adminWands = '';
    details.querySelector('[data-body]')!.append(this.gridOf(
      this.numberField('Bolt charges', wands.lightningCharges, v => { wands.lightningCharges = v; }, 1, MAX_WAND_CHARGES),
      this.numberField('Flame Nova charges', wands.novaCharges, v => { wands.novaCharges = v; }, 1, MAX_WAND_CHARGES),
      this.numberField('Meteor charges', wands.meteorCharges, v => { wands.meteorCharges = v; }, 1, MAX_WAND_CHARGES),
      this.scaledField('Strongbox chance (%)', wands.strongboxBps, 100, v => { wands.strongboxBps = v; }, 0),
      this.scaledField('Glitter drift chance (%)', wands.stormCacheBps, 100, v => { wands.stormCacheBps = v; }, 0),
      this.numberField('Raiders per wand (about; 0 = never)', wands.raiderTarget, v => { wands.raiderTarget = v; }, 0),
      this.numberField('Arcane Dust for a broken wand', wands.dust, v => { wands.dust = v; }, 0),
    ));
    this.sink.appendChild(details);
  }

  /**
   * Glyph numbers and crafting costs. What each glyph does, and which spells it fits, stays in code.
   */
  private renderGlyphValues(): void {
    const glyphs = this.draft.gameBalance.glyphs;
    this.sink.append(this.heading('Glyphs'));
    const help = div({ margin: '6px 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    help.textContent = '60 ticks = 1 second. '
      + 'Reach is a percentage of the spell\'s normal range (125 = 25% more). Costs are spent at a Workbench; 0 drops that material. '
      + 'Changes apply to the next cast or craft.';
    this.sink.appendChild(help);
    const costFields = (id: typeof GLYPH_IDS[number]) => Object.keys(GLYPHS[id].cost).map(resource =>
      this.numberField(`Cost: ${this.pretty(resource)}`, glyphs[id].cost[resource] ?? 0, v => { glyphs[id].cost[resource] = v; }, 0));
    const card = (id: typeof GLYPH_IDS[number], ...fields: HTMLElement[]) => {
      const details = this.details(GLYPHS[id].label, glyphSummary(glyphs, id));
      details.dataset.adminGlyph = id;
      details.querySelector('[data-body]')!.append(this.gridOf(...fields, ...costFields(id)));
      this.sink.appendChild(details);
    };
    const { siphon, ward, blood, reach } = glyphs;
    card('siphon',
      this.numberField('MP back per defeat', siphon.manaPerDefeat, v => { siphon.manaPerDefeat = v; }, 0));
    card('ward',
      this.numberField('Shield (ticks)', ward.shieldTicks, v => { ward.shieldTicks = v; }, 1),
      this.numberField('Rearm (ticks)', ward.rearmTicks, v => { ward.rearmTicks = v; }, 0));
    card('blood',
      this.numberField('HP per missing MP', blood.hpPerMp, v => { blood.hpPerMp = v; }, 0));
    card('quiet');
    card('reach',
      this.scaledField('Range (% of normal)', reach.rangeBps, 100, v => { reach.rangeBps = v; }, 0.01));
  }

  /**
   * Every equipment piece's bonuses, grouped by slot, plus crafted pieces'
   * costs. Bonuses may be negative; 0 removes that bonus from the piece.
   */
  private renderEquipmentValues(): void {
    const equipment = this.draft.gameBalance.equipment;
    this.sink.append(this.heading('Equipment'));
    const help = div({ margin: '6px 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    help.textContent = 'What each piece gives while worn. 0 removes a bonus; a negative number is a penalty. '
      + 'Speed, sprint saving and taming are percentages; per-second values and carry accept decimals. '
      + 'Changes apply at once to everything worn, sold and crafted.';
    this.sink.appendChild(help);
    const percent = new Set<keyof EquipmentBonuses>(['speed', 'sprintSaving', 'taming']);
    const hundredths = new Set<keyof EquipmentBonuses>(['healthRegen', 'staminaRegen', 'manaRegen', 'carry', 'taming']);
    for (const slot of EQUIPMENT_SLOTS) {
      this.sink.appendChild(this.subheading(EQUIPMENT_SLOT_LABELS[slot]));
      for (const definition of EQUIPMENT.filter(item => item.slot === slot)) {
        const tuning = equipment[definition.id]!;
        const live = (Object.entries(tuning.bonuses) as [keyof EquipmentBonuses, number][]).filter(([, value]) => value !== 0)
          .map(([key, value]) => formatEquipmentBonus(key, value)).join(' · ') || 'no bonuses';
        const source = definition.crafted ? 'crafted' : definition.templeRelic ? 'temple relic' : definition.quality;
        const details = this.details(`${definition.name} (${source})`, live);
        details.dataset.adminEquipment = definition.id;
        const fields = EQUIPMENT_BONUS_KEYS.map(key => {
          const label = `${EQUIPMENT_BONUS_LABELS[key]}${percent.has(key) ? ' (%)' : ''}`;
          const set = (v: number) => { tuning.bonuses[key] = v; };
          return hundredths.has(key)
            ? this.scaledField(label, tuning.bonuses[key], 100, set, -EQUIPMENT_BONUS_LIMIT / 100)
            : this.numberField(label, tuning.bonuses[key], set, -EQUIPMENT_BONUS_LIMIT, EQUIPMENT_BONUS_LIMIT);
        });
        const body = details.querySelector('[data-body]')!;
        body.appendChild(this.gridOf(...fields));
        const cost = tuning.craftCost;
        if (cost) {
          body.appendChild(this.subheading('Crafting cost'));
          body.appendChild(this.gridOf(...EQUIPMENT_CRAFT_RESOURCES.map(resource =>
            this.numberField(this.pretty(resource), cost[resource], v => { cost[resource] = v; }, 0))));
        }
        this.sink.appendChild(details);
      }
    }
  }

  private gridOf(...fields: HTMLElement[]): HTMLDivElement {
    const grid = this.grid();
    grid.append(...fields);
    return grid;
  }

  private renderAttributeGainValues(): void {
    const gains = this.draft.gameBalance.attributeGains;
    this.sink.append(this.heading('Per attribute point'));
    const help = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    help.textContent = 'What one point spent on an attribute buys. Chance values are basis points, where 100 is 1%, '
      + 'and each has a maximum that caps the bonus however many points go in. '
      + 'Regeneration and carry weight accept decimals; 0.25 health a second is one health every four seconds. '
      + 'Damage, chance, walk speed, regeneration, and carry weight apply immediately. '
      + 'Max HP, stamina, and mana are granted as a point is spent, so changing those affects the next point rather than points already spent.';
    this.sink.appendChild(help);

    for (const attribute of ATTRIBUTE_IDS) {
      const fields = ATTRIBUTE_GAIN_FIELDS.filter((field) => field.attribute === attribute);
      if (fields.length === 0) continue;
      const details = this.details(ATTRIBUTE_LABELS[attribute], attributePointDetail(this.draft.gameBalance, attribute));
      details.dataset.testid = `admin-attribute-gains-${attribute}`;
      const summary = details.querySelector('summary')!;
      // The staged sentence is the readout: it says what the values in this card
      // will actually grant once they are published.
      const refresh = (): void => {
        summary.textContent = `${ATTRIBUTE_LABELS[attribute]} · ${attributePointDetail(this.draft.gameBalance, attribute)}`;
      };
      const body = details.querySelector('[data-body]')!;
      const values = this.grid();
      for (const field of fields) {
        const set = (value: number): void => { gains[field.key] = value; refresh(); };
        values.appendChild(field.scale && field.scale > 1
          ? this.scaledField(field.label, gains[field.key], field.scale, set)
          : this.numberField(field.label, gains[field.key], set, 0));
      }
      body.appendChild(values);
      this.sink.appendChild(details);
    }
  }

  /**
   * The storm's metronome. The readout below the fields spells the schedule out
   * in seconds, because the interesting question — how many impacts fit in the
   * phase, and does the last one land before it ends — is not visible in any
   * single field.
   */
  private renderArcaneStormValues(): void {
    const storm = this.draft.gameBalance.storm;
    this.sink.append(this.heading(DANGER_THREAT_NAMES.storm));
    const help = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    help.textContent = 'Strikes mark where you are standing and land a few seconds later. Nothing built protects '
      + 'against them — only Elaris does — so these values decide how much room the player has to move, not how '
      + 'much they had to prepare.';
    this.sink.appendChild(help);

    const values = this.grid();
    const schedule = div({ margin: '8px 0 0', opacity: '0.72', fontSize: '12px', lineHeight: '1.45' });
    const refresh = (): void => {
      const phase = this.draft.gameBalance.raid.dangerPhaseSecondsByThreat.storm;
      const impacts = storm.intervalSeconds > 0 && storm.firstImpactSeconds < phase
        ? Math.floor((phase - 1 - storm.firstImpactSeconds) / storm.intervalSeconds) + 1
        : 0;
      const rewards = storm.rewardEveryStrikes > 0 ? Math.floor(impacts / storm.rewardEveryStrikes) : 0;
      schedule.textContent = `${impacts} impacts in a ${phase}s storm, first at ${storm.firstImpactSeconds}s`
        + ` and every ${storm.intervalSeconds}s after`
        + ` · ${storm.telegraphSeconds}s to leave a ${storm.impactRadiusTiles}-tile ring`
        + ` · ${rewards} of them drop ${storm.rewardIronOre} iron ore`;
    };
    values.append(
      this.numberField('First impact (seconds)', storm.firstImpactSeconds, (v) => { storm.firstImpactSeconds = v; refresh(); }, 1),
      this.numberField('Seconds between impacts', storm.intervalSeconds, (v) => { storm.intervalSeconds = v; refresh(); }, 1),
      this.numberField('Telegraph (seconds)', storm.telegraphSeconds, (v) => { storm.telegraphSeconds = v; refresh(); }, 1),
      this.numberField('Impact radius (tiles)', storm.impactRadiusTiles, (v) => { storm.impactRadiusTiles = v; refresh(); }, 1),
      this.numberField('Damage per impact', storm.playerDamage, (v) => { storm.playerDamage = v; refresh(); }, 0),
      this.numberField('Reward every N strikes', storm.rewardEveryStrikes, (v) => { storm.rewardEveryStrikes = v; refresh(); }, 1),
      this.numberField('Iron ore per reward', storm.rewardIronOre, (v) => { storm.rewardIronOre = v; refresh(); }, 0),
    );
    refresh();
    this.sink.append(values, schedule);
  }

  /**
   * How often blueprints are found and how good they are.
   *
   * The readouts under each group are the point of this card. A target of 20
   * with 2000 jitter is two numbers that mean nothing on their own; "16–24
   * trees" is the thing an admin is actually deciding, and the rare share only
   * becomes legible when the fog-night figure is printed beside the base one.
   */
  private renderBlueprintValues(): void {
    const blueprints = this.draft.gameBalance.blueprints;
    this.sink.append(this.heading('Blueprint finds'));
    const help = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    help.textContent = 'Every source counts its own work and pays a blueprint when the count is reached, so a find is '
      + 'owed rather than rolled. Each payout picks a fresh target inside the jitter band, which is what stops players '
      + 'counting to it — set jitter to 0 to make the counters exact. A target of 0 switches that source off entirely. '
      + 'Node counters are kept per region, so marsh trees and forest trees are separate counts.';
    this.sink.appendChild(help);

    const band = (base: number): string => {
      if (base <= 0) return 'off';
      const spread = Math.floor((base * blueprints.jitterBps) / 10_000);
      return spread > 0 ? `${Math.max(1, base - spread)}–${base + spread}` : `exactly ${base}`;
    };

    this.sink.appendChild(this.subheading('How much work per blueprint'));
    const counters = this.grid();
    const bands = div({ margin: '8px 0 0', opacity: '0.72', fontSize: '12px', lineHeight: '1.45' });
    const refreshBands = (): void => {
      bands.textContent = [
        ...RESOURCE_NODE_KINDS.map((kind) => `${TARGET_LABELS[kind]} ${band(blueprints.nodeTargets[kind])}`),
        `Hollow ${band(blueprints.raiderTarget)}`,
        `creatures ${band(blueprints.creatureTarget)}`,
      ].join(' · ');
    };
    counters.append(
      ...RESOURCE_NODE_KINDS.map((kind) => this.numberField(
        `${TARGET_LABELS[kind]} per blueprint`,
        blueprints.nodeTargets[kind],
        (v) => { blueprints.nodeTargets[kind] = v; refreshBands(); },
        0,
      )),
      this.numberField('Hollow per blueprint', blueprints.raiderTarget, (v) => { blueprints.raiderTarget = v; refreshBands(); }, 0),
      this.numberField('Creature defeats per blueprint', blueprints.creatureTarget, (v) => { blueprints.creatureTarget = v; refreshBands(); }, 0),
      this.numberField('Jitter (basis points)', blueprints.jitterBps, (v) => { blueprints.jitterBps = v; refreshBands(); }, 0, 10_000),
    );
    refreshBands();
    this.sink.append(counters, bands);

    this.sink.appendChild(this.subheading('Rarity by region'));
    const rarityHelp = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    rarityHelp.textContent = 'Odds a node find comes out Rare rather than Common, in basis points where 100 is 1%. '
      + 'Gathering never produces better than Rare however these are set — Epic comes from the Hollow and creatures, '
      + 'Legendary only from glitter drifts. The Whiteout multiplies the region value up to the maximum.';
    this.sink.appendChild(rarityHelp);
    const rarity = this.grid();
    const fogged = div({ margin: '8px 0 0', opacity: '0.72', fontSize: '12px', lineHeight: '1.45' });
    const refreshFog = (): void => {
      fogged.textContent = `In ${DANGER_THREAT_NAMES.fog}: ${AREA_THEME_IDS.map((theme) => {
        const base = blueprints.rareShareBpsByTheme[theme];
        const raised = Math.min(
          Math.floor((base * blueprints.fogRareMultiplierBps) / 10_000),
          blueprints.rareShareMaxBps,
        );
        return `${theme} ${(raised / 100).toFixed(1)}%`;
      }).join(' · ')}`;
    };
    rarity.append(
      ...AREA_THEME_IDS.map((theme) => this.numberField(
        `${this.pretty(theme)} rare share (bps)`,
        blueprints.rareShareBpsByTheme[theme],
        (v) => { blueprints.rareShareBpsByTheme[theme] = v; refreshFog(); },
        0,
        10_000,
      )),
      this.numberField(
        `${DANGER_THREAT_NAMES.fog} multiplier (bps)`,
        blueprints.fogRareMultiplierBps,
        (v) => { blueprints.fogRareMultiplierBps = v; refreshFog(); },
        0,
      ),
      this.numberField('Rare share maximum (bps)', blueprints.rareShareMaxBps, (v) => { blueprints.rareShareMaxBps = v; refreshFog(); }, 0, 10_000),
    );
    refreshFog();
    this.sink.append(rarity, fogged);

    this.sink.appendChild(this.subheading('Tier weights'));
    const weightHelp = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    weightHelp.textContent = 'Relative shares, not percentages: a tier\'s share is fixed and the recipes inside it split '
      + 'it evenly, so adding recipes to a tier never changes how often that tier comes up. Tiers with nothing left to '
      + 'learn are skipped before the roll.';
    this.sink.appendChild(weightHelp);
    const weights = this.grid();
    const raiderWeights = blueprints.raiderTierWeights;
    const cacheWeights = blueprints.stormCacheTierWeights;
    weights.append(
      this.numberField('Hollow · Common weight', raiderWeights.common, (v) => { raiderWeights.common = v; }, 0),
      this.numberField('Hollow · Rare weight', raiderWeights.rare, (v) => { raiderWeights.rare = v; }, 0),
      this.numberField('Hollow · Epic weight', raiderWeights.epic, (v) => { raiderWeights.epic = v; }, 0),
      this.numberField('Glitter drift · Rare weight', cacheWeights.rare, (v) => { cacheWeights.rare = v; }, 0),
      this.numberField('Glitter drift · Epic weight', cacheWeights.epic, (v) => { cacheWeights.epic = v; }, 0),
      this.numberField('Glitter drift · Legendary weight', cacheWeights.legendary, (v) => { cacheWeights.legendary = v; }, 0),
    );
    this.sink.appendChild(weights);

    this.sink.appendChild(this.subheading('Glitter drifts (the Shake)'));
    const cacheHelp = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    cacheHelp.textContent = `Caches are scattered where the player is standing when a ${DANGER_THREAT_NAMES.storm} `
      + 'begins and swept away when it ends, opened or not. They are the only routine source of a Legendary blueprint, '
      + 'and the odds below are per cache — set them to 10000 to make every cache carry one.';
    this.sink.appendChild(cacheHelp);
    const caches = this.grid();
    caches.append(
      this.numberField('Caches per storm', blueprints.stormCachesPerStorm, (v) => { blueprints.stormCachesPerStorm = v; }, 0),
      this.numberField('Odds a cache holds one (bps)', blueprints.stormCacheBlueprintBps, (v) => { blueprints.stormCacheBlueprintBps = v; }, 0, 10_000),
    );
    this.sink.appendChild(caches);
  }

  /**
   * Field sites: the guarded ruins that are the only source of salvage. The
   * refill rhythm is in survival cycles so a player learns one clock, and the
   * search times are in ticks (60 a second).
   */
  private renderOutlandsValues(): void {
    const outlands = this.draft.gameBalance.outlands;
    this.sink.append(this.heading('Field sites'));
    const help = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    help.textContent = 'Sites refill every N survival cycles. Searching takes the ticks below (60 = 1 s) and is '
      + 'interrupted by moving or taking damage. Guards return with the loot, never before. Changing sites per '
      + 'area moves no existing site; it adds or hides the highest-numbered ones.';
    this.sink.appendChild(help);
    const grid = this.grid();
    grid.append(
      this.numberField('Cycles between refills', outlands.restockCycles, (v) => { outlands.restockCycles = v; }, 1),
      this.numberField('Sites per area', outlands.sitesPerArea, (v) => { outlands.sitesPerArea = v; }, 0, 6),
      this.numberField('Search ticks', outlands.searchTicks, (v) => { outlands.searchTicks = v; }, 1),
      this.numberField('Strongbox search ticks', outlands.strongboxSearchTicks, (v) => { outlands.strongboxSearchTicks = v; }, 1),
      this.numberField('Guards per site', outlands.guardsPerSite, (v) => { outlands.guardsPerSite = v; }, 0, 6),
      this.numberField('Guard leash (tiles)', outlands.guardLeashTiles, (v) => { outlands.guardLeashTiles = v; }, 1),
      this.numberField('Strongbox blueprint odds (bps)', outlands.strongboxBlueprintBps, (v) => { outlands.strongboxBlueprintBps = v; }, 0, 10_000),
      this.numberField('Danger bonus loot rolls', outlands.dangerBonusRolls, (v) => { outlands.dangerBonusRolls = v; }, 0),
    );
    this.sink.appendChild(grid);

    // Hollow Heat, Warden Vaults and the Recall Flare (heat-and-vaults-plan.md).
    this.sink.append(this.heading('Hollow Heat'));
    const heatHelp = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    heatHelp.textContent = 'Each area holds 0–100 heat. 25 Stirred, 50 Hunted, 75 a Lieutenant hunts the player. '
      + 'Each tier adds a guard level and a roamer; from Hunted, extra loot picks. Heat cools one point per N ticks.';
    this.sink.appendChild(heatHelp);
    const heatGrid = this.grid();
    heatGrid.append(
      this.numberField('Heat per crate', outlands.heatPerCrate, (v) => { outlands.heatPerCrate = v; }, 0, 100),
      this.numberField('Heat per strongbox', outlands.heatPerStrongbox, (v) => { outlands.heatPerStrongbox = v; }, 0, 100),
      this.numberField('Heat per vault door', outlands.heatPerVaultDoor, (v) => { outlands.heatPerVaultDoor = v; }, 0, 100),
      this.numberField('Heat per guard kill', outlands.heatPerGuardKill, (v) => { outlands.heatPerGuardKill = v; }, 0, 100),
      this.numberField('Heat per roamer kill', outlands.heatPerRoamerKill, (v) => { outlands.heatPerRoamerKill = v; }, 0, 100),
      this.numberField('Heat per Recall Flare', outlands.heatPerRecall, (v) => { outlands.heatPerRecall = v; }, 0, 100),
      this.numberField('Cooling (ticks per point)', outlands.heatDecayTicksPerPoint, (v) => { outlands.heatDecayTicksPerPoint = v; }, 1),
      this.numberField('Lieutenant kill cools by', outlands.heatLieutenantCooling, (v) => { outlands.heatLieutenantCooling = v; }, 0, 100),
    );
    this.sink.appendChild(heatGrid);

    this.sink.append(this.heading('Warden Vaults and Recall Flare'));
    const vaultGrid = this.grid();
    vaultGrid.append(
      this.numberField('Vault guards', outlands.vaultGuards, (v) => { outlands.vaultGuards = v; }, 0, 6),
      this.numberField('Vault door ticks', outlands.vaultDoorSearchTicks, (v) => { outlands.vaultDoorSearchTicks = v; }, 1),
      this.numberField('Strongboxes per Vault Key', outlands.strongboxesPerVaultKey, (v) => { outlands.strongboxesPerVaultKey = v; }, 0),
      this.numberField('Recall channel ticks', outlands.recallChannelTicks, (v) => { outlands.recallChannelTicks = v; }, 1),
      this.numberField('Recall radius (tiles)', outlands.recallRadiusTiles, (v) => { outlands.recallRadiusTiles = v; }, 1),
      this.numberField('Recall alert (tiles)', outlands.recallAlertTiles, (v) => { outlands.recallAlertTiles = v; }, 0),
    );
    this.sink.appendChild(vaultGrid);
  }

  /**
   * The danger minute: when a raid arrives, how big it is, what it aims at, and
   * how fast being caught outside kills you. Grouped together because tuning any
   * one of them in isolation is what makes a raid feel unfair.
   */
  private renderRaidValues(): void {
    const raid = this.draft.gameBalance.raid;
    this.sink.append(this.heading('Raid & danger phase'));
    const help = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    help.textContent = 'Exposure starts at the first value and climbs by the ramp each further second, up to the maximum. '
      + 'Target priority decides what a wave chews through first — leading with the Air Purifier ends shelter, and losing shelter is what kills the player.';
    this.sink.appendChild(help);

    this.sink.appendChild(this.subheading('Danger phase length'));
    const lengths = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    lengths.textContent = `Each danger element runs for its own length. A new world opens with ${
      DANGER_ONBOARDING_THREATS.map((threat) => DANGER_THREAT_NAMES[threat]).join(', ')
    }, then repeats ${
      DANGER_ROTATION_THREATS.map((threat) => DANGER_THREAT_NAMES[threat]).join(', ')
    } forever — so a cycle lasts the safe phase plus whichever one is next.`;
    this.sink.appendChild(lengths);
    const phases = this.grid();
    phases.append(...DANGER_THREAT_IDS.map((threat) => this.numberField(
      `${DANGER_THREAT_NAMES[threat]} phase (seconds)`,
      raid.dangerPhaseSecondsByThreat[threat],
      (v) => { raid.dangerPhaseSecondsByThreat[threat] = v; },
      1,
    )));
    this.sink.appendChild(phases);

    this.sink.appendChild(this.subheading('Timing & exposure'));
    const timing = this.grid();
    timing.append(
      this.numberField('Safe phase (seconds)', raid.safePhaseSeconds, (v) => { raid.safePhaseSeconds = v; }, 1),
      this.numberField('Hollow spawn delay (seconds)', raid.spawnDelaySeconds, (v) => { raid.spawnDelaySeconds = v; }, 0),
      this.numberField('Grace before exposure (seconds)', raid.graceSeconds, (v) => { raid.graceSeconds = v; }, 0),
      this.numberField('Exposure HP/s at first', raid.exposureDamagePerSecond, (v) => { raid.exposureDamagePerSecond = v; }, 0),
      this.numberField('Exposure ramp HP/s', raid.exposureRampPerSecond, (v) => { raid.exposureRampPerSecond = v; }, 0),
      this.numberField('Exposure HP/s maximum', raid.exposureMaxDamagePerSecond, (v) => { raid.exposureMaxDamagePerSecond = v; }, 0),
    );
    this.sink.appendChild(timing);

    this.sink.appendChild(this.subheading('Wave size'));
    const wave = this.grid();
    wave.append(
      this.numberField('Hollow in the first wave', raid.waveBaseSize, (v) => { raid.waveBaseSize = v; }, 1),
      this.numberField('Maximum regular Hollow per wave', raid.waveMaxSize, (v) => { raid.waveMaxSize = v; }, 1),
      this.numberField('Extra Hollow per cycle (tenths)', raid.waveGrowthTenths, (v) => { raid.waveGrowthTenths = v; }, 0),
      this.numberField('Extra per √Homestead Rating (tenths)', raid.waveRatingTenths, (v) => { raid.waveRatingTenths = v; }, 0),
      this.selectField('Target priority', raid.targetPriority, ['purifier-last', 'purifier-first', 'nearest', 'player-first'], (v) => {
        raid.targetPriority = v as RaidTargetPriority;
      }),
    );
    this.sink.appendChild(wave);

    this.renderArcaneStormValues();

    this.sink.append(this.heading('Defences'));
    const defense = this.draft.gameBalance.defense;
    const defenceValues = this.grid();
    defenceValues.append(
      this.numberField('Turret damage', defense.turretDamage, (v) => { defense.turretDamage = v; }, 0),
      this.numberField('Turret cooldown (ticks)', defense.turretCooldownTicks, (v) => { defense.turretCooldownTicks = v; }, 1),
      this.numberField('Turret range (tiles)', defense.turretRangeTiles, (v) => { defense.turretRangeTiles = v; }, 1),
      this.numberField('Turret arrow capacity', defense.turretAmmoCapacity, (v) => { defense.turretAmmoCapacity = v; }, 1),
      this.numberField('Turret shots when away', defense.turretAbsentRoundShots, (v) => { defense.turretAbsentRoundShots = v; }, 0),
      this.numberField('Your shot cooldown (ticks)', defense.playerShotCooldownTicks, (v) => { defense.playerShotCooldownTicks = v; }, 1),
      this.numberField('Hollow detection range (tiles)', defense.raiderAggroRangeTiles, (v) => { defense.raiderAggroRangeTiles = v; }, 1),
      this.numberField('Roamer leash (tiles)', defense.roamerLeashTiles, (v) => { defense.roamerLeashTiles = v; }, 1),
      this.numberField('Roamers per area', defense.roamersPerArea, (v) => { defense.roamersPerArea = v; }, 0),
      this.numberField('Roamer respawn (ticks)', defense.roamerRespawnTicks, (v) => { defense.roamerRespawnTicks = v; }, 1),
    );
    this.sink.appendChild(defenceValues);

    this.sink.append(this.heading('Structure health'));
    const structures = this.draft.gameBalance.structures;
    const structureValues = this.grid();
    for (const material of WALL_MATERIAL_IDS) {
      structureValues.appendChild(this.numberField(`${this.pretty(material)} wall HP`, structures.wallHp[material], (v) => {
        structures.wallHp[material] = v;
      }, 1));
    }
    for (const id of STRUCTURE_FACILITY_IDS) {
      structureValues.appendChild(this.numberField(`${this.pretty(id)} HP`, structures.facilityHp[id], (v) => {
        structures.facilityHp[id] = v;
      }, 1));
    }
    this.sink.appendChild(structureValues);
  }

  /** Every Hollow kind's fighting stats, on a page of its own so it is easy to find. */
  private renderHollowValues(): void {
    this.sink.append(this.heading('The Hollow'));
    const hollowHelp = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    hollowHelp.textContent = 'Fighting stats for each Hollow kind. Speed takes decimals: 1 is one pixel a tick, '
      + '0.5 is half that, down to 0.1. Targets first: Facilities is the usual raid; Player always hunts you; '
      + 'a part kind breaks the nearest one of those, then moves on to facilities. Raid timing and wave sizes are under Danger & raids.';
    this.sink.appendChild(hollowHelp);
    for (const definition of RAIDER_DEFINITIONS) {
      const editable = this.draft.gameBalance.raiders[definition.kindId];
      const details = this.details(definition.displayName, `${editable.maxHp} HP · ${editable.damage} damage`);
      const body = details.querySelector('[data-body]')!;
      const note = div({ marginTop: '8px', fontSize: '12px', opacity: '0.72', lineHeight: '1.45' });
      // The level 2 row is the sanity read: the multiplier is entered in basis
      // points, and seeing what a single level actually buys is faster than
      // doing the arithmetic to find out that 250 was a typo for 2500.
      const refresh = (): void => {
        const bps = editable.levelMultiplierBps;
        const windup = editable.windupTicks ?? definition.windupTicks ?? 0;
        const tiles = (editable.speedTenthsPerTick ?? editable.speedPxPerTick * 10) / 10 * TICKS_PER_SECOND / TILE_SIZE;
        note.textContent = `Walks ${tiles.toFixed(1)} tiles/s · hits about every ${(editable.attackCooldownTicks / TICKS_PER_SECOND).toFixed(1)}s`
          + (windup > 0 ? ` · winds up for ${(windup / TICKS_PER_SECOND).toFixed(2)}s` : ' · hits without warning')
          + ` · ${Math.floor(editable.damage * editable.wallDamagePercent / 100)} damage against walls`
          + ` · worth ${raiderBounty(editable)} coins`
          + ` · chases from ${(editable.aggroRangePx / TILE_SIZE).toFixed(1)} tiles`
          + ` · level 2: ${scaleByLevel(editable.maxHp, 2, bps)} HP`
          + `, ${scaleByLevel(editable.playerDamage, 2, bps)} damage to you`
          + `, ${raiderBounty({ maxHp: scaleByLevel(editable.maxHp, 2, bps) })} coins`;
      };
      const wholeSpeed = editable.speedPxPerTick;
      const values = this.grid();
      values.append(
        // Facilities is the shipped raid; a part kind walks to the nearest such part, then falls back to facilities.
        this.selectField('Targets first', editable.targetPriority ?? 'facilities', RAIDER_TARGET_PRIORITIES,
          (v) => { editable.targetPriority = v as RaiderTargetPriority; }),
        this.numberField('Max HP', editable.maxHp, (v) => { editable.maxHp = v; refresh(); }, 1),
        // Tenths override the whole-pixel speed; read it last so the field tracks it.
        this.scaledField('Speed (px/tick)', editable.speedTenthsPerTick ?? wholeSpeed * 10, 10, (v) => { editable.speedTenthsPerTick = v; refresh(); }, 0.1, wholeSpeed * 10),
        this.numberField('Damage per hit', editable.damage, (v) => { editable.damage = v; refresh(); }, 0),
        this.numberField('Damage to you', editable.playerDamage, (v) => { editable.playerDamage = v; refresh(); }, 0),
        this.numberField('Attack cooldown (ticks)', editable.attackCooldownTicks, (v) => { editable.attackCooldownTicks = v; refresh(); }, 1),
        // Shown with the shipped value when an older save has none stored.
        this.numberField('Wind-up before a hit (ticks, 0 = instant)', editable.windupTicks ?? definition.windupTicks ?? 0, (v) => { editable.windupTicks = v; refresh(); }, 0),
        this.numberField('Open after a dodge (ticks)', editable.openTicks ?? definition.openTicks ?? 0, (v) => { editable.openTicks = v; refresh(); }, 0),
        this.numberField('Wall damage (%)', editable.wallDamagePercent, (v) => { editable.wallDamagePercent = v; refresh(); }, 0),
        this.numberField('First raid it appears', editable.unlockCycle, (v) => { editable.unlockCycle = v; }, 0),
        this.numberField('Aggro range (px, 0 = never)', editable.aggroRangePx, (v) => { editable.aggroRangePx = v; refresh(); }, 0),
        this.numberField('Level Multiplier (bps)', editable.levelMultiplierBps, (v) => { editable.levelMultiplierBps = v; refresh(); }, 0),
      );
      body.appendChild(values);
      refresh();
      body.appendChild(note);
      this.sink.appendChild(details);
    }

  }

  /**
   * How far out the world gets dangerous, and how thickly it is stocked.
   *
   * Kept as its own section rather than folded into Defences because it is the
   * one place the difficulty curve is described: these four numbers decide what
   * level a player meets where, and everything else on the page only decides
   * what a given level is worth.
   */
  private renderWorldValues(): void {
    const world = this.draft.gameBalance.world;
    this.sink.append(this.heading('Enemy levels & population'));
    const help = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    const summary = div({ margin: '8px 0 0', opacity: '0.72', fontSize: '12px', lineHeight: '1.45' });
    help.textContent = 'Levels come from distance, never from your character level: every band of tiles out from '
      + 'the middle of an area adds one, and every ring of areas away from home adds more on top. '
      + 'A creature or Hollow keeps the level it spawned with. Changing these values '
      + 'values re-ranks what generates next, not what is already standing in the world.';
    this.sink.appendChild(help);

    const refresh = (): void => {
      // The far corner is the number worth seeing: it is what a player actually
      // walks into at the edge of the home area, and it moves fast when the
      // band tiles are tightened.
      const halfDiagonalTiles = Math.round(Math.hypot(WORLD_PX / 2, WORLD_PX / 2) / TILE_SIZE);
      const corner = Math.min(
        Math.max(1, world.maxEnemyLevel),
        1 + Math.floor(halfDiagonalTiles / Math.max(1, world.levelBandTiles)),
      );
      summary.textContent = `Town is level 1 · the far corner of the home area is level ${corner}`
        + ` · one ring out adds ${world.levelsPerAreaRing}`
        + ` · nothing ever passes level ${world.maxEnemyLevel}`;
    };

    const values = this.grid();
    values.append(
      this.numberField('Tiles per level band', world.levelBandTiles, (v) => { world.levelBandTiles = v; refresh(); }, 1),
      this.numberField('Levels per area ring', world.levelsPerAreaRing, (v) => { world.levelsPerAreaRing = v; refresh(); }, 0),
      this.numberField('Maximum enemy level', world.maxEnemyLevel, (v) => { world.maxEnemyLevel = v; refresh(); }, 1),
      this.numberField('Creatures per area', world.creaturesPerArea, (v) => { world.creaturesPerArea = v; }, 0),
    );
    this.sink.appendChild(values);
    refresh();
    this.sink.appendChild(summary);
  }

  /** Wild-creature battle stats; identity, abilities, and roles stay in content. */
  private renderCreatureValues(): void {
    this.sink.append(this.heading('Creatures'));
    const help = div({ margin: '0 0 10px', opacity: '0.76', fontSize: '12px', lineHeight: '1.45' });
    help.textContent = 'Battle stats for wild creatures. Tame ease and dodge are basis points, where 10000 is 100%. '
      + 'Already-tamed companions keep the species stats, so these apply to both sides of a battle. '
      + 'Level Multiplier is what one level adds, also in basis points: 2500 is a quarter of base per level, '
      + 'applied to health and damage only — a levelled creature is a longer fight, never a faster one.';
    this.sink.appendChild(help);

    for (const definition of CREATURE_DEFINITIONS) {
      const editable = this.draft.gameBalance.creatures[definition.speciesId];
      const details = this.details(definition.displayName, `${definition.temperament} · ${editable.maxHp} HP`);
      const body = details.querySelector('[data-body]')!;
      const note = div({ marginTop: '8px', fontSize: '12px', opacity: '0.72', lineHeight: '1.45' });
      const refresh = (): void => {
        const bps = editable.levelMultiplierBps;
        note.textContent = editable.aggroRangePx > 0
          ? `Chases from ${(editable.aggroRangePx / TILE_SIZE).toFixed(1)} tiles`
            + ` · level 2: ${scaleByLevel(editable.maxHp, 2, bps)} HP,`
            + ` ${scaleByLevel(editable.attackPower, 2, bps)} attack`
          : `Never attacks unprovoked · level 2: ${scaleByLevel(editable.maxHp, 2, bps)} HP,`
            + ` ${scaleByLevel(editable.attackPower, 2, bps)} attack`;
      };
      const values = this.grid();
      values.append(
        this.numberField('Max HP', editable.maxHp, (v) => { editable.maxHp = v; refresh(); }, 1),
        this.numberField('Attack power', editable.attackPower, (v) => { editable.attackPower = v; refresh(); }, 0),
        this.numberField('Defense', editable.defense, (v) => { editable.defense = v; }, 0),
        this.numberField('Tame ease (bps)', editable.tameEaseBps, (v) => { editable.tameEaseBps = v; }, 0, 10_000),
        this.numberField('Dodge chance (bps)', editable.dodgeBps, (v) => { editable.dodgeBps = v; }, 0, 10_000),
        this.numberField('Move speed', editable.moveSpeed, (v) => { editable.moveSpeed = v; }, 1),
        this.numberField('Attack range', editable.attackRange, (v) => { editable.attackRange = v; }, 1),
        this.numberField('World speed (px/tick)', editable.speedPxPerTick, (v) => { editable.speedPxPerTick = v; }, 1),
        this.numberField('World attack range (px)', editable.attackRangePx, (v) => { editable.attackRangePx = v; }, 1),
        this.numberField('Attack interval (ticks)', editable.attackIntervalTicks, (v) => { editable.attackIntervalTicks = v; }, 1),
        this.numberField('Wind-up before a hit (ticks, 0 = instant)', editable.windupTicks, (v) => { editable.windupTicks = v; }, 0),
        this.numberField('Open after a dodge (ticks)', editable.openTicks, (v) => { editable.openTicks = v; }, 0),
        this.numberField('Aggro range (px, 0 = never)', editable.aggroRangePx, (v) => { editable.aggroRangePx = v; refresh(); }, 0),
        this.numberField('Leash (px)', editable.leashPx, (v) => { editable.leashPx = v; }, 1),
        this.numberField('Kite distance (px)', editable.preferredRangePx, (v) => { editable.preferredRangePx = v; }, 0),
        this.numberField('Level Multiplier (bps)', editable.levelMultiplierBps, (v) => { editable.levelMultiplierBps = v; refresh(); }, 0),
      );
      body.appendChild(values);
      refresh();
      body.appendChild(note);
      this.sink.appendChild(details);
    }
  }

  /** `baseMode`: tools edit their base per target, bows hide it (one shot damage covers every target), Bolt only shows it. */
  private damageTargetEditor(
    kind: StrikeTarget,
    loadout: { damageByTarget: Record<StrikeTarget, number>; damageMultiplierBpsByTarget: Record<StrikeTarget, number>; wearMultiplierByTarget?: Record<StrikeTarget, number> },
    baseMode: 'shown' | 'editable' | 'hidden' = 'shown',
  ): HTMLElement {
    const base = loadout.damageByTarget[kind];
    // Rendered through the tracked draft, the loadout knows where it lives.
    const at = (loadout as unknown as Record<symbol, DraftPath | undefined>)[PATH];
    const paths = at ? {
      base: [...at, 'damageByTarget', kind],
      damage: [...at, 'damageMultiplierBpsByTarget', kind],
      ...(loadout.wearMultiplierByTarget ? { wear: [...at, 'wearMultiplierByTarget', kind] } : {}),
    } : {};
    return this.targetEditor(kind, base > 0 ? loadout.damageMultiplierBpsByTarget[kind] : 0,
      loadout.wearMultiplierByTarget?.[kind] ?? 0, (multiplier, wear) => {
        loadout.damageMultiplierBpsByTarget[kind] = multiplier;
        if (multiplier > 0 && loadout.damageByTarget[kind] === 0) {
          loadout.damageByTarget[kind] = Math.max(1, ...Object.values(loadout.damageByTarget));
        }
        if (loadout.wearMultiplierByTarget) loadout.wearMultiplierByTarget[kind] = wear;
      }, !!loadout.wearMultiplierByTarget,
      baseMode === 'hidden' ? undefined : base || Math.max(1, ...Object.values(loadout.damageByTarget)), paths,
      baseMode === 'editable' ? { get: () => loadout.damageByTarget[kind], set: (value) => { loadout.damageByTarget[kind] = value; } } : undefined);
  }

  private targetEditor(
    kind: StrikeTarget,
    initialDamage: number,
    initialWear: number,
    set: (damage: number, wear: number) => void,
    showWear = true,
    baseDamage?: number,
    paths: { base?: DraftPath; damage?: DraftPath; wear?: DraftPath } = {},
    base?: { get: () => number; set: (value: number) => void },
  ): HTMLElement {
    const row = div({ display: 'grid', gridTemplateColumns: base ? 'repeat(3, minmax(0, 1fr))' : 'minmax(145px, 1.2fr) 1fr 1fr', gap: '8px', alignItems: 'end', marginTop: '8px', padding: '9px', borderRadius: '9px', background: 'rgba(255,255,255,0.045)' });
    let damage = initialDamage; let wear = initialWear;
    row.dataset[ADMIN_FIELD] = TARGET_LABELS[kind];
    const enabled = this.checkboxField(TARGET_LABELS[kind], damage > 0, (checked) => {
      damage = checked ? Math.max(10_000, damage) : 0;
      if (checked) wear = Math.max(1, wear);
      damageInput.value = String(damage / 10_000); wearInput.value = String(wear);
      damageInput.disabled = !checked; wearInput.disabled = !checked || !showWear;
      set(damage, wear);
      // Switching a target on can give it a first base damage.
      if (base && baseInput) { baseInput.value = String(base.get()); baseInput.disabled = !checked; }
      this.refreshChanges();
    });
    if (base) enabled.style.gridColumn = '1 / -1';
    this.lastRead = paths.base;
    // At least 1 while the target is on: the checkbox is what switches it off.
    const baseField = base && this.numberField('Base damage', base.get(), (v) => { base.set(Math.max(1, v)); }, 1);
    const baseInput = baseField?.querySelector('input');
    if (baseInput) {
      baseInput.disabled = damage <= 0;
      baseInput.addEventListener('change', () => { baseInput.value = String(base!.get()); });
    }
    this.lastRead = paths.damage;
    const damageField = this.scaledField(base || baseDamage === undefined ? 'Damage multiplier' : `Damage multiplier (base ${baseDamage})`, damage, 10_000, (v) => { damage = v; set(damage, wear); });
    const damageInput = damageField.querySelector('input')!;
    this.lastRead = paths.wear;
    const wearField = this.numberField('Wear multiplier', wear, (v) => { wear = v; set(damage, wear); }, 0);
    const wearInput = wearField.querySelector('input')!;
    damageInput.disabled = damage <= 0;
    wearInput.disabled = damage <= 0 || !showWear;
    if (!showWear) wearField.style.visibility = 'hidden';
    row.append(enabled, ...(baseField ? [baseField] : []), damageField, wearField);
    return row;
  }

  private renderFirebaseAccess(): void {
    const card = div({ margin: '0 0 12px', padding: '10px', borderRadius: '9px', background: 'rgba(255,255,255,0.055)', display: 'grid', gap: '8px' });
    const source = this.globalBalance.source === 'local-fallback'
      ? 'Local last-known-good fallback (Firebase not loaded)'
      : `${this.globalBalance.source === 'firebase' ? 'Firebase' : 'Firebase offline cache'} revision ${this.globalBalance.revision}`;
    const summary = div({ fontSize: '12px', lineHeight: '1.45', color: '#c9d6cc' });
    summary.textContent = `Global source: ${source}`;
    // `load` reports the failure that chose the source; without it a timeout, a
    // missing config, and a document that failed validation all look identical.
    const detail = div({
      fontSize: '11px', lineHeight: '1.4',
      color: this.globalBalance.source === 'local-fallback' ? '#ffbd9c' : 'rgba(201,214,204,0.72)',
    });
    detail.textContent = this.globalBalance.detail;
    const summaryText = div({ display: 'grid', gap: '3px', flex: '1', minWidth: '190px' });
    summaryText.append(summary, detail);
    const reload = uiButton('Reload from Firebase', () => { void this.reloadGlobal(reload); });
    reload.style.minHeight = '38px';
    reload.dataset.testid = 'admin-reload-global';
    const summaryRow = div({ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' });
    summaryRow.append(summaryText, reload);
    card.appendChild(summaryRow);

    if (!this.globalBalance.configured) {
      const warning = div({ color: '#ffbd9c', fontSize: '12px' });
      warning.textContent = 'Firebase web configuration is missing. Add the VITE_FIREBASE_* values before publishing.';
      card.appendChild(warning);
    } else if (!this.reviewing) {
      // While editing, one line is enough; the sign-in form waits in the review, where publishing happens.
      const identity = div({ fontSize: '12px', color: 'rgba(201,214,204,0.85)' });
      identity.textContent = this.globalBalance.signedInEmail
        ? `Signed in as ${this.globalBalance.signedInEmail}`
        : 'Not signed in. Sign in on the review page to publish.';
      summaryText.appendChild(identity);
    } else if (this.globalBalance.signedInEmail) {
      const row = div({ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' });
      const identity = div({ flex: '1', fontSize: '12px' });
      identity.textContent = `Signed in as ${this.globalBalance.signedInEmail}`;
      const signOut = uiButton('Sign out', () => {
        void this.globalBalance.signOut().then(() => { this.setStatus('Signed out', true); this.render(); });
      });
      row.append(identity, signOut); card.appendChild(row);
    } else {
      const form = div({ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '8px', alignItems: 'end' });
      const email = this.textField('Admin email', 'email');
      const password = this.textField('Password', 'password');
      const signIn = uiButton('Sign in', () => {
        signIn.disabled = true;
        void this.globalBalance.signIn(email.input.value, password.input.value)
          .then(() => { this.setStatus('Admin signed in', true); this.render(); })
          .catch((error: unknown) => { this.setStatus(this.errorMessage(error), false); signIn.disabled = false; });
      });
      form.append(email.wrapper, password.wrapper, signIn); card.appendChild(form);
    }
    const previous = this.firebaseAccessCard;
    if (previous?.isConnected) {
      const hiddenDisplay = this.hiddenContent.get(previous);
      if (hiddenDisplay !== undefined) {
        this.hiddenContent.delete(previous);
        this.hiddenContent.set(card, hiddenDisplay);
        card.style.display = 'none';
      }
      previous.replaceWith(card);
    } else this.content.prepend(card);
    this.firebaseAccessCard = card;
    if (searchTerms(this.searchInput.value).length) this.applySearch();
  }

  /**
   * Re-run the boot-time global load so a stale tab can publish again. Publish
   * compares the revision this tab loaded against the live document, and `load`
   * is the only thing that moves that number, so without this the sole cure for
   * "Firebase is at revision N" is a full page reload.
   */
  private async reloadGlobal(reload: HTMLButtonElement): Promise<void> {
    reload.disabled = true;
    this.pushButton.disabled = true;
    this.setStatus('Reloading global values from Firebase…', true);
    try {
      // The live balance is the fallback so a failed reload leaves the running
      // game on the values it already had.
      const loaded = await this.globalBalance.load(this.state.gameBalance);
      if (loaded.source === 'local-fallback') {
        this.setStatus(`Firebase reload failed: ${loaded.detail}`, false);
        return;
      }
      const applied = applyGameBalance(this.state, loaded.values);
      if (!applied.ok) throw new Error(applied.message);
      this.previewCamera(this.state.gameBalance.camera);
      // Staged global edits were made against the revision just replaced;
      // republishing them would overwrite whoever moved the document. Local
      // staged edits are independent of the global document, so they survive.
      this.draft.gameBalance = createAdminDraft(this.state).gameBalance;
      this.reviewing = false;
      this.onPushed();
      this.setStatus(`${loaded.detail} · staged global edits were discarded`, true);
    } catch (error) {
      this.setStatus(this.errorMessage(error), false);
    } finally {
      this.render();
    }
  }

  private async push(): Promise<void> {
    if (this.activeView === 'local') {
      const result = applyLocalAdminUpdate(this.state, this.draft);
      this.setStatus(result.message, result.ok);
      if (!result.ok) return;
      this.resetDraft();
      this.onPushed();
      this.rerender();
      return;
    }

    // The first press only opens the review; the review's button publishes.
    if (!this.reviewing) {
      this.reviewing = true;
      this.render();
      this.content.scrollTop = 0;
      this.panel.scrollTop = 0;
      this.setStatus(this.viewHint(), true);
      return;
    }
    const validationError = validateGameBalance(this.draft.gameBalance);
    if (validationError) { this.setStatus(validationError, false); return; }
    this.pushButton.disabled = true;
    this.setStatus('Publishing global values to Firebase…', true);
    try {
      const revision = await this.globalBalance.publish(this.draft.gameBalance);
      const applied = applyGameBalance(this.state, this.draft.gameBalance);
      if (!applied.ok) throw new Error(applied.message);
      this.previewCamera(this.state.gameBalance.camera);
      this.resetDraft();
      this.reviewing = false;
      this.onPushed();
      this.render();
      this.setStatus(`Firebase revision ${revision} published and applied`, true);
    } catch (error) {
      this.setStatus(this.errorMessage(error), false);
    } finally {
      this.syncFooter();
    }
  }

  /**
   * Every staged balance change before it goes to every player: where it is,
   * old → new, and its own reset. Publishing still validates, signs in to
   * Firebase and checks the revision exactly as before.
   */
  private renderReview(): void {
    this.renderFirebaseAccess();
    const changes = this.balanceChanges();
    const intro = div({ margin: '0 0 10px', fontSize: '13px', lineHeight: '1.45' });
    intro.textContent = changes.length
      ? `${changes.length} change${changes.length === 1 ? '' : 's'} against revision ${this.globalBalance.revision}. Publishing sends them to every player.`
      : 'Nothing differs from the published values.';
    this.content.appendChild(intro);
    const invalid = validateGameBalance(this.draft.gameBalance);
    if (invalid) {
      const warning = div({ margin: '0 0 10px', color: '#ffb3a7', fontSize: '13px' });
      warning.setAttribute('role', 'alert');
      warning.textContent = `Fix before publishing: ${invalid}`;
      this.content.appendChild(warning);
    }
    for (const category of BALANCE_CATEGORIES) {
      const inCategory = changes.filter(change => this.changeCategory(change) === category.id);
      if (!inCategory.length) continue;
      this.content.append(this.heading(category.label));
      const list = div({});
      list.className = 'elaris-admin-review';
      for (const change of inCategory) {
        const field = this.fieldAt(change.path);
        const label = field?.label ?? this.pretty(change.path[change.path.length - 1]!);
        const context = field?.context || change.path.slice(1, -1).map(part => this.pretty(part)).join(' › ');
        const format = field?.format ?? ((value: unknown) => value === undefined ? '—' : String(value));
        const row = div({});
        row.className = 'elaris-admin-review-row';
        row.dataset[ADMIN_FIELD] = `${context} ${label}`;
        const where = div({});
        const place = document.createElement('small'); place.textContent = context;
        const name = document.createElement('strong'); name.textContent = label;
        where.append(place, name);
        const values = document.createElement('span');
        values.className = 'elaris-admin-review-values';
        values.textContent = `${format(change.from)} → ${format(change.to)}`;
        const reset = uiButton('Reset', () => {
          writePath(this.draft, change.path, change.from);
          this.previewCamera(this.draft.gameBalance.camera);
          this.rerender();
          this.setStatus(`${label} put back`, true);
        });
        row.append(where, values, reset);
        list.appendChild(row);
      }
      this.content.appendChild(list);
    }
  }

  private textField(label: string, type: 'email' | 'password'): { wrapper: HTMLLabelElement; input: HTMLInputElement } {
    const wrapper = document.createElement('label');
    Object.assign(wrapper.style, { display: 'grid', gap: '5px', fontSize: '12px', color: 'rgba(232,240,234,0.8)' });
    const input = document.createElement('input');
    input.type = type; input.autocomplete = type === 'email' ? 'username' : 'current-password';
    Object.assign(input.style, this.inputStyle());
    wrapper.append(label, input);
    return { wrapper, input };
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'Firebase operation failed';
  }

  private weightField(label: string, hundredths: number, set: (value: number) => void, min = 0): HTMLElement {
    return this.scaledField(label, hundredths, BAG_WEIGHT_SCALE, set, min);
  }

  /**
   * A decimal editor over a fixed-point value. The field shows and accepts the
   * number the player is promised — 0.25 health a second — while what is staged
   * stays the whole number the save has to hold.
   */
  private scaledField(label: string, stored: number, scale: number, set: (value: number) => void, min = 0, unset?: number): HTMLElement {
    return this.numberField(label, stored / scale, (value) => {
      set(Math.round(value * scale));
    }, min, 9_999_999, 1 / scale, scale, unset);
  }

  /**
   * A labelled control in a box that also holds its change line. The label
   * stays the control's whole name, so the "old → new" line never renames it.
   */
  private fieldBox(label: string, control: HTMLElement, path: DraftPath | undefined, format: (value: unknown) => string): HTMLDivElement {
    const box = div({ display: 'grid', gap: '5px', minWidth: '0', alignContent: 'start' });
    box.dataset[ADMIN_FIELD] = label;
    const wrapper = document.createElement('label');
    Object.assign(wrapper.style, { display: 'grid', gap: '5px', minWidth: '0', fontSize: '12px', color: 'rgba(232,240,234,0.8)' });
    wrapper.append(label, control);
    box.appendChild(wrapper);
    if (path) this.track(box, label, path, format);
    return box;
  }

  /** `unset` is what an absent stored value means, so the change line reads "1 → 0.3", not "— → 0.3". */
  private numberField(label: string, value: number, set: (value: number) => void, min: number, max = 999_999_999, step = 1, scale = 1, unset?: number): HTMLDivElement {
    const path = this.consumeRead();
    const input = document.createElement('input');
    input.type = 'number'; input.step = String(step); input.min = String(min); input.max = String(max); input.value = String(value);
    Object.assign(input.style, this.inputStyle());
    input.addEventListener('input', () => {
      if (input.value === '') return;
      set(Number(input.value));
      this.refreshChanges();
    });
    return this.fieldBox(label, input, path, (stored) => {
      const shown = stored ?? unset;
      return shown === undefined ? '—' : String(Number(shown) / scale);
    });
  }

  private selectField(label: string, value: string, options: readonly string[], set: (value: string) => void): HTMLDivElement {
    const path = this.consumeRead();
    const select = document.createElement('select');
    Object.assign(select.style, this.inputStyle());
    for (const option of options) { const element = document.createElement('option'); element.value = option; element.textContent = this.pretty(option); select.appendChild(element); }
    select.value = value;
    select.addEventListener('change', () => { set(select.value); this.refreshChanges(); });
    return this.fieldBox(label, select, path, (stored) => stored === undefined ? '—' : this.pretty(String(stored)));
  }

  /** `track` compares a checkbox over a list (a known blueprint, say) with where it started. */
  private checkboxField(
    label: string, checked: boolean, set: (checked: boolean) => void,
    track?: { read: (draft: AdminDraft) => boolean; write: (draft: AdminDraft, value: unknown) => void },
  ): HTMLDivElement {
    this.lastRead = undefined;
    const box = div({ display: 'grid', gap: '4px', minWidth: '0', alignContent: 'start' });
    box.dataset[ADMIN_FIELD] = label;
    const wrapper = document.createElement('label');
    Object.assign(wrapper.style, { display: 'flex', alignItems: 'center', gap: '8px', minHeight: '42px', padding: '6px 9px', boxSizing: 'border-box', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', background: 'rgba(255,255,255,0.035)', fontSize: '12px' });
    const input = document.createElement('input'); input.type = 'checkbox'; input.checked = checked;
    input.addEventListener('change', () => { set(input.checked); this.refreshChanges(); });
    wrapper.append(input, label);
    box.appendChild(wrapper);
    if (track) {
      this.tracked.set(box, {
        label, category: this.renderingCategory, read: track.read, write: track.write, context: '',
        format: (known) => known ? 'on' : 'off',
      });
    }
    return box;
  }

  /**
   * A collapsible card, remembering whether it was open.
   *
   * The panel rebuilds its whole content on render, and it renders again when
   * Firebase auth settles — which used to slam every open card shut underneath
   * whoever was reading it. The open set is keyed by title, so a card reopens
   * itself wherever it lands in the rebuilt list.
   */
  private details(title: string, summary: string): HTMLDetailsElement {
    const details = document.createElement('details');
    Object.assign(details.style, { marginTop: '8px', border: '1px solid rgba(255,255,255,0.13)', borderRadius: '10px', background: 'rgba(255,255,255,0.035)', overflow: 'hidden' });
    const heading = document.createElement('summary'); heading.textContent = `${title} · ${summary}`;
    Object.assign(heading.style, { cursor: 'pointer', padding: '12px', fontWeight: '700', touchAction: 'manipulation' });
    const body = div({ padding: '0 12px 12px' }); body.dataset['body'] = '';
    details.append(heading, body);
    details.open = this.openDetails.has(title);
    details.dataset.adminCard = title;
    details.addEventListener('toggle', () => {
      // A card opened by a search closes again when the search is cleared.
      if (searchTerms(this.searchInput.value).length) return;
      if (details.open) this.openDetails.add(title); else this.openDetails.delete(title);
    });
    return details;
  }

  private grid(): HTMLDivElement { return div({ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '9px' }); }
  private heading(label: string): HTMLDivElement { const h = this.subheading(label); h.style.marginTop = this.sink.childElementCount === 0 ? '0' : '20px'; h.style.color = '#ffe08a'; h.dataset[ADMIN_HEADING] = ''; return h; }
  private subheading(label: string): HTMLDivElement { const h = div({ margin: '14px 0 8px', fontSize: '12px', fontWeight: '800', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'rgba(232,240,234,0.7)' }); h.textContent = label; return h; }
  private inputStyle(): Partial<CSSStyleDeclaration> { return { width: '100%', minHeight: '40px', padding: '8px', boxSizing: 'border-box', border: '1px solid rgba(255,255,255,0.18)', borderRadius: '7px', background: '#18271e', color: '#f2f6f3', font: '14px system-ui, sans-serif' }; }
  private pretty(value: string): string { return value.replace(/-/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()); }
  private setStatus(message: string, ok: boolean): void { this.status.textContent = message; this.status.style.color = ok ? '#b9dfc2' : '#ffb3a7'; }
  destroy(): void {
    if (this.systemTimer !== undefined) window.clearInterval(this.systemTimer);
    if (this.peekTimer !== undefined) window.clearTimeout(this.peekTimer);
    this.button.remove();
    this.root.remove();
  }
}
