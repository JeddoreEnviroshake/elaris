import * as THREE from 'three';
import type { GameState } from '../simulation/state';
import { wildernessBluffs, wildernessPlatforms } from '../content/wildernessLandforms';
import { isWildernessArea, geographyHash, geographyWaterDistance } from '../content/worldGeography';
import { isStillwaterCausewayArea } from '../content/stillwaterCauseway';
import { SHORE } from './biomeTerrain';
import { platformContains } from '../content/templeElevation';
import { isRoadPosition } from '../content/roads';
import { isWithinTownPrecinct } from '../content/townBuildings';
import { wildernessWaterDistanceAt } from '../simulation/landscape';
import { naturalWaterGeometrySteps, silverfallCapGeometry, silverfallCliffGeometry } from './silverfallLandscapeGeometry';
import { REGIONAL_ART } from './regionalPalette';
import { styledWaterMaterial } from './quaterniusArt';
import { highlandKind, type HighlandFormationKind } from '../content/highlandFormations';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { highlandMaterials, weatherStone } from './highlandMaterials';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hasRegionalHighlands, regionalHighlandPlan } from '../content/regionalHighlands';
import { CINDER_QUARRY_PREFIX } from '../content/cinderpostQuarry';
import { buildCinderQuarryArt } from './cinderpostQuarryArt';

export function* buildWildernessSteps(state: GameState, grass: THREE.Material): Generator<void, THREE.Group> {
  const root = new THREE.Group(); root.name = 'landscape.wilderness';
  if (!isWildernessArea(state.currentArea)) return root;
  const areaX = state.currentArea.x, areaY = state.currentArea.y, areaKey = state.currentArea.key;
  const rock = new THREE.MeshStandardMaterial({ color: state.currentArea.theme === 'marsh' ? 0x7c8874 : 0x92958a, roughness: 1, vertexColors: true });
  weatherStone(rock, 0x544e42, 4.6);
  // A single triangle spanning the bluff would cut straight through its hill.
  const subdivide = new TessellateModifier(1.45, 13);
  const conform = (source: THREE.BufferGeometry) => {
    const result = subdivide.modify(source);
    source.dispose();
    return result;
  };
  const stone = new THREE.MeshStandardMaterial({ color: 0x969c85, roughness: 1 });
  const platforms = wildernessPlatforms(state.seed, state.currentArea); let built = 0;
  const highlands = new Map<HighlandFormationKind, ReturnType<typeof highlandMaterials>>();
  const geology = hasRegionalHighlands(state.currentArea) ? regionalHighlandPlan(state.seed, state.currentArea).geology : 'mixed';
  const highlandBatches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const batch = (material: THREE.Material, geometry: THREE.BufferGeometry) => {
    const geometries = highlandBatches.get(material) ?? []; geometries.push(geometry); highlandBatches.set(material, geometries);
  };
  const stairs = platforms.filter(p => !p.outline);
  const steps = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1, 4), stone, stairs.length);
  steps.name = 'wilderness.stone-steps'; steps.receiveShadow = true; let stepIndex = 0;
  const stepMatrix = new THREE.Matrix4();
  const shard = new THREE.IcosahedronGeometry(1);
  const chips: number[] = [];
  for (let i = 0; i < shard.getAttribute('position').count; i++) chips.push(.86, .83, .78);
  shard.setAttribute('color', new THREE.Float32BufferAttribute(chips, 3));
  const clearings = state.currentArea.landClearingTiles?.map(tile => tile.split(',').map(Number));
  const scattered = new Set<number>();
  for (const p of platforms) {
    if (p.id.startsWith(CINDER_QUARRY_PREFIX)) continue;
    if (p.outline) {
      const kind = highlandKind(p.id);
      let materials = kind ? highlands.get(kind) : undefined;
      if (kind && !materials) { materials = highlandMaterials(kind, geology); highlands.set(kind, materials); }
      if (materials) {
        if (p.surfacePlane) {
          const cap = silverfallCapGeometry(p), flat = cap.toNonIndexed(); cap.dispose(); batch(materials.rock, flat);
          // The terrain grid and rock facets split along different diagonals.
          // Bury their zero-height contact edge so daylight cannot show through.
          const vertices = flat.getAttribute('position');
          for (let i = 0; i < vertices.count; i++) {
            if (vertices.getY(i) > .013) continue;
            vertices.setY(i, -.14);
            if (i || p.surfaceTrail || p.id.includes(':') || p.top < 140) continue;
            const x = vertices.getX(i), z = vertices.getZ(i);
            const scatter = geographyHash(state.seed, Math.round(x * 10), Math.round(z * 10));
            if (scatter < .56 || scattered.has(scatter) || clearings?.some(([cx, cz]) =>
              Math.abs(cx! + .5 - x) < 2 && Math.abs(cz! + .5 - z) < 2)) continue;
            scattered.add(scatter);
            // Low fans of broken scree share the cliff batch and its scan.
            const angle = scatter * 91;
            for (let j = 0; j < 4; j++) {
              const size = (.36 + .56 * scatter) / (1 + j);
              batch(materials.rock, shard.clone().scale(size, size * .39, size * .72)
                .rotateZ(.21).rotateY(angle + j)
                .translate(x + j * .41 * Math.sin(angle+j), .01, z + j * .41 * Math.cos(angle+j)));
            }
          }
          // Property clearings expose a cut face. Internal uncut facets share
          // their exact edge heights and need no hidden ground-to-top walls.
          if (p.id.includes(':')) batch(materials.rock, silverfallCliffGeometry(p));
        }
        else { batch(materials.rock, silverfallCliffGeometry(p)); batch(materials.cap, silverfallCapGeometry(p)); }
      } else {
        const face = new THREE.Mesh(conform(silverfallCliffGeometry(p)), rock); face.castShadow = face.receiveShadow = true; face.name = `wilderness.${p.id}`; root.add(face);
        const cap = new THREE.Mesh(conform(silverfallCapGeometry(p)), grass); cap.receiveShadow = true; cap.userData.sharedModelTextures = true; root.add(cap);
      }
    } else {
      stepMatrix.compose(new THREE.Vector3(p.x + p.w / 2, p.top / 2000, p.y + p.h / 2), new THREE.Quaternion(), new THREE.Vector3(p.w, p.top / 1000, p.h));
      steps.setMatrixAt(stepIndex++, stepMatrix);
    }
    if (++built % 8 === 0) yield;
  }
  shard.dispose();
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
  const theme = state.currentArea.theme, shore = SHORE[theme];
  const bankMaterial = new THREE.MeshStandardMaterial({ color: shore.dry, roughness: 1, transparent: true, depthWrite: false });
  bankMaterial.onBeforeCompile = shader => {
    shader.uniforms.uWetSoil = { value: new THREE.Color(shore.wet) };
    shader.vertexShader = `attribute float bankDistance; varying float vNaturalBank; varying vec2 vBankUv;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNaturalBank=bankDistance; vBankUv=uv;');
    shader.fragmentShader = `uniform vec3 uWetSoil; varying float vNaturalBank; varying vec2 vBankUv;\n${shader.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
      float grit=fract(sin(dot(floor(vBankUv*160.),vec2(12.9898,78.233)))*43758.5453);
      float strand=vNaturalBank+.14*sin(dot(vBankUv,vec2(13.,19.)))+.08*(grit-.5);
      diffuseColor.rgb=mix(uWetSoil,diffuseColor.rgb,smoothstep(.08,1.36,strand));
      diffuseColor.rgb*=.93+grit*.14+.11*(1.-smoothstep(.02,.14,abs(strand-.53)));
      diffuseColor.a*=1.-smoothstep(1.,3.,vNaturalBank);`);
  };
  bankMaterial.customProgramCacheKey = () => 'wilderness-bank.v2';
  const bank = new THREE.Mesh(geometry.bank, bankMaterial); bank.position.y = -.055; bank.receiveShadow = true; bank.name = 'wilderness.riverbanks'; root.add(bank);
  // Low vegetation and cairns distinguish overlooks without adding new quests.
  // Three crossed blades replace each six-face cone in the same instance batch.
  const grassMaterial = new THREE.MeshStandardMaterial({ vertexColors:true, side:THREE.DoubleSide, roughness:1 });
  const blades = new THREE.BufferGeometry(), colors:number[] = [];
  blades.setAttribute('position',new THREE.Float32BufferAttribute([
    -.14,0,0, .02,0,0, -.29,.72,.07,
    0,0,-.08, 0,0,.08, .05,1,-.16,
    .04,0,-.09, .14,0,.04, .31,.84,.13,
  ],3));
  const base = new THREE.Color(REGIONAL_ART[theme].grass[0]), tip = new THREE.Color(shore.tip);
  for (let i=0;i<3;i++) colors.push(...base.toArray(),...base.toArray(),...tip.toArray());
  blades.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  blades.computeVertexNormals();
  const tufts = new THREE.InstancedMesh(blades, grassMaterial, 240);
  const plant = new THREE.Object3D();
  let count = 0;
  for (let z = 8; z < 154; z += 3) for (let x = 7; x < 154; x += 3) {
    const d = geographyWaterDistance(state.seed, areaX * 160 + x, areaY * 160 + z);
    if (d < .35 || d > 1.8 || count >= 240 || isWithinTownPrecinct(x * 16, z * 16, areaKey)
      || isStillwaterCausewayArea(areaKey,x,z,2)
      || isRoadPosition(areaKey, x, z, 1) || state.currentArea.landClearingTiles?.includes(`${x},${z}`)) continue;
    const noise = geographyHash(state.currentArea.seed,x,z);
    const width = (.72+noise*.65)*(theme==='forest'?1.38:1);
    plant.rotation.y=noise*Math.PI*2;
    plant.position.set(x,-.065,z);
    plant.scale.set(width,shore.height*(1.18-noise*.46),width);
    plant.updateMatrix();
    tufts.setMatrixAt(count++,plant.matrix);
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
