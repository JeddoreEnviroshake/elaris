import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { EQUIPMENT, EQUIPMENT_SLOTS, equipmentDefinition } from '../../src/content/equipment';
import { INVENTORY_SLOTS } from '../../src/config/balance';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { createInitialState, type GameState, type BuildingState } from '../../src/simulation/state';
import { enterWorldArea } from '../../src/simulation/areas';
import { grantEquipment, equipEquipment, unequipEquipment, equipmentBonuses, dropEquipment, nearestEquipmentDrop, recoverEquipmentDrop, spareEquipment } from '../../src/simulation/equipment';
import { attackPower, defensePower, gatheringPowerBonus, manaRegenerationHundredths, movementSpeed, sprintStaminaPerSecond, tamingChanceBonusBps } from '../../src/simulation/characterProgression';
import { usedInventorySlots, depositEquipmentInFieldCache, withdrawEquipmentFromFieldCache, removeBuilding, damageStructure } from '../../src/simulation/gameplayCommands';
import { effectiveBagCapacityHundredths } from '../../src/simulation/bagWeight';
import { liveAreaSites, siteContainerLoot, beginSiteSearch, advanceSiteSearch, type SiteDefinition } from '../../src/simulation/sites';
import { beginPlayerDefeat } from '../../src/simulation/survivalCycle';
import { recoverDeathCache } from '../../src/simulation/deathCache';
import { usedStorageBoxSlots } from '../../src/simulation/storageBox';
import { createPlayerRig } from '../../src/three/characterRigs';
import { FirstPersonHands, firstPersonHandsFrame } from '../../src/three/firstPersonHands';

function give(state: GameState, id: string, wear = true): string {
  expect(grantEquipment(state, id, state.player.x, state.player.y)).toBe(true);
  const instanceId = state.equipment.at(-1)!.instanceId;
  if (wear) expect(equipEquipment(state, instanceId).ok).toBe(true);
  return instanceId;
}
function fillBag(state: GameState): void {
  while (usedInventorySlots(state) < INVENTORY_SLOTS) state.equipment.push({ instanceId: `fill-${state.nextEntityId++}`, definitionId: 'salvager-gloves' });
}
function portable(state: GameState, version = SAVE_SCHEMA_VERSION) {
  return { meta: { saveVersion: version, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state };
}
function atSite(): { state: GameState; site: SiteDefinition } {
  const state = createInitialState(2024); enterWorldArea(state, 1, 0);
  return { state, site: liveAreaSites(state)[0]! };
}
function finishSearch(state: GameState) {
  state.tick = state.activeSearch!.completesAtTick;
  return advanceSiteSearch(state);
}

describe('wearable equipment and permanent progression', () => {
  it('offers six slots with three distinct choices each and leaves new characters unmodified', () => {
    // Three more are temple relics, found only in the temples' secret rooms.
    // Six more are crafted cloth (equipmentCrafting.test.ts), made rather than found.
    const findable = EQUIPMENT.filter(item => !item.templeRelic && !item.crafted);
    expect(findable).toHaveLength(18); expect(new Set(EQUIPMENT.map(item => item.id)).size).toBe(27);
    expect(EQUIPMENT.filter(item => item.templeRelic).map(item => item.id)).toEqual(['deepstone-greaves', 'slagforged-gauntlets', 'choirsilk-hood']);
    for (const slot of EQUIPMENT_SLOTS) expect(findable.filter(item => item.slot === slot)).toHaveLength(3);
    const state = createInitialState(731); expect(state.equipment).toEqual([]); expect(state.equippedEquipment).toEqual({});
    expect(equipmentBonuses(state).armour).toBe(0);
  });
  it('swaps one slot atomically, frees worn bag space, and never heals by dressing and undressing', () => {
    const state = createInitialState(731), base = state.player.maxHp, attributes = { ...state.player.attributes };
    const plate = give(state, 'raider-breastplate', false), robe = give(state, 'arcanist-robes', false);
    const bag = usedInventorySlots(state); state.player.hp = 20;
    expect(equipEquipment(state, plate).ok).toBe(true);
    expect(state.player.maxHp).toBe(base + 15); expect(state.player.hp).toBe(20);
    expect(usedInventorySlots(state)).toBe(bag - 1);
    expect(equipEquipment(state, robe).ok).toBe(true);
    expect(state.equippedEquipment.chest).toBe(robe); expect(spareEquipment(state).some(item => item.instanceId === plate)).toBe(true);
    expect(state.player.maxHp).toBe(base); expect(state.player.hp).toBe(20);
    expect(unequipEquipment(state, 'chest').ok).toBe(true); expect(state.player.attributes).toEqual(attributes);
    expect(usedInventorySlots(state)).toBe(bag);
  });
  it('keeps a full-bag swap possible and refuses removing a worn item without room', () => {
    const state = createInitialState(731); const plate = give(state, 'raider-breastplate'); const robe = give(state, 'arcanist-robes', false); fillBag(state);
    expect(unequipEquipment(state, 'chest').ok).toBe(false); expect(state.equippedEquipment.chest).toBe(plate);
    expect(equipEquipment(state, robe).ok).toBe(true); expect(usedInventorySlots(state)).toBe(INVENTORY_SLOTS);
  });
  it('clamps maximum vitals on removal and prevents stat overflow', () => {
    const state = createInitialState(731); const base = state.player.maxMana; give(state, 'arcanist-robes');
    state.player.mana = state.player.maxMana; expect(unequipEquipment(state, 'chest').ok).toBe(true); expect(state.player.mana).toBe(base);
    const id = give(state, 'raider-breastplate', false); state.player.maxHp = Number.MAX_SAFE_INTEGER;
    expect(equipEquipment(state, id).ok).toBe(false); expect(state.equippedEquipment.chest).toBeUndefined();
  });
  it('applies protection, movement tradeoffs and style-specific damage without altering attributes', () => {
    const state = createInitialState(731), speed = movementSpeed(state), attack = attackPower(state);
    give(state, 'raider-breastplate'); expect(defensePower(state)).toBe(5); expect(movementSpeed(state)).toBeCloseTo(speed * .95);
    give(state, 'iron-gauntlets'); expect(attackPower(state)).toBe(attack + 3); expect(attackPower(state, 'ranged')).toBe(attack);
    give(state, 'spellwoven-wraps'); expect(attackPower(state)).toBe(attack); expect(attackPower(state, 'magic')).toBe(attack + 3);
    expect(state.player.attributes.magic).toBe(0);
  });
  it('supports gathering, carry weight, sprint economy, taming and regeneration', () => {
    const state = createInitialState(731), carry = effectiveBagCapacityHundredths(state), cost = sprintStaminaPerSecond(state), regen = manaRegenerationHundredths(state);
    give(state, 'salvager-gloves'); expect(gatheringPowerBonus(state)).toBe(3); expect(effectiveBagCapacityHundredths(state)).toBe(carry + 500);
    give(state, 'scout-boots'); expect(sprintStaminaPerSecond(state)).toBe(Math.max(1, Math.ceil(cost * .8)));
    give(state, 'beastkeeper-hood'); expect(tamingChanceBonusBps(state)).toBe(500);
    give(state, 'arcanist-robes'); expect(manaRegenerationHundredths(state)).toBe(regen + 25);
  });
});

describe('equipment searches, storage and recovery', () => {
  it('guarantees strongbox gear, sometimes supplies crate gear, and makes every piece findable', () => {
    const { state, site } = atSite(), strongbox = site.containers.length - 1;
    const found = new Set<string>(); let crates = 0;
    for (let restock = 0; restock < 1500; restock++) {
      const loot = siteContainerLoot(state.seed, site.id, strongbox, restock, 2, false);
      expect(loot.equipmentId).not.toBeNull(); found.add(loot.equipmentId!);
      if (siteContainerLoot(state.seed, site.id, 0, restock, 2, false).equipmentId) crates++;
    }
    expect(found.size).toBe(18); expect(crates / 1500).toBeGreaterThan(.20); expect(crates / 1500).toBeLessThan(.30);
  });
  it('keeps finds stable on reload, grants once after search, and spills intact when the bag is full', () => {
    const { state, site } = atSite(), box = site.containers.at(-1)!; state.player.x = box.x; state.player.y = box.y;
    fillBag(state); expect(beginSiteSearch(state, site.id, box.index).ok).toBe(true);
    const reloaded = migrateToCurrent(portable(structuredClone(state))).save.state;
    const result = finishSearch(state), replay = finishSearch(reloaded);
    expect(result).toEqual(replay); expect(result?.kind).toBe('completed');
    expect(state.equipmentDrops).toHaveLength(1); expect(beginSiteSearch(state, site.id, box.index).ok).toBe(false);
    const drop = state.equipmentDrops[0]!; expect(recoverEquipmentDrop(state, drop.id).ok).toBe(false);
    state.equipment.pop(); expect(recoverEquipmentDrop(state, drop.id).ok).toBe(true);
    expect(state.equipment.at(-1)).toEqual(drop.item); expect(recoverEquipmentDrop(state, drop.id).ok).toBe(false);
  });
  it('never awards gear from an interrupted search', () => {
    const { state, site } = atSite(), box = site.containers.at(-1)!; state.player.x = box.x; state.player.y = box.y;
    beginSiteSearch(state, site.id, box.index); state.player.x += 12;
    expect(finishSearch(state)?.kind).toBe('interrupted'); expect(state.equipment).toHaveLength(0); expect(state.equipmentDrops).toHaveLength(0);
  });
  it('keeps drops in their own region through travel and save loading', () => {
    const state = createInitialState(731), id = give(state, 'scout-boots'); dropEquipment(state, id);
    const drop = state.equipmentDrops[0]!; expect(nearestEquipmentDrop(state)?.id).toBe(drop.id);
    enterWorldArea(state, 1, 0); expect(nearestEquipmentDrop(state)).toBeNull(); expect(recoverEquipmentDrop(state, drop.id).ok).toBe(false);
    const restored = migrateToCurrent(portable(state)).save.state;
    enterWorldArea(restored, 0, 0); restored.player.x = drop.x; restored.player.y = drop.y;
    expect(recoverEquipmentDrop(restored, drop.id).ok).toBe(true); expect(restored.equipment[0]!.instanceId).toBe(id);
  });
  it('stores spare gear with real capacity and refuses demolition until it is withdrawn', () => {
    const state = createInitialState(731), id = give(state, 'scout-boots', false);
    const box = { id: 'box', definitionId: 'field-cache', tileX: 80, tileY: 80, hp: 150 } as BuildingState; state.buildings.push(box);
    expect(depositEquipmentInFieldCache(state, id, box.id).ok).toBe(true); expect(usedStorageBoxSlots(box)).toBe(1);
    expect(removeBuilding(state, box.id).ok).toBe(false);
    expect(migrateToCurrent(portable(state)).save.state.buildings[0]!.storedEquipment?.[0]!.instanceId).toBe(id);
    fillBag(state); expect(withdrawEquipmentFromFieldCache(state, id, box.id).ok).toBe(false); state.equipment.pop();
    expect(withdrawEquipmentFromFieldCache(state, id, box.id).ok).toBe(true); expect(usedStorageBoxSlots(box)).toBe(0);
  });
  it('salvages stored equipment when its container is destroyed', () => {
    const state = createInitialState(731), id = give(state, 'scout-boots', false);
    const box = { id: 'box', definitionId: 'field-cache', tileX: 80, tileY: 80, hp: 1 } as BuildingState; state.buildings.push(box);
    depositEquipmentInFieldCache(state, id, box.id); damageStructure(state, box.id, 1000);
    expect(state.equipmentDrops[0]?.item.instanceId).toBe(id);
  });
  it('keeps worn clothing on defeat and puts spare gear in the recoverable death cache', () => {
    const state = createInitialState(731), worn = give(state, 'scout-boots'), spare = give(state, 'arcanist-robes', false);
    beginPlayerDefeat(state, 'raider'); expect(state.equippedEquipment.boots).toBe(worn);
    expect(state.equipment.some(item => item.instanceId === spare)).toBe(false); expect(state.deathCache?.equipment?.[0]!.instanceId).toBe(spare);
    const reloaded = migrateToCurrent(portable(state)).save.state;
    expect(recoverDeathCache(reloaded).ok).toBe(true); expect(reloaded.equipment.some(item => item.instanceId === spare)).toBe(true);
  });
  it('uses safeguard charms for spare gear as it does other bag items', () => {
    const state = createInitialState(731), spare = give(state, 'arcanist-robes', false); state.inventory['safeguard-charm'] = 1; state.inventoryStacks['safeguard-charm'] = [1];
    beginPlayerDefeat(state, 'raider'); expect(state.equipment.some(item => item.instanceId === spare)).toBe(true);
    expect(state.inventory['safeguard-charm']).toBe(0);
  });
});

describe('equipment save compatibility and appearance', () => {
  it('migrates version 115 without changing deaths, restoration, attributes or property', () => {
    const state = createInitialState(731); state.coins = 512; state.restoration.fallenAtTick = 0;
    state.npcConsequences.lives['mara-smith'] = { hp: 0, hostile: true, nextAttackTick: 0 };
    state.npcConsequences.deaths['mara-smith'] = { tick: 0, areaKey: '0,0', x: 1, y: 1, weapon: 'hands', afterFall: true, order: 1 };
    const raw = portable(state, 115) as unknown as { state: Record<string, unknown> };
    delete raw.state['equipment']; delete raw.state['equippedEquipment']; delete raw.state['equipmentDrops'];
    const loaded = migrateToCurrent(raw).save.state;
    expect(loaded.equipment).toEqual([]); expect(loaded.equippedEquipment).toEqual({}); expect(loaded.equipmentDrops).toEqual([]);
    expect(loaded.coins).toBe(512); expect(loaded.restoration).toEqual(state.restoration); expect(loaded.npcConsequences).toEqual(state.npcConsequences);
    expect(loaded.player).toEqual(state.player);
  });
  it.each(['unknown', 'duplicate', 'wrong-slot', 'missing', 'drop-duplicate'] as const)('rejects corrupt equipment: %s', kind => {
    const state = createInitialState(731), id = give(state, 'scout-boots');
    if (kind === 'unknown') state.equipment[0]!.definitionId = 'fake';
    if (kind === 'duplicate') state.equipment.push({ ...state.equipment[0]! });
    if (kind === 'wrong-slot') state.equippedEquipment.head = id;
    if (kind === 'missing') state.equippedEquipment.boots = 'missing';
    if (kind === 'drop-duplicate') state.equipmentDrops.push({ id: 'duplicate', item: { ...state.equipment[0]! }, areaKey: '0,0', x: 1, y: 1 });
    expect(() => migrateToCurrent(portable(state))).toThrow(/equipment/);
  });
  it('round trips worn bonuses without stacking maximum vitals on reload', () => {
    const state = createInitialState(731); give(state, 'raider-breastplate'); give(state, 'arcanist-circlet');
    const loaded = migrateToCurrent(portable(state)).save.state; expect(loaded.player).toEqual(state.player);
    expect(equipmentBonuses(loaded)).toEqual(equipmentBonuses(state));
    const base = state.player.maxHp - 15; unequipEquipment(loaded, 'chest'); expect(loaded.player.maxHp).toBe(base);
  });
  it('covers the head with Choirsilk even though it shares the circlet’s arcane style', () => {
    const rig = createPlayerRig();
    const head = rig.joints.head;
    const starter = head.getObjectByName('warden.default-hood')!;
    const wear = (id: string) => {
      rig.setEquipment({ head: id });
      expect(starter.visible).toBe(false);
      const mesh = head.getObjectByName('equipment.head.' + id + '.surface') as THREE.Mesh;
      mesh.geometry.computeBoundingBox();
      return mesh.geometry.boundingBox!;
    };
    const circlet = wear('arcanist-circlet');
    expect(circlet.min.y).toBeGreaterThan(0);
    const hood = wear('choirsilk-hood');
    expect(hood.min.y).toBeLessThan(-.18);
    expect(hood.max.y).toBeGreaterThan(.32);
    expect(hood.min.z).toBeLessThan(-.28);
    expect(head.getObjectByName('equipment.head.arcanist-circlet')).toBeUndefined();
    rig.setEquipment({});
    expect(starter.visible).toBe(true);
    expect(head.getObjectByName('equipment.head.choirsilk-hood')).toBeUndefined();
  });

  it.each(['full', 'compact'] as const)('restores the %s cloak after changing cuts and chest pieces', detail => {
    const rig = createPlayerRig({}, detail);
    const cloak = rig.root.getObjectByName('player.cloak') as THREE.Mesh;
    const brooch = rig.root.getObjectByName('warden.leaf-brooch')!;
    const position = cloak.geometry.getAttribute('position') as THREE.BufferAttribute;
    const snapshot = () => ['position', 'normal', 'color'].map(key => cloak.geometry.getAttribute(key).array.slice());
    const original = snapshot();
    const cuts = new Set<string>();
    for (const id of ['starwoven-cloak', 'traveller-cloak', 'wardens-mantle']) {
      rig.setEquipment({ cloak: id });
      expect(brooch.visible).toBe(false);
      expect(cloak.geometry.getAttribute('position')).toBe(position);
      cuts.add(position.array.join(','));
      const version = position.version;
      rig.setEquipment({ cloak: id, chest: 'arcanist-robes' });
      expect(position.version).toBe(version);
    }
    expect(cuts.size).toBe(3);
    rig.setEquipment({});
    expect(brooch.visible).toBe(true);
    expect(snapshot()).toEqual(original);
  });

  it.each(['full', 'compact'] as const)('reuses and restores the %s animated sleeves', detail => {
    const rig = createPlayerRig({}, detail);
    const sleeves = [rig.joints.leftArm, rig.joints.rightArm].map(arm => {
      const mesh = arm.children.find(child => child instanceof THREE.Mesh) as THREE.Mesh;
      const colors = mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
      return { colors, original: colors.array.slice() };
    });
    for (const chest of ['trailfinder-jacket', 'raider-breastplate', 'arcanist-robes']) {
      rig.setEquipment({ chest });
      const versions = sleeves.map(({ colors }) => colors.version);
      rig.setEquipment({ chest, cloak: 'traveller-cloak' });
      sleeves.forEach(({ colors, original }, i) => {
        expect(colors.version).toBe(versions[i]);
        expect(colors.array).not.toEqual(original);
      });
    }
    rig.setEquipment({});
    for (const { colors, original } of sleeves) expect(colors.array).toEqual(original);
  });

  it('keeps the animated legs through every boot pairing and restores the starter mesh', () => {
    const rig = createPlayerRig();
    const limbs = [rig.joints.leftLeg, rig.joints.rightLeg].map(group => {
      const mesh = group.children.find(child => child instanceof THREE.Mesh) as THREE.Mesh;
      return { mesh, material: mesh.material, name: mesh.name, initial: mesh.geometry };
    });
    for (const legs of [undefined, ...EQUIPMENT.filter(item => item.slot === 'legs').map(item => item.id)]) {
      for (const boots of EQUIPMENT.filter(item => item.slot === 'boots').map(item => item.id)) {
        const outfit = { ...(legs ? { legs } : {}), boots };
        rig.setEquipment(outfit);
        const surfaces = limbs.map(({ mesh }) => mesh.geometry);
        rig.setEquipment({ ...outfit, chest: 'arcanist-robes' });
        limbs.forEach(({ mesh, material }, i) => {
          expect(mesh.material).toBe(material);
          expect(mesh.geometry).toBe(surfaces[i]);
          expect(mesh.geometry.boundingSphere!.radius).toBeGreaterThan(.5);
        });
      }
    }
    rig.setEquipment({});
    for (const { mesh, initial, name } of limbs) {
      expect(mesh.name).toBe(name);
      for (const key of ['position', 'color']) {
        expect(mesh.geometry.getAttribute(key).array).toEqual(initial.getAttribute(key).array);
      }
    }
  });
  it('renders every piece on animated joints and restores the base outfit without rebuilding the rig', () => {
    const rig = createPlayerRig(); const root = rig.root; const cloak = root.getObjectByName('player.cloak') as THREE.Mesh;
    const initial = Array.from(cloak.geometry.getAttribute('color').array);
    for (const item of EQUIPMENT) {
      rig.setEquipment({ [item.slot]: item.id });
      const found: THREE.Object3D[] = []; root.traverse(object => { if (object.name.startsWith(`equipment.${item.slot}.${item.id}`)) found.push(object); });
      expect(found.length).toBeGreaterThan(0);
      rig.animate(500, 'run', false); rig.animate(750, 'ride', false); rig.animate(850, 'melee', false);
      root.updateMatrixWorld(true); expect(found.every(object => object.matrixWorld.elements.every(Number.isFinite))).toBe(true);
      expect(rig.root).toBe(root);
    }
    rig.setEquipment({}); expect(root.getObjectByName('warden.default-hood')!.visible).toBe(true);
    expect(Array.from(cloak.geometry.getAttribute('color').array)).toEqual(initial);
    expect(root.children.some(object => object.name.startsWith('equipment.'))).toBe(false);
  });
  it('matches first-person gloves and sleeves while keeping tools and casting poses intact', () => {
    const state = createInitialState(731), hands = new FirstPersonHands(); give(state, 'iron-gauntlets'); give(state, 'arcanist-robes');
    const frame = firstPersonHandsFrame(state, null); expect(frame.glovesId).toBe('iron-gauntlets'); expect(frame.chestId).toBe('arcanist-robes');
    hands.update(frame); expect(hands.root.userData.equipment).toEqual({ gloves: 'iron-gauntlets', chest: 'arcanist-robes' });
    hands.update({ ...frame, motion: 'magic', progress: .5 }); expect(hands.left.root.getObjectByName('first-person.casting-rune')).toBeDefined();
    expect(equipmentDefinition('iron-gauntlets').slot).toBe('gloves'); hands.dispose();
  });
});
