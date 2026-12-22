import { pinQuest } from '../../src/ui/questPin';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorldNavigator, worldCoordinates } from '../../src/ui/worldNavigator';
import { createInitialState } from '../../src/simulation/state';
import { enterWorldArea } from '../../src/simulation/areas';
import { REGIONAL_IDENTITIES } from '../../src/content/regions';
import { ELARIS_SANCTUARY_TILE } from '../../src/simulation/survivalCycle';
import { TICKS_PER_SECOND } from '../../src/config/balance';
import { TILE_SIZE } from '../../src/config/platform';
import * as landscape from '../../src/simulation/landscape';

beforeEach(() => {
  const context = {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    clearRect: vi.fn(),
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    lineTo: vi.fn(),
    moveTo: vi.fn(),
    arc: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    stroke: vi.fn(),
    strokeRect: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
});

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('worldCoordinates', () => {
  it('maps source-pixel positions to the 160-tile navigation grid', () => {
    expect(worldCoordinates(0, 0)).toEqual({ x: 0, y: 0 });
    expect(worldCoordinates(1280, 1280)).toEqual({ x: 80, y: 80 });
    expect(worldCoordinates(2560, 2560)).toEqual({ x: 160, y: 160 });
  });

  it('clamps out-of-bounds positions to the displayed world edges', () => {
    expect(worldCoordinates(-12, 3000)).toEqual({ x: 0, y: 160 });
  });
});

describe('quest disclosure', () => {
  it('reuses terrain while markers move and invalidates it for landscaping and travel', () => {
    const state = createInitialState(123);
    const terrain = vi.spyOn(landscape, 'terrainAtWithBuildings');
    const navigator = new WorldNavigator(document.body, state);
    expect(terrain).toHaveBeenCalledTimes(6400);
    state.player.x += TILE_SIZE;
    navigator.refresh(true);
    expect(terrain).toHaveBeenCalledTimes(6400);

    state.buildings.push({ id: 'water', definitionId: 'water', tileX: 40, tileY: 40 });
    navigator.refresh(true);
    expect(terrain).toHaveBeenCalledTimes(12800);
    state.currentArea.landClearingTiles = ['42,42'];
    navigator.refresh(true);
    expect(terrain).toHaveBeenCalledTimes(19200);
    state.currentArea.landClearingTiles.push('44,44');
    navigator.refresh(true);
    expect(terrain).toHaveBeenCalledTimes(25600);
    enterWorldArea(state, 1, 0);
    navigator.refresh(true);
    expect(terrain).toHaveBeenCalledTimes(32000);
    navigator.destroy();
  });

  it('caches atlas terrain across marker updates and redraws after land clearing', () => {
    const state = createInitialState(123);
    const terrain = vi.spyOn(landscape, 'terrainAt');
    const navigator = new WorldNavigator(document.body, state);
    document.querySelector<HTMLElement>('[data-world-map-frame]')!.click();
    const samples = terrain.mock.calls.length;
    expect(samples).toBeGreaterThan(0);
    state.player.x += TILE_SIZE;
    navigator.refresh(true);
    expect(terrain).toHaveBeenCalledTimes(samples);
    state.currentArea.landClearingTiles = ['42,42'];
    navigator.refresh(true);
    expect(terrain.mock.calls.length).toBeGreaterThan(samples);
    navigator.destroy();
  });

  it('shows one optional pinned objective and lets the player unpin it', () => {
    const state = createInitialState(123);
    state.onboarding.status = 'legacy';
    const navigator = new WorldNavigator(document.body, state);
    const panel = document.querySelector<HTMLElement>('[aria-label="Active quests"]')!;
    expect(panel.style.display).toBe('none');
    pinQuest('gather-fiber');
    navigator.refresh(true);
    expect(panel.style.display).toBe('block');
    expect(panel.textContent).toContain('First Materials');
    expect(panel.textContent).not.toContain('Reward:');
    expect(panel.textContent).not.toContain('A Better Tool');
    panel.querySelector<HTMLButtonElement>('button')!.click();
    expect(panel.style.display).toBe('none');
    navigator.destroy();
  });

  it('hides a completed pin instead of replacing it with another quest', () => {
    const state = createInitialState(123);
    state.onboarding.status = 'legacy';
    pinQuest('gather-fiber');
    const navigator = new WorldNavigator(document.body, state);
    state.completedQuestIds.push('gather-fiber');
    navigator.refresh(true);
    expect(document.querySelector<HTMLElement>('[aria-label="Active quests"]')!.style.display).toBe('none');
    navigator.destroy();
  });

  it('keeps the mini map always on with no hide toggle, and opens the atlas from the map', () => {
    const navigator = new WorldNavigator(document.body, createInitialState(123));
    const map = document.querySelector<HTMLElement>('[data-world-map-frame]')!;
    expect(document.querySelector('[data-map-toggle]')).toBeNull();
    expect(map.style.display).not.toBe('none');
    expect(navigator.largeMapOpen).toBe(false);
    map.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(navigator.largeMapOpen).toBe(true);
    navigator.destroy();
  });

  it('opens a dedicated large map from the button attached to the mini map', () => {
    const state = createInitialState(123);
    const navigator = new WorldNavigator(document.body, state);
    const button = document.querySelector<HTMLButtonElement>('[aria-label="Open full-screen map"]')!;
    const dialog = document.querySelector<HTMLElement>('[role="dialog"][aria-labelledby="large-world-map-title"]')!;
    const overlay = document.querySelector<HTMLElement>('[data-world-map-overlay]')!;

    expect(button).not.toBeNull();
    expect(overlay.style.display).toBe('none');
    button.click();

    expect(overlay.style.display).toBe('flex');
    expect(dialog.textContent).toContain('The Lands of Elaris');
    expect(dialog.textContent).toContain('Elaris');
    expect(dialog.textContent).toContain('Elaris → Verdant Reach → Sylvaren');
    expect(dialog.querySelector('aside')!.hidden).toBe(true);
    dialog.querySelector<HTMLButtonElement>('[title="Orin at the Verdant Reach Farm"]')!.click();
    expect(dialog.querySelector('aside')!.textContent).toContain('Orin at the Verdant Reach Farm');
    expect(dialog.querySelector('[aria-pressed=true]')?.getAttribute('data-region')).toBe('1,0');

    document.querySelector<HTMLButtonElement>('[aria-label="Close large map"]')!.click();
    expect(overlay.style.display).toBe('none');
    navigator.destroy();
  });

  it('zooms the whole bordered large map with the scroll wheel and resets when reopened', () => {
    const state = createInitialState(123);
    const navigator = new WorldNavigator(document.body, state);
    document.querySelector<HTMLButtonElement>('[aria-label="Open full-screen map"]')!.click();
    const frame = document.querySelector<HTMLElement>('[data-world-map-zoom-frame]')!;
    const canvas = frame.querySelector('canvas')!;
    expect(frame.contains(document.querySelector('[data-world-map-viewport]'))).toBe(true);
    expect(frame.style.transform).toBe('');

    frame.dispatchEvent(new WheelEvent('wheel', { deltaY: -400, clientX: 0, clientY: 0, cancelable: true }));
    expect(frame.style.transform).toMatch(/scale\(1\.8/);
    expect(canvas.style.transform).toBe('');
    for (let notch = 0; notch < 10; notch += 1) {
      frame.dispatchEvent(new WheelEvent('wheel', { deltaY: -400, cancelable: true }));
    }
    expect(frame.style.transform).toContain('scale(5)');

    document.querySelector<HTMLButtonElement>('[aria-label="Close large map"]')!.click();
    document.querySelector<HTMLButtonElement>('[aria-label="Open full-screen map"]')!.click();
    expect(frame.style.transform).toBe('');
    navigator.destroy();
  });

  it('shows regional identity, landmark discovery, and cycle contract status', () => {
    const state = createInitialState(456);
    enterWorldArea(state, 1, 0);
    const navigator = new WorldNavigator(document.body, state);

    const questPanel = document.querySelector<HTMLElement>('[aria-label="Active quests"]')!;
    expect(questPanel.style.display).toBe('none');
    expect(questPanel.textContent).not.toContain('Fiber Run');

    document.querySelector<HTMLButtonElement>('[aria-label="Open full-screen map"]')!.click();
    document.querySelector<HTMLButtonElement>('[data-region="1,0"]')!.click();
    const regions = document.querySelector<HTMLElement>('.magic-map aside')!;
    expect(regions.textContent).toContain('Verdant Reach');
    expect(regions.textContent).toContain('Sungrass Fiber');
    expect(regions.textContent).toContain('Tuftle herds');
    expect(regions.textContent).toContain('Fiber Run: 0/12 fiber');
    expect(regions.textContent).toContain('Mastery:');
    document.querySelector<HTMLButtonElement>('[data-region="-2,-2"]')!.click();
    expect(regions.textContent).toContain('Uncharted');
    expect(regions.textContent).not.toContain('Sungrass Fiber');

    navigator.destroy();
  });

  it('plots raiders as coral warning symbols on the mini map', () => {
    const fills: { color: unknown; rect: number[] }[] = [];
    const recorder = {
      beginPath: vi.fn(),
      clearRect: vi.fn(),
      drawImage: vi.fn(),
      fillRect: vi.fn((...rect: number[]) => { fills.push({ color: recorder.fillStyle, rect }); }),
      lineTo: vi.fn(),
      moveTo: vi.fn(),
      arc: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(() => { fills.push({ color: recorder.fillStyle, rect: [] }); }),
      fillText: vi.fn(),
      strokeText: vi.fn(),
      stroke: vi.fn(),
      strokeRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      fillStyle: '',
    } as unknown as CanvasRenderingContext2D & { fillStyle: string };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(recorder);

    const state = createInitialState(321);
    state.raiders.push({
      id: 'raider-1',
      kindId: 'scavenger',
      x: 40 * TILE_SIZE,
      y: 80 * TILE_SIZE,
      hp: 12,
      maxHp: 12,
      level: 1,
      targetBuildingId: null,
      nextAttackTick: 0,
    });
    const navigator = new WorldNavigator(document.body, state);

    expect(fills.some((entry) => entry.color === '#ff6c51')).toBe(true);
    navigator.destroy();
  });

  it('explains an unlinked waystone nearby and opens its travel help directly', () => {
    const state = createInitialState(789);
    state.player.x = (ELARIS_SANCTUARY_TILE.x + .5) * TILE_SIZE;
    state.player.y = (ELARIS_SANCTUARY_TILE.y + .5) * TILE_SIZE;
    const navigator = new WorldNavigator(document.body, state);
    const prompt = document.querySelector<HTMLElement>('[data-waystone-prompt]')!;
    expect(prompt.style.display).toBe('flex');
    expect(prompt.textContent).toContain('No routes unlocked yet');
    prompt.querySelector<HTMLButtonElement>('button:not([data-prompt-dismiss])')!.click();
    expect(document.querySelector<HTMLElement>('[data-world-map-overlay]')!.style.display).toBe('flex');
    expect(document.querySelector('[aria-label="Waystone network"]')!.textContent).toContain('three different cycles');
    state.player.x = 72 * TILE_SIZE;
    navigator.refresh(true);
    expect(prompt.style.display).toBe('none');
    navigator.destroy();
  });

  it('lets the player hide the waystone message and taps pass through the card', () => {
    const state = createInitialState(789);
    state.player.x = (ELARIS_SANCTUARY_TILE.x + .5) * TILE_SIZE;
    state.player.y = (ELARIS_SANCTUARY_TILE.y + .5) * TILE_SIZE;
    const navigator = new WorldNavigator(document.body, state);
    const host = document.createElement('div');
    document.body.append(host);
    navigator.attachPromptsTo(host);
    const prompt = host.querySelector<HTMLElement>('[data-waystone-prompt]')!;
    expect(prompt.style.pointerEvents).toBe('none');
    prompt.querySelector<HTMLButtonElement>('[data-prompt-dismiss]')!.click();
    expect(prompt.style.display).toBe('none');
    state.player.x = 72 * TILE_SIZE;
    navigator.refresh(true);
    state.player.x = (ELARIS_SANCTUARY_TILE.x + .5) * TILE_SIZE;
    navigator.refresh(true);
    expect(prompt.style.display).toBe('flex');
    navigator.destroy();
    expect(host.querySelector('[data-world-prompts]')).toBeNull();
  });

  it('keeps waystone help available when travel sleeps during danger', () => {
    const state = createInitialState(790);
    state.player.x = (ELARIS_SANCTUARY_TILE.x + .5) * TILE_SIZE;
    state.player.y = (ELARIS_SANCTUARY_TILE.y + .5) * TILE_SIZE;
    state.onboarding.firstThreat = null;
    state.tick = state.gameBalance.raid.safePhaseSeconds * TICKS_PER_SECOND;
    const navigator = new WorldNavigator(document.body, state);
    const prompt = document.querySelector<HTMLElement>('[data-waystone-prompt]')!;
    expect(prompt.style.display).toBe('flex');
    expect(prompt.textContent).toContain('Waystones don’t work during the danger phase');
    prompt.querySelector<HTMLButtonElement>('button:not([data-prompt-dismiss])')!.click();
    const network = document.querySelector<HTMLElement>('[aria-label="Waystone network"]')!;
    expect(network.textContent).toContain('Travel pauses during danger phases');
    network.querySelector<HTMLButtonElement>('button')!.click();
    expect(document.querySelector<HTMLElement>('[data-world-map-overlay]')!.style.display).toBe('none');
    navigator.destroy();
  });

  it('offers an earned waystone route from the sanctuary and reports the selected destination', () => {
    const state = createInitialState(789);
    const verdant = REGIONAL_IDENTITIES.find((entry) => entry.areaKey === '1,0')!;
    state.regionalProgress.discoveredLandmarkIds.push(verdant.landmark.id);
    state.regionalProgress.contractCompletionCounts[verdant.contract.id] = 3;
    state.player.x = (ELARIS_SANCTUARY_TILE.x + 0.5) * TILE_SIZE;
    state.player.y = (ELARIS_SANCTUARY_TILE.y + 0.5) * TILE_SIZE;
    const travel = vi.fn(() => ({ ok: true, message: 'Travelled' }));
    const navigator = new WorldNavigator(document.body, state, travel);

    document.querySelector<HTMLButtonElement>('[aria-label="Open full-screen map"]')!.click();
    Array.from(document.querySelectorAll('.magic-map header button')).find(b => b.textContent === 'Waystones')!.dispatchEvent(new MouseEvent('click'));
    const button = document.querySelector<HTMLButtonElement>(
      '[aria-label="Use waystone to travel to Verdant Reach"]',
    )!;
    expect(button).not.toBeNull();
    button.click();

    expect(travel).toHaveBeenCalledWith('1,0');
    expect(document.querySelector<HTMLElement>('[data-world-map-overlay]')!.style.display).toBe('none');
    navigator.destroy();
  });
});
