import { Townsfolk } from './townsfolk';
import { buildGreatPurifier } from './greatPurifierArt';
import { fountainTime } from './fountainCourt';
import { addDistrictArt, addDistrictArtSteps } from './elarisDistrictArt';
import { buildVerticalIndex, floorAt, isStairs, JUMP_VELOCITY, stairFacingFromPlayer, STAIR_LENGTH_TILES, STAIR_STEPS, STAIR_STEP_HEIGHT } from '../simulation/verticalMovement';
import { areaFrame } from './areaFrame';
import type { FlyerId } from '../simulation/flight';
import { compileClipped } from './clippedCompile';
import { GeometryUploader, geometryBytes, keepPrograms, textureBytes } from './uploadAhead';
import { worldPlatforms } from '../simulation/silverfall';
import { SILVERFALL, isSilverfallReserved } from '../content/silverfall';
import { SilverfallArt } from './silverfallArt';
import { isBasin, EMPTY_BASIN } from '../content/frostmere';
import { buildFrostmere } from './frostmereArt';
import { StillwaterCausewayArt } from './stillwaterCausewayArt';
import { isStillwaterDeckTile, STILLWATER_CAUSEWAY } from '../content/stillwaterCauseway';
import { DUNGEONS, SOUTHWATCH_BREAKER, SOUTHWATCH_VAULT, dungeonBossFor, dungeonBossId, dungeonForInstance, isDungeonTreasure } from '../content/dungeons';
import { buildDungeonInterior, buildTreasureChest, dressDungeonBoss, dungeonMouth } from './dungeonArt';
import { RouteScenery } from './routeScenery';
import { disposeRouteSurfaces } from './routeSurfaces';
import { disposeWildlife } from './wildlifeArt';
import { disposeForest } from './forest';
import { disposeHollowArt, raiderDetail } from './hollowArt';
import { hollowCreatures } from './hollowStage';
import { carveWard, disposeTownFinishes, finishTownShell, townArt } from './townFinishes';
import { buildWildernessSteps } from './wildernessArt';
import { isWildernessArea } from '../content/worldGeography';
import { wildernessBluffs } from '../content/wildernessLandforms';
import { HIGHLAND_TRIAL_AREA } from '../content/highlandFormations';
import { RaidEmergenceArt } from './raidEmergenceArt';
import { RAID_RISE_TICKS, raiderContactSwing } from '../simulation/raids';
import { createWaystoneMonument, animateWaystoneMonument, addPurifierFooting } from './waystoneArt';
import { RESTORATION_MESSAGE_BOARDS } from '../content/residentRestoration';
import { RUINS_SURVIVOR, RUINS_SURVIVOR_BOARD } from '../content/ruinsArrival';
import { ruinsArrivalComplete } from '../simulation/ruinsArrival';
import { isLevitating, magicShieldActive } from '../simulation/magicStatus';
import { activeMount } from '../simulation/mounts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hollowSite } from './hollowDepths';
import * as THREE from 'three';
import { EQUIPMENT_SLOTS, equipmentDefinition } from '../content/equipment';
import { PointLightPool, worldLight } from './pointLightPool';

/**
 * Scenery lights shining at once, nearest the player first. Elaris has seven
 * light sources but they sit far apart, so four covers any one view.
 */
/**
 * Everything attached anywhere since the world last dressed for relief. The
 * world dresses only these each frame rather than walking its ~2,500 objects
 * (2 ms a frame at phone speed, nearly always for nothing). `attach` bypasses
 * `add`, so both are recorded.
 */
const reliefAdded = new Set<THREE.Object3D>();
{
  const add = THREE.Object3D.prototype.add, attach = THREE.Object3D.prototype.attach;
  THREE.Object3D.prototype.add = function (this: THREE.Object3D, ...objects: THREE.Object3D[]) {
    for (const object of objects) reliefAdded.add(object);
    return add.apply(this, objects);
  };
  THREE.Object3D.prototype.attach = function (this: THREE.Object3D, object: THREE.Object3D) {
    reliefAdded.add(object);
    return attach.call(this, object);
  };
}

const SCENERY_LIGHT_POOL_SIZE = 4;
/** Longest an area change may spend compiling before it is drawn anyway. */
const AREA_PREPARE_TIMEOUT_MS = 3_000;
/** A cold first load also downloads models and links every shader. Past this the world draws regardless. */
const FIRST_PREPARE_TIMEOUT_MS = 30_000;
/** How long the loading menu waits for the first drawn frame; a hidden tab draws none. */
const FIRST_FRAME_TIMEOUT_MS = 3_000;
/** Start building a neighbour's world when the player is this close to its border. */
const BUILD_AHEAD_TILES = 40;
// A continuous walk on the Samsung uses nearly all 40 tiles just building
// Elaris at the capped cadence. Leave time for upload and linking as well.
const PERFORMANCE_BUILD_AHEAD_TILES = 56;
/** A neighbour's world stays resident until the player is this far from its border. */
const NEIGHBOUR_RELEASE_TILES = 64;
/** Flight covers the ground faster, so its neighbour starts sooner and is kept until past the middle. */
const FLIGHT_BUILD_AHEAD_TILES = 72;
const FLIGHT_RELEASE_TILES = 88;
/** Sky, fog and light blend toward a neighbour's over this many tiles from a border. */
const REGION_TINT_TILES = 16;
/** Main-thread time a frame may spend building ahead. */
const BUILD_AHEAD_BUDGET_MS = 4;
/** Flight reaches the border in half the time, so building gets a little more of each frame. */
const FLIGHT_BUILD_AHEAD_BUDGET_MS = 6;
/**
 * What a neighbour built ahead may send to the graphics card in one frame. The
 * time budget can't see this: the call returns at once and the card, on a
 * phone, stalls a later frame.
 */
const UPLOAD_BYTES_PER_FRAME = 1_000_000;
const UPLOAD_SHAPES_PER_FRAME = 48;
/**
 * Entity visuals stream by distance from the player (open-world-plan.md,
 * Phase 2 step 3). Within IN tiles they are built; past OUT they are
 * released. First person's fog ends at 48 tiles and the overhead frustum
 * reaches far less, so nothing visible is ever missing.
 */
const ENTITY_STREAM_IN_TILES = 56;
const ENTITY_STREAM_OUT_TILES = 72;
/** A walk-in room's interior is built once the player comes this close. */
const ROOM_STREAM_TILES = 40;
/** Main-thread time a frame may spend streaming entities and rooms in. */
const STREAM_BUDGET_MS = 3;
import { playerArrows, playerArrowDropSlope, type PlayerArrow } from '../simulation/playerArrows';
import { LOOK_TAP_MAX_MS, LOOK_TAP_MAX_TRAVEL_PX, type WorldPointerIntent, type WorldProjector } from '../presentation/tapLock';
import {MotionTracker,turnTowards,playerStride,creatureGlance} from './animationMotion';
import {creatureStride} from './creatureAnimation';
import { tiledWaterSteps } from './silverfallLandscapeGeometry';
import { isRoadPosition } from '../content/roads';
import { townBuildingsInArea, type TownBuildingDefinition } from '../content/townBuildings';
import { civicStagesDone, districtOpensWhen, hasElarisFallen, isCharterVoteOpen, isCivicRebuilt, isDistrictOpen, isElarisCoreRebuilt, isElarisProtectionRebuilt, isTownBuildingMended, isTownBuildingStanding, townBuildingStatusLabel } from '../simulation/elarisFall';
import { PROTECTION_CHAPTERS } from '../content/elarisProtections';
import { paneWritingNow } from '../presentation/paneWriting';
import { createGlobeKey } from './globeKey';
import { StagedProject, VERDANT_HALL_RISE_HEIGHT, civicPhase, civicRiseHeight, townLookSignature } from './townLook';
import { CHARTER_DISTRICT_IDS, CHARTER_STONES_SITE, DISTRICTS, civicBuilding, districtWaystone, protectionCivicBuilding, type CivicBuildingId } from '../content/civicBuild';
import { openCharters } from '../simulation/civicBuild';
import { npcTownInterior } from '../simulation/npcPresence';
import { npcIsHostile } from '../simulation/npcConsequences';
import { ELARIS_WEST_ENTRANCE, PERMANENT_AIR_PURIFIER, TOWN_PERIMETER_SEGMENTS } from '../content/townDefences';
import { buildOakLeaf, gateStudy } from './gateStudy';
import { riverLook } from './riverLandscape';
import { ELARIS_PUBLIC_WORKBENCH_SIZE, ELARIS_PUBLIC_WORKBENCH_TILE } from '../simulation/elarisWorkbench';
import { ELARIS_PUBLIC_STORAGE_TILE } from '../simulation/elarisStorage';
import { ELARIS_WATER_TEMPLE } from '../content/elarisWaters';
import { buildLakeShrine } from './lakeShrine';
import { templeShore } from './templeShore';
import { CREATURE_DEFINITIONS, creatureDefinition } from '../content/creatures';
import { regionalIdentityForArea } from '../content/regions';
import { buildableById } from '../content/buildingParts';
import { buildSupplyCart } from './supplyCart';
import { disposePropModels, loadPropModels } from './propModels';
import { disposeShopModels, hasShopModel, isShopModelReady, isStreetModelReady, loadShopModels, publicBenchModel, shopModel, shopModelId } from './shopModels';
import { isSupplyRunCart } from '../simulation/supplyRuns';
import { TILE_SIZE, WORLD_PX, WORLD_TILES } from '../config/platform';
import { describeArea, previewAreaActivation } from '../simulation/areas';
import { isWithinWorldBounds } from '../content/world';
import { templeForInstanceKey } from '../content/temples';
import { GARDEN_BED_GROW_TICKS, WOODLOT_GROW_TICKS, gameToolDefinition } from '../config/balance';
import { BUILD_RANGE_PX, newStairLevel, structureMaxHp } from '../simulation/gameplayCommands';
import { DOOR_HEIGHT, WALL_BLOCK_HEIGHT, wallBuildRayTarget } from '../simulation/wallStacking';
import { ceilingBuildRayTarget } from '../simulation/ceilingSupport';
import { coordinateHash } from '../simulation/biomes';
import type {
  AreaThemeId,
  BuildingState,
  GameState,
  RaiderState,
  ResourceNodeState,
  SpeciesId,
} from '../simulation/state';
import type { ModelAssetKey } from './assetRegistry';
import { ModelLibrary, type ModelPlacement } from './modelLibrary';
import { ContactShadows, SceneFinish } from './sceneFinish';
import { worldRenderPixelRatio } from './renderResolution';
import { graphicsSettings, usePerformanceGraphics } from './graphicsSettings';
import { TownEntrance, disposePaintedGround, entranceRoadMaterial, meadowMaterial } from './townEntrance';
import { buildAreaContinuationSteps } from './areaContinuation';
import { TerrainVisibility } from './terrainVisibility';
import { installViewCulling } from './viewCulling';
import { ContinuationScenery } from './areaContinuationScenery';
import { loadWindmill } from './shopModels';
import { verdantMillArt } from './verdantMillArt';
import { sunwheelEnabled } from './sunwheelOrchard';
import { addElarisEntranceArt, elarisEntranceFrame, isElarisStoneStreetTile, warmSignLettering } from './elarisTownArt';
import { QuaterniusArt, VegetationStream, buildStyledSettlement, settlementDoor, styledWaterMaterial, updateStyledWater } from './quaterniusArt';
import type {
  BuildPlacementPresentation,
  InteractionTargetPresentation,
  ThreePresentationState,
} from './presentationState';
import {
  createCreatureRig,
  createPlayerRig,
  createSaddle,
  gatherToolForNode,
  mountSeatOffset,
  RIDER_HIP_HEIGHT,
  type CreatureRig,
  type PlayerRig,
} from './characterRigs';
import { createRaiderRig, type RaiderRig } from './raiderRigs';
import { disposeRaiderModels, loadRaiderModels } from './raiderModels';
import { creatureBodyReady, disposeCreatureBodies, loadCreatureBodies } from './creatureBodies';
import { RAIDER_BODY } from '../content/raiders';
import { HOLLOW_SHARD_HEIGHT, hollowShardPosition } from '../simulation/hollowShards';
import { raiderCharging, raiderOpen, raiderStaggered, raiderWindupProgress } from '../simulation/enemyWindup';
import {
  arrowArcHeight,
  arrowFlightSeconds,
  ArrowShotTracker,
  createArrowMesh,
  type ArrowShot,
} from './raidArrows';
import {
  ELARIS_CAMERA_PITCH_DEGREES,
  ELARIS_CAMERA_YAW_DEGREES,
  elarisCameraOffset,
  type ElarisCameraOrientation,
} from './cameraControls';
import { terrainAt } from '../simulation/landscape';
import {
  ELARIS_SANCTUARY_TILE,
  survivalSchedule,
  type DangerThreat,
} from '../simulation/survivalCycle';
import { activeStormStrikes, stormImpactRadiusPx } from '../simulation/arcaneStorm';
import { pendingSpellImpacts } from '../simulation/spellStatus';
import { takeSpellVisuals } from '../simulation/spellAreas';
import { CAST_COLORS, SPELL_COLORS } from '../content/spells';
import type { SpellElement } from '../simulation/spellPacket';

/** An element modifier recolours the spell it is slotted in (spell-modifiers-plan.md). */
const NATURAL_ELEMENT: Readonly<Record<string, SpellElement>> = { lightning: 'arcane', fireball: 'fire', 'chain-lightning': 'storm', 'flame-nova': 'fire', meteor: 'fire' };
const ELEMENT_COLORS: Readonly<Record<Exclude<SpellElement, 'arcane'>, number>> = {
  fire: 0xff8a3d, frost: 0x9fe3ff, storm: 0x6ff3dc, earth: 0xc9a36b, water: 0x3d8bff, air: 0xe6fbff,
};
/** The colours Bolt, Fireball, Shield and Levitation ship with. */
const { lightning: BOLT_COLOR, fireball: FIREBALL_COLOR, shield: SHIELD_COLOR, levitation: LEVITATION_COLOR } = CAST_COLORS;
import { workerCreaturePlacements, workerCreaturePose } from '../presentation/workerCreatures';
import { easeFollowerToward, followerCreaturePlacements, followerAssistanceLift, followerRadiusTiles, type GatherAssistancePresentation } from '../presentation/followerCreatures';
import { COMPANION_ASSIST_MS, COMPANION_STRIKE_AT, companionAssistTarget, companionLungePosition, detectCompanionAssist } from '../presentation/companionAssist';
import {
  applyArcaneStrikeFrame,
  arcaneStrikeFrame,
  createArcaneStrikeVisual,
  type ArcaneStrikeVisual,
} from './arcaneStormRigs';
import {
  DANGER_PRESENTATION,
  playerExposedTo,
  purifierCoveragePreview,
} from '../scenes/dangerPresentation';
import { HarvestDebris } from './harvestDebris';
import {CombatEffects,COMBAT_PALETTE} from './combatEffects';
import { TownRoom, type TownRoomSnapshot } from './townRooms';
import { clearFraction, measureAhead } from './cameraBlockers';
import { townBuildingShell } from '../content/interiors';
import {
  FIRST_PERSON_EYE_HEIGHT, FIRST_PERSON_FAR, FIRST_PERSON_FOG_FAR, FIRST_PERSON_FOG_NEAR,
  FIRST_PERSON_FOV_DEGREES, FIRST_PERSON_NEAR, firstPersonView, groundForward,
  THIRD_PERSON_PIVOT_HEIGHT, thirdPersonCameraOffset, thirdPersonCameraPosition, thirdPersonPullIn,
  pinchZoomDistance, wheelZoomFactor,
} from './firstPersonView';
import { MouseLook, type MouseButtonIntent } from './mouseLook';
import {
  composeHeroEnvironment,
  isGroundOccluder,
  type EnvironmentPlacement,
  type HeroEnvironmentComposition,
} from './environmentComposition';
import {
  atmosphereCue,
  cameraRevealCue,
  creatureTraceStyle,
} from './wowPresentation';
import { siteViewsForArea, type SiteView } from '../presentation/siteViews';
import { doorSwingSeconds, doorSwingTarget } from './doorPresentation';
import { ResourceGrounding, ROCK_BASE_Y, TREE_BASE_Y } from './resourceGrounding';
import { WoodlandSky } from './woodlandSky';
import { globeRoomCue, globeSkyWanted, type GlobeRoomCue } from './globeSky';
import { globeCrackStage } from '../presentation/globeCrack';
import { GIANT_OBJECT_REACH_TILES, standingGiantObject } from '../simulation/giantObjects';
import { createGiantObject } from './globeGiantProps';
import { PoisonMist } from './poisonMist';
import { GlobeSnow } from './globeSnow';
import { GlobeRim } from './globeRim';
import { isBeyondGlobeRim } from '../content/snowGlobe';
import { globeHazeColor } from './globeHaze';
import { ChallengeRing } from './challengeRing';
import { QuestBeam } from './questBeam';
import { CreatureShots, creatureTell, strikeFollowThrough } from './creatureTells';
import { SpellStatusMarkers, type StatusBody } from './spellStatusMarkers';
import { spellStatusTargets } from '../simulation/spellStatus';
import { PRACTICE_DUMMY_TOP_TILES, practiceDummy } from '../simulation/practiceDummies';
import { MASTERWORKS } from '../content/masterworks';
import { SPELL_REACTIONS } from '../content/spellReactions';
import { questChallengeRing } from '../simulation/questChallenges';
import { addGroundedTreeWind, updateTreeWind } from './groundedTreeWind';
import { FirstPersonHands, firstPersonHandsFrame } from './firstPersonHands';
import { DurationWindow, type DurationStats } from '../platform/durationWindow';
import { dampBanks, softenStreet, woodlandSurfaceTextureSteps } from './woodlandSurface';
import { syncElarisShade } from './elarisShade';
import { disposeGroundCover, updateUnderstory } from './woodlandUnderstory';
import { surfaceMotion } from './surfaceMotion';
import { photoSkyLighting, woodlandLighting } from './woodlandLighting';
import { createGroveTree } from './groveTree';
import { buildSettlementCraft } from './settlementCraft';
import { RegionalTrees, batchedTreeCutaway } from './regionalTrees';
import { REGIONAL_ART, REGIONAL_SCENE_PALETTE } from './regionalPalette';
import { addRegionalLandmarkCraft } from './regionalLandmarks';
import { Sculpt } from './characterSculpt';
import { furnaceBurning } from './buildingEffects';
import { ConstructionArt, placeConstruction } from './constructionArt';
import { PlantArt, PlantBatches } from './plantBatches';
import { createConstructionLeaf, createConstructionModel } from './constructionModels';
import { CraftGeometry, CRAFT } from './craftGeometry';
import { TempleExterior, TEMPLE_CORNERS } from './templeExteriors';
import { TerrainRelief } from './terrainRelief';
import { earthExteriorSolidTile } from '../content/earthTempleExterior';
// Elemental temples, grey placeholders (Claude): interior parts, boss, storm rings. See templePlaceholders/shared.ts.
import { TemplePlaceholderScene } from './templePlaceholders';
import { FishingLineVisual } from './fishingLine';
import { AGX_EXPOSURE_SCALE, DAYLIGHT_AMBIENT_SCALE, DAYLIGHT_SUN_SCALE, installAerialFog, REALISM_TONE_MAPPING, ShadowCadence, snapSunToTexels } from './realismFinish';

/** Where the sun sits relative to the view focus; its direction never changes. */
const SUN_OFFSET = new THREE.Vector3(-24, 34, -18);
const MOON_DIRECTION = new THREE.Vector3(26, 30, 20).normalize();
const REFERENCE_AZIMUTH = Math.atan2(SUN_OFFSET.z, SUN_OFFSET.x);
const CLEAR_HORIZON = new THREE.Color(0xbed6ed);
const SKY_BOUNCE = new THREE.Color(0xe8f4dc);
const COOL_SHADE = new THREE.Color(0x99bde8);
const WARM_SUN = new THREE.Color(0xffdcad);

const WORLD_UNIT_PX = TILE_SIZE;

/**
 * Growing facilities (Woodlot Planter, Garden Bed) render the crop they
 * produce at the crop's own size, so a mature planter and the wild node it
 * replaces share a silhouette. Growth is quantized into stages: the entity
 * signature carries the stage, so the plot rebuilds exactly when its visible
 * size changes rather than every tick.
 */
const CROP_GROWTH_STAGES = 5;

function cropGrowthStage(progressTicks: number, growTicks: number): number {
  return Math.min(CROP_GROWTH_STAGES, Math.floor((progressTicks / growTicks) * CROP_GROWTH_STAGES));
}

/** Quantized 0..1 growth, matching the stage in the entity signature. */
function woodlotGrowth(building: BuildingState): number {
  return cropGrowthStage(building.woodlot?.progressTicks ?? 0, WOODLOT_GROW_TICKS) / CROP_GROWTH_STAGES;
}

function gardenGrowth(building: BuildingState): number {
  return cropGrowthStage(building.garden?.progressTicks ?? 0, GARDEN_BED_GROW_TICKS) / CROP_GROWTH_STAGES;
}

/** Doors and gates share the same hinge angle in both views. */
const DOOR_OPEN_ANGLE = -Math.PI / 2;
const PLAYER_Y = 0.04;

/**
 * Raider tuning (three units = tiles). Positions come from the fixed-step sim
 * in whole pixels, so the rig chases its tick position instead of snapping to
 * it.
 */
/**
 * Short creatures share a minimum level-label height; taller silhouettes get
 * extra clearance based on their sculpt's bounds, including antlers and tails.
 */
const CREATURE_PLATE_HEIGHT = 1.6;

const RAIDER_FOLLOW_RATE = 0.0008;
const RAIDER_TURN_RATE = 0.0015;
/** Muzzle of the turret barrel and the player's draw, for arrow origins. */
const TURRET_MUZZLE_Y = 0.63;
const PLAYER_DRAW_Y = 1.2;

/** Clear-weather distance fog, restored whenever the danger phase is not biting. */
const BASE_FOG_NEAR = 34;
const BASE_FOG_FAR = 76;

/**
 * A danger phase settles over the whole world — sky, light and distance haze —
 * at the same pace for everyone, sheltered or not.
 */
const DANGER_FOG_FADE_IN_SECONDS = 0.9;
const DANGER_FOG_FADE_OUT_SECONDS = 0.7;
/**
 * The exposure tint is the player's own cue: a slight full-screen hue while the
 * threat can reach them, eased so stepping through a doorway is a soft
 * breath rather than a hard cut.
 */
const EXPOSURE_TINT_FADE_IN_SECONDS = 1.1;
const EXPOSURE_TINT_FADE_OUT_SECONDS = 0.6;
const EXPOSURE_CHECK_MS = 200;
const DANGER_MASK_REFRESH_MS = 400;
const PROTECTION_HIGHLIGHT_COLOR = 0x79efc2;
const PROTECTION_HIGHLIGHT_ALPHA = 0.09;

export interface ThreeRendererSnapshot {
  readonly graphicsDevice: string;
  readonly graphicsMode: 'performance' | 'quality';
  readonly renderWidth: number;
  readonly renderHeight: number;
  readonly renderPixelRatio: number;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly visibleModels: number;
  readonly placementActive: boolean;
  readonly placementValid: boolean | null;
  readonly placementTileX: number | null;
  readonly placementTileY: number | null;
  readonly targetKind: InteractionTargetPresentation['kind'] | null;
  /** Whether the last overworld frame was drawn through the first-person camera. */
  readonly firstPerson: boolean;
  readonly effectParticles: number;
  readonly combatEffectInstances:number;
  /** Raid wave currently rigged, and arrows still in the air over it. */
  readonly raiderRigs: number;
  readonly followerRigs: number;
  readonly batchPreviewParts: number;
  /** Strike markers currently rigged, and how many of them are landing. */
  readonly stormMarkers: number;
  readonly stormImpacts: number;
  readonly arrowsInFlight: number;
  /** True while the player stands inside a walk-in town building. */
  readonly interiorActive: boolean;
  readonly interiorId: string | null;
  readonly townRooms: readonly TownRoomSnapshot[];
  /** Synchronous cost of tearing down and rebuilding the scene for one area. */
  readonly areaRebuild: DurationStats;
  /** Cost of swapping in a neighbour's world built ahead (a walking crossing). */
  readonly areaSwap: DurationStats;
  /** The neighbour built ahead (or kept for walking back), and whether it can be swapped in. */
  readonly spareArea: string | null;
  readonly spareReady: boolean;
  /** CPU time inside each drawn frame (scene update plus GPU submission), independent of vsync. */
  readonly frameWork: DurationStats;
  /** Drawn world intervals; simulation frames may be more frequent. */
  readonly renderIntervals: DurationStats;
}

interface FeedbackParticle {
  readonly mesh: THREE.Mesh;
  readonly velocity: THREE.Vector3;
  age: number;
  readonly lifetime: number;
  readonly gravity?: number;
  readonly spinX?: number;
  readonly spinZ?: number;
  readonly scaleFrom?: number;
  readonly scaleTo?: number;
  readonly baseScale?: THREE.Vector3;
}

/** A raider rig plus the smoothed transform it is chasing. */
interface RaiderVisual {
  readonly rig: RaiderRig;
  x: number;
  z: number;
  heading: number;
  /** Distance covered since the last frame, which decides walk versus idle. */
  moving: boolean;
}

interface FlyingArrow {
  readonly mesh: THREE.Group;
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  readonly arc: number;
  readonly duration: number;
  readonly killed: boolean;
  elapsed: number;
}

/** A walk-in town building: its room, its doorway leaf, and its cutaway. */
interface TownRoomEntry {
  readonly room: TownRoom;
  /** The exterior shell group, exempt from occluder fading while the player is inside. */
  readonly shell: THREE.Group;
  /**
   * Shared by every material of the shell. Its height sits far above the roof
   * until the player is inside in the overhead view, when it drops to waist
   * height and the roof and upper walls are cut away.
   */
  readonly cut: THREE.Plane;
  readonly label: THREE.Sprite;
  /** The interior is built (`room.construction` finished). */
  built: boolean;
  /** Built and compiled; until then the interior stays hidden. */
  ready: boolean;
}

/** Height the overhead cutaway clips a shell to while the player is inside it. */
const TOWN_CUTAWAY_HEIGHT = 1.3;
/** How far around the third-person lens the wall check looks, in tiles. */
const THIRD_PERSON_LENS_MARGIN = 0.35;
/** Rock and buildings this much further off are measured for that check a little each frame, before it needs them. */
const THIRD_PERSON_MEASURE_AHEAD = 6;
/**
 * Flight test, per creature: its size grown to carry a rider, the length of
 * its run clip in the air, and the legs tucked under the tail.
 */
const FLYER_LOOKS: Record<FlyerId, { scale: number; beatMs: number; tuck: readonly (readonly [string, number])[] }> = {
  quillfinch: { scale: 1.7, beatMs: 700, tuck: [['thighL', 1.2], ['thighR', 1.2], ['shinL', .5], ['shinR', .5]] },
  // Broad, slow wings; its legs already hang.
  mistmoth: { scale: 1.7, beatMs: 1100, tuck: [] },
};

/** A cut plane parked here clips nothing. */
const TOWN_CUT_OPEN = 1e4;
/** The modelled Arena, to the tips of its flags: its stages end at the footing, the rails and the banners. */
const ARENA_HEIGHT = 5.2;
/** Town doors open inward; placed doors keep DOOR_OPEN_ANGLE. */
const TOWN_DOOR_OPEN_ANGLE = Math.PI * 0.52;

interface SceneOccluder {
  readonly object: THREE.Object3D;
  readonly radius: number;
  readonly minimumOpacity: number;
  readonly materials: readonly THREE.Material[];
  readonly baseOpacity: readonly number[];
  opacity: number;
  readonly scope: 'world' | 'entity';
}

interface LandmarkBeacon {
  readonly root: THREE.Group;
  readonly beamMaterial: THREE.MeshBasicMaterial;
  readonly halo: THREE.Mesh;
  readonly baseOpacity: number;
}


/**
 * The `paint-*` intents predate aim-then-build: a drag with a ghost out now
 * only slides the ghost, and nothing is committed until Place. The names are
 * kept because they still mean "a drag while a ghost is out".
 */
type WorldPointerHandler = (
  worldX: number,
  worldY: number,
  intent: WorldPointerIntent,
  clientX: number,
  clientY: number,
  wallHeight?: number,
  /** Sent with `look-tap` only: where a world point is drawn on screen. */
  project?: WorldProjector,
) => void;

export function worldToThree(x: number, y: number): { x: number; z: number } {
  return { x: x / WORLD_UNIT_PX, z: y / WORLD_UNIT_PX };
}


type DoorPivot = { pivot: THREE.Object3D; oppositePivot?: THREE.Object3D; cx: number; cz: number; angle?: number };
type AreaPalette = { sky: number; ground: number; patch: number; accent: number };

/**
 * Everything the renderer builds for one area: its ground, scenery, town,
 * entities and the bookkeeping that animates them. The renderer draws one
 * slot; a walking crossing swaps in a neighbour's slot that was built ahead,
 * hidden, instead of rebuilding (open-world-plan.md, Phase 2 step 2).
 */
/** A civic building drawn rising: its restored model clipped at a height that follows the ledger. */
interface CivicRiseEntry { id: CivicBuildingId; cut: THREE.Plane; height: number }

class WorldSlot {
  townsfolk?: Townsfolk;
  /** The Blender loader is independent of the legacy model library. Include
   * the final attachment, clipping and fallback work in shader preparation. */
  readonly settlementReady: Promise<void>[] = [];
  pendingCompiles = 0;
  retired = false;
  /** The slot's only scene child; holds the world, entity and construction roots. */
  readonly group = new THREE.Group();
  readonly root = new THREE.Group();
  readonly entityRoot = new THREE.Group();
  readonly constructionArt = new ConstructionArt();
  /** Harvestable plants and berry bushes, drawn together. */
  readonly plants: PlantBatches;
  areaKey = '';
  restorationSignature = '';
  palette: AreaPalette | null = null;
  /** This area's relief heights, copied into the shared relief texture when shown. */
  reliefData: Uint8Array | null = null;
  entrance: TownEntrance | null = null;
  worldArt: QuaterniusArt | null = null;
  vegetation: VegetationStream | null = null;
  continuationScenery: ContinuationScenery | null = null;
  reliefGround: THREE.Mesh | null = null;
  readonly terrainVisibility = new TerrainVisibility();
  waystone: THREE.Object3D | null = null;
  woodlandSurface: THREE.DataTexture | null = null;
  entitySignature = '';
  modelCount = 0;
  readonly entityVisuals = new Map<string, { signature: string; root: THREE.Object3D }>();
  readonly creatureRigs = new Map<string, CreatureRig>();
  /** Hinged leaf pivots for placed doors, plus each door's tile-space center. */
  readonly doorPivots = new Map<string, DoorPivot>();
  readonly resourceHp = new Map<string, number>();
  readonly previousDrops = new Map<string, { x: number; y: number }>();
  readonly occluders: SceneOccluder[] = [];
  /** Walk-in rooms of this area's town buildings. */
  readonly townRooms: TownRoomEntry[] = [];
  /** Civic buildings under construction: their cut plane rises with each lay. */
  readonly civicRises: CivicRiseEntry[] = [];
  /** Town projects that redraw themselves when their stage changes. */
  readonly stagedProjects: StagedProject[] = [];
  /** Permanent Elaris gates live in the world root, so entity rebuilds do not discard them. */
  readonly townGatePivots = new Map<string, DoorPivot>();
  readonly townGateOpenness = new Map<string, number>();
  landmarkBeacon: LandmarkBeacon | null = null;
  /** Nell inside the Elaris west gate until the first walk through the ruins is done. */
  ruinsSurvivor: THREE.Object3D | null = null;
  survivorRig?:PlayerRig;
  templeExterior: TempleExterior | null = null;
  silverfall: SilverfallArt | null = null;
  previewSpan: THREE.Object3D | undefined;
  stillwater: StillwaterCausewayArt | null = null;
  routeScenery: RouteScenery | null = null;
  /** Each field-site container's closed and searched meshes, keyed `${siteId}#${index}`. */
  readonly siteCrates = new Map<string, { closed: THREE.Object3D; searched: THREE.Object3D }>();
  siteCrateSignature = '';
  /** Building ahead: the build steps still to run (null once built). */
  steps: Generator<void, void> | null = null;
  /** Built, uploaded and compiled; can be swapped in this frame. */
  ready = false;
  /** Built and compiled, though not everything is on the graphics card yet. */
  crossable = false;
  /** The drawn area this slot borders, and its direction from there. */
  fromKey = '';
  dx = 0;
  dy = 0;
  preparing = false;
  /** While true, `view` answers with this slot's area instead of the live one. */
  previewing = false;
  /** What `view` answers with while previewing: the area's live slices. */
  preview: Record<PropertyKey, unknown> = {};
  /** The state build code reads for this slot (see Elaris3DRenderer.state). */
  view: GameState | null = null;
  /** Where the slot is drawn: (0, 0) when it is the current area, one area width over as a neighbour. */
  readonly origin = new THREE.Vector2();
  /** A streamed entity sync in progress, and when the last one started. */
  entitySync: Generator<void, void> | null = null;
  syncedAt = Number.NEGATIVE_INFINITY;
  /**
   * The neighbour's saved roamers and site guards, standing still where the
   * simulation left them (it does not tick a neighbour). Empty while the slot
   * is the current area: the live raiders then live in the renderer's
   * `raiderRoot`, and a crossing hands rigs between the two by id.
   */
  readonly raiderRoot = new THREE.Group();
  readonly raiderVisuals = new Map<string, RaiderVisual>();
  /** The roster `raiderVisuals` was last matched against. */
  raiderRoster: readonly RaiderState[] | null = null;

  constructor(plantArt: PlantArt) {
    this.plants = new PlantBatches(plantArt);
    this.group.name = 'world.slot';
    this.raiderRoot.name = 'world.slot.raiders';
    this.group.add(this.root, this.entityRoot, this.plants.root, this.constructionArt.root, this.constructionArt.effects.root, this.raiderRoot);
  }
}

/**
 * A presentation-only 3D frontend for the existing deterministic simulation.
 * Phaser continues to own input, menus, commands, and fixed-step state.
 */
export class Elaris3DRenderer {
  private readonly scene = new THREE.Scene();
  /** The authoritative simulation state. */
  private readonly liveState: GameState;
  /**
   * What build and sync code reads: `liveState`, except while a slot is being
   * built ahead, when it is that slot's view of the neighbouring area.
   */
  private state: GameState;
  private readonly camera = new THREE.OrthographicCamera(-12, 12, 12, -12, 0.1, 160);
  /**
   * First person's camera. It sits at the render pose and turns only when the
   * look drag (or Q/E) turns it: no lerp, bob, roll or FOV change, ever.
   */
  private readonly firstPersonCamera = new THREE.PerspectiveCamera(
    FIRST_PERSON_FOV_DEGREES, 1, FIRST_PERSON_NEAR, FIRST_PERSON_FAR,
  );
  /** Whether the last overworld frame was drawn in first person. */
  private firstPersonFrame = false;
  /** Whether the last first-person frame was drawn from behind the character. */
  private thirdPersonFrame = false;
  /** Third person's current boom length: walls pull it in, open ground lets it back out. */
  private thirdPersonDistance = firstPersonView.thirdPersonZoom;
  /** The zoom the last frame used, so a zoom gesture moves the camera at once. */
  private thirdPersonZoomFrame = firstPersonView.thirdPersonZoom;
  /** A two-finger pinch on the look pad: zooms, and crosses between first and third person. */
  private pinch: { id: number; x: number; y: number; startSpread: number; startZoom: number } | null = null;
  /** The pointer currently dragging the first-person look, if any. */
  /** `tap` is the press's start while it may still be a look-tap (see presentation/tapLock.ts); null once it cannot be. */
  private lookPointer: { id: number; x: number; y: number; tap?: { x: number; y: number; at: number } | null } | null = null;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly shadowCadence: ShadowCadence;
  private readonly graphicsDevice: string;
  private performanceMode = false;
  private skippedForBuild = false;
  private compactCrowd = false;
  /** See warmStreamedArt: added to the scene only while preparing. */
  private readonly streamWarmup = Object.assign(new THREE.Group(), { name: 'stream.warmup', visible: false });
  private readonly warmTreeThemes = new Set<AreaThemeId>();
  /** Bound while compiling shadow programs before the sun's map exists. */
  private shadowWarmTarget: THREE.WebGLRenderTarget | null = null;
  /** Sculpted once, copied per node (see sculptedCopy). */
  private readonly sculptTemplates = new Map<string, THREE.Mesh>();
  private readonly finish: SceneFinish;
  private readonly contactShadows = new ContactShadows();
  private readonly terrainRelief = new TerrainRelief();
  private environmentTarget: THREE.WebGLRenderTarget | null = null;
  private environmentScale = 1;
  private environmentRotation = 0;
  private readonly sunDirection = new THREE.Vector3();
  private readonly lightOffset = new THREE.Vector3();
  private readonly regionalTrees=new RegionalTrees();
  private disposed = false;
  private readonly resourceGrounding = new ResourceGrounding();
  private readonly woodlandSky = new WoodlandSky({ globe: globeSkyWanted() });
  private readonly poisonMist = new PoisonMist(this.woodlandSky.globe);
  private readonly globeSnow = new GlobeSnow();
  /** The world's edge: drift floor and drop past the rounded outline. */
  private readonly globeRim: GlobeRim;
  /** Fog and horizon colour inside the globe; reused every frame. */
  private readonly globeHaze = new THREE.Color();
  /** The Far Room's light from the last atmosphere update; the globe snow reads it. */
  private globeRoom: GlobeRoomCue = globeRoomCue(0, 0, null, 0);
  /** The ground ring of a running `endure` quest challenge. */
  private readonly challengeRing = new ChallengeRing();
  private readonly questBeam = new QuestBeam();
  private readonly creatureShots = new CreatureShots();
  private readonly statusMarkers = new SpellStatusMarkers();
  private readonly firstPersonHands = new FirstPersonHands();
  private readonly models = new ModelLibrary();
  private readonly plantArt = new PlantArt(this.models);
  /** The area being drawn. Build code reaches its parts through the accessors below. */
  private world = new WorldSlot(this.plantArt);
  /** A neighbour's world being built ahead, or the previous area kept for walking back. */
  private spare: WorldSlot | null = null;
  private get worldRoot(): THREE.Group { return this.world.root; }
  private get entityRoot(): THREE.Group { return this.world.entityRoot; }
  private get constructionArt(): ConstructionArt { return this.world.constructionArt; }
  private get areaKey(): string { return this.world.areaKey; }
  private set areaKey(value: string) { this.world.areaKey = value; }
  private get restorationSignature(): string { return this.world.restorationSignature; }
  private set restorationSignature(value: string) { this.world.restorationSignature = value; }
  private get entrance(): TownEntrance | null { return this.world.entrance; }
  private set entrance(value: TownEntrance | null) { this.world.entrance = value; }
  private get worldArt(): QuaterniusArt | null { return this.world.worldArt; }
  private set worldArt(value: QuaterniusArt | null) { this.world.worldArt = value; }
  private get vegetation(): VegetationStream | null { return this.world.vegetation; }
  private set vegetation(value: VegetationStream | null) { this.world.vegetation = value; }
  private get continuationScenery(): ContinuationScenery | null { return this.world.continuationScenery; }
  private set continuationScenery(value: ContinuationScenery | null) { this.world.continuationScenery = value; }
  private get reliefGround(): THREE.Mesh | null { return this.world.reliefGround; }
  private set reliefGround(value: THREE.Mesh | null) { this.world.reliefGround = value; }
  private get woodlandSurface(): THREE.DataTexture | null { return this.world.woodlandSurface; }
  private set woodlandSurface(value: THREE.DataTexture | null) { this.world.woodlandSurface = value; }
  private get entitySignature(): string { return this.world.entitySignature; }
  private set entitySignature(value: string) { this.world.entitySignature = value; }
  private get modelCount(): number { return this.world.modelCount; }
  private set modelCount(value: number) { this.world.modelCount = value; }
  private get entityVisuals(): WorldSlot['entityVisuals'] { return this.world.entityVisuals; }
  private get creatureRigs(): WorldSlot['creatureRigs'] { return this.world.creatureRigs; }
  private get doorPivots(): WorldSlot['doorPivots'] { return this.world.doorPivots; }
  private get resourceHp(): WorldSlot['resourceHp'] { return this.world.resourceHp; }
  private get previousDrops(): WorldSlot['previousDrops'] { return this.world.previousDrops; }
  private get occluders(): WorldSlot['occluders'] { return this.world.occluders; }
  private get townRooms(): WorldSlot['townRooms'] { return this.world.townRooms; }
  private get civicRises(): WorldSlot['civicRises'] { return this.world.civicRises; }
  private get townGatePivots(): WorldSlot['townGatePivots'] { return this.world.townGatePivots; }
  private get townGateOpenness(): WorldSlot['townGateOpenness'] { return this.world.townGateOpenness; }
  private get landmarkBeacon(): LandmarkBeacon | null { return this.world.landmarkBeacon; }
  private get ruinsSurvivor(): THREE.Object3D | null { return this.world.ruinsSurvivor; }
  private set ruinsSurvivor(value: THREE.Object3D | null) { this.world.ruinsSurvivor = value; }
  private set landmarkBeacon(value: LandmarkBeacon | null) { this.world.landmarkBeacon = value; }
  private get templeExterior(): TempleExterior | null { return this.world.templeExterior; }
  private set templeExterior(value: TempleExterior | null) { this.world.templeExterior = value; }
  private get siteCrates(): WorldSlot['siteCrates'] { return this.world.siteCrates; }
  private get siteCrateSignature(): string { return this.world.siteCrateSignature; }
  private set siteCrateSignature(value: string) { this.world.siteCrateSignature = value; }
  /** An area change is compiling behind the travel cover; frames are skipped. */
  private areaPreparing = false;
  private readonly geometryUploader = new GeometryUploader();
  /** Frames drawn since the last area change finished preparing. */
  private areaFramesDrawn = 1;
  private readonly playerRoot = new THREE.Group();
  private readonly actorRoot = new THREE.Group();
  private readonly boatHull = new THREE.Group();
  private readonly feedbackRoot = new THREE.Group();
  private readonly placementRoot = new THREE.Group();
  private readonly placementRangeRing = new THREE.Mesh(
    new THREE.RingGeometry(BUILD_RANGE_PX / TILE_SIZE - 0.045, BUILD_RANGE_PX / TILE_SIZE + 0.045, 72),
    new THREE.MeshBasicMaterial({ color: 0xffe7a0, transparent: true, opacity: 0.48, side: THREE.DoubleSide, depthWrite: false }),
  );
  private readonly selectionRoot = new THREE.Group();
  private readonly batchRoot = new THREE.Group();
  private readonly shelterGuideRoot = new THREE.Group();
  private readonly journeyRoot = new THREE.Group();
  private journeySignature = '';
  private batchSignature = '';
  private shelterGuideSignature = '';
  /** Flat coverage preview, visible only while placing or inspecting a purifier. */
  private readonly protectionRoot = new THREE.Group();
  private protectionRequest = '';
  private lastProtectionSyncAt = Number.NEGATIVE_INFINITY;
  private readonly harvestDebris = new HarvestDebris();
  private readonly combatEffects = new CombatEffects();
  private lastCombatActionId=Number.NEGATIVE_INFINITY;
  private lastTameThrowId=Number.NEGATIVE_INFINITY;
  private lastProjectileHits: ThreePresentationState['projectileHits'];
  /** Battle-companion assists, detected from `nextBattleAbilityTick` diffs; presentation only. */
  private readonly companionAssistSeen = new Map<string, number>();
  private companionAssist: { creatureId: string; startedAt: number; x: number; y: number; struck: boolean } | null = null;
  private lastStrikePoint: { id: number; x: number; y: number; at: number } | null = null;
  /** Each follower's eased formation spot, kept apart from the drawn pose so a lunge never drags the formation. */
  private readonly followerBase = new Map<string, { x: number; z: number }>();
  /**
   * The one light every room shares. It always exists — moved to the building
   * the player is in and dimmed to nothing outside — so walking through a
   * doorway never changes the scene's light count or recompiles a shader.
   */
  private readonly roomLight = new THREE.PointLight(0xffc98a, 0, 7.5, 2);
  private readonly focusRing: THREE.Mesh;
  /** The cast line and bobber; hidden while no line is out. */
  private readonly fishingLine = new FishingLineVisual();
  private rodTip: THREE.Object3D | null = null;
  private readonly playerRing: THREE.Mesh;
  private readonly magicShield = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16),
    new THREE.MeshBasicMaterial({ color: SHIELD_COLOR, transparent: true, opacity: .23, depthWrite: false, wireframe: true }));
  /** Levitation's hover glow under the feet, in the spell's colour. */
  private readonly levitationGlow = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.62, 28),
    new THREE.MeshBasicMaterial({ color: LEVITATION_COLOR, transparent: true, opacity: .45, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  private targetStatus: THREE.Sprite | null = null;
  private readonly resizeObserver: ResizeObserver;
  private worldRevision = 0;
  private lastFrameAt = performance.now();
  // Open-world baseline (open-world-plan.md, Phase 0): what a load costs today
  // and what an ordinary frame costs, readable from Admin → Diagnostics.
  private readonly areaRebuildTimes = new DurationWindow(30);
  private readonly areaSwapTimes = new DurationWindow(30);
  private readonly frameWorkTimes = new DurationWindow(240);
  private renderIntervals = new DurationWindow(240);
  private lastPresentedAt: number | null = null;
  private readonly motionTracker=new MotionTracker();
  private lastGatherKind:ResourceNodeState['kind']|null=null;
  private previousPlayerHp=Number.POSITIVE_INFINITY;
  private playerHurtAt=Number.NEGATIVE_INFINITY;
  private cameraTarget = new THREE.Vector3();
  private presentationProvider: (() => ThreePresentationState | null) | null = null;
  private placementSignature = '';
  private selectionSignature = '';
  private targetSignature = '';
  private readonly particles: FeedbackParticle[] = [];
  private readonly templePlaceholders = new TemplePlaceholderScene();
  private readonly lastCreatureTraceAt = new Map<string, number>();
  private areaRevealStartedAt = performance.now();
  private readonly dangerOverlay: HTMLDivElement;
  private dangerFogStrength = 0;
  /** The threat being shown; latched while it fades out so the sky never flips to the next one. */
  private dangerThreat: DangerThreat = 'fog';
  private exposureStrength = 0;
  private playerExposed = false;
  private lastExposureCheckAt = Number.NEGATIVE_INFINITY;
  private tintThreat: DangerThreat | null = null;
  private tintOpacity = -1;
  private protectionSignature = '';
  // Raiders live outside entityRoot: they move every tick, and entityRoot is
  // torn down and rebuilt whenever the entity signature changes.
  private readonly raiderRoot = new THREE.Group();
  private readonly raidEmergenceArt = new RaidEmergenceArt();
  private readonly raiderVisuals = new Map<string, RaiderVisual>();
  private readonly hollowShardMeshes = new Map<number, THREE.Group>();
  // Working creatures live outside entityRoot for the same reason as raiders:
  // they walk their worksite loop every frame.
  private readonly workerRoot = new THREE.Group();
  private readonly workerRigs = new Map<string, CreatureRig>();
  private readonly followerRigs = new Map<string, CreatureRig>();
  /** When a still-following creature last lost its formation slot; its rig waits briefly instead of popping out. */
  private readonly followerSlotLostAt = new Map<string, number>();
  /** The direction the party trails behind, turned gradually so a sharp turn swings the followers round instead of teleporting them. */
  private followerFormationAngle: number | null = null;
  // Strike markers live beside the raiders for the same reason: they are
  // short-lived, they move with the simulation rather than the map, and they
  // must survive the entity rebuild that an area change performs.
  private readonly stormRoot = new THREE.Group();
  private readonly stormVisuals = new Map<string, ArcaneStrikeVisual>();
  /** Player ground spells (Meteor) mid-telegraph, keyed by impact id. */
  private readonly spellImpactVisuals = new Map<number, ArcaneStrikeVisual>();
  private stormImpactsShown = 0;
  private readonly arrowRoot = new THREE.Group();
  private readonly arrows: FlyingArrow[] = [];
  private readonly playerArrowMeshes = new Map<number, THREE.Group>();
  private readonly arrowTracker = new ArrowShotTracker();
  /** Persisted openness (0 closed → 1 open) per door, survives entity rebuilds. */
  private readonly doorOpenness = new Map<string, number>();
  private playerRig!: PlayerRig;
  /** Ridden creature under the player, rebuilt only when the species changes. */
  private readonly mountRoot = new THREE.Group();
  private mountRig: CreatureRig | null = null;
  private mountSpecies: SpeciesId | null = null;
  /** The flight test's bird is in the air. */
  private flyingFrame = false;
  private cameraOrientation: ElarisCameraOrientation = {
    yawDegrees: ELARIS_CAMERA_YAW_DEGREES,
    pitchDegrees: ELARIS_CAMERA_PITCH_DEGREES,
  };
  /**
   * Free movement walks at any angle, so the rig turns toward the direction the
   * render pose actually travelled, not the four-way saved facing. `travelAnchor`
   * only advances once the pose has moved a visible distance, so a slow walk
   * still accumulates a heading and sub-pixel jitter never spins the rig.
   */
  private travelAngle = 0;
  private travelAnchor: { x: number; z: number } | null = null;
  private travelFacing: GameState['player']['facing'] | null = null;
  private travelMovedAt = Number.NEGATIVE_INFINITY;
  private readonly hemisphere = new THREE.HemisphereLight(0xdaf2e1, 0x35422e, 2.2);
  private readonly sun = new THREE.DirectionalLight(0xfff0cf, 3.6);
  private readonly fill = new THREE.DirectionalLight(0x7aa6b6, 0.75);
  private readonly playerLight = new THREE.PointLight(0xffdda1, 0.28, 5.2, 2);
  /** Fixed real lights that scenery `worldLight()`s shine through (see pointLightPool.ts). */
  private readonly lightPool = new PointLightPool(this.scene, SCENERY_LIGHT_POOL_SIZE);
  private worldPointerHandler: WorldPointerHandler | null = null;
  /** Desktop mouse capture; the scene says when it may capture and what the buttons do. */
  private mouseLook: MouseLook | null = null;
  private mouseCaptureAllowed: () => boolean = () => false;
  private mouseButtonHandler: ((intent: MouseButtonIntent) => void) | null = null;
  private mouseCaptureChangeHandler: ((captured: boolean) => void) | null = null;
  private heldPointer: {
    id: number;
    clientX: number;
    clientY: number;
    worldX: number;
    worldY: number;
    opened: boolean;
    painting: boolean;
    wallBlockPixels: number;
    timer: number;
  } | null = null;

  constructor(
    private readonly container: HTMLElement,
    state: GameState,
    private readonly hideRaiderNameplates = false,
  ) {
    this.liveState = state;
    this.globeRim = new GlobeRim(state);
    this.state = state;
    // Scene antialiasing belongs to the composer's target; the output is a quad.
    installAerialFog();
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    const gl = this.renderer.getContext();
    const deviceInfo = gl.getExtension('WEBGL_debug_renderer_info');
    this.graphicsDevice = String(gl.getParameter(deviceInfo ? deviceInfo.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    this.performanceMode = usePerformanceGraphics(graphicsSettings.preference, this.graphicsDevice);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = REALISM_TONE_MAPPING;
    this.renderer.toneMappingExposure = 1.04 * AGX_EXPOSURE_SCALE;
    installViewCulling();
    this.renderer.shadowMap.enabled = !this.performanceMode;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.shadowCadence = new ShadowCadence(this.renderer);
    // The overhead cutaway clips a town building's roof and upper walls while
    // the player is inside it.
    this.renderer.localClippingEnabled = true;
    this.finish = new SceneFinish(this.renderer, this.scene, this.camera, this.firstPersonHands);
    this.finish.performanceMode = this.performanceMode;
    this.globeSnow.setPerformanceMode(this.performanceMode);
    this.firstPersonCamera.rotation.order = 'YXZ';
    this.renderer.domElement.id = 'elaris-three-canvas';
    this.renderer.domElement.setAttribute('aria-label', 'Elaris 3D world');
    this.container.appendChild(this.renderer.domElement);
    this.dangerOverlay = document.createElement('div');
    this.dangerOverlay.className = 'elaris-exposure-tint';
    this.dangerOverlay.setAttribute('aria-hidden', 'true');
    Object.assign(this.dangerOverlay.style, {
      position: 'absolute',
      inset: '0',
      pointerEvents: 'none',
      opacity: '0',
      willChange: 'opacity',
    } satisfies Partial<CSSStyleDeclaration>);
    this.container.appendChild(this.dangerOverlay);

    this.scene.add(
      this.world.group, this.raiderRoot, this.raidEmergenceArt.root, this.workerRoot, this.stormRoot, this.arrowRoot,
      this.feedbackRoot, this.protectionRoot, this.playerRoot, this.combatEffects.root, this.harvestDebris.mesh,
      this.roomLight,
      this.contactShadows.mesh,
      this.resourceGrounding.root, this.woodlandSky.mesh, this.poisonMist.mesh, this.globeSnow.mesh, this.globeRim.group,
    );
    this.playerRoot.add(this.actorRoot);
    this.playerRoot.add(this.boatHull);
    this.playerLight.position.set(0, 1.6, 0);
    this.playerRoot.add(this.playerLight);
    this.playerLight.userData.performanceEssential = true;
    this.roomLight.userData.performanceEssential = true;
    this.fill.userData.performanceOptionalLight = true;
    // Creature rigs face -z while the player faces +z, so the mount turns about.
    this.mountRoot.rotation.y = Math.PI;
    this.playerRoot.add(this.mountRoot);
    this.placementRangeRing.rotation.x = -Math.PI / 2;
    this.placementRangeRing.position.y = 0.035;
    this.placementRangeRing.visible = false;
    this.feedbackRoot.add(this.placementRoot, this.placementRangeRing);
    this.feedbackRoot.add(this.selectionRoot);
    this.feedbackRoot.add(this.batchRoot, this.shelterGuideRoot, this.journeyRoot);
    this.feedbackRoot.add(this.challengeRing.root, this.questBeam.root, this.creatureShots.mesh);
    this.feedbackRoot.add(this.statusMarkers.root);
    this.configureLighting();
    this.focusRing = this.createFocusRing();
    this.playerRing = this.createPlayerRing();
    this.scene.add(this.focusRing);
    this.scene.add(this.fishingLine.root);
    this.playerRoot.add(this.playerRing);
    this.magicShield.visible = false;
    this.playerRoot.add(this.magicShield);
    this.levitationGlow.rotation.x = -Math.PI / 2;
    this.levitationGlow.position.y = 0.04;
    this.levitationGlow.visible = false;
    this.playerRoot.add(this.levitationGlow);

    const start = worldToThree(state.player.x, state.player.y);
    this.cameraTarget.set(start.x, 0, start.z);
    const cameraOffset = elarisCameraOffset(this.cameraOrientation);
    this.camera.position.set(start.x + cameraOffset.x, cameraOffset.y, start.z + cameraOffset.z);
    this.camera.lookAt(this.cameraTarget);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('pointerdown', this.onWorldPointerDown);
    window.addEventListener('pointermove', this.onWorldPointerMove);
    window.addEventListener('pointerup', this.onWorldPointerUp);
    window.addEventListener('pointercancel', this.onWorldPointerUp);
    this.renderer.domElement.addEventListener('wheel', this.onWorldWheel, { passive: false });
    window.addEventListener('pointercancel', this.cancelHeldPointer);
    this.mouseLook = new MouseLook(this.renderer.domElement, {
      canCapture: () => this.mouseCaptureAllowed(),
      onButton: (intent) => {
        if (intent === 'middle-down') this.lockAtCrosshair();
        else this.mouseButtonHandler?.(intent);
      },
      onCaptureChange: (captured) => { this.lookPointer = null; this.pinch = null; this.mouseCaptureChangeHandler?.(captured); },
    });
    this.resize();
    this.rebuildWorld();
    this.buildPlayer();
  }


  setPresentationProvider(provider: () => ThreePresentationState | null): void {
    this.presentationProvider = provider;
  }

  getCameraOrientation(): ElarisCameraOrientation {
    return { ...this.cameraOrientation };
  }

  setCameraOrientation(orientation: ElarisCameraOrientation): void {
    if (!Number.isFinite(orientation.yawDegrees) || !Number.isFinite(orientation.pitchDegrees)) return;
    this.cameraOrientation = {
      yawDegrees: Math.max(-180, Math.min(180, orientation.yawDegrees)),
      pitchDegrees: Math.max(10, Math.min(80, orientation.pitchDegrees)),
    };
  }

  /** Desktop mouse capture: when it is allowed, and what the left/right buttons do. */
  setMouseLookHandlers(
    canCapture: () => boolean,
    onButton: (intent: MouseButtonIntent) => void,
    onCaptureChange?: (captured: boolean) => void,
  ): void {
    this.mouseCaptureAllowed = canCapture;
    this.mouseButtonHandler = onButton;
    this.mouseCaptureChangeHandler = onCaptureChange ?? null;
  }

  get mouseCaptured(): boolean {
    return this.mouseLook?.captured ?? false;
  }

  /** Let go of a captured mouse (a panel opened). */
  releaseMouse(): void {
    this.mouseLook?.release();
  }

  /** Middle click while captured: lock whatever is drawn under the crosshair. */
  private lockAtCrosshair(): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.worldPointerHandler?.(NaN, NaN, 'look-tap', rect.left + rect.width / 2, rect.top + rect.height / 2, undefined, this.projectToClient);
  }

  setWorldPointerHandler(handler: WorldPointerHandler): void {
    this.worldPointerHandler = handler;
  }

  getSnapshot(): ThreeRendererSnapshot {
    const presentation = this.presentationProvider?.() ?? null;
    return {
      graphicsDevice: this.graphicsDevice,
      graphicsMode: this.performanceMode ? 'performance' : 'quality',
      renderWidth: this.renderer.domElement.width,
      renderHeight: this.renderer.domElement.height,
      renderPixelRatio: this.renderer.getPixelRatio(),
      drawCalls: this.finish.stats.drawCalls,
      triangles: this.finish.stats.triangles,
      visibleModels: this.modelCount + this.world.plants.models,
      placementActive: presentation?.placement !== null && presentation?.placement !== undefined,
      placementValid: presentation?.placement?.valid ?? null,
      placementTileX: presentation?.placement?.tileX ?? null,
      placementTileY: presentation?.placement?.tileY ?? null,
      targetKind: presentation?.target?.kind ?? null,
      firstPerson: this.firstPersonFrame,
      effectParticles: this.particles.length + this.harvestDebris.mesh.count,
      combatEffectInstances:this.combatEffects.instanceCount,
      raiderRigs: this.raiderVisuals.size,
      followerRigs: this.followerRigs.size,
      batchPreviewParts: presentation?.batchPlacements?.length ?? 0,
      stormMarkers: this.stormVisuals.size,
      stormImpacts: this.stormImpactsShown,
      arrowsInFlight: this.arrows.length,
      interiorActive: this.townRooms.some(({ room }) => room.isPlayerInside),
      interiorId: this.townRooms.find(({ room }) => room.isPlayerInside)?.room.interior?.id ?? null,
      townRooms: this.townRooms.map(({ room }) => room.snapshot()),
      areaRebuild: this.areaRebuildTimes.snapshot(),
      areaSwap: this.areaSwapTimes.snapshot(),
      spareArea: this.spare?.areaKey ?? null,
      spareReady: this.spare?.ready ?? false,
      frameWork: this.frameWorkTimes.snapshot(16.67),
      renderIntervals: this.renderIntervals.snapshot(50),
    };
  }

  /**
   * True once the current area has finished preparing and been drawn. The
   * travel cover waits for this (WorldSceneData.areaPresented).
   */
  get areaPresented(): boolean {
    return !this.areaPreparing && this.areaFramesDrawn > 0 && this.areaKey === this.state.currentArea.key;
  }

  /**
   * After an area change, finish loading its models, upload its textures and
   * compile its shaders before drawing it. compileAsync lets the driver
   * compile in parallel, so the cover keeps animating; drawing first instead
   * blocked the main thread on each shader in turn. Capped so a slow device
   * still shows the area.
   */
  private prepareArea(): void {
    const revision = this.worldRevision;
    this.areaPreparing = true;
    this.areaFramesDrawn = 0;
    const done = (): void => { if (revision === this.worldRevision) this.areaPreparing = false; };
    void Promise.race([this.prepare(), new Promise((resolve) => setTimeout(resolve, AREA_PREPARE_TIMEOUT_MS))]).then(done, done);
  }

  /**
   * The same hold for the first load, behind the world menu. Frames drawn while
   * models were still loading linked every shader one at a time and froze the
   * menu for over ten seconds. Resolves once the world is on screen.
   */
  async prepareFirstView(): Promise<void> {
    this.areaPreparing = true;
    this.areaFramesDrawn = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([this.prepare(), new Promise((resolve) => { timer = setTimeout(resolve, FIRST_PREPARE_TIMEOUT_MS); })]);
    } finally {
      clearTimeout(timer);
      this.areaPreparing = false;
    }
    const deadline = performance.now() + FIRST_FRAME_TIMEOUT_MS;
    while (this.areaFramesDrawn === 0 && !this.disposed && !document.hidden && performance.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 16));
    }
  }

  /** Upload shared maps and compile hidden rooms while the loading menu covers
   * the world, so approaching the forge does not pay their first-use cost. */
  async prepare(): Promise<void> {
    const slot = this.world;
    await Promise.all([this.models.whenReady(), this.plantArt.ready(), loadRaiderModels(), loadCreatureBodies(), loadPropModels(), ...slot.settlementReady]);
    if (this.disposed || slot.retired || slot !== this.world) return;
    this.adoptCreatureBodies();
    const textures = new Set<THREE.Texture>();
    this.scene.traverse(child => {
      if (!(child instanceof THREE.Mesh || child instanceof THREE.Sprite || child instanceof THREE.Points)) return;
      for (const material of Array.isArray(child.material) ? child.material : [child.material])
        for (const texture of Object.values(material)) if (texture instanceof THREE.Texture) textures.add(texture);
    });
    for (const texture of textures) this.renderer.initTexture(texture);
    // Relief is a material patch (its own program key). Dress first, exactly
    // as every frame does, or this compiles programs nothing ever draws and
    // each relief program blocks its first on-screen frame instead (100+ ms
    // on a phone, every time a new kind of thing comes into view).
    // Creatures and trees stream in while walking. Sculpt and compile their
    // templates now, behind the cover: later ones are cheap copies whose
    // programs already exist.
    const warm = this.warmStreamedArt();
    slot.pendingCompiles++;
    this.scene.add(warm);
    this.dressWholeScene();
    try {
      if (this.performanceMode) {
        await this.finish.performanceScene.prepare(this.renderer, this.scene, this.camera);
        await this.finish.performanceScene.prepare(this.renderer, this.firstPersonHands.scene, this.firstPersonHands.camera);
      } else await Promise.all([this.finish.compileAsync(this.scene, this.camera), this.compileShadowPrograms()]);
    } finally {
      this.scene.remove(warm);
      this.releaseCompile(slot);
    }
  }

  /**
   * compile() never builds shadow-pass programs, so each custom depth
   * material (relief, soft joints, wind) compiled the first time its kind of
   * object cast a shadow: a mid-walk stall on a phone. Compile one stand-in
   * per distinct depth program, set up as WebGLShadowMap.getDepthMaterial
   * would and with the shadow map bound, so the key matches the real pass.
   */
  private compileShadowPrograms(roots: readonly THREE.Object3D[] = [this.streamWarmup, this.scene]): Promise<unknown> {
    if (!this.renderer.shadowMap.enabled) return Promise.resolve();
    const sides = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
    const proxies = new THREE.Group(), seen = new Set<string>();
    // The kept warm-up rigs first: a program borrowed from a creature standing
    // in this area would be freed with it, and compile again in the next one.
    for (const root of roots) root.traverse((child) => {
      if (!(child instanceof THREE.Mesh) || !child.castShadow || !child.customDepthMaterial) return;
      const depth = child.customDepthMaterial, surface = child.material as THREE.Material;
      depth.side = surface.shadowSide ?? sides[surface.side];
      // The shadow pass lends each depth material its surface's maps, and a
      // map is part of the program key.
      const { map = null, alphaMap = null } = surface as THREE.MeshStandardMaterial;
      Object.assign(depth, { map, alphaMap, alphaTest: surface.alphaToCoverage ? .5 : surface.alphaTest });
      const instanced = child instanceof THREE.InstancedMesh;
      const key = `${depth.type}:${depth.customProgramCacheKey()}:${depth.side}:${depth.alphaTest > 0}:${map?.channel}:${alphaMap?.channel}:${instanced}:${child instanceof THREE.SkinnedMesh}:${child.geometry.morphAttributes.position ? 1 : 0}`;
      if (seen.has(key)) return;
      seen.add(key);
      proxies.add(instanced ? new THREE.InstancedMesh(child.geometry, depth, 1)
        : child instanceof THREE.SkinnedMesh ? new THREE.SkinnedMesh(child.geometry, depth) : new THREE.Mesh(child.geometry, depth));
    });
    if (!proxies.children.length) return Promise.resolve();
    const sun = this.scene.children.find((child): child is THREE.DirectionalLight => child instanceof THREE.DirectionalLight && child.castShadow);
    const previous = this.renderer.getRenderTarget();
    // The shadow pass draws into the sun's map; any non-canvas target gives the same program key.
    this.shadowWarmTarget ??= new THREE.WebGLRenderTarget(1, 1);
    this.renderer.setRenderTarget((sun?.shadow.map as THREE.WebGLRenderTarget | null) ?? this.shadowWarmTarget);
    // The shadow pass draws without a scene, so its programs see no fog
    // (the fog and fogExp2 key fields). compileAsync reads it synchronously.
    const fog = this.scene.fog;
    this.scene.fog = null;
    try { return compileClipped(this.renderer, proxies, this.camera, this.scene, true); }
    finally { this.scene.fog = fog; this.renderer.setRenderTarget(previous); }
  }

  /** The world is built before the creature models arrive: swap the simple rigs already standing in it. */
  private adoptCreatureBodies(): void {
    for (const rigs of [this.workerRigs, this.followerRigs]) for (const [id, rig] of rigs) {
      if (!creatureBodyReady(rig.speciesId)) continue;
      this.workerRoot.remove(rig.root); this.disposeObject(rig.root); rigs.delete(id);
    }
    if (this.mountSpecies && creatureBodyReady(this.mountSpecies)) this.syncMount(null);
    this.cancelEntitySync();
    for (const _step of this.syncEntitySteps(true, false)) { /* the loading cover is up */ }
  }

  /** One hidden rig per species (once per session) and one tree per size
   * bucket of each area theme met, kept so their programs stay referenced.
   * Never drawn: compile reads hidden meshes too. */
  private warmStreamedArt(): THREE.Group {
    if (!this.streamWarmup.getObjectByName('warm.creatures')) {
      const creatures = new THREE.Group(); creatures.name = 'warm.creatures';
      for (const { speciesId } of CREATURE_DEFINITIONS) creatures.add(createCreatureRig(speciesId).root);
      if(hollowCreatures)for(const kind of ['scavenger','stalker','breaker','spitter','drifter','poacher','sentinel','watcher'] as const)
        creatures.add(createRaiderRig(kind).root);
      this.streamWarmup.add(creatures, buildSupplyCart('warm.cart', 0, 0, false), this.plantArt.warmup);
      warmSignLettering();
    }
    const theme = this.state.currentArea.theme;
    if (!this.warmTreeThemes.has(theme)) {
      this.warmTreeThemes.add(theme);
      // create() buckets variation by thirds; one tree per bucket sculpts all three.
      for (const variation of [.1, .5, .9]) {
        const tree = this.regionalTrees.create(theme, variation);
        addGroundedTreeWind(tree);
        tree.name = `warm.tree.${theme}`;
        this.streamWarmup.add(tree);
      }
    }
    return this.streamWarmup;
  }

  /**
   * A small sculpted decoration that every resource node of a kind carries
   * (ore veins): built once, then each node gets a copy sharing its
   * geometry and owning its material, as creature rigs and regional trees do.
   */
  private sculptedCopy(root: THREE.Group, key: string, build: (parent: THREE.Group) => THREE.Mesh): void {
    let template = this.sculptTemplates.get(key);
    if (!template) { template = build(new THREE.Group()); template.removeFromParent(); this.sculptTemplates.set(key, template); }
    const mesh = template.clone();
    mesh.material = (template.material as THREE.Material).clone();
    mesh.userData.sharedModelGeometry = true;
    root.add(mesh);
  }

  /** Apply relief to world content, while the sky and foreground hands stay
   * in camera space. Each frame this also picks up newly streamed content. */
  private dressWholeScene(): void {
    for (const root of this.scene.children) {
      if (!this.reliefExempt(root)) this.terrainRelief.dress(root);
    }
    reliefAdded.clear();
  }

  /** The sky and poison mist follow the camera, never the ground. */
  private reliefExempt(object: THREE.Object3D): boolean {
    return object === this.woodlandSky.mesh || object === this.poisonMist.mesh || object === this.globeSnow.mesh || object === this.globeRim.group;
  }

  /**
   * Dress what was attached since last frame. An object attached to a
   * detached group is skipped here; it is dressed with that group once the
   * group itself is attached to the scene.
   */
  private dressWorldRelief(): void {
    for (const object of reliefAdded) {
      let root = object, exempt = false;
      while (root.parent) { exempt ||= this.reliefExempt(root); root = root.parent; }
      if (root === this.scene && !exempt) this.terrainRelief.dress(object);
    }
    reliefAdded.clear();
  }

  /**
   * Safety net after each render: anything drawn without relief (a material
   * swapped onto a mesh that was already in the scene) is dressed for the
   * next frame. It reads the few hundred drawn items, not the whole scene.
   */
  private dressDrawnStragglers(): void {
    const list = this.renderer.renderLists.get(this.scene, 0);
    for (const items of [list.opaque, list.transmissive, list.transparent]) for (const item of items) {
      // The item can hold Performance mode's stand-in, so ask the object itself.
      if (this.terrainRelief.fits(item.object) || this.reliefExempt(item.object)) continue;
      if (import.meta.env.DEV) console.debug('Terrain relief: dressed a mesh after it was drawn.', item.object.name);
      this.terrainRelief.dress(item.object);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.resizeObserver.disconnect();
    window.removeEventListener('pointerdown', this.onWorldPointerDown);
    window.removeEventListener('pointermove', this.onWorldPointerMove);
    window.removeEventListener('pointerup', this.onWorldPointerUp);
    window.removeEventListener('pointercancel', this.onWorldPointerUp);
    this.renderer.domElement.removeEventListener('wheel', this.onWorldWheel);
    window.removeEventListener('pointercancel', this.cancelHeldPointer);
    this.mouseLook?.dispose();
    this.mouseLook = null;
    this.cancelHeldPointer();
    this.retireSpare();
    this.retireSlot(this.world);
    this.disposeObject(this.raiderRoot);
    this.raidEmergenceArt.clear();
    this.disposeObject(this.workerRoot);
    this.disposeObject(this.stormRoot);
    this.disposeObject(this.arrowRoot);
    this.disposeObject(this.feedbackRoot);
    this.disposeObject(this.protectionRoot);
    this.disposeObject(this.playerRoot);
    this.disposeObject(this.focusRing);
    this.harvestDebris.dispose();
    this.combatEffects.dispose();
    this.disposeObject(this.contactShadows.mesh);
    this.resourceGrounding.dispose();
    this.terrainRelief.dispose();
    this.geometryUploader.dispose();
    this.woodlandSky.dispose();
    this.poisonMist.dispose();
    this.globeSnow.dispose();
    this.globeRim.dispose();
    this.challengeRing.dispose();
    this.questBeam.dispose();
    this.creatureShots.dispose();
    this.statusMarkers.dispose();
    this.firstPersonHands.dispose();
    this.finish.dispose();
    this.environmentTarget?.dispose();
    this.shadowWarmTarget?.dispose();
    disposePaintedGround();
    disposeRouteSurfaces();
    disposeGroundCover();
    disposeForest();
    disposeWildlife();
    disposeHollowArt();
    disposeRaiderModels();
    disposeCreatureBodies();
    disposePropModels();
    disposeShopModels();
    disposeTownFinishes();
    this.plantArt.dispose();
    this.models.dispose();
    this.regionalTrees.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.dangerOverlay.remove();
  }

  private configureLighting(): void {
    this.environmentTarget = woodlandLighting(this.renderer);
    this.scene.environment = this.environmentTarget.texture;
    this.scene.environmentIntensity = .32;
    // Swap in the photographed sky once it has loaded; the generated one
    // stays if it cannot (offline before first cache, or a load failure).
    void photoSkyLighting(this.renderer, SUN_OFFSET).then(sky => {
      if (this.disposed) { sky.target.dispose(); return; }
      this.environmentTarget?.dispose();
      this.environmentTarget = sky.target;
      this.scene.environment = sky.target.texture;
      this.environmentRotation = sky.rotationY;
      this.environmentScale = sky.intensityScale;
    }, error => console.warn('Photo sky unavailable; keeping the generated sky.', error));
    this.scene.background = new THREE.Color(0x9fcbb5);
    this.scene.fog = new THREE.Fog(0x9fcbb5, 32, 72);

    this.scene.add(this.hemisphere);

    this.sun.position.set(-24, 34, -18);
    this.sun.castShadow = true;
    const shadowSize = window.matchMedia('(pointer: coarse)').matches ? 1024 : 2048;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    this.sun.shadow.camera.left = -24;
    this.sun.shadow.camera.right = 24;
    this.sun.shadow.camera.top = 24;
    this.sun.shadow.camera.bottom = -24;
    this.sun.shadow.camera.near = 4;
    this.sun.shadow.camera.far = 90;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.radius = 4;
    this.scene.add(this.sun, this.sun.target);

    this.fill.position.set(18, 12, 20);
    this.scene.add(this.fill);
  }

  private raycastGround(clientX: number, clientY: number): { worldX: number; worldY: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const pointer = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, this.activeCamera());
    const placement = this.presentationProvider?.()?.placement;
    if (firstPersonView.active && placement?.layer === 'ceiling') {
      const ceiling = this.terrainRelief.rayTarget(raycaster.ray, this.camera.far,
        (origin, direction, length) => ceilingBuildRayTarget(this.state.buildings, origin, direction, length));
      if (ceiling) return { worldX: ceiling.x * TILE_SIZE, worldY: ceiling.y * TILE_SIZE };
    }
    if (placement && buildableById(placement.definitionId).boundaryClass === 'wall') {
      const wall = this.terrainRelief.rayTarget(raycaster.ray, this.camera.far,
        (origin, direction, length) => wallBuildRayTarget(this.state.buildings, origin, direction, length));
      if (wall) return { worldX: wall.x * TILE_SIZE, worldY: wall.y * TILE_SIZE };
    }
    const hit = new THREE.Vector3();
    if (this.reliefGround) {
      const groundHit = raycaster.intersectObject(this.reliefGround, false)[0];
      if (!groundHit) return null;
      return { worldX: groundHit.point.x * TILE_SIZE, worldY: groundHit.point.z * TILE_SIZE };
    }
    if (!raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit)) return null;
    return { worldX: hit.x * TILE_SIZE, worldY: hit.z * TILE_SIZE };
  }

  /** Where a world point, `heightTiles` above the terrain there, is drawn this frame; null when behind the camera or off screen. */
  private readonly projectToClient = (worldX: number, worldY: number, heightTiles: number): { x: number; y: number } | null => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = worldX / TILE_SIZE, z = worldY / TILE_SIZE;
    const point = new THREE.Vector3(x, this.terrainRelief.heightAt(x, z) + heightTiles, z).project(this.activeCamera());
    if (!(point.z > -1 && point.z < 1) || Math.abs(point.x) > 1.2 || Math.abs(point.y) > 1.2) return null;
    return { x: rect.left + (point.x + 1) / 2 * rect.width, y: rect.top + (1 - point.y) / 2 * rect.height };
  };

  private isWorldCanvas(target: EventTarget | null): boolean {
    return target instanceof HTMLCanvasElement && target === this.renderer.domElement;
  }

  /** The camera the world is drawn through this frame. */
  private activeCamera(): THREE.Camera {
    return this.firstPersonFrame ? this.firstPersonCamera : this.camera;
  }

  /** Scroll wheel over the world zooms the third-person camera. */
  private readonly onWorldWheel = (event: WheelEvent): void => {
    if (!firstPersonView.active) return;
    event.preventDefault();
    firstPersonView.zoomBy(wheelZoomFactor(event.deltaY, event.deltaMode));
  };

  private readonly onWorldPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || !this.isWorldCanvas(event.target)) return;
    if (firstPersonView.active) {
      // In first person the canvas is a look pad: drags turn, taps do nothing.
      // HUD buttons and the movement pad sit above it and keep their pointers.
      this.cancelHeldPointer();
      if (this.lookPointer) {
        // A second finger on the look pad pinches the third-person zoom.
        if (!this.pinch && event.pointerId !== this.lookPointer.id) {
          const spread = Math.hypot(event.clientX - this.lookPointer.x, event.clientY - this.lookPointer.y);
          if (spread > 8) {
            this.pinch = { id: event.pointerId, x: event.clientX, y: event.clientY, startSpread: spread, startZoom: firstPersonView.zoomLevel() };
            this.lookPointer.tap = null;
            try { this.renderer.domElement.setPointerCapture(event.pointerId); } catch { /* capture is optional */ }
            event.preventDefault();
          }
        }
        return;
      }
      this.lookPointer = { id: event.pointerId, x: event.clientX, y: event.clientY, tap: { x: event.clientX, y: event.clientY, at: performance.now() } };
      try { this.renderer.domElement.setPointerCapture(event.pointerId); } catch { /* capture is optional */ }
      event.preventDefault();
      return;
    }
    this.cancelHeldPointer();
    const hit = this.raycastGround(event.clientX, event.clientY);
    if (!hit) return;
    const base = new THREE.Vector3(hit.worldX / TILE_SIZE, 0, hit.worldY / TILE_SIZE).project(this.activeCamera());
    const top = new THREE.Vector3(hit.worldX / TILE_SIZE, WALL_BLOCK_HEIGHT, hit.worldY / TILE_SIZE).project(this.activeCamera());
    const held = {
      wallBlockPixels: Math.max(12, Math.abs(top.y - base.y) * this.renderer.domElement.getBoundingClientRect().height / 2),
      id: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      worldX: hit.worldX,
      worldY: hit.worldY,
      opened: false,
      painting: this.presentationProvider?.()?.placement != null,
      timer: 0,
    };
    if (held.painting) {
      this.heldPointer = held;
      this.worldPointerHandler?.(hit.worldX, hit.worldY, 'paint-start', event.clientX, event.clientY);
      return;
    }
    held.timer = window.setTimeout(() => {
      if (this.heldPointer !== held) return;
      held.opened = true;
      this.worldPointerHandler?.(held.worldX, held.worldY, 'long-press', held.clientX, held.clientY);
    }, 550);
    this.heldPointer = held;
  };

  private readonly onWorldPointerMove = (event: PointerEvent): void => {
    const look = this.lookPointer;
    const pinch = this.pinch;
    if (look && pinch && (pinch.id === event.pointerId || look.id === event.pointerId)) {
      // While pinching, neither finger turns the view: zoom only.
      if (pinch.id === event.pointerId) { pinch.x = event.clientX; pinch.y = event.clientY; }
      else { look.x = event.clientX; look.y = event.clientY; }
      firstPersonView.requestZoom(pinchZoomDistance(pinch.startZoom, pinch.startSpread, Math.hypot(pinch.x - look.x, pinch.y - look.y)));
      return;
    }
    if (look && look.id === event.pointerId) {
      // Applied straight from the finger: no smoothing, no inertia.
      if (firstPersonView.active) {
        firstPersonView.look.turn(event.clientX - look.x, event.clientY - look.y, firstPersonView.sensitivity);
      }
      look.x = event.clientX;
      look.y = event.clientY;
      return;
    }
    if (firstPersonView.active) return;
    const held = this.heldPointer;
    if (!held || held.id !== event.pointerId) {
      if (!this.isWorldCanvas(event.target)) {
        this.worldPointerHandler?.(NaN, NaN, 'hover', event.clientX, event.clientY);
        return;
      }
      const hover = this.raycastGround(event.clientX, event.clientY);
      if (hover) this.worldPointerHandler?.(hover.worldX, hover.worldY, 'hover', event.clientX, event.clientY);
      return;
    }
    if (held.painting) {
      const placement = this.presentationProvider?.()?.placement;
      const wall = placement && buildableById(placement.definitionId).boundaryClass === 'wall';
      const height = wall ? 1 + Math.max(0, Math.floor((held.clientY - event.clientY) / held.wallBlockPixels)) : 1;
      const hit = this.raycastGround(event.clientX, height > 1 ? held.clientY : event.clientY);
      if (hit) this.worldPointerHandler?.(hit.worldX, hit.worldY, 'paint-move', event.clientX, event.clientY, height);
      return;
    }
    if (Math.hypot(event.clientX - held.clientX, event.clientY - held.clientY) > 10) this.cancelHeldPointer();
  };

  private readonly onWorldPointerUp = (event: PointerEvent): void => {
    if (this.pinch && (this.pinch.id === event.pointerId || this.lookPointer?.id === event.pointerId)) {
      // The finger left behind carries on as the look drag from where it is.
      if (this.lookPointer?.id === event.pointerId) this.lookPointer = { id: this.pinch.id, x: this.pinch.x, y: this.pinch.y };
      this.pinch = null;
      return;
    }
    if (this.lookPointer?.id === event.pointerId) {
      const tap = this.lookPointer.tap;
      this.lookPointer = null;
      if (tap && firstPersonView.active && performance.now() - tap.at <= LOOK_TAP_MAX_MS
        && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) <= LOOK_TAP_MAX_TRAVEL_PX) {
        this.worldPointerHandler?.(NaN, NaN, 'look-tap', event.clientX, event.clientY, undefined, this.projectToClient);
      }
      return;
    }
    const held = this.heldPointer;
    if (!held || held.id !== event.pointerId) return;
    window.clearTimeout(held.timer);
    this.heldPointer = null;
    if (held.painting) {
      this.worldPointerHandler?.(held.worldX, held.worldY, 'paint-end', event.clientX, event.clientY);
      return;
    }
    if (!held.opened) this.worldPointerHandler?.(held.worldX, held.worldY, 'tap', event.clientX, event.clientY);
  };

  private readonly cancelHeldPointer = (event?: PointerEvent): void => {
    if (event && this.lookPointer?.id === event.pointerId) this.lookPointer = null;
    if (this.heldPointer) {
      window.clearTimeout(this.heldPointer.timer);
      if (this.heldPointer.painting) {
        this.worldPointerHandler?.(
          this.heldPointer.worldX,
          this.heldPointer.worldY,
          'paint-end',
          this.heldPointer.clientX,
          this.heldPointer.clientY,
        );
      }
    }
    this.heldPointer = null;
  };

  private resize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    this.compactCrowd = width < 800 || coarse || this.performanceMode;
    const ratio = worldRenderPixelRatio(width, height, window.devicePixelRatio, coarse, this.performanceMode);
    if (this.renderer.getPixelRatio() !== ratio) this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.finish.resize(width, height);
    const aspect = width / height;
    const shortAxis = Math.min(width, height);
    const viewHeight = shortAxis <= 480 ? 21.5 : shortAxis <= 900 ? 23 : 25;
    this.camera.left = -(viewHeight * aspect) / 2;
    this.camera.right = (viewHeight * aspect) / 2;
    this.camera.top = viewHeight / 2;
    this.camera.bottom = -viewHeight / 2;
    this.camera.updateProjectionMatrix();
    this.firstPersonCamera.aspect = aspect;
    this.firstPersonHands.resize(width, height);
    this.firstPersonCamera.updateProjectionMatrix();
  }

  private rebuildWorld(): void {
    const startedAt = performance.now();
    this.rebuildWorldNow();
    this.areaRebuildTimes.record(performance.now() - startedAt);
  }

  /**
   * A lay between the first and last stage raises the building in place: the
   * cut plane moves, nothing is rebuilt, nothing compiles.
   */
  /**
   * The survivor board in the square and Nell inside the west gate
   * (content/ruinsArrival.ts). Nell leaves once the walk-through is done;
   * that is a visibility flip each frame, never an area rebuild.
   */
  private buildRuinsArrival(): void {
    const board = new THREE.Group(); board.name = 'ruins.survivor-board';
    board.position.set(RUINS_SURVIVOR_BOARD.tileX + .5, 0, RUINS_SURVIVOR_BOARD.tileY + .5);
    const timber = new THREE.MeshStandardMaterial({ color: 0x5e412a, roughness: .95 });
    for (const x of [-.6, .6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(.12, 1.8, .12), timber);
      post.position.set(x, .9, 0); post.castShadow = true; board.add(post);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.5, .95, .1), timber); back.position.y = 1.35; board.add(back);
    const paper = new THREE.MeshStandardMaterial({ color: 0xefdfb4, side: THREE.DoubleSide, roughness: 1 });
    // One note per scattered household, pinned at odd angles.
    for (const [index, x] of [-.5, -.25, 0, .25, .5].entries()) {
      const note = new THREE.Mesh(new THREE.PlaneGeometry(.2, .3), paper);
      note.position.set(x, index % 2 ? 1.2 : 1.5, .06); note.rotation.z = (index - 2) * .12; board.add(note);
    }
    const label = this.createWorldLabel(RUINS_SURVIVOR_BOARD.label); label.position.set(0, 2.35, 0); board.add(label);
    this.worldRoot.add(board);
    const rig = createPlayerRig({ townPortrait:true, cloth: 0x6b4a32, leather: 0x3f3128, skin: 0xc08a64, boot: 0x241c18, cloak: 0x55606a }, 'compact');
    rig.root.name = 'ruins.survivor';
    rig.root.position.set(RUINS_SURVIVOR.tileX + .5, 0.06, RUINS_SURVIVOR.tileY + .5);
    rig.root.rotation.y = -Math.PI / 2; // facing the west gate she watches
    const lights: THREE.Light[] = [];
    rig.root.traverse((child) => { if (child instanceof THREE.Light) lights.push(child); });
    for (const light of lights) light.removeFromParent();
    const name = this.createWorldLabel(RUINS_SURVIVOR.name); name.position.set(0, 2.25, 0); rig.root.add(name);
    rig.root.visible = !ruinsArrivalComplete(this.state);
    this.worldRoot.add(rig.root);
    this.ruinsSurvivor = rig.root;
    if(rig.root.userData.townPortrait)this.world.survivorRig=rig;
  }

  private updateCivicRise(): void {
    if (this.ruinsSurvivor) this.ruinsSurvivor.visible = this.liveState.currentArea.key === RUINS_SURVIVOR_BOARD.areaKey && !ruinsArrivalComplete(this.liveState);
    for (const entry of this.civicRises) {
      const target = civicRiseHeight(entry.height, civicStagesDone(this.liveState, entry.id));
      if (entry.cut.constant !== target) entry.cut.constant = target;
    }
    for (const project of this.world.stagedProjects) project.update(this.liveState, this.disposeRemoved);
  }

  private readonly disposeRemoved = (object: THREE.Object3D): void => this.disposeObject(object);

  /** Add an object whose stages between ruin and complete are drawn without an area rebuild. */
  private addStagedProject(root: THREE.Group, lookOf: (state: GameState) => string | number,
    draw: (root: THREE.Group, state: GameState) => void): void {
    this.world.stagedProjects.push(new StagedProject(root, this.state, lookOf, draw));
    this.worldRoot.add(root);
  }

  /** The full load: teleports, world loads and restoration changes. */
  private rebuildWorldNow(): void {
    this.finish.performanceScene.clear();
    this.worldRevision += 1;
    this.areaRevealStartedAt = performance.now();
    this.clearAreaTransients();
    surfaceMotion.reset();
    this.cancelEntitySync();
    this.retireSpare();
    this.retireSlot(this.world);
    const slot = this.world = new WorldSlot(this.plantArt);
    slot.view = this.makeView(slot);
    this.scene.add(slot.group);
    this.inSlot(slot, () => {
      const steps = this.buildWorldSteps(false);
      while (!steps.next().done) { /* run every step now */ }
    });
    this.showSlotLook(slot);
  }

  private currentRestorationSignature(): string {
    return townLookSignature(this.liveState);
  }

  /**
   * Drop what belongs to the moment rather than the map: raids, workers,
   * followers, strikes and arrows. Both a rebuild and a walking swap do this,
   * because the simulation clears the same things on an area change.
   */
  private clearAreaTransients(keepRaiders = false): void {
    this.clearGroup(this.protectionRoot);
    this.protectionSignature = '';
    this.protectionRequest = '';
    this.lastProtectionSyncAt = Number.NEGATIVE_INFINITY;
    // A rebuild drops every raider rig. A walking swap keeps them: the
    // simulation carries chasers across with the same ids, and
    // handOverRaiders moves the rest between the live roster and the slots.
    // Arrows in the air drop either way, and the tracker re-seeds.
    if (!keepRaiders) {
      this.clearGroup(this.raiderRoot);
      this.raiderVisuals.clear();
    }
    this.raidEmergenceArt.clear();
    // Worksites are area-local, so the workers staffing them do not travel.
    this.clearGroup(this.workerRoot);
    this.clearGroup(this.stormRoot);
    this.clearGroup(this.arrowRoot);
    this.playerArrowMeshes.clear();
    this.hollowShardMeshes.clear();
    this.harvestDebris.clear();
    this.combatEffects.clear();this.lastCombatActionId=Number.NEGATIVE_INFINITY;this.lastTameThrowId=Number.NEGATIVE_INFINITY;
    this.stormVisuals.clear();
    this.workerRigs.clear();
    this.followerRigs.clear();
    this.followerSlotLostAt.clear();
    this.followerFormationAngle = null;
    this.followerBase.clear();
    this.companionAssistSeen.clear();
    this.companionAssist = null;
    this.lastStrikePoint = null;
    this.arrows.length = 0;
    this.arrowTracker.reset();
    this.lastCreatureTraceAt.clear();
  }

  /** Dispose everything a slot built. */
  private retireSlot(slot: WorldSlot): void {
    this.finish.performanceScene.releaseScenery(slot.group);
    keepPrograms(this.renderer);
    slot.steps = null;
    slot.ready = false;
    slot.group.removeFromParent();
    slot.entrance?.retire();
    slot.worldArt?.retire();
    slot.vegetation?.retire();
    slot.continuationScenery?.retire();
    for (const { room } of slot.townRooms) room.retire();
    // Three polls currentProgram until compileAsync settles. Detach immediately,
    // but retain materials through the last poll when travelling rapidly.
    slot.retired = true;
    if (!slot.pendingCompiles) this.disposeSlotContents(slot);
  }

  private releaseCompile(slot: WorldSlot): void {
    if (--slot.pendingCompiles === 0 && slot.retired) this.disposeSlotContents(slot);
  }

  private disposeSlotContents(slot: WorldSlot): void {
    slot.townRooms.length = 0;
    for (const project of slot.stagedProjects) project.release(this.disposeRemoved);
    slot.stagedProjects.length = 0;
    this.clearGroup(slot.root);
    this.clearGroup(slot.entityRoot);
    this.clearGroup(slot.raiderRoot);
    slot.raiderVisuals.clear();
    slot.raiderRoster = null;
    slot.constructionArt.dispose();
    slot.plants.dispose();
    slot.entityVisuals.clear();
    slot.creatureRigs.clear();
  }

  private retireSpare(): void {
    if (!this.spare) return;
    this.retireSlot(this.spare);
    if (this.shownNeighbour === this.spare) { this.shownNeighbour = null; this.applyStandIns(); }
    this.spare = null;
  }

  /**
   * The neighbour worth building ahead: the nearest border within
   * BUILD_AHEAD_TILES that the player could walk across. Only surface areas
   * take part; temple instances and teleports keep the full load.
   */
  private buildAheadTarget(): { dx: number; dy: number; key: string } | null {
    if (import.meta.env.DEV && isBasin(this.state.currentArea.key)) return null;
    const area = this.liveState.currentArea;
    if (!isWithinWorldBounds(area.x, area.y) || templeForInstanceKey(area.key)) return null;
    const reach = this.flyingFrame ? FLIGHT_BUILD_AHEAD_TILES
      : this.performanceMode ? PERFORMANCE_BUILD_AHEAD_TILES : BUILD_AHEAD_TILES;
    const edges = [{ dx: -1, dy: 0 }, { dx: 1, dy: 0 }, { dx: 0, dy: -1 }, { dx: 0, dy: 1 }]
      .map((edge) => ({ ...edge, distance: this.borderDistance(edge.dx, edge.dy) }))
      .filter((edge) => edge.distance <= reach && isWithinWorldBounds(area.x + edge.dx, area.y + edge.dy))
      .sort((a, b) => a.distance - b.distance);
    // Near a corner, keep the neighbour already started unless the other
    // border is clearly nearer, so the two do not take turns being rebuilt.
    const spare = this.spare;
    const current = spare && spare.fromKey === area.key ? edges.find((edge) => edge.dx === spare.dx && edge.dy === spare.dy) : undefined;
    const edge = current && current.distance <= edges[0]!.distance + 6 ? current : edges[0];
    if (!edge) return null;
    return { dx: edge.dx, dy: edge.dy, key: `${area.x + edge.dx},${area.y + edge.dy}` };
  }

  /** Tiles from the player to the drawn area's border in direction (dx, dy). */
  private borderDistance(dx: number, dy: number): number {
    const tileX = this.liveState.player.x / TILE_SIZE, tileY = this.liveState.player.y / TILE_SIZE;
    return dx === -1 ? tileX : dx === 1 ? WORLD_TILES - tileX : dy === -1 ? tileY : WORLD_TILES - tileY;
  }

  /**
   * Walking toward a border builds that neighbour's world into a hidden
   * slot, a few milliseconds per frame, then uploads and compiles it, so the
   * crossing can swap it in instead of rebuilding behind the travel cover.
   */
  private buildAhead(budgetMs = BUILD_AHEAD_BUDGET_MS): void {
    const target = this.buildAheadTarget();
    if (!target) {
      // Two whole areas cost memory; keep the spare only while its border is near.
      const spare = this.spare;
      if (spare && (spare.fromKey !== this.areaKey || this.borderDistance(spare.dx, spare.dy) > (this.flyingFrame ? FLIGHT_RELEASE_TILES : NEIGHBOUR_RELEASE_TILES))) this.retireSpare();
      return;
    }
    let slot = this.spare;
    if (slot && (slot.areaKey !== target.key || slot.fromKey !== this.areaKey
      || slot.restorationSignature !== this.currentRestorationSignature())) {
      this.retireSpare();
      slot = null;
    }
    // The initial preview is part of the budget too. On a slow device the
    // first generator step can wait until the next slice.
    const deadline = performance.now() + (this.flyingFrame ? FLIGHT_BUILD_AHEAD_BUDGET_MS : budgetMs);
    if (!slot) {
      slot = this.spare = this.startBuildAhead(target.dx, target.dy);
      if (this.performanceMode && !this.flyingFrame && performance.now() >= deadline) {
        slot.restorationSignature = this.currentRestorationSignature();
        return;
      }
    }
    const steps = slot.steps;
    if (!steps) return;
    this.inSlot(slot, () => {
      do {
        if (steps.next().done) { slot.steps = null; break; }
      } while (performance.now() < deadline);
    });
    if (!slot.steps) void this.prepareSlot(slot);
  }

  private startBuildAhead(dx: number, dy: number): WorldSlot {
    const slot = new WorldSlot(this.plantArt);
    slot.view = this.makeView(slot);
    slot.areaKey = this.previewSlot(slot, dx, dy);
    slot.steps = this.buildWorldSteps(true);
    return slot;
  }

  /**
   * The state a slot's build and sync code reads. While the slot previews a
   * neighbour it answers as that area would once the player stood there: its
   * own live slices, the player in its coordinates, and the current area as
   * a visited area (its strip across the border is drawn from it). Otherwise
   * it forwards to the live state. Every slot reads through one, so a slot
   * can turn from current area into neighbour and back.
   */
  private makeView(slot: WorldSlot): GameState {
    return new Proxy(this.liveState, {
      get: (target, key, receiver) => {
        if (!slot.previewing) return Reflect.get(target, key, receiver);
        if (key === 'player') return { ...target.player, x: target.player.x - slot.dx * WORLD_PX, y: target.player.y - slot.dy * WORLD_PX };
        if (key === 'visitedAreas') return { ...target.visitedAreas, [target.currentArea.key]: {
          ...target.currentArea, resourceNodes: target.resourceNodes, wildCreatures: target.wildCreatures,
          groundDrops: target.groundDrops, containers: target.containers, buildings: target.buildings, raiders: [],
        } };
        if (key in slot.preview) return slot.preview[key];
        return Reflect.get(target, key, receiver);
      },
    });
  }

  /** Point a slot's view at the current area's neighbour (dx, dy); returns its key. */
  private previewSlot(slot: WorldSlot, dx: number, dy: number): string {
    const live = this.liveState;
    const descriptor = describeArea(live.seed, live.currentArea.x + dx, live.currentArea.y + dy);
    slot.preview = { ...previewAreaActivation(live, descriptor) };
    slot.fromKey = live.currentArea.key;
    slot.dx = dx; slot.dy = dy;
    slot.previewing = true;
    return descriptor.key;
  }

  /** Draw a slot (dx, dy) areas from the current one. */
  private placeSlot(slot: WorldSlot, dx: number, dy: number): void {
    slot.origin.set(dx * WORLD_TILES, dy * WORLD_TILES);
    slot.group.position.set(slot.origin.x, 0, slot.origin.y);
  }

  /** The ready neighbour drawn beside the current area, in place of its stand-ins. */
  private shownNeighbour: WorldSlot | null = null;

  /**
   * Show the spare slot beside the current area once it is ready, so the
   * real neighbour (ground, grass, trees, caches, sites, creatures) is what
   * lies across the border, and nothing changes when the player crosses.
   */
  private syncShownNeighbour(): void {
    const spare = this.spare;
    const show = spare?.ready && spare.fromKey === this.areaKey ? spare : null;
    if (show === this.shownNeighbour) return;
    this.shownNeighbour?.group.removeFromParent();
    this.shownNeighbour = show;
    if (show) {
      this.placeSlot(show, show.dx, show.dy);
      show.group.traverse((child) => { if (child.userData.worldLabel) child.visible = !this.firstPersonFrame; });
      this.scene.add(show.group);
    }
    this.applyStandIns();
  }

  /**
   * Each piece of ground has one owner: the current area hides its stand-in
   * strips (straight and diagonal) on the shown neighbour's side, and the
   * neighbour hides its own strips facing back.
   */
  private applyStandIns(): void {
    const shown = this.shownNeighbour;
    const hideFacing = (slot: WorldSlot, dx: number, dy: number): void => {
      slot.root.traverse((child) => {
        const side = child.userData.continuation as { dx: number; dy: number } | undefined;
        if (side) child.visible = !((dx !== 0 && side.dx === dx) || (dy !== 0 && side.dy === dy));
      });
    };
    hideFacing(this.world, shown?.dx ?? 0, shown?.dy ?? 0);
    if (shown) hideFacing(shown, -shown.dx, -shown.dy);
  }

  /** The shown neighbour keeps streaming its grass and entities around the player. */
  private maintainShownNeighbour(time: number, deadline: number, reducedMotion: boolean): void {
    const shown = this.shownNeighbour;
    if (!shown) return;
    this.inSlot(shown, () => {
      const player = this.state.player;
      this.world.routeScenery?.update(this.state, time / 1000, reducedMotion, this.performanceMode);
      this.vegetation?.update(player.x / TILE_SIZE, player.y / TILE_SIZE, this.performanceMode ? 0 : this.firstPersonFrame ? 3 : 1);
      this.streamEntities(time, deadline, true);
    });
    this.syncSlotRaiders(shown, time, reducedMotion);
  }

  /**
   * Draw a neighbour slot's saved roamers and guards in its own frame, idle
   * where the simulation saved them. Matched by id, so rigs handed over at a
   * crossing are reused rather than rebuilt.
   */
  private syncSlotRaiders(slot: WorldSlot, time: number, reducedMotion: boolean): void {
    const roster = slot.previewing ? (slot.preview.raiders as readonly RaiderState[] | undefined) ?? [] : [];
    if (roster !== slot.raiderRoster) {
      slot.raiderRoster = roster;
      const ids = new Set(roster.map((raider) => raider.id));
      for (const [id, visual] of slot.raiderVisuals) {
        if (ids.has(id)) continue;
        slot.raiderRoot.remove(visual.rig.root);
        this.disposeObject(visual.rig.root);
        slot.raiderVisuals.delete(id);
      }
      for (const raider of roster) {
        const position = worldToThree(raider.x, raider.y);
        const visual = slot.raiderVisuals.get(raider.id);
        if (visual) {
          visual.x = position.x; visual.z = position.z; visual.moving = false;
          visual.rig.root.position.set(position.x, 0, position.z);
          continue;
        }
        // A resting roamer has no travel to face along; spread headings by position.
        const fold = coordinateHash(0x5a17, raider.x, raider.y);
        const heading = (fold - Math.floor(fold)) * Math.PI * 2;
        const created = this.createRaiderVisual(raider, position, heading);
        slot.raiderVisuals.set(raider.id, created);
        slot.raiderRoot.add(created.rig.root);
      }
    }
    for (const visual of slot.raiderVisuals.values()) visual.rig.animate(time, 'idle', reducedMotion);
  }

  /** A raider's rig and level plate, standing at `position` and facing `heading`. */
  private createRaiderVisual(raider: RaiderState, position: { x: number; z: number }, heading: number): RaiderVisual {
    const rig = createRaiderRig(raider.kindId);
    rig.root.name = raider.id;
    rig.root.position.set(position.x, 0, position.z);
    rig.root.rotation.y = heading;
    // A Hollow Lieutenant (Hollow Heat at its top tier) stands a head taller than its kind.
    if (raider.lieutenant) rig.root.scale.multiplyScalar(1.3);
    if (!this.hideRaiderNameplates) {
      const plate = this.createLevelPlate(raider.level);
      plate.position.set(0, (RAIDER_BODY[raider.kindId].top + .30) / rig.root.scale.y, 0);
      rig.root.add(plate);
    }
    return { rig, x: position.x, z: position.z, heading, moving: false };
  }

  /**
   * Hand raider rigs across a walking swap, by id, in the swap's frame.
   * Live rigs the simulation carried (chasers) move one area width with the
   * frame, so they keep walking. Live rigs that stayed home are the area
   * just left's resting roster and move into that slot. The new area's
   * neighbour rigs become live ones, already standing where the sim has them.
   */
  private handOverRaiders(previous: WorldSlot, next: WorldSlot, shiftX: number, shiftZ: number): void {
    const live = new Set(this.liveState.raiders.map((raider) => raider.id));
    const leftHome = new Set(((previous.preview.raiders as readonly RaiderState[] | undefined) ?? []).map((raider) => raider.id));
    this.clearGroup(previous.raiderRoot);
    previous.raiderVisuals.clear();
    previous.raiderRoster = null;
    for (const [id, visual] of this.raiderVisuals) {
      if (live.has(id)) {
        visual.x += shiftX; visual.z += shiftZ;
        visual.rig.root.position.x += shiftX; visual.rig.root.position.z += shiftZ;
        continue;
      }
      this.raiderVisuals.delete(id);
      this.raiderRoot.remove(visual.rig.root);
      if (leftHome.has(id)) {
        // Coordinates were the area just left's own, which is that slot's frame.
        previous.raiderRoot.add(visual.rig.root);
        previous.raiderVisuals.set(id, visual);
      } else this.disposeObject(visual.rig.root);
    }
    for (const [id, visual] of next.raiderVisuals) {
      next.raiderRoot.remove(visual.rig.root);
      if (live.has(id) && !this.raiderVisuals.has(id)) {
        this.raiderRoot.add(visual.rig.root);
        this.raiderVisuals.set(id, visual);
      } else this.disposeObject(visual.rig.root);
    }
    next.raiderVisuals.clear();
    next.raiderRoster = null;
  }

  /** Upload a built slot's textures and compile its shaders, without drawing it. */
  private async prepareSlot(slot: WorldSlot): Promise<void> {
    if (slot.preparing) return;
    slot.preparing = true;
    const revision = this.worldRevision;
    try {
      await Promise.all([this.models.whenReady(), ...slot.settlementReady]);
      if (this.disposed || slot !== this.spare || revision !== this.worldRevision) return;
      // One piece of the world at a time, within the frame budget: setting up
      // a whole area's programs at once blocked a frame for ~45 ms.
      const pieces = [...slot.root.children, ...slot.entityRoot.children, slot.plants.root, slot.constructionArt.root];
      const lighting = this.performanceMode ? this.finish.performanceScene.compileLighting(this.scene) : null;
      const compiles: Promise<unknown>[] = [];
      const uploaded = new Set<THREE.Texture>(), pictures = new Set<unknown>();
      const stale = (): boolean => this.disposed || slot !== this.spare || revision !== this.worldRevision;
      let deadline = 0, bytes = 0;
      const nextFrame = async (): Promise<void> => {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        deadline = performance.now() + BUILD_AHEAD_BUDGET_MS; bytes = 0;
      };
      const full = (): boolean => performance.now() > deadline || bytes >= UPLOAD_BYTES_PER_FRAME;
      await nextFrame();
      if (stale()) return;
      for (const piece of pieces) {
        // Relief is a material patch; compiling before it would build programs the slot never uses.
        this.terrainRelief.dress(piece);
        const textures: THREE.Texture[] = [];
        piece.traverse((child) => {
          if (!(child instanceof THREE.Mesh || child instanceof THREE.Sprite || child instanceof THREE.Points)) return;
          for (const material of Array.isArray(child.material) ? child.material : [child.material])
            for (const texture of Object.values(material)) {
              if (!(texture instanceof THREE.Texture) || uploaded.has(texture)) continue;
              uploaded.add(texture);
              textures.push(texture);
            }
        });
        for (const texture of textures) {
          if (full()) { await nextFrame(); if (stale()) return; }
          // Already there, or another texture's picture: costs nothing, so it doesn't count.
          if (!(this.renderer.properties.get(texture) as { __webglTexture?: unknown }).__webglTexture && !pictures.has(texture.source)) bytes += textureBytes(texture);
          pictures.add(texture.source);
          this.renderer.initTexture(texture);
        }
        if (!this.performanceMode || piece.children.length || piece instanceof THREE.Mesh) {
          const programs = this.renderer.info.programs?.length;
          compiles.push(this.performanceMode
            ? this.finish.performanceScene.prepare(this.renderer, lighting ?? this.scene, this.camera, piece)
            : this.finish.compileAsync(piece, this.camera, this.scene));
          keepPrograms(this.renderer);
          // One piece's new programs per frame; they link while the rest goes up.
          if (this.renderer.info.programs?.length !== programs) { await nextFrame(); if (stale()) return; }
        }
        if (full()) { await nextFrame(); if (stale()) return; }
      }
      // Its shadows have programs of their own, which compile() leaves out.
      if (!this.performanceMode) {
        compiles.push(this.compileShadowPrograms([slot.group])); keepPrograms(this.renderer);
        await nextFrame();
        if (stale()) return;
      }
      // A player who gets there first can cross from here on: what is left is
      // a slow frame, where a rebuild would be a second behind the cover.
      const linked = Promise.all(compiles).then(() => { if (!stale() && !slot.steps) slot.crossable = true; });
      // Last, its shapes: otherwise the frame that first shows it sends them all.
      const shapes = this.geometryUploader.pending(slot.group);
      for (let from = 0; from < shapes.length;) {
        let to = from, size = 0;
        while (to < shapes.length && to - from < UPLOAD_SHAPES_PER_FRAME && (to === from || size < UPLOAD_BYTES_PER_FRAME)) size += geometryBytes(shapes[to++]!.geometry);
        this.geometryUploader.upload(this.renderer, shapes.slice(from, to));
        from = to;
        await nextFrame();
        if (stale()) return;
      }
      await linked;
      if (slot === this.spare && revision === this.worldRevision && !slot.steps) slot.ready = true;
    } finally { slot.preparing = false; }
  }

  /**
   * True when the live area is the spare slot's area, reached by walking
   * across its border, and the slot is built and compiled. WorldScene asks
   * this to skip the travel cover; the next frame swaps the slot in.
   */
  canSwapTo(areaKey: string): boolean {
    const slot = this.spare;
    if (!slot || !(slot.ready || slot.crossable) || slot.areaKey !== areaKey || slot.fromKey !== this.areaKey
      || this.liveState.currentArea.key !== areaKey
      || slot.restorationSignature !== this.currentRestorationSignature()) return false;
    // The simulation puts a walking player just inside the edge they came through.
    const { x, y } = this.liveState.player, edge = TILE_SIZE * 2;
    return slot.dx === 1 ? x < edge : slot.dx === -1 ? x > WORLD_PX - edge
      : slot.dy === 1 ? y < edge : y > WORLD_PX - edge;
  }

  /**
   * Show the spare slot as the drawn area. Coordinates are area-local, so
   * everything that follows the player (camera, motion tracks) moves by one
   * area width the opposite way; on screen nothing jumps. The old area stays
   * as the spare, ready for walking back.
   */
  private swapToSpare(): void {
    const startedAt = performance.now();
    const next = this.spare!, previous = this.world;
    // Both slots remain visible. Keep their warmed proxies and batches.
    this.clearAreaTransients(true);
    this.cancelEntitySync(next);
    this.cancelEntitySync(previous);
    next.previewing = false;
    this.placeSlot(next, 0, 0);
    this.world = next;
    if (!next.group.parent) this.scene.add(next.group);
    this.showSlotLook(next);
    this.templePlaceholders.rebuild(this.state, this.worldRoot);
    // Labels hide in first person; a slot built ahead missed any toggle.
    next.group.traverse((child) => { if (child.userData.worldLabel) child.visible = !this.firstPersonFrame; });
    // The area just left stays drawn where it is, now as the neighbour: its
    // view previews the state the simulation saved for it on the way out.
    this.previewSlot(previous, -next.dx, -next.dy);
    this.placeSlot(previous, previous.dx, previous.dy);
    previous.ready = true;
    this.spare = previous;
    this.shownNeighbour = previous;
    this.applyStandIns();

    const shiftX = -next.dx * WORLD_TILES, shiftZ = -next.dy * WORLD_TILES;
    this.handOverRaiders(previous, next, shiftX, shiftZ);
    this.camera.position.x += shiftX; this.camera.position.z += shiftZ;
    this.cameraTarget.x += shiftX; this.cameraTarget.z += shiftZ;
    if (this.travelAnchor) { this.travelAnchor.x += shiftX; this.travelAnchor.z += shiftZ; }
    this.motionTracker.shiftOrigin(shiftX, shiftZ);
    surfaceMotion.shiftOrigin(shiftX, shiftZ);
    this.harvestDebris.clear();
    for (const particle of this.particles) { particle.mesh.position.x += shiftX; particle.mesh.position.z += shiftZ; }
    // The live area may differ from the preview (a crop grew, a creature
    // moved), and the player has walked on since it was built: changed and
    // newly near visuals stream in over the next frames, then the
    // scene-wide resource layers follow.
    this.world.entitySync = this.syncEntitySteps(true, false);
    this.areaSwapTimes.record(performance.now() - startedAt);
  }

  /** Scene-wide look that follows the drawn area: sky, fog, ambient tint and relief. */
  private showSlotLook(slot: WorldSlot): void {
    const palette = slot.palette ?? this.areaPalette();
    this.scene.background = new THREE.Color(palette.sky);
    this.scene.fog = new THREE.Fog(palette.sky, BASE_FOG_NEAR, BASE_FOG_FAR);
    this.hemisphere.color.set(palette.sky).lerp(new THREE.Color(0xe8f4dc), 0.42);
    this.hemisphere.groundColor.set(palette.ground).multiplyScalar(0.62);
    if (slot.reliefData) this.terrainRelief.apply(slot.reliefData);
    this.terrainRelief.sampling = this.terrainRelief.data;
  }

  /**
   * Run `work` as if `slot` were the drawn area: build code then reads the
   * slot's state view (the neighbour, for a slot built ahead), adds to the
   * slot's roots and samples the slot's relief. Restored afterwards, so the
   * drawn area is untouched between slices.
   */
  private inSlot<T>(slot: WorldSlot, work: () => T): T {
    const state = this.state, world = this.world, sampling = this.terrainRelief.sampling, origin = areaFrame.origin;
    this.state = slot.view ?? this.liveState;
    this.world = slot;
    this.terrainRelief.sampling = slot.reliefData ?? this.terrainRelief.data;
    areaFrame.origin = slot.origin;
    try { return work(); } finally {
      this.state = state; this.world = world; this.terrainRelief.sampling = sampling; areaFrame.origin = origin;
    }
  }

  /**
   * Build the current slot (`this.world`) for `this.state`'s area, yielding
   * between pieces of work so a slot built ahead can be spread over frames.
   * `ahead` skips the few things that act on the whole scene; the swap does
   * them instead.
   */
  private *buildWorldSteps(ahead: boolean): Generator<void, void> {
    this.areaKey = this.state.currentArea.key;
    this.restorationSignature = townLookSignature(this.state);
    this.worldArt = new QuaterniusArt(this.models, this.worldRoot);
    const palette = this.world.palette = this.areaPalette();
    // The dressed instance owns its visible floor/wall mask, with no hidden meadow or ridge draw.
    const relief = yield* this.terrainRelief.compute(this.state);
    this.world.reliefData = relief;
    this.terrainRelief.sampling = relief;
    if (import.meta.env.DEV && isBasin(this.state.currentArea.key)) {
      this.world.previewSpan = yield* buildFrostmere(this.worldRoot, this.state.currentArea.key === EMPTY_BASIN);
      yield* this.syncEntitySteps(true, ahead);
      return;
    }
    const dungeon = dungeonForInstance(this.state.currentArea.key);
    if (dungeon) {
      this.worldRoot.add(buildDungeonInterior(dungeon));
      yield;
      yield* this.syncEntitySteps(true, ahead);
      return;
    }
    if (!ahead && this.templePlaceholders.rebuild(this.state, this.worldRoot)) { yield* this.syncEntitySteps(true, ahead); return; }
    const groundGeometry = yield* this.terrainRelief.groundGeometrySteps(WORLD_TILES, WORLD_TILES, WORLD_TILES / 2, WORLD_TILES / 2);
    yield;
    this.woodlandSurface = yield* woodlandSurfaceTextureSteps(this.state.currentArea.key);
    const area = this.state.currentArea;
    const tipX = area.x > 0 ? WORLD_TILES-1 : 0, tipZ = area.y > 0 ? WORLD_TILES-1 : 0;
    const trimCorner = this.woodlandSky.globe && isBeyondGlobeRim(area.x,area.y,tipX,tipZ)
      && !area.landClearingTiles?.includes(`${tipX},${tipZ}`);
    const ground = new THREE.Mesh(
      groundGeometry,
      meadowMaterial(palette.ground, this.woodlandSurface, area.theme, undefined, undefined, area, trimCorner),
    );
    ground.position.set(WORLD_TILES / 2, -0.08, WORLD_TILES / 2);
    ground.receiveShadow = true;
    ground.userData.sharedModelTextures = true;
    ground.userData.reliefGround = true;
    this.reliefGround = ground;
    this.worldRoot.add(ground);
    yield;
    const continuation = yield* buildAreaContinuationSteps(this.state, this.woodlandSurface, this.terrainRelief, this.woodlandSky.globe);
    this.world.terrainVisibility.register(ground);
    this.world.terrainVisibility.register(continuation);
    this.worldRoot.add(continuation);
    // Elaris is already at its frame budget, so its neighbours draw as silhouettes.
    // `?noNeighbourScenery` (dev only) switches this off for perf A/B runs.
    if (!(import.meta.env.DEV && new URLSearchParams(location.search).has('noNeighbourScenery'))) {
      this.continuationScenery = new ContinuationScenery(this.models, this.regionalTrees, this.world.terrainVisibility);
      this.worldRoot.add(this.continuationScenery.root);
      yield* this.continuationScenery.buildSteps(this.state, {
        lightweight: this.performanceMode || this.state.currentArea.theme === 'elaris',
      });
      yield;
    }

    const settlementBuildings = townBuildingsInArea(this.state.currentArea.key);
    // Field sites keep their 7×7 patch clear of decorative planting, as towns do.
    const siteFootprints = siteViewsForArea(this.state).map((view) => ({
      tileX: view.anchorTileX - 3, tileY: view.anchorTileY - 3, tilesWide: 7, tilesHigh: 7,
    }));
    // A giant fallen object keeps its whole reach clear of planting.
    const giant = standingGiantObject(this.state.seed, this.state.currentArea);
    const giantReach = giant ? Math.ceil(GIANT_OBJECT_REACH_TILES[giant.kind]) + 1 : 0;
    const mill = this.state.currentArea.verdantMill;
    this.vegetation = new VegetationStream(this.models, this.state, [
      ...(mill ? [{ tileX: mill.tileX - 6, tileY: mill.tileY - 5, tilesWide: 13, tilesHigh: 11 }] : []),
      ...settlementBuildings.map((building) => building.footprint), ...siteFootprints,
      ...(giant ? [{ tileX: giant.tileX - giantReach, tileY: giant.tileY - giantReach, tilesWide: giantReach * 2 + 1, tilesHigh: giantReach * 2 + 1 }] : []),
      ...DUNGEONS.filter(dungeon => dungeon.entrance.areaKey === this.state.currentArea.key)
        .map(({ entrance }) => ({ tileX: entrance.x - 4, tileY: entrance.y - 4, tilesWide: 9, tilesHigh: 9 })),
      ...(TEMPLE_CORNERS[this.state.currentArea.key] ? [{ tileX:12,tileY:12,tilesWide:136,tilesHigh:136 }] : []),
      ...(this.state.currentArea.key === SILVERFALL.areaKey ? [{ tileX:23,tileY:32,tilesWide:129,tilesHigh:116 }] : []),
      ...(this.state.currentArea.key === STILLWATER_CAUSEWAY.areaKey ? [STILLWATER_CAUSEWAY.footprint] : []),
      ...wildernessBluffs(this.state.seed, this.state.currentArea).map(p => ({ tileX: p.x - 2, tileY: p.y - 2, tilesWide: p.w + 4, tilesHigh: p.h + 8 })),
    ]);
    this.worldRoot.add(this.vegetation.root);
    this.vegetation.update(this.state.player.x / TILE_SIZE, this.state.player.y / TILE_SIZE, this.performanceMode ? 0 : 1);
    yield;
    const fallen = hasElarisFallen(this.state);
    if (fallen) for (const board of RESTORATION_MESSAGE_BOARDS.filter(board => board.areaKey === this.state.currentArea.key)) {
      const root = new THREE.Group(); root.name = 'restoration.message-board';
      root.position.set(board.tileX + .5, 0, board.tileY + .95);
      const timber = new THREE.MeshStandardMaterial({ color: 0x785435, roughness: .95 });
      for (const x of [-.48, .48]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(.12, 1.7, .12), timber);
        post.position.set(x, .85, 0); post.castShadow = true; root.add(post);
      }
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.25, .85, .12), timber); back.position.y = 1.35; root.add(back);
      const paper = new THREE.MeshStandardMaterial({ color: 0xefdfb4, side: THREE.DoubleSide, roughness: 1 });
      for (const x of [-.32, .04, .34]) {
        const note = new THREE.Mesh(new THREE.PlaneGeometry(.25, .42), paper);
        note.position.set(x, 1.38, -.07); note.rotation.z = x * .2; root.add(note);
      }
      const label = this.createWorldLabel(board.label); label.position.set(0, 2.25, 0); root.add(label);
      this.worldRoot.add(root);
    }
    if (fallen && this.state.currentArea.key === RUINS_SURVIVOR_BOARD.areaKey) this.buildRuinsArrival();
    const state = this.state;
    function* buildSettlement(renderer: Elaris3DRenderer, buildings: readonly TownBuildingDefinition[]): Generator<void, void> {
      for (const building of buildings) {
        const rising = building.civicId !== null && civicPhase(state, building.civicId) === 'r';
        yield* renderer.buildTownBuildingSteps(building, !rising && !isTownBuildingStanding(state, building), rising);
        yield;
      }
    }
    if (this.state.currentArea.theme === 'elaris') {
      this.entrance = new TownEntrance(this.models, this.state);
      this.worldRoot.add(this.entrance.root);
      yield* this.entrance.buildSteps(settlementBuildings.map((building) => building.footprint));
      yield;
      const environment = composeHeroEnvironment(
        this.state.currentArea.seed,
        settlementBuildings.map((building) => building.footprint),
      );
      this.buildHeroEnvironment(environment);
      yield* buildSettlement(this, settlementBuildings);
      // The breaches close once the town rebuilds its walls (elaris-protections-plan.md).
      this.buildTownDefences(fallen && !isElarisProtectionRebuilt(this.state, 'walls'));
      yield;
      this.buildProtectionProjects();
      this.buildGlobeKey();
      yield;
      this.buildWaterTemple();
      yield;
      // The permanent sanctuary and travel network survive the fall.
      this.buildSanctuaryBeacon();
      yield;
      // The plain cottages and stalls are merged into the permanent street
      // furniture. Deciding before street.glb arrives leaves them there for
      // an entire visit. Keep the incremental path for a warm border build.
      if (isStreetModelReady()) yield* addDistrictArtSteps(this.worldRoot, state);
      else {
        const slot = this.world;
        slot.settlementReady.push(loadShopModels(state.currentArea.key).then(() => {
          if (!slot.retired && !this.disposed) addDistrictArt(slot.root, state);
        }));
      }
      yield;
      this.world.townsfolk = new Townsfolk(this.worldRoot, state);
      yield;
    } else if (settlementBuildings.length > 0) {
      if (mill) {
        const slot = this.world;
        slot.settlementReady.push(loadWindmill().then(() => {
          if (slot.retired || this.disposed) return;
          const model = verdantMillArt(mill, sunwheelEnabled() ?
            () => state.regionalProgress.windmill === 'repaired' ? fountainTime.value : 0 : undefined);
          slot.root.add(model);
          const body = model instanceof THREE.LOD ? model.levels[0]!.object : model;
          if (body instanceof THREE.Mesh) this.registerOccluder(model, 2.95, [body.material], .24, 'world', slot);
        }));
      }
      yield* buildSettlement(this, settlementBuildings);
    }
    yield* this.buildTownPathsSteps();
    yield;
    this.buildRegionalLandmark();
    this.buildDistrictWaystone();
    this.buildCharterStones();
    this.buildFieldSites();
    this.buildGiantObject();
    yield;
    yield* this.buildLandscapeTerrainSteps();
    if (isWildernessArea(this.state.currentArea)) {
      // Bluff tops need their own copy of the ground material. The relief
      // patch bends whatever it dresses; on the shared material it would also
      // bend the ground, whose vertices already hold the hill heights, so
      // every hill drew twice as tall as the camera walks.
      const capMaterial = meadowMaterial(palette.ground, this.woodlandSurface, this.state.currentArea.theme, undefined, undefined, this.state.currentArea);
      delete capMaterial.userData.ownedTextures; // The ground owns the surface texture.
      this.worldRoot.add(yield* buildWildernessSteps(this.state, capMaterial));
    }
    if (this.state.currentArea.key === SILVERFALL.areaKey) {
      this.world.silverfall = new SilverfallArt(this.state);
      this.worldRoot.add(this.world.silverfall.root);
    }
    if (this.state.currentArea.key === STILLWATER_CAUSEWAY.areaKey) {
      this.world.stillwater = new StillwaterCausewayArt(this.state);
      this.worldRoot.add(this.world.stillwater.root);
    }
    if (this.state.currentArea.key === '0,0' || this.state.currentArea.key === SILVERFALL.areaKey) {
      this.world.routeScenery = new RouteScenery(this.state);
      yield* this.world.routeScenery.build();
      this.world.routeScenery.update(this.state, 0, true, this.performanceMode);
      this.worldRoot.add(this.world.routeScenery.root);
    }
    const templeElement = TEMPLE_CORNERS[this.state.currentArea.key];
    if (templeElement) {
      this.templeExterior = new TempleExterior(templeElement);
      this.worldRoot.add(this.templeExterior.root);
    }
    for (const { entrance, style } of DUNGEONS) {
      if (entrance.areaKey === this.state.currentArea.key) this.worldRoot.add(dungeonMouth(entrance.x, entrance.y, style));
    }
    yield;
    yield* this.syncEntitySteps(true, ahead);
  }

  /** Render the same semantic tile mask that owns collision in the simulation. */
  private *buildLandscapeTerrainSteps(): Generator<void, void> {
    const waterPalette=REGIONAL_ART[this.state.currentArea.theme].water;
    const depthMask=new Uint8Array(WORLD_TILES*WORLD_TILES);
    let hasWater = false;
    const tiles: Record<'bridge' | 'rock-wall', Array<{ x: number; z: number }>> = {
      bridge: [],
      'rock-wall': [],
    };
    for (let tileZ = 0; tileZ < WORLD_TILES; tileZ += 1) {
      if (tileZ % 2) yield; // 32 rows ran ~55 ms at phone speed
      for (let tileX = 0; tileX < WORLD_TILES; tileX += 1) {
        const kind = terrainAt(this.state.seed, this.state.currentArea, tileX, tileZ);
        // The authored ziggurat already renders these solid tiles; do not add ridge rocks over it.
        if(kind==='rock-wall'&&this.state.currentArea.key==='3,3'&&earthExteriorSolidTile(tileX,tileZ))continue;
        // The continuous snowbank covers the solid tiles beyond the curve.
        if (kind === 'rock-wall' && this.woodlandSky.globe &&
          isBeyondGlobeRim(this.state.currentArea.x, this.state.currentArea.y, tileX, tileZ)) continue;
        if (kind === 'bridge' && isStillwaterDeckTile(this.state.currentArea.key, tileX, tileZ)) continue;
        // Silverfall has a continuous bank-clipped lake, not overlapping tile boxes.
        if ((kind === 'shallow-water' || kind === 'deep-water') && isSilverfallReserved(this.state.currentArea.key, tileX, tileZ)) continue;
        if ((kind === 'shallow-water' || kind === 'deep-water') && isWildernessArea(this.state.currentArea)) continue;
        if (kind === 'deep-water' || kind === 'shallow-water' || kind === 'bridge') {
          depthMask[tileZ*WORLD_TILES+tileX] = kind === 'deep-water' ? 255 : kind === 'bridge' ? 190 : 128;
        }
        if (kind === 'deep-water' || kind === 'shallow-water') hasWater = true;
        else if (kind !== 'ground') tiles[kind].push({ x: tileX + 0.5, z: tileZ + 0.5 });
      }
    }

    const addInstances = (
      name: string,
      entries: readonly { x: number; z: number }[],
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      y: number,
    ): void => {
      if (entries.length === 0) return;
      const mesh = new THREE.InstancedMesh(geometry, material, entries.length);
      mesh.name = name;
      const matrix = new THREE.Matrix4();
      entries.forEach((entry, index) => {
        if (name === 'landscape.rock-wall') {
          const phase = coordinateHash(this.state.seed, Math.floor(entry.x), Math.floor(entry.z));
          matrix.makeRotationY(phase*6.28);
          const height = 1.04 + .18*phase;
          matrix.elements[5] = height;
          matrix.setPosition(entry.x, y + (height-1)*.5, entry.z);
        } else matrix.makeTranslation(entry.x, y, entry.z);
        mesh.setMatrixAt(index, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.receiveShadow = true;
      mesh.castShadow = name === 'landscape.rock-wall';
      this.worldRoot.add(mesh);
    };

    if (hasWater) {
      if (this.woodlandSurface) dampBanks(this.woodlandSurface, depthMask);
      const water = new THREE.Mesh(yield* tiledWaterSteps(depthMask, WORLD_TILES),
        styledWaterMaterial(waterPalette.shallow, .99, depthMask, waterPalette, this.world.origin, true));
      water.name = 'landscape.water';
      water.position.y = -.006;
      this.worldRoot.add(water);
    }
    addInstances(
      'landscape.bridge', tiles.bridge, new THREE.BoxGeometry(1.02, 0.16, 1.02),
      new THREE.MeshStandardMaterial({ color: 0x8c623d, roughness: 0.9 }), 0.035,
    );
    addInstances(
      'landscape.rock-wall', tiles['rock-wall'], new THREE.CylinderGeometry(.49, .72, 1, 7, 1, false),
      new THREE.MeshStandardMaterial({ color: this.state.currentArea.theme === 'mountain' ? 0x737e78 : 0x59635e, roughness: 1, flatShading: true }), 0.39,
    );
    const bridges = tiles.bridge.filter(({x,z}) => !(this.entrance && x >= 51 && x <= 66 && z >= 72 && z <= 101));
    void this.worldArt?.batch(this.worldRoot, 'entrance.deck', bridges.map(({x,z}) => ({x,y:.117,z})), .0101, undefined, false, undefined, true);
    const walls = this.worldRoot.getObjectByName('landscape.rock-wall');
    if (walls) void this.worldArt?.surface(walls, 'entrance.rock', .12);
  }

  /**
   * The current area's palette, eased toward a neighbour's within
   * REGION_TINT_TILES of the border (half way at the border itself). It is a
   * function of where the player stands, so crossing changes nothing.
   */
  private regionPalette(): { sky: number; ground: number } {
    const area = this.liveState.currentArea, own = this.areaPalette();
    const sky = new THREE.Color(own.sky), ground = new THREE.Color(own.ground);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      const distance = this.borderDistance(dx, dy);
      if (distance >= REGION_TINT_TILES || !isWithinWorldBounds(area.x + dx, area.y + dy)) continue;
      const theme = describeArea(this.liveState.seed, area.x + dx, area.y + dy).theme;
      const other = REGIONAL_SCENE_PALETTE[theme];
      const weight = .5 * (1 - THREE.MathUtils.smoothstep(distance, 0, REGION_TINT_TILES));
      sky.lerp(new THREE.Color(other.sky), weight);
      ground.lerp(new THREE.Color(other.ground), weight);
    }
    return { sky: sky.getHex(), ground: ground.getHex() };
  }

  private areaPalette(): { sky: number; ground: number; patch: number; accent: number } {
    return REGIONAL_SCENE_PALETTE[this.state.currentArea.theme];
  }

  private buildHeroEnvironment(environment: HeroEnvironmentComposition): void {
    // Trees are gameplay resources only: every tree in the world is a choppable
    // resource node (rendered in syncEntities), so no decorative tree ring is
    // drawn around the town.
    this.buildGroundDetails(environment.groundDetails);
    // Rivers and bridges come exclusively from the authoritative landscape mask.
  }

  private buildGroundDetails(details: readonly EnvironmentPlacement[]): void {
    const leafGeometry = new THREE.CircleGeometry(0.11, 5);
    const leafMaterial = new THREE.MeshStandardMaterial({ color: 0x8b643a, roughness: 1, side: THREE.DoubleSide });
    const leaves = new THREE.InstancedMesh(leafGeometry, leafMaterial, details.length);
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    for (let index = 0; index < details.length; index += 1) {
      const detail = details[index]!;
      rotation.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, detail.rotation));
      scale.set(detail.scale * (detail.variant > 0.82 ? 1.8 : 1), detail.scale, detail.scale * 0.55);
      matrix.compose(new THREE.Vector3(detail.x, -0.045, detail.z), rotation, scale);
      leaves.setMatrixAt(index, matrix);
    }
    leaves.receiveShadow = true;
    this.worldRoot.add(leaves);

    // A restrained number of recognizable props keeps the clearing authored
    // without making scenic plants look like dense interactive resources.
    for (let index = 0; index < details.length; index += 5) {
      const detail = details[index]!;
      const key: ModelAssetKey = detail.variant > 0.34 ? 'entrance.flowers'
        : detail.variant < 0.18 ? 'entrance.pebble' : 'entrance.grass';
      const height = key === 'entrance.flowers' ? .25 : key === 'entrance.grass' ? .22 : .16;
      this.addModel(this.worldRoot, key, { x: detail.x, y: 0, z: detail.z }, detail.rotation, height * detail.scale);
    }
  }

  /** Road tiles: a test of every tile in the area, so it yields every few rows (85 ms in one go at phone speed). */
  private *buildTownPathsSteps(): Generator<void, void> {
    const tiles: Array<{ x: number; y: number }> = [];
    const paving: Array<{ x: number; y: number; z: number }> = [];
    for (let y = 0; y < WORLD_TILES; y++) for (let x = 0; x < WORLD_TILES; x++) {
      if (x === 0 && y % 6 === 5) yield;
      if (!isRoadPosition(this.state.currentArea.key, x+.5, y+.5, .95) || terrainAt(this.state.seed, this.state.currentArea, x, y) !== 'ground') continue;
      if (isStillwaterDeckTile(this.state.currentArea.key, x, y) && !this.state.currentArea.landClearingTiles?.includes(`${x},${y}`)) continue;
      if (isElarisStoneStreetTile(this.state.currentArea.key, x, y)) paving.push({ x: x + .5, y: .002, z: y + .5 });
      else tiles.push({ x, y });
    }
    // Reuse the forge's authored uneven brick at exactly one world tile per slab.
    // One instanced batch covers the square and every street inside the gates.
    const surface = this.woodlandSurface, origin = this.world.origin;
    void this.worldArt?.batch(this.worldRoot, 'entrance.paving', paving, .0101).then(batch => {
      if (batch && surface) softenStreet(batch, surface, origin);
    });
    if (!tiles.length) return;
    const mask = surface ? undefined : new Uint8Array(WORLD_TILES*WORLD_TILES);
    if (mask) for (const {x,y} of tiles) mask[y*WORLD_TILES+x]=255;
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      entranceRoadMaterial(mask, surface ?? undefined, undefined, undefined, this.state.currentArea), tiles.length);
    mesh.name = 'landscape.road'; mesh.receiveShadow = true;
    const matrix = new THREE.Matrix4();
    tiles.forEach(({ x, y }, index) => { matrix.makeTranslation(x + .5, -.025, y + .5); mesh.setMatrixAt(index, matrix); });
    mesh.instanceMatrix.needsUpdate = true; this.worldRoot.add(mesh);
  }

  private buildRegionalLandmark(): void {
    const definition = regionalIdentityForArea(this.state.currentArea.key);
    if (!definition) return;
    const group = new THREE.Group();
    group.name = `landmark.${definition.landmark.id}`;
    group.userData.performanceBatch = true;
    group.position.set(definition.landmark.tileX + 0.5, 0, definition.landmark.tileY + 0.5);

    if (definition.landmark.kind === 'sunwheel-orchard') {
      // The new orchard lives in the vegetation stream so building changes
      // can move its clues. Keep the old trees for dev comparisons only.
      if (!sunwheelEnabled()) {
        for (let point = 0; point < 8; point += 1) {
          const angle = point / 8 * Math.PI * 2;
          const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.09, 0.12, 0.7, 6),
            new THREE.MeshStandardMaterial({ color: 0x76512c, roughness: 1 }),
          );
          trunk.position.set(Math.cos(angle) * 1.15, 0.35, Math.sin(angle) * 0.82);
          const canopy = new THREE.Mesh(
            new THREE.SphereGeometry(0.42, 8, 6),
            new THREE.MeshStandardMaterial({ color: point % 2 === 0 ? 0xb8c94d : 0x82a83f, roughness: 0.95 }),
          );
          canopy.position.copy(trunk.position).setY(0.9);
          trunk.castShadow = true;
          canopy.castShadow = true;
          group.add(trunk, canopy);
        }
        const wheel = new THREE.Mesh(
          new THREE.TorusGeometry(0.48, 0.1, 8, 20),
          new THREE.MeshStandardMaterial({ color: 0xf4cf62, roughness: 0.55, metalness: 0.2 }),
        );
        wheel.rotation.x = Math.PI / 2;
        wheel.position.y = 0.12;
        group.add(wheel);
      }
    } else {
      const basin = new THREE.Mesh(
        new THREE.CylinderGeometry(1.28, 1.36, 0.28, 24),
        new THREE.MeshStandardMaterial({ color: 0x273b48, roughness: 0.82, metalness: 0.05 }),
      );
      basin.position.y = 0.14;
      const water = new THREE.Mesh(
        new THREE.CylinderGeometry(1.03, 1.03, 0.035, 24),
        new THREE.MeshStandardMaterial({
          color: 0x61d9da,
          emissive: 0x205d75,
          emissiveIntensity: 0.75,
          roughness: 0.18,
          metalness: 0.12,
        }),
      );
      water.position.y = 0.3;
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(1.14, 0.16, 8, 24),
        new THREE.MeshStandardMaterial({ color: 0x9b91b8, roughness: 0.72 }),
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.33;
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.34, 3.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x745da5, emissive: 0x24183d, emissiveIntensity: 0.35, roughness: 0.55 }),
      );
      spire.position.y = 1.88;
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.58, 0),
        new THREE.MeshStandardMaterial({ color: 0xeee6ff, emissive: 0x7955b8, emissiveIntensity: 1.35, roughness: 0.25 }),
      );
      crystal.position.y = 3.82;
      for (const [radius, height] of [[0.5, 1.45], [0.72, 2.45]] as const) {
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(radius, 0.055, 6, 22),
          new THREE.MeshStandardMaterial({ color: 0x9bf2e9, emissive: 0x3f998f, emissiveIntensity: 1.1 }),
        );
        halo.rotation.x = Math.PI / 2;
        halo.position.y = height;
        group.add(halo);
      }
      const glow = worldLight(0x9bf2e9, 1.8, 8, 2);
      glow.position.y = 2.8;
      basin.receiveShadow = true;
      spire.castShadow = true;
      group.add(basin, water, rim, spire, crystal, glow);
    }

    this.worldRoot.add(group);
    addRegionalLandmarkCraft(group,definition.landmark.kind);
    this.addLandmarkBeacon(group, new THREE.Color(definition.landmark.color).getHex(), 10.5);
  }

  /**
   * Field sites, from procedural geometry like the regional landmarks: a broken
   * ring of low walls, one crate or strongbox per container (each with a closed
   * and a searched form), and a tall banner in the kind's colour so the ruin
   * reads from a distance in first person. The walls are decoration only.
   * Built with the area and kept in `worldRoot`, so the first-person entity
   * radius never culls them; fog is the only limit, as for landmarks.
   */
  /** The area's giant fallen object (snow-globe-plan.md Phase 5), if one lies here. Static, one draw. */
  private buildGiantObject(): void {
    const placement = standingGiantObject(this.state.seed, this.state.currentArea);
    if (!placement) return;
    const group = createGiantObject(placement.kind);
    group.name = `giant.${placement.kind}`;
    group.userData.performanceBatch = true;
    group.position.set(placement.tileX + .5, 0, placement.tileY + .5);
    group.rotation.y = placement.quarterTurns * Math.PI / 2;
    group.updateMatrixWorld(true);
    group.matrixAutoUpdate = false;
    for (const child of group.children) child.matrixAutoUpdate = false;
    this.worldRoot.add(group);
  }

  private buildFieldSites(): void {
    for (const view of siteViewsForArea(this.state)) this.buildFieldSite(view);
    this.syncFieldSiteCrates(true);
  }

  private buildFieldSite(view: SiteView): void {
    const group = new THREE.Group();
    group.name = `site.${view.id}`;
    group.userData.performanceBatch = true;
    const centerX = view.anchorTileX + 0.5;
    const centerZ = view.anchorTileY + 0.5;
    group.position.set(centerX, 0, centerZ);
    const color = new THREE.Color(view.color).getHex();
    const stone = new THREE.MeshStandardMaterial({ color: 0x7c776b, roughness: 0.96 });
    // Ten wall stubs on a ring, three knocked out; which ones depends on the site id.
    let gapSeed = 0;
    for (let index = 0; index < view.id.length; index += 1) gapSeed = (gapSeed * 31 + view.id.charCodeAt(index)) >>> 0;
    const gaps = new Set([gapSeed % 10, (gapSeed >>> 4) % 10, ((gapSeed >>> 8) % 10 + 5) % 10]);
    for (let segment = 0; segment < 10; segment += 1) {
      if (gaps.has(segment)) continue;
      const angle = segment / 10 * Math.PI * 2;
      const height = 0.45 + ((gapSeed >>> segment) % 4) * 0.14;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.75, height, 0.32), stone);
      wall.position.set(Math.cos(angle) * 3.3, height / 2, Math.sin(angle) * 3.3);
      wall.rotation.y = -angle + Math.PI / 2;
      wall.castShadow = true;
      wall.receiveShadow = true;
      group.add(wall);
    }
    // The banner: a pole tall enough to clear the treeline, a flag and a lit cap.
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.08, 6.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x4a3825, roughness: 0.9 }),
    );
    pole.position.set(0.9, 3.1, -0.9);
    pole.castShadow = true;
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.25, 0.72),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.8, side: THREE.DoubleSide }),
    );
    flag.position.set(0.9 + 0.64, 5.7, -0.9);
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.1 }),
    );
    cap.position.set(0.9, 6.3, -0.9);
    group.add(pole, flag, cap);

    const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.92 });
    const woodDark = new THREE.MeshStandardMaterial({ color: 0x4a3221, roughness: 1 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x59626b, roughness: 0.55, metalness: 0.45 });
    const trim = new THREE.MeshStandardMaterial({ color: 0xd8b354, roughness: 0.45, metalness: 0.6, emissive: 0x3a2c08, emissiveIntensity: 0.4 });
    for (const container of view.containers) {
      const at = new THREE.Vector3(container.x / TILE_SIZE - centerX, 0, container.y / TILE_SIZE - centerZ);
      const size = container.strongbox ? { w: 0.95, h: 0.62, d: 0.66 } : { w: 0.68, h: 0.6, d: 0.68 };
      const body = container.strongbox ? iron : wood;
      const closed = new THREE.Group();
      closed.name = 'site.container.closed';
      const box = new THREE.Mesh(new THREE.BoxGeometry(size.w, size.h, size.d), body);
      box.position.y = size.h / 2;
      box.castShadow = true;
      const band = new THREE.Mesh(new THREE.BoxGeometry(size.w + 0.03, 0.08, size.d + 0.03), container.strongbox ? trim : woodDark);
      band.position.y = size.h * 0.72;
      closed.add(box, band);
      const searched = new THREE.Group();
      searched.name = 'site.container.searched';
      // Open and emptied: a shallow broken tray with its lid knocked aside.
      const tray = new THREE.Mesh(new THREE.BoxGeometry(size.w, size.h * 0.45, size.d), woodDark);
      tray.position.y = size.h * 0.225;
      const lid = new THREE.Mesh(new THREE.BoxGeometry(size.w, 0.07, size.d), container.strongbox ? iron : wood);
      lid.position.set(size.w * 0.7, 0.04, size.d * 0.25);
      lid.rotation.y = 0.5;
      searched.add(tray, lid);
      closed.position.copy(at);
      searched.position.copy(at);
      group.add(closed, searched);
      this.siteCrates.set(`${view.id}#${container.index}`, { closed, searched });
    }
    this.worldRoot.add(group);
  }

  /** Swap each crate between its closed and searched form when the record changes. */
  private syncFieldSiteCrates(force = false): void {
    if (this.siteCrates.size === 0) return;
    const views = siteViewsForArea(this.state);
    const signature = views.map((view) => `${view.id}:${view.containers.map((c) => (c.searched ? 1 : 0)).join('')}`).join('|');
    if (!force && signature === this.siteCrateSignature) return;
    this.siteCrateSignature = signature;
    for (const view of views) {
      for (const container of view.containers) {
        const meshes = this.siteCrates.get(`${view.id}#${container.index}`);
        if (!meshes) continue;
        meshes.closed.visible = !container.searched;
        meshes.searched.visible = container.searched;
      }
    }
  }

  /** Elaris' clean-air sanctuary remains visible through trees and encroaching fog. */
/**
   * A district's waystone (shared-elaris-plan.md): the monument once the town
   * has raised it, a stone footing with a sign while it is being raised, and
   * nothing but a sign while the district is still locked.
   */
  private buildDistrictWaystone(): void {
    const district = DISTRICTS.find((candidate) => candidate.areaKey === this.state.currentArea.key);
    if (!district) return;
    const waystone = districtWaystone(district.id);
    const site = waystone.waystone!;
    const root = new THREE.Group();
    root.name = `district.${waystone.id}`;
    root.position.set(site.tileX + site.tilesWide / 2, 0.04, site.tileY + site.tilesHigh / 2);
    let text: string;
    if (isCivicRebuilt(this.state, waystone.id)) {
      this.world.waystone = createWaystoneMonument();
      root.add(this.world.waystone);
      text = `${district.name} Waystone - Fast travel`;
      this.addLandmarkBeacon(root, 0x9bf5bd, 9.5);
    } else {
      const open = isDistrictOpen(this.state, district.id);
      // Baked once per area build, so the sign names the phase, not the stage count.
      if (open) {
        const footing = new THREE.Mesh(new THREE.CylinderGeometry(.95, 1.1, .4, 10),
          new THREE.MeshStandardMaterial({ color: 0x8d8a82, roughness: .95 }));
        footing.position.y = .2; footing.castShadow = true; footing.receiveShadow = true;
        root.add(footing);
      }
      text = open ? `${waystone.name} · Being raised` : `${district.name} district · Opens when ${districtOpensWhen(this.state, district.id)}`;
    }
    const label = this.createWorldLabel(text);
    label.position.set(0, 4.4, 0);
    root.add(label);
    this.worldRoot.add(root);
  }

  /**
   * The charter vote (shared-elaris-plan.md, Phase 6): a ring of six standing
   * stones in the Elaris square once Ironwatch is complete. A chartered
   * district's stone is pale. Redrawn when a charter fills; no lights, one
   * shared geometry and two materials.
   */
  private buildCharterStones(): void {
    if (this.state.currentArea.key !== '0,0' || !isCharterVoteOpen(this.state)) return;
    const root = new THREE.Group();
    root.name = 'landmark.charter-stones';
    root.position.set(CHARTER_STONES_SITE.x, 0.04, CHARTER_STONES_SITE.y);
    this.addStagedProject(root, (state) => state.civic.charterOrder.join(), (stones, state) => this.drawCharterStones(stones, state));
  }

  private drawCharterStones(root: THREE.Group, state: GameState): void {
    if (openCharters(state).length === 0) return;
    const geometry = new THREE.BoxGeometry(.5, 1.5, .28);
    const open = new THREE.MeshStandardMaterial({ color: 0x8f8a7e, roughness: .92 });
    const chartered = new THREE.MeshStandardMaterial({ color: 0xd8d2bf, roughness: .85 });
    CHARTER_DISTRICT_IDS.forEach((id, index) => {
      // Six stones at 30°, 90°, …: the ring stays between the door roads at x 79 and 84.
      const angle = Math.PI / 6 + index * Math.PI / 3;
      const stone = new THREE.Mesh(geometry, state.civic.charterOrder.includes(id) ? chartered : open);
      stone.position.set(Math.cos(angle) * CHARTER_STONES_SITE.radius, .75, Math.sin(angle) * CHARTER_STONES_SITE.radius);
      stone.rotation.y = -angle + Math.PI / 2;
      stone.castShadow = true; stone.receiveShadow = true;
      root.add(stone);
    });
    const label = this.createWorldLabel('Charter stones · Choose the next district');
    label.position.set(0, 3.2, 0);
    root.add(label);
  }

  private buildSanctuaryBeacon(): void {
    const root = new THREE.Group();
    root.name = 'landmark.elaris-waylight';
    root.position.set(ELARIS_SANCTUARY_TILE.x + 0.5, 0.04, ELARIS_SANCTUARY_TILE.y + 0.5);
    this.world.waystone = createWaystoneMonument('elaris');
    root.add(this.world.waystone);
    const label = this.createWorldLabel('Waystone - Fast travel');
    label.position.set(0, 4.4, 0);
    root.add(label);
    this.worldRoot.add(root);
    this.addLandmarkBeacon(root, 0x9bf5bd, 9.5);
  }

  /** Additive beacon columns are cheap, readable at map scale, and region-specific. */
  private addLandmarkBeacon(parent: THREE.Group, color: number, height: number): void {
    const root = new THREE.Group();
    root.name = 'landmark.beacon';
    const beamMaterial = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      // The way to shelter stays readable through the poison haze.
      fog: false,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.48, height, 10, 1, true), beamMaterial);
    beam.position.y = height / 2 + 0.5;
    const haloMaterial = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 6, 28), haloMaterial);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.34;
    root.add(beam, halo);
    parent.add(root);
    this.landmarkBeacon = { root, beamMaterial, halo, baseOpacity: beamMaterial.opacity };
  }

  /**
   * The reunion projects (elaris-protections-plan.md) at their Elaris sites.
   * Before the fall the Great Purifier and the Ward stand lit; in the ruins
   * they are cold, broken footings; once every resident is home their outlines
   * take pieces; complete, they stand lit again. The walls' art is the fence
   * itself, so their site shows only a footing and a sign while being rebuilt.
   * A phase change rebuilds the area; the Purifier alone redraws at each stage
   * between (StagedProject). Lights come from the worldLight pool only.
   */
  /**
   * The Globe Key (snow-globe-plan.md Phase 6) beside the arena lane: a
   * frozen brass shaft in the ruins, rising stage by stage once Selene's
   * questline opens it.
   */
  private buildGlobeKey(): void {
    if (this.state.currentArea.key !== '0,0' || !hasElarisFallen(this.state)) return;
    const site = civicBuilding('globe-key').site!;
    const root = new THREE.Group();
    root.name = 'town.globe-key';
    root.position.set(site.tileX + site.tilesWide / 2, 0.02, site.tileY + site.tilesHigh / 2);
    this.addStagedProject(root, (state) => civicStagesDone(state, 'globe-key'), (key, state) => {
      const done = isCivicRebuilt(state, 'globe-key');
      key.add(createGlobeKey(done ? 4 : civicStagesDone(state, 'globe-key')));
      const label = this.createWorldLabel(done ? 'Globe Key · Wound' : 'Globe Key');
      label.position.set(0, 4.4, 0);
      key.add(label);
    });
  }

  private buildProtectionProjects(): void {
    if (this.state.currentArea.key !== '0,0') return;
    const fallen = hasElarisFallen(this.state);
    const open = isElarisCoreRebuilt(this.state);
    const stone = new THREE.MeshStandardMaterial({ color: 0x8d8a82, roughness: .95 });
    const timber = new THREE.MeshStandardMaterial({ color: 0xb18a54, roughness: .94 });
    for (const chapter of PROTECTION_CHAPTERS) {
      const building = protectionCivicBuilding(chapter.id);
      const site = building.site!;
      const done = !fallen || isCivicRebuilt(this.state, building.id);
      const root = new THREE.Group();
      root.name = `town.protection.${chapter.id}`;
      root.position.set(site.tileX + site.tilesWide / 2, 0.02, site.tileY + site.tilesHigh / 2);
      if (chapter.id === 'purifier') {
        this.addStagedProject(root, (state) => civicStagesDone(state, building.id), (purifier, state) => {
          const stage = done ? building.stages.length : civicStagesDone(state, building.id);
          buildGreatPurifier(purifier, stage);
          if (!fallen) return;
          const label = this.createWorldLabel(done ? 'Great Purifier · Clean air'
            : 'Great Purifier · ' + (!open ? 'cold' : stage === 0 ? 'Rebuild' : 'Rising'));
          label.position.set(0, 4.4, 0);
          purifier.add(label);
        });
        continue;
      }
      let text: string | null = null;
      if (done && chapter.id === 'shield') {
        if (townArt) carveWard(root);
        else {
          const base = new THREE.Mesh(new THREE.CylinderGeometry(.75, .95, .5, 8), stone);
          base.position.y = .25;
          const pylon = new THREE.Mesh(new THREE.CylinderGeometry(.22, .34, 2.6, 6), stone);
          pylon.position.y = 1.8;
          for (const mesh of [base, pylon]) { mesh.castShadow = true; mesh.receiveShadow = true; }
          root.add(base,pylon);
        }
        const focus = new THREE.Mesh(new THREE.OctahedronGeometry(.42, 0), new THREE.MeshStandardMaterial({
          color: 0x9fd8ff, emissive: 0x4aa3ff, emissiveIntensity: 1.1, roughness: .25,
        }));
        focus.position.y = 3.45;
        focus.name = 'town.protection.shield.focus';
        root.add(focus);
        const glow = worldLight(0x7fb8ff, 2.2, 4, 2);
        glow.position.y = 3.4;
        root.add(glow);
        text = fallen ? 'Ward of Elaris · Storm ward' : null;
      } else if (!done) {
        const progress = civicStagesDone(this.state, building.id);
        const footing = new THREE.Mesh(new THREE.BoxGeometry(site.tilesWide * .9, .3, site.tilesHigh * .9), stone);
        footing.position.y = .15;
        footing.rotation.y = progress === 0 && chapter.id !== 'walls' ? .12 : 0;
        footing.receiveShadow = true;
        root.add(footing);
        if (progress > 0) {
          for (const x of [-.85, .85]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(.14, 2.6, .14), timber);
            post.position.set(x, 1.3, .9); post.castShadow = true; root.add(post);
          }
        }
        const cold = chapter.id === 'shield' ? 'shattered' : 'breached';
        text = !open ? `${building.name} · ${cold}`
          : progress === 0 ? `${building.name} · Rebuild` : `${building.name} · Rising`;
      }
      if (text) {
        const label = this.createWorldLabel(text);
        label.position.set(0, 4.4, 0);
        root.add(label);
      }
      if (root.children.length) this.worldRoot.add(root);
    }
  }

  /** Permanent, indestructible perimeter and clean-air fixtures for Elaris. */
  private buildTownDefences(fallen = false): void {
    // Every full two-space fence section is one instance of a single batch:
    // drawn one model at a time, the ~80-section perimeter cost several draw
    // calls each and dominated the town's frame budget.
    const fullFences: ModelPlacement[] = [];
    TOWN_PERIMETER_SEGMENTS.forEach((segment, index) => {
      // Deterministic breaches in a fallen perimeter.
      if (fallen && index % 3 === 0) return;
      const dx = segment.end.x - segment.start.x;
      const dz = segment.end.y - segment.start.y;
      const rotationY = Math.atan2(-dz, dx);
      if (segment.kind === 'fence') {
        const length = Math.hypot(dx, dz);
        if (Math.abs(length - 2) < 1e-6) {
          fullFences.push({ x: (segment.start.x + segment.end.x) / 2, y: 0, z: (segment.start.y + segment.end.y) / 2, rotation: rotationY });
          return;
        }
        void this.addModel(
          this.worldRoot,
          'entrance.railing',
          { x: (segment.start.x + segment.end.x) / 2, y: 0, z: (segment.start.y + segment.end.y) / 2 },
          rotationY,
          0.92,
          undefined,
          // The imported fence is calibrated to the normal two-space span.
          // Scale only the occasional one-space remainder at an odd run end.
          { x: length / 2, y: 1, z: 1 },
        );
        return;
      }

      // Each panel hinges at the outer edge, clearing the full opening.
      const root = new THREE.Group();
      root.name = `town.fence-gate.${index}`;
      root.position.set((segment.start.x + segment.end.x) / 2, 0, (segment.start.y + segment.end.y) / 2);
      root.rotation.y = rotationY;
      this.worldRoot.add(root);
      const length = Math.hypot(dx, dz);
      const id = `town-gate-${index}`;
      const { pivot, oppositePivot } = this.addDoubleGate(root, length, this.townGateOpenness.get(id) ?? 0);
      this.townGatePivots.set(id, {
        pivot,
        oppositePivot,
        cx: (segment.start.x + segment.end.x) / 2,
        cz: (segment.start.y + segment.end.y) / 2,
      });
    });
    void this.worldArt?.batch(this.worldRoot, 'entrance.railing', fullFences, 0.92, undefined, true, undefined, true);

    // Independent of the forge. It survives the fall as an unusable bench.
    const bench = new THREE.Group();
    bench.name = 'town.public-workbench';
    bench.position.set(
      ELARIS_PUBLIC_WORKBENCH_TILE.tileX + ELARIS_PUBLIC_WORKBENCH_SIZE.tilesWide / 2,
      0,
      ELARIS_PUBLIC_WORKBENCH_TILE.tileY + ELARIS_PUBLIC_WORKBENCH_SIZE.tilesHigh / 2,
    );
    this.worldRoot.add(bench);
    const slot = this.world;
    slot.settlementReady.push(loadShopModels().then(async () => {
      if (this.disposed || slot.retired || !bench.parent) return;
      const model = publicBenchModel();
      if (model) {
        bench.add(model);
        slot.modelCount++;
      } else {
        // This can also resolve while preparing Elaris across a border.
        await this.inSlot(slot, () => this.addModel(bench, 'survival.workbench-anvil', { x: 0, y: 0, z: 0 }, 0, 1.05));
      }
    }));

    // The public Storage Box in front of the Market (tutorial-plan.md Phase 4):
    // the ordinary Storage Box model; each player's contents are their own.
    const publicBox = createConstructionModel('field-cache', true);
    publicBox.name = 'town.public-storage';
    publicBox.position.set(ELARIS_PUBLIC_STORAGE_TILE.tileX + 0.5, 0, ELARIS_PUBLIC_STORAGE_TILE.tileY + 0.5);
    this.worldRoot.add(publicBox);

    // A cold purifier is removed, never dimmed: its glow is the player's cue
    // that the air here is safe. The permanent purifier never goes cold, so it
    // survives the fall and stays lit — in the ruins it is the only green light
    // left, which is exactly the reading a roaming player needs.
    for (const purifier of [PERMANENT_AIR_PURIFIER]) {
      const root = createConstructionModel('air-purifier', true);
      addPurifierFooting(root);
      root.name = `town.air-purifier.${purifier.x}.${purifier.y}`;
      root.position.set(purifier.x + 0.5, 0, purifier.y + 0.5);
      const vent = worldLight(0x7fe3b0, 2, 3, 2);
      vent.position.y = 1.2;
      root.add(vent);
      this.worldRoot.add(root);
    }
  }

  /** A bright, columned shrine gives the north-west lake a distant silhouette. */
  private buildWaterTemple(): void {
    const root = new THREE.Group();
    root.name = 'landmark.elaris-water-temple';
    // Once the nearest bank is in the distance fog, skip the whole shore.
    const banks = new THREE.LOD();
    banks.addLevel(templeShore(), 0);
    banks.addLevel(new THREE.Group(), FIRST_PERSON_FOG_FAR + ELARIS_WATER_TEMPLE.lakeRadiusX, .04);
    root.add(banks);
    root.userData.performanceBatch = true;
    root.position.set(ELARIS_WATER_TEMPLE.tileX + 0.5, 0, ELARIS_WATER_TEMPLE.tileY + 0.5);

    buildLakeShrine(root);
    this.worldRoot.add(root);
  }

  private *buildTownBuildingSteps(building: TownBuildingDefinition, ruined = false, rising = false): Generator<void, void> {
    if (building.id === 'arena') {
      // The kit-built arena stays a ruin under scaffolding until complete; the modelled one rises like the shops.
      if (hasShopModel(building)) yield* this.buildModelledArena(building, ruined, rising);
      else yield* this.buildArena(building, ruined || rising);
      return;
    }
    const group = new THREE.Group();
    group.name = `town.${building.id}`;
    group.position.set(building.footprint.tileX + building.footprint.tilesWide / 2, 0,
      building.footprint.tileY + building.footprint.tilesHigh / 2);
    this.worldRoot.add(group);
    const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), TOWN_CUT_OPEN);
    const revision = this.worldRevision;
    // The assembly resolves later; its occluder belongs to the slot built now.
    const slot = this.world;
    if (!ruined && !rising) this.hangTownDoor(group, building, cut);
    const labelHeight = building.id === 'church' ? 11 : building.civicId === 'magic-shop' ? 11.6 : building.id === 'magic-shop' ? 8.7 : building.civicId === 'tavern' ? 7.8
      : building.civicId === 'weaponsmith' ? 8.1 : building.civicId === 'armoury' ? 8.9
      : building.civicId === 'verdant-stockyards' ? 8.4 : building.civicId === 'verdant-feed-barn' ? 7.1
      : building.id === 'farm' && !building.district ? 6.8 : 5.5;
    if (rising && building.civicId) {
      const height = building.district === 'verdant' ? VERDANT_HALL_RISE_HEIGHT : labelHeight - .4;
      cut.constant = civicRiseHeight(height, civicStagesDone(this.state, building.civicId));
      this.civicRises.push({ id: building.civicId, cut, height });
    }
    const assembly = this.entrance && building.id === 'weaponsmith'
      ? this.entrance.buildForge(group, building, ruined, isTownBuildingMended(this.state, building))
      : buildStyledSettlement(this.worldArt!, group, building, ruined, isTownBuildingMended(this.state, building));
    slot.settlementReady.push(assembly.then((materials) => {
      if (slot.retired || revision !== this.worldRevision || !group.parent) return;
      finishTownShell(group);
      this.registerOccluder(group, building.footprint.tilesWide * .43, materials, .24, 'world', slot);
      for (const material of materials) material.clippingPlanes = [cut];
    }));
    const label = this.createWorldLabel(townBuildingStatusLabel(this.state, building));
    label.position.set(0, labelHeight, 0);
    group.add(label);
    yield;
    // A building site has no room to walk into until its last stage is laid.
    if (!rising) yield* this.addTownRoom(building, ruined, group, cut, label);
    this.addRestorationScaffolding(group, building);
    // A site under construction has no shop sign or street props yet.
    if (!rising) addElarisEntranceArt(group, building, ruined, this.worldArt!);
  }

  private addRestorationScaffolding(group: THREE.Group, building: TownBuildingDefinition): void {
    // Scaffolding stands while the town is building this (the civic build). A
    // locked district's outlines wait without it.
    if (building.civicId && civicPhase(this.state, building.civicId) === 'r'
      && (!building.district || isDistrictOpen(this.state, building.district))) {
      const timber = new THREE.MeshStandardMaterial({ color: 0xb18a54, roughness: .94 });
      for (const x of [-2.9, 2.9]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(.18, 3.6, .18), timber);
        post.position.set(x, 1.8, 2.25); post.castShadow = true; group.add(post);
      }
      const brace = new THREE.Mesh(new THREE.BoxGeometry(6, .2, .22), timber);
      brace.position.set(0, 3.5, 2.25); brace.castShadow = true; group.add(brace);
      group.userData.restorationStage = 'hearth';
    }
  }

  /** Furnish a walk-in building's room in the world, inside its own walls. */
  private *addTownRoom(building: TownBuildingDefinition, ruined: boolean, shell: THREE.Group,
    cut: THREE.Plane, label: THREE.Sprite): Generator<void, void> {
    // The interior streams in when the player comes near (streamTownRooms).
    const room = new TownRoom(this.models, building, ruined, true, npcTownInterior(this.state, building));
    this.worldRoot.add(room.root);
    this.townRooms.push({ room, shell, cut, label, built: false, ready: false });
    yield;
  }

  /**
   * Build the interior of the nearest unbuilt room within ROOM_STREAM_TILES,
   * a few props per frame, then compile it before it may show. Most
   * interiors are never visited; building them all cost Elaris 16 MB of
   * geometry and ~40% of its build.
   */
  private streamTownRooms(deadline: number): void {
    const tileX = this.liveState.player.x / TILE_SIZE, tileY = this.liveState.player.y / TILE_SIZE;
    let nearest: TownRoomEntry | null = null, nearestDistance = ROOM_STREAM_TILES;
    for (const entry of this.townRooms) {
      if (entry.built) continue;
      const centre = entry.room.centre;
      const distance = Math.hypot(centre.x - tileX, centre.z - tileY);
      if (distance <= nearestDistance) { nearest = entry; nearestDistance = distance; }
    }
    if (!nearest) return;
    const entry = nearest;
    do {
      if (entry.room.construction.next().done) { entry.built = true; void this.prepareTownRoom(entry); return; }
    } while (performance.now() < deadline);
  }

  private async prepareTownRoom(entry: TownRoomEntry): Promise<void> {
    const revision = this.worldRevision;
    this.terrainRelief.dress(entry.room.root);
    entry.room.root.traverse((child) => {
      if (!(child instanceof THREE.Mesh || child instanceof THREE.Sprite || child instanceof THREE.Points)) return;
      for (const material of Array.isArray(child.material) ? child.material : [child.material])
        for (const texture of Object.values(material)) if (texture instanceof THREE.Texture) this.renderer.initTexture(texture);
    });
    const slot = this.world;
    slot.pendingCompiles++;
    try {
      if (this.performanceMode) await this.finish.performanceScene.prepare(this.renderer, this.scene, this.camera, entry.room.root);
      else await this.finish.compileAsync(entry.room.root, this.camera, this.scene);
    } finally { this.releaseCompile(slot); }
    if (revision === this.worldRevision) entry.ready = true;
  }

  /** Hang the doorway's leaf on a hinge that swings it inward as the player nears. */
  private hangTownDoor(group: THREE.Group, building: TownBuildingDefinition, cut: THREE.Plane): void {
    const door = settlementDoor(building);
    const mount = new THREE.Group();
    mount.position.set(door.hingeX, 0.01, door.hingeZ);
    mount.rotation.y = door.rotation;
    const pivot = new THREE.Group();
    pivot.name = `town-door:${building.id}`;
    mount.add(pivot);
    group.add(mount);
    const id = `town-door:${building.areaKey}:${building.id}`;
    // Models arrive centred, so the leaf sits half its width along from the hinge.
    void this.worldArt?.add(pivot, { key: door.key, x: door.width / 2, y: 0, z: 0, height: door.height, width: door.width }).then((model) => {
      if (!model) return;
      model.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        child.castShadow = true;
        for (const material of Array.isArray(child.material) ? child.material : [child.material]) material.clippingPlanes = [cut];
      });
    });
    const cx = group.position.x + door.centreX;
    const cz = group.position.z + door.centreZ;
    if (building.areaKey === '0,0' && building.id === 'weaponsmith' && this.liveState.currentArea.key === building.areaKey) {
      // The shell is rebuilt when the fittings go in. Keep the open approach
      // visible during that swap, even if the new door mesh arrives a frame later.
      const player = worldToThree(this.liveState.player.x, this.liveState.player.y);
      const openness = doorSwingTarget(Math.hypot(player.x - cx, player.z - cz), 0, firstPersonView.active);
      this.townGateOpenness.set(id, openness);
      pivot.rotation.y = openness * TOWN_DOOR_OPEN_ANGLE;
    }
    this.townGatePivots.set(id, { pivot, cx, cz, angle: TOWN_DOOR_OPEN_ANGLE });
  }

  /**
   * The Arena from its Blender model. Open to the sky, it brings its own floor and
   * needs no door or roof. Without its file the kit-built ring stands instead.
   */
  private *buildModelledArena(building: TownBuildingDefinition, ruined: boolean, rising: boolean): Generator<void, void> {
    const slot = this.world, revision = this.worldRevision;
    const group = new THREE.Group(), cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), TOWN_CUT_OPEN);
    group.name = 'town.arena';
    group.position.set(building.footprint.tileX + building.footprint.tilesWide / 2, 0,
      building.footprint.tileY + building.footprint.tilesHigh / 2);
    this.worldRoot.add(group);
    if (rising && building.civicId) {
      cut.constant = civicRiseHeight(ARENA_HEIGHT, civicStagesDone(this.state, building.civicId));
      this.civicRises.push({ id: building.civicId, cut, height: ARENA_HEIGHT });
    }
    const label = this.createWorldLabel(townBuildingStatusLabel(this.state, building));
    label.position.set(0, ARENA_HEIGHT + .4, 0);
    group.add(label);
    let signed = rising; // a site under construction has no sign yet
    const sign = (): void => { if (!signed) { signed = true; addElarisEntranceArt(group, building, ruined, slot.worldArt!); } };
    const mended = isTownBuildingMended(this.state, building);
    slot.settlementReady.push(loadShopModels(building.areaKey).then(() => {
      if (slot.retired || revision !== this.worldRevision || !group.parent) return;
      const shop = shopModel(shopModelId(building), ruined ? 'ruined' : mended ? 'rebuilt' : 'whole');
      if (shop) {
        shop.root.rotation.y = elarisEntranceFrame(building).rotation;
        group.add(shop.root);
        shop.material.clippingPlanes = [cut];
        this.registerOccluder(group, building.footprint.tilesWide * .43, [shop.material], .24, 'world', slot);
      } else this.addKitArena(group, building, ruined || rising);
      sign();
      group.userData.quaterniusReady = true;
    }));
    group.userData.visualStyle = 'quaternius';
    yield;
    // The sign hangs on the gate, so it waits to know there is one.
    if (isShopModelReady(building)) sign();
    if (!rising) yield* this.addTownRoom(building, ruined, group, cut, label);
    this.addRestorationScaffolding(group, building);
  }

  /**
   * The open-air arena: a sand oval fenced by posts and rails, with a gap at
   * its gate. The fence stands on the same ellipse the simulation collides with.
   */
  private *buildArena(building: TownBuildingDefinition, ruined = false): Generator<void, void> {
    const { footprint } = building, shell = townBuildingShell(building);
    const group = new THREE.Group();
    group.position.set(footprint.tileX + footprint.tilesWide / 2, 0, footprint.tileY + footprint.tilesHigh / 2);
    group.name = 'town.arena';
    group.userData.visualStyle = 'quaternius';
    this.worldRoot.add(group);
    this.addKitArena(group, building, ruined);
    this.addRestorationScaffolding(group, building);
    const label = this.createWorldLabel(townBuildingStatusLabel(this.state, building));
    label.position.set(0, 3.2, (shell.top - shell.bottom) / 2);
    group.add(label);
    yield;
    yield* this.addTownRoom(building, ruined, group, new THREE.Plane(new THREE.Vector3(0, -1, 0), TOWN_CUT_OPEN), label);
    addElarisEntranceArt(group, building, ruined, this.worldArt!);
  }

  private addKitArena(town: THREE.Group, building: TownBuildingDefinition, ruined: boolean): void {
    const { footprint, interiorTheme } = building;
    const shell = townBuildingShell(building);
    // Joined to the world first: borrowed surfaces are only given to scenery that is in it.
    const group = new THREE.Group();
    town.add(group);
    const radiusX = (shell.right - shell.left) / 2;
    const radiusZ = (shell.bottom - shell.top) / 2;
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.16, 40),
      new THREE.MeshStandardMaterial({ color: 0x9a7655, roughness: 1 }));
    floor.scale.set(radiusX - 0.1, 1, radiusZ - 0.1);
    floor.receiveShadow = true;
    group.add(floor);
    const floorUv = floor.geometry.getAttribute('uv');
    for (let i = 0; i < floorUv.count; i++) floorUv.setXY(i, floorUv.getX(i) * 4, floorUv.getY(i) * 3);
    void this.worldArt?.surface(floor, 'entrance.paving', .15);
    const railMaterial = new THREE.MeshStandardMaterial({ color: interiorTheme.exteriorRoof, roughness: 0.9 });
    const gateAlong = shell.door.along - footprint.tilesWide / 2;
    // Parametric angle of the gate on the fence ellipse, in [0, 2π).
    const gateAngle = (Math.atan2(shell.door.side === 'north' ? -1 : 1, gateAlong / radiusX) + Math.PI * 2) % (Math.PI * 2);
    const gateHalf = 0.95 / Math.max(radiusX, radiusZ);
    const posts = 28;
    const point = (angle: number) => new THREE.Vector3(Math.cos(angle) * radiusX, 0, Math.sin(angle) * radiusZ);
    const inGate = (angle: number) => Math.abs(Math.atan2(Math.sin(angle - gateAngle), Math.cos(angle - gateAngle))) < gateHalf;
    const fenceAngles: number[] = [];
    for (let i = 0; i < posts; i += 1) {
      const angle = (i / posts) * Math.PI * 2;
      if (!inGate(angle)) fenceAngles.push(angle);
    }
    fenceAngles.push(gateAngle - gateHalf, gateAngle + gateHalf);
    fenceAngles.sort((left, right) => left - right);
    // Posts and rails share one material, so they merge into a single mesh:
    // ~80 separate boxes cost two draw calls each (colour and shadow).
    const fenceParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < fenceAngles.length; i += 1) {
      const angle = fenceAngles[i]!;
      const at = point(angle);
      const gatePost = Math.abs(Math.abs(angle - gateAngle) - gateHalf) < 1e-6;
      const postHeight = gatePost ? 2.3 : ruined ? (i % 4 === 0 ? .48 : 1.25) : 1.35;
      fenceParts.push(new THREE.BoxGeometry(gatePost ? .34 : .26, postHeight, gatePost ? .34 : .26)
        .rotateZ(ruined && !gatePost ? .16 * Math.sin(i * 2) : 0)
        .translate(at.x, postHeight / 2, at.z));
      const nextAngle = fenceAngles[(i + 1) % fenceAngles.length]! + (i + 1 === fenceAngles.length ? Math.PI * 2 : 0);
      const middle = (angle + nextAngle) / 2;
      if (inGate(middle)) continue;
      const next = point(nextAngle);
      const span = next.clone().sub(at);
      for (const y of [0.55, 1.05]) {
        if (ruined && (i % 3 === 0 || y > .6)) {
          if (y > .6 && i % 3 === 0) fenceParts.push(new THREE.BoxGeometry(span.length() * .8, .1, .09)
            .rotateY(-Math.atan2(span.z, span.x) + .35)
            .translate((at.x + next.x) * .46, .12, (at.z + next.z) * .46));
          continue;
        }
        fenceParts.push(new THREE.BoxGeometry(span.length(), 0.1, 0.09)
          .rotateY(-Math.atan2(span.z, span.x))
          .translate((at.x + next.x) / 2, y, (at.z + next.z) / 2));
      }
    }
    const fence = new THREE.Mesh(mergeGeometries(fenceParts, false)!, railMaterial);
    for (const part of fenceParts) part.dispose();
    fence.name = 'town.arena-fence';
    fence.castShadow = true;
    void this.worldArt?.surface(fence, 'entrance.deck', .2);
    group.add(fence);
    buildSettlementCraft(group,building,ruined);
    if (ruined) applyRuinAppearance(group);
  }

  /**
   * Walk-in buildings: animate the furnished rooms near the player, cut away
   * the roof of the one the player is in (overhead view only — in first person
   * the roof is the ceiling), and move the shared room light into it.
   */
  private updateTownRooms(player: { x: number; z: number }, firstPerson: boolean, focusedHotspot: string | null,
    time: number, deltaSeconds: number, reducedMotion: boolean, thirdPerson = false): TownRoomEntry | null {
    let inside: TownRoomEntry | null = null;
    for (const entry of this.townRooms) {
      const prefix = `${entry.room.building.id}:`;
      const focus = focusedHotspot?.startsWith(prefix) ? focusedHotspot.slice(prefix.length) : null;
      entry.room.update({ playerX: player.x, playerZ: player.z, focusedHotspotId: focus, timeMs: time, reducedMotion, firstPerson,
        hostileNpcIds: entry.room.interior?.npcSpawns.filter(spawn => npcIsHostile(this.state, spawn.npcId)).map(spawn => spawn.npcId) ?? [] });
      if (!entry.ready) entry.room.root.visible = false;
      const playerInside = entry.room.isPlayerInside;
      if (playerInside) inside = entry;
      // First person hides every world label; overhead, a building's own sign
      // is hidden only while the player is inside it.
      entry.label.visible = !firstPerson && !playerInside;
      // Third person's camera stands behind the player, often outside the
      // walls, so the room is cut away as it is overhead.
      const cutaway = playerInside && (!firstPerson || thirdPerson) && entry.room.shell.kind === 'room';
      const current = entry.cut.constant >= TOWN_CUT_OPEN ? 6 : entry.cut.constant;
      const target = cutaway ? TOWN_CUTAWAY_HEIGHT : 6;
      const next = reducedMotion ? target : current + (target - current) * (1 - Math.pow(0.0005, deltaSeconds));
      entry.cut.constant = !cutaway && next > 5.9 ? TOWN_CUT_OPEN : next;
    }
    const ambience = inside?.room.interior?.ambience;
    if (inside && ambience) {
      this.roomLight.position.copy(inside.room.lightAnchor());
      this.roomLight.color.setHex(ambience.keyLightColor);
    }
    const lightTarget = inside && ambience ? ambience.keyLightIntensity * 2.4 : 0;
    this.roomLight.intensity += (lightTarget - this.roomLight.intensity) * (reducedMotion ? 1 : 1 - Math.pow(0.002, deltaSeconds));
    return inside;
  }

  private cancelEntitySync(slot: WorldSlot = this.world): void {
    slot.entitySync?.return();
    slot.entitySync = null;
  }

  /**
   * Keep entity visuals in step with the state and the player's position,
   * spread over frames: walking streams nearby trees, rocks and creatures in
   * and releases far ones, within STREAM_BUDGET_MS.
   */
  private streamEntities(time: number, deadline: number, background = false): void {
    const slot = this.world;
    if (!slot.entitySync && time - slot.syncedAt > 240) {
      slot.syncedAt = time;
      slot.entitySync = this.syncEntitySteps(false, background);
    }
    const steps = slot.entitySync;
    if (!steps) return;
    do {
      if (steps.next().done) { slot.entitySync = null; return; }
    } while (performance.now() < deadline);
  }

  /**
   * Reconcile entity visuals with the state, yielding after every few new
   * visuals. `ahead` (building a neighbour's slot) leaves the scene-wide
   * resource layers and door memory alone; the swap syncs those.
   */
  private *syncEntitySteps(force: boolean, ahead: boolean): Generator<void, void> {
    const signature = this.computeEntitySignature();
    if (!force && signature === this.entitySignature) return;
    this.detectEntityEffects(force);
    const live = new Set<string>();
    // A neighbour's player is a translated copy. Read it once per slice
    // instead of allocating it again for every resource and creature.
    let player = this.state.player;
    let created = 0;
    /** True when a new visual was built; the caller may then yield. */
    const sync = (key: string, visualSignature: string, create: () => void, x?: number, y?: number): boolean => {
      // Out of stream range: not live, so an existing visual is released below.
      if (x !== undefined && y !== undefined) {
        const radius = (this.entityVisuals.has(key) ? ENTITY_STREAM_OUT_TILES : ENTITY_STREAM_IN_TILES) * TILE_SIZE;
        if ((x-player.x)**2 + (y-player.y)**2 > radius*radius) return false;
      }
      live.add(key);
      if (this.entityVisuals.get(key)?.signature === visualSignature) return false;
      this.removeEntityVisual(key);
      const index = this.entityRoot.children.length;
      create();
      const root = this.entityRoot.children[index];
      if (root) this.entityVisuals.set(key, { signature: visualSignature, root });
      if (++created < (this.performanceMode ? 2 : 6)) return false;
      created = 0;
      return true;
    };
    const doorIds = new Set(this.state.buildings
      .filter((building) => building.definitionId.includes('door') || building.definitionId.includes('gate'))
      .map((building) => building.id));
    if (!ahead) for (const id of [...this.doorOpenness.keys()]) if (!doorIds.has(id)) this.doorOpenness.delete(id);
    for (const node of this.state.resourceNodes) {
      if (sync(`resource:${node.id}`, `${node.kind}:${node.x}:${node.y}:${node.hp > 0}`, () => this.buildResourceNode(node), node.x, node.y)) {
        yield;
        player = this.state.player;
      }
    }
    for (const creature of this.state.wildCreatures) {
      if (sync(`creature:${creature.id}`, `${creature.speciesId}:${creature.level}:${creatureBodyReady(creature.speciesId)}`, () => {
      const position = worldToThree(creature.x, creature.y);
      const rig = createCreatureRig(creature.speciesId);
      const boss = dungeonBossFor(this.state.currentArea.key, creature.id);
      if (boss) dressDungeonBoss(rig.root, boss);
      rig.root.position.set(position.x, 0, position.z);
      rig.root.name = creature.id;
      rig.root.userData.speciesId = creature.speciesId;
      const idlePhase = coordinateHash(this.state.currentArea.seed, Math.floor(position.x), Math.floor(position.z)) * Math.PI * 2;
      rig.root.userData.idlePhase = idlePhase;
      rig.root.userData.baseRotation = idlePhase;
      rig.root.rotation.y = idlePhase;
      // Parented to the rig root, so the plate travels with the creature for
      // free. The offset is straight up the rotation axis, which is why a
      // turning creature does not swing its own label around.
      const plate = boss ? this.createWorldLabel(boss.name) : this.createLevelPlate(creature.level);
      if (boss) plate.name = 'dungeon.boss-name';
      plate.position.set(0, Math.max(CREATURE_PLATE_HEIGHT, Number(rig.root.userData.modelHeight ?? 0) + .22), 0);
      rig.root.add(plate);
      this.creatureRigs.set(creature.id, rig);
      this.entityRoot.add(rig.root);
      this.modelCount += 1;
      // A rig costs about as much as a handful of trees.
      created += 5;
      }, creature.x, creature.y)) {
        yield;
        player = this.state.player;
      }
    }
    for (const drop of this.state.groundDrops) {
      sync(`drop:${drop.id}`, `${drop.resource}:${drop.x}:${drop.y}:${drop.amount}`, () => {
      const position = worldToThree(drop.x, drop.y);
      const material = new THREE.MeshStandardMaterial({
        color: drop.resource.includes('iron') ? 0x8a6a58 : drop.resource === 'wood' ? 0x825535 : drop.resource === 'fiber' ? 0xc8c77b : 0x778080,
        roughness: 0.85,
      });
      const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.23), material);
      mesh.position.set(position.x, 0.24, position.z);
      mesh.castShadow = true;
      mesh.name = drop.id;
      this.entityRoot.add(mesh);
      }, drop.x, drop.y);
    }
    for (const building of this.state.buildings) {
      if (sync(`building:${building.id}`, this.buildingVisualSignature(building), () => this.buildPlacedStructure(building))) {
        yield;
        player = this.state.player;
      }
    }
    for (const container of this.state.containers) {
      sync(`container:${container.id}`, `${container.kind}:${container.x}:${container.y}:${container.opened}`, () => {
        if (isDungeonTreasure(container.kind)) {
          this.entityRoot.add(buildTreasureChest(container.id, container.x, container.y, container.opened));
        } else if (isSupplyRunCart(container.id)) {
          this.entityRoot.add(buildSupplyCart(container.id, container.x, container.y, container.opened));
        } else {
          this.buildWorldPickup(container.id, container.x, container.y, 0x987044,
            container.kind.replaceAll('-', ' '), container.opened);
        }
      }, container.x, container.y);
    }
    for (const drop of this.state.equipmentDrops) {
      if (drop.areaKey !== this.state.currentArea.key) continue;
      sync(`equipment:${drop.id}`, `${drop.item.definitionId}:${drop.x}:${drop.y}`, () => {
        const definition = equipmentDefinition(drop.item.definitionId);
        this.buildWorldPickup(drop.id, drop.x, drop.y, definition.color, definition.name);
      }, drop.x, drop.y);
    }
    for (const drop of this.state.toolDrops) {
      sync(`tool:${drop.id}`, `${drop.tool.definitionId}:${drop.x}:${drop.y}`, () => {
        this.buildWorldPickup(drop.id, drop.x, drop.y, 0xa6bbc2, 'Dropped tool');
      }, drop.x, drop.y);
    }
    for (const drop of this.state.blueprintDrops) {
      sync(`blueprint:${drop.id}`, `${drop.blueprintId}:${drop.x}:${drop.y}`, () => {
        this.buildWorldPickup(drop.id, drop.x, drop.y, 0xe1c684, 'Blueprint');
      }, drop.x, drop.y);
    }
    for (const key of this.entityVisuals.keys()) if (!live.has(key)) this.removeEntityVisual(key);
    if (!ahead) {
      this.resourceGrounding.sync(this.state.resourceNodes,this.state.currentArea.theme);
      const resources = this.contactShadows.syncResources(this.state.resourceNodes);
      if (this.woodlandSurface) syncElarisShade(this.woodlandSurface, this.state, resources);
    }
    this.entrance?.syncUnderstory();
    this.vegetation?.syncStructures();
    this.constructionArt.sync();
    this.world.plants.sync();
    // Recorded last: a sync cancelled partway leaves the old signature, so it runs again.
    this.entitySignature = signature;
  }

  private buildWorldPickup(id: string, x: number, y: number, color: number, label: string, opened = false): void {
    const group = new THREE.Group();
    group.name = id;
    group.position.set(x / TILE_SIZE, 0, y / TILE_SIZE);
    group.userData.opened = opened;
    const material = new THREE.MeshStandardMaterial({ color, roughness: .9, transparent: opened, opacity: opened ? .45 : 1 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(.65, .4, .45), material);
    body.position.y = .22;
    body.castShadow = true;
    group.add(body);
    if (!opened) {
      const plate = this.createWorldLabel(label);
      plate.position.y = 1.05;
      plate.scale.set(2.1, .525, 1);
      group.add(plate);
    }
    this.entityRoot.add(group);
  }

  private removeEntityVisual(key: string): void {
    const visual = this.entityVisuals.get(key);
    if (!visual) return;
    for (let index = this.occluders.length - 1; index >= 0; index--) {
      let ancestor: THREE.Object3D | null = this.occluders[index]!.object;
      while (ancestor && ancestor !== visual.root) ancestor = ancestor.parent;
      if (ancestor === visual.root) this.occluders.splice(index, 1);
    }
    if (key.startsWith('creature:')) { this.creatureRigs.delete(visual.root.name); this.modelCount--; }
    if (key.startsWith('resource:')) this.world.plants.remove(visual.root.name);
    if (key.startsWith('building:')) {
      this.doorPivots.delete(visual.root.name);this.constructionArt.remove(visual.root.name);
    }
    visual.root.traverse((child) => { if (child.userData.modelAssetInstance) this.modelCount--; });
    this.entityRoot.remove(visual.root);
    this.disposeObject(visual.root);
    this.entityVisuals.delete(key);
  }

  private structureWear(building:BuildingState):number {
    if(building.hp===undefined)return 0;
    const max=structureMaxHp(building,this.state.gameBalance);
    return !max || building.hp>=max ? 0 : building.hp>max*.5 ? .44 : building.hp>max*.25 ? .73 : 1;
  }

  private buildingVisualSignature(building: BuildingState): string {
    return [building.id, building.definitionId, building.tileX, building.tileY, building.rotated ? 1 : 0,
      building.boundaryEdge ?? '', building.wallLevel ?? 0, building.ceilingLevel ?? 0, furnaceBurning(building) ? 1 : 0,
      (building.housing?.bin.fiber ?? 0)>0 ? 1 : 0,
      building.garden?.readyFiber ?? 0, building.woodlot?.readyWood ?? 0,
      cropGrowthStage(building.garden?.progressTicks ?? 0, GARDEN_BED_GROW_TICKS),
      cropGrowthStage(building.woodlot?.progressTicks ?? 0, WOODLOT_GROW_TICKS),
      building.turret?.ammo ?? 0, building.level ?? 1, building.span ?? 2, this.structureWear(building)].join(':');
  }

  /**
   * A levelled facility wears its level: a brass-banded post at one corner of
   * its first tile with a lit cap, teal at level 2 and gold with a second band
   * at level 3. Level is part of the visual signature, so this rebuilds.
   */
  private addFacilityLevelTrim(root: THREE.Group, building: BuildingState): void {
    const level=building.level??1;if(level<2)return;
    const trim=new THREE.Group(),sculpt=new CraftGeometry();trim.name=`facility.level-${level}`;root.add(trim);
    sculpt.box([-.40,.45,-.40],[.06,.90,.06],CRAFT.dark);
    for(let band=0;band<level-1;band++)sculpt.ring([-.40,.40+band*.18,-.40],.055,.014,CRAFT.brass);
    sculpt.add(new THREE.OctahedronGeometry(.09),level>=3?0xd8bf7c:0x8fbca5,[-.40,.98,-.40]);
    sculpt.finish(trim,'facility.rank');
  }

  private computeEntitySignature(): string {
    const resources = this.state.resourceNodes.map((node) => `${node.id}:${node.hp}`).join(',');
    // The level joins the id: the plate is built with the rig, so a creature
    // whose level changed has to be rebuilt to say so.
    const creatures = this.state.wildCreatures
      .map((creature) => `${creature.id}:${creature.level}`)
      .join(',');
    const drops = this.state.groundDrops.map((drop) => `${drop.id}:${drop.amount}`).join(',');
    const buildings = this.state.buildings.map((building) => this.buildingVisualSignature(building)).join(',');
    const pickups = JSON.stringify([
      this.state.containers.map(({id, kind, x, y, opened}) => [id, kind, x, y, opened]),
      this.state.equipmentDrops.filter(drop => drop.areaKey === this.state.currentArea.key).map(({ id, x, y, item }) => [id, x, y, item.definitionId]),
      this.state.toolDrops.map(({id, x, y, tool}) => [id, x, y, tool.definitionId]),
      this.state.blueprintDrops.map(({id, x, y, blueprintId}) => [id, x, y, blueprintId]),
    ]);
    // Streaming: crossing an 8-tile cell changes which entities are in range.
    const player = this.state.player;
    const cell = `${Math.floor(player.x / TILE_SIZE / 8)},${Math.floor(player.y / TILE_SIZE / 8)}`;
    const creatureCells = this.state.wildCreatures
      .map((creature) => `${Math.floor(creature.x / TILE_SIZE / 8)},${Math.floor(creature.y / TILE_SIZE / 8)}`).join(',');
    return `${this.state.currentArea.key}|${cell}|${creatureCells}|${resources}|${creatures}|${drops}|${buildings}|${pickups}`;
  }

  private detectEntityEffects(seedOnly: boolean): void {
    if (!seedOnly) {
      for (const node of this.state.resourceNodes) {
        const previousHp = this.resourceHp.get(node.id);
        if (previousHp === undefined || node.hp >= previousHp) continue;
        const at = worldToThree(node.x, node.y);
        const player = worldToThree(this.state.player.x, this.state.player.y);
        if (Math.hypot(at.x - player.x, at.z - player.z) <= 12) {
          this.harvestDebris.emit(node.kind, at.x, at.z, player.x, player.z, node.hp <= 0, this.performanceMode);
        }
      }
      const currentDropIds = new Set(this.state.groundDrops.map((drop) => drop.id));
      for (const [id, position] of this.previousDrops) {
        if (currentDropIds.has(id)) continue;
        const player = worldToThree(this.state.player.x, this.state.player.y);
        const old = worldToThree(position.x, position.y);
        if (Math.hypot(player.x - old.x, player.z - old.z) <= 3) this.spawnPickupEffect(old.x, old.z);
      }
    }
    this.resourceHp.clear();
    for (const node of this.state.resourceNodes) this.resourceHp.set(node.id, node.hp);
    this.previousDrops.clear();
    for (const drop of this.state.groundDrops) this.previousDrops.set(drop.id, { x: drop.x, y: drop.y });
  }

  private buildResourceNode(node: ResourceNodeState): void {
    const position = worldToThree(node.x, node.y);
    const root = new THREE.Group();
    root.position.set(position.x, 0, position.z);
    root.name = node.id;
    root.userData.resourceId = node.id;
    root.userData.resourceKind = node.kind;
    this.entityRoot.add(root);

    if (node.kind === 'plant' || node.kind === 'berry-bush') {
      this.world.plants.add(node.id, node.hp > 0 ? node.kind : 'cut', { x: position.x, z: position.z, turn: node.y * 0.01 });
      return;
    }
    if (node.hp <= 0) {
      if (node.kind === 'tree') this.addModel(root, 'nature.stump', { x: 0, y: TREE_BASE_Y, z: 0 }, 0, 0.62);
      else this.addDepletedMarker(root, node.kind);
      return;
    }
    switch (node.kind) {
      case 'tree': {
        const variant = coordinateHash(this.state.currentArea.seed, Math.floor(position.x), Math.floor(position.z));
        const entranceVariant = variant < 0 ? variant + 1 : variant;
        if (this.state.currentArea.key === '0,0' && position.x >= 38 && position.x <= 57 && position.z >= 65 && position.z <= 104) {
          const tree = createGroveTree(entranceVariant);
          tree.position.y = TREE_BASE_Y; tree.userData.modelAssetInstance = true;
          root.add(tree); this.modelCount++;
          this.regionalTrees.addDistantVersion(tree, this.state.currentArea.theme);
          addGroundedTreeWind(tree);
          const materials: THREE.Material[] = [];
          tree.traverse(child => { if (child instanceof THREE.Mesh) materials.push(child.material as THREE.Material); });
          this.registerOccluder(tree, 1.75, materials, .2, 'entity');
          break;
        }
        this.addRegionalTree(root,{x:0,y:TREE_BASE_Y,z:0},entranceVariant);
        break;
      }
      case 'stone':
        this.addModel(root, 'entrance.rock', { x: 0, y: ROCK_BASE_Y, z: 0 }, node.x * 0.01, 1.15);
        break;
      case 'metal':
        this.addModel(root, 'entrance.rock', { x: 0, y: ROCK_BASE_Y, z: 0 }, node.x * 0.01, 1.2, 0xc17a49);
        this.addOreCrystals(root);
        break;
    }
  }

  private addDepletedMarker(root: THREE.Group, kind: ResourceNodeState['kind']): void {
    const color = kind === 'metal' ? 0x6f554a : 0x68706e;
    const marker = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25), new THREE.MeshStandardMaterial({ color, roughness: 1 }));
    marker.scale.y = 0.35;
    marker.position.y = 0.08;
    marker.castShadow = true;
    root.add(marker);
  }

  private addRegionalTree(root:THREE.Group,position:{x:number;y:number;z:number},variation:number,scale=1):void {
    const tree=this.regionalTrees.create(this.state.currentArea.theme,variation);
    tree.position.set(position.x,position.y,position.z);tree.scale.multiplyScalar(scale);
    tree.userData.modelAssetInstance=true;root.add(tree);this.modelCount++;
    addGroundedTreeWind(tree);
    const materials:THREE.Material[]=[];
    tree.traverse(child=>{if(child instanceof THREE.Mesh)materials.push(child.material as THREE.Material);});
    this.registerOccluder(tree,1.75*scale,materials,.2,'entity');
  }

  private addOreCrystals(root: THREE.Group): void {
    this.sculptedCopy(root, 'ore', parent => {
    const sculpt=new Sculpt('compact');
    for (const [x, z, height] of [[-0.28, 0.12, 0.55], [0.08, -0.12, 0.7], [0.3, 0.17, 0.45]] as const) {
      sculpt.add(new THREE.ConeGeometry(.14,height,5),(_p,uv)=>uv.x<.35?0xe2ba78:0xaa7444,[x,.54,z]);
    }
    return sculpt.finish(parent,'ore.amber-veins',.4,0x4a1b0c);
    });
  }

  /**
   * A Woodlot Planter is a tilled 2×2 plot with one tree growing in it. Newly
   * planted it is a bare trunk; at maturity the tree is the exact size of a
   * wild `tree` resource node (same model, same natural scale), so a grown
   * planter and a choppable tree read as the same object. Cut wood waiting to
   * be collected stacks beside the trunk.
   */
  private addWoodlotPlanter(root: THREE.Group, building: BuildingState): void {
    const growth = woodlotGrowth(building);
    if (growth <= 0) {
      // The planted trunk: a bare stump waiting to shoot.
      this.addModel(root, 'nature.stump', { x: 0.5, y: 0.14, z: 0.5 }, 0, 0.62);
    } else {
      // Scale to the wild tree's own size (targetHeight undefined) at maturity.
      const scale = 0.34 + 0.66 * growth;
      this.addRegionalTree(root,{x:.5,y:.14,z:.5},.45,scale);
    }
    if ((building.woodlot?.readyWood ?? 0) > 0) {
      this.addModel(root, 'nature.log-stack', { x: 1.28, y: 0.14, z: 0.5 }, Math.PI / 2, 0.4);
    }
  }

  /**
   * The Garden Bed grows the same plant a wild `plant` node is: `nature.grass`
   * at its 0.58 height, scaled in from seedlings so a ripe bed matches the
   * fiber tufts it replaces.
   */
  private addGardenBedCrop(root: THREE.Group, building: BuildingState): void {
    const growth = gardenGrowth(building);
    const ready = (building.garden?.readyFiber ?? 0) > 0;
    const scale = ready ? 1 : 0.32 + 0.68 * growth;
    if (!ready && growth <= 0) return; // Freshly tilled soil: nothing sprouted yet.
    for (const x of [-0.16, 0.5, 1.16]) {
      this.addModel(root, 'entrance.grass', { x, y: 0.23, z: 0 }, x * 1.7, 0.58 * scale);
    }
  }

  private buildPlacedStructure(building: BuildingState): void {
    const root=new THREE.Group();placeConstruction(root,building);root.name=building.id;
    root.userData.visualStyle='woodland-crafted';root.userData.craftedConstruction=true;
    this.entityRoot.add(root);
    const wear=this.structureWear(building);
    if(this.constructionArt.attachStatic(root,building,wear))return;
    this.addFacilityLevelTrim(root,building);
    const definition=buildableById(building.definitionId);
    if(definition.boundaryClass==='door')this.addPlacedDoor(root,building);
    else if(definition.boundaryClass==='gate')this.addPlacedGate(root,building);
    else {
      root.add(this.constructionArt.create(building));
      // Production stages remain separate from immutable crafted foundations.
      if(building.definitionId==='garden-bed')this.addGardenBedCrop(root,building);
      if(building.definitionId==='woodlot-planter')this.addWoodlotPlanter(root,building);
    }
    this.constructionArt.finish(root,building,wear);
  }

  /**
   * A player-built door: a dark timber frame (jambs + lintel) with a saturated
   * leaf hinged on the left jamb. The leaf sits on its own pivot so
   * updateDoorSwings can rotate it open/closed as the player passes through.
   */
  private addPlacedDoor(root: THREE.Group, building: BuildingState): void {
    const frame=new CraftGeometry(),W=.95,H=DOOR_HEIGHT,jamb=.12;
    for(const side of [-1,1])frame.box([side*(W/2-jamb/2),H/2,0],[jamb,H,.16],CRAFT.dark);
    frame.box([0,H-.08,0],[W,.16,.16],CRAFT.wood);
    for(const side of [-1,1]){
      for(const y of [.14,H-.21])frame.box([side*.414,y,0],[.13,.135,.19],CRAFT.iron);
      frame.box([side*.413,.061,0],[.145,.12,.192],CRAFT.stone);
    }
    for(const y of [1.572,1.807])frame.box([.413,y,.146],[.14,.034,.17],CRAFT.iron);
    frame.finish(root,'door.frame');
    const lantern=new THREE.Mesh(new THREE.BoxGeometry(.081,.208,.087),
      new THREE.MeshBasicMaterial({color:0xffc568}));
    lantern.position.set(.413,1.69,.155);root.add(lantern);
    const pivot=new THREE.Group();pivot.position.x=-(W/2-jamb);root.add(pivot);
    pivot.add(createConstructionLeaf(buildableById(building.definitionId).material??'wood',false));
    pivot.rotation.y=(this.doorOpenness.get(building.id)??0)*DOOR_OPEN_ANGLE;
    this.doorPivots.set(building.id,{pivot,cx:root.position.x,cz:root.position.z});
  }

  /** Two one-tile leaves meet in the middle and swing apart on outer hinges. */
  private addDoubleGate(root: THREE.Group, span: number, openness: number): { pivot: THREE.Group; oppositePivot: THREE.Group } {
    const pivot = new THREE.Group();
    const oppositePivot = new THREE.Group();
    pivot.name = 'gate.hinge-left';
    oppositePivot.name = 'gate.hinge-right';
    pivot.position.x = -span / 2;
    oppositePivot.position.x = span / 2;
    root.add(pivot, oppositePivot);
    if (gateStudy() && root.position.x === ELARIS_WEST_ENTRANCE.x
        && root.position.z === (ELARIS_WEST_ENTRANCE.top + ELARIS_WEST_ENTRANCE.bottom) / 2) {
      buildOakLeaf(pivot, span / 2, 1);
      buildOakLeaf(oppositePivot, span / 2, -1);
    } else {
      const scale = { x: span / 2, y: 1, z: 1 };
      void this.addModel(pivot, 'town.fence-gate', { x: span / 4, y: 0, z: 0 }, 0, 0.92, undefined, scale);
      void this.addModel(oppositePivot, 'town.fence-gate', { x: -span / 4, y: 0, z: 0 }, Math.PI, 0.92, undefined, scale);
    }
    pivot.rotation.y = openness * DOOR_OPEN_ANGLE;
    oppositePivot.rotation.y = -openness * DOOR_OPEN_ANGLE;
    return { pivot, oppositePivot };
  }

  private addPlacedGate(root: THREE.Group, building: BuildingState): void {
    const pivot=new THREE.Group(),oppositePivot=new THREE.Group();
    pivot.name='gate.hinge-left';oppositePivot.name='gate.hinge-right';
    pivot.position.x=-1;oppositePivot.position.x=1;root.add(pivot,oppositePivot);
    const tier=buildableById(building.definitionId).material??'wood';
    pivot.add(createConstructionLeaf(tier,true));
    const right=createConstructionLeaf(tier,true);right.rotation.y=Math.PI;oppositePivot.add(right);
    const openness=this.doorOpenness.get(building.id)??0;
    pivot.rotation.y=openness*DOOR_OPEN_ANGLE;oppositePivot.rotation.y=-openness*DOOR_OPEN_ANGLE;
    this.doorPivots.set(building.id,{pivot,oppositePivot,cx:root.position.x,cz:root.position.z});
  }

  /**
   * Swing placed doors open as the player nears their opening and shut as they
   * leave, easing openness by real time. Reduced motion snaps to the target.
   */
  private updateDoorSwings(playerX: number, playerZ: number, deltaSeconds: number, reducedMotion: boolean): void {
    const step = deltaSeconds / doorSwingSeconds(this.firstPersonFrame);
    const update = (
      pivots: ReadonlyMap<string, { pivot: THREE.Object3D; oppositePivot?: THREE.Object3D; cx: number; cz: number; angle?: number }>,
      openness: Map<string, number>,
    ): void => {
      for (const [id, opening] of pivots) {
        const current = openness.get(id) ?? 0;
        const target = doorSwingTarget(Math.hypot(playerX - opening.cx, playerZ - opening.cz), current, this.firstPersonFrame);
        const next = reducedMotion
          ? target
          : target > current ? Math.min(target, current + step) : Math.max(target, current - step);
        openness.set(id, next);
        const angle = opening.angle ?? DOOR_OPEN_ANGLE;
        opening.pivot.rotation.y = next * angle;
        if (opening.oppositePivot) opening.oppositePivot.rotation.y = -next * angle;
      }
    };
    update(this.doorPivots, this.doorOpenness);
    update(this.townGatePivots, this.townGateOpenness);
  }

  private buildPlayer(): void {
    this.playerRig = createPlayerRig();
    this.actorRoot.add(this.playerRig.root);
    const hull = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 14, 8),
      new THREE.MeshStandardMaterial({ color: 0x8b5d38, roughness: 0.88 }),
    );
    hull.scale.set(0.72, 0.22, 1.45);
    hull.position.y = 0.02;
    hull.castShadow = true;
    hull.receiveShadow = true;
    this.boatHull.add(hull);
    for (const [kind, key] of [
      ['axe', 'survival.axe-upgraded'],
      ['pickaxe', 'survival.pickaxe-upgraded'],
    ] as const) {
      void this.addModel(this.playerRig.joints.toolHand, key, { x: 0, y: -0.02, z: 0 }, 0, 0.78).then((model) => {
        if (model.parent !== this.playerRig.joints.toolHand) return;
        model.rotation.z = Math.PI;
        model.rotation.y = kind === 'axe' ? -0.12 : 0.08;
        this.playerRig.replaceGatherTool(kind, model);
      });
    }
  }

  private syncMount(speciesId: SpeciesId | null): void {
    if (speciesId === this.mountSpecies) return;
    this.mountSpecies = speciesId;
    this.clearGroup(this.mountRoot);
    this.mountRig = null;
    if (!speciesId) return;
    const rig = createCreatureRig(speciesId);
    const saddle=createSaddle(speciesId);rig.root.add(saddle);rig.root.updateMatrixWorld(true);
    rig.joints.body?.attach(saddle);
    this.mountRoot.add(rig.root);
    this.mountRig = rig;
  }

  private createPlayerRing(): THREE.Mesh {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.43, 0.55, 28),
      new THREE.MeshBasicMaterial({ color: 0xf5ecd6, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.015;
    return ring;
  }

  private createWorldLabel(text: string): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 96;
    const context = canvas.getContext('2d');
    if (context) {
      context.fillStyle = 'rgba(11, 18, 14, .78)';
      context.beginPath();
      context.roundRect(8, 12, 368, 72, 16);
      context.fill();
      context.strokeStyle = '#c6af79';
      context.lineWidth = 3;
      context.stroke();
      context.fillStyle = '#f5ecd6';
      context.font = '400 36px Georgia, serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(text, 192, 49);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(4.6, 1.15, 1);
    sprite.userData.worldLabel = true;
    sprite.visible = !this.firstPersonFrame;
    sprite.renderOrder = 12;
    return sprite;
  }

  /**
   * The "Lv N" plate that rides above a creature or raider.
   *
   * A deliberately smaller sibling of `createWorldLabel`: a building nameplate
   * is read from across the clearing, while this one has to sit over a body
   * without swallowing it. Same colours, so the two read as one system.
   */
  private createLevelPlate(level: number): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    if (context) {
      context.fillStyle = 'rgba(11, 18, 14, .78)';
      context.beginPath();
      context.roundRect(6, 12, 116, 40, 12);
      context.fill();
      context.strokeStyle = '#6f8a61';
      context.lineWidth = 4;
      context.stroke();
      context.fillStyle = '#f5ecd6';
      context.font = '800 26px Trebuchet MS, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(`Lv ${level}`, 64, 33);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(material);
    sprite.name = 'level-plate';
    sprite.userData.level = level;
    sprite.scale.set(1.4, 0.7, 1);
    sprite.userData.worldLabel = true;
    sprite.visible = !this.firstPersonFrame;
    // Above the health readout's render order, so a plate is never hidden by
    // the bar that appears once a fight has already started.
    sprite.renderOrder = 13;
    return sprite;
  }

  private createFocusRing(): THREE.Mesh {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.75, 28),
      new THREE.MeshBasicMaterial({ color: 0xffd66b, transparent: true, opacity: 0.78, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.035;
    ring.visible = false;
    return ring;
  }

  private updateFocusRing(elapsedSeconds: number, target: InteractionTargetPresentation | null): void {
    if (target) {
      const position = worldToThree(target.x, target.y);
      const material = this.focusRing.material as THREE.MeshBasicMaterial;
      material.color.setHex(target.kind === 'resource' ? 0xffd66b
        : target.kind === 'drop' ? 0x7ce7d5
          : target.kind === 'creature' ? 0xe9a1ff : 0x90d7ff);
      this.focusRing.visible = true;
      this.focusRing.position.set(position.x, 0.04, position.z);
      const pulse = 0.95 + Math.sin(elapsedSeconds * 4) * 0.08;
      const size = target.kind === 'facility' || target.kind === 'garden' || target.kind === 'woodlot' ? 1.2 : 1;
      this.focusRing.scale.setScalar(pulse * size);
      return;
    }
    let nearest: ResourceNodeState | null = null;
    let nearestDistance = 2.3;
    for (const node of this.state.resourceNodes) {
      if (node.hp <= 0) continue;
      const dx = (node.x - this.state.player.x) / TILE_SIZE;
      const dz = (node.y - this.state.player.y) / TILE_SIZE;
      const distance = Math.hypot(dx, dz);
      if (distance < nearestDistance) {
        nearest = node;
        nearestDistance = distance;
      }
    }
    if (!nearest) {
      this.focusRing.visible = false;
      return;
    }
    const position = worldToThree(nearest.x, nearest.y);
    this.focusRing.visible = true;
    this.focusRing.position.set(position.x, 0.04, position.z);
    const pulse = 0.95 + Math.sin(elapsedSeconds * 4) * 0.08;
    this.focusRing.scale.setScalar(pulse);
  }

  private updatePlacementGhost(placement: BuildPlacementPresentation | null): void {
    const signature = placement
      ? `${placement.definitionId}|${placement.tileX}|${placement.tileY}|${placement.wallLevel ?? 0}|${placement.ceilingLevel ?? 0}|${placement.tilesWide}|${placement.tilesHigh}|${placement.rotated ? 1 : 0}|${placement.boundaryEdge ?? ''}|${isStairs(placement.definitionId) ? stairFacingFromPlayer(this.state.player.x, this.state.player.y, placement.tileX, placement.tileY, placement.rotated === true) : ''}|${isStairs(placement.definitionId) ? newStairLevel(this.state, placement.tileX, placement.tileY, placement.rotated === true) ?? 0 : ''}|${placement.valid ? 1 : 0}|${placement.message}|${placement.blockedCells.map((cell) => `${cell.tileX},${cell.tileY}:${cell.reason}`).join(';')}`
      : '';
    if (signature === this.placementSignature) return;
    this.placementSignature = signature;
    this.clearGroup(this.placementRoot);
    if (placement) this.addGhostSilhouette(this.placementRoot, placement);
  }

  private updateBatchAndShelter(placements: readonly BuildPlacementPresentation[], guide: { tileX: number; tileY: number } | null): void {
    const signature = JSON.stringify(placements);
    if (signature !== this.batchSignature) {
      this.batchSignature = signature;
      this.clearGroup(this.batchRoot);
      for (const placement of placements) this.addGhostSilhouette(this.batchRoot, placement);
    }
    const guideSignature = JSON.stringify(guide);
    if (guideSignature !== this.shelterGuideSignature) {
      this.shelterGuideSignature = guideSignature;
      this.clearGroup(this.shelterGuideRoot);
      if (guide) {
        const points: THREE.Vector3[] = [];
        for (let x = 0; x <= 4; x++) points.push(new THREE.Vector3(guide.tileX + x, .065, guide.tileY), new THREE.Vector3(guide.tileX + x, .065, guide.tileY + 2));
        for (let y = 0; y <= 2; y++) points.push(new THREE.Vector3(guide.tileX, .065, guide.tileY + y), new THREE.Vector3(guide.tileX + 4, .065, guide.tileY + y));
        this.shelterGuideRoot.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0xffdb83, transparent: true, opacity: .9, depthTest: false })));
      }
    }
  }

  /** Red silhouette over the building the delete prompt targets — same read as a blocked ghost. */
  private updateSelectionHighlight(selection: BuildPlacementPresentation | null): void {
    const signature = selection
      ? `${selection.definitionId}|${selection.tileX}|${selection.tileY}|${selection.wallLevel ?? 0}|${selection.ceilingLevel ?? 0}|${selection.tilesWide}|${selection.tilesHigh}|${selection.rotated ? 1 : 0}|${selection.boundaryEdge ?? ''}|${selection.valid ? 1 : 0}`
      : '';
    if (signature === this.selectionSignature) return;
    this.selectionSignature = signature;
    this.clearGroup(this.selectionRoot);
    if (selection) this.addGhostSilhouette(this.selectionRoot, selection);
  }

  private updateJourneyWaypoint(waypoint: { tileX: number; tileY: number; label: string } | null): void {
    const signature = JSON.stringify(waypoint);
    if (signature === this.journeySignature) return;
    this.journeySignature = signature; this.clearGroup(this.journeyRoot);
    if (!waypoint) return;
    const x = waypoint.tileX + .5; const z = waypoint.tileY + .5;
    const material = new THREE.MeshBasicMaterial({ color: 0x8de4ed, transparent: true, opacity: .75, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.45, .06, 6, 24), material); ring.rotation.x = -Math.PI / 2; ring.position.set(x, .12, z);
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(.22), material); beacon.position.set(x, 2.2, z);
    const label = this.createWorldLabel(waypoint.label); label.position.set(x, 2.8, z);
    this.journeyRoot.add(ring, beacon, label);
  }

  private addGhostSilhouette(parent: THREE.Group, placement: BuildPlacementPresentation): void {
    const color = placement.valid ? 0x65e69a : 0xff6f72;
    const material = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      roughness: 0.72,
    });
    const footprintMaterial = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false,
    });
    const root = new THREE.Group();
    parent.add(root);

    if (placement.layer === 'boundary') {
      const edge = placement.boundaryEdge ?? 'north';
      const horizontal = edge === 'north' || edge === 'south';
      const length = horizontal ? placement.tilesWide : placement.tilesHigh;
      const x = placement.tileX + (horizontal ? length / 2 : edge === 'east' ? 1 : 0);
      const z = placement.tileY + (horizontal ? edge === 'south' ? 1 : 0 : length / 2);
      root.position.set(x, (placement.wallLevel ?? 0) * WALL_BLOCK_HEIGHT, z);
      const boundary = new THREE.Mesh(
        new THREE.BoxGeometry(horizontal ? length * 0.98 : 0.16, placement.definitionId.includes('fence') || placement.definitionId.includes('gate') ? 0.75 : placement.definitionId.includes('door') ? DOOR_HEIGHT : WALL_BLOCK_HEIGHT, horizontal ? 0.16 : length * 0.98),
        material,
      );
      boundary.position.y = boundary.geometry.parameters.height / 2;
      root.add(boundary);
    } else {
      root.position.set(
        placement.tileX + placement.tilesWide / 2,
        placement.layer === 'ceiling' ? (placement.ceilingLevel ?? 1) * WALL_BLOCK_HEIGHT : 0,
        placement.tileY + placement.tilesHigh / 2,
      );
      const footprint = new THREE.Mesh(
        new THREE.PlaneGeometry(placement.tilesWide * 0.96, placement.tilesHigh * 0.96),
        footprintMaterial,
      );
      footprint.rotation.x = -Math.PI / 2;
      footprint.position.y = 0.015;
      root.add(footprint);
      const gridPoints: THREE.Vector3[] = [];
      const halfWidth = placement.tilesWide / 2;
      const halfHeight = placement.tilesHigh / 2;
      for (let x = 0; x <= placement.tilesWide; x += 1) {
        const localX = x - halfWidth;
        gridPoints.push(new THREE.Vector3(localX, 0.035, -halfHeight), new THREE.Vector3(localX, 0.035, halfHeight));
      }
      for (let z = 0; z <= placement.tilesHigh; z += 1) {
        const localZ = z - halfHeight;
        gridPoints.push(new THREE.Vector3(-halfWidth, 0.035, localZ), new THREE.Vector3(halfWidth, 0.035, localZ));
      }
      const grid = new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(gridPoints),
        new THREE.LineBasicMaterial({ color: placement.valid ? 0xc9ffe0 : 0xffd27a, transparent: true, opacity: 0.92 }),
      );
      grid.renderOrder = 9;
      root.add(grid);
      for (const cell of placement.blockedCells) {
        const blocked = new THREE.Mesh(
          new THREE.PlaneGeometry(0.92, 0.92),
          new THREE.MeshBasicMaterial({ color: 0xff4d5f, transparent: true, opacity: 0.48, side: THREE.DoubleSide, depthWrite: false }),
        );
        blocked.rotation.x = -Math.PI / 2;
        blocked.position.set(
          cell.tileX - placement.tileX + 0.5 - halfWidth,
          0.045,
          cell.tileY - placement.tileY + 0.5 - halfHeight,
        );
        blocked.renderOrder = 10;
        root.add(blocked);
      }
      if (isStairs(placement.definitionId)) {
        // Stepped ghost so the climbing direction (away from the builder) is visible before placing.
        const facing = stairFacingFromPlayer(this.state.player.x, this.state.player.y, placement.tileX, placement.tileY, placement.rotated === true);
        const dx = facing === 'east' ? 1 : facing === 'west' ? -1 : 0, dz = facing === 'south' ? 1 : facing === 'north' ? -1 : 0;
        const depth = STAIR_LENGTH_TILES / STAIR_STEPS;
        // Roof stairs rise from the roof they sit on.
        root.position.y = (newStairLevel(this.state, placement.tileX, placement.tileY, placement.rotated === true) ?? 0) * WALL_BLOCK_HEIGHT;
        for (let i = 0; i < STAIR_STEPS; i++) {
          const h = (i + 1) * STAIR_STEP_HEIGHT / 1000, along = -STAIR_LENGTH_TILES / 2 + (i + 0.5) * depth;
          const step = new THREE.Mesh(new THREE.BoxGeometry(dx ? depth : 0.86, h, dz ? depth : 0.86), material);
          step.position.set(dx * along, h / 2, dz * along);
          root.add(step);
        }
      } else {
      const height = placement.layer === 'surface' || placement.layer === 'ceiling' ? 0.1
        : placement.definitionId === 'woodlot-planter' ? 0.75
          : placement.definitionId === 'furnace' ? 1.25 : 0.7;
      const silhouette = new THREE.Mesh(
        new THREE.BoxGeometry(placement.tilesWide * 0.86, height, placement.tilesHigh * 0.86),
        material,
      );
      silhouette.position.y = height / 2;
      root.add(silhouette);
      }
    }
    root.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = false;
        child.renderOrder = 8;
      }
    });
    // The green/red silhouette color is sufficient placement feedback; no text label.
  }

  private updateTargetStatus(target: InteractionTargetPresentation | null): void {
    if (this.hideRaiderNameplates && target?.kind === 'raider') target = null;
    const position=target?worldToThree(target.x,target.y):null;
    const modelHeight=target?.kind==='creature'?Number(this.creatureRigs.get(target.id)?.root.userData.modelHeight??0):0;
    const raider = target?.kind === 'raider' ? this.state.raiders.find(candidate => candidate.id === target.id) : undefined;
    const height=target?.kind==='resource'?2.35:target?.kind==='creature'
      ?Math.max(CREATURE_PLATE_HEIGHT,modelHeight+.22)+.55:raider ? RAIDER_BODY[raider.kindId].top + .65 : 1.55;
    const signature = target
      ? `${target.kind}|${target.id}|${target.label}|${target.value ?? ''}|${target.maxValue ?? ''}|${target.tameBps ?? ''}`
      : '';
    if (signature === this.targetSignature) {
      if(this.targetStatus&&position)this.targetStatus.position.set(position.x,height,position.z);
      return;
    }
    this.targetSignature = signature;
    if (this.targetStatus) {
      this.feedbackRoot.remove(this.targetStatus);
      this.disposeObject(this.targetStatus);
      this.targetStatus = null;
    }
    if (!target) return;
    const damaged = target.value !== undefined && target.maxValue !== undefined && target.value < target.maxValue;
    const text = (damaged || target.kind === 'raider') ? `${target.label}  ${target.value}/${target.maxValue}` : target.label;
    const color = target.kind === 'resource' ? '#ffd66b'
      : target.kind === 'drop' ? '#7ce7d5'
        : target.kind === 'creature' ? '#e9a1ff' : '#90d7ff';
    const sprite = this.createStatusLabel(text, color, target.tameBps);
    sprite.position.set(position!.x, height, position!.z);
    this.feedbackRoot.add(sprite);
    this.targetStatus = sprite;
  }

  /** `fillBps`, when given, draws a gold progress strip along the label's base (the tame chance). */
  private createStatusLabel(text: string, accent: string, fillBps?: number): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const context = canvas.getContext('2d');
    if (context) {
      context.fillStyle = 'rgba(8, 17, 12, .88)';
      context.beginPath();
      context.roundRect(8, 12, 496, 72, 18);
      context.fill();
      context.strokeStyle = accent;
      context.lineWidth = 5;
      context.stroke();
      context.fillStyle = '#fff8e8';
      context.font = '400 32px Georgia, serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      const clipped = text.length > 34 ? `${text.slice(0, 31)}…` : text;
      context.fillText(clipped, 256, fillBps === undefined ? 49 : 43);
      if (fillBps !== undefined) {
        context.fillStyle = 'rgba(255, 248, 232, .18)';
        context.beginPath();
        context.roundRect(40, 66, 432, 10, 5);
        context.fill();
        context.fillStyle = '#f2c95c';
        context.beginPath();
        context.roundRect(40, 66, Math.max(10, 432 * Math.min(1, fillBps / 10_000)), 10, 5);
        context.fill();
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
    sprite.scale.set(4.8, 0.9, 1);
    sprite.userData.worldLabel = true;
    sprite.visible = !this.firstPersonFrame;
    sprite.renderOrder = 15;
    return sprite;
  }

  private spawnPickupEffect(x: number, z: number): void {
    for (let index = 0; index < 5; index += 1) {
      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.075),
        new THREE.MeshBasicMaterial({ color: 0xffdf7d, transparent: true, opacity: 1 }),
      );
      mesh.position.set(x, 0.2, z);
      this.feedbackRoot.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3((index - 2) * 0.18, 1.1 + index * 0.12, ((index * 7) % 5 - 2) * 0.16),
        age: 0,
        lifetime: 0.7,
      });
    }
  }

  /**
   * Arcane strike markers, read straight off the saved strike records.
   *
   * The outer ring is the authoritative damage radius; the inner ring shows
   * the countdown proportion, and reward strikes carry a gold core.
   */
  private syncArcaneStrikes(reducedMotion: boolean): void {
    const strikes = activeStormStrikes(this.state);
    const live = new Set(strikes.map((strike) => strike.id));
    for (const [id, visual] of this.stormVisuals) {
      if (live.has(id)) continue;
      this.stormRoot.remove(visual.root);
      this.disposeObject(visual.root);
      this.stormVisuals.delete(id);
    }

    const radius = stormImpactRadiusPx(this.state.gameBalance.storm) / WORLD_UNIT_PX;
    let impacts = 0;
    for (const strike of strikes) {
      let visual = this.stormVisuals.get(strike.id);
      if (!visual) {
        visual = createArcaneStrikeVisual(radius, strike.rewardIronOre > 0);
        const position = worldToThree(strike.x, strike.y);
        visual.root.position.set(position.x, 0, position.z);
        this.stormVisuals.set(strike.id, visual);
        this.stormRoot.add(visual.root);
      }

      const frame = arcaneStrikeFrame(strike, this.state.tick, reducedMotion);
      if (frame.landing) impacts += 1;
      applyArcaneStrikeFrame(visual, frame);
    }
    this.stormImpactsShown = impacts;
  }

  /**
   * Meteor telegraphs: the storm's ring, in ember, read off the saved impact
   * records. The outer ring is the damage radius; the inner ring counts down.
   */
  private syncSpellImpacts(reducedMotion: boolean): void {
    // Cluster bomblets land within a fraction of a second: no telegraph ring, so no meshes are made mid-fight.
    const impacts = pendingSpellImpacts(this.state).filter((impact) => !impact.cluster);
    const live = new Set(impacts.map((impact) => impact.id));
    for (const [id, visual] of this.spellImpactVisuals) {
      if (live.has(id)) continue;
      this.stormRoot.remove(visual.root);
      this.disposeObject(visual.root);
      this.spellImpactVisuals.delete(id);
    }
    for (const impact of impacts) {
      let visual = this.spellImpactVisuals.get(impact.id);
      if (!visual) {
        const color = impact.payload?.masterwork ? MASTERWORKS[impact.payload.masterwork].color : SPELL_COLORS[impact.spell as keyof typeof SPELL_COLORS] ?? 0xffd27a;
        visual = createArcaneStrikeVisual(impact.radiusPx / WORLD_UNIT_PX, false, { ring: color, countdown: 0xffd27a, column: color });
        const position = worldToThree(impact.x, impact.y);
        visual.root.position.set(position.x, 0, position.z);
        this.spellImpactVisuals.set(impact.id, visual);
        this.stormRoot.add(visual.root);
      }
      applyArcaneStrikeFrame(visual, arcaneStrikeFrame(
        { telegraphAtTick: impact.castAtTick, impactAtTick: impact.landsAtTick, resolvedAtTick: null },
        this.state.tick, reducedMotion));
    }
  }

  /** Chain arcs, nova rings, meteor landings and burn sparks from this tick's area spells. */
  private emitSpellVisuals(time: number): void {
    const at = (point: { x: number; y: number }, height: number) => {
      const position = worldToThree(point.x, point.y);
      return { x: position.x, y: height, z: position.z };
    };
    for (const visual of takeSpellVisuals(this.state)) {
      const own = CAST_COLORS[visual.spell];
      // A slotted element shows in its own colour; the spell's natural element keeps the spell's colour.
      const shipped = visual.element && visual.element !== 'arcane' && visual.element !== NATURAL_ELEMENT[visual.spell] ? ELEMENT_COLORS[visual.element] : own;
      // Reactions (and a Steam cloud's pulses) wear the reaction's colour.
      const color = visual.reaction ? SPELL_REACTIONS[visual.reaction].color
        : visual.masterwork ? MASTERWORKS[visual.masterwork].color : shipped;
      const radius = visual.radiusPx / WORLD_UNIT_PX;
      if (visual.kind === 'reaction') {
        const center = at(visual.points[0]!, 0.9);
        this.combatEffects.emit({ kind: 'impact', at: time, duration: 420, from: center, to: center, color, critical: true });
        this.combatEffects.emit({ kind: 'nova', at: time, duration: 460, from: center, to: center, color, radius });
      } else if (visual.kind === 'arc') {
        let previous = at(visual.points[0]!, 0.9);
        visual.points.slice(1).forEach((point, index) => {
          const to = at(point, 0.9);
          this.combatEffects.emit({ kind: 'chain', at: time + index * 70, duration: 150, from: previous, to, color });
          this.combatEffects.emit({ kind: 'impact', at: time + index * 70 + 120, duration: 320, from: previous, to, color });
          previous = to;
        });
      } else if (visual.kind === 'zone') {
        const center = at(visual.points[0]!, 0.15);
        this.combatEffects.emit({ kind: 'nova', at: time, duration: 900, from: center, to: center, color, radius });
      } else if (visual.kind === 'chain') {
        const from = { x: this.playerRoot.position.x, y: 1.05 + this.actorRoot.position.y, z: this.playerRoot.position.z };
        let previous = from;
        visual.points.slice(1).forEach((point, index) => {
          const to = at(point, 0.9);
          this.combatEffects.emit({ kind: 'chain', at: time + index * 70, duration: 150, from: previous, to, color });
          this.combatEffects.emit({ kind: 'impact', at: time + index * 70 + 120, duration: 320, from: previous, to, color });
          previous = to;
        });
      } else if (visual.kind === 'nova') {
        const center = at(visual.points[0]!, 0.9);
        this.combatEffects.emit({ kind: 'nova', at: time, duration: 520, from: center, to: center, color, radius });
      } else if (visual.kind === 'meteor-cast') {
        const from = { x: this.playerRoot.position.x, y: 1.05 + this.actorRoot.position.y, z: this.playerRoot.position.z };
        this.combatEffects.emit({ kind: 'charge', at: time, duration: 260, from, to: from, color });
      } else if (visual.kind === 'meteor-land') {
        const ground = at(visual.points[0]!, 0.4);
        const sky = { x: ground.x - 1.5, y: 9, z: ground.z - 1.5 };
        this.combatEffects.emit({ kind: 'meteor', at: time, duration: 220, from: sky, to: ground, color });
        this.combatEffects.emit({ kind: 'impact', at: time, duration: 480, from: ground, to: ground, color, critical: true });
        this.combatEffects.emit({ kind: 'nova', at: time, duration: 600, from: ground, to: ground, color, radius });
      } else {
        const spark = at(visual.points[0]!, 0.8);
        this.combatEffects.emit({ kind: 'impact', at: time, duration: 260, from: spark, to: spark, color: COMBAT_PALETTE.ember });
      }
    }
  }

  /**
   * Raid wave, rebuilt only when the roster changes and re-posed every frame.
   * A wave is at most a handful of bodies for one minute, so each raider keeps
   * its own rig rather than sharing an instanced mesh.
   */
  private syncRaiders(time: number, deltaSeconds: number, reducedMotion: boolean): void {
    this.raidEmergenceArt.sync(this.state, reducedMotion);
    for (const [id, visual] of this.raiderVisuals) {
      if (this.state.raiders.some((raider) => raider.id === id)) continue;
      this.raiderRoot.remove(visual.rig.root);
      this.disposeObject(visual.rig.root);
      this.raiderVisuals.delete(id);
    }

    for (const raider of this.state.raiders) {
      const position = worldToThree(raider.x, raider.y);
      let visual = this.raiderVisuals.get(raider.id);
      if (!visual) {
        // A raider walks in from the world edge, so it starts facing the base.
        const spawnHeading = Math.atan2(
          this.state.player.x - raider.x,
          this.state.player.y - raider.y,
        );
        visual = this.createRaiderVisual(raider, position, spawnHeading);
        this.raiderVisuals.set(raider.id, visual);
        this.raiderRoot.add(visual.rig.root);
      }

      const chase = 1 - Math.pow(RAIDER_FOLLOW_RATE, deltaSeconds);
      const dx = position.x - visual.x;
      const dz = position.z - visual.z;
      visual.moving = Math.hypot(dx, dz) > 0.012;
      visual.x += dx * chase;
      visual.z += dz * chase;
      // A wind-up turns to face the spot it marked, so the player can see
      // exactly where the hit will land and which way to step.
      const marked = raiderWindupProgress(this.state, raider);
      const swing = marked === null ? raiderContactSwing(this.state, raider) : null;
      const windup = marked ?? swing;
      const charging = raiderCharging(this.state, raider);
      const facing = marked !== null && raider.strikeX !== undefined && raider.strikeY !== undefined
        ? worldToThree(raider.strikeX, raider.strikeY)
        : swing !== null ? worldToThree(this.state.player.x, this.state.player.y) : null;
      if (visual.moving || facing) {
        const desired = facing ? Math.atan2(facing.x - visual.x, facing.z - visual.z) : Math.atan2(dx, dz);
        // Shortest-arc turn, so crossing the ±π seam never spins the rig.
        const delta = ((desired - visual.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        visual.heading += delta * (1 - Math.pow(RAIDER_TURN_RATE, deltaSeconds));
      }
      const rise = raider.emergedAtTick === undefined ? 1 : Math.min(1, Math.max(0, (this.state.tick - raider.emergedAtTick) / RAID_RISE_TICKS));
      visual.rig.root.position.set(visual.x, reducedMotion ? 0 : -RAIDER_BODY[raider.kindId].top * (1 - rise), visual.z);
      visual.rig.root.rotation.y = visual.heading;
      raiderDetail(visual.rig.root,visual.rig.root.position.distanceToSquared(this.cameraTarget),this.performanceMode);
      // Attacking is the sim's own read: a raider stops walking the moment it
      // has a structure in reach, and that is exactly when it swings. The
      // telegraph states (simulation/enemyWindup) take priority over both.
      visual.rig.animate(
        time,
        windup !== null ? 'windup' : charging ? 'charge'
          : raiderStaggered(this.state, raider) ? 'stagger'
            : raiderOpen(this.state, raider) ? 'open'
              : raider.targetBuildingId ? 'attack' : visual.moving ? 'walk' : 'idle',
        reducedMotion,
        windup ?? 0,
      );
    }
  }

  /** Spell statuses on enemies: a tinted ring underfoot and icons overhead (spellStatusMarkers.ts). */
  private syncStatusMarkers(time: number, reducedMotion: boolean): void {
    const bodies: StatusBody[] = [];
    for (const entry of spellStatusTargets(this.state)) {
      if (entry.target === 'dummy') {
        const dummy = practiceDummy(this.state, entry.id);
        if (dummy) bodies.push({ x: dummy.x / TILE_SIZE, z: dummy.y / TILE_SIZE, top: PRACTICE_DUMMY_TOP_TILES, statuses: entry.statuses });
        continue;
      }
      if (entry.target === 'raider') {
        // Raider rigs crouch and lunge, so a measured box moves; their authored body top does not.
        const visual = this.raiderVisuals.get(entry.id);
        const raider = visual && this.state.raiders.find(candidate => candidate.id === entry.id);
        if (visual && raider) bodies.push({ x: visual.x, z: visual.z, top: RAIDER_BODY[raider.kindId].top, statuses: entry.statuses });
        continue;
      }
      const root = this.creatureRigs.get(entry.id)?.root;
      if (!root) continue;
      // Measured once per rig: creatures range from a Tuftle to a boar.
      let top = root.userData.statusTop as number | undefined;
      if (top === undefined) {
        const box = new THREE.Box3();
        root.traverse(child => { if ((child as THREE.Mesh).isMesh) box.expandByObject(child, true); });
        top = Math.max(.4, (box.isEmpty() ? root.position.y + 1 : box.max.y) - root.position.y);
        root.userData.statusTop = top;
      }
      bodies.push({ x: root.position.x, z: root.position.z, top, statuses: entry.statuses });
    }
    this.statusMarkers.update(bodies, time, reducedMotion);
  }

  private syncHollowShards(): void {
    const shards = this.state.hollowShards ?? [];
    for (const [id, visual] of this.hollowShardMeshes) {
      if (shards.some(shard => shard.id === id)) continue;
      this.arrowRoot.remove(visual);
      this.disposeObject(visual);
      this.hollowShardMeshes.delete(id);
    }
    for (const shard of shards) {
      let visual = this.hollowShardMeshes.get(shard.id);
      if (!visual) {
        visual = new THREE.Group();
        visual.name = 'hollow.shard';
        const tip = new THREE.Mesh(new THREE.OctahedronGeometry(.15), new THREE.MeshBasicMaterial({ color: 0xcaffdb }));
        tip.scale.z = 2.1;
        const wake = new THREE.Mesh(new THREE.ConeGeometry(.12, .75, 5), new THREE.MeshBasicMaterial({ color: 0x44eca4 }));
        wake.rotation.x = -Math.PI / 2;
        wake.position.z = -.36;
        visual.add(tip, wake);
        visual.rotation.y = Math.atan2(shard.toX - shard.fromX, shard.toY - shard.fromY);
        this.hollowShardMeshes.set(shard.id, visual);
        this.arrowRoot.add(visual);
      }
      const point = hollowShardPosition(shard, this.state.tick);
      const position = worldToThree(point.x, point.y);
      visual.position.set(position.x, HOLLOW_SHARD_HEIGHT, position.z);
    }
  }

  private syncFollowerCreatures(
    time: number,
    deltaSeconds: number,
    pose: { x: number; y: number },
    reducedMotion: boolean,
    assistance?: GatherAssistancePresentation | null,
    playerAction?: ThreePresentationState['playerAction'],
  ): void {
    this.trackCompanionAssist(time, playerAction);
    this.followerFormationAngle = this.followerFormationAngle === null || reducedMotion
      ? this.travelAngle
      : turnTowards(this.followerFormationAngle, this.travelAngle, deltaSeconds, 5);
    const formation = this.followerFormationAngle;
    const placements = followerCreaturePlacements(this.state, { x: Math.sin(formation), y: Math.cos(formation) }, this.firstPersonFrame, pose);
    const templeSolids = worldPlatforms(this.state);
    const templeFloors = templeSolids.length ? buildVerticalIndex([], templeSolids) : null;
    const party = this.state.pendingRespawn || this.state.player.traversalMode === 'boat' ? new Set<string>()
      : new Set(this.state.ownedCreatures.filter((creature) => creature.role === 'follow').map((creature) => creature.id));
    for (const [id, rig] of this.followerRigs) {
      if (placements.some((placement) => placement.id === id)) {
        this.followerSlotLostAt.delete(id);
        continue;
      }
      // A slot that is blocked for a moment (a doorway, a fence corner) keeps
      // the rig standing where it is rather than blinking it out and back.
      const lostAt = this.followerSlotLostAt.get(id) ?? time;
      if (party.has(id) && time - lostAt < 600) {
        this.followerSlotLostAt.set(id, lostAt);
        const frame = this.motionTracker.sample(rig.root, time, rig.root.position.x, rig.root.position.z, rig.root.rotation.y, creatureStride(rig.root.userData.speciesId as SpeciesId, 0));
        rig.animate(time, 'idle', reducedMotion, frame);
        continue;
      }
      this.followerSlotLostAt.delete(id);
      this.followerBase.delete(id);
      this.workerRoot.remove(rig.root);
      this.disposeObject(rig.root);
      this.followerRigs.delete(id);
    }
    for (const placement of placements) {
      const slot = worldToThree(placement.x, placement.y);
      let rig = this.followerRigs.get(placement.id);
      if (!rig) {
        rig = createCreatureRig(placement.speciesId);
        rig.root.name = placement.id;
        rig.root.userData.speciesId = placement.speciesId;
        rig.root.position.set(slot.x, 0, slot.z);
        rig.root.rotation.y = this.facingAngle() + Math.PI;
        this.followerRigs.set(placement.id, rig);
        this.workerRoot.add(rig.root);
      }
      const drawnBefore = { x: rig.root.position.x, z: rig.root.position.z };
      const previous = this.followerBase.get(placement.id) ?? drawnBefore;
      const base = easeFollowerToward(previous, slot, deltaSeconds);
      this.followerBase.set(placement.id, base);
      const lunge = this.companionLunge(placement.id, placement.speciesId, base, time, reducedMotion);
      const position = lunge ? { x: lunge.x, z: lunge.z } : base;
      const dx = position.x - drawnBefore.x, dz = position.z - drawnBefore.z;
      const footing = templeFloors ? floorAt(templeFloors, position.x * TILE_SIZE, position.z * TILE_SIZE, (this.state.player.elevation ?? 0) + 320).top / 1000 : 0;
      const followerY = rig.root.position.y + (footing - rig.root.position.y) * (1 - Math.exp(-16 * deltaSeconds));
      rig.root.position.set(position.x, templeFloors ? followerY : 0, position.z);
      const helping = assistance?.creatureId === placement.id;
      // Face the way it is trotting; once settled, face the way the player does.
      const moving = deltaSeconds > 0 && Math.hypot(dx, dz) / deltaSeconds > 0.35 && Math.hypot(dx, dz) < 3;
      const heading = lunge ? lunge.heading
        : helping ? Math.atan2(placement.x - assistance.x, placement.y - assistance.y)
        : moving ? Math.atan2(-dx, -dz) : this.facingAngle() + Math.PI;
      const frame=this.motionTracker.sample(rig.root,time,position.x,position.z,heading,creatureStride(placement.speciesId,this.motionTracker.speed(rig.root)));
      rig.root.rotation.y=reducedMotion?heading:turnTowards(rig.root.rotation.y,heading,frame.deltaSeconds??1/60,8);
      if (lunge) rig.animate(time, 'attack', reducedMotion, { ...frame, progress: lunge.progress });
      else rig.animate(time,helping?'assist':(frame.speed??0)>2?'run':(frame.speed??0)>.04?'walk':'idle',reducedMotion,
        helping?{...frame,progress:assistance.progress}:frame);
      rig.root.position.y += followerAssistanceLift(placement.id, assistance, reducedMotion);
    }
  }

  /** Notes the player's latest strike point and starts a lunge when the battle companion's assist fires. */
  private trackCompanionAssist(time: number, playerAction: ThreePresentationState['playerAction']): void {
    if (playerAction && !playerAction.whiff && playerAction.id !== this.lastStrikePoint?.id) {
      this.lastStrikePoint = { id: playerAction.id, x: playerAction.x, y: playerAction.y, at: time - playerAction.progress * 600 };
    }
    const creatureId = detectCompanionAssist(this.state, this.companionAssistSeen);
    if (this.companionAssist && time - this.companionAssist.startedAt > COMPANION_ASSIST_MS) this.companionAssist = null;
    if (!creatureId) return;
    const strike = this.lastStrikePoint ? { x: this.lastStrikePoint.x, y: this.lastStrikePoint.y, ageMs: time - this.lastStrikePoint.at } : null;
    const target = companionAssistTarget(this.state, strike);
    if (target) this.companionAssist = { creatureId, startedAt: time, x: target.x, y: target.y, struck: false };
  }

  /**
   * The battle companion's drawn pose mid-assist: it dashes from its formation
   * spot to the target, bites or rams, and trots back. A far target (a bow
   * shot) gets a short hop and a thrown bolt instead. Reduced motion keeps the
   * creature in place and shows only the hit.
   */
  private companionLunge(
    id: string,
    speciesId: SpeciesId,
    base: { x: number; z: number },
    time: number,
    reducedMotion: boolean,
  ): { x: number; z: number; heading: number; progress: number } | null {
    const assist = this.companionAssist;
    if (!assist || assist.creatureId !== id) return null;
    const progress = Math.max(0, Math.min(1, (time - assist.startedAt) / COMPANION_ASSIST_MS));
    const target = worldToThree(assist.x, assist.y);
    const pose = companionLungePosition(base, target, reducedMotion ? 0 : progress, followerRadiusTiles(speciesId));
    if (!assist.struck && progress >= COMPANION_STRIKE_AT) {
      assist.struck = true;
      const from = { x: pose.x, y: .55, z: pose.z };
      const to = { x: target.x, y: .7, z: target.z };
      const color = COMBAT_PALETTE.leaf;
      if (pose.ranged) this.combatEffects.emit({ kind: 'bolt', at: time, duration: 200, from, to, color });
      else this.combatEffects.emit({ kind: 'slash', at: time, duration: 180, from, to, color });
      this.combatEffects.emit({ kind: 'impact', at: time + (pose.ranged ? 180 : 60), duration: 320, from, to, color });
    }
    return { x: pose.x, z: pose.z, heading: Math.atan2(pose.x - target.x, pose.z - target.z), progress };
  }

  /**
   * Creatures set to Work walk a loop around the facility they staff, so a pen
   * with a Tuftle on duty reads as staffed from across the clearing. The path
   * is presentation only — `workerCreaturePose` derives it from the creature id
   * and the clock.
   */
  private syncWorkerCreatures(time: number, reducedMotion: boolean): void {
    const placements = workerCreaturePlacements(this.state);
    for (const [id, rig] of this.workerRigs) {
      if (placements.some((placement) => placement.id === id)) continue;
      this.workerRoot.remove(rig.root);
      this.disposeObject(rig.root);
      this.workerRigs.delete(id);
    }

    for (const placement of placements) {
      let rig = this.workerRigs.get(placement.id);
      if (!rig) {
        rig = createCreatureRig(placement.speciesId);
        rig.root.name = placement.id;
        rig.root.userData.speciesId = placement.speciesId;
        this.workerRigs.set(placement.id, rig);
        this.workerRoot.add(rig.root);
      }
      const pose = workerCreaturePose(placement, time);
      const position = worldToThree(pose.x, pose.y);
      rig.root.position.set(position.x, 0, position.z);
      // Creature rigs face -z, so the heading is negated to point them forward.
      const heading=pose.moving?Math.atan2(-pose.dirX,-pose.dirY):rig.root.rotation.y;
      const frame=this.motionTracker.sample(rig.root,time,position.x,position.z,heading,creatureStride(placement.speciesId,this.motionTracker.speed(rig.root)));
      rig.root.rotation.y=reducedMotion?heading:turnTowards(rig.root.rotation.y,heading,frame.deltaSeconds??1/60);
      rig.animate(time+placement.phase*370,(frame.speed??0)>2?'run':(frame.speed??0)>.04?'walk':'idle',reducedMotion,frame);
    }
  }

  /**
   * Draw simulated player arrows at their actual positions. Turret arcs remain
   * presentation for the instantaneous shots used by live and absent-base raids.
   */
  private updateArrows(deltaSeconds: number, reducedMotion: boolean): readonly PlayerArrow[] {
    for (const shot of this.arrowTracker.sample(this.state)) this.launchArrow(shot, reducedMotion);
    const active = playerArrows(this.state);
    const ids = new Set(active.map((arrow) => arrow.id));
    for (const [id, mesh] of this.playerArrowMeshes) {
      if (ids.has(id)) continue;
      this.arrowRoot.remove(mesh);
      this.disposeObject(mesh);
      this.playerArrowMeshes.delete(id);
    }
    for (const arrow of active) {
      if (arrow.kind) continue; // Spell flights share the combat batches.
      let mesh = this.playerArrowMeshes.get(arrow.id);
      if (!mesh) {
        mesh = createArrowMesh();
        this.playerArrowMeshes.set(arrow.id, mesh);
        this.arrowRoot.add(mesh);
      }
      mesh.position.set(arrow.x / TILE_SIZE, arrow.height, arrow.y / TILE_SIZE);
      const dropSlope = playerArrowDropSlope(arrow.distance, arrow.range);
      mesh.lookAt(mesh.position.x + arrow.dx, mesh.position.y + arrow.slope + dropSlope, mesh.position.z + arrow.dy);
    }

    for (let index = this.arrows.length - 1; index >= 0; index -= 1) {
      const arrow = this.arrows[index]!;
      arrow.elapsed += deltaSeconds;
      const progress = Math.min(1, arrow.elapsed / arrow.duration);
      const position = arrow.from.clone().lerp(arrow.to, progress);
      // A symmetric parabola: zero lift at both ends, peak at mid-flight.
      position.y += arrow.arc * 4 * progress * (1 - progress);
      // Point the shaft down the tangent by aiming a step ahead of itself.
      const ahead = Math.min(1, progress + 0.04);
      const next = arrow.from.clone().lerp(arrow.to, ahead);
      next.y += arrow.arc * 4 * ahead * (1 - ahead);
      arrow.mesh.position.copy(position);
      if (!next.equals(position)) arrow.mesh.lookAt(next);
      if (progress < 1) continue;

      this.arrowRoot.remove(arrow.mesh);
      this.disposeObject(arrow.mesh);
      this.arrows.splice(index, 1);
      this.spawnArrowImpact(arrow.to, arrow.killed);
    }
    return active;
  }

  private launchArrow(shot: ArrowShot, reducedMotion: boolean): void {
    const from = worldToThree(shot.fromX, shot.fromY);
    const to = worldToThree(shot.toX, shot.toY);
    const target = this.state.raiders.find((raider) => raider.id === shot.targetId);
    const chest = target ? RAIDER_BODY[target.kindId].chest : 0.8;
    const start = new THREE.Vector3(from.x, shot.source === 'turret' ? TURRET_MUZZLE_Y : PLAYER_DRAW_Y, from.z);
    const end = new THREE.Vector3(to.x, chest, to.z);
    const distance = start.distanceTo(end);
    const mesh = createArrowMesh();
    mesh.position.copy(start);
    this.arrowRoot.add(mesh);
    this.arrows.push({
      mesh,
      from: start,
      to: end,
      // Reduced motion keeps the arrow, but on a flat, short hop rather than a
      // lobbed arc across the screen.
      arc: reducedMotion ? 0 : arrowArcHeight(distance),
      duration: reducedMotion ? 0.12 : arrowFlightSeconds(distance),
      killed: shot.killed,
      elapsed: 0,
    });
  }

  /** A short spark where the arrow lands; brighter and wider when it kills. */
  private spawnArrowImpact(at: THREE.Vector3, killed: boolean): void {
    this.combatEffects.emit({kind:'impact',at:performance.now(),duration:360,from:at,to:at,color:COMBAT_PALETTE.gold,critical:killed});
  }

  private updateCombatEffects(presentation:ThreePresentationState|null,time:number,reduced:boolean,flights:readonly PlayerArrow[]):void {
    this.emitSpellVisuals(time);
    const contacts = presentation?.projectileHits;
    if (contacts && contacts !== this.lastProjectileHits && contacts.area === this.state.currentArea.key) {
      this.lastProjectileHits = contacts;
      for (const hit of contacts.hits) {
        if (!hit.projectileKind || hit.damage <= 0) continue;
        const fire = hit.projectileKind === 'fireball';
        const color = hit.masterwork ? MASTERWORKS[hit.masterwork].color : fire ? FIREBALL_COLOR : BOLT_COLOR;
        const to = { x: hit.x / TILE_SIZE, y: .8, z: hit.y / TILE_SIZE };
        this.combatEffects.emit({ kind:'impact', at:time, duration:fire ? 380 : 245,
          from:this.playerRoot.position, to, color, critical:hit.killed || !!hit.countered });
      }
    }
    // A snare throw: the snare lobs over in a high arc, then either wraps the
    // creature in rising gold rings or bursts into grey shards.
    const tameThrow=presentation?.tameThrow;
    if(tameThrow&&tameThrow.id!==this.lastTameThrowId){
      this.lastTameThrowId=tameThrow.id;
      const from={x:this.playerRoot.position.x,y:1.05+this.actorRoot.position.y,z:this.playerRoot.position.z};
      const to={x:tameThrow.x/TILE_SIZE,y:.7,z:tameThrow.y/TILE_SIZE};
      const flight=reduced?120:420;
      this.combatEffects.emit({kind:'snare',at:time,duration:flight,from,to,color:COMBAT_PALETTE.gold});
      this.combatEffects.emit(tameThrow.outcome==='tamed'
        ?{kind:'capture',at:time+flight,duration:900,from:to,to,color:COMBAT_PALETTE.leaf}
        :{kind:'fizzle',at:time+flight,duration:420,from:to,to,color:COMBAT_PALETTE.ivory});
    }
    const action=presentation?.playerAction;
    if(action&&action.id!==this.lastCombatActionId){
      this.lastCombatActionId=action.id;
      // A whiff hit nothing: the swing pose plays, but no slash, bolt or impact.
      if(!action.arrowTracked&&!action.whiff){
        const from={x:this.playerRoot.position.x,y:1.05+this.actorRoot.position.y,z:this.playerRoot.position.z};
        const to={x:action.x/TILE_SIZE,y:1,z:action.y/TILE_SIZE};
        const start=time-action.progress*600;
        const color=action.kind==='magic'?COMBAT_PALETTE.arcane:COMBAT_PALETTE.ivory;
        if(action.kind==='magic')this.combatEffects.emit({kind:'charge',at:start,duration:170,from,to:from,color});
        this.combatEffects.emit({kind:action.kind==='magic'?'bolt':action.kind==='ranged'?'arrow':'slash',at:start+100,duration:180,from,to,color});
        this.combatEffects.emit({kind:'impact',at:start+280,duration:340,from,to,color});
      }
    }
    this.combatEffects.update(time,reduced,this.activeCamera(),flights,
      FIREBALL_COLOR, BOLT_COLOR);
  }

  private updateParticles(deltaSeconds: number): void {
    for (let index = this.particles.length - 1; index >= 0; index -= 1) {
      const particle = this.particles[index]!;
      particle.age += deltaSeconds;
      if (particle.age >= particle.lifetime) {
        this.feedbackRoot.remove(particle.mesh);
        this.disposeObject(particle.mesh);
        this.particles.splice(index, 1);
        continue;
      }
      particle.velocity.y -= (particle.gravity ?? 3.4) * deltaSeconds;
      particle.mesh.position.addScaledVector(particle.velocity, deltaSeconds);
      particle.mesh.rotation.x += deltaSeconds * (particle.spinX ?? 7);
      particle.mesh.rotation.z += deltaSeconds * (particle.spinZ ?? 5);
      const fade = 1 - particle.age / particle.lifetime;
      (particle.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
      if (particle.scaleFrom !== undefined && particle.scaleTo !== undefined && particle.baseScale) {
        const progress = particle.age / particle.lifetime;
        const scale = THREE.MathUtils.lerp(particle.scaleFrom, particle.scaleTo, progress);
        particle.mesh.scale.copy(particle.baseScale).multiplyScalar(scale);
      } else {
        particle.mesh.scale.setScalar(0.65 + fade * 0.5);
      }
    }
  }

  private updateAmbientMotion(
    time: number,
    reducedMotion: boolean,
    target: InteractionTargetPresentation | null,
    deltaSeconds: number,
  ): void {
    if (!reducedMotion) this.plantArt.breathe(time);
    // An area sync can span frames; show what it has added or picked so far.
    this.world.plants.sync();
    this.creatureShots.begin();
    for (const wild of this.state.wildCreatures) {
      const id=wild.id,rig=this.creatureRigs.get(id);if(!rig)continue;
      const ranged=creatureDefinition(wild.speciesId).encounter.behavior==='kite';
      const tell=creatureTell(this.state,wild,ranged,reducedMotion);
      if(ranged&&wild.impactTick!==undefined)this.creatureShots.add(this.state,wild);
      const targeted = target?.kind === 'creature' && target.id === id;
      if (dungeonBossFor(this.state.currentArea.key, id)) {
        const plate = rig.root.getObjectByName('dungeon.boss-name');
        if (plate) plate.visible = !targeted;
      }
      const phase = Number(rig.root.userData.idlePhase ?? 0);
      const x=wild.x/TILE_SIZE,z=wild.y/TILE_SIZE,dx=x-rig.root.position.x,dz=z-rig.root.position.z;
      const approach=Math.hypot(dx,dz)>3?1:1-Math.exp(-deltaSeconds*20);
      rig.root.position.x+=dx*approach;rig.root.position.z+=dz*approach;
      let heading=rig.root.rotation.y;
      if (wild.strikeX!==undefined&&wild.strikeY!==undefined) {
        // Committed: it faces the spot it marked, so the player sees which way to step.
        heading=Math.atan2(rig.root.position.x-wild.strikeX/TILE_SIZE,rig.root.position.z-wild.strikeY/TILE_SIZE);
      } else if (targeted) {
        const dx = this.state.player.x / TILE_SIZE - rig.root.position.x;
        const dz = this.state.player.y / TILE_SIZE - rig.root.position.z;
        heading=Math.atan2(-dx,-dz);
      } else if(Math.hypot(dx,dz)>.005&&Math.hypot(dx,dz)<3)heading=Math.atan2(-dx,-dz);
      const frame=this.motionTracker.sample(rig.root,time,rig.root.position.x,rig.root.position.z,heading,creatureStride(wild.speciesId,this.motionTracker.speed(rig.root)));
      rig.root.rotation.y=reducedMotion?heading:turnTowards(rig.root.rotation.y,heading,deltaSeconds);
      const previousHp=rig.root.userData.animationHp as number|undefined;
      if(previousHp!==undefined&&wild.hp<previousHp)rig.root.userData.hurtAt=time;
      const previousAttack=rig.root.userData.animationAttackTick as number|undefined;
      if(previousAttack!==undefined&&wild.nextAttackTick>previousAttack&&wild.aggroUntilTick>this.state.tick)rig.root.userData.attackAt=rig.root.userData.windingUp?time-strikeFollowThrough(ranged)*550:time;
      rig.root.userData.windingUp=wild.impactTick!==undefined;
      rig.root.userData.animationHp=wild.hp;rig.root.userData.animationAttackTick=wild.nextAttackTick;
      const hurtProgress=(time-Number(rig.root.userData.hurtAt??Number.NEGATIVE_INFINITY))/380;
      const attackProgress=(time-Number(rig.root.userData.attackAt??Number.NEGATIVE_INFINITY))/550;
      const attentive=targeted||wild.aggroUntilTick>this.state.tick;
      const glance=!reducedMotion&&(frame.speed??0)<=2 ? creatureGlance(
        this.state.player.x/TILE_SIZE-rig.root.position.x,this.state.player.y/TILE_SIZE-rig.root.position.z,rig.root.rotation.y) : 0;
      // The warning outranks a flinch: hitting a creature must not hide its swing.
      const shown=tell?.motion==='windup'||(tell&&attackProgress>=1&&hurtProgress>=1)?tell:null;
      rig.animate(time+phase*370,shown?shown.motion:hurtProgress<1?'hit':attackProgress<1?'attack':(frame.speed??0)>2?'run':(frame.speed??0)>.04?'walk':attentive?'alert':'idle',
        reducedMotion,shown?{...frame,progress:shown.progress,tell:shown.tell}:hurtProgress<1?{...frame,progress:hurtProgress}:attackProgress<1?{...frame,progress:attackProgress}:glance?{...frame,glance}:frame);
      raiderDetail(rig.root,rig.root.position.distanceToSquared(this.cameraTarget),this.performanceMode);
      if (!reducedMotion) this.maybeSpawnCreatureTrace(id, rig, time);
    }
  }

  readonly renderFrame = (time: number): void => {
    const startedAt = performance.now();
    this.renderFrameNow(time);
    // renderFrameNow stamps lastFrameAt only once it is past its early returns,
    // so skipped frames (hidden tab, journal backdrop) never count as cheap work.
    if (this.lastFrameAt === time) {
      this.frameWorkTimes.record(performance.now() - startedAt);
      if (this.lastPresentedAt !== null) this.renderIntervals.record(time - this.lastPresentedAt);
      this.lastPresentedAt = time;
    }
  };

  private renderFrameNow(time: number): void {
    if (document.hidden) { this.lastPresentedAt = null; return; }
    const performanceMode = usePerformanceGraphics(graphicsSettings.preference, this.graphicsDevice);
    if (performanceMode !== this.performanceMode) {
      this.performanceMode = performanceMode;
      this.renderer.shadowMap.enabled = !performanceMode;
      this.shadowCadence.invalidate();
      this.finish.performanceMode = performanceMode;
      this.resize();
      this.renderIntervals = new DurationWindow(240);
      this.lastPresentedAt = null;
    }
    const presentation = this.presentationProvider?.() ?? null;
    // Keep the last world image as the journal's backdrop. Simulation continues,
    // while menu input and scrolling do not compete with world rendering.
    if(presentation?.journalOpen || presentation?.worldBackdrop) { this.lastPresentedAt = null; return; }
    // Limit presentation only. The fixed-step simulation and input keep their
    // normal clock, so harvesting, combat and survival never run in slow motion.
    if (this.performanceMode && time - this.lastFrameAt < 1000 / 30 - 1) {
      // Start or advance the walking neighbour off the drawing tick. At high
      // refresh rates use just one spare callback per presentation.
      if ((!this.spare || this.spare.steps) && !this.areaPreparing && !this.flyingFrame && !presentation?.flying
        && this.liveState.currentArea.key === this.areaKey && !this.skippedForBuild) {
        this.buildAhead(8);
        this.skippedForBuild = true;
      }
      return;
    }
    const deltaSeconds = Math.min(0.05, Math.max(0, (time - this.lastFrameAt) / 1000));
    this.lastFrameAt = time;
    const areaChanged = this.liveState.currentArea.key !== this.areaKey;
    const restorationChanged = this.restorationSignature !== this.currentRestorationSignature();
    if (areaChanged && !restorationChanged && this.canSwapTo(this.liveState.currentArea.key)) {
      // A walking crossing into a neighbour built ahead: no rebuild, no cover.
      this.swapToSpare();
    } else if (areaChanged || restorationChanged) {
      this.rebuildWorld();
      // Only area changes run under the travel cover; a restoration rebuild
      // happens mid-play and must keep drawing.
      if (areaChanged) this.prepareArea();
    }
    this.updateCivicRise();
    // While the new area compiles behind the travel cover, keep the last image.
    if (this.areaPreparing) return;
    this.areaFramesDrawn++;
    const streamDeadline = performance.now() + STREAM_BUDGET_MS;
    this.streamEntities(time, streamDeadline);
    this.streamTownRooms(streamDeadline);
    this.flyingFrame = presentation?.flying === true;
    // Leave more time for the draw on a capped display. Keep the full
    // budget when the display itself only provides 30 callbacks per second.
    if (!this.performanceMode || !this.skippedForBuild || this.flyingFrame) this.buildAhead();
    this.skippedForBuild = false;
    this.syncShownNeighbour();
    const reducedMotion = presentation?.prefersReducedMotion ?? false;
    if(this.ruinsSurvivor?.visible)this.world.survivorRig?.animate(time,'idle',reducedMotion);
    this.maintainShownNeighbour(time, performance.now() + STREAM_BUDGET_MS, reducedMotion);

    const pose = presentation?.playerPosition ?? this.state.player;
    const player = worldToThree(pose.x, pose.y);
    this.templeExterior?.update(time / 1000, reducedMotion);
    if (this.templeExterior?.element === 'fire') this.templeExterior.syncFireGate(this.state.elementalTemples.temples);
    if (import.meta.env.DEV && this.world.previewSpan) this.world.previewSpan.visible = !!this.state.currentArea.previewBridge;
    this.world.silverfall?.update(this.state, time / 1000, reducedMotion, this.firstPersonFrame);
    this.world.routeScenery?.update(this.state, time / 1000, reducedMotion, this.performanceMode);
    this.templePlaceholders.update(this.state,reducedMotion,this.firstPersonFrame);
    if (dungeonForInstance(this.state.currentArea.key)) {
      const vault = this.worldRoot.getObjectByName('underground.vault');
      if (vault) vault.visible = this.firstPersonFrame;
    }
    const activeTarget = presentation?.placement ? null : presentation?.target ?? null;
    // Height comes from the simulation (jumps, stairs, roofs and Levitation's hover).
    const elevation = presentation?.playerElevation ?? (this.state.player.elevation ?? 0) / 1000;
    const levitating = isLevitating(this.state);
    const airborne = !levitating && (this.state.player.verticalVelocity ?? 0) !== 0;
    this.playerRoot.position.set(player.x, PLAYER_Y + elevation, player.z);
    this.updateTravelAngle(player.x, player.z, time);
    const action=presentation?.playerAction;
    // A cast line turns the angler to face the bobber.
    const fishingSession=this.state.fishing.session;
    const facingTarget=action??(presentation?.gathering?presentation.target:null)
      ??(fishingSession?{x:fishingSession.bobberX,y:fishingSession.bobberY}:null);
    const desiredFacing=facingTarget?Math.atan2(facingTarget.x/TILE_SIZE-player.x,facingTarget.y/TILE_SIZE-player.z):this.facingAngle();
    const playerFrame=this.motionTracker.sample(this.playerRig.root,time,player.x,player.z,desiredFacing,
      playerStride(this.motionTracker.speed(this.playerRig.root)));
    this.playerRoot.rotation.y=reducedMotion?desiredFacing:turnTowards(this.playerRoot.rotation.y,desiredFacing,deltaSeconds);
    const boating = (this.state.player.traversalMode ?? 'foot') === 'boat';
    this.boatHull.visible = boating;
    this.playerRing.visible = !boating;
    const gathering = presentation?.gathering ?? false;
    const gatheringNode = gathering && activeTarget?.kind === 'resource'
      ? this.state.resourceNodes.find((node) => node.id === activeTarget.id) ?? null
      : null;
    // Tools and combat use upper-body layers, so the rider stays in the saddle.
    const flyer = presentation?.flying ? presentation.flyer ?? 'quillfinch' : null;
    this.syncMount(flyer ? flyer : activeMount(this.state)?.speciesId ?? null);
    const riding = this.mountRig !== null;
    // Grown to carry a rider, in the flight test only.
    const mountScale = flyer ? FLYER_LOOKS[flyer].scale : 1;
    this.mountRoot.scale.setScalar(mountScale);
    const ownSeat = riding && this.mountSpecies ? mountSeatOffset(this.mountSpecies) : null;
    const seat = ownSeat ? { y: ownSeat.y * mountScale, z: ownSeat.z * mountScale } : null;
    this.actorRoot.position.set(0, boating ? 0.24 : seat ? seat.y - RIDER_HIP_HEIGHT : 0, seat ? -seat.z : 0);
    this.mountRoot.visible = riding;
    const mountFrame=this.mountRig&&this.mountSpecies?this.motionTracker.sample(this.mountRig.root,time,player.x,player.z,desiredFacing,creatureStride(this.mountSpecies,this.motionTracker.speed(this.mountRig.root))):null;
    // Its run beats the wings twice a stride; in the air the beat keeps time instead of distance.
    if(flyer&&this.mountRig){
      const look=FLYER_LOOKS[flyer];
      this.mountRig.animate(time,'run',reducedMotion,{...(mountFrame??{}),phase:(time/look.beatMs)%1} as typeof mountFrame&object);
      // Legs trail tucked under the tail instead of running on air.
      for(const [bone,angle] of look.tuck)this.mountRig.joints[bone]?.rotation.set(angle,0,0);
    }
    else this.mountRig?.animate(time,(mountFrame?.speed??0)>2?'run':(mountFrame?.speed??0)>.06?'walk':'idle',reducedMotion,mountFrame??undefined);
    if(riding&&seat&&this.mountRig)this.actorRoot.position.y=seat.y-RIDER_HIP_HEIGHT+this.mountRig.root.position.y+(this.mountRig.joints.body?.position.y??.5)-.5;
    this.magicShield.visible = magicShieldActive(this.state);
    this.levitationGlow.visible = levitating;
    if (this.levitationGlow.visible) {
      (this.levitationGlow.material as THREE.MeshBasicMaterial).color.setHex(LEVITATION_COLOR);
      this.levitationGlow.position.y = 0.04 + this.actorRoot.position.y;
    }
    if (this.magicShield.visible) {
      (this.magicShield.material as THREE.MeshBasicMaterial).color.setHex(SHIELD_COLOR);
      if (riding) {
        // Split the rider's rise between the centre and the vertical radius so
        // the shell clears both the mount's hooves and the rider's head.
        const halfRiderRise = this.actorRoot.position.y / 2;
        this.magicShield.position.set(0, 1.08 + halfRiderRise, .12);
        this.magicShield.scale.set(1.2, 1.5 + halfRiderRise, 1.78);
      } else {
        this.magicShield.position.set(0, 1.02 + this.actorRoot.position.y, 0);
        this.magicShield.scale.set(1.05, 1.19, 1.05);
      }
    }
    const riderFrame=riding?{...(mountFrame??playerFrame),mounted:true}:playerFrame;
    const equipped = this.state.tools.find((tool) => tool.instanceId === this.state.equippedToolId);
    const holdingStaff = equipped !== undefined
      && equipped.durability > 0
      && gameToolDefinition(this.state, equipped.definitionId).kind === 'staff';
    if(gatheringNode)this.lastGatherKind=gatheringNode.kind;
    else if(gathering && presentation?.gatherKind)this.lastGatherKind=presentation.gatherKind;
    if(!gathering)this.lastGatherKind=null;
    this.playerRig.setEquipment(Object.fromEntries(EQUIPMENT_SLOTS.flatMap(slot => {
      const item = this.state.equipment.find(candidate => candidate.instanceId === this.state.equippedEquipment[slot]);
      return item ? [[slot, item.definitionId]] : [];
    })));
    const holdingRod = equipped !== undefined && gameToolDefinition(this.state, equipped.definitionId).kind === 'rod';
    this.playerRig.setGatherTool(holdingRod&&!action?'rod':action?.kind==='ranged'?'bow':action?.kind==='magic'?holdingStaff?'staff':'hands'
      :holdingStaff?'staff':gatherToolForNode(action?.kind==='melee'?'tree':this.lastGatherKind));
    this.rodTip ??= this.playerRig.root.getObjectByName('rod-tip') ?? null;
    this.fishingLine.update(fishingSession, holdingRod ? this.rodTip : null, player, worldToThree, time / 1000, reducedMotion);
    if(Number.isFinite(this.previousPlayerHp)&&this.state.player.hp<this.previousPlayerHp){
      this.playerHurtAt=time;
      const at={x:player.x,y:.85,z:player.z};
      this.combatEffects.emit({kind:'impact',at:time+70,duration:320,from:at,to:at,color:COMBAT_PALETTE.enemy});
    }
    this.previousPlayerHp=this.state.player.hp;
    const hurt=time-this.playerHurtAt<380;
    this.playerRig.animate(
      time,
      hurt?'hit':action? action.kind==='magic'?'cast':action.kind :gathering ? 'gather' : riding ? 'ride' : (playerFrame.speed??0)>.06
        ? (playerFrame.speed??0)>3.2?'run':'walk' : 'idle',
      reducedMotion,
      hurt?{...riderFrame,progress:(time-this.playerHurtAt)/380}:action?{...riderFrame,progress:action.progress}
        :gathering?{...riderFrame,progress:presentation?.gatherProgress??0}
        :riding||boating||levitating?riderFrame:{...playerFrame,jumpSpeed:(this.state.player.verticalVelocity??0)/JUMP_VELOCITY},
    );

    const firstPerson = firstPersonView.active;
    if (firstPerson !== this.firstPersonFrame) this.setFirstPersonFrame(firstPerson);
    // Third person shares first person's controls, HUD and targeting; only
    // the camera steps back and the character's own body is drawn.
    const thirdPerson = firstPerson && firstPersonView.thirdPerson;
    if (thirdPerson !== this.thirdPersonFrame) this.setThirdPersonFrame(thirdPerson);
    // The eye is inside the rig, so the local body is hidden; its ground
    // contact shadow is drawn separately and stays.
    this.actorRoot.visible = !firstPerson || thirdPerson;
    if (firstPerson) {
      if (!thirdPerson) {
        this.mountRoot.visible = false;
        this.boatHull.visible = false;
      }
      this.playerRing.visible = false;
    }

    const reveal = cameraRevealCue((time - this.areaRevealStartedAt) / 1000, reducedMotion);
    const groundHeight = this.terrainRelief.heightAt(player.x, player.z);
    this.playerLight.position.y = 1.6 + groundHeight;
    const desiredTarget = new THREE.Vector3(player.x, groundHeight, player.z);
    if (this.landmarkBeacon && reveal.targetLead > 0) {
      const landmarkPosition = this.landmarkBeacon.root.getWorldPosition(new THREE.Vector3());
      const towardLandmark = landmarkPosition.sub(desiredTarget).setY(0);
      if (towardLandmark.lengthSq() > 0.001) desiredTarget.add(towardLandmark.normalize().multiplyScalar(reveal.targetLead));
    }
    this.cameraTarget.lerp(desiredTarget, 1 - Math.pow(0.001, deltaSeconds));
    const placementActive = presentation?.placement != null;
    const overworldOffset = elarisCameraOffset(placementActive
      ? { yawDegrees: this.cameraOrientation.yawDegrees, pitchDegrees: Math.max(72, this.cameraOrientation.pitchDegrees) }
      : this.cameraOrientation);
    const desiredCamera = this.cameraTarget.clone()
      .add(new THREE.Vector3(overworldOffset.x, overworldOffset.y + reveal.lift, overworldOffset.z));
    this.camera.position.lerp(desiredCamera, 1 - Math.pow(0.002, deltaSeconds));
    const desiredZoom = placementActive ? Math.min(0.88, reveal.zoom) : reveal.zoom;
    if (Math.abs(this.camera.zoom - desiredZoom) > 0.0005) {
      this.camera.zoom = THREE.MathUtils.lerp(this.camera.zoom, desiredZoom, 1 - Math.pow(0.0005, deltaSeconds));
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(this.cameraTarget);
    if (firstPerson) {
      // Position is the interpolated render pose itself, with no follow lag;
      // rotation is the look state itself, with no easing. The sun and the
      // shadow frustum follow the player through cameraTarget.
      this.cameraTarget.set(player.x, groundHeight, player.z);
      if (thirdPerson) {
        // Rigidly behind the head along the look ray: no follow lag either.
        const pivot = { x: player.x, y: groundHeight + THIRD_PERSON_PIVOT_HEIGHT + elevation, z: player.z };
        const clear = this.thirdPersonClearance(pivot, firstPersonView.look.yawDegrees, firstPersonView.look.pitchDegrees);
        const zoom = firstPersonView.thirdPersonZoom;
        // A zoom the player asked for applies at once; only recovering from
        // a wall eases out.
        if (zoom !== this.thirdPersonZoomFrame) {
          this.thirdPersonZoomFrame = zoom;
          this.thirdPersonDistance = thirdPersonPullIn(0, clear, Infinity, zoom);
        }
        this.thirdPersonDistance = thirdPersonPullIn(this.thirdPersonDistance, clear, deltaSeconds, zoom);
        const at = thirdPersonCameraPosition(
          pivot, firstPersonView.look.yawDegrees, firstPersonView.look.pitchDegrees,
          (x, z) => this.terrainRelief.heightAt(x, z), this.thirdPersonDistance,
        );
        this.firstPersonCamera.position.set(at.x, at.y, at.z);
      } else {
        this.firstPersonCamera.position.set(player.x, groundHeight + FIRST_PERSON_EYE_HEIGHT + elevation, player.z);
      }
      this.firstPersonCamera.rotation.set(
        THREE.MathUtils.degToRad(firstPersonView.look.pitchDegrees),
        THREE.MathUtils.degToRad(firstPersonView.look.yawDegrees),
        0,
      );
      if (!thirdPerson) {
        const onFoot = !riding && !boating && !levitating;
        this.firstPersonHands.update(firstPersonHandsFrame(this.state, presentation), {
          deltaSeconds, yaw: this.firstPersonCamera.rotation.y,
          speed: onFoot ? playerFrame.speed ?? 0 : 0, phase: playerFrame.phase ?? 0,
          sprinting: presentation?.sprinting === true,
          airborne: onFoot && presentation?.grounded === false,
        });
      }
    }
    // Batched neighbour trees thin out between the camera and the player.
    batchedTreeCutaway.player.value.set(player.x, groundHeight + 1, player.z);
    if (thirdPerson) batchedTreeCutaway.camera.value.copy(this.firstPersonCamera.position);
    else if (firstPerson) batchedTreeCutaway.camera.value.copy(batchedTreeCutaway.player.value);
    else batchedTreeCutaway.camera.value.copy(this.camera.position);
    this.lightPool.update(this.scene, player);
    this.placementRangeRing.visible = placementActive;
    this.challengeRing.update(questChallengeRing(this.state));
    this.questBeam.update(presentation?.questBeam ?? null, player);
    if (placementActive) this.placementRangeRing.position.set(player.x, 0.035, player.z);
    const batch = presentation?.batchPlacements ?? [];
    this.updatePlacementGhost(batch.length ? null : presentation?.placement ?? null);
    this.updateBatchAndShelter(batch, presentation?.shelterGuide ?? null);
    this.updateJourneyWaypoint(presentation?.journeyWaypoint ?? null);
    this.updateSelectionHighlight(presentation?.selection ?? null);
    // Cut away nearby ceiling panels in the overhead view so the player can
    // still see and edit the room. First person retains the solid underside.
    for (const building of this.state.buildings) {
      if (buildableById(building.definitionId).layer !== 'ceiling') continue;
      const root = this.entityVisuals.get(`building:${building.id}`)?.root;
      if (root) this.constructionArt.show(building.id, (firstPerson && !thirdPerson) || placementActive || presentation?.selection != null
        || Math.hypot(root.position.x - player.x, root.position.z - player.z) > 2.5);
    }
    // A sync still in progress writes the batches itself when it ends.
    if (!this.world.entitySync) this.constructionArt.sync();
    this.updateTargetStatus(activeTarget);
    this.updateFocusRing(time / 1000, activeTarget);
    this.updateAmbientMotion(time, reducedMotion, activeTarget,deltaSeconds);
    this.updateDoorSwings(player.x, player.z, deltaSeconds, reducedMotion);
    this.constructionArt.effects.update(player.x,player.z,this.camera,time,deltaSeconds,reducedMotion);
    const insideRoom = this.updateTownRooms(player, firstPerson,
      activeTarget?.kind === 'town-hotspot' ? activeTarget.id : null, time, deltaSeconds, reducedMotion, thirdPerson);
    this.syncRaiders(time, deltaSeconds, reducedMotion);
    this.syncStatusMarkers(time, reducedMotion);
    this.syncHollowShards();
    if (this.state.currentArea.key === SOUTHWATCH_VAULT.instance.key) {
      const lane = this.worldRoot.getObjectByName('dungeon.breaker-warning');
      const breaker = this.state.raiders.find(raider => raider.id === SOUTHWATCH_BREAKER.id);
      if (lane) {
        lane.visible = false;
        if (breaker?.chargeOriginX !== undefined && breaker.chargeOriginY !== undefined
          && breaker.strikeX !== undefined && breaker.strikeY !== undefined) {
          const from = worldToThree(breaker.chargeOriginX, breaker.chargeOriginY);
          const to = worldToThree(breaker.strikeX, breaker.strikeY);
          const dx = to.x - from.x;
          const dz = to.z - from.z;
          lane.position.set((from.x + to.x) / 2, .03, (from.z + to.z) / 2);
          lane.rotation.y = Math.atan2(dx, dz);
          lane.scale.z = Math.hypot(dx, dz);
          lane.visible = true;
        }
      }
    }
    this.syncWorkerCreatures(time, reducedMotion);
    this.syncFollowerCreatures(time,deltaSeconds,pose,reducedMotion,presentation?.gatherAssistance,presentation?.playerAction);
    this.syncArcaneStrikes(reducedMotion);
    const bossWarning = dungeonForInstance(this.state.currentArea.key)?.boss
      ? this.worldRoot.getObjectByName('dungeon.boss-warning') : undefined;
    if (bossWarning) {
      const bossId = dungeonBossId(this.state.currentArea.key);
      const slam = this.state.wildCreatures.find(creature => creature.id === bossId)?.bossSlam;
      bossWarning.visible = !!slam;
      if (slam) {
        bossWarning.position.set(slam.x / TILE_SIZE, .025, slam.y / TILE_SIZE);
        for (const mark of bossWarning.children) {
          if (mark.userData.coreWarning !== undefined) mark.visible = mark.userData.coreWarning === (slam.core === true);
        }
      }
    }
    this.syncSpellImpacts(reducedMotion);
    const flights = this.updateArrows(deltaSeconds, reducedMotion);
    this.updateCombatEffects(presentation,time,reducedMotion,flights);
    this.entrance?.update(time, reducedMotion);
    const waystone = this.world.waystone;
    fountainTime.value = reducedMotion ? 0 : time / 1000;
    if (waystone) animateWaystoneMonument(waystone, time, reducedMotion);
    this.vegetation?.update(player.x, player.z, this.performanceMode ? 0 : firstPerson ? 2 : 1);
    updateTreeWind(time, reducedMotion);
    updateUnderstory(time, reducedMotion);
    surfaceMotion.update(time, reducedMotion, player.x, player.z,
      !airborne && !boating && !levitating && elevation < .35,
      airborne && (this.state.player.verticalVelocity ?? 0) < -20, boating,
      this.fishingLine.bobberPosition, fishingSession?.stage);
    // Nothing stands between an eye-level camera and the player.
    // Third person fades buildings and trees between the camera and the player.
    if (!firstPerson) this.updateOccluders(player, deltaSeconds, insideRoom?.shell ?? null);
    else if (thirdPerson) this.updateOccluders(player, deltaSeconds, insideRoom?.shell ?? null, this.firstPersonCamera.position);
    // Sample exposure before shading so entering shelter clears the overlay,
    // sky and water together, including instant reduced-motion transitions.
    this.updateDangerOverlay(time, deltaSeconds, reducedMotion);
    this.updateAtmosphere(time, reducedMotion);
    if (firstPerson && !thirdPerson) {
      this.firstPersonHands.lightFrom(this.hemisphere, this.sun, this.firstPersonCamera, this.roomLight);
    }
    if (firstPerson && this.scene.fog instanceof THREE.Fog) {
      // Pulled in so the edge of the loaded area is never visible; a denser
      // danger fog still wins. The clear colour already equals the fog's.
      // A flyer crosses that height all the time, so the fog stays put for them.
      const naturalVista = presentation?.flying !== true && (this.state.currentArea.key === HIGHLAND_TRIAL_AREA
        || import.meta.env.DEV && isBasin(this.state.currentArea.key)
        || this.state.currentArea.theme === 'mountain' && isWildernessArea(this.state.currentArea)
        || (this.state.currentArea.key === SILVERFALL.areaKey || isWildernessArea(this.state.currentArea)) && elevation >= 4.4)
        && survivalSchedule(this.state).phase === 'safe';
      this.scene.fog.near = Math.min(this.scene.fog.near, naturalVista ? 28 : FIRST_PERSON_FOG_NEAR);
      this.scene.fog.far = Math.min(this.scene.fog.far, naturalVista ? 76 : FIRST_PERSON_FOG_FAR);
    }
    // Wisps only for the poison front, outdoors, and not on performance graphics
    // (the close haze above still carries the look there for free).
    const front = this.dangerThreat === 'fog' ? this.poisonVisualStrength() : 0;
    const mistStrength = !this.performanceMode && !insideRoom && !this.state.templeInstance ? front : 0;
    this.poisonMist.update(mistStrength, player, PLAYER_Y + elevation, this.activeCamera(), reducedMotion ? 0 : time / 1000);
    // Borrow the existing gust and density controls without opening the eye.
    const snowWind = this.globeRoom.keeperEye + front * (this.performanceMode ? .4 : .65);
    const snowLight = (.35 + .65 * this.globeRoom.dayMix) * this.globeRoom.brightness * (1 + .3 * this.globeRoom.keeperEye);
    this.globeSnow.update(
      this.woodlandSky.globe && this.woodlandSky.mesh.visible && !insideRoom,
      this.firstPersonCamera,
      snowWind,
      snowLight + front * (.95 - snowLight),
      reducedMotion ? 0 : deltaSeconds,
      reducedMotion ? 0 : time / 1000,
      this.renderer.domElement.height,
    );
    this.updatePurifierProtection(time, presentation);
    this.harvestDebris.update(deltaSeconds, reducedMotion);
    this.updateParticles(deltaSeconds);
    this.finish.focus.x = player.x; this.finish.focus.z = player.z;
    this.dressWorldRelief();
    this.shadowCadence.tick(time);
    const camera = this.activeCamera();
    camera.updateMatrixWorld();
    this.world.townsfolk?.update(time, camera, player, this.state,
      this.compactCrowd,
      this.performanceMode, reducedMotion, !!insideRoom);
    this.contactShadows.update(this.state, this.workerRoot.children, pose, this.creatureRigs.values(),
      this.world.townsfolk?.instances, this.raiderVisuals.values(), this.mountSpecies, this.playerRoot.quaternion);
    const neighbour = this.shownNeighbour;
    this.world.terrainVisibility.update(camera, this.world.origin, this.performanceMode,
      this.state.currentArea.key === '1,0' ? this.world.vegetation?.root : undefined);
    neighbour?.terrainVisibility.update(camera, neighbour.origin, this.performanceMode,
      neighbour.view?.currentArea.key === '1,0' ? neighbour.vegetation?.root : undefined);
    // Cull for this draw only. Targeting and animation still see every rig.
    try {
      if (this.performanceMode) {
        this.world.terrainVisibility.hideOffscreenWildlife(this.creatureRigs.values());
        neighbour?.terrainVisibility.hideOffscreenWildlife(neighbour.creatureRigs.values());
      }
      this.finish.render();
    } finally {
      if (this.performanceMode) {
        this.world.terrainVisibility.restoreWildlife();
        neighbour?.terrainVisibility.restoreWildlife();
      }
    }
    this.dressDrawnStragglers();
    // Pointer raycasts between renders must see the full gameplay surface.
    this.reliefGround?.geometry.setDrawRange(0, Infinity);
  }

  /**
   * How far the third-person camera can back away from the pivot before a
   * wall, fence, town building or placed structure would stand between it and
   * the player. Only nearby solid things are tested, never grass or trees
   * (trees fade instead), so it stays cheap enough for every frame.
   */
  private thirdPersonClearance(pivot: { x: number; y: number; z: number }, yawDegrees: number, pitchDegrees: number): number {
    const distance = firstPersonView.thirdPersonZoom;
    const reach = distance + 1;
    const blockers: THREE.Object3D[] = [], soon: THREE.Object3D[] = [];
    // Natural landforms have real slopes: a downhill-facing shoulder camera can
    // otherwise sit inside the uphill rock behind the player.
    const terrainMeshes = ['highland.slate-ridge.rock', 'highland.limestone-mesa.rock', 'highland.rust-crags.rock'];
    if (this.state.currentArea.key === '-3,0') terrainMeshes.push('landmark.cinder-quarry.rock', 'landmark.cinder-quarry.carved');
    for (const name of terrainMeshes) {
      const landform = this.worldRoot.getObjectByName(name) as THREE.Mesh | undefined;
      if (!landform?.isMesh) continue;
      if (!landform.geometry.boundingBox) landform.geometry.computeBoundingBox();
      const local = landform.worldToLocal(new THREE.Vector3(pivot.x, pivot.y, pivot.z));
      const bounds = landform.geometry.boundingBox!;
      const away = Math.hypot(Math.max(bounds.min.x - local.x, 0, local.x - bounds.max.x),
        Math.max(bounds.min.z - local.z, 0, local.z - bounds.max.z));
      if (away < reach + THIRD_PERSON_MEASURE_AHEAD) soon.push(landform);
      if (away < reach) blockers.push(landform);
    }
    for (const entry of this.townRooms) {
      const f = entry.room.building.footprint;
      const dx = Math.max(f.tileX - pivot.x, 0, pivot.x - (f.tileX + f.tilesWide));
      const dz = Math.max(f.tileY - pivot.z, 0, pivot.z - (f.tileY + f.tilesHigh));
      const away = Math.hypot(dx, dz);
      if (away > reach + THIRD_PERSON_MEASURE_AHEAD) continue;
      const parts = entry.ready && entry.room.root.visible ? [entry.shell, entry.room.root] : [entry.shell];
      soon.push(...parts);
      if (away <= reach) blockers.push(...parts);
    }
    measureAhead(soon);
    for (const building of this.state.buildings) {
      const root = this.entityVisuals.get(`building:${building.id}`)?.root;
      if (root?.visible && Math.hypot(root.position.x - pivot.x, root.position.z - pivot.z) < reach + 2) blockers.push(root);
    }
    blockers.push(...this.constructionArt.ceilingsNear(pivot.x, pivot.z, reach));
    // Town buildings without a walk-in room (the market stalls, say) are
    // fading occluders; they still stop the camera.
    const at = new THREE.Vector3();
    for (const occluder of this.occluders) {
      if (occluder.scope !== 'world') continue;
      occluder.object.getWorldPosition(at);
      if (Math.hypot(at.x - pivot.x, at.z - pivot.z) < reach + occluder.radius) blockers.push(occluder.object);
    }
    if (!blockers.length) return distance;
    // Rays from the pivot to where the camera would be and to four points
    // around it, so an eave or wall just beside the lens counts as well as
    // one straight behind. Each hit is turned back into zoom units: the
    // fraction of the way along its ray times the zoom distance.
    const offset = thirdPersonCameraOffset(yawDegrees, pitchDegrees, distance);
    const origin = new THREE.Vector3(pivot.x, pivot.y, pivot.z);
    const camera = origin.clone().add(new THREE.Vector3(offset.x, offset.y, offset.z));
    const yaw = THREE.MathUtils.degToRad(yawDegrees);
    const pitch = THREE.MathUtils.degToRad(pitchDegrees);
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const up = new THREE.Vector3(Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch));
    const margin = THIRD_PERSON_LENS_MARGIN;
    const targets = [camera,
      camera.clone().addScaledVector(right, margin), camera.clone().addScaledVector(right, -margin),
      camera.clone().addScaledVector(up, margin), camera.clone().addScaledVector(up, -margin)];
    return distance * clearFraction(origin, targets, 0.2, blockers);
  }

  /** Hands belong to the eye view only; leaving third person clears its occluder fades. */
  private setThirdPersonFrame(enabled: boolean): void {
    this.thirdPersonFrame = enabled;
    const hands = this.firstPersonFrame && !enabled;
    this.firstPersonHands.setVisible(hands);
    this.finish.setForegroundEnabled(hands);
    if (!enabled) this.resetOccluders();
  }

  private resetOccluders(): void {
    for (const occluder of this.occluders) {
      occluder.opacity = 1;
      occluder.materials.forEach((material, index) => {
        material.opacity = occluder.baseOpacity[index]!;
        material.depthWrite = true;
      });
    }
  }

  /** Swap the composer's camera and undo occluder fades when first person starts or ends. */
  private setFirstPersonFrame(enabled: boolean): void {
    this.firstPersonFrame = enabled;
    const hands = enabled && !this.thirdPersonFrame;
    this.firstPersonHands.setVisible(hands);
    this.finish.setForegroundEnabled(hands);
    this.woodlandSky.mesh.visible = enabled;
    // Existing labels and labels created later both follow the active view.
    this.scene.traverse(child => { if (child.userData.worldLabel) child.visible = !enabled; });
    this.lookPointer = null;
    this.finish.setCamera(enabled ? this.firstPersonCamera : this.camera);
    if (enabled) this.resetOccluders();
  }

  /** The overworld rig's heading: the direction of travel under free movement. */
  private facingAngle(): number {
    return this.travelAngle;
  }

  private updateTravelAngle(x: number, z: number, time: number): void {
    const facing = this.state.player.facing;
    if (!this.travelAnchor) {
      this.travelAnchor = { x, z };
      this.travelAngle = this.facingAngleFor(facing);
      this.travelFacing = facing;
      return;
    }
    const dx = x - this.travelAnchor.x;
    const dz = z - this.travelAnchor.z;
    const distance = Math.hypot(dx, dz);
    if (distance >= 3) {
      // A teleport (respawn, area entry, door) is not a direction of travel.
      this.travelAnchor = { x, z };
    } else if (distance > 0.04) {
      this.travelAngle = Math.atan2(dx, dz);
      this.travelAnchor = { x, z };
      this.travelMovedAt = time;
    }
    // Third person: once the character stops, it turns to face where the
    // crosshair points (playerRoot eases the turn).
    const thirdPerson = firstPersonView.active && firstPersonView.thirdPerson;
    if (thirdPerson && time - this.travelMovedAt > 150) {
      const look = groundForward(firstPersonView.look.yawDegrees);
      this.travelAngle = Math.atan2(look.x, look.y);
    }
    // Facing that changes while standing still (pushing into a wall, a d-pad
    // tap that was blocked) still turns the character to that side.
    if (facing !== this.travelFacing) {
      this.travelFacing = facing;
      if (time - this.travelMovedAt > 150 && !thirdPerson) {
        this.travelAngle = this.facingAngleFor(facing);
      }
    }
  }

  private facingAngleFor(facing: GameState['player']['facing']): number {
    switch (facing) {
      case 'up': return Math.PI;
      case 'down': return 0;
      case 'left': return -Math.PI / 2;
      case 'right': return Math.PI / 2;
    }
  }

  private addModel(
    parent: THREE.Group,
    key: ModelAssetKey,
    position: { x: number; y: number; z: number },
    rotationY = 0,
    targetHeight?: number,
    tint?: number,
    scale?: { x: number; y: number; z: number },
  ): Promise<THREE.Group> {
    const revision = this.worldRevision;
    const slot = this.world;
    const options = targetHeight === undefined && tint === undefined
      ? {}
      : { ...(targetHeight === undefined ? {} : { targetHeight }), ...(tint === undefined ? {} : { tint }) };
    return this.models.instantiate(key, options).then((model) => {
      let ancestor: THREE.Object3D = parent;
      while (ancestor.parent) ancestor = ancestor.parent;
      // A slot built ahead is not in the scene yet; its group is the root.
      if (revision !== this.worldRevision || (ancestor !== this.scene && ancestor !== slot.group)) {
        this.disposeObject(model);
        return model;
      }
      model.position.set(position.x, position.y, position.z);
      model.rotation.y = rotationY;
      if (scale) model.scale.set(scale.x, scale.y, scale.z);
      parent.add(model);
      model.userData.modelAssetInstance = true;
      slot.modelCount += 1;
      return model;
    }).catch((error: unknown) => {
      console.warn(`[3d] Unable to load ${key}; keeping procedural fallback.`, error);
      return new THREE.Group();
    });
  }

  private registerOccluder(
    object: THREE.Object3D,
    radius: number,
    materials: readonly THREE.Material[],
    minimumOpacity: number,
    scope: SceneOccluder['scope'],
    slot: WorldSlot = this.world,
  ): void {
    if (materials.length === 0) return;
    for (const material of materials) { material.transparent = true; material.forceSinglePass = true; }
    slot.occluders.push({
      object,
      radius,
      minimumOpacity,
      materials,
      baseOpacity: materials.map((material) => material.opacity),
      opacity: 1,
      scope,
    });
  }

  private updateOccluders(player: { x: number; z: number }, deltaSeconds: number, exempt: THREE.Object3D | null = null,
    from: THREE.Vector3 = this.camera.position): void {
    const camera = { x: from.x, z: from.z };
    const easing = 1 - Math.pow(0.001, deltaSeconds);
    const worldPosition = new THREE.Vector3();
    for (const occluder of this.occluders) {
      occluder.object.getWorldPosition(worldPosition);
      // The building the player is inside is cut away instead of faded.
      const blocked = occluder.object !== exempt && isGroundOccluder(worldPosition, occluder.radius, camera, player);
      const desired = blocked ? occluder.minimumOpacity : 1;
      occluder.opacity += (desired - occluder.opacity) * easing;
      for (let index = 0; index < occluder.materials.length; index += 1) {
        const material = occluder.materials[index]!;
        material.opacity = occluder.baseOpacity[index]! * occluder.opacity;
        material.depthWrite = occluder.opacity > 0.86;
      }
    }
  }

  private updateAtmosphere(time: number, reducedMotion: boolean): void {
    const timer = survivalSchedule(this.state);
    const lightingTimer = timer.phase === 'safe' && this.dangerFogStrength > 0
      ? { ...timer, threat: this.dangerThreat } : timer;
    const cue = atmosphereCue(lightingTimer, this.state.gameBalance.raid.safePhaseSeconds, this.dangerFogStrength, this.poisonVisualStrength(), this.woodlandSky.globe);
    this.world.stillwater?.update(this.state, timer.phase, cue.safeProgress, time / 1000, reducedMotion);
    const pulse = reducedMotion ? 0 : Math.sin(time * 0.00018) * 0.055;
    const palette = this.regionPalette();
    // A danger night takes most of the sky: the horizon (and so the distance
    // haze that fades into it) wears the event's own colour.
    const tintWeight = 0.16 + cue.twilight * 0.42 + cue.night * 0.72;
    const sky = new THREE.Color(palette.sky).lerp(new THREE.Color(cue.skyTint), tintWeight);
    const clearDay = (1 - cue.night) * (1 - cue.twilight);
    sky.lerp(CLEAR_HORIZON, .32 * clearDay);
    const inCave = !!dungeonForInstance(this.state.currentArea.key);
    const outdoors = !this.state.templeInstance && !inCave;
    const daylight = riverLook && outdoors ? clearDay : 0;
    this.woodlandSky.mesh.visible = outdoors;
    const horizontal = Math.cos(cue.sunElevation);
    this.sunDirection.set(-Math.sin(cue.sunYaw)*horizontal, Math.sin(cue.sunElevation), -Math.cos(cue.sunYaw)*horizontal);
    // Move the existing key light and reflected environment together. The
    // chamber rigs keep their fixed direction and never receive sun glitter.
    if (outdoors) {
      this.lightOffset.copy(cue.night >= .5 ? MOON_DIRECTION : this.sunDirection).multiplyScalar(SUN_OFFSET.length());
    } else this.lightOffset.copy(SUN_OFFSET);
    this.scene.environmentRotation.y = this.environmentRotation + REFERENCE_AZIMUTH
      - Math.atan2(this.lightOffset.z, this.lightOffset.x);
    updateStyledWater(time, reducedMotion, sky, outdoors ? this.sunDirection : undefined,
      cue.twilight, this.dangerFogStrength);
    // The Whiteout (globe) whitens the sky for everyone, sheltered or not: a
    // player in purified air still sees white through a doorway. Only the
    // close haze, wisps and screen tint follow exposure. The old poison sky
    // (globe off) still clears in shelter.
    const skyEventStrength = this.dangerThreat === 'fog' && !this.woodlandSky.globe
      ? this.poisonVisualStrength() : this.dangerFogStrength;
    // Inside the globe the distance fades into the Far Room's haze, not open
    // sky. The lighting below keeps using `sky`.
    const haze = this.woodlandSky.globe
      ? globeHazeColor(this.globeHaze, cue.night, cue.twilight, this.dangerThreat, skyEventStrength, true)
      : sky;
    this.scene.background = haze;
    this.woodlandSky.update(
      this.firstPersonCamera,
      haze,
      cue.night,
      this.dangerThreat,
      skyEventStrength,
      reducedMotion ? 0 : time / 1000,
      this.sunDirection, cue.twilight,
    );
    this.globeRoom = globeRoomCue(cue.night, cue.twilight, this.dangerThreat, skyEventStrength);
    this.woodlandSky.updateGlobe(this.state.currentArea.x, this.state.currentArea.y, this.globeRoom);
    this.woodlandSky.setGlobeCrack(globeCrackStage(this.state));
    this.woodlandSky.setPaneWriting(outdoors ? paneWritingNow(this.state) : null);
    this.globeRim.update(this.woodlandSky.globe && outdoors, this.state.currentArea.x, this.state.currentArea.y,
      this.cameraTarget, this.performanceMode);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(haze);
      const fogScale=REGIONAL_ART[this.state.currentArea.theme].fogScale;
      this.scene.fog.near = cue.fogNear*fogScale*(1+.18*daylight);
      this.scene.fog.far = cue.fogFar*fogScale*(1+.09*daylight);
    }
    this.renderer.toneMappingExposure = cue.exposure * AGX_EXPOSURE_SCALE;
    const skyIntensity = .30 - cue.night * .24 - cue.twilight * .09;
    const handover = outdoors ? THREE.MathUtils.smoothstep(Math.abs(cue.night - .5), .04, .35) : 1;
    this.scene.environmentIntensity = skyIntensity * handover * this.environmentScale;
    this.sun.color.setHex(cue.sunColor);
    this.fill.color.setHex(cue.fillColor);
    this.sun.intensity = cue.sunIntensity * (1 + pulse * .35) * DAYLIGHT_SUN_SCALE * (1+.13*daylight);
    this.hemisphere.intensity = cue.hemisphereIntensity * DAYLIGHT_AMBIENT_SCALE * (1-.15*daylight);
    this.hemisphere.color.copy(sky).lerp(SKY_BOUNCE, .28).lerp(COOL_SHADE, clearDay * .38 + cue.twilight * .52);
    this.sun.color.lerp(WARM_SUN, clearDay * .45);
    this.hemisphere.groundColor.set(palette.ground).multiplyScalar(0.48 + cue.night * 0.16);
    this.fill.intensity = (cue.fillIntensity - pulse * 0.35)*(1-.24*daylight);
    this.playerLight.intensity = 0.28 + cue.twilight * 0.48 + cue.night * 1.08;
    snapSunToTexels(this.sun, this.cameraTarget, this.lightOffset);
    if (this.state.templeInstance || inCave) {
      const airTemple = this.state.templeInstance?.templeId === 'air';
      const element = this.state.templeInstance?.templeId;
      const chamberSky = new THREE.Color(inCave ? 0x101b23 : airTemple ? 0x283449
        : element === 'fire' ? 0x48251e : element === 'water' ? 0x143448 : 0x152734);
      this.scene.background=chamberSky;
      if(this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.copy(chamberSky);this.scene.fog.near=airTemple ? 18 : 9;this.scene.fog.far=airTemple ? 78 : element === 'earth' ? 38 : 54;
      }
      this.hemisphere.color.setHex(airTemple ? 0xd9e4fa : element === 'fire' ? 0xffccb1
        : element === 'water' || inCave ? 0xb6def5 : 0xaddff9);this.hemisphere.groundColor.setHex(airTemple ? 0x3a4054 : element === 'earth' ? 0x5d4852 : 0x384b3d);
      this.hemisphere.intensity=1.25;this.sun.intensity=.65;this.fill.intensity=.45;
      this.sun.color.setHex(airTemple ? 0xf2e8d6 : 0xf0d6a3);this.renderer.toneMappingExposure=1.15*AGX_EXPOSURE_SCALE;
    }
    if (inCave && hollowSite(dungeonForInstance(this.state.currentArea.key)!)) {
      const motes=this.worldRoot.getObjectByName('hollow.motes');
      if(motes) {
        motes.visible=!this.performanceMode;
        motes.position.y=reducedMotion?0:Math.sin(time*.00053)*.24;
        motes.position.x=reducedMotion?0:Math.sin(time*.00029)*.37;
      }
      if(this.scene.fog instanceof THREE.Fog){
        this.scene.fog.near=3.5;this.scene.fog.far=33;
        this.scene.fog.color.setHex(0x19303a);
      }
      this.hemisphere.intensity=1.02;
      this.fill.intensity=.32;
      this.playerLight.intensity=1.45;
    }
    this.updateLandmarkBeacon(time, reducedMotion, cue.night + cue.twilight * 0.3);
    this.syncFieldSiteCrates();
  }

  /**
   * How much of the poison front the player should see and feel: the danger
   * fade scaled by the same eased exposure as the screen tint. Inside purified
   * air the murk sky, green haze and wisps all fall away, so shelter reads as
   * safe; stepping out lets them roll back in.
   */
  private poisonVisualStrength(): number {
    const exposure = this.exposureStrength * this.exposureStrength * (3 - 2 * this.exposureStrength);
    return this.dangerFogStrength * exposure;
  }

  private updateLandmarkBeacon(time: number, reducedMotion: boolean, darkness: number): void {
    const beacon = this.landmarkBeacon;
    if (!beacon) return;
    const pulse = reducedMotion ? 0 : Math.sin(time * 0.0014) * 0.16;
    beacon.beamMaterial.opacity = beacon.baseOpacity + darkness * 0.15 + pulse * 0.035;
    const haloMaterial = beacon.halo.material as THREE.MeshBasicMaterial;
    haloMaterial.opacity = 0.42 + darkness * 0.34 + pulse * 0.18;
    const scale = 1 + pulse * 0.16;
    beacon.halo.scale.setScalar(scale);
    if (!reducedMotion) beacon.root.rotation.y = time * 0.00008;
  }

  /**
   * Advance the danger fade and lay the exposure tint over the screen.
   *
   * The world itself (sky, light, haze) wears the event everywhere. The tint is
   * one flat full-screen layer — slight at the centre, deeper at the edges — and
   * it answers a single question: can the threat reach the player right now?
   * Nothing is projected or cut out per frame, so walking never makes the
   * ground flicker.
   */
  private updateDangerOverlay(
    time: number,
    deltaSeconds: number,
    reducedMotion: boolean,
  ): void {
    const timer = survivalSchedule(this.state);
    const active = timer.phase === 'danger' && !dungeonForInstance(this.state.currentArea.key);
    if (timer.phase === 'danger') this.dangerThreat = timer.threat;
    const fadeSeconds = active ? DANGER_FOG_FADE_IN_SECONDS : DANGER_FOG_FADE_OUT_SECONDS;
    this.dangerFogStrength = THREE.MathUtils.clamp(
      reducedMotion ? Number(active)
        : this.dangerFogStrength + (active ? deltaSeconds : -deltaSeconds) / fadeSeconds,
      0,
      1,
    );

    if (!active) {
      this.playerExposed = false;
    } else if (time - this.lastExposureCheckAt > EXPOSURE_CHECK_MS) {
      this.lastExposureCheckAt = time;
      this.playerExposed = playerExposedTo(this.state, this.dangerThreat);
    }
    const tintFade = this.playerExposed ? EXPOSURE_TINT_FADE_IN_SECONDS : EXPOSURE_TINT_FADE_OUT_SECONDS;
    this.exposureStrength = reducedMotion ? Number(this.playerExposed) : THREE.MathUtils.clamp(
      this.exposureStrength + (this.playerExposed ? deltaSeconds : -deltaSeconds) / tintFade,
      0,
      1,
    );

    if (this.tintThreat !== this.dangerThreat) {
      this.tintThreat = this.dangerThreat;
      const style = DANGER_PRESENTATION[this.dangerThreat];
      this.dangerOverlay.style.background = `radial-gradient(ellipse 75% 70% at 50% 52%, ${
        colorCss(style.tintColor, style.tintCenterAlpha)} 0%, ${
        colorCss(style.tintColor, style.tintCenterAlpha)} 35%, ${
        colorCss(style.tintColor, style.tintEdgeAlpha)} 100%)`;
    }
    // Eased so the hue settles in rather than snapping, and written only when
    // it visibly changes so a steady tint costs the compositor nothing.
    const eased = this.exposureStrength * this.exposureStrength * (3 - 2 * this.exposureStrength);
    const opacity = Math.round(eased * this.dangerFogStrength * 200) / 200;
    if (opacity !== this.tintOpacity) {
      this.tintOpacity = opacity;
      this.dangerOverlay.style.opacity = String(opacity);
    }
  }

  private maybeSpawnCreatureTrace(id: string, rig: CreatureRig, time: number): void {
    // Keep ambient flourishes near the player; distant wildlife still animates.
    const dx = rig.root.position.x - this.playerRoot.position.x;
    const dz = rig.root.position.z - this.playerRoot.position.z;
    if (dx * dx + dz * dz > 24 * 24 || this.particles.length >= 72) return;
    const speciesId = rig.root.userData.speciesId as SpeciesId | undefined;
    if (!speciesId) return;
    const style = creatureTraceStyle(speciesId);
    const lastAt = this.lastCreatureTraceAt.get(id) ?? Number.NEGATIVE_INFINITY;
    if (time - lastAt < style.intervalMs) return;
    this.lastCreatureTraceAt.set(id, time);
    const phase = Number(rig.root.userData.idlePhase ?? 0) + time * 0.001;
    const geometry = style.shape === 'sprout'
      ? new THREE.ConeGeometry(0.055, 0.24, 5)
      : style.shape === 'pebble'
        ? new THREE.OctahedronGeometry(0.1, 0)
        : style.shape === 'petal'
          ? new THREE.SphereGeometry(0.085, 6, 4)
          : new THREE.TetrahedronGeometry(0.1, 0);
    const material = new THREE.MeshBasicMaterial({
      color: style.color,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const trace = new THREE.Mesh(geometry, material);
    trace.name = `creature-trace.${style.shape}`;
    trace.position.set(
      rig.root.position.x + Math.cos(phase) * 0.42,
      style.shape === 'sprout' ? 0.12 : 0.1,
      rig.root.position.z + Math.sin(phase) * 0.42,
    );
    if (style.shape === 'petal' || style.shape === 'leaf') trace.scale.set(1.55, 0.45, 0.72);
    trace.rotation.set(phase * 0.3, phase, phase * 0.17);
    this.feedbackRoot.add(trace);
    this.particles.push({
      mesh: trace,
      velocity: new THREE.Vector3(Math.cos(phase) * 0.05, style.shape === 'pebble' ? 0.12 : 0.035, Math.sin(phase) * 0.05),
      age: 0,
      lifetime: style.shape === 'sprout' ? 1.65 : 1.15,
      gravity: style.shape === 'pebble' ? 0.16 : 0,
      spinX: style.shape === 'petal' ? 1.8 : 0.35,
      spinZ: style.shape === 'leaf' ? 2.4 : 0.5,
      scaleFrom: 0.5,
      scaleTo: style.shape === 'sprout' ? 1.15 : 0.72,
      baseScale: trace.scale.clone(),
    });
  }

  /** A uniform floor preview has no rings, domes or danger-phase pulsing. */
  private updatePurifierProtection(time: number, presentation: ThreePresentationState | null): void {
    const placement = presentation?.placement ?? null;
    const inspectedId = presentation?.inspectedBuildingId ?? null;
    // Closing inspection or entering another placement mode hides coverage immediately.
    const active = placement ? placement.definitionId === 'air-purifier' && placement.valid : inspectedId !== null;
    this.protectionRoot.visible = active;
    if (!active) {
      this.protectionRequest = '';
      return;
    }
    const request = placement ? `${placement.tileX},${placement.tileY}` : inspectedId!;
    if (request === this.protectionRequest && time - this.lastProtectionSyncAt < DANGER_MASK_REFRESH_MS) return;
    this.protectionRequest = request;
    this.lastProtectionSyncAt = time;
    const rects = purifierCoveragePreview(
      this.state, placement, inspectedId,
    );
    const signature = rects.map((rect) =>
      `${rect.tileX},${rect.tileY},${rect.tilesWide},${rect.tilesHigh}`).join('|');
    if (signature === this.protectionSignature) return;
    this.protectionSignature = signature;
    this.clearGroup(this.protectionRoot);
    for (const rect of rects) {
      const material = new THREE.MeshBasicMaterial({
        color: PROTECTION_HIGHLIGHT_COLOR,
        transparent: true,
        opacity: PROTECTION_HIGHLIGHT_ALPHA,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const highlight = new THREE.Mesh(new THREE.PlaneGeometry(rect.tilesWide, rect.tilesHigh), material);
      highlight.name = `purifier-coverage.${rect.tileX}.${rect.tileY}`;
      highlight.rotation.x = -Math.PI / 2;
      highlight.position.set(rect.tileX + rect.tilesWide / 2, 0.075, rect.tileY + rect.tilesHigh / 2);
      this.protectionRoot.add(highlight);
    }
  }

  private clearGroup(group: THREE.Group): void {
    for (const child of [...group.children]) {
      group.remove(child);
      this.disposeObject(child);
    }
  }

  private disposeObject(object: THREE.Object3D): void {
    object.traverse((child) => {
      if (child instanceof THREE.Sprite) {
        child.material.map?.dispose();
        child.material.dispose();
        return;
      }
      if (child instanceof THREE.Points) {
        child.geometry.dispose();
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) material.dispose();
        return;
      }
      if(child instanceof THREE.Line){child.geometry.dispose();
        for(const material of Array.isArray(child.material)?child.material:[child.material])material.dispose();return;}
      if (!(child instanceof THREE.Mesh)) return;
      child.customDepthMaterial?.dispose();child.customDistanceMaterial?.dispose();
      if (child instanceof THREE.InstancedMesh) child.dispose();
      if (child instanceof THREE.SkinnedMesh) child.skeleton.dispose();
      if (!child.userData.sharedModelGeometry) child.geometry.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        const owned=material.userData.ownedTextures as THREE.Texture[]|undefined;
        if(owned)for(const texture of owned)texture.dispose();
        if (!child.userData.sharedModelTextures && 'map' in material && material.map instanceof THREE.Texture) material.map.dispose();
        material.dispose();
      }
    });
  }
}

/**
 * Burn a finished building shell down in place: soot every surface, kill any
 * light it was casting. Broken arena rails are assembled separately.
 * Working on the assembled group means a ruin needs no second set of models.
 */
function applyRuinAppearance(group: THREE.Object3D): void {
  group.traverse((child) => {
    if (child instanceof THREE.Light) {
      child.intensity = 0;
      return;
    }
    if (!(child instanceof THREE.Mesh)) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    child.material = materials.map((material) => {
      const ruined = material.clone() as THREE.MeshStandardMaterial;
      if (ruined.color) ruined.color.setHex(0x4b4038);
      if (ruined.emissive) ruined.emissive.setHex(0x000000);
      ruined.roughness = 1;
      return ruined;
    });
    if (!Array.isArray(child.material)) return;
    if (child.material.length === 1) child.material = child.material[0]!;
  });
}

function colorCss(color: number, alpha = 1): string {
  const red = (color >> 16) & 0xff;
  const green = (color >> 8) & 0xff;
  const blue = color & 0xff;
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}
