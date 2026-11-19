import * as THREE from 'three';
import { AIR_STORM_FIELD, templeForInstanceKey, templeForOverworldArea } from '../../content/temples';
import type { TemplePartDefinition, TemplePartKind } from '../../content/templeParts';
import type { GameState } from '../../simulation/state';
import { TILE_SIZE } from '../../config/platform';
import type { PartPlaceholder } from './shared';
import { attunementShrinePlaceholder } from './attunementShrine';
import { bramblePlaceholder } from './bramble';
import { brazierPlaceholder } from './brazier';
import { bridgePlaceholder } from './bridge';
import { conduitCrystalPlaceholder } from './conduitCrystal';
import { crackedWallPlaceholder } from './crackedWall';
import { currentPlaceholder } from './current';
import { doorPlaceholder } from './door';
import { manaWellPlaceholder } from './manaWell';
import { pressurePlatePlaceholder } from './pressurePlate';
import { purifierVentPlaceholder } from './purifierVent';
import { pushBlockPlaceholder } from './pushBlock';
import { rewardAltarPlaceholder } from './rewardAltar';
import { rootBarrierPlaceholder } from './rootBarrier';
import { sealStonePlaceholder } from './sealStone';
import { shortcutDoorPlaceholder } from './shortcutDoor';
import { stormRingMesh, stormRingPlaceholder } from './stormRing';
import { targetSigilPlaceholder } from './targetSigil';
import { templeExitPlaceholder } from './templeExit';
import { templeFogPlaceholder } from './templeFog';
import { waterValvePlaceholder } from './waterValve';
import { windVentPlaceholder } from './windVent';
import { createTempleShell, updateTempleShell } from './shell';
import { PuzzleLinks } from './puzzleLinks';
import { createTempleElevation, updateTempleElevation } from './elevation';
import { createStoneWardenPlaceholder, updateStoneWardenPlaceholder } from './stoneWarden';

/** One placeholder per part kind; swap an entry's file for real art. */
const PLACEHOLDERS: { [K in TemplePartKind]: PartPlaceholder<K> } = {
  'target-sigil': targetSigilPlaceholder,
  'pressure-plate': pressurePlatePlaceholder,
  'push-block': pushBlockPlaceholder,
  'cracked-wall': crackedWallPlaceholder,
  'root-barrier': rootBarrierPlaceholder,
  bramble: bramblePlaceholder,
  'temple-fog': templeFogPlaceholder,
  'purifier-vent': purifierVentPlaceholder,
  brazier: brazierPlaceholder,
  'conduit-crystal': conduitCrystalPlaceholder,
  'seal-stone': sealStonePlaceholder,
  'mana-well': manaWellPlaceholder,
  bridge: bridgePlaceholder,
  'water-valve': waterValvePlaceholder,
  current: currentPlaceholder,
  'wind-vent': windVentPlaceholder,
  'storm-ring': stormRingPlaceholder,
  'attunement-shrine': attunementShrinePlaceholder,
  'shortcut-door': shortcutDoorPlaceholder,
  door: doorPlaceholder,
  'reward-altar': rewardAltarPlaceholder,
  'temple-exit': templeExitPlaceholder,
};

/**
 * Elaris3DRenderer's single entry point for temple visuals that are not the
 * exterior shells (those are ChatGPT's templeExteriors.ts). `rebuild` runs on
 * every area rebuild; `update` every frame and only reads simulation state.
 */
export class TemplePlaceholderScene {
  readonly root = new THREE.Group();
  private readonly parts = new Map<string, { def: TemplePartDefinition; group: THREE.Group }>();
  private boss: THREE.Group | null = null;
  private airRings: THREE.Group | null = null;
  /** Cause-and-effect lines, lamps and countdowns (puzzleLinks.ts). */
  private links: PuzzleLinks | null = null;

  constructor() { this.root.name = 'temple.placeholders'; }

  /** Returns true inside a temple instance: the caller then skips meadow, vegetation and settlement art. */
  rebuild(state: GameState, parent: THREE.Object3D): boolean {
    this.parts.clear(); this.boss = null; this.airRings = null; this.links = null;
    this.root.clear();
    parent.add(this.root);
    const temple = templeForInstanceKey(state.currentArea.key);
    if (temple?.layout) {
      this.root.add(createTempleShell(temple.layout));
      this.root.add(createTempleElevation(temple.layout));
      for (const def of temple.layout.parts) {
        const group = (PLACEHOLDERS[def.kind] as PartPlaceholder<typeof def.kind>).create(def as never);
        this.parts.set(def.id, { def, group });
        this.root.add(group);
      }
      if (temple.layout.boss) { this.boss = createStoneWardenPlaceholder(temple.layout); this.root.add(this.boss); }
      this.links = new PuzzleLinks(temple.layout); this.root.add(this.links.root);
      this.update(state);
      return true;
    }
    if (templeForOverworldArea(state.currentArea.key)?.gate === 'air-storm') {
      this.airRings = new THREE.Group(); this.airRings.name = 'temple.air-storm-rings'; this.root.add(this.airRings);
    }
    return false;
  }

  update(state: GameState, reducedMotion=false, firstPerson=false): void {
    updateTempleShell(this.root,firstPerson);
    updateTempleElevation(this.root, state, firstPerson);
    const instance = state.templeInstance;
    if (instance && this.parts.size) {
      for (const { def, group } of this.parts.values()) {
        const part = instance.parts[def.id];
        if (part) (PLACEHOLDERS[def.kind] as PartPlaceholder<typeof def.kind>).update(group, def as never, part as never, state.tick,reducedMotion);
      }
      if (this.boss) updateStoneWardenPlaceholder(this.boss, instance.boss, state.tick,reducedMotion);
      this.links?.update(instance, state.tick, state.elementalTemples.temples[instance.templeId].bossDefeated);
    }
    if (this.airRings) {
      const rings = state.elementalTemples.airStormRings;
      while (this.airRings.children.length < rings.length) this.airRings.add(stormRingMesh(AIR_STORM_FIELD.ringRadiusTiles));
      this.airRings.children.forEach((ring, index) => {
        const entry = rings[index];
        ring.visible = !!entry;
        if (entry) ring.position.set(entry.x / TILE_SIZE, .06, entry.y / TILE_SIZE);
      });
    }
  }
}

