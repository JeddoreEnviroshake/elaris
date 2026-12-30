// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MouseLook, MOUSE_LOOK_SCALE, mouseCursorFreed, type MouseButtonIntent } from '../../src/three/mouseLook';
import { firstPersonView } from '../../src/three/firstPersonView';

describe('MouseLook', () => {
  let canvas: HTMLCanvasElement;
  let locked: Element | null;
  let intents: MouseButtonIntent[];
  let captures: boolean[];
  let allowed: boolean;
  let look: MouseLook;

  const setLock = (element: Element | null): void => {
    locked = element;
    document.dispatchEvent(new Event('pointerlockchange'));
  };
  const mouse = (type: string, button: number, target: EventTarget = canvas): void => {
    target.dispatchEvent(new MouseEvent(type, { button, bubbles: true, cancelable: true }));
  };
  const pointerDown = (pointerType: string, button = 0): Event => {
    const event = new MouseEvent('pointerdown', { button, bubbles: true, cancelable: true });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    canvas.dispatchEvent(event);
    return event;
  };

  beforeEach(() => {
    canvas = document.createElement('canvas');
    document.body.append(canvas);
    locked = null;
    firstPersonView.active = true;
    intents = [];
    captures = [];
    allowed = true;
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => locked });
    document.exitPointerLock = vi.fn(() => setLock(null));
    canvas.requestPointerLock = vi.fn(() => { setLock(canvas); return Promise.resolve(); }) as unknown as typeof canvas.requestPointerLock;
    look = new MouseLook(canvas, {
      canCapture: () => allowed,
      onButton: intent => intents.push(intent),
      onCaptureChange: captured => captures.push(captured),
    });
  });

  afterEach(() => {
    look.dispose();
    canvas.remove();
    firstPersonView.active = false;
  });

  it('captures on a left mouse click in first person, never on touch', () => {
    expect(firstPersonView.active).toBe(true);
    pointerDown('touch');
    expect(canvas.requestPointerLock).not.toHaveBeenCalled();
    pointerDown('mouse', 2);
    expect(canvas.requestPointerLock).not.toHaveBeenCalled();
    pointerDown('mouse', 0);
    expect(look.captured).toBe(true);
    expect(captures).toEqual([true]);
  });

  it('does not capture while a panel needs the cursor', () => {
    allowed = false;
    pointerDown('mouse', 0);
    expect(canvas.requestPointerLock).not.toHaveBeenCalled();
  });

  it('maps buttons only while captured, and swallows the look pad', () => {
    mouse('mousedown', 0);
    expect(intents).toEqual([]);
    setLock(canvas);
    const reachedWindow = vi.fn();
    window.addEventListener('pointerdown', reachedWindow);
    expect(pointerDown('mouse', 0).defaultPrevented).toBe(true);
    window.removeEventListener('pointerdown', reachedWindow);
    expect(reachedWindow).not.toHaveBeenCalled();
    mouse('mousedown', 0);
    mouse('mousedown', 2);
    mouse('mousedown', 1);
    mouse('mouseup', 2, document);
    mouse('mouseup', 0, document);
    expect(intents).toEqual(['primary-down', 'secondary-down', 'middle-down', 'secondary-up', 'primary-up']);
  });

  it('lets go of held buttons when the capture ends', () => {
    setLock(canvas);
    mouse('mousedown', 0);
    mouse('mousedown', 2);
    look.release();
    expect(intents).toEqual(['primary-down', 'secondary-down', 'primary-up', 'secondary-up']);
    expect(captures).toEqual([true, false]);
  });

  it('turns the view by mouse movement, ignoring one-event spikes', () => {
    setLock(canvas);
    const turn = vi.spyOn(firstPersonView.look, 'turn');
    const move = (movementX: number, movementY: number): void => {
      const event = new MouseEvent('mousemove');
      Object.defineProperties(event, { movementX: { value: movementX }, movementY: { value: movementY } });
      document.dispatchEvent(event);
    };
    move(10, -4);
    move(900, 0);
    expect(turn).toHaveBeenCalledTimes(1);
    expect(turn).toHaveBeenCalledWith(10, -4, firstPersonView.sensitivity * MOUSE_LOOK_SCALE);
    turn.mockRestore();
  });

  it('frees the cursor while Alt is held and takes the mouse back on release', () => {
    const key = (type: string, init: KeyboardEventInit = {}): KeyboardEvent => {
      const event = new KeyboardEvent(type, { key: 'Alt', cancelable: true, ...init });
      window.dispatchEvent(event);
      return event;
    };
    setLock(canvas);
    expect(key('keydown').defaultPrevented).toBe(true);
    expect(look.captured).toBe(false);
    expect(mouseCursorFreed()).toBe(true);
    // Clicking the world mid-hold must not grab the mouse away from the HUD.
    pointerDown('mouse', 0);
    expect(canvas.requestPointerLock).not.toHaveBeenCalled();
    key('keydown', { repeat: true });
    key('keyup');
    expect(look.captured).toBe(true);
    expect(mouseCursorFreed()).toBe(false);
  });

  it('never re-locks after Alt+Tab, or when Alt began with the cursor already free', () => {
    const key = (type: string): void => { window.dispatchEvent(new KeyboardEvent(type, { key: 'Alt', cancelable: true })); };
    key('keydown');
    key('keyup');
    expect(canvas.requestPointerLock).not.toHaveBeenCalled();
    setLock(canvas);
    key('keydown');
    window.dispatchEvent(new Event('blur'));
    key('keyup');
    expect(canvas.requestPointerLock).not.toHaveBeenCalled();
    expect(look.captured).toBe(false);
  });
});
