import { expect, it } from 'vitest';
import * as THREE from 'three';
import { createCreatureRig } from '../../src/three/characterRigs';
import { releaseArt, regionalPlanting, settlementModules } from '../../src/three/quaterniusArt';
import { buildLakeShrine } from '../../src/three/lakeShrine';
import { buildForgeCraft } from '../../src/three/woodlandLandmarks';
import { townBuildingShell } from '../../src/content/interiors';
import { mkdirSync, writeFileSync } from 'node:fs';
import { RegionalTrees } from '../../src/three/regionalTrees';
import { REGIONAL_ART } from '../../src/three/regionalPalette';
import { buildSettlementCraft } from '../../src/three/settlementCraft';
import { TOWN_BUILDINGS } from '../../src/content/townBuildings';
import { regionalCoverPlacements } from '../../src/three/woodlandUnderstory';
import { createInitialState, type AreaThemeId } from '../../src/simulation/state';
import { describeArea } from '../../src/simulation/areas';
import { terrainAt } from '../../src/simulation/landscape';
import { isRoadPosition } from '../../src/content/roads';

it('records the complete creature surface budget', () => {
  const counts: unknown[] = [];
  for (const species of ['tuftle','craghopper','glade-stag','snarlfox','masonmole','slingtail','bulwark-boar','quillfinch','mistmoth'] as const) {
    const rig = createCreatureRig(species); let draws = 0, triangles = 0;
    rig.root.traverse(child => { if (child instanceof THREE.Mesh) {
      draws++; triangles += (child.geometry.index?.count ?? child.geometry.getAttribute('position').count) / 3;
    } });
    counts.push({ species, draws, triangles });
    expect(draws).toBeLessThanOrEqual(12); expect(triangles).toBeLessThan(8_000);
    releaseArt(rig.root);
  }
  mkdirSync('tmp/world-polish', { recursive: true });
  writeFileSync(`tmp/world-polish/creatures-${process.env.ELARIS_VISUAL_STAGE ?? 'after'}.json`, JSON.stringify(counts, null, 2));
});

it('shares immutable regional tree geometry while isolating each resource fade material',()=>{
  const library=new RegionalTrees();
  for(const theme of Object.keys(REGIONAL_ART) as AreaThemeId[]) {
    const a=library.create(theme,.21),b=library.create(theme,.25);
    const first=a.getObjectByName('regional.tree-foliage') as THREE.Mesh;
    const second=b.getObjectByName('regional.tree-foliage') as THREE.Mesh;
    const foliage = first.material as THREE.MeshStandardMaterial;
    expect(foliage.alphaTest).toBeGreaterThan(0);
    expect(foliage.map).toBeTruthy();
    expect(foliage.map).toBe((second.material as THREE.MeshStandardMaterial).map);
    expect(first.userData.sharedModelTextures).toBe(true);
    expect((a.getObjectByName('regional.tree-bark') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material.map).toBeTruthy();
    if (theme !== 'elaris') {
      const far = a.getObjectByName('tree.distant-crown') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      expect(far.material.map).toBe(foliage.map);
      expect(far.geometry.getAttribute('position').count / 3).toBeLessThanOrEqual(theme === 'mountain' ? 42 : 60);
    }
    expect(a.userData.treeStyle).toBe(REGIONAL_ART[theme].tree);
    expect(first.geometry).toBe(second.geometry);expect(first.material).not.toBe(second.material);
    (first.material as THREE.Material).opacity=.2;expect((second.material as THREE.Material).opacity).toBe(1);
    const bounds=new THREE.Box3().setFromObject(a);
    expect(bounds.min.y).toBeGreaterThan(-.06);expect(bounds.max.y).toBeGreaterThan(3);
    let triangles=0,draws=0;a.traverseVisible(child=>{if(child instanceof THREE.Mesh){
      draws++;triangles+=(child.geometry.index?.count??child.geometry.getAttribute('position').count)/3;
    }});
    expect(draws).toBe(2);expect(triangles).toBeLessThan(5000);
    releaseArt(a);releaseArt(b);
  }
  library.dispose();
});

it('keeps the lake shrine in two draws with a clear southern stairway',()=>{
  const root = new THREE.Group();
  buildLakeShrine(root);
  const meshes = root.children.filter((child): child is THREE.Mesh => child instanceof THREE.Mesh);
  expect(meshes).toHaveLength(2);
  let triangles = 0;
  for (const mesh of meshes) {
    const position = mesh.geometry.getAttribute('position');
    triangles += position.count / 3;
    for (let i=0; i<position.count; i++) {
      if (Math.abs(position.getX(i)) < 1 && position.getZ(i) > 3.5 && position.getY(i) < 3)
        expect(position.getY(i)).toBeLessThan(.6);
    }
  }
  expect(triangles).toBeLessThan(3000);
  releaseArt(root);
});

it('adds the forge gables only to an intact shell without adding draws', () => {
  const forge = TOWN_BUILDINGS.find(b => b.id === 'weaponsmith')!;
  const shell = townBuildingShell(forge);
  for (const ruined of [true, false]) {
    const root = new THREE.Group();
    const materials = buildForgeCraft(root, shell.bottom-shell.top, ruined,
      { panels: settlementModules(forge), width: shell.right-shell.left });
    expect(materials).toHaveLength(ruined ? 2 : 3);
    expect(!!root.getObjectByName('forge.copper-and-iron')).toBe(!ruined);
    const wood = root.getObjectByName('forge.fuel-and-flue') as THREE.Mesh;
    wood.geometry.computeBoundingBox();
    expect(wood.geometry.boundingBox!.max.y > 3).toBe(!ruined);
    releaseArt(root);
  }
});

it('keeps all new service trim out of the doorway and removes ornate work in ruins',()=>{
  for(const building of TOWN_BUILDINGS.filter(b=>b.id!=='weaponsmith')) {
    for (const panels of [undefined, settlementModules(building)]) {
      const root=new THREE.Group(),before=JSON.stringify(building);
      const materials=buildSettlementCraft(root,building,false,panels);
      expect(materials.length).toBeGreaterThan(0);expect(materials.length).toBeLessThanOrEqual(6);
      const front=root.getObjectByName(`settlement-craft.${building.id}`)!.children[0]!;
      front.traverse(child=>{
        if(!(child instanceof THREE.Mesh))return;
        const vertices=child.geometry.getAttribute('position');
        for(let i=0;i<vertices.count;i++)if(vertices.getY(i)<1.90 && (!panels || vertices.getZ(i)>-1))
          expect(Math.abs(vertices.getX(i)),`${building.id} door clearance`).toBeGreaterThan(.78);
      });
      expect(JSON.stringify(building)).toBe(before);releaseArt(root);
      const ruined=new THREE.Group();expect(buildSettlementCraft(ruined,building,true,panels)).toEqual([]);
      let meshes=0;ruined.traverse(child=>{if(child instanceof THREE.Mesh)meshes++;});expect(meshes).toBe(0);
    }
  }
});

it('keeps regional ground cover deterministic and clear of saved structures across the whole world',()=>{
  const state=createInitialState(42);
  state.buildings=[{id:'preserved-home',definitionId:'wood-floor',tileX:86,tileY:86,rotated:true}];
  for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++) {
    state.currentArea=describeArea(state.seed,x,y);
    const before=JSON.stringify(state),cover=regionalCoverPlacements(state,7,7,[]);
    expect(cover).toEqual(regionalCoverPlacements(state,7,7,[]));
    expect(cover.length).toBeLessThanOrEqual(120);
    for(const p of cover) {
      expect(isRoadPosition(state.currentArea.key,p.x,p.z,.6)).toBe(false);
      expect(terrainAt(state.seed,state.currentArea,Math.floor(p.x),Math.floor(p.z))).toBe('ground');
      expect(p.x>=85.3&&p.x<=87.7&&p.z>=85.3&&p.z<=87.7).toBe(false);
    }
    for(const p of regionalPlanting(state,7,7,[]))
      expect(p.x>=85.15&&p.x<=87.85&&p.z>=85.15&&p.z<=87.85).toBe(false);
    expect(JSON.stringify(state)).toBe(before);
  }
});
