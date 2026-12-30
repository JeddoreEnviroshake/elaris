import * as THREE from 'three';
import { TILE_SIZE } from '../config/platform';
import type { AreaThemeId, ResourceNodeState } from '../simulation/state';
import { releaseArt } from './quaterniusArt';
import { REGIONAL_ART } from './regionalPalette';

/** Match the meadow surface, rather than leaving imported models above it. */
export const RESOURCE_GROUND_Y = -.08;
export const TREE_BASE_Y = RESOURCE_GROUND_Y - .025;
export const ROCK_BASE_Y = RESOURCE_GROUND_Y - .10;

const OAK_LITTER = [0x63452c, 0xc19b40, 0x958637, 0xa26027, 0x99814a];

/** Roots, litter and soft soil/moss patches share three instanced draws. */
export class ResourceGrounding {
  readonly root = new THREE.Group();
  private signature = '';

  constructor() { this.root.name = 'resources.ground-contact'; }

  sync(nodes: readonly ResourceNodeState[],theme:AreaThemeId='elaris'): void {
    const grounded = nodes.filter(node => node.hp > 0 && ['tree', 'stone', 'metal'].includes(node.kind));
    const signature = `${theme}|${grounded.map(node => `${node.id}:${node.kind}:${node.x}:${node.y}`).join('|')}`;
    const palette=REGIONAL_ART[theme];
    if (signature === this.signature) return;
    this.signature = signature;
    releaseArt(this.root);
    this.root.clear();
    if (!grounded.length) return;

    const soil = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, depthWrite: false });
    soil.onBeforeCompile = shader => {
      shader.vertexShader = `varying vec2 vContactUv;\n${shader.vertexShader}`
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvContactUv = uv;');
      shader.fragmentShader = `varying vec2 vContactUv;\n${shader.fragmentShader}`
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 p=(vContactUv-.5)*2.;
          float angle=atan(p.y,p.x);
          float edge=length(p)+.06*sin(angle*5.)+.035*sin(angle*9.);
          diffuseColor.a *= (1.-smoothstep(.42,1.,edge))*.66;`);
    };
    soil.customProgramCacheKey = () => 'resource-soil-v1';
    const patches = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), soil, grounded.length);
    patches.name = 'resources.soil-and-moss';
    patches.receiveShadow = true;
    const trees = grounded.filter(node => node.kind === 'tree');
    const roots = new THREE.InstancedMesh(new THREE.CylinderGeometry(.025, .11, 1, 5),
      new THREE.MeshStandardMaterial({ color: 0x67513a, roughness: 1 }), trees.length * 4);
    roots.name = 'resources.exposed-roots';
    roots.receiveShadow = true;
    const flowers = theme === 'elaris' ? trees.length * 2 : 0;
    const litter = new THREE.InstancedMesh(theme === 'elaris' ? new THREE.IcosahedronGeometry(1, 0) : new THREE.DodecahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), grounded.length * 5 + flowers);
    litter.name = 'resources.leaves-and-scree';
    litter.receiveShadow = true;
    const transform = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    let rootIndex = 0, bloom = grounded.length * 5;
    grounded.forEach((node, index) => {
      const x = node.x / TILE_SIZE, z = node.y / TILE_SIZE;
      const phase = x * 1.73 + z * 2.91;
      const tree = node.kind === 'tree';
      transform.position.set(x, RESOURCE_GROUND_Y + .006, z);
      transform.rotation.set(0, phase, 0);
      transform.scale.set(tree ? 2.5 : 1.9, 1, tree ? 2.1 : 1.6);
      transform.updateMatrix(); patches.setMatrixAt(index, transform.matrix);
      patches.setColorAt(index, new THREE.Color(tree ? palette.soil : palette.ground[0]));
      if (tree) for (let j = 0; j < 4; j++) {
        const angle = phase + j * Math.PI / 2;
        const start = new THREE.Vector3(x + Math.cos(angle) * .09, RESOURCE_GROUND_Y + .13, z + Math.sin(angle) * .09);
        const end = new THREE.Vector3(x + Math.cos(angle) * .64, RESOURCE_GROUND_Y - .025, z + Math.sin(angle) * .64);
        // The broad end meets the trunk; the narrow tip disappears into soil.
        const direction = end.clone().sub(start);
        transform.position.copy(start).add(end).multiplyScalar(.5);
        transform.quaternion.setFromUnitVectors(up, direction.clone().normalize());
        transform.scale.set(1, direction.length(), 1);
        transform.updateMatrix(); roots.setMatrixAt(rootIndex++, transform.matrix);
      }
      if (tree && flowers) {
        // Pair a low leaf tuft with a blossom, in the same batch as scree.
        const px = x + Math.cos(phase + 1.4) * .86, pz = z + Math.sin(phase + 1.4) * .86;
        transform.rotation.set(.15, phase, 0);
        transform.position.set(px, RESOURCE_GROUND_Y + .095, pz);
        transform.scale.set(.065, .155, .09);
        transform.updateMatrix(); litter.setMatrixAt(bloom, transform.matrix);
        litter.setColorAt(bloom++, new THREE.Color(0x50743a));
        transform.position.y += .146;
        transform.scale.set(.105, .056, .10);
        transform.updateMatrix(); litter.setMatrixAt(bloom, transform.matrix);
        litter.setColorAt(bloom++, new THREE.Color(Math.sin(phase) > 0 ? 0xffbd48 : 0xdc98bd));
      }
      for (let j = 0; j < 5; j++) {
        const angle = phase + j * 2.4;
        const distance = .42 + (Math.sin(phase + j * 7) * .5 + .5) * .47;
        transform.position.set(x + Math.cos(angle) * distance, RESOURCE_GROUND_Y + .012, z + Math.sin(angle) * distance);
        transform.rotation.set(0, angle, 0);
        if (tree && theme === 'elaris') transform.scale.set(j === 0 ? .24 : .13, .016, j === 0 ? .025 : .065);
        else transform.scale.set(tree ? .095 : .075, tree ? .012 : .035, .045);
        transform.updateMatrix(); litter.setMatrixAt(index * 5 + j, transform.matrix);
        litter.setColorAt(index * 5 + j, new THREE.Color(tree && theme === 'elaris' ? OAK_LITTER[j]! :
          tree ? j % 2 ? palette.foliage[0] : palette.soil : 0x7b8070));
      }
    });
    this.root.add(patches, roots, litter);
  }

  dispose(): void { releaseArt(this.root); this.root.clear(); }
}
