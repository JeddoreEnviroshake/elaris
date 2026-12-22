import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Hotbar } from '../../src/ui/hotbar';
import { createInitialState, type GameState, type ToolDefinitionId } from '../../src/simulation/state';

function addTool(state: GameState, instanceId: string, definitionId: ToolDefinitionId): void {
  state.tools.push({
    instanceId, definitionId, durability: 96, maxDurability: 96,
    powerRank: 0, speedRank: 0, durabilityRank: 0,
  });
}

function slots(): HTMLButtonElement[] {
  return [...document.querySelectorAll<HTMLButtonElement>('[role="toolbar"][aria-label="Hotbar"] button')];
}

function pointer(target: EventTarget, type: string, x = 20, y = 120): void {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
  Object.defineProperty(event, 'pointerId', { value: 1 });
  target.dispatchEvent(event);
}

function press(slot: HTMLButtonElement): void {
  pointer(slot, 'pointerdown');
}

function release(slot: HTMLButtonElement, x = 20, y = 120): void {
  pointer(slot, 'pointerup', x, y);
  slot.dispatchEvent(new Event('click', { bubbles: true }));
}

describe('hotbar hold-and-drag editing', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const index = slots().indexOf(this as HTMLButtonElement);
      const left = index >= 0 ? index * 52 : 0;
      return { left, right: left + (index >= 0 ? 46 : 260), top: 100, bottom: 146,
        width: index >= 0 ? 46 : 260, height: 46, x: left, y: 100, toJSON: () => ({}) } as DOMRect;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.replaceChildren();
    window.localStorage.clear();
  });

  it('switches to bare hands when the equipped slot is clicked again, then re-equips on the next click', () => {
    const state = createInitialState(7);
    addTool(state, 'bow-1', 'bow');
    state.equippedToolId = 'bow-1';
    const hotbar = new Hotbar(document.body, state, {
      onEquipTool: (id) => { state.equippedToolId = id; hotbar.refresh(); },
      onEquipBareHands: () => { state.equippedToolId = null; hotbar.refresh(); },
    });
    slots()[0]!.click();
    expect(state.equippedToolId).toBeNull();
    expect(slots()[0]!.getAttribute('aria-pressed')).toBe('false');
    expect(hotbar.isAssigned('bow-1')).toBe(true);
    slots()[0]!.click();
    expect(state.equippedToolId).toBe('bow-1');
    expect(slots()[0]!.getAttribute('aria-pressed')).toBe('true');
    hotbar.destroy();
  });

  it('swipes between one visible bar at a time without using items or selecting spells', () => {
    const state = createInitialState(7);
    const actions = { onEquipTool: vi.fn(), onEquipBareHands: vi.fn(), onUseItem: vi.fn(), onSelectMagic: vi.fn() };
    addTool(state, 'axe-1', 'stone-axe');
    const hotbar = new Hotbar(document.body, state, actions);
    const tools = document.querySelector<HTMLElement>('[aria-label="Hotbar"]')!;
    const magic = document.querySelector<HTMLElement>('[aria-label="Magic slots"]')!;
    expect(tools.style.display).toBe('flex');
    expect(magic.style.display).toBe('none');
    pointer(slots()[0]!, 'pointerdown', 120, 120);
    pointer(window, 'pointermove', 60, 120);
    release(slots()[0]!, 60, 120);
    expect(tools.style.display).toBe('none');
    expect(magic.style.display).toBe('flex');
    expect(actions.onEquipTool).not.toHaveBeenCalled();
    const rune = magic.querySelector('button')!;
    pointer(rune, 'pointerdown', 60, 120);
    pointer(window, 'pointerup', 120, 120);
    rune.click();
    expect(tools.style.display).toBe('flex');
    expect(magic.style.display).toBe('none');
    expect(actions.onSelectMagic).not.toHaveBeenCalled();
    // Swiping back past Tools wraps round to Items.
    pointer(slots()[0]!, 'pointerdown', 60, 120);
    pointer(window, 'pointerup', 120, 120);
    expect(tools.dataset.hotbarPage).toBe('items');
    hotbar.destroy();
  });

  it('supports swiping empty slots and an accessible toggle while ignoring vertical or cancelled swipes', () => {
    const hotbar = new Hotbar(document.body, createInitialState(7), { onEquipTool: vi.fn(), onEquipBareHands: vi.fn() });
    const magic = document.querySelector<HTMLElement>('[aria-label="Magic slots"]')!;
    press(slots()[0]!);
    pointer(window, 'pointerup', 24, 180);
    expect(magic.style.display).toBe('none');
    press(slots()[0]!);
    pointer(window, 'pointercancel', 100, 120);
    pointer(window, 'pointerup', 100, 120);
    expect(magic.style.display).toBe('none');
    press(slots()[0]!);
    pointer(window, 'pointerup', -60, 120);
    expect(magic.style.display).toBe('flex');
    document.querySelector<HTMLButtonElement>('[aria-label="Show items hotbar"]')!.click();
    expect(magic.style.display).toBe('none');
    document.querySelector<HTMLButtonElement>('[aria-label="Show tools hotbar"]')!.click();
    expect(document.querySelector<HTMLElement>('[aria-label="Hotbar"]')!.dataset.hotbarPage).toBe('tools');
    hotbar.destroy();
  });

  it('turns Tools, Magic, Items from the desktop Tab key, which the toggle wears as its badge', () => {
    const hotbar = new Hotbar(document.body, createInitialState(7), { onEquipTool: vi.fn(), onEquipBareHands: vi.fn() });
    const magic = document.querySelector<HTMLElement>('[aria-label="Magic slots"]')!;
    const toggle = document.querySelector<HTMLElement>('[data-hotbar-page-toggle]')!;
    expect(toggle.dataset.keyHint).toBe('Tab');
    hotbar.togglePage();
    expect(magic.style.display).toBe('flex');
    expect(hotbar.showingMagic).toBe(true);
    expect(toggle.textContent).toBe('Magic 2/3');
    hotbar.togglePage();
    expect(magic.style.display).toBe('none');
    expect(toggle.textContent).toBe('Items 3/3');
    hotbar.togglePage();
    expect(toggle.textContent).toBe('Tools 1/3');
    hotbar.setSuppressed(true);
    hotbar.togglePage();
    expect(magic.style.display).toBe('none');
    hotbar.destroy();
  });

  it('drops the held tool off the bar and slides the rest up, without equipping it', () => {
    const state = createInitialState(7);
    addTool(state, 'axe-1', 'stone-axe');
    addTool(state, 'pick-1', 'stone-pick');
    const onEquipTool = vi.fn();
    const hotbar = new Hotbar(document.body, state, { onEquipTool, onEquipBareHands: vi.fn() });

    press(slots()[0]!);
    vi.advanceTimersByTime(600);
    release(slots()[0]!, 20, 60);

    expect(onEquipTool).not.toHaveBeenCalled();
    expect(slots()[0]!.getAttribute('aria-label')).toContain('Stone Pick');
    hotbar.destroy();
  });

  it('equips normally when the press is released before the hold completes', () => {
    const state = createInitialState(7);
    addTool(state, 'axe-1', 'stone-axe');
    const onEquipTool = vi.fn();
    const hotbar = new Hotbar(document.body, state, { onEquipTool, onEquipBareHands: vi.fn() });

    press(slots()[0]!);
    vi.advanceTimersByTime(200);
    release(slots()[0]!);

    expect(onEquipTool).toHaveBeenCalledWith('axe-1');
    hotbar.destroy();
  });

  it('picks up on hold without removing or using the entry when released in place', () => {
    const state = createInitialState(7);
    const onUseItem = vi.fn();
    const hotbar = new Hotbar(document.body, state, {
      onEquipTool: vi.fn(), onEquipBareHands: vi.fn(), onUseItem,
    });
    hotbar.assignItem('berry');
    press(slots()[0]!);
    vi.advanceTimersByTime(600);
    expect(hotbar.isItemAssigned('berry')).toBe(true);
    expect(document.body.textContent).toContain('Drag to rearrange');
    release(slots()[0]!);
    expect(hotbar.isItemAssigned('berry')).toBe(true);
    expect(onUseItem).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain('Drag to rearrange');
    hotbar.destroy();
  });

  it('reorders tools and items on their own pages and remembers both layouts', () => {
    const state = createInitialState(7);
    addTool(state, 'axe-1', 'stone-axe');
    addTool(state, 'pick-1', 'stone-pick');
    state.inventory.berry = 3; state.inventory['minor-health-potion'] = 1;
    const actions = { onEquipTool: vi.fn(), onEquipBareHands: vi.fn(), onUseItem: vi.fn() };
    const drag = (from: number, to: number): void => {
      pointer(slots()[from]!, 'pointerdown', from * 52 + 20, 120);
      vi.advanceTimersByTime(600);
      release(slots()[from]!, to * 52 + 20, 120);
    };
    const hotbar = new Hotbar(document.body, state, actions);
    drag(0, 1);
    expect(slots()[0]!.getAttribute('aria-label')).toContain('Stone Pick');
    hotbar.togglePage(); hotbar.togglePage();
    expect(slots().slice(0, 2).map((slot) => slot.dataset.hotbarItem)).toEqual(['minor-health-potion', 'berry']);
    drag(1, 0);
    expect(slots().slice(0, 2).map((slot) => slot.dataset.hotbarItem)).toEqual(['berry', 'minor-health-potion']);
    expect(actions.onEquipTool).not.toHaveBeenCalled();
    expect(actions.onUseItem).not.toHaveBeenCalled();
    hotbar.destroy();
    const restored = new Hotbar(document.body, state, actions);
    expect(slots()[0]!.getAttribute('aria-label')).toContain('Stone Pick');
    restored.togglePage(); restored.togglePage();
    expect(slots().slice(0, 2).map((slot) => slot.dataset.hotbarItem)).toEqual(['berry', 'minor-health-potion']);
    restored.destroy();
  });

  it('removes an item by dragging up without consuming its inventory', () => {
    const state = createInitialState(7);
    state.inventory.berry = 7;
    const onUseItem = vi.fn();
    const hotbar = new Hotbar(document.body, state, { onEquipTool: vi.fn(), onEquipBareHands: vi.fn(), onUseItem });
    hotbar.assignItem('berry');
    press(slots()[0]!);
    vi.advanceTimersByTime(600);
    pointer(window, 'pointermove', 20, 60);
    expect(document.body.textContent).toContain('Release to remove');
    release(slots()[0]!, 20, 60);
    expect(hotbar.isItemAssigned('berry')).toBe(false);
    expect(state.inventory.berry).toBe(7);
    expect(onUseItem).not.toHaveBeenCalled();
    // Still carried, but it stays off until it is added again.
    hotbar.refresh();
    expect(hotbar.isItemAssigned('berry')).toBe(false);
    hotbar.assignItem('berry');
    expect(hotbar.isItemAssigned('berry')).toBe(true);
    hotbar.destroy();
  });

  it('fills the Items page from the Bag, keeps items off Tools, and uses them by slot number', () => {
    const state = createInitialState(7);
    addTool(state, 'axe-1', 'stone-axe');
    state.inventory.berry = 2; state.inventory.stone = 40; state.inventory['minor-mana-potion'] = 1;
    const actions = { onEquipTool: vi.fn(), onEquipBareHands: vi.fn(), onUseItem: vi.fn(), onEmptyItemSlot: vi.fn() };
    const hotbar = new Hotbar(document.body, state, actions);
    expect(slots().map((slot) => slot.dataset.hotbarKind)).toEqual(['tool', 'empty', 'empty', 'empty', 'empty']);
    hotbar.togglePage();
    hotbar.select(0); // Magic has its own keys; 1-5 still reach the tools.
    expect(actions.onEquipTool).toHaveBeenCalledWith('axe-1');
    hotbar.togglePage();
    // Stone feeds some creatures, but only goes on the bar when asked.
    expect(slots().map((slot) => slot.dataset.hotbarItem)).toEqual(['berry', 'minor-mana-potion', undefined, undefined, undefined]);
    hotbar.select(1);
    expect(actions.onUseItem).toHaveBeenCalledWith('minor-mana-potion');
    hotbar.select(4);
    expect(actions.onEmptyItemSlot).toHaveBeenCalledOnce();
    expect(actions.onEquipBareHands).not.toHaveBeenCalled();
    hotbar.destroy();
  });

  it('holds a spent item in its slot, giving it up only when a new item needs the room', () => {
    const state = createInitialState(7);
    state.inventory['minor-health-potion'] = 1; state.inventory.berry = 2;
    const hotbar = new Hotbar(document.body, state, { onEquipTool: vi.fn(), onEquipBareHands: vi.fn() });
    hotbar.togglePage(); hotbar.togglePage();
    state.inventory['minor-health-potion'] = 0;
    hotbar.refresh();
    expect(slots()[0]!.getAttribute('aria-label')).toContain('Minor Health Potion ×0');
    expect(slots()[1]!.dataset.hotbarItem).toBe('berry');
    for (const id of ['taming-snare', 'minor-mana-potion', 'minor-stamina-potion', 'recall-flare'] as const) state.inventory[id] = 1;
    hotbar.refresh();
    expect(slots().map((slot) => slot.dataset.hotbarItem))
      .toEqual(['recall-flare', 'berry', 'taming-snare', 'minor-mana-potion', 'minor-stamina-potion']);
    hotbar.destroy();
  });

  it('moves items saved on the old shared bar to the Items page', () => {
    window.localStorage.setItem('elaris.hotbar-layout', JSON.stringify({ hidden: [], assigned: ['item:stone', 'pick-1'] }));
    const state = createInitialState(7);
    addTool(state, 'axe-1', 'stone-axe'); addTool(state, 'pick-1', 'stone-pick');
    const hotbar = new Hotbar(document.body, state, { onEquipTool: vi.fn(), onEquipBareHands: vi.fn() });
    expect(slots()[0]!.getAttribute('aria-label')).toContain('Stone Pick');
    hotbar.togglePage(); hotbar.togglePage();
    expect(slots()[0]!.dataset.hotbarItem).toBe('stone');
    hotbar.destroy();
  });

  it('cancels edits on pointer cancellation or an invalid drop and cleans up the preview', () => {
    const state = createInitialState(7);
    addTool(state, 'axe-1', 'stone-axe');
    const onEquipTool = vi.fn();
    const hotbar = new Hotbar(document.body, state, { onEquipTool, onEquipBareHands: vi.fn() });
    press(slots()[0]!);
    vi.advanceTimersByTime(600);
    pointer(window, 'pointercancel', 20, 60);
    expect(hotbar.isAssigned('axe-1')).toBe(true);
    expect(slots()[0]!.style.visibility).toBe('');
    expect(document.body.textContent).not.toContain('Drag to rearrange');
    press(slots()[0]!);
    vi.advanceTimersByTime(600);
    release(slots()[0]!, 400, 120);
    expect(hotbar.isAssigned('axe-1')).toBe(true);
    expect(onEquipTool).not.toHaveBeenCalled();
    // Early movement must cancel the hold rather than picking up later.
    press(slots()[0]!);
    pointer(window, 'pointermove', 80, 120);
    vi.advanceTimersByTime(600);
    release(slots()[0]!);
    expect(document.body.textContent).not.toContain('Drag to rearrange');
    expect(onEquipTool).not.toHaveBeenCalled();
    hotbar.destroy();
  });

  it('unequips a tool removed while it was in hand', () => {
    const state = createInitialState(7);
    addTool(state, 'axe-1', 'stone-axe');
    state.equippedToolId = 'axe-1';
    const onEquipBareHands = vi.fn(() => {
      state.equippedToolId = null;
    });
    const hotbar = new Hotbar(document.body, state, { onEquipTool: vi.fn(), onEquipBareHands });

    press(slots()[0]!);
    vi.advanceTimersByTime(600);
    release(slots()[0]!, 20, 60);

    expect(onEquipBareHands).toHaveBeenCalled();
    expect(slots()[0]!.getAttribute('aria-label')).toContain('empty');
    hotbar.destroy();
  });

  it('shows the arrow count above the bar only while the Bow is in hand', () => {
    const state = createInitialState(7);
    addTool(state, 'axe-1', 'stone-axe');
    addTool(state, 'bow-1', 'bow');
    state.inventory.arrow = 4;
    const hotbar = new Hotbar(document.body, state, { onEquipTool: vi.fn(), onEquipBareHands: vi.fn() });
    const quiver = document.querySelector<HTMLElement>('[data-quiver-count]')!;

    expect(quiver.style.display).toBe('none');

    state.equippedToolId = 'bow-1';
    hotbar.refresh();
    expect(quiver.style.display).toBe('flex');
    expect(quiver.textContent).toContain('4 arrows');

    state.inventory.arrow = 1;
    hotbar.refresh();
    expect(quiver.textContent).toContain('1 arrow');

    state.equippedToolId = 'axe-1';
    hotbar.refresh();
    expect(quiver.style.display).toBe('none');
    hotbar.destroy();
  });

  it('keeps a removal across a reload until the tool is assigned again', () => {
    const state = createInitialState(7);
    addTool(state, 'axe-1', 'stone-axe');
    addTool(state, 'pick-1', 'stone-pick');
    const first = new Hotbar(document.body, state, { onEquipTool: vi.fn(), onEquipBareHands: vi.fn() });
    press(slots()[0]!);
    vi.advanceTimersByTime(600);
    release(slots()[0]!, 20, 60);
    first.destroy();

    const second = new Hotbar(document.body, state, { onEquipTool: vi.fn(), onEquipBareHands: vi.fn() });
    expect(slots()[0]!.getAttribute('aria-label')).toContain('Stone Pick');
    expect(second.isAssigned('axe-1')).toBe(false);

    second.assign('axe-1');
    expect(second.isAssigned('axe-1')).toBe(true);
    expect(slots()[0]!.getAttribute('aria-label')).toContain('Stone Axe');
    second.destroy();
  });

  it('pulls an assigned tool onto the bar from beyond the five auto-filled slots', () => {
    const state = createInitialState(7);
    for (let index = 0; index < 6; index += 1) addTool(state, `axe-${index}`, 'stone-axe');
    addTool(state, 'pick-late', 'stone-pick');
    const hotbar = new Hotbar(document.body, state, { onEquipTool: vi.fn(), onEquipBareHands: vi.fn() });

    expect(hotbar.isAssigned('pick-late')).toBe(false);
    hotbar.assign('pick-late');

    expect(slots()[0]!.getAttribute('aria-label')).toContain('Stone Pick');
    expect(hotbar.isAssigned('pick-late')).toBe(true);
    hotbar.destroy();
  });

  it('survives assigning more tools than the bar holds', () => {
    const state = createInitialState(7);
    for (let index = 0; index < 7; index += 1) addTool(state, `axe-${index}`, 'stone-axe');
    const hotbar = new Hotbar(document.body, state, { onEquipTool: vi.fn(), onEquipBareHands: vi.fn() });

    for (let index = 0; index < 7; index += 1) hotbar.assign(`axe-${index}`);

    // Newest first, so the seventh assignment pushed the first two off the bar.
    expect(hotbar.isAssigned('axe-6')).toBe(true);
    expect(hotbar.isAssigned('axe-0')).toBe(false);
    expect(slots().filter((slot) => !slot.getAttribute('aria-label')?.includes('empty'))).toHaveLength(5);
    hotbar.destroy();
  });
});
