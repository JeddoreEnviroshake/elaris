import * as THREE from 'three';
import { BOSS_DEFEATED, type TemplePartDefinition } from '../../content/templeParts';
import type { TempleInstanceState, TempleLayout } from '../../content/temples';
import { partActive } from '../../simulation/templeParts';

/**
 * GREY PLACEHOLDER — cause and effect for the elemental temple puzzles.
 *
 * For every part that something else controls (a door, a bridge, a plate held
 * by a counterweight, a vent held by a plate) it draws:
 *   - a lamp per input above the controlled thing, lit while that input is on
 *     ("two of three lamps lit" over the Door of Three Eyes);
 *   - a line from each nearby input to it, dim while off, gold while on;
 *   - for a bridge, a ghost outline of the deck until it lowers.
 * Above every timed sigil it draws a bar that shrinks as its window runs out.
 *
 * Reads only the layout and the saved part states; adds no rules. ChatGPT can
 * restyle this file (glow lines, carved lamps) without changing the inputs.
 */
const LINK_RANGE_TILES = 30;
const LIT = new THREE.Color(0xffcf4a), DIM = new THREE.Color(0x5a5f58);

interface Link { from: string; line: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial> | null; lamp: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial> }
interface Countdown { id: string; ticks: number; bar: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial> }

function centre(def: TemplePartDefinition): THREE.Vector3 {
  const rect = 'rect' in def ? def.rect : { x: def.x, y: def.y, w: def.w ?? 1, h: def.h ?? 1 };
  return new THREE.Vector3(rect.x + rect.w / 2, 0, rect.y + rect.h / 2);
}
function inputsOf(def: TemplePartDefinition): readonly string[] {
  if (def.kind === 'door' || def.kind === 'bridge') return def.when.all;
  if (def.kind === 'pressure-plate') return def.heldWhen?.all ?? [];
  if (def.kind === 'purifier-vent') return def.plate ? [def.plate] : [];
  return [];
}

export class PuzzleLinks {
  readonly root = new THREE.Group();
  private readonly links: Link[] = [];
  private readonly countdowns: Countdown[] = [];
  private readonly ghosts: Array<{ id: string; mesh: THREE.Object3D }> = [];

  constructor(layout: TempleLayout) {
    this.root.name = 'temple.puzzle-links';
    const byId = new Map(layout.parts.map(def => [def.id, def]));
    for (const target of layout.parts) {
      const inputs = inputsOf(target);
      if (!inputs.length) continue;
      const end = centre(target);
      inputs.forEach((id, index) => {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(.32, .32, .32), new THREE.MeshBasicMaterial({ color: DIM.clone() }));
        lamp.position.set(end.x + (index - (inputs.length - 1) / 2) * .5, 3.1, end.z);
        lamp.name = `link-lamp.${target.id}.${id}`;
        this.root.add(lamp);
        const source = byId.get(id);
        let line: Link['line'] = null;
        if (source && id !== BOSS_DEFEATED) {
          const start = centre(source);
          if (start.distanceTo(end) <= LINK_RANGE_TILES) {
            const geometry = new THREE.BufferGeometry().setFromPoints([start.clone().setY(1.7), end.clone().setY(3.1)]);
            line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: DIM.clone(), transparent: true, opacity: .85 }));
            line.name = `link-line.${id}.${target.id}`;
            this.root.add(line);
          }
        }
        this.links.push({ from: id, line, lamp });
      });
      if (target.kind === 'bridge') {
        const ghost = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(target.rect.w, .2, target.rect.h)),
          new THREE.LineBasicMaterial({ color: 0xffcf4a, transparent: true, opacity: .6 }));
        ghost.position.set(end.x, .1, end.z); ghost.name = `bridge-ghost.${target.id}`;
        this.root.add(ghost); this.ghosts.push({ id: target.id, mesh: ghost });
      }
    }
    for (const def of layout.parts) {
      if (def.kind !== 'target-sigil' || def.mode !== 'timed') continue;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1, .12, .12), new THREE.MeshBasicMaterial({ color: 0xffa23a }));
      bar.position.copy(centre(def)).setY((def.heightTiles ?? 1.2) + .75); bar.name = `sigil-countdown.${def.id}`;
      this.root.add(bar); this.countdowns.push({ id: def.id, ticks: def.ticks ?? 360, bar });
    }
  }

  update(instance: TempleInstanceState, tick: number, bossDefeated: boolean): void {
    for (const link of this.links) {
      const on = link.from === BOSS_DEFEATED ? bossDefeated : partActive(instance.parts[link.from], tick);
      link.lamp.material.color.copy(on ? LIT : DIM);
      if (link.line) link.line.material.color.copy(on ? LIT : DIM);
    }
    for (const ghost of this.ghosts) ghost.mesh.visible = !partActive(instance.parts[ghost.id], tick);
    for (const countdown of this.countdowns) {
      const part = instance.parts[countdown.id];
      const left = part?.kind === 'target-sigil' && part.lit && part.litUntilTick !== null ? (part.litUntilTick - tick) / countdown.ticks : 0;
      countdown.bar.visible = left > 0;
      countdown.bar.scale.x = Math.max(.02, Math.min(1, left));
    }
  }
}
