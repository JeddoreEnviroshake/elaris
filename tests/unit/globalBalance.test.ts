import { describe, expect, it } from 'vitest';
import { createDefaultGameBalance } from '../../src/config/balance';
import { fillMissingBalanceFields } from '../../src/platform/globalBalance';
import { validateGameBalance } from '../../src/simulation/admin';

type StoredDocument = Record<string, unknown>;

/** A stored document is untyped JSON, so every step down it is checked. */
function at(record: StoredDocument, ...path: string[]): StoredDocument {
  let node = record;
  for (const key of path) {
    const value = node[key];
    if (value === null || typeof value !== 'object') throw new Error(`No record at ${path.join('.')}`);
    node = value as StoredDocument;
  }
  return node;
}

function storedDefaults(): StoredDocument {
  return structuredClone(createDefaultGameBalance()) as unknown as StoredDocument;
}

/**
 * Every case here is a document published by an older build. Rejecting one
 * strands every client on the bundled defaults *and* pins the publish revision
 * at 0, so the stale document can never be corrected — the merge has to fill
 * rather than fail.
 */
describe('fillMissingBalanceFields', () => {
  it('updates legacy Drifter defaults while honoring timing published by the current client', () => {
    const old = createDefaultGameBalance();
    old.raiders.drifter.windupTicks = 30;
    old.raiders.drifter.openTicks = 45;
    expect(fillMissingBalanceFields(old).raiders.drifter).toMatchObject({ windupTicks: 45, openTicks: 75 });
    const republished = { ...old, contentVersion: 107 };
    expect(fillMissingBalanceFields(republished).raiders.drifter).toMatchObject({ windupTicks: 30, openTicks: 45 });
  });

  it('warns before every attack in a document that predates it, inside any cadence it shortened', () => {
    const stored = storedDefaults();
    for (const id of Object.keys(at(stored, 'creatures'))) delete at(stored, 'creatures', id)['windupTicks'];
    delete at(stored, 'raiders', 'breaker')['windupTicks'];
    at(stored, 'creatures', 'snarlfox')['attackIntervalTicks'] = 20;
    at(stored, 'raiders', 'breaker')['attackCooldownTicks'] = 30;
    at(stored, 'raiders', 'poacher')['windupTicks'] = 0;
    const merged = fillMissingBalanceFields(stored);
    expect(validateGameBalance(merged)).toBeNull();
    expect(merged.creatures.snarlfox.windupTicks).toBe(19);
    expect(merged.raiders.breaker.windupTicks).toBe(29);
    expect(merged.raiders.poacher.windupTicks).toBe(0);
    expect(merged.creatures.tuftle.windupTicks).toBe(createDefaultGameBalance().creatures.tuftle.windupTicks);
  });

  it('fills strike targets a document published before the combat overhaul lacks', () => {
    const defaults = createDefaultGameBalance();
    const stored = storedDefaults();
    for (const id of Object.keys(at(stored, 'tools'))) {
      for (const field of ['damageByTarget', 'wearMultiplierByTarget']) {
        const targets = at(stored, 'tools', id, field);
        delete targets['raider'];
        delete targets['structure'];
      }
    }

    const merged = fillMissingBalanceFields(stored);

    expect(validateGameBalance(merged)).toBeNull();
    expect(merged.tools['wooden-axe'].damageByTarget.raider)
      .toBe(defaults.tools['wooden-axe'].damageByTarget.raider);
    expect(merged.tools['wooden-axe'].wearMultiplierByTarget.structure)
      .toBe(defaults.tools['wooden-axe'].wearMultiplierByTarget.structure);
  });

  it('fills a whole section, entry, and nested record that predate the document', () => {
    const defaults = createDefaultGameBalance();
    const stored = storedDefaults();
    delete stored['structures'];
    delete at(stored, 'creatures')['tuftle'];
    delete at(stored, 'bagWeight', 'itemHundredths')['wood'];
    delete at(stored, 'objects', 'tree')['hardness'];

    const merged = fillMissingBalanceFields(stored);

    expect(validateGameBalance(merged)).toBeNull();
    expect(merged.structures).toEqual(defaults.structures);
    expect(merged.creatures['tuftle']).toEqual(defaults.creatures['tuftle']);
    expect(merged.bagWeight.itemHundredths.wood).toBe(defaults.bagWeight.itemHundredths.wood);
    expect(merged.objects.tree.hardness).toBe(defaults.objects.tree.hardness);
  });

  it('keeps published values and drops fields the balance shape no longer has', () => {
    const stored = storedDefaults();
    at(stored, 'characterDefaults')['walkSpeed'] = 999;
    at(stored, 'bagWeight', 'itemHundredths')['arrows'] = 25;
    stored['retiredSection'] = { anything: 1 };

    const merged = fillMissingBalanceFields(stored);
    const loose = merged as unknown as StoredDocument;

    expect(merged.characterDefaults.walkSpeed).toBe(999);
    expect(loose['retiredSection']).toBeUndefined();
    expect(at(loose, 'bagWeight', 'itemHundredths')['arrows']).toBeUndefined();
  });

  it('fills the camera angle for a document published before it was global', () => {
    const stored = storedDefaults();
    delete stored['camera'];

    const merged = fillMissingBalanceFields(stored);

    expect(validateGameBalance(merged)).toBeNull();
    expect(merged.camera).toEqual({ yawTenths: 200, pitchTenths: 474 });
  });

  it('rejects a camera angle outside the editable range or off a whole tenth', () => {
    const balance = createDefaultGameBalance();
    balance.camera.yawTenths = 3_600;
    expect(validateGameBalance(balance)).toMatch(/Side angle/);

    balance.camera = { yawTenths: 200, pitchTenths: 47.4 };
    expect(validateGameBalance(balance)).toMatch(/Overhead angle/);
  });

  it('falls back to the full defaults when the stored document is not a record', () => {
    expect(fillMissingBalanceFields(null)).toEqual(createDefaultGameBalance());
    expect(validateGameBalance(fillMissingBalanceFields('nonsense'))).toBeNull();
  });
});


it('adds lightning defaults to published documents and retains per-target edits on reload', () => {
  const old = storedDefaults(); delete old['lightning'];
  const merged = fillMissingBalanceFields(old);
  expect(validateGameBalance(merged)).toBeNull();
  expect(merged.lightning.damageByTarget.structure).toBe(1);
  merged.lightning.manaCost = 5; merged.lightning.damageByTarget.metal = 8;
  expect(fillMissingBalanceFields(merged).lightning).toEqual(merged.lightning);
});


it('fills target multipliers in old published values and retains fractional edits', () => {
  const stored = storedDefaults();
  for (const loadout of [at(stored, 'hands'), at(stored, 'lightning'), ...Object.values(at(stored, 'tools'))]) {
    delete (loadout as StoredDocument)['damageMultiplierBpsByTarget'];
  }
  const merged = fillMissingBalanceFields(stored);
  expect(merged.lightning.damageMultiplierBpsByTarget.tree).toBe(10_000);
  merged.lightning.damageMultiplierBpsByTarget.tree = 2_500;
  expect(validateGameBalance(merged)).toBeNull();
  expect(fillMissingBalanceFields(merged).lightning.damageMultiplierBpsByTarget.tree).toBe(2_500);
  merged.lightning.damageMultiplierBpsByTarget.tree = -1;
  expect(validateGameBalance(merged)).toContain('multiplier');
});

it('hands the old shared bow damage and multipliers to every bow, then keeps them separate', () => {
  const stored = storedDefaults();
  const bows = ['bow', 'reinforced-bow', 'masterwork-bow', 'ancient-bow'] as const;
  for (const id of bows) delete at(stored, 'tools', id)['shotDamage'];
  at(stored, 'defense')['playerShotDamage'] = 25;
  at(stored, 'tools', 'bow', 'damageMultiplierBpsByTarget')['raider'] = 15_000;
  const merged = fillMissingBalanceFields(stored);
  expect(validateGameBalance(merged)).toBeNull();
  for (const id of bows) {
    expect(merged.tools[id].shotDamage).toBe(25);
    expect(merged.tools[id].damageMultiplierBpsByTarget.raider).toBe(15_000);
  }
  merged.tools['ancient-bow'].shotDamage = 60;
  const republished = fillMissingBalanceFields(structuredClone(merged));
  expect(republished.tools['ancient-bow'].shotDamage).toBe(60);
  expect(republished.tools.bow.shotDamage).toBe(25);
  merged.tools['ancient-bow'].shotDamage = 2.5;
  expect(validateGameBalance(merged)).toContain('Ancient Bow shot damage');
});
