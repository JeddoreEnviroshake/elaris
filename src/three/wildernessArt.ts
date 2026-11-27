import * as THREE from 'three';
import type { GameState } from '../simulation/state';
import { wildernessBluffs, wildernessPlatforms } from '../content/wildernessLandforms';
import { isWildernessArea, geographyWaterDistance } from '../content/worldGeography';
import { platformContains } from '../content/templeElevation';
import { isRoadPosition } from '../content/roads';
import { isWithinTownPrecinct } from '../content/townBuildings';
import { wildernessWaterDistanceAt } from '../simulation/landscape';
import { naturalWaterGeometrySteps, silverfallCapGeometry, silverfallCliffGeometry } from './silverfallLandscapeGeometry';
import { REGIONAL_ART } from './regionalPalette';
import { styledWaterMaterial } from './quaterniusArt';
import { highlandKind, type HighlandFormationKind } from '../content/highlandFormations';
import { highlandMaterials } from './highlandMaterials';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hasRegionalHighlands, regionalHighlandPlan } from '../content/regionalHighlands';
import { CINDER_QUARRY_PREFIX } from '../content/cinderpostQuarry';
import { buildCinderQuarryArt } from './cinderpostQuarryArt';

export function* buildWildernessSteps(state: GameState, grass: THREE.Material): Generator<void, THREE.Group> {
  const root = new THREE.Group(); root.name = 'landscape.wilderness';
  if (!isWildernessArea(state.currentArea)) return root;
  const areaX = state.currentArea.x, areaY = state.currentArea.y, areaKey = state.currentArea.key;
  const rock = new THREE.MeshStandardMaterial({ color: state.currentArea.theme === 'marsh' ? 0x7c8874 : 0x92958a, roughness: 1, vertexColors: true });
  const stone = new THREE.MeshStandardMaterial({ color: 0x969c85, roughness: 1 });
  const platforms = wildernessPlatforms(state.seed, state.currentArea); let built = 0;
  const highlands = new Map<HighlandFormationKind, ReturnType<typeof highlandMaterials>>();
  const geology = hasRegionalHighlands(state.currentArea) ? regionalHighlandPlan(state.seed, state.currentArea).geology : 'mixed';
  const highlandBatches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const batch = (material: THREE.Material, geometry: THREE.BufferGeometry) => {
    const geometries = highlandBatches.get(material) ?? []; geometries.push(geometry); highlandBatches.set(material, geometries);
  };
  const stairs = platforms.filter(p => !p.outline);
  const steps = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stone, stairs.length);
  steps.name = 'wilderness.stone-steps'; steps.receiveShadow = true; let stepIndex = 0;
  const stepMatrix = new THREE.Matrix4();
  for (const p of platforms) {
    if (p.id.startsWith(CINDER_QUARRY_PREFIX)) continue;
    if (p.outline) {
      const kind = highlandKind(p.id);
      let materials = kind ? highlands.get(kind) : undefined;
      if (kind && !materials) { materials = highlandMaterials(kind, geology); highlands.set(kind, materials); }
      if (materials) {
        if (p.surfacePlane) {
          const cap = silverfallCapGeometry(p), flat = cap.toNonIndexed(); cap.dispose(); batch(materials.rock, flat);
          // Property clearings expose a cut face. Internal uncut facets share
          // their exact edge heights and need no hidden ground-to-top walls.
          if (p.id.includes(':')) batch(materials.rock, silverfallCliffGeometry(p));
        }
        else { batch(materials.rock, silverfallCliffGeometry(p)); batch(materials.cap, silverfallCapGeometry(p)); }
      } else {
        const face = new THREE.Mesh(silverfallCliffGeometry(p), rock); face.castShadow = face.receiveShadow = true; face.name = `wilderness.${p.id}`; root.add(face);
        const cap = new THREE.Mesh(silverfallCapGeometry(p), grass); cap.receiveShadow = true; cap.userData.sharedModelTextures = true; root.add(cap);
      }
    } else {
      stepMatrix.compose(new THREE.Vector3(p.x + p.w / 2, p.top / 2000, p.y + p.h / 2), new THREE.Quaternion(), new THREE.Vector3(p.w, p.top / 1000, p.h));
      steps.setMatrixAt(stepIndex++, stepMatrix);
    }
    if (++built % 8 === 0) yield;
  }
  for (const [material, geometries] of highlandBatches) {
    const geometry = mergeGeometries(geometries);
    geometries.forEach(g => g.dispose());
    if (!geometry) throw new Error(`Unable to merge ${material.name}`);
    const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = material.name; root.add(mesh);
  }
  for (const materials of highlands.values()) {
    if (!highlandBatches.has(materials.rock)) materials.rock.dispose();
    if (!highlandBatches.has(materials.cap)) materials.cap.dispose();
  }
  if (stepIndex) root.add(steps);
  if (state.currentArea.key === '-3,0') root.add(yield* buildCinderQuarryArt(state, platforms));
  const geometry = yield* naturalWaterGeometrySteps((x, z) => wildernessWaterDistanceAt(state.seed, state.currentArea, x, z));
  const palette = REGIONAL_ART[state.currentArea.theme].water;
  const waterMaterial = styledWaterMaterial(0xffffff, .96, undefined, palette), previous = waterMaterial.onBeforeCompile;
  const shallow = new THREE.Color(palette.shallow).toArray().join(','), deep = new THREE.Color(palette.deep).toArray().join(',');
  waterMaterial.onBeforeCompile = (shader, renderer) => {
    previous.call(waterMaterial, shader, renderer);
    shader.uniforms.uGeographyOffset = { value: new THREE.Vector2(areaX * 160, areaY * 160) };
    shader.vertexShader = `attribute float bankDistance; varying float vNaturalBank; uniform vec2 uGeographyOffset;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNaturalBank=bankDistance;')
      .replace('vWaterWorld = (modelMatrix * waterPosition).xz - uSlotOrigin;',
        'vWaterWorld = (modelMatrix * waterPosition).xz - uSlotOrigin + uGeographyOffset;');
    shader.fragmentShader = `varying float vNaturalBank;\n${shader.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
      float bankDepth=max(0.,-vNaturalBank);
      diffuseColor.rgb=mix(vec3(${shallow}),vec3(${deep}),smoothstep(.6,7.,bankDepth));
      float lace=(1.-smoothstep(.08,.55,bankDepth))*(.25+.1*sin(vWaterWorld.x*2.1+vWaterWorld.y*1.8-uStyledWaterTime*.45));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.76,.66),lace);
      diffuseColor.a*=smoothstep(0.,.12,bankDepth);`);
  };
  waterMaterial.customProgramCacheKey = () => `wilderness-water:${palette.deep}:v1`;
  const water = new THREE.Mesh(geometry.water, waterMaterial); water.position.y = -.022;
  water.name = 'wilderness.water-surface'; root.add(water);
  const bankMaterial = new THREE.MeshStandardMaterial({ color: state.currentArea.theme === 'marsh' ? 0x7d8770 : 0xb4aa8c, roughness: 1, transparent: true, depthWrite: false });
  bankMaterial.onBeforeCompile = shader => {
    shader.vertexShader = `attribute float bankDistance; varying float vNaturalBank; varying vec2 vBankUv;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNaturalBank=bankDistance; vBankUv=uv;');
    shader.fragmentShader = `varying float vNaturalBank; varying vec2 vBankUv;\n${shader.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
      float grit=fract(sin(dot(floor(vBankUv*160.),vec2(12.9898,78.233)))*43758.5453);
      diffuseColor.rgb*=mix(.68,1.,smoothstep(0.,1.5,vNaturalBank))*(.92+grit*.16);
      diffuseColor.a*=1.-smoothstep(1.,3.,vNaturalBank);`);
  };
  bankMaterial.customProgramCacheKey = () => 'wilderness-bank.v1';
  const bank = new THREE.Mesh(geometry.bank, bankMaterial); bank.position.y = -.055; bank.receiveShadow = true; bank.name = 'wilderness.riverbanks'; root.add(bank);
  // Low vegetation and cairns distinguish overlooks without adding new quests.
  const grassMaterial = new THREE.MeshStandardMaterial({ color: 0x7e8c59, roughness: 1 });
  const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(.1, .4, 3), grassMaterial, 240);
  const matrix = new THREE.Matrix4(); let count = 0;
  for (let z = 8; z < 154; z += 5) for (let x = 7; x < 154; x += 7) {
    const d = geographyWaterDistance(state.seed, areaX * 160 + x, areaY * 160 + z);
    if (d < .3 || d > 1.8 || count >= 240 || isWithinTownPrecinct(x * 16, z * 16, areaKey)
      || isRoadPosition(areaKey, x, z, 1) || state.currentArea.landClearingTiles?.includes(`${x},${z}`)) continue;
    matrix.makeTranslation(x, .18, z); tufts.setMatrixAt(count++, matrix);
  }
  for (const p of wildernessBluffs(state.seed, state.currentArea)) {
    if (p.formation || p.landmark) continue;
    const x = p.x + 15, z = p.y + (p.tiers === 3 ? 11 : 8), height = p.tiers * p.rise / 1000;
    if (!platforms.some(s => s.top === height * 1000 && platformContains(s, x + 3, z))) continue;
    for (let i = 0; i < 3; i++) {
      const cairn = new THREE.Mesh(new THREE.DodecahedronGeometry(.4 - i * .08), stone);
      cairn.position.set(x + 3, height + .2 + i * .3, z); cairn.scale.y = .55; root.add(cairn);
    }
  }
  tufts.count = count; tufts.name = 'wilderness.bank-reeds'; root.add(tufts);
  return root;
}
