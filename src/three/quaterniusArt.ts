import { inCivicCourtyard } from '../content/elarisLots';
import { inWaystoneClearing } from '../content/townDefences';
import { areaFrame } from './areaFrame';
import { VisibleGroup } from './visibleGroup';
import { pastureMesh, pasturePlan } from './verdantPasture';
import { buildOrchard, orchardClearing, sunwheelEnabled } from './sunwheelOrchard';
import { HEIGHT_RANGE } from './terrainRelief';
import { surfaceMotion } from './surfaceMotion';
import { riverLook, riverShader, waterOptics } from './riverLandscape';
import * as THREE from 'three';
import { isRoadPosition } from '../content/roads';
import type { TownBuildingDefinition } from '../content/townBuildings';
import { terrainAt } from '../simulation/landscape';
import type { GameState } from '../simulation/state';
import type { ModelAssetKey } from './assetRegistry';
import { isInsideBufferedFootprint, type EnvironmentFootprint } from './environmentComposition';
import { ModelLibrary, type ModelPlacement } from './modelLibrary';
import { finishRoof, SETTLEMENT_ROOFS } from './visualDirection';
import { addRoofUnderside } from './buildingUndersides';
import { DOORWAY_HALF_WIDTH, townBuildingShell } from '../content/interiors';
import { batchArchitecture } from './architectureBatch';
import { buildSettlementCraft } from './settlementCraft';
import { buildForgeCraft } from './woodlandLandmarks';
import { artNoise } from './visualNoise';
import { buildGroundCover, regionalCoverPlacements } from './woodlandUnderstory';
import { REGIONAL_ART, type RegionalArtPalette } from './regionalPalette';
import { effectiveBuildingDimensions } from '../simulation/buildingGeometry';
import { DOOR_HEIGHT } from '../simulation/wallStacking';
import { buildSettlementRuin } from './settlementRuins';
import { elarisEntranceFrame } from './elarisTownArt';
import { hasShopModel, loadShopModels, shopModel, shopModelId } from './shopModels';
export { artNoise } from './visualNoise';

export interface ArtModel extends ModelPlacement {
  readonly key: ModelAssetKey;
  readonly height?: number;
  readonly width?: number;
  readonly depth?: number;
  readonly roofColor?: number;
}

/** An asynchronous art lifetime, independent of gameplay and save state. */
export class QuaterniusArt {
  private active = true;

  constructor(private readonly models: ModelLibrary, readonly root: THREE.Group) {}

  retire(): void { this.active = false; }

  private owns(object: THREE.Object3D): boolean {
    let owner: THREE.Object3D = this.root;
    while (owner.parent) owner = owner.parent;
    let ancestor: THREE.Object3D = object;
    while (ancestor.parent) ancestor = ancestor.parent;
    return this.active && owner === ancestor;
  }

  async add(parent: THREE.Group, asset: ArtModel): Promise<THREE.Group | null> {
    try {
      const model = await this.models.instantiate(asset.key,
        asset.height === undefined ? {} : { targetHeight: asset.height });
      if (!this.owns(parent)) { releaseArt(model); return null; }
      const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
      model.scale.set(
        (asset.width === undefined ? 1 : asset.width / size.x) * (asset.scale ?? 1),
        asset.scale ?? 1,
        (asset.depth === undefined ? 1 : asset.depth / size.z) * (asset.scale ?? 1),
      );
      model.position.set(asset.x, asset.y, asset.z);
      model.rotation.y = asset.rotation ?? 0;
      if(asset.roofColor!==undefined)finishRoof(model,asset.roofColor);
      parent.add(model);
      return model;
    } catch (error) { console.warn(`[3d] Unable to load styled asset ${asset.key}`, error); return null; }
  }

  /** `shareMaterials`: see ModelLibrary.instantiateBatch; only for scenery nothing changes afterwards. */
  async batch(parent: THREE.Group, key: ModelAssetKey, placements: readonly ModelPlacement[], height?: number,
    fit?: {width: number; depth?: number}, shadows = false, tint?: number, shareMaterials = false): Promise<THREE.Group | null> {
    if (!placements.length) return null;
    try {
      const batch = await this.models.instantiateBatch(key, placements, height, fit, tint, shareMaterials);
      if (!this.owns(parent)) { releaseArt(batch); return null; }
      batch.traverse((child) => { if (child instanceof THREE.Mesh) child.castShadow = shadows; });
      parent.add(batch);
      return batch;
    } catch (error) { console.warn(`[3d] Unable to load styled batch ${key}`, error); return null; }
  }

  async surface(root: THREE.Object3D, key: ModelAssetKey, lift = 0): Promise<void> {
    try {
      const source = await this.models.surface(key);
      if (!this.owns(root)) return;
      root.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        child.userData.sharedModelTextures = true;
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) {
          if (!(material instanceof THREE.MeshStandardMaterial)) continue;
          const firstUse = material.map !== source.map;
          material.map = source.map;
          material.normalMap = source.normalMap;
          material.normalScale.set(.45, .45);
          // The timber texture is a trim atlas. Repeat its authored wood band
          // rather than repeating unrelated trims across floors and furniture.
          const band = source.userData.borrowedVRange as readonly number[] | undefined;
          if (key === 'entrance.deck' && band) {
            const low = (band[0]! + .002).toFixed(6), span = (band[1]! - band[0]! - .004).toFixed(6);
            const atlasUv = (uv: string): string => `vec2(${uv}.x, ${low} + fract(${uv}.y) * ${span})`;
            material.onBeforeCompile = (shader) => {
              shader.fragmentShader = shader.fragmentShader
                .replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replaceAll('vMapUv', atlasUv('vMapUv')))
                .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replaceAll('vNormalMapUv', atlasUv('vNormalMapUv')));
            };
            material.customProgramCacheKey = () => `quaternius-timber-band:${low}:${span}`;
          }
          if (firstUse) material.color.lerp(new THREE.Color(0xffffff), lift);
          material.roughness = Math.max(.8, material.roughness);
          material.needsUpdate = true;
        }
      });
    } catch (error) { console.warn(`[3d] Unable to load styled surface ${key}`, error); }
  }

  async modules(parent: THREE.Group, pieces: readonly ArtModel[]): Promise<THREE.Material[]> {
    const groups = new Map<string, {asset: ArtModel; placements: ModelPlacement[]}>();
    for (const asset of pieces) {
      const key = `${asset.key}:${asset.height}:${asset.width}:${asset.depth}:${asset.roofColor}`;
      const group = groups.get(key) ?? {asset, placements: []};
      group.placements.push(asset); groups.set(key, group);
    }
    const results = await Promise.all([...groups.values()].map(({asset, placements}) => {
      if (placements.length === 1) return this.add(parent, asset);
      const fit = asset.width === undefined ? undefined
        : {width: asset.width, ...(asset.depth === undefined ? {} : {depth: asset.depth})};
      return this.batch(parent, asset.key, placements, asset.height, fit, true).then(batch=>{
        if(batch&&asset.roofColor!==undefined)finishRoof(batch,asset.roofColor);return batch;
      });
    }));
    const materials = new Set<THREE.Material>();
    for (const result of results) result?.traverse((child) => {
      if (child instanceof THREE.Mesh) for (const material of Array.isArray(child.material) ? child.material : [child.material]) materials.add(material);
    });
    return [...materials];
  }
}

/** Dispose instance-owned resources while retaining cached model data. */
export function releaseArt(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((child) => {
    if (child instanceof THREE.InstancedMesh) child.dispose();
    if (!(child instanceof THREE.Mesh || child instanceof THREE.Sprite || child instanceof THREE.Points || child instanceof THREE.Line)) return;
    if ('geometry' in child && !child.userData.sharedModelGeometry) geometries.add(child.geometry);
    if(child instanceof THREE.Mesh){if(child.customDepthMaterial)materials.add(child.customDepthMaterial);if(child.customDistanceMaterial)materials.add(child.customDistanceMaterial);}
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
      materials.add(material);
      if (!child.userData.sharedModelTextures) for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
    }
  });
  for (const texture of textures) texture.dispose();
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
}

/** Wall height of a walk-in settlement building. */
export function settlementWallHeight(building: TownBuildingDefinition): number {
  // Match the opening in each authored wall, while keeping the leaf exactly
  // the same two-block height as a player-built door.
  return DOOR_HEIGHT / (building.id === 'church' ? .75 : .69);
}

/** Visible doorway width as a fraction of each doorway wall model's own width. */
const DOORWAY_OPENING_RATIO: Partial<Record<ModelAssetKey, number>> = { 'entrance.wall-door': .65, 'detail.arch-wall': .75 };

/**
 * The hinged door of a walk-in building, in the building group's local frame
 * (origin at the footprint centre). The leaf's own hinge is its model origin,
 * so a pivot at (`hingeX`, `hingeZ`) turned by `rotation` hangs it in the
 * doorway; turning that pivot further by a positive angle swings it inward.
 */
export interface SettlementDoor {
  readonly key: ModelAssetKey;
  readonly hingeX: number;
  readonly hingeZ: number;
  readonly rotation: number;
  readonly width: number;
  readonly height: number;
  /** Doorway centre, for the swing's proximity test. */
  readonly centreX: number;
  readonly centreZ: number;
}

function shellFrame(building: TownBuildingDefinition) {
  const shell = townBuildingShell(building);
  const width = shell.right - shell.left;
  const depth = shell.bottom - shell.top;
  const northSouth = shell.door.side === 'north' || shell.door.side === 'south';
  const side = shell.door.side === 'north' || shell.door.side === 'west' ? -1 : 1;
  const alongDoor = shell.door.along - (northSouth ? shell.tilesWide : shell.tilesHigh) / 2;
  return { shell, width, depth, northSouth, side, alongDoor };
}

/** The swinging leaf for a building's doorway. */
export function settlementDoor(building: TownBuildingDefinition): SettlementDoor {
  const { width, depth, northSouth, side, alongDoor } = shellFrame(building);
  const church = building.id === 'church';
  const leafWidth = DOORWAY_HALF_WIDTH * 2 - .04;
  // The leaf hangs in the middle of the masonry, which runs from 0.24 inside
  // the wall line to 0.07 outside it.
  const inset = .085;
  const rotation = northSouth ? side > 0 ? 0 : Math.PI : side > 0 ? Math.PI / 2 : -Math.PI / 2;
  // Model +x runs along the wall away from the hinge; for each rotation that
  // direction is +x (south), -x (north), -z (east) and +z (west).
  const hingeAlong = alongDoor - side * DOORWAY_HALF_WIDTH * (northSouth ? 1 : -1);
  const wallLine = side * ((northSouth ? depth : width) / 2 - inset);
  return {
    key: church ? 'detail.round-door' : 'entrance.door',
    hingeX: northSouth ? hingeAlong : wallLine,
    hingeZ: northSouth ? wallLine : hingeAlong,
    rotation,
    width: leafWidth,
    height: DOOR_HEIGHT,
    centreX: northSouth ? alongDoor : wallLine,
    centreZ: northSouth ? wallLine : alongDoor,
  };
}

/** Partition a walk-in shell's walls around its doorway, on the shared shell lines. */
export function settlementModules(building: TownBuildingDefinition): ArtModel[] {
  const { width, depth, northSouth, side, alongDoor } = shellFrame(building);
  const height = settlementWallHeight(building);
  const pieces: ArtModel[] = [];
  const doorKey: ModelAssetKey = building.id === 'church' ? 'detail.arch-wall' : 'entrance.wall-door';
  const doorSpan = DOORWAY_HALF_WIDTH * 2 / DOORWAY_OPENING_RATIO[doorKey]!;
  const panel = (key: ModelAssetKey, along: number, span: number, boundary: number, horizontal: boolean, direction: number): void => {
    const rotation = horizontal ? direction > 0 ? 0 : Math.PI : direction > 0 ? Math.PI / 2 : -Math.PI / 2;
    pieces.push({key, x: horizontal ? along : boundary, y: 0, z: horizontal ? boundary : along, height, width: span, rotation});
    // Elaris uses fitted shutters in the joinery batch. The imported pair
    // extends across adjacent windows and even the door on narrow panels.
    if (key === 'entrance.wall-window' && building.areaKey !== '0,0') pieces.push({key:'entrance.shutters', x: horizontal ? along : boundary + direction * .11,
      y: height * .32, z: horizontal ? boundary + direction * .11 : along, height: height * .46, rotation});
  };
  const run = (start: number, end: number, boundary: number, horizontal: boolean, direction: number): void => {
    const count = Math.max(1, Math.ceil((end - start) / 1.7));
    const span = (end - start) / count;
    if (span < .05) return;
    for (let i = 0; i < count; i++) panel(i % 2 === 0 && span > 1.1 ? 'entrance.wall-window' : 'entrance.wall',
      start + (i + .5) * span, span, boundary, horizontal, direction);
  };
  for (const direction of [-1, 1]) {
    const z = direction * depth / 2;
    const x = direction * width / 2;
    if (northSouth && side === direction) {
      run(-width / 2, alongDoor - doorSpan / 2, z, true, direction);
      panel(doorKey, alongDoor, doorSpan, z, true, direction);
      run(alongDoor + doorSpan / 2, width / 2, z, true, direction);
    } else run(-width / 2, width / 2, z, true, direction);
    if (!northSouth && side === direction) {
      run(-depth / 2, alongDoor - doorSpan / 2, x, false, direction);
      panel(doorKey, alongDoor, doorSpan, x, false, direction);
      run(alongDoor + doorSpan / 2, depth / 2, x, false, direction);
    } else run(-depth / 2, depth / 2, x, false, direction);
  }
  pieces.push({key:'entrance.roof',x:0,y:height-.04,z:0,height:building.id==='church'?2.2:1.9,width:width+.6,depth:depth+.7,roofColor:SETTLEMENT_ROOFS[building.id]});
  pieces.push({key:'town.lantern',x:northSouth?alongDoor+DOORWAY_HALF_WIDTH+.3:side*(width/2+.2),y:height*.65,
    z:northSouth?side*(depth/2+.2):alongDoor+DOORWAY_HALF_WIDTH+.3,height:.55});
  return pieces;
}

export async function buildStyledSettlement(art: QuaterniusArt, root: THREE.Group, building: TownBuildingDefinition,
  ruined: boolean, mended = false): Promise<THREE.Material[]> {
  if (hasShopModel(building)) {
    await loadShopModels(building.areaKey);
    const shop = shopModel(shopModelId(building), ruined ? 'ruined' : mended ? 'rebuilt' : 'whole');
    if (shop) {
      shop.root.rotation.y = elarisEntranceFrame(building).rotation; root.add(shop.root);
      root.userData.quaterniusReady = true; root.userData.visualStyle = 'quaternius';
      return [shop.material];
    }
  }
  const pieces = settlementModules(building);
  const { width, depth } = shellFrame(building);
  const wallHeight = settlementWallHeight(building);
  if (ruined) {
    const materials = buildSettlementRuin(root, building, pieces, wallHeight);
    if (building.id === 'weaponsmith') materials.push(...buildForgeCraft(root, depth, true));
    root.userData.quaterniusReady = true;
    root.userData.visualStyle = 'quaternius';
    return materials;
  }
  const rise = wallHeight - 2.4;
  const linings: THREE.Group[] = ruined ? [] : [addRoofUnderside(root, width + .58, depth + .68, wallHeight - .05)];
  const add = (key: ModelAssetKey,x:number,y:number,z:number,height:number,rotation=0,width?:number,modelDepth?:number): void => {
    pieces.push({key,x,y,z,height,rotation,roofColor:SETTLEMENT_ROOFS[building.id],...(width===undefined?{}:{width}),...(modelDepth===undefined?{}:{depth:modelDepth})});
  };
  if ((building.id === 'church' || building.id === 'magic-shop') && !ruined) {
    const rise = wallHeight - (building.id === 'church' ? 2.8 : 2.7);
    const level = (building.id === 'church' ? 3.2 : 3) + rise;
    for (const direction of [-1,1]) {
      add('entrance.wall-window',direction*.95,level,0,1.8,direction>0?Math.PI/2:-Math.PI/2,1.9);
      add('entrance.wall',0,level,direction*.95,1.8,direction>0?0:Math.PI,1.9);
    }
    const capY=level+(building.id==='church'?2.55:1.75);
    add('detail.tower-roof',0,capY,0,building.id==='magic-shop'?2.5:1.35,0,2.7,2.7);
    linings.push(addRoofUnderside(root, 2.68, 2.68, capY-.02));
    if (building.id === 'church') {
      const brass = new THREE.MeshStandardMaterial({color:0xd4b36b,metalness:.4,roughness:.65});
      const upright = new THREE.Mesh(new THREE.BoxGeometry(.08,.85,.08),brass); upright.position.set(0,7.1+rise,0);
      const crossbar = new THREE.Mesh(new THREE.BoxGeometry(.48,.08,.08),brass); crossbar.position.set(0,7.22+rise,0);
      root.add(upright,crossbar);
    } else {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(.42),new THREE.MeshStandardMaterial({color:0xb7b4f4,
        emissive:0x7766bd,emissiveIntensity:1.2,roughness:.45}));
      crystal.position.set(0,7.8+rise,0); root.add(crystal);
    }
  }
  if (building.id === 'tavern') add('entrance.chimney',width*.27,2.6+rise,-depth*.2,2.5);
  if(building.id==='tavern'||building.id==='armoury') {
    for(const x of [-width*.23,width*.23])add('detail.dormer',x,3.0+rise,.6,1.15,0,1.2,1.25);
  }
  if(building.id==='tavern'||building.id==='farm') {
    const front=building.door.tileY===building.footprint.tileY?-1:1;
    // The Elaris tavern has its own curved brackets fitted to the canopy.
    if (building.id === 'farm' || building.areaKey !== '0,0') {
      for(const x of [-1.9,1.2])add('detail.support',x,0,front*(depth/2+.1),2.15+rise,front<0?Math.PI:0);
    }
    if(building.id==='farm') {
      add('detail.wood-roof',-.35,2.15+rise,front*(depth/2+.65),.55,front<0?Math.PI:0,4,1.65);
      linings.push(addRoofUnderside(root, 3.98, 1.63, 2.13+rise, -.35, front * (depth / 2 + .65)));
    }
  }
  if(building.id==='magic-shop')add('detail.balcony',0,2.1+rise,depth/2+.15,.6,0,2.2,.6);
  // Street dressing stands outside the walls: inside them is now a furnished room.
  if (building.id === 'market') {
    add('town.stall-green',-width*.3,0,-depth/2-.08,1.7,Math.PI,1.9,.8);
    add('town.stall-red',width*.3,0,-depth/2-.08,1.7,Math.PI,1.9,.8);
  } else if (building.id === 'tavern') {
    add('town.banner-red',-width*.26,1.3,-depth/2-.12,1.1,Math.PI/2);
  } else if (building.id === 'armoury') {
    // Elaris's shield display and facade plaque identify the armoury; field
    // copies retain their original dressing.
    if (building.areaKey !== '0,0') {
      add('town.blade-sign',width*.28,1.3,depth/2+.15,1,Math.PI/2);
      add('town.banner-red',-width*.3,1.2,depth/2+.14,1.2,Math.PI/2);
    }
  }
  add('detail.vine',-width/2-.05,.15,depth*.12,1.4,-Math.PI/2);
  const built = pieces;
  // The foundation's top is flush with the room floor so nobody wades into it.
  const base = new THREE.Mesh(new THREE.BoxGeometry(width+.12,.18,depth+.12),new THREE.MeshStandardMaterial({color:0x8c8976,roughness:1}));
  base.position.y=-.07; base.receiveShadow=true; root.add(base);
  void art.surface(base,'entrance.paving',.1);
  const shell = new THREE.Group(); shell.name = 'architecture.shell'; root.add(shell);
  await art.modules(shell,built);
  const materials = batchArchitecture(shell, wallHeight);
  materials.push(...buildSettlementCraft(root,building,ruined,pieces));
  if(building.id==='weaponsmith') {
    materials.push(...buildForgeCraft(root,depth,ruined,building.areaKey === '0,0' ? { panels: pieces, width } : undefined));
    const coals=new THREE.Mesh(new THREE.PlaneGeometry(.78,.48),new THREE.MeshStandardMaterial({color:0xd88944,
      emissive:0xff6a25,emissiveIntensity:ruined?0:2.2,roughness:.9}));
    coals.position.set(-2.03,.51,depth/2+.21);root.add(coals);materials.push(coals.material);
  }
  materials.push(base.material);
  for (const lining of linings) lining.traverse(child => {
    if (child instanceof THREE.Mesh && child.material instanceof THREE.Material && !materials.includes(child.material)) materials.push(child.material);
  });
  // Window openings stay unglazed so you can see into the rooms from outside.
  root.userData.quaterniusReady=true;
  root.userData.visualStyle='quaternius';
  return materials;
}

export interface RegionalPlant extends ModelPlacement { readonly key: ModelAssetKey }

/** Decoration is composed by spatial cell so moving the camera can stream it. */
export function regionalPlanting(state: GameState, cellX: number, cellZ: number,
  footprints: readonly EnvironmentFootprint[]): RegionalPlant[] {
  const occupied=[...footprints,...state.buildings.map(b=>({tileX:b.tileX,tileY:b.tileY,...effectiveBuildingDimensions(b)}))];
  const result: RegionalPlant[]=[];
  const theme=state.currentArea.theme;
  const density=theme==='forest'||theme==='thicket'?72:theme==='mountain'?18:44;
  for(let i=0;i<density;i++) {
    const x=cellX*12+.5+artNoise(state.currentArea.seed^0x574f524c,cellX*100+i,cellZ)*11;
    const z=cellZ*12+.5+artNoise(state.currentArea.seed^0x504c414e,cellX,cellZ*100+i)*11;
    if(x>=160||z>=160||x<0||z<0)continue;
    // The entrance keeps its denser authored planting; other cells use this system.
    if(state.currentArea.key==='0,0'&&x>=43&&x<=84&&z>=65&&z<=104)continue;
    if((state.currentArea.key==='0,0' && (inWaystoneClearing(x,z) || inCivicCourtyard(x,z)))||isRoadPosition(state.currentArea.key,x,z,.65)||isInsideBufferedFootprint({x,z},occupied,.85))continue;
    if(terrainAt(state.seed,state.currentArea,Math.floor(x),Math.floor(z))!=='ground')continue;
    const h=artNoise(state.currentArea.seed^0x5354594c,i+cellX*73,cellZ);
    if(artNoise(state.currentArea.seed,Math.floor(x/3),Math.floor(z/3))<.35)continue;
    const key:ModelAssetKey=theme==='mountain'?'entrance.pebble':theme==='marsh'
      ? h<.6?'entrance.fern':'entrance.grass'
      :h<.68?'entrance.grass':h<.86?'entrance.fern':h<.95?'entrance.flowers':'entrance.mushroom';
    result.push({key,x,y:-.04,z,rotation:h*6.28,scale:.65+h*.5});
  }
  return result;
}

/** Only the nearby nine cells occupy the active scene, including while walking. */
export class VegetationStream {
  readonly root = new THREE.Group();
  private readonly cells = new Map<string, {root: THREE.Group; art: QuaterniusArt; lastUsed: number}>();
  private cell = '';
  private sequence = 0;
  private structures = '';
  private pasture: THREE.Mesh | null = null;
  private orchard?: ReturnType<typeof buildOrchard>;
  private plantingFootprints: readonly EnvironmentFootprint[];

  get residentCellCount(): number { return this.cells.size; }

  constructor(private readonly models: ModelLibrary, private readonly state: GameState,
    private readonly footprints: readonly EnvironmentFootprint[]) {
    this.root.name = 'regional-vegetation';
    this.plantingFootprints = footprints;
    this.structures=this.structureSignature();
    this.buildPasture();
  }

  private buildPasture(): void {
    if (this.state.currentArea.key !== '1,0') return;
    if (sunwheelEnabled()) {
      this.orchard = buildOrchard(this.state,this.footprints);
      this.plantingFootprints = [...this.footprints,orchardClearing,...this.orchard.path];
      this.root.add(this.orchard.root);
    }
    if (import.meta.env.DEV && (globalThis as typeof globalThis & { __verdantV4?: boolean }).__verdantV4) return;
    const plan = pasturePlan(this.state, this.footprints);
    this.pasture = plan && pastureMesh(plan);
    if (this.pasture) this.root.add(this.pasture);
  }

  private structureSignature():string {
    return this.state.buildings.map(b=>`${b.id}:${b.definitionId}:${b.tileX}:${b.tileY}:${b.rotated}:${b.boundaryEdge}`).join('|');
  }

  syncStructures():void {
    const signature=this.structureSignature();if(signature===this.structures)return;
    this.structures=signature;this.cell='';
    for(const cell of this.cells.values()){cell.art.retire();releaseArt(cell.root);}
    if (this.pasture) releaseArt(this.pasture);
    if (this.orchard) releaseArt(this.orchard.root);
    this.root.clear();this.cells.clear();
    this.buildPasture();
  }

  /**
   * `radius` is in 12-tile cells: 1 (the nine nearby cells) for the overhead
   * view, more for first person, whose fog sits much farther out.
   */
  update(x: number, z: number, radius = 1): void {
    if (this.orchard?.belt) this.orchard.belt.visible = this.state.regionalProgress.windmill === 'searching';
    const cx = Math.floor(x / 12), cz = Math.floor(z / 12);
    if (this.cell === `${cx},${cz},${radius}`) return;
    this.cell = `${cx},${cz},${radius}`;
    this.sequence++;
    const live = new Set<string>();
    for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
      // These six cells are already in the persistent verge batch.
      if (this.pasture && cx+dx >= 1 && cx+dx <= 3 && (cz+dz === 6 || cz+dz === 7)) continue;
      // A neighbouring slot can be centred outside the area. Do not
      // generate empty vegetation cells beyond Verdant's tile boundary.
      if (this.pasture && (cx+dx < 0 || cx+dx > 13 || cz+dz < 0 || cz+dz > 13)) continue;
      const key = `${cx + dx},${cz + dz}`; live.add(key);
      const cached = this.cells.get(key);
      if (cached) {
        cached.lastUsed = this.sequence;
        if (cached.root.parent !== this.root) this.root.add(cached.root);
        continue;
      }
      const root = this.state.currentArea.verdantMill || this.pasture ? new VisibleGroup() : new THREE.Group();
      root.name = `vegetation:${key}`;
      if (root instanceof VisibleGroup) {
        const x = (cx + dx) * 12, z = (cz + dz) * 12;
        // This cell contains only low non-shadow-casting ground cover. Allow
        // extra space for wind, tuft width and the full shader relief.
        root.userData.coverBounds = new THREE.Box3(
          new THREE.Vector3(x - 2, -2, z - 2), new THREE.Vector3(x + 14, HEIGHT_RANGE + 3, z + 14));
      }
      this.root.add(root);
      const art = new QuaterniusArt(this.models, root); this.cells.set(key, {root, art, lastUsed: this.sequence});
      const planting = cx+dx >= 7 && cx+dx <= 9 && cz+dz >= 5 && cz+dz <= 6 ? this.plantingFootprints : this.footprints;
      const placements = regionalPlanting(this.state, cx + dx, cz + dz, planting);
      buildGroundCover(root,this.state,regionalCoverPlacements(this.state,cx+dx,cz+dz,planting),
        `regional.ground-cover.${this.state.currentArea.theme}`);
      const batches = new Map<ModelAssetKey, ModelPlacement[]>();
      for (const placement of placements) {
        if(placement.key==='entrance.grass')continue;
        const batch = batches.get(placement.key) ?? []; batch.push(placement); batches.set(placement.key, batch);
      }
      for (const [model, instances] of batches) void art.batch(root, model, instances, undefined, undefined, false, undefined, true);
    }
    // Keep a bounded ring of detached cells for backtracking at stream edges.
    // Only the live window remains in the scene; cached cells submit no draws.
    for (const [key, cell] of this.cells) if (!live.has(key)) this.root.remove(cell.root);
    const budget = (radius * 2 + 1) ** 2 + 12;
    const retired = [...this.cells.entries()].filter(([key]) => !live.has(key)).sort((a,b) => a[1].lastUsed - b[1].lastUsed);
    while (this.cells.size > budget) {
      const [key, cell] = retired.shift()!;
      cell.art.retire(); releaseArt(cell.root); this.cells.delete(key);
    }
  }

  retire(): void {
    for (const cell of this.cells.values()) { cell.art.retire(); if (!cell.root.parent) releaseArt(cell.root); }
    this.cells.clear();
  }
}

const waterTime = {value: 0};
const waterSky = { value: new THREE.Color(0xadcde3) };
const waterSun = { value: new THREE.Vector4() };
const waterLight = { value: new THREE.Color() };
export function updateStyledWater(time: number, reducedMotion: boolean, horizon: THREE.Color,
  sun?: THREE.Vector3, twilight = 0, night = 0): void {
  waterTime.value = reducedMotion ? 0 : time / 1000;
  waterSky.value.copy(horizon);
  if (sun) {
    waterSun.value.set(sun.x, sun.y, sun.z, (1 - night) * (.24 + twilight * .86));
    waterLight.value.setRGB(1 - .24*twilight, 1 - .48*twilight, 1 - .36*twilight).multiplyScalar(1 - .68*night);
  } else {
    waterSun.value.set(0,1,0,0);
    waterLight.value.setRGB(1,1,1);
  }
}

export function styledWaterMaterial(color: number, opacity: number, depthMask?: Uint8Array,
  palette:RegionalArtPalette['water']=REGIONAL_ART.elaris.water, slotOrigin: THREE.Vector2 = areaFrame.origin, contoured = false): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({color, transparent:true, opacity});
  const mask=depthMask?new THREE.DataTexture(depthMask,160,160,THREE.RedFormat):null;
  if(mask){mask.minFilter=mask.magFilter=THREE.LinearFilter;mask.needsUpdate=true;material.userData.ownedTextures=[mask];}
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uStyledWaterTime = waterTime;
    if (riverLook) waterOptics(shader, !!mask);
    shader.uniforms.uHullWake = surfaceMotion.wake;
    shader.uniforms.uBobberRings = surfaceMotion.rings;
    shader.uniforms.uWaterSky = waterSky;
    shader.uniforms.uWaterSun = waterSun;
    shader.uniforms.uWaterLight = waterLight;
    shader.uniforms.uSlotOrigin = { value: slotOrigin };
    shader.vertexShader = `uniform vec2 uSlotOrigin; varying vec2 vWaterWorld; varying vec3 vWaterRay;\n${shader.vertexShader}`.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       vec4 waterPosition = vec4(position,1.);
       #ifdef USE_INSTANCING
         waterPosition = instanceMatrix * waterPosition;
       #endif
       vWaterRay = (modelMatrix * waterPosition).xyz - cameraPosition;
       vWaterWorld = (modelMatrix * waterPosition).xz - uSlotOrigin;`);
    shader.fragmentShader = `varying vec2 vWaterWorld; varying vec3 vWaterRay;
      uniform vec4 uWaterSun; uniform vec3 uWaterLight;
      uniform vec4 uHullWake; uniform vec4 uBobberRings;
      uniform vec3 uWaterSky; uniform float uStyledWaterTime;\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${riverLook ? riverShader(!!mask) : `
        // Crossed swells break up the long parallel rows of highlights.
        // Fade fine crests at grazing angles to avoid shimmer on the horizon.
        vec3 ray = normalize(vWaterRay);
        float angle = abs(ray.y);
        float swell = sin(dot(vWaterWorld,vec2(.87,.59))-uStyledWaterTime*.39);
        float crossWave = sin(dot(vWaterWorld,vec2(3.8,-2.7))+swell*2.3+uStyledWaterTime*.54);
        float crest = sin(dot(vWaterWorld,vec2(1.1,13.6))+crossWave*1.3+swell*3.-uStyledWaterTime*1.23);
        float ripple = crest*crossWave*.82 + swell*.18;
        float detail = smoothstep(.073,.26,angle);
        float grazing = clamp(1.-angle+ripple*.075*detail,0.,1.);
        float reflection = .30*grazing*grazing*grazing*grazing;
        diffuseColor.rgb *= uWaterLight*(.94 + ripple*.14*detail);
        diffuseColor.rgb = mix(diffuseColor.rgb,uWaterSky,reflection);
        // Break the reflected disc into a trail on the same moving crests.
        vec3 reflected = vec3(ray.x, -ray.y, ray.z);
        float facing = dot(reflected,uWaterSun.xyz);
        float trail = smoothstep(.943,.998,facing)*smoothstep(.035,.13,angle);
        float glint = smoothstep(.971,1.,facing+.055*ripple*detail);
        diffuseColor.rgb += vec3(1.,.56,.21)*uWaterSun.w*trail*(.11+glint*glint);
        diffuseColor.rgb += uWaterSky*vec3(.55,.48,.39)*smoothstep(.72,.98,ripple)*detail;
        `}
        // Use the rendered surface position, independent of regional UV offsets.
        vec2 contactXZ = vWaterRay.xz + cameraPosition.xz;
        float wakeSpeed2 = dot(uHullWake.zw,uHullWake.zw);
        if(wakeSpeed2>.01){
          vec2 rel = contactXZ-uHullWake.xy;
          vec2 heading = uHullWake.zw*inversesqrt(wakeSpeed2);
          float aft = -dot(rel,heading);
          float lateral = abs(dot(rel,vec2(-heading.y,heading.x)));
          float power = smoothstep(.01,5.,wakeSpeed2);
          float lengthFade = smoothstep(-.68,.12,aft)*(1.-smoothstep(.7,1.1+3.6*power,aft));
          float edge = lateral-(.42+.34*aft+.055*ripple);
          float foamLine = 1.-smoothstep(.02,.15+.03*max(aft,0.),abs(edge));
          float churn = (1.-smoothstep(.04,.46,abs(edge+.23)))*(.32+.15*crossWave);
          diffuseColor.rgb += (uWaterSky+.35)*power*lengthFade*(.52*foamLine+churn)*detail;
        }
        if(uBobberRings.z>0.){
          float radius = length(contactXZ-uBobberRings.xy);
          float strength = uBobberRings.z;
          float pulse = fract(uBobberRings.w*(.72+strength*.64));
          float ring = abs(radius-(.08+pulse*(.42+.58*strength)));
          float width = max(.028,fwidth(radius)*1.25);
          float highlight = (1.-smoothstep(.0,width,ring))*(1.-pulse*pulse);
          diffuseColor.rgb += (uWaterSky+.42)*strength*highlight;
        }`);
    if(mask){
      shader.uniforms.uWaterDepth={value:mask};
      shader.uniforms.uShallowColor={value:new THREE.Color(palette.shallow)};
      shader.uniforms.uDeepColor={value:new THREE.Color(palette.deep)};
      shader.uniforms.uFoamColor={value:new THREE.Color(palette.foam)};
      shader.fragmentShader=`uniform sampler2D uWaterDepth; uniform vec3 uShallowColor; uniform vec3 uDeepColor; uniform vec3 uFoamColor;\n${shader.fragmentShader}`
        .replace('#include <color_fragment>',`#include <color_fragment>
          float depth=texture2D(uWaterDepth,vWaterWorld/160.).r;
          diffuseColor.rgb=mix(uShallowColor,uDeepColor,smoothstep(.31,.91,depth));
          ${contoured ? 'float shore=1.-smoothstep(.025,.23,vInset); diffuseColor.a*=smoothstep(0.,.105,vInset);'
            : 'float shore=(1.-smoothstep(.32,.51,depth))*smoothstep(.08,.25,depth);'}
          ${riverLook ? '' : `float foam=.59+.41*sin(vWaterWorld.x*4.3+vWaterWorld.y*3.7+depth*18.-uStyledWaterTime*.87);
          diffuseColor.rgb=mix(diffuseColor.rgb,uFoamColor,shore*foam*.73);`}`);
    }
    if (contoured) {
      shader.vertexShader = 'attribute float shoreInset; varying float vInset;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInset=shoreInset;');
      shader.fragmentShader = 'varying float vInset;\n' + shader.fragmentShader;
    }
  };
  material.customProgramCacheKey=()=>`quaternius-water-v7:${contoured}:${!!mask}:${riverLook}`;
  return material;
}
