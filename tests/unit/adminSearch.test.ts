import { describe, expect, it } from 'vitest';
import { GIVE_ENTRIES, searchGiveEntries } from '../../src/ui/adminGivePanel';
import { filterAdminFields } from '../../src/ui/adminSearch';

describe('Admin search', () => {
  it('lists every entry once and ranks names ahead of keywords', () => {
    expect(new Set(GIVE_ENTRIES.map(entry => entry.key)).size).toBe(GIVE_ENTRIES.length);
    expect(searchGiveEntries('wood')[0]!.label).toBe('Wood');
    expect(searchGiveEntries('fireball').map(entry => entry.key).slice(0, 2)).toEqual(['spell:fireball', 'spell-level:fireball']);
    expect(searchGiveEntries('AXE iron').map(entry => entry.key)).toEqual(expect.arrayContaining(['tool:iron-axe', 'blueprint:iron-axe']));
    expect(searchGiveEntries('zzzz')).toEqual([]);
    expect(searchGiveEntries('  ')).toHaveLength(GIVE_ENTRIES.length);
  });

  it('keeps matching fields with their card and heading, and restores the rest', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <div data-admin-heading>Spells</div><div id="help">Times are ticks</div>
      <details data-admin-card="Fireball"><summary>Fireball · 1s</summary><div data-body>
        <label data-admin-field="Cooldown" id="fire-cooldown"></label><label data-admin-field="Range" id="fire-range"></label>
      </div></details>
      <details data-admin-card="Shield"><summary>Shield · 5s</summary><div data-body>
        <label data-admin-field="Cooldown" id="shield-cooldown"></label>
      </div></details>
      <div data-admin-heading id="bag">Bag weight</div><div><label data-admin-field="Wood Weight" id="wood"></label></div>`;
    const visible = (selector: string) => !root.querySelector(selector)!.closest('.elaris-admin-filtered');
    const [fireball, shield] = root.querySelectorAll('details');
    const wasOpen = (card: HTMLDetailsElement) => card.dataset.adminCard === 'Shield';

    expect(filterAdminFields(root, 'cooldown fireball', wasOpen)).toBe(1);
    expect(visible('#fire-cooldown')).toBe(true);
    expect(visible('#fire-range')).toBe(false);
    expect(visible('#shield-cooldown')).toBe(false);
    expect(visible('#bag')).toBe(false);
    expect(visible('#help')).toBe(false);
    expect(fireball!.open).toBe(true);

    expect(filterAdminFields(root, 'spells', wasOpen)).toBe(3);
    expect(visible('#help')).toBe(true);
    expect(filterAdminFields(root, 'wood', wasOpen)).toBe(1);
    expect(visible('#bag')).toBe(true);

    filterAdminFields(root, '', wasOpen);
    expect(root.querySelectorAll('.elaris-admin-filtered')).toHaveLength(0);
    expect(fireball!.open).toBe(false);
    expect(shield!.open).toBe(true);
  });
});
