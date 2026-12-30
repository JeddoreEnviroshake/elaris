import type { QuestGuide } from '../content/quests';
import { drawMapRelief, drawPlayerArrow } from './mapArt';
import { drawWildernessContours } from './geographyMap';
import { TILE_SIZE, WORLD_PX, WORLD_TILES } from '../config/platform';
import { FROSTMERE, basinPlatforms, joinedPlatforms } from '../content/frostmere';
import type { GameState, ResourceNodeState } from '../simulation/state';
import { areaDisplayName } from '../simulation/elarisFall';
import { pinQuest, pinnedQuest } from './questPin';
import { supplyRunTarget } from '../simulation/openingSupplyRun';
import { openingGardenAvailable, openingGardenTarget } from '../simulation/openingGarden';
import { maraChapterWaypoint } from '../simulation/restoration';
import { terrainAtWithBuildings } from '../simulation/landscape';
import { ELARIS_WATER_TEMPLE } from '../content/elarisWaters';
import { WorldMapPanel } from './worldMapPanel';
import { deathCacheView } from '../simulation/deathCache';
import { BEACON_COLOR, drawBeaconMarker, drawPassageMarker } from './mapMarkers';
import { DUNGEONS } from '../content/dungeons';
import { drawUndergroundMap, undergroundMapFor } from './undergroundMap';
import { regionalIdentityForArea } from '../content/regions';
import { hasDiscoveredRegionalLandmark } from '../simulation/regionalProgress';
import { isNearWaystone, waystoneOriginView, waystoneDestinations, type WaystoneTravelResult } from '../simulation/waystones';
import type { TeleportSpot } from '../simulation/teleporter';
import { ELARIS_WAYSTONE_TILE } from '../content/townDefences';
import { siteViewsForArea } from '../presentation/siteViews';
import { drawHuntMarker, drawSiteMarker } from './mapMarkers';
import { trackedHuntSpot } from '../presentation/huntGuide';
import { trackedHunt } from './huntTrack';

const MAP_SIZE = 112;
/** Outer width of the woodland mini map: canvas + 8px padding + 1px border. */
const PANEL_WIDTH = MAP_SIZE + 18;

/**
 * Convert source-pixel world coordinates into the tile coordinates players use
 * for navigation. Values are clamped so the bottom/right edge is 160, not 161.
 */
export function worldCoordinates(x: number, y: number): { x: number; y: number } {
  const toTile = (value: number) => Math.max(0, Math.min(WORLD_TILES, Math.floor(value / WORLD_PX * WORLD_TILES)));
  return { x: toTile(x), y: toTile(y) };
}

/** A compact, see-through message card that never swallows taps itself. */
function promptCard(): HTMLDivElement {
  const card = document.createElement('div');
  Object.assign(card.style, {
    display: 'none', alignItems: 'center', gap: '4px 6px', boxSizing: 'border-box',
    width: 'min(250px, 100%)', padding: '5px 5px 5px 9px', borderRadius: '8px',
    background: 'rgba(9,24,18,0.72)', border: '1px solid rgba(184,164,115,0.45)',
    color: '#e8f0ea', font: '11px system-ui, sans-serif', lineHeight: '1.35',
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>);
  return card;
}

function dismissButton(label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = '×';
  button.dataset.promptDismiss = '';
  button.setAttribute('aria-label', label);
  Object.assign(button.style, {
    flex: '0 0 auto', width: '26px', height: '26px', padding: '0', border: '0',
    borderRadius: '6px', background: 'rgba(255,255,255,0.08)', color: '#e8d9aa',
    font: '700 16px/1 system-ui, sans-serif', cursor: 'pointer',
    pointerEvents: 'auto', touchAction: 'manipulation',
  } satisfies Partial<CSSStyleDeclaration>);
  button.addEventListener('click', onClick);
  return button;
}

/** Compact, clickable map and live coordinate readout for orientation. */
export class WorldNavigator {
  private readonly root: HTMLDivElement;
  private readonly waystonePrompt: HTMLDivElement;
  private readonly waystoneStatus: HTMLDivElement;
  private readonly waystoneButton: HTMLButtonElement;
  private readonly waystoneDismiss: HTMLButtonElement;
  private readonly prompts: HTMLDivElement;
  private waystoneDismissed = false;
  private readonly mapPanel: HTMLDivElement;
  private readonly coordinates: HTMLDivElement;
  private readonly cacheTimer: HTMLDivElement;
  private readonly worldMap: WorldMapPanel;
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly questPanel: HTMLDivElement;
  private readonly questButton: HTMLButtonElement;
  private readonly questList: HTMLDivElement;
  private readonly questTitle: HTMLElement;
  private readonly questObjective: HTMLDivElement;
  private lastDrawAt = 0;
  private terrainLayer: HTMLCanvasElement | null = null;
  private terrainSignature = '';
  private battleMode = false;

  constructor(
    parent: HTMLElement,
    private readonly state: GameState,
    onWaystoneTravel?: (destinationAreaKey: string) => WaystoneTravelResult,
    onTeleport?: (spot: TeleportSpot) => WaystoneTravelResult,
  ) {
    this.root = document.createElement('div');
    this.root.dataset.worldJournal = '';
    Object.assign(this.root.style, {
      position: 'absolute',
      top: 'calc(env(safe-area-inset-top) + 8px)',
      left: 'calc(env(safe-area-inset-left) + 8px)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-start',
      gap: '7px',
      pointerEvents: 'none',
      zIndex: '10',
    } satisfies Partial<CSSStyleDeclaration>);

    this.mapPanel = document.createElement('div');
    this.mapPanel.dataset.worldMapFrame = '';
    Object.assign(this.mapPanel.style, {
      width: `${MAP_SIZE}px`,
      padding: '5px',
      borderRadius: '9px',
      background: 'rgba(9,20,14,0.84)',
      border: '1px solid #a18a54',
      boxShadow: '0 3px 12px rgba(0,0,0,0.3)',
      color: '#e8f0ea',
      font: '600 11px system-ui, sans-serif',
      fontVariantNumeric: 'tabular-nums',
      pointerEvents: 'auto',
      cursor: 'pointer',
      touchAction: 'manipulation',
    } satisfies Partial<CSSStyleDeclaration>);
    this.mapPanel.classList.add('elaris-panel');
    this.mapPanel.setAttribute('role', 'button');
    this.mapPanel.setAttribute('tabindex', '0');
    this.mapPanel.setAttribute('aria-label', 'Open full-screen map');
    this.mapPanel.id = 'mini-map';
    this.mapPanel.setAttribute('aria-haspopup', 'dialog');

    this.canvas = document.createElement('canvas');
    this.canvas.width = MAP_SIZE;
    this.canvas.height = MAP_SIZE;
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Local map: arrow shows your facing, circles are creatures, coral triangles are hostiles, and roof shapes are buildings');
    Object.assign(this.canvas.style, {
      display: 'block',
      width: `${MAP_SIZE}px`,
      height: `${MAP_SIZE}px`,
      borderRadius: '5px',
      imageRendering: 'auto',
    } satisfies Partial<CSSStyleDeclaration>);
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('Mini map canvas is unavailable');
    this.context = context;

    this.coordinates = document.createElement('div');
    Object.assign(this.coordinates.style, { marginTop: '4px', textAlign: 'center' } satisfies Partial<CSSStyleDeclaration>);
    // The deadline lives with the map because the map is the answer to it.
    // Hidden entirely when there is no cache: a permanently present timer row
    // reading "—" would train the eye to ignore the one moment it matters.
    this.cacheTimer = document.createElement('div');
    this.cacheTimer.dataset.deathCacheTimer = '';
    this.cacheTimer.setAttribute('role', 'status');
    this.cacheTimer.setAttribute('aria-live', 'polite');
    Object.assign(this.cacheTimer.style, {
      display: 'none',
      marginTop: '3px',
      textAlign: 'center',
      color: BEACON_COLOR,
      font: '700 10px system-ui, sans-serif',
    } satisfies Partial<CSSStyleDeclaration>);
    this.mapPanel.append(this.canvas, this.coordinates, this.cacheTimer);
    this.mapPanel.addEventListener('click', this.openWorldMap);
    this.mapPanel.addEventListener('keydown', this.onKeyDown);

    this.worldMap = new WorldMapPanel(parent, state, onWaystoneTravel, onTeleport);

    this.questPanel = document.createElement('div');
    Object.assign(this.questPanel.style, {
      width: `${PANEL_WIDTH}px`,
      boxSizing: 'border-box',
      borderRadius: '7px',
      overflow: 'hidden',
      background: 'rgba(9,20,14,0.9)',
      border: '1px solid #a18a54',
      boxShadow: '0 3px 12px rgba(0,0,0,0.3)',
      color: '#e8f0ea',
      font: '12px system-ui, sans-serif',
      pointerEvents: 'auto',
      transition: 'opacity 0.15s ease, background-color 0.15s ease',
    } satisfies Partial<CSSStyleDeclaration>);
    this.questPanel.classList.add('elaris-panel');
    this.questPanel.setAttribute('aria-label', 'Active quests');

    this.questButton = document.createElement('button');
    this.questButton.type = 'button';
    Object.assign(this.questButton.style, {
      display: 'flex',
      width: '100%',
      minHeight: '32px',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '6px 8px',
      border: '0',
      color: 'inherit',
      background: 'transparent',
      font: '700 11px system-ui, sans-serif',
      cursor: 'pointer',
      touchAction: 'manipulation',
    } satisfies Partial<CSSStyleDeclaration>);
    this.questButton.setAttribute('aria-label', 'Unpin quest objective');
    this.questButton.addEventListener('click', this.toggleQuests);

    const questLabel = document.createElement('span');
    questLabel.textContent = 'Pinned objective';
    const questChevron = document.createElement('span');
    questChevron.textContent = 'Close';
    questChevron.setAttribute('aria-hidden', 'true');
    questChevron.dataset.questChevron = '';
    this.questButton.append(questLabel, questChevron);

    this.questList = document.createElement('div');
    this.questList.id = 'active-quest-list';
    Object.assign(this.questList.style, {
      padding: '0 8px 9px',
      borderTop: '1px solid rgba(255,255,255,0.1)',
      lineHeight: '1.35',
    } satisfies Partial<CSSStyleDeclaration>);
    this.questTitle = document.createElement('strong');
    Object.assign(this.questTitle.style, {
      display: 'block',
      marginTop: '7px',
      color: '#ffe08a',
      fontSize: '11px',
    } satisfies Partial<CSSStyleDeclaration>);
    this.questObjective = document.createElement('div');
    Object.assign(this.questObjective.style, {
      marginTop: '3px',
      fontSize: '11px',
      opacity: '0.82',
    } satisfies Partial<CSSStyleDeclaration>);
    // Go: the pinned quest's page, when it has no place to point at (quest-clarity-plan.md Phase 2).
    this.questGo = document.createElement('button');
    this.questGo.type = 'button';
    this.questGo.dataset.pinnedQuestGo = '';
    Object.assign(this.questGo.style, {
      display: 'none', marginTop: '6px', minHeight: '32px', padding: '4px 10px', borderRadius: '7px',
      border: '1px solid #ffd23f', background: 'rgba(58,42,8,0.9)', color: '#ffe08a',
      font: '700 11px system-ui, sans-serif', cursor: 'pointer', touchAction: 'manipulation',
    } satisfies Partial<CSSStyleDeclaration>);
    this.questGo.addEventListener('click', this.goToPinnedQuest);
    this.questList.append(this.questTitle, this.questObjective, this.questGo);
    this.questPanel.append(this.questButton, this.questList);
    // Contextual messages sit top-center under the compass, never in the left
    // column where they used to grow down over the movement pad. The cards are
    // tap-through (pointer-events none) so a tap meant for a control underneath
    // still lands; only their own buttons catch taps. Each has an × to dismiss.
    this.prompts = document.createElement('div');
    this.prompts.dataset.worldPrompts = '';
    Object.assign(this.prompts.style, {
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px',
      width: '100%', pointerEvents: 'none', textShadow: 'none',
    } satisfies Partial<CSSStyleDeclaration>);

    this.root.append(this.mapPanel, this.questPanel);
    this.waystonePrompt = promptCard();
    this.waystonePrompt.dataset.waystonePrompt = '';
    this.waystonePrompt.setAttribute('aria-label', 'Nearby waystone');
    Object.assign(this.waystonePrompt.style, { flexWrap: 'wrap', color: '#e0f7ec' });
    const title = document.createElement('strong');
    title.textContent = 'Waystone - Fast travel';
    Object.assign(title.style, { flex: '1', color: '#e8d9aa', fontSize: '11px' });
    this.waystoneDismiss = dismissButton('Hide waystone message', this.dismissWaystone);
    this.waystoneStatus = document.createElement('div');
    Object.assign(this.waystoneStatus.style, { flexBasis: '100%', fontSize: '11px', opacity: '0.85' });
    this.waystoneButton = document.createElement('button');
    this.waystoneButton.type = 'button';
    this.waystoneButton.classList.add('elaris-button');
    this.waystoneButton.textContent = 'Choose destination';
    Object.assign(this.waystoneButton.style, { minHeight: '32px', flexBasis: '100%', marginTop: '2px',
      pointerEvents: 'auto', touchAction: 'manipulation' });
    this.waystoneButton.addEventListener('click', this.openWaystone);
    this.waystonePrompt.append(title, this.waystoneDismiss, this.waystoneStatus, this.waystoneButton);
    this.prompts.append(this.waystonePrompt);
    this.root.append(this.prompts);
    parent.appendChild(this.root);
    this.refresh(true);
  }

  /** The mini map and pinned objective belong to the overworld; battle hides them. */
  setBattleMode(active: boolean): void {
    this.battleMode = active;
    if (active) this.worldMap.close();
    this.root.style.display = active ? 'none' : 'flex';
  }

  get largeMapOpen(): boolean {
    return this.worldMap.open;
  }

  /** The M key: open the world map, or close it when it is already up. */
  toggleWorldMap(): void {
    if (this.battleMode) return;
    if (this.worldMap.open) this.worldMap.close();
    else this.openWorldMap();
  }

  /** The Teleporter: open the world map ready to pick a destination. */
  openTeleportMap(): void {
    if (!this.battleMode) this.worldMap.showTeleport(this.mapPanel);
  }

  /** Called every frame; the small map itself redraws at most eight times/sec. */
  refresh(force = false): void {
    if (this.battleMode) return;
    const { x, y } = worldCoordinates(this.state.player.x, this.state.player.y);
    this.coordinates.textContent = `${areaDisplayName(this.state)} · X ${x}  Y ${y}`;
    const nearWaystone = isNearWaystone(this.state);
    if (!nearWaystone) this.waystoneDismissed = false;
    this.waystonePrompt.style.display = nearWaystone && !this.waystoneDismissed ? 'flex' : 'none';
    if (nearWaystone) {
      const origin = waystoneOriginView(this.state);
      const count = waystoneDestinations(this.state).length;
      this.waystoneStatus.textContent = !origin.active ? origin.reason
        : count ? `${count} destination${count === 1 ? '' : 's'} available.`
        : 'No routes unlocked yet. Your first expedition will open the network.';
    }
    const underground = undergroundMapFor(this.state.currentArea.key);
    const cacheView = deathCacheView(this.state);
    const cache = !underground || cacheView?.inCurrentArea ? cacheView : null;
    this.cacheTimer.style.display = cache ? 'block' : 'none';
    this.cacheTimer.textContent = cache
      ? cache.inCurrentArea
        ? `▲ Cache ${cache.label} · X ${cache.tileX} Y ${cache.tileY}`
        : `▲ Cache ${cache.label} · ${cache.cache.areaName}`
      : '';
    const quest = pinnedQuest(this.state);
    this.questPanel.style.display = quest ? 'block' : 'none';
    this.questTitle.textContent = quest?.title ?? '';
    this.questObjective.textContent = quest?.objective ?? '';
    this.questGuide = quest?.guide?.kind === 'page' ? quest.guide : null;
    this.questGo.style.display = this.questGuide && this.onQuestGo ? 'inline-block' : 'none';
    if (this.questGuide && this.questGo.textContent !== this.questGuide.label) this.questGo.textContent = this.questGuide.label;
    const now = performance.now();
    if (!force && now - this.lastDrawAt < 125) return;
    this.lastDrawAt = now;
    this.draw(underground);
    this.worldMap.refresh();
  }

  destroy(): void {
    this.mapPanel.removeEventListener('click', this.openWorldMap);
    this.mapPanel.removeEventListener('keydown', this.onKeyDown);
    this.questButton.removeEventListener('click', this.toggleQuests);
    this.questGo.removeEventListener('click', this.goToPinnedQuest);
    this.waystoneButton.removeEventListener('click', this.openWaystone);
    this.waystoneDismiss.removeEventListener('click', this.dismissWaystone);
    this.worldMap.destroy();
    this.prompts.remove();
    this.root.remove();
  }

  /** Re-home the contextual messages into the top-center navigation header. */
  attachPromptsTo(host: HTMLElement): void {
    host.append(this.prompts);
  }

  /** Set by the scene: opens the menu page a quest guide names. */
  onQuestGo: ((guide: Extract<QuestGuide, { kind: 'page' }>) => void) | null = null;
  private readonly questGo: HTMLButtonElement;
  private questGuide: Extract<QuestGuide, { kind: 'page' }> | null = null;
  private goToPinnedQuest = (): void => { if (this.questGuide) this.onQuestGo?.(this.questGuide); };

  private dismissWaystone = (): void => {
    this.waystoneDismissed = true;
    this.refresh(true);
  };

  private toggleQuests = (): void => {
    pinQuest(null);
    this.refresh(true);
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.openWorldMap();
    }
  };

  private openWaystone = (): void => {
    this.worldMap.showWaystone(this.waystoneButton);
  };

  private openWorldMap = (): void => {
    this.worldMap.show(this.mapPanel);
  };

  /** Rebuild static terrain only when the area or player landscaping changes. */
  private cachedTerrain(): HTMLCanvasElement {
    const area = this.state.currentArea;
    const landscape = this.state.buildings.filter((building) => building.definitionId === 'water'
      || building.definitionId === 'wood-bridge' || building.definitionId === 'stone-bridge');
    const signature = JSON.stringify([this.state.seed, area.key, area.seed, area.theme, area.previewBridge,
      area.landClearingTiles, landscape.map((building) => [building.definitionId, building.tileX, building.tileY, building.rotated])]);
    if (this.terrainLayer && signature === this.terrainSignature) return this.terrainLayer;
    const layer = this.terrainLayer ?? document.createElement('canvas');
    layer.width = MAP_SIZE;
    layer.height = MAP_SIZE;
    const ctx = layer.getContext('2d');
    if (!ctx) throw new Error('Mini map terrain context is unavailable');
    this.terrainLayer = layer;
    this.terrainSignature = signature;
    drawMapRelief(ctx, MAP_SIZE, 2, area.theme, (x, y) =>
      terrainAtWithBuildings(this.state.seed, area, this.state.buildings, x, y));
    drawWildernessContours(ctx, this.state.seed, area, MAP_SIZE);
    if (import.meta.env.DEV && area.key === FROSTMERE) {
      const scale = MAP_SIZE / WORLD_TILES;
      ctx.fillStyle = '#dbc69d';
      for (const p of area.previewBridge ? joinedPlatforms : basinPlatforms) {
        ctx.fillRect(p.x * scale, p.y * scale, p.w * scale, p.h * scale);
      }
    }
    ctx.fillStyle = '#fff0c1'; ctx.font = 'bold 9px Georgia, serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText('N', 4, 3);

    return layer;
  }

  private draw(underground: ReturnType<typeof undergroundMapFor>): void {
    const ctx = this.context;
    ctx.clearRect(0, 0, MAP_SIZE, MAP_SIZE);
    this.canvas.setAttribute('aria-label', underground ? `${underground.name} minimap with your position and the exit`
      : 'Local map: arrow shows your facing, circles are creatures, coral triangles are hostiles, and roof shapes are buildings');
    if (underground) {
      drawUndergroundMap(ctx, underground, this.state, MAP_SIZE);
      return;
    }
    ctx.drawImage(this.cachedTerrain(), 0, 0);
    for (const node of this.state.resourceNodes) this.drawNode(node);
    for (const building of this.state.buildings) {
      ctx.fillStyle = building.definitionId === 'water' ? '#4a9ca0'
        : building.definitionId === 'wood-bridge' ? '#b3834f'
          : building.definitionId === 'stone-bridge' ? '#9aa19d'
            : '#d9b36c';
      const landscape = building.definitionId === 'water' || building.definitionId.endsWith('-bridge');
      ctx.fillRect(
        building.tileX / WORLD_TILES * MAP_SIZE - (landscape ? 0 : 1),
        building.tileY / WORLD_TILES * MAP_SIZE - (landscape ? 0 : 1),
        landscape ? 2 : 3,
        landscape ? 2 : 3,
      );
      if (!landscape) {
        const x = building.tileX / WORLD_TILES * MAP_SIZE;
        const y = building.tileY / WORLD_TILES * MAP_SIZE;
        ctx.strokeStyle = '#544630'; ctx.lineWidth = 1;
        if (building.definitionId === 'bed') {
          ctx.fillStyle = '#fff0c1'; ctx.fillRect(x - 2, y - 1, 4, 2);
          ctx.strokeRect(x - 2, y - 1, 4, 2);
        } else {
          ctx.beginPath(); ctx.moveTo(x - 2, y - 1); ctx.lineTo(x, y - 3);
          ctx.lineTo(x + 2, y - 1); ctx.stroke();
        }
      }
    }
    for (const creature of this.state.wildCreatures) {
      const x = creature.x / WORLD_PX * MAP_SIZE; const y = creature.y / WORLD_PX * MAP_SIZE;
      ctx.fillStyle = '#d8b6ee'; ctx.strokeStyle = '#493a52'; ctx.lineWidth = .8;
      ctx.beginPath(); ctx.arc(x, y, 1.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // Hostiles read as red so a danger minute is legible at a glance.
    for (const raider of this.state.raiders) {
      const x = raider.x / WORLD_PX * MAP_SIZE; const y = raider.y / WORLD_PX * MAP_SIZE;
      ctx.fillStyle = '#ff6c51'; ctx.strokeStyle = '#492b25'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y - 3); ctx.lineTo(x + 3, y + 2);
      ctx.lineTo(x - 3, y + 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    if (this.state.currentArea.key === '0,0') {
      const x = (ELARIS_WAYSTONE_TILE.x + .5) / WORLD_TILES * MAP_SIZE;
      const y = (ELARIS_WAYSTONE_TILE.y + .5) / WORLD_TILES * MAP_SIZE;
      ctx.fillStyle = '#9bf2e9'; ctx.strokeStyle = '#183c34'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y - 3); ctx.lineTo(x + 3, y);
      ctx.lineTo(x, y + 3); ctx.lineTo(x - 3, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    this.drawWaterTemple();
    this.drawRegionalLandmark();
    this.drawSites();
    this.drawDeathBeacon();
    for (const { entrance } of DUNGEONS) {
      if (entrance.areaKey === this.state.currentArea.key) {
        drawPassageMarker(ctx, (entrance.x + .5) / WORLD_TILES * MAP_SIZE, (entrance.y + .5) / WORLD_TILES * MAP_SIZE, 4);
      }
    }
    const target = maraChapterWaypoint(this.state) ?? (openingGardenAvailable(this.state) ? openingGardenTarget(this.state) : supplyRunTarget(this.state));
    if (target) {
      const x = (target.tileX + .5) / WORLD_TILES * MAP_SIZE; const y = (target.tileY + .5) / WORLD_TILES * MAP_SIZE;
      ctx.fillStyle = '#8de4ed'; ctx.strokeStyle = '#122d35'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 4); ctx.lineTo(x - 4, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    drawPlayerArrow(ctx, Math.max(5, Math.min(MAP_SIZE - 5, this.state.player.x / WORLD_PX * MAP_SIZE)),
      Math.max(5, Math.min(MAP_SIZE - 5, this.state.player.y / WORLD_PX * MAP_SIZE)), this.state.player.facing, 5);
  }

  /**
   * The beacon over the cache you dropped, drawn only while you are in the
   * region holding it. The mini-map shows one region, so a mark for a cache
   * two regions east would be a lie about where to walk; the countdown under
   * the map names the region instead, and the atlas shows the world view.
   */
  private drawDeathBeacon(): void {
    const cache = this.state.deathCache;
    if (!cache || cache.areaKey !== this.state.currentArea.key) return;
    const x = Math.round(cache.x / WORLD_PX * MAP_SIZE);
    const y = Math.round(cache.y / WORLD_PX * MAP_SIZE);
    drawBeaconMarker(this.context, x, y, 4);
  }

  private drawWaterTemple(): void {
    if (this.state.currentArea.key !== '0,0') return;
    const x = Math.round((ELARIS_WATER_TEMPLE.tileX + 0.5) / WORLD_TILES * MAP_SIZE);
    const y = Math.round((ELARIS_WATER_TEMPLE.tileY + 0.5) / WORLD_TILES * MAP_SIZE);
    const ctx = this.context;
    ctx.fillStyle = '#d8eee7';
    ctx.strokeStyle = '#163b42';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x + 5, y - 1);
    ctx.lineTo(x + 3, y - 1);
    ctx.lineTo(x + 3, y + 4);
    ctx.lineTo(x - 3, y + 4);
    ctx.lineTo(x - 3, y - 1);
    ctx.lineTo(x - 5, y - 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#62ddd5';
    ctx.fillRect(x - 1, y, 2, 4);
  }

  /** Discovered field sites in this region, each with its refill state. */
  private drawSites(): void {
    const hunt = trackedHuntSpot(this.state, trackedHunt());
    const huntId = hunt?.tile ? `${hunt.tile.x},${hunt.tile.y}` : '';
    for (const view of siteViewsForArea(this.state)) {
      if (!view.discovered) continue;
      const x = Math.round(view.x / WORLD_PX * MAP_SIZE);
      const y = Math.round(view.y / WORLD_PX * MAP_SIZE);
      drawSiteMarker(this.context, x, y, 4, view.color, view.searchedCount >= view.containerCount);
      if (huntId === `${Math.floor(view.x / TILE_SIZE)},${Math.floor(view.y / TILE_SIZE)}`) drawHuntMarker(this.context, x, y, 7);
      this.context.fillStyle = '#f5ecd6';
      this.context.font = '700 7px system-ui, sans-serif';
      this.context.textAlign = 'center';
      this.context.textBaseline = 'top';
      this.context.fillText(view.status, x, y + 6);
    }
  }

  private drawRegionalLandmark(): void {
    const definition = regionalIdentityForArea(this.state.currentArea.key);
    if (!definition) return;
    const x = Math.round((definition.landmark.tileX + 0.5) / WORLD_TILES * MAP_SIZE);
    const y = Math.round((definition.landmark.tileY + 0.5) / WORLD_TILES * MAP_SIZE);
    const discovered = hasDiscoveredRegionalLandmark(this.state, this.state.currentArea.key);
    this.context.fillStyle = discovered ? definition.landmark.color : '#8d998f';
    this.context.strokeStyle = '#172019';
    this.context.lineWidth = 1;
    this.context.beginPath();
    this.context.moveTo(x, y - 4);
    this.context.lineTo(x + 4, y);
    this.context.lineTo(x, y + 4);
    this.context.lineTo(x - 4, y);
    this.context.closePath();
    this.context.fill();
    this.context.stroke();
  }

  private drawNode(node: ResourceNodeState): void {
    const color = node.hp <= 0 ? '#617165' : node.kind === 'tree' ? '#123d25' : node.kind === 'stone' ? '#9ca8a0' : node.kind === 'berry-bush' ? '#c75b72' : '#86bd5f';
    const x = node.x / WORLD_PX * MAP_SIZE; const y = node.y / WORLD_PX * MAP_SIZE;
    if (node.kind === 'tree' && node.hp > 0) {
      this.context.fillStyle = 'rgba(20,40,24,.25)'; this.context.fillRect(x, y, 3, 3);
      this.context.fillStyle = '#315a3b'; this.context.beginPath();
      this.context.arc(x, y, 1.8, 0, Math.PI * 2); this.context.fill();
      this.context.fillStyle = '#6e9860'; this.context.fillRect(x - 1, y - 1, 1, 1);
    } else this.dot(node.x, node.y, color, node.kind === 'stone' ? 2 : 1);
  }

  private dot(x: number, y: number, color: string, size: number): void {
    this.context.fillStyle = color;
    this.context.fillRect(Math.round(x / WORLD_PX * MAP_SIZE) - Math.floor(size / 2), Math.round(y / WORLD_PX * MAP_SIZE) - Math.floor(size / 2), size, size);
  }
}
