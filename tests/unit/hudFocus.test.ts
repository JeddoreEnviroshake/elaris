import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installHudFocusGuard } from '../../src/ui/hudFocus';

let dispose: () => void;
beforeEach(() => { dispose = installHudFocusGuard(); });
afterEach(() => { dispose(); document.body.replaceChildren(); });

describe('HUD focus guard', () => {
  it('never leaves a HUD button focused, and its click still works', () => {
    const button = document.createElement('button');
    const onClick = vi.fn();
    button.addEventListener('click', onClick);
    document.body.append(button);
    button.focus(); button.click();
    expect(document.activeElement).toBe(document.body);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it.each(['dialog', 'menu', 'main'])('leaves focus alone inside a %s', role => {
    const panel = document.createElement('div');
    panel.setAttribute('role', role);
    const button = document.createElement('button');
    panel.append(button); document.body.append(panel);
    button.focus();
    expect(document.activeElement).toBe(button);
  });

  it('leaves text fields alone', () => {
    const field = document.createElement('input');
    document.body.append(field);
    field.focus();
    expect(document.activeElement).toBe(field);
  });
});
