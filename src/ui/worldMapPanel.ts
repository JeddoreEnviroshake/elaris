import './magicMap.css';
import { pinnedQuest } from './questPin';
import { ELARIS_WAYSTONE_TILE } from '../content/townDefences';
import { CIVIC_BUILDINGS, CORE_CIVIC_BUILDINGS, DISTRICTS } from '../content/civicBuild';
import { isCivicRebuilt, isDistrictOpen } from '../simulation/elarisFall';
import { drawAtlasSettlement, drawMapRelief, drawPlayerArrow } from './mapArt';
import { drawWildernessContours } from './geographyMap';
import { SILVERFALL, SILVERFALL_PLATFORMS } from '../content/silverfall';
import { RESIDENT_CHAPTERS } from '../content/residentRestoration';
import { WORLD_PX, WORLD_TILES } from '../config/platform';
import { GLOBE_CORNER_RADIUS_TILES } from '../content/snowGlobe';
import {
  AUTHORED_WORLD_AREAS,
  WORLD_AREA_COLUMNS,
  WORLD_AREA_COUNT,
  WORLD_AREA_ROWS,
  WORLD_BOUNDS,
  type AuthoredWorldArea,
} from '../content/world';
import { describeArea } from '../simulation/areas';
import { terrainAt } from '../simulation/landscape';
import { questViews } from '../simulation/progression';
import { npcIsDead } from '../simulation/npcConsequences';
import type { BuildingState, GameState } from '../simulation/state';
import { REGIONAL_IDENTITIES } from '../content/regions';
import { hasDiscoveredRegionalLandmark, regionalContractView, regionalMasteryView } from '../simulation/regionalProgress';
import { windmillObjective } from '../simulation/windmillRepair';
import { waystoneDestinations, waystoneOriginView, type WaystoneTravelResult } from '../simulation/waystones';
import { areaDisplayName, hasElarisFallen } from '../simulation/elarisFall';
import { deathCacheView, type DeathCacheView } from '../simulation/deathCache';
import { BEACON_COLOR, HUNT_COLOR, PASSAGE_COLOR, drawBeaconMarker, drawHuntMarker, drawPassageMarker, drawSiteMarker } from './mapMarkers';
import { trackedHunt } from './huntTrack';
import { huntAdvice, type TrackedHunt } from '../presentation/huntGuide';
import { hollowHunt, hollowHuntInArea } from '../content/hollowHunts';
import { commissionSiteTargets, discoveredSitesByArea, type SiteView } from '../presentation/siteViews';
import { DUNGEONS } from '../content/dungeons';
import { drawUndergroundMap, undergroundMapFor } from './undergroundMap';
import { teleportBlockedReason, teleportLanding, type TeleportSpot } from '../simulation/teleporter';

const CANVAS_SIZE = 1000;
const MAP_INSET = 64;
const GRID_WIDTH = CANVAS_SIZE - MAP_INSET * 2;
const CELL_WIDTH = GRID_WIDTH / WORLD_AREA_COLUMNS;
const CELL_HEIGHT = GRID_WIDTH / WORLD_AREA_ROWS;
const TERRAIN_SAMPLE_TILES = 4;
const MAX_ZOOM = 5;

interface BedMarker {
  readonly areaX: number;
  readonly areaY: number;
  readonly tileX: number;
  readonly tileY: number;
}

/** Dedicated finite-world atlas opened from the mini-map. */
export class WorldMapPanel {
  private readonly overlay: HTMLDivElement;
  private readonly dialog: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly stage = document.createElement('div');
  private readonly grid = document.createElement('div');
  private readonly cells = new Map<string, HTMLButtonElement>();
  private readonly thread = document.createElement('div');
  private readonly tools = document.createElement('div');
  private readonly popup = document.createElement('aside');
  private readonly legend = document.createElement('div');
  private readonly region = document.createElement('div');
  private readonly waystonePanel = document.createElement('div');
  private readonly journeyButton = document.createElement('button');
  private readonly cacheButton = document.createElement('button');
  private readonly huntButton = document.createElement('button');
  private readonly teleportButton = document.createElement('button');
  private readonly teleportMarker = document.createElement('div');
  private readonly teleportPrompt = document.createElement('div');
  private readonly teleportText = document.createElement('p');
  private readonly teleportConfirm: HTMLButtonElement;
  /** While on, a tap on the map picks where the Teleporter goes. */
  private teleporting = false;
  private teleportSpot: TeleportSpot | null = null;
  private selected = '';
  private journeyKey = '';
  private cacheKey = '';
  private tapStart: { x: number; y: number } | undefined;
  private waystoneSignature = '';
  private readonly closeButton: HTMLButtonElement;
  private readonly terrainLayers = new Map<string, { signature: string; canvas: HTMLCanvasElement }>();
  private returnFocus: HTMLElement | null = null;
  private readonly viewport: HTMLDivElement;
  /** The bordered parchment frame; zoom scales all of it, like lifting the map closer. */
  private readonly mapFrame: HTMLDivElement;
  private readonly title: HTMLHeadingElement;
  private readonly subtitle: HTMLDivElement;
  private zoom = 1;
  private panX = 0;
  private panY = 0;
  private readonly pointers = new Map<number, { x: number; y: number }>();

  constructor(
    parent: HTMLElement,
    private readonly state: GameState,
    private readonly onWaystoneTravel?: (destinationAreaKey: string) => WaystoneTravelResult,
    private readonly onTeleport?: (spot: TeleportSpot) => WaystoneTravelResult,
  ) {
    this.overlay = document.createElement('div');
    Object.assign(this.overlay.style, {
      position: 'fixed',
      inset: '0',
      display: 'none',
      alignItems: 'center',
      justifyContent: 'center',
      boxSizing: 'border-box',
      padding: 'max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left))',
      background: 'rgba(3, 8, 5, 0.78)',
      backdropFilter: 'blur(3px)',
      pointerEvents: 'auto',
      zIndex: '120',
    } satisfies Partial<CSSStyleDeclaration>);
    this.overlay.dataset.worldMapOverlay = '';

    this.dialog = document.createElement('div');
    this.dialog.className = 'magic-map';
    this.dialog.setAttribute('role', 'dialog');
    this.dialog.setAttribute('aria-modal', 'true');
    this.dialog.setAttribute('aria-labelledby', 'large-world-map-title');
    const header = document.createElement('header');
    const heading = document.createElement('div');
    const title = this.title = document.createElement('h2');
    title.id = 'large-world-map-title';
    this.subtitle = document.createElement('div');
    heading.append(title, this.subtitle);
    const tool = (button: HTMLButtonElement, label: string, action: () => void) => {
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', action);
      return button;
    };
    const control = (label: string, action: () => void) => tool(document.createElement('button'), label, action);
    this.closeButton = control('Close', this.close);
    this.closeButton.setAttribute('aria-label', 'Close large map');
    this.tools.append(
      control('Locate me', () => this.locatePlayer()),
      tool(this.journeyButton, '✦ Quest', () => this.selectRegion(this.journeyKey, true)),
      tool(this.cacheButton, 'Cache', () => this.selectRegion(this.cacheKey, true)),
      tool(this.huntButton, 'Hunt', () => this.selectRegion(trackedHunt()?.areaKey ?? '', true)),
      control('Waystones', () => this.togglePanel(this.waystonePanel)),
      tool(this.teleportButton, 'Teleport', () => this.setTeleporting(!this.teleporting)),
      control('Key', () => this.togglePanel(this.legend)),
    );
    const fit = control('Fit', () => {
      this.hidePanel();
      this.setView(1, 0, 0);
    });
    const zoom = (factor: number) => {
      const rect = this.stage.getBoundingClientRect();
      this.zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
    };
    const minus = control('−', () => zoom(1 / 1.5));
    minus.setAttribute('aria-label', 'Zoom out');
    const plus = control('+', () => zoom(1.5));
    plus.setAttribute('aria-label', 'Zoom in');
    const scale = document.createElement('div');
    scale.append(minus, fit, plus);
    header.append(heading, this.tools, scale, this.closeButton);
    const mapFrame = this.mapFrame = document.createElement('div');
    mapFrame.dataset.worldMapZoomFrame = '';
    this.canvas = document.createElement('canvas');
    this.canvas.width = CANVAS_SIZE;
    this.canvas.height = CANVAS_SIZE;
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Large world map showing settlements, quest destinations, the player, discovered regions, player beds, and the beacon over any cache you dropped on defeat');
    Object.assign(this.canvas.style, {
      display: 'block',
      width: '100%',
      height: 'auto',
      aspectRatio: '1',
      imageRendering: 'auto',
    } satisfies Partial<CSSStyleDeclaration>);
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('Large world map canvas is unavailable');
    this.context = context;
    this.viewport = document.createElement('div');
    this.viewport.dataset.worldMapViewport = '';
    this.grid.className = 'atlas-grid';
    this.grid.style.inset = `${MAP_INSET / CANVAS_SIZE * 100}%`;
    this.grid.style.gridTemplateColumns = `repeat(${WORLD_AREA_COLUMNS}, 1fr)`;
    this.grid.style.gridTemplateRows = `repeat(${WORLD_AREA_ROWS}, 1fr)`;
    this.thread.className = 'atlas-thread';
    for (let y = WORLD_BOUNDS.minY; y <= WORLD_BOUNDS.maxY; y++) {
      for (let x = WORLD_BOUNDS.minX; x <= WORLD_BOUNDS.maxX; x++) {
        const key = `${x},${y}`;
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.dataset.region = key;
        cell.addEventListener('click', event => {
          if (event.detail !== 0 && !this.tapStart) return;
          if (this.teleporting) this.pickTeleportSpot(x, y, cell, event);
          else this.selectRegion(key);
        });
        this.grid.append(cell);
        this.cells.set(key, cell);
      }
    }
    this.teleportMarker.className = 'atlas-teleport-marker';
    this.viewport.append(this.canvas, this.grid, this.thread, this.teleportMarker);
    mapFrame.append(this.viewport);
    const legend = this.legend;
    legend.setAttribute('aria-label', 'World map legend');
    for (const [symbol, label, color] of [
      ['⌂', 'Elaris', '#ffe08a'],
      ['⌂', 'Settlement', '#bdda72'],
      ['✦', 'Quest', '#f7cd67'],
      ['➤', 'You', '#fff4bd'],
      ['▰', 'Bed', '#d9b36c'],
      ['▲', 'Your cache', BEACON_COLOR],
      ['◎', 'Tracked hunt', HUNT_COLOR],
      ['∩', 'Cave entrance', PASSAGE_COLOR],
      ['∩', 'Dungeon entrance', PASSAGE_COLOR],
      ['▧', 'Uncharted', '#cfbd94'],
    ] as const) {
      const item = document.createElement('span');
      item.textContent = `${symbol} ${label}`;
      item.style.color = color;
      legend.append(item);
    }

    const road = document.createElement('p');
    road.textContent = 'Eastern road: Elaris → Verdant Reach → Sylvaren';
    legend.append(road);
    this.waystonePanel.setAttribute('aria-label', 'Waystone network');
    this.region.setAttribute('aria-live', 'polite');
    const dismiss = control('×', () => this.hidePanel());
    dismiss.setAttribute('aria-label', 'Dismiss map details');
    this.popup.append(dismiss, legend, this.region, this.waystonePanel);
    this.stage.className = 'atlas-stage';
    this.teleportPrompt.className = 'atlas-teleport-prompt';
    this.teleportPrompt.setAttribute('role', 'alertdialog');
    this.teleportPrompt.setAttribute('aria-label', 'Confirm teleport');
    this.teleportText.id = 'atlas-teleport-text';
    this.teleportPrompt.setAttribute('aria-describedby', this.teleportText.id);
    this.teleportConfirm = control('Teleport', () => this.confirmTeleport());
    const answers = document.createElement('div');
    answers.append(control('Cancel', () => this.clearTeleportSpot()), this.teleportConfirm);
    this.teleportPrompt.append(this.teleportText, answers);
    this.clearTeleportSpot();
    this.stage.append(mapFrame, this.popup, this.teleportPrompt);
    this.dialog.append(header, this.stage);
    this.overlay.append(this.dialog);
    parent.append(this.overlay);

    window.addEventListener('resize', this.onResize);
    this.overlay.addEventListener('pointerdown', this.onBackdropPointerDown);
    document.addEventListener('keydown', this.onDocumentKeyDown);
    this.mapFrame.addEventListener('wheel', this.onMapWheel, { passive: false });
    this.mapFrame.addEventListener('pointerdown', this.onMapPointerDown);
    this.mapFrame.addEventListener('pointermove', this.onMapPointerMove);
    this.mapFrame.addEventListener('pointerup', this.onMapPointerUp);
    this.mapFrame.addEventListener('pointercancel', this.onMapPointerUp);
  }

  get open(): boolean {
    return this.overlay.style.display !== 'none';
  }

  show = (returnFocus?: HTMLElement): void => {
    this.returnFocus = returnFocus ?? null;
    this.setTeleporting(false);
    this.refresh(true);
    this.pointers.clear();
    this.setView(1, 0, 0);
    this.overlay.style.display = 'flex';
    this.closeButton.focus();
  };

  showWaystone(returnFocus?: HTMLElement): void {
    this.show(returnFocus);
    this.togglePanel(this.waystonePanel);
  }

  /** Open the map ready to pick a teleport destination. */
  showTeleport(returnFocus?: HTMLElement): void {
    this.show(returnFocus);
    this.setTeleporting(true);
  }

  private setTeleporting(on: boolean): void {
    this.hidePanel();
    this.clearTeleportSpot();
    this.teleporting = on && teleportBlockedReason(this.state) === null;
    this.teleportButton.setAttribute('aria-pressed', String(this.teleporting));
    this.dialog.toggleAttribute('data-teleporting', this.teleporting);
    if (this.open) this.draw();
  }

  /** A tap picks the tile under it; the keyboard picks the middle of the region. */
  private pickTeleportSpot(areaX: number, areaY: number, cell: HTMLElement, event: MouseEvent): void {
    this.hidePanel();
    const box = cell.getBoundingClientRect();
    const tile = (at: number, start: number, size: number) => event.detail === 0 || size === 0 ? WORLD_TILES / 2
      : Math.max(0, Math.min(WORLD_TILES - 1, Math.floor((at - start) / size * WORLD_TILES)));
    const landing = teleportLanding(this.state, { areaX, areaY,
      tileX: tile(event.clientX, box.left, box.width), tileY: tile(event.clientY, box.top, box.height) });
    this.teleportSpot = landing;
    const name = cell.title.replace(/ · [^·]*$/, '');
    this.teleportText.textContent = landing
      ? `Teleport to ${name === 'Uncharted' ? 'an uncharted region' : name}, X\u00a0${landing.tileX}, Y\u00a0${landing.tileY}?`
      : 'There is nowhere to land there. Pick another spot.';
    this.teleportConfirm.hidden = !landing;
    this.teleportMarker.hidden = !landing;
    if (landing) {
      this.teleportMarker.style.left = `${(this.areaLeft(areaX) + (landing.tileX + .5) / WORLD_TILES * CELL_WIDTH) / CANVAS_SIZE * 100}%`;
      this.teleportMarker.style.top = `${(this.areaTop(areaY) + (landing.tileY + .5) / WORLD_TILES * CELL_HEIGHT) / CANVAS_SIZE * 100}%`;
    }
    // Keep the question off the spot it is about.
    const stage = this.stage.getBoundingClientRect();
    this.teleportPrompt.dataset.vertical = event.clientY > stage.top + stage.height * .65 ? 'top' : 'bottom';
    this.teleportPrompt.hidden = false;
    if (landing) this.teleportConfirm.focus();
  }

  private confirmTeleport(): void {
    if (!this.teleportSpot) return;
    const result = this.onTeleport?.(this.teleportSpot) ?? { ok: false, message: 'Teleporting is unavailable.' };
    if (result.ok) { this.close(); return; }
    this.teleportSpot = null;
    this.teleportText.textContent = result.message;
    this.teleportConfirm.hidden = this.teleportMarker.hidden = true;
  }

  private clearTeleportSpot(): void {
    this.teleportSpot = null;
    this.teleportPrompt.hidden = this.teleportMarker.hidden = true;
  }

  close = (): void => {
    if (!this.open) return;
    this.overlay.style.display = 'none';
    this.returnFocus?.focus();
    this.returnFocus = null;
  };

  refresh(force = false): void {
    if (!force && !this.open) return;
    this.draw();
  }

  destroy(): void {
    window.removeEventListener('resize', this.onResize);
    this.overlay.removeEventListener('pointerdown', this.onBackdropPointerDown);
    document.removeEventListener('keydown', this.onDocumentKeyDown);
    this.mapFrame.removeEventListener('wheel', this.onMapWheel);
    this.mapFrame.removeEventListener('pointerdown', this.onMapPointerDown);
    this.mapFrame.removeEventListener('pointermove', this.onMapPointerMove);
    this.mapFrame.removeEventListener('pointerup', this.onMapPointerUp);
    this.mapFrame.removeEventListener('pointercancel', this.onMapPointerUp);
    this.overlay.remove();
  }

  /** The frame's on-screen rect with no zoom applied (the transform origin is its top-left). */
  private baseFrameRect(): { left: number; top: number; width: number; height: number } {
    const rect = this.mapFrame.getBoundingClientRect();
    return { left: rect.left - this.panX, top: rect.top - this.panY, width: rect.width / this.zoom, height: rect.height / this.zoom };
  }

  /**
   * Applies a zoom and pan to the whole frame. Panning is clamped against the
   * dialog (the full screen on phones): a frame larger than it always covers
   * it, and a smaller one never leaves it.
   */
  private setView(zoom: number, panX: number, panY: number): void {
    const base = this.baseFrameRect();
    this.zoom = Math.min(MAX_ZOOM, Math.max(1, zoom));
    if (this.zoom === 1) {
      this.panX = 0; this.panY = 0;
    } else {
      const clip = this.stage.getBoundingClientRect();
      const clamp = (pan: number, start: number, size: number, clipStart: number, clipSize: number): number => {
        const scaled = size * this.zoom;
        const a = clipStart - start, b = clipStart + clipSize - scaled - start;
        return Math.min(Math.max(a, b), Math.max(Math.min(a, b), pan));
      };
      this.panX = clamp(panX, base.left, base.width, clip.left, clip.width);
      this.panY = clamp(panY, base.top, base.height, clip.top, clip.height);
    }
    const zoomed = this.zoom > 1;
    this.mapFrame.style.transform = zoomed ? `translate(${this.panX}px, ${this.panY}px) scale(${this.zoom})` : '';
    this.viewport.style.cursor = zoomed ? 'grab' : 'default';
  }

  private onResize = (): void => {
    if (this.open) this.setView(this.zoom, this.panX, this.panY);
  };

  private centre(x: number, y: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const stage = this.stage.getBoundingClientRect();
    const zoom = Math.max(2.5, this.zoom);
    const offset = (rect.left - this.mapFrame.getBoundingClientRect().left) / this.zoom;
    const project = (v: number) => (offset + rect.width / this.zoom * v / CANVAS_SIZE) * zoom;
    const base = this.baseFrameRect();
    this.setView(zoom, stage.left + stage.width / 2 - base.left - project(x),
      stage.top + stage.height / 2 - base.top - project(y));
  }

  private playerPoint() {
    const { currentArea, player } = this.state;
    return { x: this.areaLeft(currentArea.x) + player.x / WORLD_PX * CELL_WIDTH,
      y: this.areaTop(currentArea.y) + player.y / WORLD_PX * CELL_HEIGHT };
  }

  private locatePlayer(): void {
    this.hidePanel();
    const point = this.playerPoint();
    this.centre(point.x, point.y);
  }

  private hidePanel(): void {
    this.cells.get(this.selected)?.removeAttribute('aria-pressed');
    this.selected = '';
    this.thread.hidden = this.popup.hidden = true;
    this.waystonePanel.hidden = this.legend.hidden = this.region.hidden = true;
  }

  private togglePanel(panel: HTMLElement): void {
    const opening = panel.hidden;
    this.hidePanel();
    if (!opening) return;
    this.popup.hidden = panel.hidden = false;
    this.popup.dataset.side = 'right';
    this.popup.dataset.vertical = 'bottom';
    this.popup.scrollTop = 0;
    if (panel === this.waystonePanel) this.refreshWaystonePanel();
  }

  private selectRegion(key: string, focus = false): void {
    const cell = this.cells.get(key);
    if (!cell) return;
    const same = this.selected === key;
    this.hidePanel();
    if (same && !focus) return;
    this.selected = key;
    cell.setAttribute('aria-pressed', 'true');
    this.region.hidden = this.popup.hidden = false;
    this.popup.scrollTop = 0;
    this.draw();
    if (focus) {
      const [x, y] = key.split(',').map(Number);
      this.centre(this.areaLeft(x!) + CELL_WIDTH / 2, this.areaTop(y!) + CELL_HEIGHT / 2);
    }
    const box = cell.getBoundingClientRect();
    this.popup.dataset.side = box.left + box.width / 2 > window.innerWidth / 2 ? 'left' : 'right';
    this.popup.dataset.vertical = box.top + box.height / 2 > window.innerHeight * .62 ? 'top' : 'bottom';
  }

  /** Zooms by `factor`, keeping the map point under (clientX, clientY) fixed. */
  private zoomAt(clientX: number, clientY: number, factor: number): void {
    const base = this.baseFrameRect();
    const localX = clientX - base.left;
    const localY = clientY - base.top;
    const next = Math.min(MAX_ZOOM, Math.max(1, this.zoom * factor));
    const ratio = next / this.zoom;
    this.setView(next, localX - (localX - this.panX) * ratio, localY - (localY - this.panY) * ratio);
  }

  private onMapWheel = (event: WheelEvent): void => {
    event.preventDefault();
    // Line-mode wheels report ~3 per notch; pixel-mode ~100.
    const delta = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY;
    this.zoomAt(event.clientX, event.clientY, Math.exp(-delta * 0.0015));
  };

  private onMapPointerDown = (event: PointerEvent): void => {
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.tapStart = this.pointers.size === 1 ? { x: event.clientX, y: event.clientY } : undefined;
    (event.target as Element).setPointerCapture?.(event.pointerId);
  };

  private onMapPointerMove = (event: PointerEvent): void => {
    const previous = this.pointers.get(event.pointerId);
    if (!previous) return;
    if (this.tapStart && Math.hypot(event.clientX - this.tapStart.x, event.clientY - this.tapStart.y) > 6) {
      this.tapStart = undefined;
    }
    const current = { x: event.clientX, y: event.clientY };
    if (this.pointers.size === 1) {
      // One finger or the mouse drags the zoomed map.
      this.pointers.set(event.pointerId, current);
      if (this.zoom > 1) this.setView(this.zoom, this.panX + current.x - previous.x, this.panY + current.y - previous.y);
      return;
    }
    // Two fingers: pinch to zoom about their midpoint, and pan with it.
    const other = [...this.pointers].find(([id]) => id !== event.pointerId)?.[1];
    this.pointers.set(event.pointerId, current);
    if (!other) return;
    const before = Math.hypot(previous.x - other.x, previous.y - other.y);
    const after = Math.hypot(current.x - other.x, current.y - other.y);
    if (before < 1) return;
    this.zoomAt((current.x + other.x) / 2, (current.y + other.y) / 2, after / before);
    this.setView(this.zoom, this.panX + (current.x - previous.x) / 2, this.panY + (current.y - previous.y) / 2);
  };

  private onMapPointerUp = (event: PointerEvent): void => {
    if (event.type === 'pointercancel') this.tapStart = undefined;
    this.pointers.delete(event.pointerId);
  };

  private onBackdropPointerDown = (event: PointerEvent): void => {
    if (event.target === this.overlay) this.close();
  };

  private onDocumentKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !this.open) return;
    event.preventDefault();
    // Escape answers the open question first, then closes the map.
    if (!this.teleportPrompt.hidden) this.clearTeleportSpot();
    else this.close();
  };

  private draw(): void {
    const ctx = this.context;
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    const underground = undergroundMapFor(this.state.currentArea.key);
    this.title.textContent = underground?.name ?? 'The Lands of Elaris';
    if (underground) this.subtitle.textContent = `➤ You  ·  ∩ Exit${underground.hasTreasure ? '  ·  ● Guards  ·  ▰ Treasure' : ''}${underground.hasBoss ? '  ·  ◆ Boss' : ''}`;
    const mapLabel = underground ? `${underground.name} map with your position and the exit${underground.hasBoss ? ', guards, boss, and treasure' : ''}`
      : 'Large world map showing settlements, quest destinations, the player, discovered regions, player beds, and the beacon over any cache you dropped on defeat';
    this.canvas.setAttribute('aria-label', mapLabel);
    this.grid.hidden = this.tools.hidden = !!underground;
    if (underground) {
      this.hidePanel();
      drawUndergroundMap(ctx, underground, this.state, CANVAS_SIZE);
      return;
    }
    ctx.fillStyle = '#dec99a';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    const discovered = new Set(this.state.questProgress.areaKeysVisited);
    discovered.add(this.state.currentArea.key);
    discovered.add('0,0');

    for (let areaY = WORLD_BOUNDS.minY; areaY <= WORLD_BOUNDS.maxY; areaY += 1) {
      for (let areaX = WORLD_BOUNDS.minX; areaX <= WORLD_BOUNDS.maxX; areaX += 1) {
        const descriptor = describeArea(this.state.seed, areaX, areaY);
        const key = `${areaX},${areaY}`;
        const left = this.areaLeft(areaX);
        const top = this.areaTop(areaY);
        const known = discovered.has(key);

        ctx.fillStyle = '#d4c399';
        ctx.fillRect(left, top, CELL_WIDTH + 0.5, CELL_HEIGHT + 0.5);
        if (known) this.drawAreaTerrain(descriptor, left, top);
        else {
          ctx.fillStyle = 'rgba(115,96,58,.045)';
          for (let line = 0; line < 12; line++) ctx.fillRect(left + 6, top + line * 11, CELL_WIDTH - 12, .6);
          // A scattering of stars leaves room for settlement names in the mist.
          for (let i = 0; i < 4; i++) {
            const phase = left * 13 + top * 37 + i * 73;
            ctx.fillStyle = i ? '#9e8b6277' : '#fff2caaa';
            ctx.font = i ? '10px Georgia' : '16px Georgia';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText('✦', left + CELL_WIDTH * (.5 + .39 * Math.sin(phase)),
              top + CELL_HEIGHT * (.5 + .39 * Math.cos(phase * 1.7)));
          }
        }
      }
    }

    ctx.strokeStyle = 'rgba(80,65,34,0.08)';
    ctx.lineWidth = 1;
    for (let column = 0; column <= WORLD_AREA_COLUMNS; column += 1) {
      const x = MAP_INSET + column * CELL_WIDTH;
      ctx.beginPath(); ctx.moveTo(x, MAP_INSET); ctx.lineTo(x, MAP_INSET + GRID_WIDTH); ctx.stroke();
    }
    for (let row = 0; row <= WORLD_AREA_ROWS; row += 1) {
      const y = MAP_INSET + row * CELL_HEIGHT;
      ctx.beginPath(); ctx.moveTo(MAP_INSET, y); ctx.lineTo(MAP_INSET + GRID_WIDTH, y); ctx.stroke();
    }
    this.drawGlobeOutline(ctx);

    this.drawPaperDetails();
    this.drawElaris(hasElarisFallen(this.state));
    for (const area of AUTHORED_WORLD_AREAS) {
      if (area.key !== '0,0' && area.settlementName) this.drawSettlement(area, discovered.has(area.key));
    }
    if (discovered.has(SILVERFALL.areaKey)) this.drawSilverfall();
    for (const { name, entrance, style } of DUNGEONS) {
      if (!discovered.has(entrance.areaKey)) continue;
      const [areaX, areaY] = entrance.areaKey.split(',').map(Number);
      const x = this.areaLeft(areaX!) + (entrance.x + .5) / WORLD_TILES * CELL_WIDTH;
      const y = this.areaTop(areaY!) + (entrance.y + .5) / WORLD_TILES * CELL_HEIGHT;
      drawPassageMarker(ctx, x, y, 5);
      this.drawMapLabel(name, x + 14, y + (style === 'cave' ? -12 : 12));
    }
    for (const region of REGIONAL_IDENTITIES) this.drawRegionalLandmark(region.areaKey, discovered.has(region.areaKey));
    for (const [areaKey, views] of discoveredSitesByArea(this.state)) this.drawSites(areaKey, views);
    const journeys = questViews(this.state).filter(quest => !quest.complete && !quest.paused && !quest.failed && quest.mapAreaKey);
    const pinned = pinnedQuest(this.state);
    const journey = pinned?.mapAreaKey ? pinned : journeys[0];
    const rebuilding = journeys.filter(quest => quest.id.startsWith('mara-') || quest.id.startsWith('protection-')
      || RESIDENT_CHAPTERS.some(chapter => quest.id.startsWith(`${chapter.id}-restoration-`)));
    const destinations = new Set(rebuilding.map(quest => quest.mapAreaKey!));
    if (journey?.mapAreaKey) destinations.add(journey.mapAreaKey);
    for (const key of destinations) this.drawQuestDestination(key);
    const beds = this.bedMarkers();
    for (const bed of beds) this.drawBed(bed);
    for (const target of commissionSiteTargets(this.state)) this.drawCommissionTarget(target);
    const hunt = trackedHunt();
    if (hunt) this.drawTrackedHunt(hunt);
    for (const commission of this.state.commissions.active) {
      if (commission.type === 'cull' && commission.progress < commission.target) this.drawQuestDestination(commission.areaKey);
    }
    // The beacon is drawn after the beds and before the player: it must never
    // be hidden under a shelter marker, and the player dot on top of it is how
    // "you are standing on your cache" reads.
    const cache = deathCacheView(this.state);
    if (cache) this.drawBeacon(cache);
    this.drawPlayer();

    ctx.strokeStyle = '#d0aa5d';
    ctx.lineWidth = 4;
    ctx.strokeRect(MAP_INSET - 3, MAP_INSET - 3, GRID_WIDTH + 6, GRID_WIDTH + 6);
    ctx.strokeStyle = '#4e3a20';
    ctx.lineWidth = 2;
    ctx.strokeRect(MAP_INSET - 8, MAP_INSET - 8, GRID_WIDTH + 16, GRID_WIDTH + 16);

    ctx.fillStyle = '#76633f';
    ctx.font = '600 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let x = WORLD_BOUNDS.minX; x <= WORLD_BOUNDS.maxX; x += 1) {
      ctx.fillText(String(x), this.areaLeft(x) + CELL_WIDTH / 2, MAP_INSET - 16);
    }
    for (let y = WORLD_BOUNDS.minY; y <= WORLD_BOUNDS.maxY; y += 1) {
      ctx.fillText(String(y), MAP_INSET - 17, this.areaTop(y) + CELL_HEIGHT / 2);
    }

    const knownCount = [...discovered].filter((key) => {
      const [x, y] = key.split(',').map(Number);
      return x !== undefined && y !== undefined
        && x >= WORLD_BOUNDS.minX && x <= WORLD_BOUNDS.maxX
        && y >= WORLD_BOUNDS.minY && y <= WORLD_BOUNDS.maxY;
    }).length;
    this.subtitle.textContent = this.teleporting ? 'Teleporter · Pick any spot to go there'
      : `${areaDisplayName(this.state)} · ${knownCount}/${WORLD_AREA_COUNT} charted · Select a region`;
    this.teleportButton.hidden = !this.onTeleport || teleportBlockedReason(this.state) !== null;
    this.journeyKey = journey?.mapAreaKey ?? '';
    this.journeyButton.hidden = !this.cells.has(this.journeyKey);
    this.journeyButton.title = journey?.locationLabel ?? journey?.title ?? '';
    this.cacheKey = cache ? `${cache.cache.areaX},${cache.cache.areaY}` : '';
    this.cacheButton.hidden = !this.cells.has(this.cacheKey);
    this.cacheButton.textContent = `▲ ${cache?.label ?? ''}`;
    this.huntButton.hidden = !hunt;
    this.huntButton.textContent = hunt ? `◎ ${hollowHunt(hunt.kindId).name}` : '';
    if (!this.waystonePanel.hidden) this.refreshWaystonePanel();
    for (const [key, cell] of this.cells) {
      const [x, y] = key.split(',').map(Number);
      const name = key === '0,0' && hasElarisFallen(this.state) ? 'Ruins of Elaris'
        : discovered.has(key) ? describeArea(this.state.seed, x!, y!).name : 'Uncharted';
      const label = `${name} · ${key}`;
      if (cell.title !== label) {
        cell.title = label;
        cell.setAttribute('aria-label', label);
      }
    }
    const selected = this.cells.get(this.selected);
    if (!selected) return;
    const [x, y] = this.selected.split(',').map(Number);
    const lines = [selected.title];
    const target = this.journeyKey === this.selected ? journey : null;
    if (target) lines.push(`✦ ${target.title}`, target.locationLabel ?? target.objective);
    const here = cache && this.cacheKey === this.selected ? cache : null;
    if (here) lines.push(`▲ Your cache · ${here.itemCount} items · X ${here.tileX} Y ${here.tileY} · ${here.label} left`);
    const guards = hollowHuntInArea(this.selected);
    if (guards && hunt?.areaKey === this.selected) lines.push(`◎ Tracking ${guards.name}s. ${huntAdvice(this.state, guards)}`);
    if (!discovered.has(this.selected)) lines.push('Travel here to reveal the land.');
    else {
      const region = REGIONAL_IDENTITIES.find(r => r.areaKey === this.selected);
      if (region) {
        const contract = regionalContractView(this.state, this.selected)!;
        const mastery = regionalMasteryView(this.state, this.selected)!;
        const { landmark, signatureResource, characteristicCreature } = region;
        if (landmark.kind === 'sunwheel-orchard') {
          const goal = windmillObjective(this.state);
          if (goal) lines.push('The slipped belt · ' + goal);
        }
        lines.push(`${signatureResource.label} · ${characteristicCreature.label}`,
          hasDiscoveredRegionalLandmark(this.state, this.selected) ? landmark.name : 'Landmark undiscovered',
          `${region.contract.title}: ${contract.completed ? 'complete this cycle' : `${contract.progress}/${region.contract.target} ${region.contract.resourceId}`} · ${region.contract.rewardCoins} coins`,
          `Mastery: ${mastery.tier} · ${mastery.nextTierRequirement ?? 'Waystone awakened'}`);
      }
      if (this.selected === '0,0') {
        const core = CORE_CIVIC_BUILDINGS;
        const rebuilt = core.filter(b => isCivicRebuilt(this.state, b.id));
        if (rebuilt.length) lines.push(`Elaris rebuilt ${rebuilt.length}/${core.length}`, ...rebuilt.map(b =>
          b.name + (b.npcId && npcIsDead(this.state, b.npcId) ? ' (keeper dead, closed)' : '')));
        for (const district of DISTRICTS) {
          const buildings = CIVIC_BUILDINGS.filter(b => b.district === district.id);
          const done = buildings.filter(b => isCivicRebuilt(this.state, b.id)).length;
          if (done || isDistrictOpen(this.state, district.id)) lines.push(`${district.name} district ${done}/${buildings.length}`);
        }
      }
      if (guards) lines.push(`${guards.name}s guard the ruins here`);
      for (const view of discoveredSitesByArea(this.state).get(this.selected) ?? [])
        lines.push(`◆ ${view.label} · Chests: ${view.status}${view.guard ? ` · ${view.guard}` : ''}`);
      for (const bed of beds) {
        if (bed.areaX === x && bed.areaY === y) lines.push(`▰ Bed · X ${bed.tileX} Y ${bed.tileY}`);
      }
      for (const { entrance, name } of DUNGEONS) {
        if (entrance.areaKey === this.selected) lines.push(`∩ ${name} · X ${entrance.x} Y ${entrance.y}`);
      }
    }
    if (this.selected === this.state.currentArea.key) lines.push('➤ You are here');
    if (this.region.textContent !== lines.join('')) {
      this.region.replaceChildren(...lines.map((line, i) => {
        const row = document.createElement(i ? 'div' : 'strong');
        row.textContent = line;
        return row;
      }));
    }
    const player = this.playerPoint();
    const tile = here ? { x: here.tileX, y: here.tileY } : target?.mapTile;
    const dx = this.areaLeft(x!) + CELL_WIDTH * (tile ? (tile.x + .5) / WORLD_TILES : .5) - player.x;
    const dy = this.areaTop(y!) + CELL_HEIGHT * (tile ? (tile.y + .5) / WORLD_TILES : .5) - player.y;
    this.thread.hidden = !tile && this.selected === this.state.currentArea.key;
    Object.assign(this.thread.style, {
      left: `${player.x / CANVAS_SIZE * 100}%`, top: `${player.y / CANVAS_SIZE * 100}%`,
      width: `${Math.hypot(dx, dy) / CANVAS_SIZE * 100}%`, transform: `rotate(${Math.atan2(dy, dx)}rad)`,
    });
  }

  private refreshWaystonePanel(): void {
    const origin = waystoneOriginView(this.state);
    const destinations = waystoneDestinations(this.state);
    const signature = JSON.stringify([origin, destinations]);
    if (signature === this.waystoneSignature) return;
    this.waystoneSignature = signature;
    const heading = document.createElement('strong');
    heading.textContent = 'Waystone network';
    heading.style.color = '#9bf2e9';
    const status = document.createElement('div');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    Object.assign(status.style, { marginTop: '3px', opacity: '0.86' } satisfies Partial<CSSStyleDeclaration>);
    status.textContent = origin.reason;
    const buttons = document.createElement('div');
    Object.assign(buttons.style, {
      display: 'flex',
      flexWrap: 'wrap',
      gap: '7px',
      marginTop: '7px',
    } satisfies Partial<CSSStyleDeclaration>);
    for (const destination of destinations) {
      const button = document.createElement('button');
      button.type = 'button';
      button.classList.add('elaris-button');
      button.textContent = `Travel to ${destination.name}`;
      button.setAttribute('aria-label', `Use waystone to travel to ${destination.name}`);
      Object.assign(button.style, {
        minHeight: '36px',
        padding: '6px 10px',
        cursor: this.onWaystoneTravel ? 'pointer' : 'not-allowed',
      } satisfies Partial<CSSStyleDeclaration>);
      button.disabled = !this.onWaystoneTravel;
      button.addEventListener('click', () => {
        const result = this.onWaystoneTravel?.(destination.areaKey)
          ?? { ok: false, message: 'Waystone travel is unavailable.' };
        status.textContent = result.message;
        status.style.color = result.ok ? '#b8e6c5' : '#f0b3a6';
        if (result.ok) this.close();
      });
      buttons.append(button);
    }
    const help = document.createElement('div');
    help.textContent = `Stand near a waystone, then choose a destination here to travel instantly. Discover a regional landmark and complete its contract in three different cycles to reach Mastered and awaken its route. Travel pauses during danger phases. Find the Elaris waystone by the east fence, north of the gate at X ${ELARIS_WAYSTONE_TILE.x}, Y ${ELARIS_WAYSTONE_TILE.y}. It is also a permanent respawn point, beside its air filter.`;
    help.style.marginTop = '6px';
    if (origin.active && destinations.length === 0) {
      status.textContent = 'No destinations unlocked yet. Explore a region and earn Mastered status to open its route.';
    }
    const close = document.createElement('button');
    close.type = 'button';
    close.classList.add('elaris-button');
    close.textContent = 'Return to world';
    Object.assign(close.style, { minHeight: '40px', marginTop: '8px', padding: '6px 12px' });
    close.addEventListener('click', this.close);
    this.waystonePanel.replaceChildren(heading, status, buttons, help, close);
  }

  private drawRegionalLandmark(areaKey: string, areaDiscovered: boolean): void {
    const definition = REGIONAL_IDENTITIES.find((candidate) => candidate.areaKey === areaKey);
    const area = AUTHORED_WORLD_AREAS.find((candidate) => candidate.key === areaKey);
    if (!definition || !area || !areaDiscovered) return;
    const x = this.areaLeft(area.x) + (definition.landmark.tileX + 0.5) / WORLD_TILES * CELL_WIDTH;
    const y = this.areaTop(area.y) + (definition.landmark.tileY + 0.5) / WORLD_TILES * CELL_HEIGHT;
    const found = hasDiscoveredRegionalLandmark(this.state, areaKey);
    const ctx = this.context;
    ctx.fillStyle = found ? definition.landmark.color : '#a3afa5';
    ctx.strokeStyle = '#202820';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x + 5, y);
    ctx.lineTo(x, y + 5);
    ctx.lineTo(x - 5, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!found) {
      ctx.fillStyle = '#182019';
      ctx.font = '800 7px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', x, y);
    }
  }

  private drawAreaTerrain(
    descriptor: ReturnType<typeof describeArea>,
    left: number,
    top: number,
  ): void {
    const ctx = this.context;
    const storedArea = descriptor.key === this.state.currentArea.key
      ? this.state.currentArea : this.state.visitedAreas[descriptor.key];
    const terrainArea = { ...descriptor, landClearingTiles: storedArea?.landClearingTiles ?? [] };
    const signature = JSON.stringify([this.state.seed, terrainArea]);
    let cached = this.terrainLayers.get(descriptor.key);
    if (!cached || cached.signature !== signature) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(CELL_WIDTH); canvas.height = Math.ceil(CELL_HEIGHT);
      const context = canvas.getContext('2d')!;
      drawMapRelief(context, canvas.width, TERRAIN_SAMPLE_TILES, descriptor.theme,
        (x, y) => terrainAt(this.state.seed, terrainArea, x, y), true);
      drawWildernessContours(context, this.state.seed, terrainArea, canvas.width);
      cached = { signature, canvas }; this.terrainLayers.set(descriptor.key, cached);
    }
    ctx.drawImage(cached.canvas, left, top, CELL_WIDTH, CELL_HEIGHT);
    const buildings = descriptor.key === this.state.currentArea.key
      ? this.state.buildings
      : this.state.visitedAreas[descriptor.key]?.buildings ?? [];
    for (const building of buildings) {
      if (building.definitionId !== 'water' && building.definitionId !== 'wood-bridge' && building.definitionId !== 'stone-bridge') continue;
      ctx.fillStyle = building.definitionId === 'water' ? '#3b858c'
        : building.definitionId === 'wood-bridge' ? '#aa7945' : '#9aa19d';
      ctx.fillRect(
        left + building.tileX / WORLD_TILES * CELL_WIDTH,
        top + building.tileY / WORLD_TILES * CELL_HEIGHT,
        Math.max(1, (building.definitionId === 'water' ? 1 : 2) / WORLD_TILES * CELL_WIDTH),
        Math.max(1, (building.definitionId === 'water' ? 1 : 2) / WORLD_TILES * CELL_HEIGHT),
      );
    }
  }

  private drawElaris(fallen: boolean): void {
    const ctx = this.context;
    const x = this.areaLeft(0) + CELL_WIDTH / 2;
    const y = this.areaTop(0) + CELL_HEIGHT / 2;
    // The atlas glyph has six lots: the forge and the five resident shops.
    const restored = ['weaponsmith', ...RESIDENT_CHAPTERS.map(chapter => chapter.buildingId)].map(id => isCivicRebuilt(this.state, id));
    const core = CORE_CIVIC_BUILDINGS;
    const restoredCount = core.filter(building => isCivicRebuilt(this.state, building.id)).length;
    drawAtlasSettlement(ctx, x, y, 'Elaris', fallen ? restored : undefined);
    this.drawMapLabel(restoredCount > 0 ? `ELARIS (${restoredCount}/${core.length})` : fallen ? 'ELARIS · RUINS' : 'ELARIS', x, y + 26);
  }

  private drawSettlement(area: AuthoredWorldArea, discovered: boolean): void {
    const x = this.areaLeft(area.x) + CELL_WIDTH / 2;
    const y = this.areaTop(area.y) + CELL_HEIGHT / 2;
    if (discovered) drawAtlasSettlement(this.context, x, y, area.name);
    else {
      // Keep the existing known settlement names, but withhold their illustration.
      this.context.fillStyle = '#9d8b65'; this.context.font = 'italic 22px Georgia, serif';
      this.context.textAlign = 'center'; this.context.fillText('?', x, y);
    }
    this.drawMapLabel(area.mapLabel, x, y + 26, !discovered);
  }

  private drawSilverfall(): void {
    const ctx = this.context, left = this.areaLeft(0), top = this.areaTop(-1);
    const point = (x: number, y: number): [number, number] => [left + x / WORLD_TILES * CELL_WIDTH, top + y / WORLD_TILES * CELL_HEIGHT];
    ctx.save(); ctx.strokeStyle = '#766e50'; ctx.lineWidth = 1.4;
    for (const p of SILVERFALL_PLATFORMS.filter(p => p.outline && p.id !== 'falls-cliff')) {
      ctx.beginPath(); p.outline!.forEach((v, i) => { if (i === 0) ctx.moveTo(...point(v.x, v.y)); else ctx.lineTo(...point(v.x, v.y)); });
      ctx.closePath(); ctx.stroke();
    }
    ctx.strokeStyle = '#a28d61'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(...point(74, 52)); ctx.lineTo(...point(104, 52)); ctx.stroke();
    ctx.strokeStyle = '#7cbdc2'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(...point(95, 58)); ctx.lineTo(...point(95, 74)); ctx.stroke();
    ctx.fillStyle = this.state.silverfall?.surveyed ? '#e3be65' : '#605c4b';
    ctx.beginPath(); ctx.arc(...point(SILVERFALL.overlook.x, SILVERFALL.overlook.y), 3.5, 0, Math.PI * 2); ctx.fill();
    if (this.state.silverfall?.shortcutOpen) {
      ctx.setLineDash([3, 3]); ctx.strokeStyle = '#786541'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(...point(124, 48)); ctx.lineTo(...point(62, 135)); ctx.stroke();
    }
    ctx.restore(); this.drawMapLabel('SILVERFALL', left + CELL_WIDTH / 2, top + 18);
  }

  private drawMapLabel(label: string, x: number, y: number, muted = false): void {
    const ctx = this.context;
    ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(233,216,175,.94)';
    const width = Math.min(CELL_WIDTH - 5, label.length * 8 + 12);
    ctx.fillRect(x - width / 2, y - 9, width, 18);
    ctx.fillStyle = muted ? '#7b6947' : '#463b28';
    ctx.fillText(label, x, y, width - 6);
  }

  private drawPaperDetails(): void {
    const ctx = this.context;
    // Stable flecks and faint folds belong to the page, not to the geography.
    for (let i = 0; i < 1800; i++) {
      const x = (i * 137.53) % CANVAS_SIZE; const y = (i * 79.31) % CANVAS_SIZE;
      ctx.fillStyle = i % 2 ? 'rgba(77,52,20,.035)' : 'rgba(255,244,211,.09)';
      ctx.fillRect(x, y, 1.5, .7);
    }
    ctx.fillStyle = 'rgba(91,65,30,.045)';
    ctx.fillRect(CANVAS_SIZE / 2 - 2, MAP_INSET, 4, GRID_WIDTH);
    ctx.fillRect(MAP_INSET, CANVAS_SIZE / 2 - 2, GRID_WIDTH, 4);
    ctx.fillStyle = '#685337'; ctx.textAlign = 'center'; ctx.font = 'italic 17px Georgia, serif';
    ctx.fillText('✦   The Magic Map   ✦', CANVAS_SIZE / 2, 26);
    ctx.font = 'italic 13px Georgia, serif';
    ctx.fillText('Charted by your journeys · The road home endures', CANVAS_SIZE / 2, CANVAS_SIZE - 22);
    // Compass rose in the lower margin.
    const x = CANVAS_SIZE - 32; const y = CANVAS_SIZE - 35;
    ctx.strokeStyle = '#81683e'; ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(x, y - 15); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 12);
    ctx.lineTo(x - 5, y); ctx.closePath(); ctx.stroke();
    ctx.moveTo(x - 12, y); ctx.lineTo(x + 12, y); ctx.stroke();
    ctx.font = 'bold 11px Georgia, serif'; ctx.fillText('N', x, y - 20);
  }

  /** An accepted commission's site: a gold diamond with its label, in any area. */
  private drawCommissionTarget(target: { areaKey: string; label: string; x: number; y: number }): void {
    const [areaX, areaY] = target.areaKey.split(',').map((part) => Number.parseInt(part, 10));
    if (!Number.isFinite(areaX) || !Number.isFinite(areaY)) return;
    const ctx = this.context;
    const x = this.areaLeft(areaX!) + target.x / WORLD_PX * CELL_WIDTH;
    const y = this.areaTop(areaY!) + target.y / WORLD_PX * CELL_HEIGHT;
    ctx.fillStyle = '#e0a526';
    ctx.strokeStyle = '#5a3c10';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 9); ctx.lineTo(x + 7, y); ctx.lineTo(x, y + 9); ctx.lineTo(x - 7, y); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5a3c10';
    ctx.font = '800 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(target.label, x, y + 11);
  }

  /** The tracked hunt's region, ringed wider than a quest so both read on one cell. */
  private drawTrackedHunt(hunt: TrackedHunt): void {
    const [areaX, areaY] = hunt.areaKey.split(',').map(Number);
    const x = this.areaLeft(areaX!) + CELL_WIDTH / 2;
    const y = this.areaTop(areaY!) + CELL_HEIGHT / 2;
    drawHuntMarker(this.context, x, y, 19);
    this.context.fillStyle = '#7a2d18';
    this.context.font = '800 9px system-ui, sans-serif';
    this.context.textAlign = 'center';
    this.context.textBaseline = 'bottom';
    this.context.fillText(hollowHunt(hunt.kindId).name, x, y - 22);
  }

  private drawQuestDestination(areaKey: string): void {
    const area = AUTHORED_WORLD_AREAS.find((candidate) => candidate.key === areaKey);
    if (!area) return;
    const ctx = this.context;
    const x = this.areaLeft(area.x) + CELL_WIDTH / 2;
    const y = this.areaTop(area.y) + CELL_HEIGHT / 2;
    ctx.strokeStyle = '#995c25';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#653d19';
    ctx.font = '900 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', x, y);
  }

  private drawPlayer(): void {
    const ctx = this.context;
    const x = this.areaLeft(this.state.currentArea.x)
      + this.state.player.x / WORLD_PX * CELL_WIDTH;
    const y = this.areaTop(this.state.currentArea.y)
      + this.state.player.y / WORLD_PX * CELL_HEIGHT;
    // A large haloed arrow with a "YOU" tag, so the player is the first thing
    // the eye finds on the atlas.
    ctx.save();
    ctx.fillStyle = 'rgba(255, 236, 140, 0.35)';
    ctx.strokeStyle = '#c2401c';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#fff5cc';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 34, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    drawPlayerArrow(ctx, x, y, this.state.player.facing, 22);
    ctx.save();
    ctx.font = '900 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#26372c';
    ctx.fillStyle = '#fff5cc';
    ctx.strokeText('YOU', x, y - 38);
    ctx.fillText('YOU', x, y - 38);
    ctx.restore();
  }

  /** Discovered field sites in one area, each labelled with its refill state. */
  private drawSites(areaKey: string, views: readonly SiteView[]): void {
    const [areaX, areaY] = areaKey.split(',').map((part) => Number.parseInt(part, 10));
    if (!Number.isFinite(areaX) || !Number.isFinite(areaY)) return;
    if (areaX! < WORLD_BOUNDS.minX || areaX! > WORLD_BOUNDS.maxX || areaY! < WORLD_BOUNDS.minY || areaY! > WORLD_BOUNDS.maxY) return;
    const ctx = this.context;
    for (const view of views) {
      const x = this.areaLeft(areaX!) + view.x / WORLD_PX * CELL_WIDTH;
      const y = this.areaTop(areaY!) + view.y / WORLD_PX * CELL_HEIGHT;
      drawSiteMarker(ctx, x, y, 4, view.color, view.searchedCount >= view.containerCount);
      ctx.fillStyle = '#423a28';
      ctx.font = '700 8px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(view.status, x, y + 6);
    }
  }

  /** The cache you dropped when you died, wherever in the world it lies. */
  private drawBeacon(cache: DeathCacheView): void {
    const { areaX, areaY } = cache.cache;
    if (areaX < WORLD_BOUNDS.minX || areaX > WORLD_BOUNDS.maxX
      || areaY < WORLD_BOUNDS.minY || areaY > WORLD_BOUNDS.maxY) return;
    const x = this.areaLeft(areaX) + cache.cache.x / WORLD_PX * CELL_WIDTH;
    const y = this.areaTop(areaY) + cache.cache.y / WORLD_PX * CELL_HEIGHT;
    drawBeaconMarker(this.context, x, y, 8);
    this.context.fillStyle = BEACON_COLOR;
    this.context.font = '800 9px system-ui, sans-serif';
    this.context.textAlign = 'center';
    this.context.textBaseline = 'top';
    this.context.fillText(cache.label, x, y + 11);
  }

  private drawBed(bed: BedMarker): void {
    if (bed.areaX < WORLD_BOUNDS.minX || bed.areaX > WORLD_BOUNDS.maxX
      || bed.areaY < WORLD_BOUNDS.minY || bed.areaY > WORLD_BOUNDS.maxY) return;
    const ctx = this.context;
    const x = this.areaLeft(bed.areaX) + (bed.tileX + 0.5) / WORLD_TILES * CELL_WIDTH;
    const y = this.areaTop(bed.areaY) + (bed.tileY + 0.5) / WORLD_TILES * CELL_HEIGHT;
    ctx.fillStyle = '#d9b36c';
    ctx.strokeStyle = '#382815';
    ctx.lineWidth = 1.5;
    ctx.fillRect(x - 5, y - 3, 10, 6);
    ctx.strokeRect(x - 5, y - 3, 10, 6);
    ctx.fillStyle = '#f3dca1';
    ctx.fillRect(x - 3.5, y - 2, 3, 4);
  }

  private bedMarkers(): BedMarker[] {
    const markers: BedMarker[] = [];
    const seen = new Set<string>();
    const add = (areaX: number, areaY: number, buildings: readonly BuildingState[]) => {
      for (const building of buildings) {
        if (building.definitionId !== 'bed' || seen.has(building.id)) continue;
        seen.add(building.id);
        markers.push({ areaX, areaY, tileX: building.tileX, tileY: building.tileY });
      }
    };
    add(this.state.currentArea.x, this.state.currentArea.y, this.state.buildings);
    for (const area of Object.values(this.state.visitedAreas)) add(area.x, area.y, area.buildings);
    return markers;
  }

  /**
   * The snow globe's rounded corners (snow-globe-plan.md Phase 2): the paper
   * shows past the curve, and the rim is inked along it. The map is the only
   * place a player sees the world's whole shape.
   */
  private drawGlobeOutline(ctx: CanvasRenderingContext2D): void {
    if (typeof ctx.roundRect !== 'function') return;
    const radius = GLOBE_CORNER_RADIUS_TILES / WORLD_TILES * CELL_WIDTH;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    ctx.roundRect(MAP_INSET, MAP_INSET, GRID_WIDTH, GRID_WIDTH, radius);
    ctx.fillStyle = '#dec99a';
    ctx.fill('evenodd');
    ctx.beginPath();
    ctx.roundRect(MAP_INSET, MAP_INSET, GRID_WIDTH, GRID_WIDTH, radius);
    ctx.strokeStyle = 'rgba(80,65,34,.42)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  private areaLeft(areaX: number): number {
    return MAP_INSET + (areaX - WORLD_BOUNDS.minX) * CELL_WIDTH;
  }

  private areaTop(areaY: number): number {
    return MAP_INSET + (areaY - WORLD_BOUNDS.minY) * CELL_HEIGHT;
  }
}
