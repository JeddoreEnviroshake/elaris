import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { millPlot, millYaw, type MillSite } from '../content/verdantMill';
import { windmillModel } from './shopModels';

// One static draw for an unavailable GLB and for the distant neighbour before
// Verdant starts streaming. No requests for new textures or lights.
function silhouette() {
  const parts: THREE.BufferGeometry[] = [];
  function piece(shape: THREE.BufferGeometry, tint: number) {
    const color = new THREE.Color(tint);
    const data = new Float32Array(shape.getAttribute('position').count * 3);
    for (let i = 0; i < data.length; i += 3) color.toArray(data, i);
    shape.setAttribute('color', new THREE.BufferAttribute(data, 3));
    parts.push(shape);
  }
  piece(new THREE.CylinderGeometry(1.55, 2.46, 8.98, 12).translate(0, 4.25, 0), 0xe4c794);
  piece(new THREE.CylinderGeometry(2.95, 2.95, .2, 12).translate(0, 4.23, 0), 0x875031);
  piece(new THREE.ConeGeometry(2, 2.22, 12).translate(0, 9.85, 0), 0x27716b);
  piece(new THREE.BoxGeometry(.54, .54, 1.8).translate(0, 8.2, 2.18), 0x673d23);
  for (let i = 0; i < 4; i++) {
    const a = .46 + i * Math.PI / 2;
    piece(new THREE.BoxGeometry(1.1, 4.12, .1).translate(.57, 3.5, 0).rotateZ(a).translate(0, 8.2, 3.55), 0xffefcd);
    piece(new THREE.BoxGeometry(.17, 5.66, .16).translate(0, 2.83, 0).rotateZ(a).translate(0, 8.2, 3.55), 0x673d23);
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true }));
  mesh.name = 'mill.silhouette';
  return mesh;
}

// The Blender export bakes tower and sails together. Keep that single draw.
// The canvas and spokes are beyond the gallery at z=3.1. The only tower
// vertices past that plane are the two ends of the short iron axle's rim.
export function animateMill(root: THREE.Object3D, seconds: () => number) {
  const turn = { value: new THREE.Vector3(1,0,1) };
  const patched = new Set<THREE.Material>();
  root.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const material: THREE.Material = mesh.material;
    mesh.onBeforeRender = () => {
      const angle = seconds() * .46;
      turn.value.set(Math.cos(angle), Math.sin(angle), mesh.scale.x);
    };
    if (patched.has(material)) return;
    patched.add(material);
    const original = material.onBeforeCompile, key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      original.call(material,shader,renderer);
      shader.uniforms.uMill = turn;
      shader.vertexShader = 'uniform vec3 uMill;\n' + shader.vertexShader
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          vec3 hub = position*uMill.z - vec3(0.,8.2,0.);
          bool sail = hub.z > 3.1 && !(abs(hub.z-3.48)<.002 && length(hub.xy)<.31);
          mat2 rotor = mat2(uMill.x,uMill.y,-uMill.y,uMill.x);
          if (sail) objectNormal.xy = rotor * objectNormal.xy;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          if (sail) transformed.xy = (rotor * hub.xy + vec2(0.,8.2))/uMill.z;`);
    };
    material.customProgramCacheKey = () => key + ':verdant-sails';
  });
}

export function verdantMillArt(site: MillSite, seconds?: () => number) {
  const plot = millPlot(site);
  const root = windmillModel() ?? silhouette();
  if (seconds) animateMill(root,seconds);
  root.name = 'landmark.verdant-windmill';
  root.position.set(plot.x, 0, plot.z);
  root.rotation.y = millYaw(plot);
  return root;
}
