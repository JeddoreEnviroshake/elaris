import * as THREE from 'three';
import { WORLD_TILES } from '../config/platform';
import { Sculpt } from './characterSculpt';
import type { ModelLibrary } from './modelLibrary';
import { disposeSharedMaterial, shareMaterial } from './sharedMaterials';
import { HEIGHT_RANGE } from './terrainRelief';

/** A growing plant, a growing berry bush, or the stub either leaves when it is picked clean. */
export type PlantForm = 'plant' | 'berry-bush' | 'cut';

/** Berry-bush height, so a harvestable plant stands well clear of the smaller
 * decorative ferns that share its model. */
const PLANT_HEIGHT = .88;
/** Tiles along one side of a batch. Ferns and stubs are a few dozen triangles,
 * so an area draws them all at once. A bush has 1,500: leave out what is far behind. */
const CELL: Record<PlantForm, number> = { plant: WORLD_TILES, 'berry-bush': 40, cut: WORLD_TILES };

interface PlantPart { readonly name: string; readonly geometry: THREE.BufferGeometry; readonly material: THREE.Material;
  readonly depth: THREE.Material; readonly receiveShadow: boolean;
  /** Turns with its plant. Berries hang the same way round on every bush. */
  readonly turns: boolean }

/**
 * Each plant tilts slowly about its own foot, out of step with its neighbours.
 * The instance matrix is a turn and a place, so its place is the foot, and the
 * tilt is carried back into the plant's own space: hills and shadows then
 * follow as they do for anything else.
 */
const TILT = `uniform vec2 uPlantSway;
  mat3 plantTilt() {
    float tilt=uPlantSway.y*sin(uPlantSway.x+instanceMatrix[3].x*.7+instanceMatrix[3].z*.4);
    float c=cos(tilt), s=sin(tilt);
    mat3 turn=mat3(instanceMatrix);
    return transpose(turn)*mat3(c,s,0., -s,c,0., 0.,0.,1.)*turn;
  }
`;

/** What harvestable plants look like, shared by every area for the session. */
export class PlantArt {
  /** One of every loaded part, never drawn: compiled behind the loading cover
   * so that the first picked plant does not wait for a shader. */
  readonly warmup = Object.assign(new THREE.Group(), { name: 'warm.plants' });
  /** Where the slow swing has got to, and how far it goes, in radians. */
  readonly sway = { value: new THREE.Vector2() };
  private readonly forms = new Map<PlantForm, readonly PlantPart[]>();
  private readonly loading = new Map<PlantForm, Promise<boolean>>();
  private readonly berries: PlantPart;
  private disposed = false;

  constructor(private readonly models: Pick<ModelLibrary, 'instantiate'>) {
    this.berries = this.part(berryCluster(), new THREE.Matrix4(), false);
    const stub = new THREE.Mesh(new THREE.DodecahedronGeometry(.25), new THREE.MeshStandardMaterial({ color: 0x7c7242, roughness: 1 }));
    stub.name = 'plant.stub'; stub.scale.y = .35; stub.position.y = .08; stub.updateMatrix();
    this.forms.set('cut', [this.part(stub, stub.matrix, false)]);
  }

  /** Still under reduced motion: the swing holds where it was. */
  breathe(time: number): void { this.sway.value.set(time * .00075 % (Math.PI * 2), .025); }

  parts(form: PlantForm): readonly PlantPart[] | undefined { return this.forms.get(form); }

  /** Both growing plants, whether or not this area has them: a bush first met
   * on a walk is then already loaded and compiled. */
  async ready(): Promise<void> { await Promise.all([this.load('plant'), this.load('berry-bush')]); }

  /** False when the model could not be fetched; asking again tries again. */
  load(form: PlantForm): Promise<boolean> {
    if (this.forms.has(form)) return Promise.resolve(true);
    let pending = this.loading.get(form);
    if (!pending) {
      const key = form === 'plant' ? 'entrance.fern' : 'entrance.bush';
      pending = this.models.instantiate(key, { targetHeight: PLANT_HEIGHT }).then(model => {
        if (this.disposed) return false;
        model.updateMatrixWorld(true);
        const parts: PlantPart[] = [];
        model.traverse(child => { if (child instanceof THREE.Mesh) parts.push(this.part(child, child.matrixWorld, true)); });
        this.forms.set(form, form === 'berry-bush' ? [...parts, this.berries] : parts);
        return true;
      }).catch((error: unknown) => {
        console.warn(`[3d] Unable to load ${key}; its plants stay hidden.`, error);
        return false;
      }).finally(() => this.loading.delete(form));
      this.loading.set(form, pending);
    }
    return pending;
  }

  /** The model's own size and place go into a copy of its geometry, which
   * leaves the instance matrix as nothing but the plant's turn and foot. */
  private part(mesh: THREE.Mesh, place: THREE.Matrix4, turns: boolean): PlantPart {
    const geometry = mesh.geometry.clone().applyMatrix4(place);
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    const part: PlantPart = { name: mesh.name || 'plant.leaves', geometry, turns, receiveShadow: mesh.receiveShadow,
      material: shareMaterial(this.swaying(mesh.material as THREE.Material)), depth: shareMaterial(this.swaying(depth)) };
    this.warmup.add(partMesh(part, 1));
    return part;
  }

  private swaying(material: THREE.Material): THREE.Material {
    material.onBeforeCompile = shader => {
      shader.uniforms.uPlantSway = this.sway;
      shader.vertexShader = TILT + shader.vertexShader
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal=plantTilt()*objectNormal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed=plantTilt()*transformed;');
    };
    material.customProgramCacheKey = () => 'plant-sway-v1';
    return material;
  }

  dispose(): void {
    this.disposed = true;
    // Textures belong to the model library.
    for (const { geometry, material, depth } of new Set([this.berries, ...[...this.forms.values()].flat()])) {
      geometry.dispose(); disposeSharedMaterial(material); disposeSharedMaterial(depth);
    }
    for (const mesh of this.warmup.children) (mesh as THREE.InstancedMesh).dispose();
    this.forms.clear(); this.warmup.clear();
  }
}

function berryCluster(): THREE.Mesh {
  const sculpt = new Sculpt('compact');
  for (const [x, y, z] of [[-0.24, 0.55, 0.3], [0.2, 0.7, 0.15], [0.32, 0.48, -0.22], [-0.18, 0.72, -0.25]] as const) {
    sculpt.add(new THREE.SphereGeometry(.085, 8, 6), 0xa94d55, [x, y, z]);
    sculpt.add(new THREE.SphereGeometry(.021, 6, 4), 0xd89c83, [x - .025, y + .04, z + .057]);
    sculpt.leaf([x, y + .06, z], [x + .065, y + .14, z + .02], .035, 0x687e48, .015);
  }
  return sculpt.finish(new THREE.Group(), 'berries.fruit-and-calyxes', .55);
}

function partMesh(part: PlantPart, capacity: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(part.geometry, part.material, capacity);
  mesh.name = part.name; mesh.castShadow = true; mesh.receiveShadow = part.receiveShadow;
  mesh.customDepthMaterial = part.depth;
  mesh.userData.sharedModelGeometry = mesh.userData.sharedModelTextures = true;
  return mesh;
}

interface Plant { readonly x: number; readonly z: number; readonly turn: number }
interface Batch { readonly form: PlantForm; readonly plants: Map<string, Plant>; meshes: THREE.InstancedMesh[]; capacity: number; changed: boolean }

/** One area's harvestable plants. They stream in, get picked and grow back one at a time. */
export class PlantBatches {
  readonly root = Object.assign(new THREE.Group(), { name: 'resources.plants' });
  private readonly batches = new Map<string, Batch>();
  private readonly homes = new Map<string, Batch>();
  private dirty = false;
  private disposed = false;

  constructor(private readonly art: PlantArt) {}

  /** Growing plants shown, for the renderer's model count. */
  get models(): number {
    let count = 0;
    for (const { form, plants, meshes } of this.batches.values()) if (form !== 'cut' && meshes.length) count += plants.size;
    return count;
  }

  add(id: string, form: PlantForm, plant: Plant): void {
    this.remove(id);
    const size = CELL[form], key = `${form}:${Math.floor(plant.x / size)},${Math.floor(plant.z / size)}`;
    let batch = this.batches.get(key);
    if (!batch) { batch = { form, plants: new Map(), meshes: [], capacity: 0, changed: true }; this.batches.set(key, batch); }
    batch.plants.set(id, plant); this.homes.set(id, batch);
    batch.changed = this.dirty = true;
  }

  remove(id: string): void {
    const batch = this.homes.get(id);
    if (!batch) return;
    this.homes.delete(id); batch.plants.delete(id);
    batch.changed = this.dirty = true;
  }

  /** Write the batches whose plants changed. One whose model is still loading is written when it arrives. */
  sync(): void {
    if (!this.dirty) return;
    this.dirty = false;
    const waiting = new Set<PlantForm>();
    for (const [key, batch] of this.batches) {
      if (!batch.changed) continue;
      if (!batch.plants.size) { this.release(batch); this.batches.delete(key); continue; }
      const parts = this.art.parts(batch.form);
      if (!parts) { waiting.add(batch.form); continue; }
      batch.changed = false;
      this.write(batch, parts);
    }
    for (const form of waiting) void this.art.load(form).then(loaded => {
      if (!loaded || this.disposed) return;
      this.dirty = true; this.sync();
    });
  }

  private write(batch: Batch, parts: readonly PlantPart[]): void {
    if (batch.capacity < batch.plants.size) {
      this.release(batch);
      batch.capacity = 2 ** Math.ceil(Math.log2(batch.plants.size));
      batch.meshes = parts.map(part => partMesh(part, batch.capacity));
      this.root.add(...batch.meshes);
    }
    batch.meshes.forEach((mesh, index) => {
      let count = 0;
      for (const { x, z, turn } of batch.plants.values())
        mesh.setMatrixAt(count++, PLACE.makeRotationY(parts[index]!.turns ? turn : 0).setPosition(x, 0, z));
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere();
      // The hills lift instances after this sphere is measured.
      mesh.boundingSphere!.radius += HEIGHT_RANGE;
    });
  }

  private release(batch: Batch): void {
    for (const mesh of batch.meshes) { mesh.removeFromParent(); mesh.dispose(); }
    batch.meshes = []; batch.capacity = 0;
  }

  dispose(): void {
    this.disposed = true;
    for (const batch of this.batches.values()) this.release(batch);
    this.batches.clear(); this.homes.clear();
  }
}

const PLACE = new THREE.Matrix4();
