import { TICKS_PER_SECOND } from '../../config/balance';
import { KingdomLighting } from '../kingdomLighting';
import { finishFoundry } from '../forgeArchitecture';
import { EarthInhabitants } from '../earthKeepers';
import * as THREE from 'three';
import { AIR_STORM_FIELD, isCinderColossus, isStoneWarden, isStormSovereign, isTideSerpent, templeForInstanceKey, templeForOverworldArea } from '../../content/temples';
import { templeVentBlowing } from '../../simulation/temples';
import type { TemplePartDefinition, TemplePartKind } from '../../content/templeParts';
import type { GameState } from '../../simulation/state';
import { TILE_SIZE } from '../../config/platform';
import { greyMaterial, type PartPlaceholder } from './shared';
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
import { secretRelicPlaceholder } from './secretRelic';
import { rootBarrierPlaceholder } from './rootBarrier';
import { sealStonePlaceholder } from './sealStone';
import { shortcutDoorPlaceholder } from './shortcutDoor';
import { stormRingMesh, stormRingPlaceholder } from './stormRing';
import { targetSigilPlaceholder } from './targetSigil';
import { templeExitPlaceholder } from './templeExit';
import { templeFogPlaceholder } from './templeFog';
import { waterValvePlaceholder } from './waterValve';
import { windVentPlaceholder } from './windVent';
import { windWallPlaceholder } from './windWall';
import { createTempleShell, updateTempleShell } from './shell';
import { PuzzleLinks } from './puzzleLinks';
import { FireCues } from './fireCues';
import { TempleSigns } from '../templeSigns';
import { createTempleElevation, updateTempleElevation } from './elevation';
import { createStoneWardenPlaceholder, updateStoneWardenPlaceholder } from './stoneWarden';
import { createCinderColossusPlaceholder, updateCinderColossusPlaceholder } from './cinderColossus';
import { createTideSerpentPlaceholder, updateTideSerpentPlaceholder } from './tideSerpent';
import { createStormSovereignPlaceholder, updateStormSovereignPlaceholder } from './stormSovereign';
import { createWaterFloorPlaceholder, updateWaterFloorPlaceholder } from './waterFloor';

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
  'wind-wall': windWallPlaceholder,
  'storm-ring': stormRingPlaceholder,
  'attunement-shrine': attunementShrinePlaceholder,
  'shortcut-door': shortcutDoorPlaceholder,
  door: doorPlaceholder,
  'reward-altar': rewardAltarPlaceholder,
  'secret-relic': secretRelicPlaceholder,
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
  private inhabitants: EarthInhabitants | undefined;
  private lighting: KingdomLighting | undefined;
  private lavaDrift: THREE.Vector2 | undefined;
  private cityLights: THREE.Object3D[] = [];
  private dust: THREE.Object3D | undefined;
  private spillway: THREE.Texture | null = null;
  private boss: THREE.Group | null = null;
  private airRings: THREE.Group | null = null;
  /** Water surfaces, floats and dry floors for the Water temple's valves (waterFloor.ts). */
  private water: THREE.Group | null = null;
  /** Cause-and-effect lines, lamps and countdowns (puzzleLinks.ts). */
  private links: PuzzleLinks | null = null;
  /** Readable signs with their unread glow (temple-signs-plan.md). */
  private signs: TempleSigns | null = null;
  /** Heat gauges, mural pips and the rest of Fire's wordless cues (fireCues.ts). */
  private fireCues: FireCues | null = null;

  constructor() { this.root.name = 'temple.placeholders'; }

  /** Returns true inside a temple instance: the caller then skips meadow, vegetation and settlement art. */
  rebuild(state: GameState, parent: THREE.Object3D): boolean {
    this.parts.clear(); this.boss = null; this.airRings = null; this.links = null; this.water = null; this.signs = null; this.fireCues = null;
    this.root.clear();
    this.inhabitants = undefined;
    this.lighting = undefined;
    this.lavaDrift = undefined;
    this.cityLights = [];
    this.dust = undefined;
    this.spillway = null;
    parent.add(this.root);
    const temple = templeForInstanceKey(state.currentArea.key);
    if (temple?.layout) {
      this.root.add(createTempleShell(temple.layout));
      if (temple.id === 'earth') {
        this.inhabitants = new EarthInhabitants();
        this.root.add(this.inhabitants.root);
        this.root.traverse(object => {
          if (object.name === 'kingdom.rekindled.carved' || object.name === 'kingdom.lit-windows.carved') this.cityLights.push(object);
          if (object.name === 'kingdom.spillways.carved' && object instanceof THREE.Mesh) this.spillway = object.material.map;
          if (object.name === 'kingdom.dust') this.dust = object;
        });
      }
      this.root.add(createTempleElevation(temple.layout));
      for (const def of temple.layout.parts) {
        const group = (PLACEHOLDERS[def.kind] as PartPlaceholder<typeof def.kind>).create(def as never);
        this.parts.set(def.id, { def, group });
        this.root.add(group);
      }
      if (temple.layout.waterFloors?.length) { this.water = createWaterFloorPlaceholder(temple.layout); this.root.add(this.water); }
      if (temple.layout.boss) {
        const kind = temple.layout.boss.kind;
        this.boss = kind === 'cinder-colossus' ? createCinderColossusPlaceholder(temple.layout)
          : kind === 'tide-serpent' ? createTideSerpentPlaceholder(temple.layout)
          : kind === 'storm-sovereign' ? createStormSovereignPlaceholder(temple.layout) : createStoneWardenPlaceholder(temple.layout);
        this.root.add(this.boss);
      }
      this.links = new PuzzleLinks(temple.layout, temple.layout.wordless); this.root.add(this.links.root);
      if (temple.layout.chambers.some(chamber => chamber.signs?.length)) { this.signs = new TempleSigns(temple.id, temple.layout); this.root.add(this.signs.root); }
      if (temple.id === 'fire') { this.fireCues = new FireCues(temple.layout); this.root.add(this.fireCues.root); }
      if (temple.id === 'earth') this.lighting = new KingdomLighting(this.root);
      if (temple.id === 'fire') this.lavaDrift = finishFoundry(this.root);
      this.update(state);
      return true;
    }
    if (templeForOverworldArea(state.currentArea.key)?.gate === 'air-storm') {
      this.airRings = new THREE.Group(); this.airRings.name = 'temple.air-storm-rings'; this.root.add(this.airRings);
    }
    return false;
  }

  update(state: GameState, reducedMotion=false, firstPerson=false): void {
    updateTempleShell(this.root,firstPerson,reducedMotion ? 0 : state.tick/TICKS_PER_SECOND);
    updateTempleElevation(this.root, state, firstPerson);
    const instance = state.templeInstance;
    if (instance && this.parts.size) {
      // One shared UV offset for all lava channels. The hot rim stays fixed.
      if (this.lavaDrift) {
        const t = reducedMotion ? 0 : state.tick;
        this.lavaDrift.set((t%7200)/7200,(t%3600)/3600);
      }
      this.inhabitants?.update(state,reducedMotion);
      for (const { def, group } of this.parts.values()) {
        const part = instance.parts[def.id];
        if (part) (PLACEHOLDERS[def.kind] as PartPlaceholder<typeof def.kind>).update(group, def as never, part as never, state.tick,reducedMotion);
        // Arena vents blow only in the phase that wants them.
        if (def.kind === 'wind-vent' && def.activeWhen) group.visible = templeVentBlowing(state, def.id);
      }
      if (this.boss) {
        const boss = instance.boss;
        if (this.boss.name === 'temple.boss.cinder-colossus') updateCinderColossusPlaceholder(this.boss, isCinderColossus(boss) ? boss : null, state.tick, reducedMotion, state.player);
        else if (this.boss.name === 'temple.boss.tide-serpent') updateTideSerpentPlaceholder(this.boss, isTideSerpent(boss) ? boss : null, state.tick, reducedMotion);
        else if (this.boss.name === 'temple.boss.storm-sovereign') updateStormSovereignPlaceholder(this.boss, isStormSovereign(boss) ? boss : null, state.tick, reducedMotion);
        else updateStoneWardenPlaceholder(this.boss, isStoneWarden(boss) ? boss : null, state.tick, reducedMotion);
      }
      if (this.lighting) {
        const lift = instance.parts['lift-bridge'];
        const power = this.lighting.update(state.tick, lift?.kind === 'bridge' && lift.lowered,
          state.elementalTemples.temples.earth.bossDefeated, reducedMotion);
        for (const light of this.cityLights) {
          light.visible = power > 0;
          if (light instanceof THREE.Mesh) light.material.color.setScalar(power * 2.3);
        }
        if (this.spillway && !reducedMotion) this.spillway.offset.y = (state.tick % 240) / 240;
        if (this.dust) {
          this.dust.visible = !reducedMotion;
          if (!reducedMotion) this.dust.position.set(.48*Math.sin(state.tick/170), .33*Math.cos(state.tick/137), .27*Math.sin(state.tick/204));
        }
      }
      if (this.water) updateWaterFloorPlaceholder(this.water, instance, state.tick, reducedMotion);
      this.links?.update(instance, state.tick, state.elementalTemples.temples[instance.templeId].bossDefeated);
      this.fireCues?.update(state, instance, this.boss);
      this.signs?.update(state.tick, reducedMotion);
    }
    if (this.airRings) {
      const rings = state.elementalTemples.airStormRings;
      while (this.airRings.children.length < rings.length) {
        const warning=stormRingMesh(AIR_STORM_FIELD.ringRadiusTiles);
        warning.material=greyMaterial(0xff5337,.92,0xff3010);
        this.airRings.add(warning);
      }
      this.airRings.children.forEach((ring, index) => {
        const entry = rings[index];
        ring.visible = !!entry;
        if (entry) ring.position.set(entry.x / TILE_SIZE, .13, entry.y / TILE_SIZE);
      });
    }
  }
}
