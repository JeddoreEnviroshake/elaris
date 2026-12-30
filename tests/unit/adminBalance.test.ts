import { describe, expect, it } from 'vitest';
import type { GlobalBalanceService } from '../../src/platform/globalBalance';
import { TOOL_DEFINITIONS } from '../../src/config/balance';
import { baseStrikeDamage } from '../../src/simulation/strike';
import { AdminPanel } from '../../src/ui/adminPanel';
import { filterAdminFields } from '../../src/ui/adminSearch';
import { createOrdinaryState } from './helpers/ordinaryWorld';

function openBalance() {
  document.body.replaceChildren();
  const state = createOrdinaryState(21);
  const published: unknown[] = [];
  const service = {
    configured: true, revision: 7, source: 'firebase', detail: 'Firebase revision 7', signedInEmail: 'admin@example.test',
    waitForAuth: async () => {}, signOut: async () => {}, signIn: async () => {},
    load: async () => { throw new Error('not used'); },
    publish: async (values: unknown) => { published.push(structuredClone(values)); return 8; },
  } as unknown as GlobalBalanceService;
  const panel = new AdminPanel(document.body, state, () => {}, service);
  panel.toggle();
  const dialog = document.querySelector<HTMLElement>('[role=dialog]')!;
  const button = (name: string | RegExp): HTMLButtonElement => {
    const found = [...dialog.querySelectorAll('button')].find(element => {
      const label = element.getAttribute('aria-label') ?? element.textContent ?? '';
      return typeof name === 'string' ? label === name : name.test(label);
    });
    if (!found) throw new Error(`no button ${name}`);
    return found;
  };
  const field = (label: string, within: ParentNode = dialog): HTMLElement =>
    [...within.querySelectorAll<HTMLElement>('[data-admin-field]')].find(element => element.dataset.adminField === label)!;
  const type = (input: HTMLInputElement, value: string) => { input.value = value; input.dispatchEvent(new Event('input')); };
  const shown = (element: Element) => !element.closest('.elaris-admin-filtered') && !element.closest('[style*="display: none"]');
  return { state, panel, dialog, button, field, type, shown, published };
}

// jsdom builds the whole Balance tab in about a second, and these re-render it several times.
describe('Admin Balance tab', { timeout: 60_000 }, () => {
  it('shows one category at a time and keeps every spell setting under Spells & magic', () => {
    const { dialog, button, shown } = openBalance();
    button('Balance').click();
    const section = (id: string) => dialog.querySelector(`[data-balance-category="${id}"]`)!;
    expect(shown(section('stats'))).toBe(true);
    expect(shown(section('spells'))).toBe(false);
    button('Spells & magic').click();
    expect(shown(section('spells'))).toBe(true);
    const headings = [...section('spells').querySelectorAll('[data-admin-heading]')].map(heading => heading.textContent);
    expect(headings).toEqual(['Bolt', 'Spells', 'Spell levels', 'Runes']);
  });

  it('marks a change old → new, filters to changes, resets one, and reviews before publishing', async () => {
    const { state, dialog, button, field, type, shown, published } = openBalance();
    button('Balance').click();
    button('Spells & magic').click();
    const bolt = dialog.querySelector<HTMLDetailsElement>('[data-admin-card="Bolt"]')!;
    const mp = field('MP per shot', bolt);
    const before = state.gameBalance.lightning.manaCost;
    type(mp.querySelector('input')!, String(before + 3));
    expect(mp.hasAttribute('data-admin-changed')).toBe(true);
    expect(mp.querySelector('.elaris-admin-change')!.textContent).toContain(`${before} → ${before + 3}`);
    // A scaled value shows in the units it is edited in.
    const weight = field('Weight Limit');
    type(weight.querySelector('input')!, '150');
    expect(weight.querySelector('.elaris-admin-change span')!.textContent).toBe('100 → 150');
    expect(button(/^Review & Publish/).textContent).toBe('Review & Publish (2)');

    button(/^Changed only/).click();
    expect(shown(mp)).toBe(true);
    expect(shown(weight)).toBe(true);
    expect(shown(field('Range (pixels)', bolt))).toBe(false);
    expect(shown(dialog.querySelector('[data-balance-category="camera"]')!)).toBe(false);

    // Its own reset puts one value back and leaves the other.
    [...weight.querySelectorAll('button')].find(element => element.textContent === 'Reset')!.click();
    expect(button(/^Review & Publish/).textContent).toBe('Review & Publish (1)');

    button(/^Review & Publish/).click();
    const rows = [...dialog.querySelectorAll('.elaris-admin-review-row')];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.textContent).toContain('Bolt');
    expect(rows[0]!.textContent).toContain('MP per shot');
    expect(rows[0]!.textContent).toContain(`${before} → ${before + 3}`);
    expect(state.gameBalance.lightning.manaCost).toBe(before);
    button('Publish 1 change').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(published).toHaveLength(1);
    expect(state.gameBalance.lightning.manaCost).toBe(before + 3);
    expect(button(/^Review & Publish/).disabled).toBe(true);
  });

  it('searches every category at once', () => {
    const { dialog, button, shown, field } = openBalance();
    button('Balance').click();
    const search = dialog.querySelector<HTMLInputElement>('input[type=search]')!;
    search.value = 'fireball cooldown';
    search.dispatchEvent(new Event('input'));
    const fireball = dialog.querySelector<HTMLDetailsElement>('[data-admin-card="Fireball"]')!;
    expect(shown(fireball)).toBe(true);
    expect(shown(field('Cooldown (ticks)', fireball))).toBe(true);
    expect(shown(dialog.querySelector('[data-balance-category="stats"]')!)).toBe(false);
  });

  it('edits the base damage of every tool, and each bow separately', async () => {
    const { state, dialog, button, field, type, published } = openBalance();
    button('Balance').click();
    button('Tools & combat').click();
    for (const tool of TOOL_DEFINITIONS) {
      const card = dialog.querySelector<HTMLElement>(`[data-admin-card="${tool.displayName}"]`)!;
      const label = tool.kind === 'bow' ? 'Base shot damage' : 'Base damage';
      expect(field(label, card), tool.displayName).toBeTruthy();
    }

    const sword = dialog.querySelector<HTMLElement>('[data-admin-card="Iron Sword"]')!;
    const hollow = field('Hollow (combat)', sword);
    const base = field('Base damage', hollow);
    const input = base.querySelector('input')!;
    expect(input.value).toBe('24');
    type(input, '40');
    expect(base.querySelector('.elaris-admin-change span')!.textContent).toBe('24 → 40');
    // Zero is not a base: the checkbox is what switches a target off.
    type(input, '0');
    input.dispatchEvent(new Event('change'));
    expect(input.value).toBe('1');
    type(input, '40');

    // Switching on a target the tool could not hit gives it a base to edit.
    const metal = field('Metal → iron ore', sword);
    const metalBase = field('Base damage', metal).querySelector('input')!;
    expect(metalBase.disabled).toBe(true);
    metal.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    expect(metalBase.disabled).toBe(false);
    expect(Number(metalBase.value)).toBeGreaterThan(0);
    type(metalBase, '7');

    // Each bow is its own value.
    const shot = (card: string) => field('Base shot damage', dialog.querySelector(`[data-admin-card="${card}"]`)!).querySelector('input')!;
    type(shot('Ancient Bow'), '33');
    expect(shot('Bow').value).toBe('18');

    button(/^Review & Publish/).click();
    button(/^Publish \d+ changes?$/).click();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(published).toHaveLength(1);
    expect(state.gameBalance.tools['iron-sword'].damageByTarget).toMatchObject({ raider: 40, metal: 7 });
    expect(state.gameBalance.tools['ancient-bow'].shotDamage).toBe(33);
    expect(state.gameBalance.tools.bow.shotDamage).toBe(18);
    state.tools.push({ ...structuredClone(state.tools[0] ?? {}), instanceId: 'test-sword', definitionId: 'iron-sword', durability: 100, maxDurability: 100, powerRank: 0 } as typeof state.tools[number]);
    state.equippedToolId = 'test-sword';
    expect(baseStrikeDamage(state, 'raider')).toBe(40);
  });

  it('Character marks staged edits, and a preset is never shown as a staged change', () => {
    const { state, dialog, button, field, type } = openBalance();
    button('Character').click();
    const coins = field('Coins');
    type(coins.querySelector('input')!, '4321');
    expect(coins.hasAttribute('data-admin-changed')).toBe(true);
    state.player.hp = 1;
    button(/^Refill HP, SP, MP/).click();
    expect(state.player.hp).toBe(state.player.maxHp);
    expect(field('HP').hasAttribute('data-admin-changed')).toBe(false);
    expect(field('Coins').hasAttribute('data-admin-changed')).toBe(true);
    button(/^Learn all spells/).click();
    expect(field('Fireball').hasAttribute('data-admin-changed')).toBe(false);
    button('Push Character').click();
    expect(state.coins).toBe(4321);
    expect(state.unlockedMagic).toContain('fireball');
    expect(dialog.querySelectorAll('[data-admin-changed]')).toHaveLength(0);
  });
});

describe('Admin keep filter', () => {
  it('shows only fields that pass, and hides help text', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <div data-admin-heading>Spells</div><div id="help">Times are ticks</div>
      <details data-admin-card="Fireball"><summary>Fireball</summary><div data-body>
        <div data-admin-field="Cooldown" id="a" data-admin-changed></div><div data-admin-field="Range" id="b"></div>
      </div></details>`;
    const hidden = (selector: string) => !!root.querySelector(selector)!.closest('.elaris-admin-filtered');
    expect(filterAdminFields(root, '', () => false, field => field.hasAttribute('data-admin-changed'))).toBe(1);
    expect(hidden('#a')).toBe(false);
    expect(hidden('#b')).toBe(true);
    expect(hidden('#help')).toBe(true);
    expect(filterAdminFields(root, 'range', () => false, field => field.hasAttribute('data-admin-changed'))).toBe(0);
  });
});
