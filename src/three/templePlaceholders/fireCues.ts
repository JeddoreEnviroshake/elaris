import * as THREE from 'three';
import { isCinderColossus, type TempleInstanceState, type TempleLayout } from '../../content/temples';
import type { TemplePartDefinition } from '../../content/templeParts';
import { COLOSSUS } from '../../simulation/cinderColossus';
import type { GameState } from '../../simulation/state';
import { partActive } from '../../simulation/templeParts';

/**
 * GREY STAND-INS — the Fire Temple's cues that replace its goal text
 * (temple-signs-plan.md Phase 4). Reads state only; adds no rules.
 *
 *   Heat gauge   beside every seal and on the Colossus: a tube that fills with the
 *                player's own MP, because a Fireball deals exactly that. The caged
 *                stretch is the heat that breaks it; fill and cage turn gold when a
 *                Fireball would land inside it. A red ring marks a blow that failed.
 *   Pips         one, two or three embers over each mural brazier: the order to light
 *                them. The next one burns bright.
 *   Spent arrow  stuck in every cooling valve: shoot this.
 *   Ghost block  on a plate that wants the push block.
 *   Core gems    three over the Colossus, one per lit arena brazier: all three open it.
 *
 * ChatGPT may restyle these: keep the gauge's scale (GAUGE_TOP), its band and that
 * the fill is the player's live MP. Unlit materials only (worldLight rule); nothing
 * is built after load. Three.js units: 1 unit = 1 tile.
 */
/** MP at the top of every gauge. More MP than this reads as full; open-ended bands reach the top. */
export const GAUGE_TOP = 45;
const HEIGHT = 2.4, FOOT = .15;
const BLUE = 0x6fa8e8, GOLD = 0xffcf4a, BRONZE = 0x9a6a3a, IRON = 0x1d1a1c, RED = 0xff4a2a, DIM = 0x5a4a40, PALE = 0xb39c86, EMBER = 0xff6a10;
type Flat = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

function flat(geometry: THREE.BufferGeometry, color: number): Flat {
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color }));
}
export function gaugeHeight(mp: number): number {
  return Math.max(0, Math.min(1, mp / GAUGE_TOP)) * HEIGHT;
}
export function inBand(mp: number, min: number, max = Infinity): boolean { return mp >= min && mp <= max; }

/** A round tube, so it reads the same from every side. */
class HeatGauge {
  readonly root = new THREE.Group();
  private readonly fill: Flat;
  private readonly cage: Flat[] = [];
  private readonly miss: Flat;

  constructor(name: string, private readonly min: number, private readonly max?: number) {
    this.root.name = name;
    const back = flat(new THREE.CylinderGeometry(.05, .05, HEIGHT, 8), IRON); back.position.y = FOOT + HEIGHT / 2;
    const foot = flat(new THREE.CylinderGeometry(.2, .24, FOOT, 10), IRON); foot.position.y = FOOT / 2;
    const cap = flat(new THREE.CylinderGeometry(.14, .14, .06, 10), IRON); cap.position.y = FOOT + HEIGHT + .03;
    const column = new THREE.CylinderGeometry(.1, .1, 1, 10); column.translate(0, .5, 0);
    this.fill = flat(column, BLUE); this.fill.name = 'fill'; this.fill.position.y = FOOT;
    const low = gaugeHeight(min), high = gaugeHeight(max ?? GAUGE_TOP);
    for (const y of [low, high]) {
      const ring = flat(new THREE.TorusGeometry(.19, .035, 6, 16), BRONZE);
      ring.rotation.x = Math.PI / 2; ring.position.y = FOOT + y; this.cage.push(ring);
    }
    for (let i = 0; i < 4; i++) {
      const angle = Math.PI / 4 + i * Math.PI / 2;
      const rod = flat(new THREE.BoxGeometry(.035, high - low, .035), BRONZE);
      rod.position.set(Math.cos(angle) * .19, FOOT + (low + high) / 2, Math.sin(angle) * .19); this.cage.push(rod);
    }
    this.miss = flat(new THREE.TorusGeometry(.15, .03, 6, 16), RED); this.miss.name = 'miss';
    this.miss.rotation.x = Math.PI / 2; this.miss.visible = false;
    this.root.add(back, foot, cap, this.fill, ...this.cage, this.miss);
  }

  /** `open`: whether a blow could land right now (the Colossus's shell shuts it out). */
  update(mp: number, lastBlow = 0, open = true): void {
    this.fill.scale.y = Math.max(.001, gaugeHeight(mp));
    const ready = inBand(mp, this.min, this.max);
    this.fill.material.color.setHex(ready ? GOLD : BLUE);
    for (const part of this.cage) part.material.color.setHex(ready && open ? GOLD : BRONZE);
    this.miss.visible = lastBlow > 0;
    this.miss.position.y = FOOT + gaugeHeight(lastBlow);
  }
}

export class FireCues {
  readonly root = new THREE.Group();
  private readonly seals: { id: string; gauges: HeatGauge[] }[] = [];
  private readonly mural: { id: string; index: number; pips: Flat[] }[] = [];
  private readonly ghosts: { id: string; mesh: THREE.LineSegments }[] = [];
  private readonly core = new THREE.Group();
  private readonly coreGauge = new HeatGauge('fire.gauge.colossus', COLOSSUS.coreMinDamage);
  private readonly gems: Flat[] = [];

  constructor(private readonly layout: TempleLayout) {
    this.root.name = 'temple.fire-cues';
    const hasBlock = (chamber: string) => layout.parts.some(def => def.kind === 'push-block' && def.chamber === chamber);
    for (const def of layout.parts) {
      const x = def.x + (def.w ?? 1) / 2, z = def.y + (def.h ?? 1) / 2;
      if (def.kind === 'seal-stone') this.addSeal(def, x, z);
      if (def.kind === 'brazier' && def.sequence) {
        const pips = Array.from({ length: def.sequence.index + 1 }, (_, i) => {
          const pip = flat(new THREE.OctahedronGeometry(.24), PALE);
          pip.scale.y = 1.3; pip.position.set(x, 2.2 + i * .72, z); pip.name = `fire.pip.${def.id}`;
          this.root.add(pip); return pip;
        });
        this.mural.push({ id: def.id, index: def.sequence.index, pips });
      }
      if (def.kind === 'target-sigil') this.addArrow(def.id, x, (def.heightTiles ?? 1.2) + .1, z);
      if (def.kind === 'pressure-plate' && hasBlock(def.chamber)) {
        const mesh = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.94, .94, .94)), new THREE.LineBasicMaterial({ color: GOLD }));
        mesh.position.set(x, .55, z); mesh.name = `fire.ghost-block.${def.id}`;
        this.root.add(mesh); this.ghosts.push({ id: def.id, mesh });
      }
    }
    this.core.name = 'fire.colossus-cues';
    // In front of the body, clear of the core: beside it, a phone held upright never shows it.
    this.coreGauge.root.position.set(.85, .1, 1.3);
    this.core.add(this.coreGauge.root);
    for (let i = 0; i < 3; i++) {
      const gem = flat(new THREE.OctahedronGeometry(.17), DIM);
      gem.position.set((i - 1) * .5, 3.75 + (i === 1 ? .15 : 0), 0); gem.scale.y = 1.3;
      this.gems.push(gem); this.core.add(gem);
    }
    this.root.add(this.core);
  }

  /** Two gauges on opposite corners, so one always shows whichever side you strike from. */
  private addSeal(def: TemplePartDefinition & { kind: 'seal-stone' }, x: number, z: number): void {
    const gauges = [-1, 1].map(side => {
      const gauge = new HeatGauge(`fire.gauge.${def.id}`, def.minDamage, def.maxDamage);
      gauge.root.position.set(x + side * .66, 0, z + side * .66);
      this.root.add(gauge.root); return gauge;
    });
    this.seals.push({ id: def.id, gauges });
  }

  /** Every valve is reached from the south, so the arrow stands out on that side. */
  private addArrow(id: string, x: number, y: number, z: number): void {
    const arrow = new THREE.Group(); arrow.name = `fire.spent-arrow.${id}`;
    const shaft = flat(new THREE.CylinderGeometry(.022, .022, .8, 6), 0xc9a26a);
    shaft.rotation.x = Math.PI / 2; shaft.position.z = .42;
    arrow.add(shaft);
    for (const angle of [0, Math.PI / 2]) {
      const feather = flat(new THREE.BoxGeometry(.2, .015, .2), 0xf1e6cf);
      feather.position.z = .74; feather.rotation.z = angle + Math.PI / 4; arrow.add(feather);
    }
    arrow.position.set(x, y, z); arrow.rotation.set(-.22, .3, 0);
    this.root.add(arrow);
  }

  update(state: GameState, instance: TempleInstanceState, boss: THREE.Object3D | null): void {
    const mp = state.player.mana;
    for (const { id, gauges } of this.seals) {
      const part = instance.parts[id];
      const whole = part?.kind === 'seal-stone' && !part.broken;
      for (const gauge of gauges) { gauge.root.visible = whole; if (whole) gauge.update(mp, part.lastDamage); }
    }
    const lit = this.mural.filter(entry => partActive(instance.parts[entry.id], state.tick)).length;
    for (const { index, pips } of this.mural) {
      const color = index < lit ? GOLD : index === lit ? EMBER : PALE;
      for (const pip of pips) pip.material.color.setHex(color);
    }
    for (const { id, mesh } of this.ghosts) mesh.visible = !partActive(instance.parts[id], state.tick);

    const colossus = isCinderColossus(instance.boss) && instance.boss.awake && instance.boss.phase !== 'defeated' ? instance.boss : null;
    const body = boss?.getObjectByName('body');
    this.core.visible = !!colossus && !!body;
    if (colossus && body && this.layout.boss?.kind === 'cinder-colossus') {
      this.core.position.copy(body.position); this.core.rotation.y = body.rotation.y;
      this.coreGauge.update(mp, 0, colossus.phase === 'overheated');
      this.layout.boss.braziers.forEach((id, i) => this.gems[i]?.material.color.setHex(partActive(instance.parts[id], state.tick) ? GOLD : DIM));
    }
  }
}
