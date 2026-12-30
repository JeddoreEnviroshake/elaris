import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { batchArchitecture } from '../../src/three/architectureBatch';
import { woodlandSurfaceData } from '../../src/three/woodlandSurface';
import { templeShore, templeShorePatches } from '../../src/three/templeShore';
import { WoodlandSky } from '../../src/three/woodlandSky';
import { TerrainRelief } from '../../src/three/terrainRelief';
import { meadowMaterial } from '../../src/three/townEntrance';
import { ELARIS_WATER_TEMPLE as lake, elarisAuthoredWaterAt } from '../../src/content/elarisWaters';
import { buildGroundCover, disposeGroundCover, understoryPlacements } from '../../src/three/woodlandUnderstory';
import { createInitialState } from '../../src/simulation/state';
import { townBuildingsInArea } from '../../src/content/townBuildings';
import { isRoadPosition } from '../../src/content/roads';
import { terrainAt } from '../../src/simulation/landscape';
import { createCreatureRig } from '../../src/three/characterRigs';
import { releaseArt, styledWaterMaterial, updateStyledWater, VegetationStream } from '../../src/three/quaterniusArt';
import { ContactShadows } from '../../src/three/sceneFinish';
import type { ModelLibrary } from '../../src/three/modelLibrary';

describe('woodland slice presentation', () => {
  afterEach(disposeGroundCover);

  it('uses the regional palette without a painted canvas and retains the surface mask', () => {
    const mask = new THREE.Texture();
    for (const theme of ['forest', 'mountain', 'meadow', 'thicket', 'marsh'] as const) {
      const material = meadowMaterial(0xffffff, mask, theme);
      expect(material.map).toBeNull();
      const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
      material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
      expect(shader.uniforms.uWoodlandSurface?.value).toBe(mask);
      material.dispose();
    }
    mask.dispose();
  });

  it('projects grass onto the relief before applying wind and player contact', () => {
    const group = new THREE.Group(), relief = new TerrainRelief();
    buildGroundCover(group, createInitialState(42), [new THREE.Vector3(5,-.075,9)], 'test');
    relief.dress(group);
    const mesh = group.children[0] as THREE.InstancedMesh;
    const material = mesh.material as THREE.Material;
    const shader = {...THREE.ShaderLib.standard,uniforms:{}} as Parameters<THREE.Material['onBeforeCompile']>[0];
    material.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
    const surface = shader.vertexShader.indexOf('reliefAt(reliefPosition.xz)');
    expect(surface).toBeGreaterThan(0);
    expect(shader.vertexShader.indexOf('vec2 bend=')).toBeGreaterThan(surface);
    releaseArt(group);
    relief.dispose();
  });
  it('keeps shoreline clusters in the shallows and clear of the shrine approach', () => {
    const patches = templeShorePatches();
    expect(patches).toEqual(templeShorePatches());
    expect(patches.some(p => p.rock)).toBe(true);
    expect(patches.some(p => !p.rock)).toBe(true);
    for (const {x,z} of patches) {
      expect(elarisAuthoredWaterAt(lake.tileX + Math.round(x), lake.tileY + Math.round(z))).toBe('shallow-water');
      expect(z > 0 && Math.abs(x) < 2.4).toBe(false);
    }
    const shore = templeShore();
    expect(shore.geometry.getAttribute('position').count / 3).toBeLessThan(3000);
    shore.geometry.dispose();
    (shore.material as THREE.Material).dispose();
  });

  it('wraps three ranges and keeps compass landmarks within the dome triangle budget', () => {
    const sky = new WoodlandSky();
    const geometry = sky.mesh.geometry;
    expect(geometry.index!.count / 3).toBeLessThanOrEqual(1216);
    const ridge = geometry.getAttribute('ridgeHeight');
    const last = geometry.parameters.widthSegments;
    expect(ridge.itemSize).toBe(3);
    const crest = (turn: number) => ridge.getX(Math.round(last * turn));
    expect(crest(0)).toBeGreaterThan(.23); // West needle
    expect(crest(.50)).toBeGreaterThan(.17); // East table
    expect(Math.min(crest(.725), crest(.77))).toBeGreaterThan(crest(.75) + .035);
    for (let i = 0; i < ridge.count; i += last + 1) {
      expect(ridge.getX(i)).toBe(ridge.getX(i+last));
      expect(ridge.getY(i)).toBe(ridge.getY(i+last));
      expect(ridge.getZ(i)).toBe(ridge.getZ(i+last));
    }
    sky.dispose();
  });

  it('keeps a tuft identical when a neighbouring placement drops out of the batch', () => {
    const state = createInitialState(42);
    const plant = new THREE.Vector3(22.4, -.075, 45);
    const sample = (points: THREE.Vector3[]) => {
      const group = new THREE.Group();
      buildGroundCover(group, state, points, 'test');
      const mesh = group.children[0] as THREE.InstancedMesh;
      const matrix = new THREE.Matrix4(), color = new THREE.Color();
      mesh.getMatrixAt(points.length - 1, matrix);
      mesh.getColorAt(points.length - 1, color);
      releaseArt(group);
      return { matrix, color };
    };
    expect(sample([plant])).toEqual(sample([new THREE.Vector3(), plant]));
  });

  it('freezes water motion while reflecting the changing horizon across both water paths', () => {
    const day = new THREE.Color(0xadcde3), night = new THREE.Color(0x182640);
    const surfaces = [styledWaterMaterial(0xffffff, 1), styledWaterMaterial(0xffffff, .98, new Uint8Array(160 * 160))];
    const uniforms = surfaces.map(surface => {
      const shader = { ...THREE.ShaderLib.basic, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
      surface.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
      return shader.uniforms;
    });
    try {
      updateStyledWater(2500, false, day);
      for (const u of uniforms) {
        expect(u.uStyledWaterTime!.value).toBe(2.5);
        expect(u.uWaterSky!.value).toEqual(day);
      }
      const sun = new THREE.Vector3(-.8,.6,0);
      updateStyledWater(3000, true, day, sun, 1, 0);
      for (const u of uniforms) {
        expect(u.uWaterSun!.value.x).toBe(-.8);
        expect(u.uWaterSun!.value.w).toBeGreaterThan(1);
        expect(u.uStyledWaterTime!.value).toBe(0);
      }
      updateStyledWater(4000, true, night, sun, 0, 1);
      for (const u of uniforms) {
        expect(u.uStyledWaterTime!.value).toBe(0);
        expect(u.uWaterSky!.value).toEqual(night);
        expect(u.uWaterSun!.value.w).toBe(0);
      }
    } finally {
      updateStyledWater(0, true, day);
      for (const surface of surfaces) {
        surface.userData.ownedTextures?.forEach((texture: THREE.Texture) => texture.dispose());
        surface.dispose();
      }
    }
  });

  it('shades the eaves and foot on the batch without painting the shared wall', () => {
    const root = new THREE.Group();
    const source = new THREE.BoxGeometry(1, 3, .2, 1, 2, 1);
    const material = new THREE.MeshStandardMaterial();
    material.name = 'MI_Plaster';
    const wall = new THREE.Mesh(source, material);
    wall.userData.sharedModelGeometry = true;
    wall.position.y = 1.5;
    root.add(wall);
    expect(batchArchitecture(root, 3)).toHaveLength(1);
    const mesh = root.children[0] as THREE.Mesh;
    const color = mesh.geometry.getAttribute('color');
    const position = mesh.geometry.getAttribute('position');
    expect(source.hasAttribute('color')).toBe(false);
    expect(material.vertexColors).toBe(true);
    expect(color.array).toBeInstanceOf(Uint8Array);
    expect(color.normalized).toBe(true);
    expect(color.count).toBe(source.index!.count);
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) === 1.5) expect(color.getX(i)).toBeGreaterThan(.85);
      else expect(color.getX(i)).toBeLessThan(.8);
    }
    releaseArt(root);
    source.dispose();
  });

  it('bakes matching wall modules and instances while preserving transforms, source geometry and hinges', () => {
    const world = new THREE.Group(), shell = new THREE.Group(), namedModule = new THREE.Group();
    world.position.set(50, 0, 70); world.rotation.y = .4;
    world.add(shell); shell.add(namedModule); namedModule.position.x = 2;
    const geometry = new THREE.BoxGeometry(1, 2, .2), original = geometry.getAttribute('position').array.slice();
    const material = new THREE.MeshStandardMaterial({ color: 0x887766 }); material.name = 'shared-plaster';
    const wall = new THREE.InstancedMesh(geometry, material, 2);
    wall.userData.sharedModelGeometry = true;
    wall.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 1, 0));
    wall.setMatrixAt(1, new THREE.Matrix4().makeTranslation(2, 1, 0)); namedModule.add(wall);
    const mirrored = new THREE.Mesh(geometry, material.clone());
    mirrored.userData.sharedModelGeometry = true; mirrored.scale.x = -1; mirrored.position.set(0, 1, 0); shell.add(mirrored);
    const hinge = new THREE.Group(); hinge.rotation.y = .7; world.add(hinge);
    hinge.add(new THREE.Mesh(geometry, material.clone()));
    world.updateMatrixWorld(true);
    const before = new THREE.Box3().setFromObject(shell);
    const retained = batchArchitecture(shell);
    expect(retained).toHaveLength(1);
    const baked = shell.children.find(child => child instanceof THREE.Mesh) as THREE.Mesh;
    expect(baked.geometry.getAttribute('position').count).toBe(108);
    expect(new THREE.Box3().setFromObject(shell).min.distanceTo(before.min)).toBeLessThan(1e-5);
    expect(new THREE.Box3().setFromObject(shell).max.distanceTo(before.max)).toBeLessThan(1e-5);
    expect(geometry.getAttribute('position').array).toEqual(original);
    expect(hinge.children).toHaveLength(1); expect(hinge.rotation.y).toBe(.7);
    expect(namedModule.parent).toBe(shell);
    const vertices = baked.geometry.getAttribute('position'), normal = baked.geometry.getAttribute('normal');
    for (let i = 0; i < vertices.count; i += 3) {
      const a = new THREE.Vector3().fromBufferAttribute(vertices, i);
      const b = new THREE.Vector3().fromBufferAttribute(vertices, i + 1).sub(a);
      const c = new THREE.Vector3().fromBufferAttribute(vertices, i + 2).sub(a);
      expect(b.cross(c).dot(new THREE.Vector3().fromBufferAttribute(normal, i))).toBeGreaterThan(0);
    }
    releaseArt(world); geometry.dispose();
  });

  it('keeps different roof finishes in independent batches', () => {
    const shell = new THREE.Group();
    for (const color of [0x887755, 0x447766]) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color }));
      mesh.userData.sharedModelGeometry = true; shell.add(mesh);
    }
    expect(batchArchitecture(shell)).toHaveLength(2); releaseArt(shell);
  });

  it('samples continuous road verges without changing the semantic road or world state', () => {
    const data = woodlandSurfaceData('0,0', 320);
    const sample = (x: number, z: number) => data[(Math.floor(z * 2) * 320 + Math.floor(x * 2)) * 4]!;
    const bank = (z: number) => data[(Math.floor(z * 2) * 320 + 49) * 4 + 2]!;
    expect(bank(42.5)).toBeGreaterThan(bank(44));
    expect(bank(46)).toBe(0);
    expect(bank(85)).toBe(0);
    expect(sample(40, 85)).toBeGreaterThan(200);
    expect(sample(40, 88)).toBeLessThan(100);
    expect(sample(40, 89)).toBe(0);
    expect(sample(82, 84)).toBe(255);
    expect(isRoadPosition('0,0', 40, 85)).toBe(true);
  });

  it('keeps regional wheel wear inside the road and away from the area seam', () => {
    const data = woodlandSurfaceData('1,0', 320);
    const shade = (x: number, z: number) => data[(Math.floor(z * 2) * 320 + Math.floor(x * 2)) * 4 + 1]!;
    for (const x of [15, 29, 40]) {
      expect(shade(x, 84.25)).toBeGreaterThan(shade(x, 84.75));
      expect(shade(x, 85.75)).toBeGreaterThan(shade(x, 85.25));
      expect(shade(x, 83.25)).toBe(0);
      expect(shade(x, 86.75)).toBe(0);
    }
    expect(shade(0, 84.25)).toBe(0);
    expect(shade(159, 85.75)).toBe(0);
  });

  it('shares the tuft across cells without inheriting inflated bounds or disposing a neighbour', () => {
    const state = createInitialState(42), relief = new TerrainRelief();
    const build = () => {
      const root = new THREE.Group();
      buildGroundCover(root, state, [new THREE.Vector3(9, 0, 5), new THREE.Vector3(8, 0, 4)], 'regional.ground-cover.elaris');
      return root.children[0] as THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    };
    const a = build();
    relief.dress(a);
    const b = build();
    expect(b.geometry).toBe(a.geometry);
    expect(b.material).toBe(a.material);
    expect(b.material.emissiveMap).toBeNull();
    expect(b.boundingSphere).toEqual(a.boundingSphere);
    expect(b.instanceMatrix).not.toBe(a.instanceMatrix);
    let releases = 0;
    let cellReleases = 0;
    a.addEventListener('dispose', () => { cellReleases++; });
    b.addEventListener('dispose', () => { cellReleases++; });
    a.geometry.addEventListener('dispose', () => { releases++; });
    a.material.addEventListener('dispose', () => { releases++; });
    releaseArt(a);
    expect(cellReleases).toBe(1);
    releaseArt(b);
    expect(cellReleases).toBe(2);
    expect(releases).toBe(0);
    disposeGroundCover();
    expect(releases).toBe(2);
    relief.dispose();
  });

  it('authors stable undergrowth clear of roads, water and saved structure footprints', () => {
    const state = createInitialState(42), before = JSON.stringify(state);
    const footprints = [...townBuildingsInArea('0,0').map(b => b.footprint), { tileX: 43, tileY: 75, tilesWide: 4, tilesHigh: 4 }];
    const plants = understoryPlacements(state, footprints);
    expect(plants).toEqual(understoryPlacements(state, footprints));
    expect(plants.length).toBeGreaterThan(300); expect(plants.length).toBeLessThan(2000);
    for (const plant of plants) {
      expect(isRoadPosition('0,0', plant.x, plant.z, .6)).toBe(false);
      expect(terrainAt(state.seed, state.currentArea, Math.floor(plant.x), Math.floor(plant.z))).toBe('ground');
      for (const f of footprints) expect(plant.x >= f.tileX - .7 && plant.x <= f.tileX + f.tilesWide + .7
        && plant.z >= f.tileY - .7 && plant.z <= f.tileY + f.tilesHigh + .7).toBe(false);
    }
    expect(JSON.stringify(state)).toBe(before);
  });

  it('keeps the detailed Tuftle inside the existing character rendering budget', () => {
    const rig = createCreatureRig('tuftle'); let surfaces = 0, triangles = 0;
    rig.root.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      surfaces++; triangles += (child.geometry.index?.count ?? child.geometry.getAttribute('position').count) / 3;
    });
    expect(surfaces).toBeLessThanOrEqual(12); expect(triangles).toBeLessThan(8000);
    expect(rig.root.getObjectByName('expressive-eyes')).toBeDefined(); releaseArt(rig.root);
  });

  it('uploads four floats per moving shadow and follows the rendered wildlife pose on hills', () => {
    const state = createInitialState(42), shadows = new ContactShadows();
    shadows.syncResources(state.resourceNodes); shadows.update(state);
    const footprints = shadows.mesh.geometry.getAttribute('footprint') as THREE.InstancedBufferAttribute;
    const dynamicOffset = state.resourceNodes.filter(n => n.hp > 0).length * 4;
    const stationary = footprints.array.slice(0, dynamicOffset);
    expect(footprints.itemSize).toBe(4);
    expect(footprints.array.byteLength).toBe(16_384);
    const wildlife = new THREE.Group(); wildlife.position.set(4, 0, 6);
    wildlife.userData.speciesId = 'glade-stag';
    shadows.update(state, [], { x: state.player.x + 3, y: state.player.y }, [{ root: wildlife }]);
    expect(footprints.array.slice(0, dynamicOffset)).toEqual(stationary);
    expect(footprints.updateRanges).toEqual([{ start: dynamicOffset, count: 8 }]);
    expect(footprints.getX(dynamicOffset / 4 + 1)).toBe(4);
    expect(footprints.getY(dynamicOffset / 4 + 1)).toBe(6);
    const first = dynamicOffset / 4;
    expect(footprints.getZ(first + 1)).toBe(0);
    const stagLength = footprints.getW(first + 1);
    wildlife.rotation.y = Math.PI / 2;
    shadows.update(state, [wildlife], state.player, [], undefined, undefined, 'glade-stag', wildlife.quaternion);
    // A ridden stag replaces the player shadow. A companion turns with its rig.
    expect(shadows.mesh.geometry.instanceCount).toBe(first + 2);
    expect(stagLength).toBeGreaterThan(1.8);
    for (const i of [first, first + 1]) {
      expect(footprints.getZ(i)).toBeCloseTo(stagLength);
      expect(footprints.getW(i)).toBeCloseTo(0);
    }
    // Blender raiders share the draw; the sculpted Hollow carry their own patch.
    const before = shadows.mesh.geometry.instanceCount, sculpted = new THREE.Group(), hidden = new THREE.Group();
    sculpted.userData.hollow = true; hidden.visible = false;
    shadows.update(state, [hidden], state.player, [{ root: wildlife }, { root: hidden }], undefined,
      [wildlife, sculpted, hidden].map(root => ({ rig: { root, kindId: 'scavenger' as const } })));
    expect(shadows.mesh.geometry.instanceCount).toBe(before + 1);
    state.resourceNodes.find(n => n.hp > 0)!.hp = 0;
    shadows.syncResources(state.resourceNodes); shadows.update(state);
    expect(footprints.updateRanges[0]?.start).toBe(0);
    const relief = new TerrainRelief();
    relief.dress(shadows.mesh);
    const material = shadows.mesh.material;
    const shader = {vertexShader: material.vertexShader, fragmentShader: material.fragmentShader, uniforms: {}} as Parameters<THREE.Material['onBeforeCompile']>[0];
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    expect(shader.vertexShader).toContain('reliefAt(reliefPosition.xz)');
    shadows.mesh.geometry.dispose(); material.dispose(); relief.dispose();
  });

  it('reuses streamed planting when backtracking and bounds its retained cells', async () => {
    const models = { instantiateBatch: async () => new THREE.Group() } as unknown as ModelLibrary;
    const stream = new VegetationStream(models, createInitialState(42), []);
    stream.update(84, 84);
    const original = stream.root.getObjectByName('vegetation:6,6')!.uuid;
    stream.update(96, 84); expect(stream.root.children).toHaveLength(9);
    expect(stream.root.getObjectByName('vegetation:6,6')).toBeUndefined();
    stream.update(84, 84); expect(stream.root.getObjectByName('vegetation:6,6')!.uuid).toBe(original);
    for (let i = 0; i < 20; i++) {
      stream.update(i * 12, 84); expect(stream.root.children).toHaveLength(9);
      expect(stream.residentCellCount).toBeLessThanOrEqual(21);
    }
    await Promise.resolve(); stream.retire(); releaseArt(stream.root);
    expect(stream.residentCellCount).toBe(0);
  });
});
