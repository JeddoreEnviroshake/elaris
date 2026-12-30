import { createFlightState, FLIGHT_LOW_SHARE, FLIGHT_REST_SHARE, flightAllowed, flightStaminaMax } from '../simulation/flight';
import { FlightControls, flightTestMount } from '../ui/flightTest';
import { creatureDefinition } from '../content/creatures';
import { itemWord } from '../content/townSupplies';
import { takeHammerHit, takeSealBreak } from '../simulation/earthKeepers';
import { castSelectedMagic } from '../simulation/magicAbilities';
import { commissionTitle, isCommissionReady } from '../simulation/commissions';
import { boltBalance, isLevitating, magicAbility, castingMagic, drawnWand, selectMagicSlot } from '../simulation/magicStatus';
import { pushVisual, takeSpellHits, takeSpellReactions } from '../simulation/spellAreas';
import { SPELL_REACTIONS } from '../content/spellReactions';
import { PracticeReadout } from '../presentation/practiceReadout';
import { spellStatusesOn } from '../simulation/spellStatus';
import { MASTERWORKS, masterworkFor, masterworkSummary } from '../content/masterworks';
import { takeMasterworkDiscoveries } from '../simulation/grimoire';
import { runeRangePx, takeRuneEvents } from '../simulation/runes';
import { cycleWand, takeWandEvents } from '../simulation/wands';
import { comboModifiers, type PacketSpell } from '../simulation/spellPacket';
import { takeSpellLevelUps } from '../simulation/spellMastery';
import { CAST_COLORS, isAreaSpell } from '../content/spells';
import { runeEventText, spellLevelUpText } from '../presentation/spellLevelText';
import { isPacketSpell } from '../simulation/spellPacket';
import { LabStepSmoother } from '../three/movementLabMotion';
import { MILLIBLOCKS } from '../simulation/verticalMovement';
import { MAGIC_FADE_NOTICE, activeTemple, nearbyTempleInteraction, performTempleInteraction, takeTempleEvents, takeWardenImpact, templeAimAssist, templeGuidance, templeRouteTarget, templeIsWordless, TEMPLE_SIGN_REACH_PX, type TempleSignRead } from '../simulation/temples';
import { readTempleSign, syncTempleSignVisit, templeSignReadLevel, templeTextPanelWanted } from '../presentation/templeSigns';
import { TempleSignCard } from '../ui/templeSignCard';
import { nearbyDungeonInteraction, performDungeonInteraction } from '../simulation/dungeons';
import { dungeonBossFor } from '../content/dungeons';
import { TempleObjectivePanel } from '../ui/templeObjective';
import { entityAtWorld } from '../presentation/worldHitTests';
import Phaser from 'phaser';

import { leveledCreatureDefinition, leveledRaiderDefinition, gameToolDefinition, INTERACTION_RANGE_PX, SNARE_THROW_RANGE_PX, STRUCTURE_STRIKE_REACH_TILES, TAMING_RANGE_PX } from '../config/balance';
import { RAIDER_BODY, raiderDefinition } from '../content/raiders';
import { DEFAULT_WORLD_SEED, FIXED_STEP_MS } from '../config/platform';

import type { MoveIntent } from '../simulation/commands';
import {
  createGridMovementState,
  NO_MOVE,
  requestJump as requestSimulationJump,
  resetGridMovement,
  stepMovement,
} from '../simulation/commands';
import { FixedStepLoop } from '../simulation/fixedStep';
import { buildableById, FACILITY_INTERACTION_RANGE_PX, attackStructure, collectNearestGroundDrop, depositEquipmentInFieldCache, withdrawEquipmentFromFieldCache, depositResourceStackInFieldCache, depositToolInFieldCache, dropResourceStack, selectCompanionAbility, setBattleCompanion, setCreatureRole, craftTool, craftRowboat, equipBareHands, equippedBow, equipTool, gatherNearest, isStructureDamaged, structureHp, structureMaxHp, nearestFacedWall, repairStructure, nearestLiveNode, nearestUsableFacility, nearestWildCreature, repairTool, dropTool, splitResourceStack, withdrawFromFieldCache, withdrawResourceStackFromFieldCache, withdrawToolFromFieldCache, removeBuilding, rowboatActionLabel, toggleRowboat, type CommandResult } from '../simulation/gameplayCommands';
import { craftArrows, craftClothMask, craftEquipment, craftReinforcedSnare, craftTamingSnare } from '../simulation/supplyCrafting';
import { isEating, tameChance } from '../simulation/tameChance';
import { useHotbarItem } from '../simulation/hotbarItems';
import { teleportBlockedReason, teleportTo, type TeleportSpot } from '../simulation/teleporter';
import { completeRecall, craftRecallFlare, recallIsDue, recallProgress, type RecallAdvance } from '../simulation/recallFlare';
import { autoTargetArrowAim, fireDirectionalArrow, autoTargetLightningAim, takePlayerArrowHits } from '../simulation/playerArrows';
import { describeGardenBed, harvestGardenBed, nearestGardenBed } from '../simulation/gardenBeds';
import { describeWoodlotPlanter, harvestWoodlotPlanter, nearestWoodlotPlanter } from '../simulation/woodlotPlanters';
import type { BuildingState, GameState, GroundDropState, RaiderState, ResourceNodeState, WildCreatureState } from '../simulation/state';
import type { ResourceId } from '../simulation/state';
import { containerPrompt, nearestUnopenedContainer, openNearestContainer } from '../simulation/worldContainers';

import { HurtVignette } from '../ui/hurtVignette';
import { NO_SHOT_TARGET_MESSAGE, firePlayerShot, loadTurretAmmo, nearestRaiderInRange, playerShotRangePx, strikeRaiderMelee, unloadTurretAmmo, type AbsentBaseRaidReport } from '../simulation/raids';
import {
  NO_SHOT_CREATURE_MESSAGE, fireCreatureShot, nearestCreatureInRange, nearestHuntableCreature, strikeCreatureMelee,
  type CreatureStrikeResult,
} from '../simulation/creatureStrike';
import { strikeReachPx } from '../simulation/strike';
import { PRACTICE_DUMMY_TOP_TILES, practiceDummies, practiceDummy } from '../simulation/practiceDummies';
import { strikePracticeDummy } from '../simulation/dummyStrike';
import { gatherResource } from '../simulation/gameplayCommands';
import { createInitialState } from '../simulation/state';
import { activeQuest, claimQuestReward, questViews, reconcileQuestProgress } from '../simulation/progression';
import { dismissQuestChallengeResult, questChallengeView, returnToQuestChallengeStart, startQuestChallenge } from '../simulation/questChallenges';
import { QuestChallengePanel } from '../ui/questChallengePanel';
import { usingMouseAndKeyboard } from '../ui/inputModality';
import { questIdForChallenge } from '../content/quests';
import { spendAttributePoint, spendAttributePoints } from '../simulation/characterProgression';
import { buildingCenterPx, effectiveBuildingDimensions } from '../simulation/buildingGeometry';
import { BuildModeController } from './buildMode';

import type { PlaceResult } from './buildPlacement';
import { BuildMenu } from '../ui/buildMenu';
import { GameplayHud } from '../ui/gameplayHud';
import { Hotbar, HOTBAR_SLOTS } from '../ui/hotbar';
import { isTypingTarget } from '../ui/typingGuard';
import { installHudFocusGuard } from '../ui/hudFocus';
import { equipEquipment, unequipEquipment, dropEquipment, nearestEquipmentDrop, recoverEquipmentDrop } from '../simulation/equipment';
import { equipmentDefinition } from '../content/equipment';
import { InventoryPanel, type MenuTabId } from '../ui/inventoryPanel';
import { captureMouseNow, mouseCursorFreed, type MouseButtonIntent } from '../three/mouseLook';
import { BlueprintsPanel } from '../ui/blueprintsPanel';
import {
  draftBlueprintFromParchment, dropCarriedBlueprint, registerCarriedBlueprint, scrapCarriedBlueprint,
} from '../simulation/carriedBlueprints';
import { TouchJoystick } from '../ui/touchControls';
import { WorldNavigator } from '../ui/worldNavigator';
import { RespawnPanel } from '../ui/respawnPanel';
import { FishingPanel } from '../ui/fishingPanel';
import { playFishingCue, type FishingCue } from '../audio/fishingCues';
import { castLine, canCastFrom, equippedRod, hookFish, setReeling, stopFishing, type FishingEvent } from '../simulation/fishing';
import { travelViaWaystone, type WaystoneTravelResult } from '../simulation/waystones';
import { OpeningPartnershipPanel } from '../ui/openingPartnershipPanel';
import { ShelterGuide } from '../ui/shelterGuide';
import { PaddockGuide } from '../ui/paddockGuide';
import { SupplyRunGuide } from '../ui/supplyRunGuide';
import { SupplyRunBoard } from '../ui/supplyRunBoard';
import { abandonSupplyRun, acceptSupplyRun } from '../simulation/supplyRuns';
import { SUPPLY_RUN_QUEST_ID } from '../content/supplyRuns';
import { GardenGuide } from '../ui/gardenGuide';
import { RestorationGuide } from '../ui/restorationGuide';
import { restorationWaypoint, nearbyMaraWorksite, nearbyRestorationWorksite, performRestorationAction, type RestorationAction } from '../simulation/restoration';
import { restorationWalkUp } from '../presentation/restorationWalkUp';
import { nearbyCharterStones, nearbyCivicWorksite } from '../simulation/civicBuild';
import { CIVIC_REACH_TILES } from '../content/civicBuild';
import { nearbySilverfallInteraction, performSilverfallInteraction, silverfallGuidance } from '../simulation/silverfall';
import { FROSTMERE } from '../content/frostmere';
import { frostmereGuidance, nearbyBell } from '../simulation/frostmerePlaytest';
import { acknowledgeOpeningJourney, harvestOpeningGarden, moveOpeningGardenPlan, openingGardenAvailable, registerOpeningDiscovery } from '../simulation/openingGarden';
import { claimOpeningDiscovery, openOpeningSideCache, recoverOpeningSupplies } from '../simulation/openingSupplyRun';
import { claimPaddockSupplies, collectOpeningOutput, followOpeningCompanion, movePaddockPlan, startOpeningWork } from '../simulation/openingPaddock';
import { acknowledgeOpeningFog } from '../simulation/openingFog';
import { claimShelterSupplies, moveShelterPlan } from '../simulation/openingShelter';
import { isOpeningTuftle } from '../content/onboarding';
import { beginOpeningTrust, nameOpeningCompanion, nearbyOpeningTuftle } from '../simulation/onboarding';

import { TILE_SIZE, WORLD_TILES } from '../config/platform';

import { regionalIdentityForLandmark } from '../content/regions';

import { BuildingItemMenu } from '../ui/buildingItemMenu';
import { townBuildingsInArea, townBuildingById, type TownBuildingId, type TownBuildingDefinition } from '../content/townBuildings';
import { areaDisplayName, isMaraForgeLit } from '../simulation/elarisFall';

import { ELARIS_PUBLIC_STORAGE_ID, elarisPublicStorage, elarisPublicStorageCenterPx, elarisPublicStorageContains, isElarisPublicStorageId } from '../simulation/elarisStorage';
import { ELARIS_PUBLIC_WORKBENCH_ID, elarisPublicWorkbenchCenterPx, elarisPublicWorkbenchContains, elarisPublicWorkbenchFacility, isElarisPublicWorkbenchId } from '../simulation/elarisWorkbench';

import { recoverPlayerFromTownWalls, townBuildingAroundPlayer } from '../simulation/town';
import { NpcServiceOverlay } from '../ui/npcServiceOverlay';
import { collectFurnaceOutput, enqueueIronSmelt } from '../simulation/processing';
import { orderTrainedCreature } from '../simulation/economy';
import { collectWorkerFacilityBin, releaseCreature } from '../simulation/workerHousing';
import { linkCartDockStorage } from '../simulation/cartDocks';
import { clearLogisticsRoute, setLogisticsRoute } from '../simulation/logistics';
import { AdminPanel, type AdminSystemControls } from '../ui/adminPanel';
import { globalBalanceService, type GlobalBalanceService } from '../platform/globalBalance';
import { DurationWindow, type DurationStats } from '../platform/durationWindow';
import { interpolateRenderPoint, movementRenderPoint } from './renderMotion';

import {
  loadoutStrikeStyle,
  resolveCombatTarget,
  type CombatTarget,
  type ResolvedCombatTarget,
  type StrikeStyle,
} from './combatPresentation';
import {
  activeEntityChunkKeys,
  chunkViewRectAround,
  entityChunkKey,
  EntityChunkIndex,
  type EntityActivationCounts,
} from './entityChunks';
import {
  chooseRespawn,
  type PlayerDefeatResult,
  type RespawnCommandResult,
} from '../simulation/survivalCycle';
import type {
  InteractionTargetPresentation,
  ThreePresentationState,
} from '../three/presentationState';
import { cameraOrientationFromTenths, screenToCameraWorldIntent } from '../three/cameraControls';
import {
  FIRST_PERSON_VIEW_RADIUS_TILES, KEYBOARD_TURN_DEGREES_PER_SECOND, firstPersonView, groundForward, thirdPersonAimPitch, firstPersonBuildPoint, firstPersonEyeRay,
  thirdPersonAimDirection, thirdPersonShoulderOffset,
} from '../three/firstPersonView';
import { FirstPersonHud } from '../ui/firstPersonHud';
import { CompassStrip, SearchProgressRing } from '../ui/compassStrip';
import { upgradeFacility } from '../simulation/facilityLevels';
import { roomUpgradeIds, upgradeBuildingBatch, upgradeBuildingMaterial } from '../simulation/partUpgrades';
import { scrapTool, temperTool } from '../simulation/economy';
import { compassMarks, compassPips } from '../presentation/compass';
import { compassTargets } from '../presentation/siteViews';
import { tutorialRunning } from '../simulation/tutorial';
import { huntAdvice, huntCompassTarget, huntRegion, trackedHuntSpot, withTrackedHunt } from '../presentation/huntGuide';
import { hollowHunt } from '../content/hollowHunts';
import { takeHuntRewards } from '../simulation/hollowHunts';
import { claimMaterialLesson, learnMaterialLesson } from '../simulation/materialLessons';
import { trackedHunt } from '../ui/huntTrack';
import type { MaterialLessonActions } from '../ui/materialLessonCards';
import { trackedCounter, trackedProgressNote, trackedQuestBeamTile, trackedQuestCompassTarget, trackedQuestSpot, withTrackedQuest, type TrackedCounter, type TrackedQuestSpot } from '../presentation/questCompass';
import { pinQuest, pinnedQuest } from '../ui/questPin';
import { BOARD_CLOSE, BOARD_PIN_PREFIX, NELL_FINISH, NELL_SPEAKER, STORY_NEXT, STORY_TOAST_MAX_CHARS, nellView, storyPages, storySpeaker, storyView, survivorBoardView, type StorySpeaker } from '../presentation/ruinsArrival';
import { ruinsArrivalStep } from '../simulation/ruinsArrival';
import {
  beginSiteSearch, containerActionLabel, currentSiteProgress, liveAreaSites, nearestSearchableContainer,
  siteSearchProgress, type SiteSearchResult,
} from '../simulation/sites';
import { pickBuildingAlongRay } from '../presentation/buildRayPick';
import { CROSSHAIR_CONE_DEGREES, pickCrosshairTarget, pickFacingTarget, type CrosshairCandidate } from '../presentation/crosshairTarget';
import { distanceToSegment, TAP_LOCK_MIN_SLACK_PX, type WorldPointerIntent, type WorldProjector } from '../presentation/tapLock';

import { InteriorSessionController, type GameplayMode } from '../presentation/interiorSession';
import {
  INTERIOR_INTERACTION_RANGE_TILES, interiorDefinitionById, nearestInteriorHotspot,
  shellThreshold, townBuildingShell, type InteriorHotspot,
} from '../content/interiors';

import { NpcDialogueController, type DialogueChoiceResult } from '../presentation/npcDialogue';
import { NpcBarkController } from '../presentation/npcBarks';

import { NpcDialogue } from '../ui/npcDialogue';
import { NpcBark } from '../ui/npcBark';
import { npcDefinition, type NpcId, type NpcService } from '../content/npcs';
import { npcTownInterior, livingNpcsInRoom, nearestHostileNpc } from '../simulation/npcPresence';
import { npcAngerLine, npcIsDead, npcIsHostile, npcServiceBlockedReason } from '../simulation/npcConsequences';
import { strikeNpc, npcMeleeReach, npcHp, NPC_VITALS } from '../simulation/npcCombat';
import { InteriorAudioRouter } from '../audio/interiorAudio';
import { GameSoundEffects } from '../audio/gameSounds';
import { TutorialWatcher, tutorialFrameFrom } from '../presentation/tutorialWatcher';
import { activeTutorialBeat, recordTutorialEvent, replayTutorial, skipTutorial } from '../simulation/tutorial';
import { TutorialPrompt } from '../ui/tutorialPrompt';
import type { TutorialEvent } from '../content/tutorial';

export interface WorldSceneData {
  state?: GameState;
  /** Ordinary mutations debounce; critical mutations save immediately. */
  onStateChanged?: (kind: 'ordinary' | 'critical') => void;
  /** Cancel pending ordinary persistence before a transition paints. */
  onTransitionStarted?: () => void;
  /**
   * True once the 3D renderer has compiled and drawn the current area. The
   * travel cover stays up until then, so shader compiles happen behind it
   * instead of freezing the first visible frame.
   */
  areaPresented?: () => boolean;
  /** True when a walking crossing into `areaKey` needs no travel cover (the 3D renderer built it ahead). */
  seamlessArea?: (areaKey: string) => boolean;
  globalBalance?: GlobalBalanceService;
  hideRaiderNameplates?: boolean;
  simulationReady?: () => boolean;
  /** System-level controls surfaced inside the Admin menu. */
  system?: AdminSystemControls;
}

export interface WorldPerformanceSnapshot {
  frameTimes: DurationStats;
  areaTransitions: DurationStats;
  entities: EntityActivationCounts & {
    resources: EntityActivationCounts;
    drops: EntityActivationCounts;
    creatures: EntityActivationCounts;
    structures: EntityActivationCounts;
  };
  interactionQueries: {
    durations: DurationStats;
    candidates: number;
    total: number;
  };
}

/** Stick deflection (0–1, past the dead zone) from which travel becomes a sprint. */
const STICK_SPRINT_MAGNITUDE = 0.8;

interface MovementKeys {
  up: Phaser.Input.Keyboard.Key;
  down: Phaser.Input.Keyboard.Key;
  left: Phaser.Input.Keyboard.Key;
  right: Phaser.Input.Keyboard.Key;
}

/** Where the player stood before a frame's simulation, per movement surface. */
interface QueuedStepPose {
  x: number;
  y: number;
}

/**
 * How long a d-pad tap keeps asking for its tile. Long enough to outlast the
 * tile already in flight when the tap landed, short enough that a step into a
 * wall stops asking almost immediately.
 */
const QUEUED_STEP_TIMEOUT_MS = 600;
/** How long a refused held swing or cast waits before trying again. */
const HELD_REPEAT_RETRY_MS = 400;

interface NearbyTargets {
  node: ResourceNodeState | null;
  drop: GroundDropState | null;
  creature: WildCreatureState | null;
  facility: BuildingState | null;
  bed: BuildingState | null;
  planter: BuildingState | null;
  hotspot: TownHotspotTarget | null;
}

/** A keeper, or something to examine, inside the town building the player stands in. */
interface TownHotspotTarget {
  readonly building: TownBuildingDefinition;
  readonly hotspot: InteriorHotspot;
  /** World pixels. */
  readonly x: number;
  readonly y: number;
}

function townHotspotLabel(hotspot: InteriorHotspot): string {
  return hotspot.kind === 'service' ? `Talk to ${npcDefinition(hotspot.npcId).name}` : hotspot.label;
}

/** Facilities with a focused walk-up panel, opened by clicking the structure. */
const FACILITY_PANEL_DEFINITIONS: ReadonlySet<string> = new Set([
  'field-cache', 'workbench', 'furnace', 'war-table', 'turret',
  'farm-counter', 'small-pen', 'barn', 'stone-yard', 'cart-dock',
  // Levelled facilities open to show and buy their level.
  'warehouse', 'air-purifier',
]);

const HUD_REFRESH_INTERVAL_MS = 500;

const AREA_TRANSITION_SPLASH_MS = 1_000;
/** How long a struck structure's "14/20" health readout stays up. */
const STRUCTURE_HEALTH_FLASH_MS = 1_100;
/** Long enough to read what a hunted Hollow dropped. */
const HUNT_REWARD_FLASH_MS = 3_500;
/** Never hold the travel cover longer than this waiting for the 3D renderer. */
const AREA_PRESENTATION_TIMEOUT_MS = 4_000;

export class WorldScene extends Phaser.Scene {
  state!: GameState;
  private readonly interiorSession = new InteriorSessionController();
  private readonly npcDialogueController = new NpcDialogueController();
  private readonly npcBarkController = new NpcBarkController();
  private recentNpcPurchase: { npcId: NpcId; service: NpcService } | null = null;
  private onMoved: () => void = () => {};
  private onCriticalChanged: () => void = () => {};
  private onTransitionStarted: () => void = () => {};
  private areaPresented: () => boolean = () => true;
  private seamlessArea: (areaKey: string) => boolean = () => false;
  private globalBalance = globalBalanceService;
  private hideRaiderNameplates = false;
  private simulationReady: () => boolean = () => true;

  private systemControls: AdminSystemControls = {};
  private areaSplash: HTMLDivElement | null = null;
  private transitioningArea = false;
  private transitionAreaKey: string | null = null;
  private transitionFrameA: number | null = null;
  private transitionFrameB: number | null = null;
  private transitionFinishTimer: ReturnType<typeof setTimeout> | null = null;
  private transitionSaveTimer: ReturnType<typeof setTimeout> | null = null;
  private loop!: FixedStepLoop;
  /** Elemental temples: the chamber goal banner. */
  private templeObjective: TempleObjectivePanel | null = null;
  /** Temple signs: the card a sign is read on (temple-signs-plan.md). */
  private templeSignCard: TempleSignCard | null = null;
  private adventureObjective: TempleObjectivePanel | null = null;

  private previousPlayerX = 0;
  private previousPlayerY = 0;
  private previousRenderPlayerPosition = { x: 0, y: 0 };
  private renderPlayerPosition = { x: 0, y: 0 };
  /** Feet height in blocks: last tick, and interpolated for this frame (stair risers eased). */
  private previousElevation = 0;
  private renderElevation = 0;
  private readonly stairMotion = new LabStepSmoother();
  private stairOffset = 0;
  private simulationVisualsDirty = false;
  /** Last level the presentation has already celebrated. 0 means "not yet seeded". */
  private lastCelebratedLevel = 0;

  private hudDirty = true;
  private lastHudRefreshAt = Number.NEGATIVE_INFINITY;
  /** The menu pages still owe the refresh the HUD just had; they take it next frame. */
  private menuRefreshPending = false;
  private joystick!: TouchJoystick;
  private keys: MovementKeys | null = null;
  private altKeys: MovementKeys | null = null;
  /** The keyboard's Shift sprint toggle. Touch sprints by stick depth instead. */
  private keyboardSprint = false;
  private intent: MoveIntent = NO_MOVE;
  private readonly gridMovement = createGridMovementState();
  /** First-person HUD furniture (rail toggle, crosshair, inspect button). */
  private firstPersonHud: FirstPersonHud | null = null;
  /** First-person bearing strip for discovered sites, the cache and the bed. */
  private compassStrip: CompassStrip | null = null;
  private questChallengePanel: QuestChallengePanel | null = null;
  /** The tracked quest's destination, re-resolved at most every TRACKED_QUEST_REFRESH_MS. */
  private trackedQuest: TrackedQuestSpot | null = null;
  private trackedQuestCounter: TrackedCounter | null = null;
  private trackedHuntSpot: TrackedQuestSpot | null = null;
  /** The hunt that last had somewhere to go, so running out is said once. */
  private openHuntKey = '';
  /** Scene time until which a drop message must not be talked over. */
  private huntRewardUntil = 0;
  private trackedQuestResolvedAt = Number.NEGATIVE_INFINITY;
  /** Commissions already announced as ready; null until the first look after load. */
  private readyCommissionKeys: Set<string> | null = null;
  /** Search progress, at the crosshair or over the character. */
  private searchRing: SearchProgressRing | null = null;
  /** Whether last frame was in first person, to notice the mode starting and ending. */
  private wasFirstPerson = false;
  /** The look is aimed down the overhead camera's "up" once per toggle into first person. */
  private firstPersonLookPrimed = false;
  /** What sits under the first-person crosshair this frame, if anything. */
  private crosshairTarget: CrosshairCandidate | null = null;
  /** The town building the player was last standing inside, for its ambience and greeting. */
  private townVisitKey: string | null = null;
  /**
   * One tile of travel asked for by a d-pad tap. It is held as intent until the
   * simulation actually starts a tile — it only starts one when the previous
   * finishes — and dropped the moment it does, so a tap can never become a
   * walk. The deadline releases a step the world refuses (a wall, a sealed area
   * edge) instead of shoving against it forever.
   */
  private queuedStep: { x: number; y: number; expiresAt: number } | null = null;
  private actionKey: Phaser.Input.Keyboard.Key | null = null;
  private flightControls: FlightControls | null = null;
  private jumpKey: Phaser.Input.Keyboard.Key | null = null;
  private removeHudFocusGuard: (() => void) | null = null;
  /** Captured mouse buttons held down (desktop): left acts like E, right like the spell button. */
  private mouseActionHeld = false;
  private heldBarrierId: string | null = null;
  private mouseMagicHeld = false;
  /** A held cast or swing that was refused waits until then before retrying. */
  private heldMagicRetryAt = 0;
  private heldMeleeRetryAt = 0;
  /** Space jumps; while a placement ghost is up it still confirms the placement. */
  private readonly onJumpShortcut = (): void => {
    if (this.buildMode?.placing) { this.onActionShortcut(); return; }
    this.requestJump();
  };
  /**
   * Desktop action (E, captured left click). In Delete or Upgrade mode it is
   * that mode's commit, as the thumb button is; the touch context button never
   * comes through here, so a tap that gathers can still never demolish.
   */
  private readonly onActionShortcut = (): void => {
    if (this.state.pendingRespawn || this.interiorSession.ownsOverlayInput || this.ruinsDialogue.isOpen) return;
    if (this.buildMode?.deleteMode && this.buildMenu.isBuildMode && !this.openingPanel.isOpen
      && this.interiorSession.allowsWorldInteraction) {
      if (this.buildMode.upgradeMode) this.upgradeSelectedPart(false);
      else this.deleteSelectedBuilding();
      return;
    }
    this.performInteractAction();
  };
  private craftKey: Phaser.Input.Keyboard.Key | null = null;
  private buildKey: Phaser.Input.Keyboard.Key | null = null;
  private inventoryKey: Phaser.Input.Keyboard.Key | null = null;
  private cameraViewKey: Phaser.Input.Keyboard.Key | null = null;
  /** Tab: next hotbar page, Tools → Magic → Items. */
  private hotbarPageKey: Phaser.Input.Keyboard.Key | null = null;
  private runeKeys: Phaser.Input.Keyboard.Key[] = [];
  private readonly runeShortcutHandlers = Array.from({ length: 4 }, (_, index) =>
    () => { if (!this.state.pendingRespawn && !this.interiorSession.ownsOverlayInput && this.interiorSession.allowsWorldInteraction) this.hotbar.selectRuneKey(index); });
  private hotbarKeys: Phaser.Input.Keyboard.Key[] = [];
  private readonly hotbarShortcutHandlers = Array.from({ length: HOTBAR_SLOTS }, (_, slot) =>
    () => { if (!this.state.pendingRespawn && this.interiorSession.allowsWorldInteraction) this.hotbar.select(slot); },
  );
  private bareHandsKey: Phaser.Input.Keyboard.Key | null = null;
  private readonly onBareHandsShortcut = (): void => {
    if (!this.state.pendingRespawn && this.interiorSession.allowsWorldInteraction) this.hotbar.selectBareHands();
  };
  private cancelKey: Phaser.Input.Keyboard.Key | null = null;
  private confirmKey: Phaser.Input.Keyboard.Key | null = null;
  private rotateKey: Phaser.Input.Keyboard.Key | null = null;
  /** Q leaves build mode, like Cancel and a captured right click. */
  private buildCancelKey: Phaser.Input.Keyboard.Key | null = null;
  /** Z undoes the latest placement while a ghost is out. */
  private undoKey: Phaser.Input.Keyboard.Key | null = null;
  private hud!: GameplayHud;
  private buildMenu!: BuildMenu;
  private buildMode!: BuildModeController;
  private buildingItemMenu!: BuildingItemMenu;
  private hotbar!: Hotbar;
  private inventoryPanel!: InventoryPanel;
  private blueprintsPanel!: BlueprintsPanel;
  private navigator!: WorldNavigator;
  private respawnPanel!: RespawnPanel;
  private fishingPanel!: FishingPanel;
  private openingPanel!: OpeningPartnershipPanel;
  private shelterGuide!: ShelterGuide;
  private paddockGuide!: PaddockGuide;
  private supplyRunGuide!: SupplyRunGuide;
  private supplyRunBoard!: SupplyRunBoard;
  private gardenGuide!: GardenGuide;
  private restorationGuide!: RestorationGuide;

  private npcServiceOverlay!: NpcServiceOverlay;

  private interiorAudio!: InteriorAudioRouter;
  private siegeCue = -1;
  private soundEffects!: GameSoundEffects;
  private tutorialWatcher!: TutorialWatcher;
  private tutorialPrompt: TutorialPrompt | null = null;
  /** Red screen-edge pulse on a real hit; stands in for screen shake. */
  private readonly hurtVignette = new HurtVignette();
  private npcDialogue!: NpcDialogue;
  /** Nell and the survivor board on the first return to the ruins (presentation/ruinsArrival.ts). */
  private ruinsDialogue!: NpcDialogue;
  /** The story being read in ruinsDialogue, page by page (fall, clues, results). */
  private story: { speaker: StorySpeaker; pages: string[]; page: number } | null = null;
  private npcBark!: NpcBark;
  private adminPanel!: AdminPanel;

  private readonly resourceNodesById = new Map<string, ResourceNodeState>();
  private readonly dropsById = new Map<string, GroundDropState>();
  private readonly creaturesById = new Map<string, WildCreatureState>();

  private gatherAssistance: { creatureId: string; x: number; y: number; startedAt: number } | null = null;

  private readonly buildingsById = new Map<string, BuildingState>();
  private readonly resourceChunks = new EntityChunkIndex();
  private readonly dropChunks = new EntityChunkIndex();
  private readonly creatureChunks = new EntityChunkIndex();
  private readonly buildingChunks = new EntityChunkIndex();
  private readonly activeResourceIds = new Set<string>();
  private readonly activeDropIds = new Set<string>();
  private readonly activeCreatureIds = new Set<string>();
  private entityActivation: WorldPerformanceSnapshot['entities'] = {
    active: 0,
    total: 0,
    resources: { active: 0, total: 0 },
    drops: { active: 0, total: 0 },
    creatures: { active: 0, total: 0 },
    structures: { active: 0, total: 0 },
  };
  private entityActivationDirty = true;
  private activeChunkSignature: string | null = null;

  private readonly frameTimes = new DurationWindow(240);
  private readonly areaTransitionTimes = new DurationWindow(30);
  private readonly interactionQueryTimes = new DurationWindow(240);
  private lastInteractionCandidateCount = 0;

  private gatheringUntil = 0;
  private gatheringKind: ResourceNodeState['kind'] | null = null;
  private playerActionVisual:{kind:StrikeStyle;startedAt:number;x:number;y:number;arrowTracked:boolean;whiff?:boolean;castColor?:number}|null=null;
  /** The last snare throw, replayed by the renderer as an arc and a wrap or burst. */
  private tameThrowVisual:{id:number;outcome:'tamed'|'missed';x:number;y:number}|null=null;
  private projectileHits: ThreePresentationState['projectileHits'];
  /** Practice dummies: what the current build did to them, shown over the hit line. */
  private readonly practiceReadout = new PracticeReadout();
  /** Last non-zero movement direction; the aim for a hotbar snare with no lock. */
  private lastAim: { x: number; y: number } = { x: 0, y: 1 };
  /** Whether lastAim comes from real movement yet; before that the sim facing stands in. */
  private hasWalked = false;

  private lastTargetKey: string | null = null;
  private hoverWorldPoint: { x: number; y: number } | null = null;
  private presentationTarget: InteractionTargetPresentation | null = null;
  /**
   * Sticky combat lock. Presentation-only and deliberately outside GameState:
   * a lock is one client's viewing choice, and the resolved target carries
   * fractional distances the canonical state hash would reject.
   */
  private stickyTarget: CombatTarget | null = null;

  /**
   * First/third person: the raider, creature or resource the player tapped on
   * screen. While it lasts it is the crosshair target (HUD name, focus ring,
   * action button) and what arrows and spells curve toward; with no tap lock
   * the crosshair auto-picks as before. A tap on nothing lets go.
   */
  private tapLock: CombatTarget | { kind: 'npc'; id: NpcId } | { kind: 'dummy'; id: string } | null = null;

  constructor() {
    super('world');
  }

  /** Read-only bridge used by the 3D presentation layer. */
  get3DPresentationState(): ThreePresentationState {
    return {
      playerPosition: this.transitioningArea ? this.state.player : this.renderPlayerPosition,
      journalOpen:this.inventoryPanel?.open??false,
      worldBackdrop: this.adminPanel?.open === true && !this.adminPanel.worldPreviewActive,
      placement: this.buildMode?.getPresentationState() ?? null,
      inspectedBuildingId: this.hud?.getOpenFacilityId() ?? null,
      selection: this.buildMode?.getSelectionPresentationState() ?? null,
      batchPlacements: this.buildMode?.getBatchPresentationStates() ?? [],
      shelterGuide: this.paddockGuide?.visibleSite ?? this.shelterGuide?.visibleSite ?? null,
      journeyWaypoint: restorationWaypoint(this.state) ?? (openingGardenAvailable(this.state) ? this.gardenGuide?.visibleWaypoint ?? null : this.supplyRunGuide?.visibleWaypoint ?? null),
      // In a temple the beam marks the route instead (temple-signs-plan.md); quests never point inside one.
      questBeam: firstPersonView.active ? (this.state.templeInstance ? templeRouteTarget(this.state) : trackedQuestBeamTile(this.resolveTrackedQuest(), this.state.currentArea.key)) : null,
      target: this.presentationTarget,
      gathering: this.time.now < this.gatheringUntil,
      gatherKind: this.time.now < this.gatheringUntil ? this.gatheringKind : null,
      gatherId: this.gatheringUntil,
      gatherProgress: Math.max(0,Math.min(1,1-(this.gatheringUntil-this.time.now)/280)),
      playerAction:this.playerActionVisual&&this.time.now-this.playerActionVisual.startedAt<600
        ?{id:this.playerActionVisual.startedAt,arrowTracked:this.playerActionVisual.arrowTracked,kind:this.playerActionVisual.kind,progress:Math.max(0,(this.time.now-this.playerActionVisual.startedAt)/600),x:this.playerActionVisual.x,y:this.playerActionVisual.y,whiff:this.playerActionVisual.whiff===true,castColor:this.playerActionVisual.castColor}:null,
      tameThrow: this.tameThrowVisual && this.time.now - this.tameThrowVisual.id < 1200 ? this.tameThrowVisual : null,
      ...(this.projectileHits && this.time.now - this.projectileHits.at < 350 ? { projectileHits: this.projectileHits } : {}),
      gatherAssistance: this.gatherAssistance && this.time.now - this.gatherAssistance.startedAt < 900
        ? { ...this.gatherAssistance, progress: Math.max(0, (this.time.now - this.gatherAssistance.startedAt) / 900) } : null,
      prefersReducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      sprinting: this.intent.sprint === true && !this.gridMovement.winded,
      grounded: this.gridMovement.grounded,
      flying: this.gridMovement.flight?.flying === true,
      flyer: this.gridMovement.flight?.species,
      playerElevation: this.transitioningArea ? (this.state.player.elevation ?? 0) / MILLIBLOCKS : this.renderElevation,
    };
  }

  /**
   * A wild creature's floating label: its tame chance, drawn as a bar, plus
   * whatever state is feeding it right now. The words are the telegraph —
   * "Staggered" is the cue to throw.
   */
  private creatureTargetPresentation(creature: WildCreatureState): InteractionTargetPresentation {
    return {
      kind: 'creature', id: creature.id, x: creature.x, y: creature.y,
      label: leveledCreatureDefinition(this.state, creature).displayName,
      value: creature.hp, maxValue: creature.maxHp,
    };
  }

  /** Renderer-neutral interaction ownership for future interior presentations. */
  getGameplayMode(): GameplayMode {
    return this.interiorSession.mode;
  }

  /** Read-only diagnostics used by the browser release checks. */
  getInteriorAudioSnapshot(): ReturnType<InteriorAudioRouter['getSnapshot']> {
    return this.interiorAudio.getSnapshot();
  }

  /**
   * Dev-only composition entry point for deterministic room screenshot QA:
   * stands the player just inside the doorway of a building in this area.
   */
  previewTownInteriorForQa(buildingId: TownBuildingId): void {
    if (!import.meta.env.DEV) throw new Error('interior previews are available only in development builds');
    if (this.interiorSession.isActive) {
      this.npcDialogue.close();
      this.npcDialogueController.close();
      this.npcServiceOverlay.close();
      this.interiorSession.recoverToWorld();
    }
    const building = townBuildingsInArea(this.state.currentArea.key).find((candidate) => candidate.id === buildingId)
      ?? townBuildingById(buildingId);
    const threshold = shellThreshold(townBuildingShell(building));
    resetGridMovement(this.gridMovement);
    this.state.player.x = Math.round((building.footprint.tileX + threshold.x) * TILE_SIZE);
    this.state.player.y = Math.round((building.footprint.tileY + threshold.y) * TILE_SIZE);
    this.snapRenderPoseToState();
    this.onCriticalChanged();
  }

  init(data: WorldSceneData): void {
    // Interior pose is intentionally transient. A scene restart or loaded save
    // always resumes at the authoritative exterior position.
    this.interiorSession.recoverToWorld();
    this.townVisitKey = null;
    this.state = data.state ?? createInitialState(DEFAULT_WORLD_SEED);
    recoverPlayerFromTownWalls(this.state);
    this.globalBalance = data.globalBalance ?? globalBalanceService;
    this.hideRaiderNameplates = data.hideRaiderNameplates ?? false;
    this.simulationReady = data.simulationReady ?? (() => true);
    if (data.onStateChanged) {
      this.onMoved = () => data.onStateChanged?.('ordinary');
      this.onCriticalChanged = () => data.onStateChanged?.('critical');
    }
    this.onTransitionStarted = data.onTransitionStarted ?? (() => {});
    this.areaPresented = data.areaPresented ?? (() => true);
    this.seamlessArea = data.seamlessArea ?? (() => false);
    this.systemControls = data.system ?? {};
  }

  create(): void {
    this.gatherAssistance = null;
    this.hoverWorldPoint = null;
    this.hudDirty = true;
    this.lastHudRefreshAt = Number.NEGATIVE_INFINITY;
    this.buildResourceNodes();
    this.syncWildCreatures();
    this.syncGroundDrops();

    this.previousPlayerX = this.state.player.x;
    this.previousPlayerY = this.state.player.y;
    this.previousRenderPlayerPosition = { x: this.state.player.x, y: this.state.player.y };

    // Above the atmospheric wash and every structure, below the HUD: a marker
    // the player has three seconds to read must never sit under a roof.
    this.setupInput();
    const parent = document.getElementById('app') ?? document.body;
    this.openingPanel = new OpeningPartnershipPanel(parent, this.state, {
      onName: (name) => {
        const result = nameOpeningCompanion(this.state, name);
        this.openingPanel.refresh(result.message);
        if (result.ok) this.onCriticalChanged();
        this.refreshHudNow();
        return result.ok;
      },
      onClose: () => { this.intent = NO_MOVE; this.refreshHudNow(); },
    });
    const lessonActions: MaterialLessonActions = {
      onLearnLesson: (id, price) => this.performToolCommand(() => learnMaterialLesson(this.state, id, price), true),
      onClaimMaterialSet: (id) => this.performToolCommand(() => claimMaterialLesson(this.state, id), true),
      onTrackedHunt: (message) => this.onHuntTracked(message),
    };
    this.hud = new GameplayHud(parent, this.state, {
      ...lessonActions,
      onAction: () => this.performInteractAction(),
      onMagicAttack: () => this.performMagicAttack(),
      onJump: () => this.requestJump(),
      // A held action or spell thumb aims like the look pad, same sensitivity.
      onHeldLook: (dx, dy) => {
        if (firstPersonView.active) firstPersonView.look.turn(dx, dy, firstPersonView.sensitivity);
      },
      onCraftTool: (definitionId) => this.performCraft(definitionId),
      onCraftRowboat: () => this.performToolCommand(() => craftRowboat(this.state), true),
      onDraftBlueprint: () => this.performToolCommand(
        () => draftBlueprintFromParchment(this.state), true,
      ),
      onRegisterBlueprint: (instanceId) => this.performToolCommand(
        () => registerCarriedBlueprint(this.state, instanceId), true,
      ),
      onScrapBlueprint: (instanceId) => this.performToolCommand(
        () => scrapCarriedBlueprint(this.state, instanceId), true,
      ),
      onCraftSnare: () => this.performToolCommand(() => craftTamingSnare(this.state), true),
      onCraftArrows: () => this.performToolCommand(() => craftArrows(this.state), true),
      onCraftReinforcedSnare: () => this.performToolCommand(() => craftReinforcedSnare(this.state), true),
      onCraftClothMask: () => this.performToolCommand(() => craftClothMask(this.state), true),
      onCraftRecallFlare: () => this.performToolCommand(() => craftRecallFlare(this.state), true),
      onEnqueueIronSmelt: (furnaceId) => this.performToolCommand(() => enqueueIronSmelt(this.state, furnaceId), true),
      onCollectFurnace: (furnaceId) => this.performToolCommand(() => collectFurnaceOutput(this.state, furnaceId), true),
      onOrderTrainedCreature: (speciesId) => this.performToolCommand(() => orderTrainedCreature(this.state, speciesId), true),
      onCollectHousingBin: (housingId, resource) => this.performToolCommand(() => collectWorkerFacilityBin(this.state, housingId, resource), true),
      onLinkCartDockStorage: (cartDockId, storageId) => this.performToolCommand(() => linkCartDockStorage(this.state, cartDockId, storageId), true),
      onSetLogisticsRoute: (hubId, sourceWorkerId, destinationIds) => this.performToolCommand(
        () => setLogisticsRoute(this.state, hubId, sourceWorkerId, destinationIds), true,
      ),
      onClearLogisticsRoute: (hubId, sourceWorkerId) => this.performToolCommand(
        () => clearLogisticsRoute(this.state, hubId, sourceWorkerId), true,
      ),
      onReleaseCreature: (creatureId) => this.performToolCommand(() => releaseCreature(this.state, creatureId, true), true),
      onEquipTool: (toolId) => this.performToolCommand(() => equipTool(this.state, toolId), false),
      onSetCreatureRole: (creatureId, role) => this.performCreatureRole(creatureId, role),
      onSetBattleCompanion: (creatureId) => this.performToolCommand(() => setBattleCompanion(this.state, creatureId), true),
      onSelectCompanionAbility: (creatureId, abilityId) => this.performCompanionAbilitySelection(abilityId, creatureId),
      onWithdrawFromCache: (resource, cacheId) => this.performToolCommand(() => withdrawFromFieldCache(this.state, resource, cacheId), true),
      onDepositResourceToCache: (resource, stackIndex, cacheId) => this.performToolCommand(
        () => depositResourceStackInFieldCache(this.state, resource, stackIndex, cacheId), true,
      ),
      onWithdrawResourceFromCache: (resource, stackIndex, cacheId) => this.performToolCommand(
        () => withdrawResourceStackFromFieldCache(this.state, resource, stackIndex, cacheId), true,
      ),
      onDepositEquipmentToCache: (id, cacheId) => this.performToolCommand(() => depositEquipmentInFieldCache(this.state, id, cacheId), true),
      onWithdrawEquipmentFromCache: (id, cacheId) => this.performToolCommand(() => withdrawEquipmentFromFieldCache(this.state, id, cacheId), true),
      onDepositToolToCache: (toolId, cacheId) => this.performToolCommand(
        () => depositToolInFieldCache(this.state, toolId, cacheId), true,
      ),
      onWithdrawToolFromCache: (toolId, cacheId) => this.performToolCommand(
        () => withdrawToolFromFieldCache(this.state, toolId, cacheId), true,
      ),
      onSpendAttribute: (attribute) => {
        const ok = spendAttributePoint(this.state, attribute);
        this.hud.showFeedback(ok ? `${attribute[0]!.toUpperCase()}${attribute.slice(1)} increased` : 'No attribute points available', ok);
        if (ok) this.onCriticalChanged();
        this.refreshHudNow();
      },
      onApplyAttributes: (allocation) => {
        const ok = spendAttributePoints(this.state, allocation);
        this.hud.showFeedback(ok ? 'Attribute points applied' : 'Attribute points could not be applied', ok);
        if (ok) this.onCriticalChanged();
        this.refreshHudNow();
      },
      onClaimQuestReward: (questId) => this.claimQuestReward(questId),
      onCraftOpened: () => {
        this.inventoryPanel.toggleTab('craft');
      },
      onLoadTurretAmmo: (turretId, amount) => this.performTurretAmmo(loadTurretAmmo(this.state, turretId, amount)),
      onUpgradeFacility: (buildingId) => this.performBaseUpgrade(upgradeFacility(this.state, buildingId)),
      onDefenseUpgrade: (result) => {
        if (result.ok && result.message.endsWith('installed')) this.soundEffects.play('gather-stone');
        this.performBaseUpgrade(result);
      },
      onCommissionChanged: (result) => this.performBaseUpgrade(result),
      onTemperTool: (toolId, axis) => this.performBaseUpgrade(temperTool(this.state, toolId, axis)),
      onScrapTool: (toolId) => this.performBaseUpgrade(scrapTool(this.state, toolId)),
      onUnloadTurretAmmo: (turretId, amount) => this.performTurretAmmo(unloadTurretAmmo(this.state, turretId, amount)),
    }, !this.hideRaiderNameplates);
    this.compassStrip?.attachToHud(this.hud.navigationHost);
    this.questChallengePanel?.attachToHud(this.hud.navigationHost);
    this.buildMode = new BuildModeController(this.state, {
      onBatchPreview: (preview) => this.buildMenu?.setBatchPreview(preview),
      onValidity: (check) => this.buildMenu.setValidity(check),
      onPlaced: (result) => this.onPlacementAttempt(result),
      onUndo: (result) => this.onPlacementUndo(result),
      onUndoAvailable: (available) => this.buildMenu.setUndoAvailable(available),
      onBuildingLongPress: (building) => this.enterDeleteModeOn(building),
      onDeleteTarget: (building) => this.buildMenu.setDeleteTarget(building),
    });
    this.syncBuildingQueryIndex();
    this.buildingItemMenu = new BuildingItemMenu(parent, this.state, {
      onDelete: (buildingId) => this.deleteBuilding(buildingId),
      onRepair: (buildingId) => this.repairWallById(buildingId),
      onClosed: () => this.buildMode.setSelectedBuilding(null),
    });
    this.buildMenu = new BuildMenu(parent, this.state, {
      onBuildModeChanged: (active) => {
        this.buildingItemMenu.close();
        this.buildMode.setSelectedBuilding(null);
        if (active) { this.inventoryPanel.close(); this.hud.closeFacility(); }
      },
      onStartPlacing: (id) => {
        this.inventoryPanel.close();
        this.buildMode.startPlacing(id);
        // Picking a part is a click, so the world can take the mouse back at
        // once: the ghost follows the crosshair with no extra click.
        this.recaptureMouseForBuild();
      },
      onConfirm: () => this.buildMode.confirm(!firstPersonView.active),
      onRotate: () => this.buildMode.toggleRotation(),
      onUndo: () => this.buildMode.undoLastPlacement(),
      onMarkerKindChanged: (kind) => this.buildMode.setMarkerKind(kind),
      onPlacingCancelled: () => this.buildMode.cancel(),
      onStartDeleting: () => {
        this.inventoryPanel.close();
        this.buildingItemMenu.close();
        this.buildMode.startDeleting();
        this.recaptureMouseForBuild();
      },
      onDeleteConfirm: () => this.deleteSelectedBuilding(),
      onDeletingCancelled: () => this.buildMode.stopDeleting(),
      onStartUpgrading: () => {
        this.inventoryPanel.close();
        this.buildingItemMenu.close();
        this.buildMode.startDeleting('upgrade');
        this.recaptureMouseForBuild();
      },
      onUpgradeConfirm: () => this.upgradeSelectedPart(false),
      onUpgradeRoomConfirm: () => this.upgradeSelectedPart(true),
      onOpened: () => {
        this.inventoryPanel.toggleTab('build');
      },
    });
    this.hotbar = new Hotbar(parent, this.state, {
      onCycleWand: () => {
        if (this.state.pendingRespawn || !this.interiorSession.allowsWorldInteraction) return;
        const result = cycleWand(this.state);
        this.hud.showFeedback(result.message, result.ok);
        if (!result.ok) return;
        this.onCriticalChanged();
        this.refreshHudNow();
      },
      onSelectMagic: (slot) => {
        if (this.state.pendingRespawn || !this.interiorSession.allowsWorldInteraction) return;
        // Elemental temples: locked runes explain where they are earned instead of selecting.
        const selection = selectMagicSlot(this.state, slot);
        if (!selection.ok) { this.hud.showFeedback(selection.message, false); return; }
        this.onCriticalChanged();
        this.refreshHudNow();
      },
      onEquipTool: (toolId) => this.performToolCommand(() => equipTool(this.state, toolId), false),
      onEquipBareHands: () => this.performToolCommand(() => equipBareHands(this.state), false),
      onUseItem: (resource) => this.performHotbarItem(resource),
      onEmptyItemSlot: () => this.hud.showFeedback('Empty · potions, berries and snares you carry go here', false),
      onLoadoutChanged: (message, ok) => {
        this.hud.showFeedback(message, ok);
        if (ok) this.onCriticalChanged();
        this.refreshHudNow();
      },
    });
    this.inventoryPanel = new InventoryPanel(parent, this.state, {
      onEquipEquipment: id => this.performToolCommand(() => equipEquipment(this.state, id), true),
      onCraftEquipment: id => this.performToolCommand(() => craftEquipment(this.state, id), true),
      onUnequipEquipment: slot => this.performToolCommand(() => unequipEquipment(this.state, slot), true),
      onDropEquipment: id => this.performToolCommand(() => dropEquipment(this.state, id), true),
      onEquipTool: (toolId) => this.performToolCommand(() => equipTool(this.state, toolId), false),
      onAssignHotbar: (toolId) => this.hotbar.assign(toolId),
      isOnHotbar: (toolId) => this.hotbar.isAssigned(toolId),
      onAssignHotbarItem: (resource) => this.hotbar.assignItem(resource),
      isItemOnHotbar: (resource) => this.hotbar.isItemAssigned(resource),
      onSplitStack: (resource, stackIndex, amount) => this.performToolCommand(
        () => splitResourceStack(this.state, resource, stackIndex, amount), true,
      ),
      onDropStack: (resource, stackIndex) => this.performToolCommand(
        () => dropResourceStack(this.state, resource, stackIndex), true,
      ),
      onRepairTool: (toolId) => this.performToolCommand(() => repairTool(this.state, toolId), true),
      onDropTool: (toolId) => this.performToolCommand(() => dropTool(this.state, toolId), true),
      onDropBlueprint: (instanceId) => this.performToolCommand(
        () => dropCarriedBlueprint(this.state, instanceId), true,
      ),
      onOpened: () => {
        this.buildMenu.close();
      },
      onQuitToMenu: () => this.systemControls.quitToMenu?.(),
      onReplayTutorial: () => this.replayTutorialNow(),
      ...(this.systemControls.saveNow ? { onSaveNow: () => this.systemControls.saveNow!() } : {}),
    });
    this.adminPanel = new AdminPanel(parent, this.state, (previousAreaKey) => {
      // Admin teleport can change area; arrive the way a waystone does.
      if (previousAreaKey !== undefined && this.state.currentArea.key !== previousAreaKey) {
        resetGridMovement(this.gridMovement);
        this.intent = NO_MOVE;
      }
      this.snapRenderPoseToState();
      this.onCriticalChanged();
      this.refreshHudNow();
      if (previousAreaKey !== undefined && this.state.currentArea.key !== previousAreaKey) this.beginAreaTransition();
    }, this.globalBalance, this.systemControls);
    this.adminPanel.attachToMenu(this.inventoryPanel);
    this.hud.attachToMenu(this.inventoryPanel);
    // Build is a section of the Craft tab now, so the palette mounts on the HUD.
    this.buildMenu.attachToMenu(this.hud);
    this.blueprintsPanel = new BlueprintsPanel(this.state);
    this.blueprintsPanel.onClaimed = (revealed) => {
      if (revealed.length === 0) return;
      // The unlock banner names what was learned, so a toast saying the same
      // thing at the same moment would only fight it for attention.
      this.onCriticalChanged();
      this.refreshHudNow();
    };
    this.blueprintsPanel.lessonActions = lessonActions;
    this.blueprintsPanel.attachToMenu(this.inventoryPanel);
    this.hotbar.attachMagicTab(this.inventoryPanel);
    this.shelterGuide = new ShelterGuide(this.state, {
      onPreview: (requests) => {
        if (!requests.length) return;
        this.inventoryPanel.close();
        this.buildMenu.beginPlacement(requests[0]!.definitionId);
        this.buildMode.setBatchRequests(requests);
      },
      onMove: (dx, dy) => this.performToolCommand(() => moveShelterPlan(this.state, dx, dy), true),
      onSupplies: () => this.performToolCommand(() => claimShelterSupplies(this.state), true),
      onFogAcknowledged: () => this.performToolCommand(() => acknowledgeOpeningFog(this.state), true),
    });
    this.shelterGuide.attachToMenu(this.inventoryPanel);
    this.paddockGuide = new PaddockGuide(this.state, {
      onPreview: (requests) => {
        if (!requests.length) return;
        this.inventoryPanel.close(); this.buildMenu.beginPlacement(requests[0]!.definitionId); this.buildMode.setBatchRequests(requests);
      },
      onMove: (dx, dy) => this.performToolCommand(() => movePaddockPlan(this.state, dx, dy), true),
      onSupplies: () => this.performToolCommand(() => claimPaddockSupplies(this.state), true),
      onWork: () => this.performToolCommand(() => startOpeningWork(this.state), true),
      onCollect: () => this.performToolCommand(() => collectOpeningOutput(this.state), true),
      onFollow: () => this.performToolCommand(() => followOpeningCompanion(this.state), true),
    });
    this.paddockGuide.attachToMenu(this.inventoryPanel);
    this.supplyRunGuide = new SupplyRunGuide(this.state, {
      onClaim: () => this.performToolCommand(() => claimOpeningDiscovery(this.state), true),
      onRecover: () => this.performToolCommand(() => recoverOpeningSupplies(this.state), true),
      onSideCache: () => this.performToolCommand(() => openOpeningSideCache(this.state), true),
    });
    this.supplyRunGuide.attachToMenu(this.inventoryPanel);
    this.supplyRunBoard = new SupplyRunBoard(this.state, {
      onAccept: (band) => {
        this.performToolCommand(() => {
          const result = acceptSupplyRun(this.state, band);
          // Taking a run is choosing where to go, so the compass follows it.
          if (result.ok) pinQuest(SUPPLY_RUN_QUEST_ID);
          return result;
        }, true);
      },
      onAbandon: () => this.performToolCommand(() => abandonSupplyRun(this.state), true),
    });
    this.supplyRunBoard.attachToMenu(this.inventoryPanel);
    this.gardenGuide = new GardenGuide(this.state, {
      onRegister: () => this.performToolCommand(() => registerOpeningDiscovery(this.state), true),
      onPreview: (requests) => {
        if (!requests.length) return;
        this.inventoryPanel.close(); this.buildMenu.beginPlacement(requests[0]!.definitionId); this.buildMode.setBatchRequests(requests);
      },
      onMove: (dx, dy) => this.performToolCommand(() => moveOpeningGardenPlan(this.state, dx, dy), true),
      onHarvest: () => this.performToolCommand(() => harvestOpeningGarden(this.state), true),
      onContinue: (goal) => this.performToolCommand(() => acknowledgeOpeningJourney(this.state, goal), true),
    });
    this.gardenGuide.attachToMenu(this.inventoryPanel);
    this.restorationGuide = new RestorationGuide(this.state, (action) => {
      const result = this.completeRestorationAction(action);
      this.refreshHudNow();
      return result;
    });
    this.restorationGuide.onTrackedHunt = (message) => this.onHuntTracked(message);
    this.restorationGuide.attachToMenu(this.inventoryPanel);
    this.navigator = new WorldNavigator(
      parent,
      this.state,
      (destinationAreaKey) => this.performWaystoneTravel(destinationAreaKey),
      (spot) => this.performTeleport(spot),
    );
    this.navigator.attachPromptsTo(this.hud.navigationHost);
    this.navigator.onQuestGo = (guide) => this.inventoryPanel.openTabSearching(guide.page, guide.query ?? '');
    this.respawnPanel = new RespawnPanel(parent, this.state, (destinationId) => this.performRespawn(destinationId));
    this.fishingPanel = new FishingPanel(parent, {
      onHook: () => this.performFishingAction(),
      onReel: (holding) => setReeling(this.state, holding),
      onStop: () => { if (stopFishing(this.state)) this.hud.showFeedback('Line reeled in', true); this.refreshHudNow(); },
    });
    this.interiorAudio = new InteriorAudioRouter();
    this.soundEffects = new GameSoundEffects();
    this.tutorialWatcher = new TutorialWatcher();
    this.npcDialogue = new NpcDialogue(parent, {
      onChoice: (choiceId) => this.performDialogueChoice(choiceId),
      onClose: () => this.closeNpcDialogue(),
    });
    this.ruinsDialogue = new NpcDialogue(parent, {
      onChoice: (choiceId) => this.performRuinsChoice(choiceId),
      onClose: () => { this.story = null; this.ruinsDialogue.close(); },
    });
    this.npcBark = new NpcBark(parent);
    this.npcServiceOverlay = new NpcServiceOverlay(parent, this.state, (_result) => {
      const mode = this.interiorSession.mode;
      if (mode.kind === 'service') this.recentNpcPurchase = { npcId: mode.npcId, service: townBuildingsInArea(this.state.currentArea.key).find((building) => building.id === mode.buildingId)?.service ?? 'weaponsmith' };
      this.onCriticalChanged();
      this.refreshHudNow();
    }, (building) => {
      // Closing the service panel leaves the player standing at the counter.
      this.interiorSession.endConversation();
      if (this.recentNpcPurchase?.npcId === building.npcId) this.showNpcBark(building.npcId, 'afterService');
      this.refreshHudNow();
    });
    this.showAreaSplash(parent);
    const ruinsLine = this.ruinsArrivalLine();
    if (ruinsLine) this.hud.showFeedback(ruinsLine, true, 6000);
    this.templeObjective = new TempleObjectivePanel(parent);
    this.tutorialPrompt = new TutorialPrompt(parent, () => this.skipTutorialNow());
    // ?tutorial=1 starts the tutorial on any character, for testing while
    // TUTORIAL_ENABLED keeps it off for new ones.
    if (new URLSearchParams(window.location.search).get('tutorial') === '1' && replayTutorial(this.state)) this.onCriticalChanged();
    this.templeSignCard = new TempleSignCard(parent, read => this.showTempleSign(read, true));
    this.adventureObjective = new TempleObjectivePanel(parent, 'adventure');
    // Elemental temples: the one-time notice for saves whose extra spells were reset.
    if (this.state.elementalTemples.fadeNoticePending) {
      this.state.elementalTemples.fadeNoticePending = false;
      this.hud.showFeedback(MAGIC_FADE_NOTICE, false);
      this.onCriticalChanged();
    }

    this.loop = new FixedStepLoop(FIXED_STEP_MS, (stepMs) => {
      if (this.openingPanel.isOpen) return;
      this.previousPlayerX = this.state.player.x;
      this.previousPlayerY = this.state.player.y;
      this.previousRenderPlayerPosition = movementRenderPoint(this.state.player, this.gridMovement);
      this.previousElevation = (this.state.player.elevation ?? 0) / MILLIBLOCKS;
      const wasGrounded = this.gridMovement.grounded;
      const acceptingQueuedStep = this.queuedStep !== null && !this.gridMovement.moving;
      this.hudDirty = true;
      const discoveriesBefore = this.state.regionalProgress.discoveredLandmarkIds.length;
      const millBefore = this.state.regionalProgress.windmill;
      if (stepMovement(
        this.state,
        this.intent,
        stepMs,
        this.gridMovement,
        (result) => this.onExposureDefeat(result),
        (reports) => this.onAbsentBaseRaids(reports),
        undefined,
        (result) => this.onSiteSearch(result),
        (event) => this.onFishingEvent(event),
        (event) => this.onRecallEvent(event),
      )) {
        // Wildlife can change every tick. Batch visual work after all catch-up
        // steps and use ordinary autosaves for these ongoing simulation changes.
        this.simulationVisualsDirty = true;
      }
      const elevation = (this.state.player.elevation ?? 0) / MILLIBLOCKS;
      this.stairOffset = elevation - this.stairMotion.update(this.previousElevation, elevation, wasGrounded, this.gridMovement.grounded, stepMs / 1000);
      if (acceptingQueuedStep && (this.gridMovement.moving
        || this.state.player.x !== this.previousPlayerX || this.state.player.y !== this.previousPlayerY)) {
        this.queuedStep = null;
        this.intent = { ...NO_MOVE, sprint: this.intent.sprint === true };
      }
      this.announceReadyCommissions();
      if (recallIsDue(this.state)) this.performRecall();
      this.announceLieutenant();
      if (millBefore === 'searching' && this.state.regionalProgress.windmill === 'belt') {
        this.hud.showFeedback('Found the leather drive belt. Bring it back to Orin at the Farm.', true);
        this.onCriticalChanged();
      }
      if (this.state.regionalProgress.discoveredLandmarkIds.length > discoveriesBefore) {
        const landmarkId = this.state.regionalProgress.discoveredLandmarkIds.at(-1);
        const definition = landmarkId ? regionalIdentityForLandmark(landmarkId) : null;
        if (definition) {
          this.hud.showFeedback(
            `Discovered ${definition.landmark.name} · +${definition.discoveryReward.coins} coins`,
            true,
          );
          this.navigator.refresh(true);
        }
      }
    });

    this.updateEntityChunkActivation();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.teardown, this);
  }

  private onExposureDefeat(result: PlayerDefeatResult): void {
    const loss = result.lostItemCount > 0 ? ' Carried inventory lost; storage boxes are safe.' : '';
    const cause = result.cause === 'raider'
      ? 'The Hollow cut you down.'
      : result.cause === 'creature'
        ? 'A wild creature defeated you.'
        : result.cause === 'npc' ? 'A resident defeated you while defending themself.' : 'Exposure reduced your health to 0.';
    this.hud.showFeedback(`${cause} Choose where to awaken.${loss}`, false);
    resetGridMovement(this.gridMovement);
    this.onCriticalChanged();
    this.respawnPanel.refresh(true);
    this.refreshHudNow();
  }

  private performRespawn(destinationId: string): RespawnCommandResult {
    const previousAreaKey = this.state.currentArea.key;
    const result = chooseRespawn(this.state, destinationId);
    if (!result.ok) return result;

    this.respawnPanel.refresh(true);
    resetGridMovement(this.gridMovement);
    this.snapRenderPoseToState();
    this.hud.showFeedback(result.message, true);
    this.onCriticalChanged();
    this.refreshHudNow();
    if (this.state.currentArea.key !== previousAreaKey) this.beginAreaTransition();
    return result;
  }

  /** The id of the Hollow Lieutenant already announced, so it is said once. */
  private announcedLieutenantId: string | null = null;

  /** Hollow Heat at its top tier sends a Lieutenant: say so the moment it arrives. */
  private announceLieutenant(): void {
    const lieutenant = this.state.raiders.find((raider) => raider.lieutenant);
    if (!lieutenant || lieutenant.id === this.announcedLieutenantId) return;
    this.announcedLieutenantId = lieutenant.id;
    this.hud.showFeedback('A Hollow Lieutenant is hunting you · kill it for a Vault Key, or leave the area', false, 6000);
  }

  /** The Recall Flare went out this tick; a completed one is carried out by performRecall. */
  private onRecallEvent(event: RecallAdvance): void {
    if (event.kind !== 'cancelled') return;
    this.hud.showFeedback(event.message, false);
    this.onCriticalChanged();
    this.refreshHudNow();
  }

  /** A burned-through Recall Flare: the same fade cut and area change as a waystone. */
  private performRecall(): void {
    const previousAreaKey = this.state.currentArea.key;
    const result = completeRecall(this.state);
    this.hud.showFeedback(result.message, result.ok);
    resetGridMovement(this.gridMovement);
    this.intent = NO_MOVE;
    this.snapRenderPoseToState();
    this.onCriticalChanged();
    this.refreshHudNow();
    if (this.state.currentArea.key !== previousAreaKey) this.beginAreaTransition();
  }

  private performWaystoneTravel(destinationAreaKey: string): WaystoneTravelResult {
    if (!this.interiorSession.allowsWorldInteraction) return { ok: false, message: 'Finish your conversation before using a waystone.' };
    const previousAreaKey = this.state.currentArea.key;
    const result = travelViaWaystone(this.state, destinationAreaKey);
    this.hud.showFeedback(result.message, result.ok);
    if (result.ok) this.arriveFromTravel(previousAreaKey);
    return result;
  }

  /** The Teleporter's confirmed trip. A refusal stays on the map, where the question was asked. */
  private performTeleport(spot: TeleportSpot): WaystoneTravelResult {
    if (!this.interiorSession.allowsWorldInteraction) return { ok: false, message: 'Finish your conversation before teleporting.' };
    const previousAreaKey = this.state.currentArea.key;
    const result = teleportTo(this.state, spot);
    if (!result.ok) return result;
    this.hud.showFeedback(result.message, true);
    this.arriveFromTravel(previousAreaKey);
    return result;
  }

  /** Settle the view after an instant trip, with the area transition when the region changed. */
  private arriveFromTravel(previousAreaKey: string): void {
    resetGridMovement(this.gridMovement);
    this.intent = NO_MOVE;
    this.snapRenderPoseToState();
    this.onCriticalChanged();
    this.refreshHudNow();
    if (this.state.currentArea.key !== previousAreaKey) this.beginAreaTransition();
  }

  /**
   * A base lost while the player was somewhere else must never be a silent
   * loss, so the round's off-screen outcome is reported the moment it settles.
   */
  private onAbsentBaseRaids(reports: readonly AbsentBaseRaidReport[]): void {
    const losses = reports.filter((report) => report.destroyed.length > 0);
    this.onCriticalChanged();
    if (losses.length === 0) {
      this.hud.showFeedback('Remote defenses held · Check rewards in Stats → Homestead defense', true);
      return;
    }
    // One short line, never the full list of what broke: a long roll call at
    // dawn read as a wall of text. The count still makes the loss visible.
    const lost = losses.reduce((sum, report) => sum + report.destroyed.length, 0);
    const where = losses.length === 1 ? losses[0]!.areaName : `${losses.length} bases`;
    this.hud.showFeedback(`The Hollow hit ${where} · ${lost} structure${lost === 1 ? '' : 's'} lost`, false);
  }

  override update(_time: number, deltaMs: number): void {
    if (!this.simulationReady()) return;
    this.respawnPanel.refresh();
    this.frameTimes.record(deltaMs);
    if (this.transitioningArea) {
      this.intent = NO_MOVE;
      this.queuedStep = null;
      return;
    }
    const inputBlocked = this.state.pendingRespawn || this.openingPanel.isOpen || this.adminPanel.open || this.navigator.largeMapOpen;
    // A captured mouse lets go the moment a panel needs the cursor.
    if (document.pointerLockElement && !this.mouseCaptureAllowed()) document.exitPointerLock();
    this.updateFirstPersonMode(deltaMs, Boolean(inputBlocked));
    this.intent = inputBlocked
      ? NO_MOVE
      : this.interiorSession.allowsWorldInteraction
        ? this.gatherInput()
        : NO_MOVE;
    // The last direction the player moved is where a snare goes when nothing
    // is locked: "in front of the character" in the free-movement sense.
    if (this.intent.x !== 0 || this.intent.y !== 0) {
      this.lastAim = { x: this.intent.x, y: this.intent.y };
      this.hasWalked = true;
    }
    const areaKeyBeforeMovement = this.state.currentArea.key;
    const movingBefore = this.gridMovement.moving;
    const poseBefore = this.queuedStepPose();
    this.updateFlightTest(Boolean(inputBlocked));
    const alpha = this.loop.advance(deltaMs);
    const arrowHits = takePlayerArrowHits(this.state);
    if (arrowHits.length) this.projectileHits = { area: this.state.currentArea.key, at: this.time.now, hits: arrowHits };
    this.soundEffects.impacts(arrowHits);
    for (const hit of arrowHits) {
      // Elemental temples report their own outcome (sigil lit, seal holds, seam cracked…).
      if (hit.kind === 'temple') {
        if (hit.message) this.hud.showFeedback(hit.message, true);
        this.onCriticalChanged(); this.refreshHudNow(); continue;
      }
      this.spawnFloatingText(hit.x, hit.y, `${hit.countered ? 'Counter! ' : ''}−${hit.damage}${hit.killed ? ' · Down!' : ''}`);
      const structureHealth = hit.kind === 'structure' && !hit.killed ? this.structureHealthLine(hit.id) : null;
      if (structureHealth) this.hud.showFeedback(structureHealth, true, STRUCTURE_HEALTH_FLASH_MS);
      else this.hud.showFeedback(hit.killed ? hit.kind === 'resource' ? 'Resource depleted' : hit.kind === 'structure' ? 'Structure destroyed' : 'Target down' : hit.projectileKind === 'fireball' ? 'Fireball hit' : hit.projectileKind === 'lightning' ? 'Bolt hit' : 'Arrow hit', true);
      this.syncGroundDrops();
      if (hit.kind === 'npc') this.hud.showFeedback(hit.killed ? `${npcDefinition(hit.id as NpcId).name} is dead. The other residents will remember.` : `${npcDefinition(hit.id as NpcId).name} · ${npcHp(this.state, hit.id as NpcId)}/${NPC_VITALS[hit.id as NpcId].hp} HP`, true);
      if (hit.kind === 'resource' || hit.kind === 'structure' || hit.kind === 'npc') { this.simulationVisualsDirty = true; this.onCriticalChanged(); }
      this.refreshHudNow();
    }
    // Area spells (magic-and-tools-plan.md): one number per body touched, one summary line.
    const spellHits = takeSpellHits(this.state);
    this.soundEffects.impacts(spellHits);
    if (spellHits.length) {
      for (const hit of spellHits) this.spawnFloatingText(hit.x, hit.y, `${hit.countered ? 'Counter! ' : ''}−${hit.damage}${hit.burn ? ' 🔥' : ''}${hit.killed ? ' · Down!' : ''}`);
      const downs = spellHits.filter(hit => hit.killed).length;
      if (downs) this.hud.showFeedback(downs > 1 ? `${downs} targets down` : 'Target down', true);
      else if (!spellHits.every(hit => hit.burn)) this.hud.showFeedback(`${magicAbility(spellHits[0]!.spell).label} hit ${new Set(spellHits.map(hit => hit.id)).size}`, true);
      this.syncGroundDrops();
      if (downs) this.onCriticalChanged();
      this.refreshHudNow();
    }
    // What a hunted Hollow left, over the plain "Target down" (docs/building-materials-and-hollow-hunts.md).
    const huntRewards = takeHuntRewards(this.state);
    if (huntRewards.length) {
      for (const reward of huntRewards) this.spawnFloatingText(reward.x, reward.y - TILE_SIZE, reward.message);
      this.hud.showFeedback(huntRewards.map((reward) => reward.message).join(' · '), true, HUNT_REWARD_FLASH_MS);
      this.huntRewardUntil = this.time.now + HUNT_REWARD_FLASH_MS;
      this.syncGroundDrops();
      this.onCriticalChanged();
      this.refreshHudNow();
    }
    // Reactions (spell-modifiers-plan.md, Phase 4): name what went off, over the hit line.
    const reactions = takeSpellReactions(this.state);
    if (reactions.length) {
      this.hud.showFeedback(`${[...new Set(reactions.map(event => SPELL_REACTIONS[event.reaction].label))].join(' · ')}!`, true, 1_800);
      this.refreshHudNow();
    }
    // Practice dummies: one running line of hits, damage, damage per second, statuses and reactions, over all of that.
    const practice = this.practiceReadout.record(this.time.now,
      [...arrowHits, ...spellHits].filter(hit => hit.kind === 'dummy'), id => spellStatusesOn(this.state, 'dummy', id),
      reactions.filter(event => event.target === 'dummy').map(event => SPELL_REACTIONS[event.reaction].label));
    if (practice) this.hud.showFeedback(practice, true, 3_500);
    // A spell level: its own banner, a jingle and a ring in the spell's colour, then save it.
    const levelUps = takeSpellLevelUps(this.state);
    if (levelUps.length) {
      const last = levelUps[levelUps.length - 1]!;
      this.soundEffects.play('level-up');
      this.hud.showSpellLevelUp(spellLevelUpText(this.state, last));
      if (isPacketSpell(last.spell)) pushVisual(this.state, { spell: last.spell, kind: 'nova', radiusPx: TILE_SIZE * 2,
        points: [{ x: Math.round(this.state.player.x), y: Math.round(this.state.player.y) }] });
      this.onCriticalChanged();
    }
    // Runes: one ready to unlock, or one that grew. A choice matters more, so it is the one shown.
    const runeEvents = takeRuneEvents(this.state);
    if (runeEvents.length) {
      this.soundEffects.play('level-up');
      this.hud.showSpellLevelUp(runeEventText(this.state, runeEvents.find(event => event.kind === 'choice') ?? runeEvents[runeEvents.length - 1]!));
      this.onCriticalChanged();
    }
    // Wands (a raider's drop, one crumbling), then a Masterwork found, which matters most.
    const wandEvents = takeWandEvents(this.state);
    if (wandEvents.length) { this.hud.showFeedback(wandEvents.join(' · '), true, 3_500); this.onCriticalChanged(); }
    const masterworks = takeMasterworkDiscoveries(this.state);
    if (masterworks.length) {
      const found = masterworks[masterworks.length - 1]!;
      this.soundEffects.play('blueprint');
      this.hud.showFeedback(`Masterwork found: ${MASTERWORKS[found].label} · ${masterworkSummary(this.state.gameBalance.masterworks, found)}`, true, 5_000);
      this.onCriticalChanged();
    }
    // Elemental temples: say what changed (a door opens, a sigil fades) after any hit message, so the outcome wins and keep the chamber goal on screen.
    const round = this.state.homesteadDefense?.active;
    if (round && !round.left) {
      const tunnel = this.state.raidEmergences?.find(e => e.id === round.bossId && e.warningAtTick <= this.state.tick);
      const cue = this.state.raiders.reduce((last,r) => Math.max(last, r.siegeStrike?.tick ?? -1), tunnel?.emergesAtTick ?? -1);
      if (cue > this.siegeCue) { this.soundEffects.play('stone-break'); this.siegeCue = cue; }
    }
    if (takeHammerHit(this.state)) this.soundEffects.play('gather-stone');
    if (takeSealBreak(this.state) || takeWardenImpact(this.state)) this.soundEffects.play('stone-break');
    const templeEvents = takeTempleEvents(this.state);
    if (templeEvents.length) { this.soundEffects.play('temple-shift'); this.hud.showFeedback(templeEvents.join(' · '), true); this.onCriticalChanged(); }
    syncTempleSignVisit(this.state);
    const openSign = this.templeSignCard?.openSign;
    if (openSign && (!this.state.templeInstance || this.state.pendingRespawn
      || Math.hypot(this.state.player.x - (openSign.sign.x + .5) * TILE_SIZE, this.state.player.y - (openSign.sign.y + .5) * TILE_SIZE) > TEMPLE_SIGN_REACH_PX * 1.8)) this.templeSignCard?.close();
    // Wordless temples show what to do in the room itself; ?templeText=1 brings the old panel back.
    const signLayout = activeTemple(this.state)?.layout;
    this.templeObjective?.update(signLayout && templeIsWordless(signLayout) && !templeTextPanelWanted() ? null : templeGuidance(this.state));
    this.adventureObjective?.update(import.meta.env.DEV && this.state.currentArea.key === FROSTMERE
      ? frostmereGuidance(this.state) : silverfallGuidance(this.state));
    this.hurtVignette.observe(this.state.player.hp, this.state.player.maxHp, this.state.pendingRespawn !== null);
    const tutorialEvent = this.tutorialWatcher.observe(tutorialFrameFrom(this.state, firstPersonView.look.yawDegrees));
    if (tutorialEvent) this.reportTutorialEvent(tutorialEvent);
    // The card steps aside for a conversation, so Lyra's pages read cleanly.
    this.tutorialPrompt?.update(this.state, this.state.pendingRespawn !== null || this.npcDialogue.isOpen,
      this.inventoryPanel.open || this.hud.getOpenFacilityId() !== null);
    this.soundEffects.observe(this.state, {
      indoors: this.interiorAudio.getSnapshot().activeSoundscape !== null,
      // A whiff swings silently: the strike sounds are impacts, and nothing was hit.
      strike: this.playerActionVisual && !this.playerActionVisual.whiff ? { id: this.playerActionVisual.startedAt, kind: this.playerActionVisual.kind } : null,
    });
    if (this.state.currentArea.key !== areaKeyBeforeMovement) {
      if (this.seamlessArea(this.state.currentArea.key)) this.continueAcrossBorder();
      else this.beginAreaTransition();
      return;
    }
    if (this.simulationVisualsDirty) {
      this.simulationVisualsDirty = false;
      this.syncResourceIndex();
      this.syncGroundDrops();
      this.buildMode.syncPlaced();
      this.onMoved();
    }
    this.updateTownVisit();
    this.retireQueuedStep(movingBefore, poseBefore);
    this.hud.setWinded(this.gridMovement.winded);
    if (this.interiorSession.allowsWorldInteraction
      && (this.state.player.x !== poseBefore.x || this.state.player.y !== poseBefore.y)) this.onMoved();
    if (!inputBlocked) {
      if (this.hud.magicPressed || this.mouseMagicHeld) this.repeatHeldMagic();
      this.updateSustainedFire();
    }

    if (firstPersonView.active && this.buildMenu.isBuildMode && !inputBlocked && this.interiorSession.allowsWorldInteraction) {
      const { yawDegrees, pitchDegrees } = firstPersonView.look;
      // Third person aims from under the crosshair, over the right shoulder.
      const shoulder = firstPersonView.thirdPerson
        ? thirdPersonShoulderOffset(yawDegrees, firstPersonView.thirdPersonZoom) : { x: 0, y: 0 };
      const player = { x: this.state.player.x / TILE_SIZE + shoulder.x, y: this.state.player.y / TILE_SIZE + shoulder.y };
      if (this.buildMode.placing) {
        const placement = this.buildMode.getPresentationState();
        const ceiling = placement?.layer === 'ceiling';
        const point = firstPersonBuildPoint(player, yawDegrees, pitchDegrees, 5,
          placement?.definitionId.endsWith('-wall') || ceiling ? this.state.buildings : [],
          ceiling ? this.state.buildings : [], this.renderElevation);
        this.buildMode.moveGhostToWorld(point.x * TILE_SIZE, point.y * TILE_SIZE, true, point.ceilingLevel);
      }
      if (this.buildMode.deleteMode) {
        // Upgrade and Delete light the part the crosshair touches first.
        const ray = firstPersonEyeRay(player, yawDegrees, pitchDegrees, this.renderElevation);
        this.buildMode.aimDeleteAtBuilding(pickBuildingAlongRay(this.state.buildings, ray.origin, ray.direction, 7));
      }
    }
    // Walking changes range/overlap validity while a ghost is out.
    if (this.buildMode.placing) this.buildMode.refreshValidity();
    // The placement action bar owns the bottom-center while a ghost (or a
    // delete cursor) is out. In overhead view the d-pad aims it; first person
    // keeps ordinary walking and uses the look direction to aim.
    const aiming = this.buildMode.placing || this.buildMode.deleteMode;
    this.hotbar.setSuppressed(this.buildMenu.isBuildMode);
    this.hud.setBuildMode(this.buildMenu.isBuildMode);
    this.joystick.setPadShown(!firstPersonView.active, usingMouseAndKeyboard());
    this.joystick.setPlacementMode(aiming && !firstPersonView.active);

    this.watchForLevelUp();
    this.renderPlayerPose(alpha);
    this.updateEntityChunkActivation();
    this.syncWildCreaturePositions();
    this.navigator.refresh();
    this.updateTargetIndicators();
    this.updateCrosshairTarget();
    this.updateSiteHud();
    this.fishingPanel.update(this.state.pendingRespawn ? null : this.state.fishing.session);
    this.syncFacilityInteraction();
    this.refreshHudIfDue();
  }

  /**
   * Keep the requested view during building as well as exploration.
   * Transitions and respawning temporarily suspend first person.
   */
  private updateFirstPersonMode(deltaMs: number, inputBlocked: boolean): void {
    const active = firstPersonView.requested === 'first-person'
      && !this.transitioningArea
      && !this.state.pendingRespawn;
    if (active && !this.firstPersonLookPrimed) {
      // Look down the overhead view's "up", so the first step forward goes the
      // way the stick went a moment ago.
      firstPersonView.look.yawDegrees = cameraOrientationFromTenths(this.state.gameBalance.camera).yawDegrees;
      firstPersonView.look.pitchDegrees = 0;
      this.firstPersonLookPrimed = true;
    }
    if (active !== this.wasFirstPerson) this.entityActivationDirty = true;
    this.wasFirstPerson = active;
    firstPersonView.active = active;
    this.hud.setFirstPersonLayout(active);
    // Keyboard fallback for desktop: E is the action key, so the arrows turn.
    // The turn is applied directly from the held key, with no easing.
    if (active && !inputBlocked && this.altKeys) {
      const turn = (this.altKeys.left.isDown ? 1 : 0) - (this.altKeys.right.isDown ? 1 : 0);
      if (turn !== 0) firstPersonView.look.turnBy(turn * KEYBOARD_TURN_DEGREES_PER_SECOND * Math.min(deltaMs, 100) / 1000);
    }
  }

  /** Pick what the crosshair is on and hand it to the HUD and the focus ring. */
  private updateCrosshairTarget(): void {
    if (!firstPersonView.active) {
      this.crosshairTarget = null;
      this.firstPersonHud?.update(false, null, null);
      return;
    }
    if (this.buildMode.placing || this.buildMode.deleteMode) {
      this.crosshairTarget = null;
      this.presentationTarget = null;
      this.firstPersonHud?.update(true, null, null);
      return;
    }
    // Third person picks by where the character faces, not by the crosshair:
    // the camera orbits freely, so the crosshair says little about intent.
    const target = this.tapLockCandidate() ?? this.nearbyForgeAction() ?? (firstPersonView.thirdPerson
      ? pickFacingTarget(this.state.player, this.bodyFacing(), this.crosshairCandidates(), TILE_SIZE)
      : pickCrosshairTarget(
        this.state.player,
        groundForward(firstPersonView.look.yawDegrees),
        this.crosshairCandidates(),
      ));
    // The HUD banner follows this through hudTargets(); writing it here as well
    // made two writers disagree every HUD refresh, and the banner flashed.
    this.crosshairTarget = target;
    // Desktop locks by aiming: the crosshair on a tree is the lock lesson.
    if (target?.kind === 'resource' && usingMouseAndKeyboard() && activeTutorialBeat(this.state)?.id === 'lock-tree'
      && this.state.resourceNodes.some((node) => node.id === target.id && node.kind === 'tree')) this.reportTutorialEvent('lock-tree');
    if (target && target.kind !== 'raider' && target.kind !== 'building') {
      this.presentationTarget = { kind: target.kind, id: target.id, x: target.x, y: target.y, label: target.label };
    } else if (target) {
      this.presentationTarget = { kind: target.kind === 'raider' ? 'raider' : 'creature', id: target.id, x: target.x, y: target.y, label: target.label };
    }
    const building = target?.kind === 'building' || target?.kind === 'facility' ? this.buildingsById.get(target.id) ?? null : null;
    const showTarget = !this.hideRaiderNameplates || target?.kind !== 'raider';
    this.firstPersonHud?.update(true, showTarget ? target?.label ?? null : null, building
      ? {
          label: isStructureDamaged(building) ? 'Repair' : 'Inspect',
          run: () => this.openBuildingItemMenu(building, window.innerWidth / 2, window.innerHeight / 2),
        }
      : null, showTarget ? this.crosshairTargetHealth(target, building) : null);
  }

  /** How far a tap can lock, and how far a lock follows before it lets go. */
  private tapLockRangePx(): number {
    return Math.max(strikeReachPx(this.state), playerShotRangePx(this.state), boltBalance(this.state).rangePx,
      TAMING_RANGE_PX, TILE_SIZE * 8);
  }

  /** The tap lock as a crosshair candidate, dropping it once its subject is gone or out of leash. */
  private tapLockCandidate(): CrosshairCandidate | null {
    const lock = this.tapLock;
    if (!lock) return null;
    const leash = this.tapLockRangePx() + TILE_SIZE * 3;
    for (const candidate of this.crosshairCandidates(true)) {
      if (candidate.kind !== lock.kind || candidate.id !== lock.id) continue;
      if (Math.hypot(candidate.x - this.state.player.x, candidate.y - this.state.player.y) > leash) break;
      return candidate;
    }
    this.tapLock = null;
    return null;
  }

  /**
   * A single tap on the first/third-person look pad: lock the raider, creature,
   * resident, or resource drawn nearest the finger, or let go of the lock on empty ground.
   * Picking is in screen space against each body's upright span, so a tap on
   * a tree's crown or a raider's head both count.
   */
  private handleLookTap(clientX: number, clientY: number, project: WorldProjector): void {
    if (this.buildMode.placing || this.buildMode.deleteMode || this.buildMenu.isBuildMode) return;
    const range = this.tapLockRangePx();
    let best: { candidate: CrosshairCandidate; score: number } | null = null;
    for (const candidate of this.crosshairCandidates(true)) {
      if (candidate.kind !== 'raider' && candidate.kind !== 'creature' && candidate.kind !== 'resource' && candidate.kind !== 'npc' && candidate.kind !== 'dummy') continue;
      if (Math.hypot(candidate.x - this.state.player.x, candidate.y - this.state.player.y) > range) continue;
      const node = candidate.kind === 'resource' ? this.resourceNodesById.get(candidate.id) : null;
      const raider = candidate.kind === 'raider' ? this.state.raiders.find(enemy => enemy.id === candidate.id) : undefined;
      const top = raider ? RAIDER_BODY[raider.kindId].top : node ? (node.kind === 'tree' ? 2.4 : node.kind === 'berry-bush' ? .9 : 1)
        : candidate.kind === 'dummy' ? PRACTICE_DUMMY_TOP_TILES : 1.3;
      const feet = project(candidate.x, candidate.y, 0);
      const head = project(candidate.x, candidate.y, top);
      const center = feet && head ? null : project(candidate.x, candidate.y, top * .55);
      const base = feet ?? center;
      const crown = head ?? center;
      if (!base || !crown) continue;
      const distance = distanceToSegment(clientX, clientY, base, crown);
      // Nearer bodies draw bigger, so the tap slack grows with their on-screen height.
      const slack = Math.max(TAP_LOCK_MIN_SLACK_PX, Math.min(90, Math.hypot(crown.x - base.x, crown.y - base.y) * .45));
      if (distance > slack) continue;
      const score = distance / slack;
      if (!best || score < best.score) best = { candidate, score };
    }
    if (!best) {
      if (this.tapLock) this.hud.showFeedback('Target released', true);
      this.tapLock = null;
      return;
    }
    const { kind, id, label } = best.candidate;
    this.tapLock = kind === 'npc' ? { kind, id: id as NpcId } : kind === 'dummy' ? { kind, id } : { kind: kind as CombatTarget['kind'], id };
    this.hud.showFeedback(`Locked on ${label}`, true);
    if (kind === 'resource' && this.state.resourceNodes.some((node) => node.id === id && node.kind === 'tree')) this.reportTutorialEvent('lock-tree');
    this.updateCrosshairTarget();
  }

  /** The aimed target's health, shown under its name only once it has been hit. */
  private crosshairTargetHealth(target: CrosshairCandidate | null, building: BuildingState | null): { hp: number; maxHp: number } | null {
    if (!target) return null;
    let pool: { hp: number; maxHp: number } | null = null;
    if (target.kind === 'raider') pool = this.state.raiders.find((raider) => raider.id === target.id) ?? null;
    else if (target.kind === 'creature') pool = this.creaturesById.get(target.id) ?? null;
    else if (target.kind === 'npc') pool = { hp: npcHp(this.state, target.id as NpcId), maxHp: NPC_VITALS[target.id as NpcId].hp };
    else if (target.kind === 'resource') pool = this.resourceNodesById.get(target.id) ?? null;
    else if (building) {
      const maxHp = structureMaxHp(building, this.state.gameBalance);
      pool = maxHp === null ? null : { hp: structureHp(building, this.state.gameBalance)!, maxHp };
    }
    return pool && pool.hp < pool.maxHp ? { hp: pool.hp, maxHp: pool.maxHp } : null;
  }

  /** Everything a tap could have meant, as ground points with a reach. */
  private *crosshairCandidates(includeNeutralNpcs = false): Generator<CrosshairCandidate> {
    const worksite = nearbyRestorationWorksite(this.state);
    if (worksite) yield {
      kind: 'restoration', id: 'resident-worksite', x: (worksite.tileX + .5) * TILE_SIZE, y: (worksite.tileY + .5) * TILE_SIZE,
      label: 'Rebuild Elaris', reachPx: INTERACTION_RANGE_PX,
    };
    // An unfinished civic building's outline (shared-elaris-plan.md).
    const civic = worksite ? null : this.civicPrompt();
    if (civic) yield {
      kind: 'restoration', id: `civic-${civic.id}`, x: civic.x, y: civic.y,
      label: 'Rebuild Elaris', reachPx: (CIVIC_REACH_TILES + .5) * TILE_SIZE,
    };
    const strikeReach = strikeReachPx(this.state);
    const combatReach = Math.max(strikeReach, TAMING_RANGE_PX, TILE_SIZE * 8);
    for (const raider of this.state.raiders) {
      yield { kind: 'raider', id: raider.id, x: raider.x, y: raider.y,
        label: raiderDefinition(raider.kindId).displayName, reachPx: combatReach };
    }
    for (const creature of this.state.wildCreatures) {
      yield {
        kind: 'creature', id: creature.id, x: creature.x, y: creature.y,
        label: leveledCreatureDefinition(this.state, creature).displayName, reachPx: combatReach,
      };
    }
    // Practice dummies take any swing, arrow or spell, so they are aimed at like an enemy.
    for (const dummy of practiceDummies(this.state)) {
      yield { kind: 'dummy', id: dummy.id, x: dummy.x, y: dummy.y, label: 'Practice dummy', reachPx: combatReach };
    }
    for (const npc of livingNpcsInRoom(this.state)) {
      if (includeNeutralNpcs || npcIsHostile(this.state, npc.id)) yield {
        kind: 'npc', id: npc.id, x: npc.x, y: npc.y, label: npcDefinition(npc.id).name, reachPx: combatReach,
      };
    }
    for (const node of this.state.resourceNodes) {
      if (node.hp <= 0) continue;
      yield {
        kind: 'resource', id: node.id, x: node.x, y: node.y,
        label: node.kind === 'berry-bush' ? 'Berry bush' : node.kind[0]!.toUpperCase() + node.kind.slice(1),
        reachPx: strikeReach,
      };
    }
    for (const drop of this.state.groundDrops) {
      yield { kind: 'drop', id: drop.id, x: drop.x, y: drop.y, label: `Pick up ${drop.amount} ${itemWord(drop.resource)}`, reachPx: INTERACTION_RANGE_PX };
    }
    for (const site of liveAreaSites(this.state)) {
      const searched = currentSiteProgress(this.state, site.id).searched;
      for (const container of site.containers) {
        if (searched.includes(container.index)) continue;
        yield {
          kind: 'site-container', id: `${site.id}#${container.index}`, x: container.x, y: container.y,
          label: containerActionLabel(this.state, container), reachPx: INTERACTION_RANGE_PX,
        };
      }
    }
    for (const building of this.buildingsById.values()) {
      const facility = FACILITY_PANEL_DEFINITIONS.has(building.definitionId);
      if (!facility && !this.buildMenu.isBuildMode) continue;
      yield {
        kind: facility ? 'facility' : 'building', id: building.id,
        x: (building.tileX + 0.5) * TILE_SIZE, y: (building.tileY + 0.5) * TILE_SIZE,
        label: buildableById(building.definitionId).displayName,
        reachPx: facility ? FACILITY_INTERACTION_RANGE_PX : TILE_SIZE * 3,
      };
    }
    const townBench = elarisPublicWorkbenchFacility(this.state);
    if (townBench) {
      yield {
        kind: 'facility', id: townBench.id,
        ...elarisPublicWorkbenchCenterPx(), label: 'Craft', reachPx: FACILITY_INTERACTION_RANGE_PX,
      };
    }
    // The public Storage Box in front of the Market: town content, each player's own contents.
    if (elarisPublicStorage(this.state)) {
      yield { kind: 'facility', id: ELARIS_PUBLIC_STORAGE_ID, ...elarisPublicStorageCenterPx(), label: 'Storage', reachPx: FACILITY_INTERACTION_RANGE_PX };
    }
    // Keepers and things to examine, in the building the player stands in.
    const building = townBuildingAroundPlayer(this.state);
    if (building) {
      for (const hotspot of npcTownInterior(this.state, building)?.hotspots ?? []) {
        yield {
          kind: 'town-hotspot', id: `${building.id}:${hotspot.id}`,
          x: Math.round((building.footprint.tileX + hotspot.x) * TILE_SIZE),
          y: Math.round((building.footprint.tileY + hotspot.y) * TILE_SIZE),
          label: townHotspotLabel(hotspot), reachPx: INTERIOR_INTERACTION_RANGE_TILES * TILE_SIZE,
        };
      }
    }
  }

  /**
   * What the action button says near a site: "Searching…" while a search runs,
   * else "Search Crate" for the crate under the crosshair (first person) or the
   * nearest crate in reach (overhead).
   */
  private siteContextAction(): { label: string; hint: string } | null {
    if (this.state.activeSearch) return { label: 'Searching…', hint: 'Hold still · moving or a hit stops the search' };
    if (firstPersonView.active) {
      return this.crosshairTarget?.kind === 'site-container'
        ? { label: this.crosshairTarget.label, hint: `${this.crosshairTarget.label} · E` }
        : null;
    }
    const nearest = nearestSearchableContainer(this.state);
    if (!nearest) return null;
    const label = containerActionLabel(this.state, nearest.container);
    return { label, hint: `${label} · E` };
  }

  /** An unsearched site container under an overhead tap, if any. */
  private siteContainerAtWorld(worldX: number, worldY: number): { siteId: string; index: number } | null {
    for (const site of liveAreaSites(this.state)) {
      const searched = currentSiteProgress(this.state, site.id).searched;
      for (const container of site.containers) {
        if (searched.includes(container.index)) continue;
        if (Math.abs(worldX - container.x) <= TILE_SIZE * 0.75 && Math.abs(worldY - container.y) <= TILE_SIZE * 0.75) {
          return { siteId: site.id, index: container.index };
        }
      }
    }
    return null;
  }

  private performSiteSearch(siteId: string, containerIndex: number): void {
    const result = beginSiteSearch(this.state, siteId, containerIndex);
    this.hud.showFeedback(result.message, result.ok);
    if (result.ok) this.simulationVisualsDirty = true;
    this.refreshHudNow();
  }

  /**
   * The way the drawn character faces: the last way walked (the third-person
   * body holds that heading while the camera orbits), or the sim facing before
   * the player has moved at all.
   */
  private bodyFacing(): { x: number; y: number } {
    // Standing still in third person, the character turns to the crosshair.
    if (firstPersonView.active && firstPersonView.thirdPerson && this.intent.x === 0 && this.intent.y === 0) {
      return groundForward(firstPersonView.look.yawDegrees);
    }
    if (this.hasWalked) return this.lastAim;
    return { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }[this.state.player.facing];
  }

  /** "Forward" for aimed actions: the look in first person, the body in third person, else the last way walked. */
  private aimForward(): { x: number; y: number } {
    if (!firstPersonView.active) return this.lastAim;
    return firstPersonView.thirdPerson ? this.bodyFacing() : groundForward(firstPersonView.look.yawDegrees);
  }

  /** Where a cast goes: the look direction in first person, else the last way walked. */
  private fishingAim(): { x: number; y: number } {
    const forward = this.aimForward();
    // Facing still counts when the player has not walked since loading.
    const facing = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }[this.state.player.facing];
    const direction = forward.x === 0 && forward.y === 0 ? facing : forward;
    return { x: Math.round(direction.x * 100), y: Math.round(direction.y * 100) };
  }

  /** The action button with a rod in hand: cast, or set the hook on a bite. */
  private performFishingAction(): void {
    if (this.state.pendingRespawn || this.openingPanel.isOpen) return;
    const session = this.state.fishing.session;
    if (session?.stage === 'fight') return;
    if (session) {
      const result = hookFish(this.state);
      this.hud.showFeedback(result.message, result.ok);
      if (result.ok) this.playFishingCue('hook');
    } else {
      const aim = this.fishingAim();
      const result = castLine(this.state, aim.x, aim.y);
      this.hud.showFeedback(result.message, result.ok);
      if (result.ok) {
        this.playFishingCue('cast');
        this.onCriticalChanged();
      }
    }
    this.refreshHudNow();
  }

  /** A bite, a catch or a lost fish this tick. */
  private onFishingEvent(event: FishingEvent): void {
    if (event.kind === 'bite') {
      this.hud.showFeedback('Bite! Tap Hook', true);
      this.playFishingCue('bite');
      this.refreshHudNow();
      return;
    }
    if (event.kind === 'landed') {
      this.hud.showFeedback(event.message, true);
      if (!event.spilled) {
        this.hud.showResourceCollection([{ resource: event.fishId, amount: 1, total: this.state.inventory[event.fishId] }]);
      } else this.syncGroundDrops();
      this.playFishingCue('landed');
    } else {
      this.hud.showFeedback(event.message, false);
      if (event.reason === 'snapped') this.playFishingCue('snap');
    }
    this.onCriticalChanged();
    this.refreshHudNow();
  }

  private playFishingCue(cue: FishingCue): void {
    if (!this.soundEffects.fishing(cue)) playFishingCue(cue);
  }

  /** A search finished or was cut short this tick. */
  private onSiteSearch(result: SiteSearchResult): void {
    if (result.kind === 'interrupted') {
      this.hud.showFeedback(result.message, false);
      return;
    }
    this.hud.showFeedback(result.message, true);
    this.hud.showResourceCollection(result.gains.map(([resource, amount]) => ({
      resource, amount, total: this.state.inventory[resource],
    })));
    if (result.spilled.length > 0) this.syncGroundDrops();
    this.simulationVisualsDirty = true;
    this.onCriticalChanged();
    this.refreshHudNow();
  }

  /**
   * The pinned quest, or the journey's Up next quest, as a world spot. Building
   * quest views walks every quest, so it runs twice a second, not every frame;
   * the per-frame work is only the bearing from the player.
   */
  private resolveTrackedQuest(): TrackedQuestSpot | null {
    const now = performance.now();
    if (now - this.trackedQuestResolvedAt >= WorldScene.TRACKED_QUEST_REFRESH_MS) {
      this.trackedQuestResolvedAt = now;
      const quest = pinnedQuest(this.state) ?? activeQuest(this.state);
      this.trackedQuest = trackedQuestSpot(quest, this.state);
      // A short note when the tracked quest's counter moves (quest-clarity-plan.md Phase 2).
      const note = trackedProgressNote(this.trackedQuestCounter, quest);
      if (note) this.hud.showFeedback(note, true);
      this.trackedQuestCounter = trackedCounter(quest);
      this.resolveTrackedHunt();
    }
    return this.trackedQuest;
  }

  /** The tracked hunt's place, on the same twice-a-second beat as the quest it stands beside. */
  private resolveTrackedHunt(): void {
    const tracked = tutorialRunning(this.state) ? null : trackedHunt();
    this.trackedHuntSpot = trackedHuntSpot(this.state, tracked);
    const key = tracked ? `${tracked.kindId}@${tracked.areaKey}` : '';
    if (this.trackedHuntSpot) { this.openHuntKey = key; return; }
    if (!tracked || this.openHuntKey !== key) { this.openHuntKey = ''; return; }
    // Off-map places have no bearing, but the hunt outside is still on.
    if (huntRegion(this.state, tracked.areaKey).status === 'ready' || this.time.now < this.huntRewardUntil) return;
    this.openHuntKey = '';
    this.hud.showFeedback(huntAdvice(this.state, hollowHunt(tracked.kindId)), true, HUNT_REWARD_FLASH_MS);
  }

  private onHuntTracked(message: string): void {
    this.hud.showFeedback(message, true, HUNT_REWARD_FLASH_MS);
    this.trackedQuestResolvedAt = Number.NEGATIVE_INFINITY;
    this.refreshHudNow();
  }

  private static readonly TRACKED_QUEST_REFRESH_MS = 500;

  /** Compass strip and search ring; both are placed straight from state, no easing. */
  private updateSiteHud(): void {
    const firstPerson = firstPersonView.active;
    if (this.compassStrip) {
      if (firstPerson) {
        // Unrounded, so the strip turns exactly with the view rather than in whole-degree steps.
        const heading = ((-firstPersonView.look.yawDegrees % 360) + 360) % 360;
        const tracked = trackedQuestCompassTarget(this.resolveTrackedQuest(), this.state.currentArea.key, TILE_SIZE, WORLD_TILES);
        const hunt = huntCompassTarget(this.trackedHuntSpot, this.state.currentArea.key, TILE_SIZE, WORLD_TILES);
        const targets = withTrackedQuest(withTrackedHunt(compassTargets(this.state), hunt, TILE_SIZE), tracked, TILE_SIZE);
        this.compassStrip.update(true, compassMarks(heading), compassPips(this.state.player, heading, targets, TILE_SIZE));
      } else {
        this.compassStrip.update(false, [], []);
      }
    }
    // The same ring shows a burning Recall Flare when nothing is being searched.
    this.searchRing?.update(siteSearchProgress(this.state) ?? recallProgress(this.state), firstPerson);
    this.questChallengePanel?.update(questChallengeView(this.state));
  }

  /** The action button in first person: act on the crosshair target exactly as a tap on it would. */
  private performCrosshairAction(target: CrosshairCandidate): void {
    if (this.busyFlying()) return;
    switch (target.kind) {
      case 'restoration':
        if (nearbyRestorationWorksite(this.state) || this.civicPrompt()) this.performRestorationWalkUp();
        return;
      case 'npc':
        this.performNpcAttack(target.id as NpcId);
        return;
      case 'dummy':
        this.performDummyAttack(target.id);
        return;
      case 'raider':
        this.stickyTarget = { kind: 'raider', id: target.id };
        this.performPlayerShot(target.id);
        return;
      case 'creature':
        if (isOpeningTuftle(this.state, target.id)) { this.performOpeningTrust(); return; }
        this.stickyTarget = { kind: 'creature', id: target.id };
        this.performCreatureAttack(target.id);
        return;
      case 'resource':
        this.stickyTarget = { kind: 'resource', id: target.id };
        this.performContextAction(target.id);
        return;
      case 'facility': {
        const building = this.buildingsById.get(target.id)
          ?? (isElarisPublicStorageId(target.id) ? elarisPublicStorage(this.state) : elarisPublicWorkbenchFacility(this.state));
        if (building) this.openFacilityInteraction(building);
        return;
      }
      case 'site-container': {
        const split = target.id.lastIndexOf('#');
        this.performSiteSearch(target.id.slice(0, split), Number(target.id.slice(split + 1)));
        return;
      }
      case 'town-hotspot': {
        const hotspot = this.townHotspotById(target.id);
        if (hotspot) this.performTownHotspot(hotspot);
        return;
      }
      default:
        this.performContextAction();
    }
  }

  getPerformanceSnapshot(): WorldPerformanceSnapshot {
    return {
      frameTimes: this.frameTimes.snapshot(33.33),
      areaTransitions: this.areaTransitionTimes.snapshot(),
      entities: {
        ...this.entityActivation,
        resources: { ...this.entityActivation.resources },
        drops: { ...this.entityActivation.drops },
        creatures: { ...this.entityActivation.creatures },
        structures: { ...this.entityActivation.structures },
      },
      interactionQueries: {
        durations: this.interactionQueryTimes.snapshot(),
        candidates: this.lastInteractionCandidateCount,
        total: this.resourceChunks.size + this.dropChunks.size + this.creatureChunks.size + this.buildingChunks.size,
      },
    };
  }

  private updateEntityChunkActivation(): void {
    const {x,y} = this.state.player;
    // First person sees out to its fog in every direction, not a view rectangle.
    const extent = TILE_SIZE * (firstPersonView.active ? FIRST_PERSON_VIEW_RADIUS_TILES : 24);
    const chunks = activeEntityChunkKeys(chunkViewRectAround(x, y, extent),1);
    const signature = [...chunks].join('|');
    if (!this.entityActivationDirty && signature === this.activeChunkSignature) return;
    const activate = (index: EntityChunkIndex, ids: Set<string>): EntityActivationCounts => {
      ids.clear(); for (const id of index.idsInChunks(chunks)) ids.add(id);
      return {active:ids.size,total:index.size};
    };
    const resources=activate(this.resourceChunks,this.activeResourceIds), drops=activate(this.dropChunks,this.activeDropIds), creatures=activate(this.creatureChunks,this.activeCreatureIds);
    const structures={active:this.buildingChunks.idsInChunks(chunks).size,total:this.buildingChunks.size};
    this.entityActivation={resources,drops,creatures,structures,active:resources.active+drops.active+creatures.active+structures.active,total:resources.total+drops.total+creatures.total+structures.total};
    this.activeChunkSignature=signature; this.entityActivationDirty=false;
  }

  private buildResourceNodes(): void {
    this.resourceChunks.clear(); this.resourceNodesById.clear();
    for (const node of this.state.resourceNodes) { this.resourceNodesById.set(node.id,node); this.resourceChunks.upsert(node.id,node.x,node.y); }
    this.entityActivationDirty = true;
  }

  private syncResourceIndex(): void { this.buildResourceNodes(); }

  private syncGroundDrops(): void {
    this.dropChunks.clear(); this.dropsById.clear();
    for (const drop of this.state.groundDrops) { this.dropsById.set(drop.id,drop); this.dropChunks.upsert(drop.id,drop.x,drop.y); }
    this.entityActivationDirty = true;
  }

  private syncWildCreatures(): void {
    this.creatureChunks.clear(); this.creaturesById.clear();
    for (const creature of this.state.wildCreatures) { this.creaturesById.set(creature.id,creature); this.creatureChunks.upsert(creature.id,creature.x,creature.y); }
    this.entityActivationDirty = true;
  }

  private syncWildCreaturePositions(): void {
    for (const creature of this.state.wildCreatures) {
      const previousChunk = this.creatureChunks.chunkOf(creature.id);
      this.creatureChunks.upsert(creature.id,creature.x,creature.y);
      if (previousChunk !== entityChunkKey(creature.x,creature.y)) this.entityActivationDirty = true;
    }
  }

  /** Facility levels, tempering and scrapping: save at once, and redraw the levelled mesh. */
  /** Say once when a commission becomes ready to report, whatever finished it. */
  private announceReadyCommissions(): void {
    if (this.state.commissions.active.length === 0 && (this.readyCommissionKeys?.size ?? 0) === 0) return;
    const ready = new Set(this.state.commissions.active
      .filter((commission) => isCommissionReady(this.state, commission))
      .map((commission) => commission.key));
    const previous = this.readyCommissionKeys;
    this.readyCommissionKeys = ready;
    if (!previous) return;
    for (const commission of this.state.commissions.active) {
      if (ready.has(commission.key) && !previous.has(commission.key)) {
        this.hud.showFeedback(`Commission ready · ${commissionTitle(this.state, commission)} · report to a board`, true);
      }
    }
  }

  private performBaseUpgrade(result: { ok: boolean; message: string }): void {
    this.hud.showFeedback(result.message, result.ok);
    if (!result.ok) return;
    this.buildMode.syncPlaced();
    this.onCriticalChanged();
    this.refreshHudNow();
  }

  private performTurretAmmo(result: CommandResult): void {
    this.hud.showFeedback(result.message, !result.ok);
    if (!result.ok) return;
    this.buildMode.syncPlaced();
    this.onCriticalChanged();
    this.refreshHudNow();
  }

  private raiderAtWorld(x: number, y: number): RaiderState | null { return entityAtWorld(this.state.raiders,x,y); }

  /**
   * Shoot a raider. A raid is real-time; clicking a raider always shoots.
   */
  private performPlayerShot(raiderId?: string): void {
    if (this.busyFlying()) return;
    if (equippedBow(this.state)) { this.performBowShot(raiderId ? { kind: 'raider', id: raiderId } : undefined); return; }
    const swingStyle = this.heldStrikeVisualStyle();
    // Health before the swing, so damage can be derived here rather than made
    // part of the simulation's return contract. Either command can pick its own
    // target when none is named, so every raider is snapshotted.
    const before = new Map(this.state.raiders.map(raider => [raider.id, { ...raider }]));

    // The bow stays the primary answer whenever it can actually fire — it hits
    // far harder than an axe used as a club. Melee is the fallback for the
    // player caught with no bow, no arrows, or a raider already on top of them.
    let style: StrikeStyle = 'ranged';
    let result = firePlayerShot(this.state, raiderId);
    if (!result.ok) {
      const swing = strikeRaiderMelee(this.state, raiderId);
      if (swing.ok) {
        style = swingStyle;
        result = swing;
      } else {
        // Both refused. The melee complaint is the useful one only when the
        // raider is close enough to swing at; otherwise the shot explains why —
        // except when the shot had nothing to aim at, which needs no complaint.
        // Pressing the action with empty ground ahead is how the player checks
        // that nothing is there, and a toast for it would fire on every press
        // and on every frame of a held button.
        const target = nearestRaiderInRange(this.state, strikeReachPx(this.state));
        if (target) this.hud.showFeedback(swing.message, true);
        else if (result.message !== NO_SHOT_TARGET_MESSAGE) this.hud.showFeedback(result.message, true);
        this.whiffSwing();
        return;
      }
    }

    this.hud.showFeedback(result.message, false);
    // The lock follows whatever was actually struck, exactly as the resource
    // path does. Without this a hostile engaged from the action button — rather
    // than by tapping its model — would never light up or name itself.
    if (result.raiderId && !result.killed) this.stickyTarget = { kind: 'raider', id: result.raiderId };
    this.reportRaiderHit(result.raiderId, before, style);
    this.syncGroundDrops();
    this.refreshHudNow();
  }

  /**
   * Keep firing while the action input is held down.
   *
   * The bow was never gated on standing still, but every arrow needed its own
   * press — which at a walk meant stopping, tapping, and setting off again,
   * because a press that lands inside the shot cooldown is silently eaten. A
   * held press repeats on the shot's own cadence instead, so the player can
   * hold a direction and the action together and keep hitting while moving.
   *
   * Gathering repeats too: chopping a tree down took a tap per swing, which is
   * the same stop-and-tap rhythm for no gain, since a node stands still and the
   * player already committed to felling it by holding the button. Melee still
   * stays one swing per press.
   */
  private updateSustainedFire(): void {
    if (!this.actionInputHeld()) { this.heldBarrierId = null; return; }
    if (!this.interiorSession.allowsWorldInteraction || this.ruinsDialogue.isOpen) return;
    if (this.buildMenu.isBuildMode || this.interiorSession.ownsOverlayInput) return;
    // Repeating before the cooldown clears would replace the hit message with
    // "Not ready yet" on every frame and nothing else.
    if (this.state.tick < this.state.actionCooldownUntilTick) return;
    if (this.heldBarrierId) {
      if (this.nearbyUndergroundAction()?.partId === this.heldBarrierId) this.performUndergroundAction();
      else this.heldBarrierId = null;
      return;
    }
    if (firstPersonView.active && this.crosshairTarget?.kind === 'resource' && !equippedBow(this.state)) {
      this.performContextAction(this.crosshairTarget.id);
      return;
    }
    // Bow only, and only with arrows: without this the repeat would quietly
    // fall through performPlayerShot's melee branch and swing a held tool.
    const bow = this.state.tools.find((tool) => tool.instanceId === this.state.equippedToolId);
    if (bow && gameToolDefinition(this.state, bow.definitionId).kind === 'bow') {
      if (this.state.inventory.arrow <= 0) return;
      const npc = this.npcActionTarget();
      if (npc) this.performNpcAttack(npc.id);
      else this.performBowShot();
      return;
    }

    // Melee: a held button keeps swinging at a fight that is within reach, so
    // the player can circle an enemy and keep hitting it. Only targets already
    // in reach repeat — a held button never chases something across the field
    // — and a swing the simulation refuses backs off for a beat rather than
    // retrying (and toasting) every frame.
    if (this.time.now >= this.heldMeleeRetryAt) {
      const fight = this.heldMeleeTarget();
      if (fight) {
        const cooldownBefore = this.state.actionCooldownUntilTick;
        if (fight.kind === 'raider') { this.stickyTarget = { kind: 'raider', id: fight.id }; this.performPlayerShot(fight.id); }
        else if (fight.kind === 'creature') { this.stickyTarget = { kind: 'creature', id: fight.id }; this.performCreatureAttack(fight.id); }
        else if (fight.kind === 'dummy') this.performDummyAttack(fight.id);
        else this.performNpcAttack(fight.id as NpcId);
        if (this.state.actionCooldownUntilTick === cooldownBefore) this.heldMeleeRetryAt = this.time.now + HELD_REPEAT_RETRY_MS;
        return;
      }
    }

    // The held swing runs the whole context action rather than gathering
    // directly, so a repeat animates, reports, and locks on exactly like the
    // first press. `sustainedGatherNode` is what keeps that safe: it only says
    // yes when the press would land on a resource node, so holding the button
    // never re-opens a door or a container behind it.
    if (!firstPersonView.active && this.sustainedGatherNode()) this.performContextAction();
  }

  /**
   * The fight a held action keeps swinging at: the crosshair's or the locked
   * raider, creature or hostile NPC when it is within a swing, else a hostile
   * NPC or raider already in reach. Never the opening Tuftle, which a press
   * befriends rather than strikes.
   */
  private heldMeleeTarget(): { kind: 'raider' | 'creature' | 'npc' | 'dummy'; id: string } | null {
    const { x, y } = this.state.player;
    // A little past the swing so a target on the edge of reach still repeats.
    const reach = strikeReachPx(this.state) + TILE_SIZE * 0.5;
    const near = (target: { x: number; y: number }): boolean => Math.hypot(target.x - x, target.y - y) <= reach;
    const picks = [firstPersonView.active ? this.crosshairTarget : null, this.stickyTarget];
    for (const pick of picks) {
      if (!pick) continue;
      if (pick.kind === 'raider') {
        const raider = this.state.raiders.find((candidate) => candidate.id === pick.id);
        if (raider && near(raider)) return { kind: 'raider', id: raider.id };
      } else if (pick.kind === 'creature') {
        if (isOpeningTuftle(this.state, pick.id)) continue;
        const creature = this.state.wildCreatures.find((candidate) => candidate.id === pick.id);
        if (creature && near(creature)) return { kind: 'creature', id: creature.id };
      } else if (pick.kind === 'npc') {
        const npc = livingNpcsInRoom(this.state).find((candidate) => candidate.id === pick.id);
        if (npc && near(npc)) return { kind: 'npc', id: npc.id };
      } else if (pick.kind === 'dummy') {
        const dummy = practiceDummy(this.state, pick.id);
        if (dummy && near(dummy)) return { kind: 'dummy', id: dummy.id };
      }
    }
    const npc = this.npcActionTarget();
    if (npc && near(npc)) return { kind: 'npc', id: npc.id };
    const raider = nearestRaiderInRange(this.state, strikeReachPx(this.state));
    return raider ? { kind: 'raider', id: raider.id } : null;
  }

  /**
   * The node a held button keeps hitting, or null when the press would resolve
   * to anything else.
   *
   * This mirrors the branches `performContextAction` walks before it reaches
   * the node strike. Everything that outranks gathering is one-shot or a fight
   * the player picks deliberately — a door, a container, a ready harvest, a
   * raider, a locked or hostile creature — and none of those should fire again
   * just because a thumb stayed down.
   */
  private sustainedGatherNode(): ResourceNodeState | null {
    if (equippedBow(this.state)) return null;
    if (nearestRaiderInRange(this.state)) return null;
    if (this.stickyTarget?.kind === 'raider'
      && this.state.raiders.some((raider) => raider.id === this.stickyTarget!.id)) return null;
    if (this.stickyTarget?.kind === 'creature'
      && this.state.wildCreatures.some((creature) => creature.id === this.stickyTarget!.id)) return null;
    if (nearestHuntableCreature(this.state, this.playerEngageRangePx())) return null;
    if ((nearbyRestorationWorksite(this.state) || this.civicPrompt()) && this.stickyTarget?.kind !== 'resource') return null;
    if (this.nearbyTownHotspot()) return null;
    if (nearestUnopenedContainer(this.state)) return null;
    if (this.state.activeSearch || nearestSearchableContainer(this.state)) return null;
    const nearby = this.findNearbyTargets();
    if ((nearby.bed?.garden?.readyFiber ?? 0) > 0) return null;
    if ((nearby.planter?.woodlot?.readyWood ?? 0) > 0) return null;
    if (this.stickyTarget?.kind === 'resource') {
      const locked = this.resourceNodesById.get(this.stickyTarget.id);
      return locked && locked.hp > 0 && Math.hypot(locked.x - this.state.player.x, locked.y - this.state.player.y) <= strikeReachPx(this.state) ? locked : null;
    }
    return nearby.node;
  }

  private canJump(): boolean {
    return !this.state.pendingRespawn && this.state.player.hp > 0 && !this.transitioningArea
      && !this.interiorSession.ownsOverlayInput && !this.openingPanel.isOpen
      && (this.state.player.traversalMode ?? 'foot') === 'foot' && !isLevitating(this.state);
  }

  /** Flight test (flight.ts): lend the bird while it is switched on, and read the climb controls. */
  private flightMood = 'ground';
  private flightRefusalUntil = 0;

  private updateFlightTest(blocked: boolean): void {
    const pick = flightTestMount();
    if (!pick) {
      if (this.gridMovement.flight) { delete this.gridMovement.flight; this.flightControls?.read(false, false, false, false); this.hud.setFlightStamina(null); }
      return;
    }
    this.flightControls ??= new FlightControls(document.getElementById('app') ?? document.body);
    // A new pick waits for the one in the air to land.
    if (!this.gridMovement.flight || (this.gridMovement.flight.species !== pick && !this.gridMovement.flight.flying))
      this.gridMovement.flight = createFlightState(this.state, pick);
    const flight = this.gridMovement.flight, name = creatureDefinition(flight.species).displayName;
    const ready = !blocked && flightAllowed(this.state) && !this.transitioningArea && !this.openingPanel.isOpen
      && this.interiorSession.allowsWorldInteraction && !this.interiorSession.ownsOverlayInput && !this.buildMenu.isBuildMode;
    flight.climb = this.flightControls.read(ready, flight.flying, this.jumpKey?.isDown === true, this.buildCancelKey?.isDown === true, flight.exhausted);
    const share = flight.stamina / flightStaminaMax(this.state, flight.species), low = share <= FLIGHT_LOW_SHARE;
    this.hud.setFlightStamina({ name, share, flying: flight.flying, exhausted: flight.exhausted, low });
    // Said once each: tiring, spent, and why a spent bird won't lift off.
    const mood = !flight.flying ? 'ground' : flight.exhausted ? 'exhausted' : low ? 'low' : 'fine';
    if (mood !== this.flightMood) {
      this.flightMood = mood;
      if (mood === 'low') this.hud.showFeedback(`Your ${name} is tiring. Land to rest it.`, false, 2600);
      if (mood === 'exhausted') this.hud.showFeedback(`Your ${name} is spent and gliding down`, false, 2600);
    }
    if (mood === 'ground' && flight.exhausted && flight.climb > 0)
      this.flightRefusal(`Your ${name} needs rest: ${Math.floor(share * 100)}/${FLIGHT_REST_SHARE * 100}% stamina`);
  }

  /** A held button asks every frame; the answer shows once. */
  private flightRefusal(message: string): void {
    if (this.time.now < this.flightRefusalUntil) return;
    this.flightRefusalUntil = this.time.now + 1500;
    this.hud.showFeedback(message, false, 1500);
  }

  /** Both hands are on the bird: nothing is gathered, cast, thrown or opened from its back. */
  private busyFlying(): boolean {
    if (!this.gridMovement.flight?.flying) return false;
    this.flightRefusal('Land first');
    return true;
  }

  private requestJump(): void {
    if (this.canJump()) requestSimulationJump(this.gridMovement);
  }

  /** Action held on any input: the thumb button, E, or a captured left mouse button. */
  private actionInputHeld(): boolean {
    return this.hud.actionPressed || this.actionKey?.isDown === true || this.mouseActionHeld;
  }

  /**
   * Desktop mouse capture is for walking the world in first person only: any
   * panel, dialogue, map or the respawn screen needs the cursor back.
   */
  mouseCaptureAllowed(): boolean {
    return firstPersonView.active && !this.state.pendingRespawn && !this.transitioningArea
      && !this.openingPanel.isOpen && !this.adminPanel.open && !this.navigator.largeMapOpen
      && !this.inventoryPanel.open && !this.npcServiceOverlay.isOpen && !this.respawnPanel.open
      && !this.npcDialogue.isOpen && !this.ruinsDialogue.isOpen && !this.buildingItemMenu.isOpen && !this.hotbar.spellbook.isOpen
      && !(this.questChallengePanel?.cardOpen ?? false)
      // Storage, workbench, furnace and every other facility panel are clicked with the mouse.
      && this.hud.getOpenFacilityId() === null
      && this.interiorSession.allowsWorldInteraction && !this.interiorSession.ownsOverlayInput;
  }

  /**
   * A captured mouse button: left is the action (E), right is the selected
   * spell. In build mode left places at the crosshair (through the action, as
   * E does) and right leaves build mode, exactly like Cancel and Q.
   */
  handleMouseButton(intent: MouseButtonIntent): void {
    if (intent === 'secondary-down' && this.buildMenu.isBuildMode) {
      this.buildMenu.close();
      return;
    }
    switch (intent) {
      case 'primary-down':
        this.mouseActionHeld = true;
        // Mid-fight on the line, the action is the held reel, exactly as holding E.
        if (this.state.fishing.session?.stage === 'fight') setReeling(this.state, true);
        else this.onActionShortcut();
        return;
      case 'primary-up':
        this.mouseActionHeld = false;
        if (this.state.fishing.session?.stage === 'fight') setReeling(this.state, false);
        return;
      case 'secondary-down':
        this.mouseMagicHeld = true;
        if (!this.state.pendingRespawn && this.interiorSession.allowsWorldInteraction) this.performMagicAttack();
        return;
      case 'secondary-up':
        this.mouseMagicHeld = false;
        return;
      default:
        return;
    }
  }

  /**
   * The browser takes the mouse back on Esc without telling the page about the
   * key, so a lost capture while building, with nothing else claiming the
   * cursor, is that Esc: leave build mode in the same press.
   */
  handleMouseCaptureChange(captured: boolean): void {
    if (captured || !this.buildMenu.isBuildMode || mouseCursorFreed()) return;
    if (!document.hasFocus() || !this.mouseCaptureAllowed()) return;
    this.buildMenu.close();
  }

  private recaptureMouseForBuild(): void {
    if (usingMouseAndKeyboard()) captureMouseNow();
  }

  /** Snapshot the held weapon's visual style before a hit can break it. */
  private heldStrikeVisualStyle(): StrikeStyle {
    const tool = this.state.tools.find(tool => tool.instanceId === this.state.equippedToolId);
    return tool && gameToolDefinition(this.state, tool.definitionId).kind === 'staff' ? 'magic' : 'melee';
  }

  /**
   * Swing the held tool at nothing. A press that finds nothing it can hurt —
   * empty air, a node the tool cannot work, a target out of reach — still
   * plays the swing, so the button always answers with motion. Presentation
   * only: no sim command, no cooldown, no impact effect — just a whoosh. It never cuts
   * into a swing already playing, and a bow or rod has its own presses.
   */
  private whiffSwing(): void {
    if (this.playerActionVisual && this.time.now - this.playerActionVisual.startedAt < 600) return;
    if (this.state.tick < this.state.actionCooldownUntilTick) return;
    if (this.state.pendingRespawn || this.state.player.hp <= 0) return;
    if (equippedBow(this.state) || equippedRod(this.state)) return;
    const forward = this.aimForward();
    const facing = this.bodyFacing();
    const direction = forward.x === 0 && forward.y === 0 ? facing : forward;
    const reach = strikeReachPx(this.state);
    this.playerActionVisual = { kind: this.heldStrikeVisualStyle(), startedAt: this.time.now,
      x: this.state.player.x + direction.x * reach, y: this.state.player.y + direction.y * reach, arrowTracked: false, whiff: true };
    const armed = this.state.tools.some(tool => tool.instanceId === this.state.equippedToolId);
    this.soundEffects.play(armed ? 'swing-whiff-tool' : 'swing-whiff');
  }

  /** Float a damage number and refresh the health bar for a struck raider. */
  private reportRaiderHit(raiderId: string | undefined, before: ReadonlyMap<string, RaiderState>, style: StrikeStyle): void {
    const struck = raiderId ? before.get(raiderId) : undefined;
    if (struck) this.playerActionVisual={kind:style,startedAt:this.time.now,x:struck.x,y:struck.y,arrowTracked:style==='ranged'};
  }

  private syncBuildingQueryIndex(): void {
    this.buildingChunks.clear();
    this.buildingsById.clear();
    for (const building of this.state.buildings) {
      const dimensions = effectiveBuildingDimensions(building);
      const centerX = (building.tileX + dimensions.tilesWide / 2) * TILE_SIZE;
      const centerY = (building.tileY + dimensions.tilesHigh / 2) * TILE_SIZE;
      this.buildingChunks.upsert(building.id, centerX, centerY);
      this.buildingsById.set(building.id, building);
    }
    this.entityActivationDirty = true;
  }

  private renderPlayerPose(alpha: number): void {
    this.renderPlayerPosition = interpolateRenderPoint(
      this.previousRenderPlayerPosition,
      movementRenderPoint(this.state.player, this.gridMovement),
      alpha,
    );
    const elevation = (this.state.player.elevation ?? 0) / MILLIBLOCKS;
    this.renderElevation = Math.max(0, this.previousElevation + (elevation - this.previousElevation) * alpha - this.stairOffset);
  }

  /** Prevent interpolation across teleports, admin edits, and door exits. */
  private snapRenderPoseToState(): void {
    resetGridMovement(this.gridMovement);
    this.previousPlayerX = this.state.player.x;
    this.previousPlayerY = this.state.player.y;
    this.previousRenderPlayerPosition = { x: this.state.player.x, y: this.state.player.y };
    this.previousElevation = (this.state.player.elevation ?? 0) / MILLIBLOCKS;
    this.stairMotion.reset(); this.stairOffset = 0;
    this.renderPlayerPose(1);
  }

  private setupInput(): void {
    this.removeHudFocusGuard = installHudFocusGuard();
    const kb = this.input.keyboard;
    if (kb) {
      const K = Phaser.Input.Keyboard.KeyCodes;
      this.keys = {
        up: kb.addKey(K.W),
        down: kb.addKey(K.S),
        left: kb.addKey(K.A),
        right: kb.addKey(K.D),
      };
      this.altKeys = {
        up: kb.addKey(K.UP),
        down: kb.addKey(K.DOWN),
        left: kb.addKey(K.LEFT),
        right: kb.addKey(K.RIGHT),
      };
      // Shift toggles sprint for keyboard travel; the stick sprints by depth.
      kb.addKey(K.SHIFT).on('down', () => this.toggleKeyboardSprint());
      this.actionKey = kb.addKey(K.E);
      this.jumpKey = kb.addKey(K.SPACE);
      this.craftKey = kb.addKey(K.C);
      this.buildKey = kb.addKey(K.B);
      this.inventoryKey = kb.addKey(K.I);
      this.cameraViewKey = kb.addKey(K.V);
      this.hotbarPageKey = kb.addKey(K.TAB, false);
      const digits = [K.ONE, K.TWO, K.THREE, K.FOUR, K.FIVE];
      this.hotbarKeys = digits.slice(0, HOTBAR_SLOTS).map((code) => kb.addKey(code));
      this.runeKeys = [K.SIX, K.SEVEN, K.EIGHT, K.NINE].map(code => kb.addKey(code));
      this.runeKeys.forEach((key, index) => key.on('down', this.runeShortcutHandlers[index]!));
      this.bareHandsKey = kb.addKey(K.ZERO);
      this.cancelKey = kb.addKey(K.ESC);
      this.confirmKey = kb.addKey(K.ENTER);
      this.rotateKey = kb.addKey(K.R);
      this.buildCancelKey = kb.addKey(K.Q);
      this.undoKey = kb.addKey(K.Z);
      // Desktop panel keys: Map, Journal, Magic (spellbook), Companions, and a snare throw.
      this.panelKeys = [
        [kb.addKey(K.M), this.onMapShortcut],
        [kb.addKey(K.J), this.onJournalShortcut],
        [kb.addKey(K.K), this.onMagicShortcut],
        [kb.addKey(K.P), this.onCompanionsShortcut],
        [kb.addKey(K.F), this.onSnareShortcut],
        [kb.addKey(K.G), this.onClaimRewardShortcut],
        [kb.addKey(K.X), this.onWandShortcut],
      ];
      for (const [key, handler] of this.panelKeys) key.on('down', handler);
      // Phaser keeps its key queue until the next frame and replays all of it on
      // every new key event, so on a slow frame one press could fire a shortcut
      // twice (open, then close again). Clear it once this scene has read it.
      this.input.manager.events.on(Phaser.Input.Events.MANAGER_PROCESS, this.clearProcessedKeys);

      // Shortcuts are event-driven so a quick tap cannot begin and end
      // between two render frames. Movement stays polled.
      this.actionKey.on('down', this.onActionShortcut);
      this.jumpKey.on('down', this.onJumpShortcut);
      this.craftKey.on('down', this.onCraftShortcut);
      this.buildKey.on('down', this.onBuildShortcut);
      this.inventoryKey.on('down', this.onInventoryShortcut);
      this.cameraViewKey.on('down', this.onCameraViewShortcut);
      this.hotbarPageKey.on('down', this.onHotbarPageShortcut);
      this.cancelKey.on('down', this.onCancelShortcut);
      this.confirmKey.on('down', this.onConfirmShortcut);
      this.rotateKey.on('down', this.onRotateShortcut);
      this.buildCancelKey.on('down', this.onBuildCancelShortcut);
      this.undoKey.on('down', this.onUndoShortcut);
      this.hotbarKeys.forEach((key, slot) => key.on('down', this.hotbarShortcutHandlers[slot]!));
      this.bareHandsKey.on('down', this.onBareHandsShortcut);
    }

    const parent = document.getElementById('app') ?? document.body;
    // Taps inside the movement zone keep working as the context action; the
    // zone otherwise sits over the canvas and would swallow them.
    this.joystick = new TouchJoystick(parent, {
      onTap: () => {
        if (this.state.pendingRespawn || this.buildMode.placing || this.buildMode.deleteMode) return;
        if (!this.interiorSession.ownsOverlayInput) this.performInteractAction();
      },
      // The d-pad nudges whatever the tap is aiming: the placement ghost while
      // building, the character otherwise. Dragging off it still walks.
      onStep: (dx, dy) => {
        if (this.state.pendingRespawn) return;
        if (firstPersonView.active) this.queueStep(dx, dy);
        else if (this.buildMode.placing) this.buildMode.stepGhost(dx, dy);
        // Delete mode aims the same way: the arrows hop the red cursor between
        // placed parts, and Delete is the only thing that takes one down.
        else if (this.buildMode.deleteMode) this.buildMode.stepDeleteSelection(dx, dy);
        else this.queueStep(dx, dy);
      },
    });
    this.compassStrip?.destroy();
    this.compassStrip = new CompassStrip(parent);
    this.questChallengePanel?.destroy();
    this.questChallengePanel = new QuestChallengePanel(parent, this.state, {
      begin: (id) => this.beginQuestChallenge(id),
      retry: () => this.retryQuestChallenge(),
      dismiss: () => { if (dismissQuestChallengeResult(this.state)) this.onCriticalChanged(); },
    });
    this.questChallengePanel.mountCard(parent);
    if (this.hud) this.questChallengePanel.attachToHud(this.hud.navigationHost);
    this.searchRing?.destroy();
    this.searchRing = new SearchProgressRing(parent);
    this.firstPersonHud?.destroy();
    this.firstPersonHud = new FirstPersonHud(parent, firstPersonView);
  }

  /** World coordinates resolved against the visible Three.js ground plane. */
  handle3DWorldPointer(
    worldX: number,
    worldY: number,
    intent: WorldPointerIntent,
    clientX: number,
    clientY: number,
    wallHeight = 1,
    project?: WorldProjector,
  ): void {
    if (this.state.pendingRespawn || !this.interiorSession.allowsWorldInteraction) return;
    // First person has no world taps: the canvas is the look pad, and the
    // action button acts on the crosshair. A still, quick tap on it locks
    // whatever is drawn under the finger.
    if (firstPersonView.active) {
      if (intent === 'look-tap' && project && !this.openingPanel.isOpen) this.handleLookTap(clientX, clientY, project);
      return;
    }
    if (intent === 'look-tap') return;
    if (intent === 'hover') {
      this.hoverWorldPoint = Number.isFinite(worldX) && Number.isFinite(worldY) ? { x: worldX, y: worldY } : null;
      if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) return;
      if (this.buildMode.placing) this.buildMode.handleWorldPointerMove(worldX, worldY);
      return;
    }
    if (intent === 'paint-start') {
      if (this.buildMode.placing) this.buildMode.handleWorldPointerDown(worldX, worldY, 0);
      return;
    }
    if (intent === 'paint-move') {
      if (this.buildMode.placing) {
        this.buildMode.handleWorldPointerMove(worldX, worldY, 0);
        this.buildMode.setWallDragHeight(wallHeight);
      }
      return;
    }
    // Releasing a drag leaves the ghost where it was aimed; nothing to commit.
    if (intent === 'paint-end') return;
    if (intent === 'long-press') {
      if (this.buildMenu.isBuildMode && !this.buildMode.placing) this.buildMode.openBuildingAtWorld(worldX, worldY, clientX, clientY);
      return;
    }
    if (this.buildMode.placing) {
      this.buildMode.handleWorldPointerDown(worldX, worldY, 0);
      return;
    }
    if (this.buildMode.aimDeleteAtWorld(worldX, worldY)) return;
    if (this.buildMenu.isBuildMode) {
      const building = this.buildMode.buildingAtWorld(worldX, worldY);
      if (building) this.openBuildingItemMenu(building, clientX, clientY);
      else this.buildingItemMenu.close();
      return;
    }
    this.buildingItemMenu.close();
    this.performWorldAction(worldX, worldY, { x: clientX, y: clientY });
  }

  /** E, Space, and the Gather button confirm an active placement ghost (Space otherwise jumps). */
  private performInteractAction(): void {
    // A story card is a conversation too: acting behind it would open a second one underneath.
    if (this.openingPanel.isOpen || this.ruinsDialogue.isOpen) return;
    if (!this.interiorSession.allowsWorldInteraction) return;
    if (this.buildMode.placing) {
      this.buildMode.confirm(!firstPersonView.active);
      return;
    }
    if (this.busyFlying()) return;
    // Delete is deliberately not on the context button: demolishing is only
    // ever the Delete control (or, on desktop, E/left click while Delete mode
    // is on — see onActionShortcut), never the same press that gathers.
    if (this.buildMenu.isBuildMode) return;
    // Elemental temples: walk-up temple actions come before the bow and the crosshair.
    if (this.nearbyUndergroundAction()) { this.performUndergroundAction(); return; }
    if (this.nearbyAdventure()) { this.performAdventureAction(); return; }
    const npc = this.npcActionTarget();
    if (npc) { this.performNpcAttack(npc.id); return; }
    const forgeAction = this.nearbyForgeAction();
    if (forgeAction) { this.performCrosshairAction(forgeAction); return; }
    const clothing = (!firstPersonView.active || this.crosshairTarget?.kind !== 'resource') ? this.nearbyEquipmentPickup() : null;
    if (clothing) {
      this.performToolCommand(() => recoverEquipmentDrop(this.state, clothing.id), true); return;
    }
    if (equippedBow(this.state)) { this.performBowShot(); return; }
    if (firstPersonView.active && this.crosshairTarget) {
      this.performCrosshairAction(this.crosshairTarget);
      return;
    }
    this.performContextAction();
  }

  /**
   * Route a world click by what it lands on. Clicking a creature or a facility
   * targets that specific entity — so competing nearby targets never share one
   * button — while a click on empty ground (or a resource) falls back to the
   * nearest-target context action.
   */
  private performWorldAction(worldX: number, worldY: number, client?: { x: number; y: number }): void {
    if (this.openingPanel.isOpen || this.ruinsDialogue.isOpen) return;
    if (!this.interiorSession.allowsWorldInteraction || this.busyFlying()) return;
    // Raiders are checked before wild creatures: during a raid they are drawn
    // on top, and a click on one must shoot rather than strike the creature.
    const raider = this.raiderAtWorld(worldX, worldY);
    if (raider) {
      // Tapping a raider both locks it and fires: the first tap should never
      // feel like it did nothing, and every later press of the action button
      // then goes to the raider the player picked.
      this.stickyTarget = { kind: 'raider', id: raider.id };
      this.performPlayerShot(raider.id);
      return;
    }
    const tappedCrate = this.siteContainerAtWorld(worldX, worldY);
    if (tappedCrate) {
      this.performSiteSearch(tappedCrate.siteId, tappedCrate.index);
      return;
    }
    const tappedNpc = entityAtWorld(livingNpcsInRoom(this.state), worldX, worldY, TILE_SIZE * .45);
    if (tappedNpc) { this.performNpcAttack(tappedNpc.id); return; }
    // The counter and examination hotspots keep their own interactions.
    const tappedHotspot = this.townHotspotAtWorld(worldX, worldY);
    if (tappedHotspot) {
      this.performTownHotspot(tappedHotspot);
      return;
    }
    const creature = this.creatureAtWorld(worldX, worldY);
    if (creature) {
      if (isOpeningTuftle(this.state, creature.id)) { this.performOpeningTrust(); return; }
      // Every creature answers a tap the same way a raider does: locked, then
      // hit with whatever is in hand. Temperament decides whether something
      // fights back, never whether the player is allowed to swing at it.
      // Taming is no longer what a tap means — a snare throw is (see
      // performSnareThrow), which is why a grazing Tuftle can be tapped without
      // that being a promise to keep it.
      this.stickyTarget = { kind: 'creature', id: creature.id };
      this.performCreatureAttack(creature.id);
      return;
    }
    // The town's bench answers a tap exactly as a player's own workbench does.
    // It is town content rather than a placed building, so it is hit-tested by
    // footprint here instead of coming back from buildingAtWorld.
    if (elarisPublicWorkbenchContains(worldX, worldY)) {
      const townBench = elarisPublicWorkbenchFacility(this.state);
      if (townBench) {
        this.openFacilityInteraction(townBench);
        return;
      }
    }
    const publicBox = elarisPublicStorageContains(worldX, worldY) ? elarisPublicStorage(this.state) : null;
    if (publicBox) {
      this.openFacilityInteraction(publicBox);
      return;
    }
    const building = this.buildMode.buildingAtWorld(worldX, worldY);
    if (building && FACILITY_PANEL_DEFINITIONS.has(building.definitionId)) {
      this.openFacilityInteraction(building);
      return;
    }
    // Clicking a damaged wall offers the repair without needing the long-press
    // menu. An intact wall stays inert and falls through to the context action.
    if (this.buildMenu.isBuildMode && building && client && isStructureDamaged(building)) {
      this.openBuildingItemMenu(building, client.x, client.y);
      return;
    }
    // A tap on a resource locks it, so the action button keeps hitting the tree
    // the player chose even when a closer one comes into range. A tap on bare
    // ground is the deliberate way to let go of a lock.
    const node = this.resourceAtWorld(worldX, worldY);
    this.stickyTarget = node ? { kind: 'resource', id: node.id } : null;
    this.performContextAction();
  }

  private resourceAtWorld(x: number, y: number): ResourceNodeState | null { return entityAtWorld(this.state.resourceNodes.filter(node=>node.hp>0),x,y); }

  private creatureAtWorld(x: number, y: number): WildCreatureState | null { return entityAtWorld(this.state.wildCreatures,x,y); }

  /** Open a clicked facility's panel when the player is close enough to use it. */
  private openFacilityInteraction(building: BuildingState): void {
    const inRange = nearestUsableFacility(this.state, FACILITY_INTERACTION_RANGE_PX, [building]);
    if (!inRange) {
      this.hud.showFeedback(`Move closer to the ${buildableById(building.definitionId).displayName}`, false);
      return;
    }
    this.buildMenu.close();
    this.inventoryPanel.close();
    this.hud.openFacility(building);
  }

  /** Close the open facility panel once the player walks out of usable range. */
  private syncFacilityInteraction(): void {
    const openId = this.hud.getOpenFacilityId();
    if (!openId) return;
    const building = isElarisPublicWorkbenchId(openId)
      ? elarisPublicWorkbenchFacility(this.state)
      : isElarisPublicStorageId(openId) ? elarisPublicStorage(this.state)
      : this.buildingsById.get(openId);
    const stillUsable = building
      ? nearestUsableFacility(this.state, FACILITY_INTERACTION_RANGE_PX, [building])
      : null;
    if (!stillUsable) this.hud.closeFacility();
  }

  /**
   * Context action, in deterministic priority: harvest a ready Garden Bed,
   * gather the nearest live node, pick up a nearby drop, else report the
   * nearby bed's growing/blocked/suspended status.
   */
  private performContextAction(targetResourceId?: string): void {
    if (this.busyFlying()) return;
    if (!targetResourceId && this.interiorSession.allowsWorldInteraction && !equippedBow(this.state)) {
      const npc = nearestHostileNpc(this.state, npcMeleeReach(this.state));
      if (npc) { this.performNpcAttack(npc.id); return; }
    }
    if (!targetResourceId && this.interiorSession.allowsWorldInteraction && this.nearbyAdventure()) { this.performAdventureAction(); return; }
    if (this.openingPanel.isOpen) return;
    if (!targetResourceId && this.interiorSession.allowsWorldInteraction && this.nearbyUndergroundAction()) { this.performUndergroundAction(); return; }
    if (equippedBow(this.state) && this.interiorSession.allowsWorldInteraction) { this.performBowShot(); return; }
    // A rod in hand makes the button Cast / Hook. Reeling is the panel's hold button.
    if (equippedRod(this.state) && this.interiorSession.allowsWorldInteraction && !targetResourceId) { this.performFishingAction(); return; }
    const resourceId = targetResourceId ?? (this.stickyTarget?.kind === 'resource' ? this.stickyTarget.id : undefined);
    if (!resourceId && nearbyOpeningTuftle(this.state)) { this.performOpeningTrust(); return; }
    if (!this.interiorSession.allowsWorldInteraction) return;
    const inventoryBefore = { ...this.state.inventory };
    // A raider in range outranks every peacetime action: during the danger
    // minute the action button is the player's weapon, not their sickle.
    if (!resourceId && nearestRaiderInRange(this.state)) {
      this.performPlayerShot();
      return;
    }
    // A lock the player walked out of bow range of says so, rather than letting
    // the press fall through to "Move closer to a resource" — the button is
    // still labelled with that raider, and the two must agree.
    if (!resourceId && this.stickyTarget?.kind === 'raider' && this.state.raiders.some((raider) => raider.id === this.stickyTarget!.id)) {
      this.hud.showFeedback('Too far to shoot — move closer', false);
      this.whiffSwing();
      return;
    }
    // A creature the player deliberately locked keeps the button, in range or
    // not — the label already names it, and silently gathering a bush instead
    // would contradict what the button says it will do.
    if (!resourceId && this.stickyTarget?.kind === 'creature'
      && this.state.wildCreatures.some((creature) => creature.id === this.stickyTarget!.id)) {
      this.performCreatureAttack(this.stickyTarget.id);
      return;
    }
    // A creature that is already hostile outranks peacetime actions for the
    // same reason a raider does: the button is a weapon while something is
    // biting you. Placid creatures are excluded by isHuntable, so walking past
    // a herd with a sword equipped never turns the button into a slaughter —
    // tapping one is still the only way to pick a fight with it.
    if (!resourceId && nearestHuntableCreature(this.state, this.playerEngageRangePx())) {
      this.performCreatureAttack();
      return;
    }
    const townHotspot = resourceId ? null : this.nearbyTownHotspot();
    if (!resourceId && (nearbyRestorationWorksite(this.state) || !townHotspot && this.civicPrompt())) {
      this.performRestorationWalkUp();
      return;
    }
    if (townHotspot) {
      this.performTownHotspot(townHotspot);
      return;
    }
    const clothing = resourceId ? null : this.nearbyEquipmentPickup();
    if (clothing) {
      this.performToolCommand(() => recoverEquipmentDrop(this.state, clothing.id), true);
      return;
    }
    // A site crate outranks gathering for the same reason a cache does.
    const siteContainer = resourceId ? null : nearestSearchableContainer(this.state);
    if (siteContainer) {
      this.performSiteSearch(siteContainer.site.id, siteContainer.container.index);
      return;
    }
    // A container outranks gathering: it is one-shot and the player walked to
    // it deliberately, so a tree behind it must never eat the press.
    if (!resourceId && nearestUnopenedContainer(this.state)) {
      const opened = openNearestContainer(this.state);
      if (opened.ok) {
        this.syncGroundDrops();
        this.onCriticalChanged();
      }
      if (opened.ok) this.reportResourceCollection(inventoryBefore);
      this.hud.showFeedback(opened.message, opened.ok);
      this.refreshHudNow();
      return;
    }
    const nearby = this.findNearbyTargets();
    const bed = nearby.bed;
    const bedReady = !resourceId && bed !== null && (bed.garden?.readyFiber ?? 0) > 0;
    const planter = nearby.planter;
    const planterReady = !resourceId && planter !== null && (planter.woodlot?.readyWood ?? 0) > 0;
    const node = resourceId ? this.state.resourceNodes.find(node => node.id === resourceId) ?? null : nearby.node;
    if (resourceId && !node) {
      this.hud.showFeedback('That resource is no longer available', false);
      return;
    }

    // With a bow in hand the button is a trigger, which is what its label now
    // says. A bow's damage table has only a raider row, so every branch below
    // this would have spent the press on a swing that cannot chop, mine, or
    // harvest anything. The three things a player walks up to on purpose still
    // outrank it — a ready harvest and a drop underfoot are not misfires — and
    // when nothing is in range the shot explains itself rather than silently
    // falling through to a no-op.
    if (!resourceId && equippedBow(this.state) && !bedReady && !planterReady && !nearby.drop) {
      this.performPlayerShot();
      return;
    }

    let result: CommandResult;
    let wallStruck = false;
    // Set when the press was a swing that could not land: a node the tool
    // cannot work, a wall it cannot dent, or nothing in reach at all.
    let whiffed = false;
    let emptyAir = false;
    if (bed && bedReady) {
      result = harvestGardenBed(this.state, bed.id);
      if (result.ok) {
        this.buildMode.syncPlaced();
        this.onCriticalChanged();
      }
    } else if (planter && planterReady) {
      result = harvestWoodlotPlanter(this.state, planter.id);
      if (result.ok) {
        this.buildMode.syncPlaced();
        this.onCriticalChanged();
      }
    } else if (node) {
      result = resourceId ? gatherResource(this.state, resourceId) : gatherNearest(this.state);
      if (result.ok) {
        this.stickyTarget = { kind: 'resource', id: result.targetId ?? node.id };
        this.playGatherHit(node.kind);
      } else whiffed = result.message !== 'Not ready yet';
    } else {
      result = collectNearestGroundDrop(this.state);
      if (!result.ok && !result.targetId) {
        // A wall is only ever hit deliberately: the player must be facing it
        // within melee reach, and nothing above it in this chain was actionable.
        // It still outranks the bed/planter fallbacks, which are status text.
        // Any part the player built breaks: the one under the crosshair (a floor
        // when looking down, a ceiling when looking up), else the faced wall.
        const wall = this.structureUnderCrosshair() ?? nearestFacedWall(this.state);
        if (wall) {
          result = attackStructure(this.state, wall.id);
          wallStruck = result.ok && result.depleted !== true;
          if (result.ok) this.onWallDamaged(wall, result.depleted === true);
          else whiffed = result.message !== 'Not ready yet';
        } else {
          result = bed
            ? { ok: false, message: describeGardenBed(this.state, bed).message, targetId: bed.id }
            : planter
              ? { ok: false, message: describeWoodlotPlanter(this.state, planter).message, targetId: planter.id }
              : rowboatActionLabel(this.state)
                ? toggleRowboat(this.state)
                : { ...result, message: 'Move closer to a resource' };
          emptyAir = !bed && !planter && !rowboatActionLabel(this.state);
          whiffed = emptyAir;
        }
      }
    }

    // Resource and wall hits already have world-space animation and an HP bar.
    // Keep the central feedback toast for other interactions, but do not cover
    // play with hit/cooldown messages such as "Not ready yet" while striking.
    const blockedGather = !result.ok && result.message !== 'Not ready yet';
    const collected = result.ok && this.reportResourceCollection(inventoryBefore);
    // A swing into empty air is its own answer; a toast on every such press
    // (and every frame of a held button) would only be noise.
    if (whiffed) this.whiffSwing();
    if (!collected && !emptyAir && (blockedGather || (!wallStruck && !(node && !bedReady && !planterReady)))) this.hud.showFeedback(result.message, result.ok);
    // A struck wall briefly reads "Stone Wall 14/20" so the player can count the hits left.
    if (wallStruck) this.hud.showFeedback(result.message, true, STRUCTURE_HEALTH_FLASH_MS);
    if (result.ok) {
      if (result.critical) this.onCriticalChanged();
      else this.onMoved();
      this.syncGroundDrops();
    }
    if (result.gatherAssistance && node) {
      const assistance = result.gatherAssistance;
      this.gatherAssistance = { creatureId: assistance.creatureId, x: node.x, y: node.y, startedAt: this.time.now };
      const message = `${assistance.creatureName} helped: +${assistance.bonusUnits} ${assistance.resource}`
        + (assistance.openingCompleted ? ' · Shelter recipes learned: Air Purifier and Storage Box are ready to build.' : '');
      this.hud.showGatherAssistance(message, assistance.openingCompleted);
      this.spawnFloatingText(node.x, node.y, `${assistance.creatureName} +${assistance.bonusUnits}`);
    }
    this.refreshHudNow();
  }

  /**
   * Notice the player stepping through a doorway: the room's soundscape takes
   * over and the keeper greets them; stepping back out restores the world's.
   * Nothing moves the player — walking in and out is ordinary walking.
   */
  private updateTownVisit(): void {
    const building = townBuildingAroundPlayer(this.state);
    const key = building ? `${building.areaKey}:${building.id}` : null;
    if (key === this.townVisitKey) return;
    this.townVisitKey = key;
    this.interiorAudio.leave();
    this.npcBark.hide();
    if (!building) {
      this.npcBark.hide();
      return;
    }
    this.interiorAudio.enter(npcTownInterior(this.state, building)?.ambience.soundscape ?? 'haunted-shop');
    if (!npcIsDead(this.state, building.npcId)) this.showNpcBark(building.npcId, 'arrival');
  }

  /**
   * Walking up to a Rebuild Elaris worksite: when the bag covers it, the
   * action button does the work in one tap; otherwise it opens the Rebuild
   * Elaris tab, which explains what is missing.
   */
  private performRestorationWalkUp(): void {
    const offer = restorationWalkUp(this.state);
    // Nell and the survivor board talk first; their last choice does the step.
    const arrival = offer && typeof offer.action === 'object' && 'ruins' in offer.action ? ruinsArrivalStep(this.state) : null;
    if (arrival?.id === 'nell') { this.ruinsDialogue.open(nellView(0)); return; }
    if (arrival?.id === 'board') { this.ruinsDialogue.open(survivorBoardView(this.state)); return; }
    if (offer?.challengeId) {
      if (!offer.ready) { this.hud.showFeedback(offer.detail, true); return; }
      const quest = questViews(this.state).find((view) => view.id === questIdForChallenge(offer.challengeId!));
      this.questChallengePanel?.showIntro(offer.challengeId, quest?.reward ?? null);
      return;
    }
    if (!offer?.ready) { this.inventoryPanel.openTab('restoration'); return; }
    const result = this.completeRestorationAction(offer.action);
    // A clue in the ruins, or any longer story beat, is read page by page, not a blink.
    if (result.ok && (arrival || result.message.length > STORY_TOAST_MAX_CHARS)) {
      this.showStory(storySpeaker(arrival?.title ?? offer.label, arrival?.target.label ?? 'Rebuild Elaris'), result.message);
    } else this.hud.showFeedback(result.message, result.ok);
    this.refreshHudNow();
  }

  private beginQuestChallenge(id: string): void {
    const result = startQuestChallenge(this.state, id);
    this.hud.showFeedback(result.message, result.ok);
    if (result.ok) {
      this.simulationVisualsDirty = true;
      this.onCriticalChanged();
    }
    this.refreshHudNow();
  }

  /** "Retry from the start": back at the board, and its intro opens again. */
  private retryQuestChallenge(): void {
    const id = this.state.questChallenges.lastResult?.id;
    const result = returnToQuestChallengeStart(this.state);
    if (!result.ok) { this.hud.showFeedback(result.message, false); return; }
    this.snapRenderPoseToState();
    this.simulationVisualsDirty = true;
    this.onCriticalChanged();
    this.refreshHudNow();
    if (id) {
      const quest = questViews(this.state).find((view) => view.id === questIdForChallenge(id));
      this.questChallengePanel?.showIntro(id, quest?.reward ?? null);
    }
  }

  private completeRestorationAction(action: RestorationAction) {
    const result = performRestorationAction(this.state, action);
    if (!result.ok) return result;
    if (action === 'light-forge' && isMaraForgeLit(this.state)) {
      this.townVisitKey = null;
      this.soundEffects.play('forge-reopened');
    }
    this.onCriticalChanged();
    return result;
  }

  /** The usable side of the public bench and Mara's approach answer without aiming. */
  private nearbyForgeAction(): (CrosshairCandidate & { kind: 'facility' | 'town-hotspot' | 'restoration' }) | null {
    if (this.state.currentArea.key !== '0,0' || this.buildMenu.isBuildMode
      || nearestHostileNpc(this.state, npcMeleeReach(this.state))
      || nearestRaiderInRange(this.state) || nearestHuntableCreature(this.state, this.playerEngageRangePx())) return null;
    const hotspot = this.nearbyTownHotspot();
    if (hotspot?.building.id === 'weaponsmith' && (hotspot.hotspot.kind === 'service' || hotspot.hotspot.id === 'ghost-mara-smith')) {
      return {
        kind: 'town-hotspot', id: `weaponsmith:${hotspot.hotspot.id}`, x: hotspot.x, y: hotspot.y,
        label: townHotspotLabel(hotspot.hotspot), reachPx: INTERIOR_INTERACTION_RANGE_TILES * TILE_SIZE,
      };
    }
    const bench = elarisPublicWorkbenchCenterPx();
    if (this.state.player.y >= bench.y - .5 * TILE_SIZE && this.state.player.x < bench.x + 1.2 * TILE_SIZE
      && Math.hypot(this.state.player.x - bench.x, this.state.player.y - bench.y) <= 1.85 * TILE_SIZE
      && elarisPublicWorkbenchFacility(this.state)) {
      return { kind: 'facility', id: ELARIS_PUBLIC_WORKBENCH_ID, ...bench, label: 'Craft', reachPx: 1.85 * TILE_SIZE };
    }
    if (nearbyMaraWorksite(this.state)) {
      const offer = restorationWalkUp(this.state);
      const site = nearbyRestorationWorksite(this.state);
      if (offer?.action === 'light-forge' && offer.ready && site) return {
        kind: 'restoration', id: 'resident-worksite', x: (site.tileX + .5) * TILE_SIZE, y: (site.tileY + .5) * TILE_SIZE,
        label: offer.label, reachPx: INTERACTION_RANGE_PX,
      };
    }
    return null;
  }

  /** The nearest hotspot in reach inside the building the player stands in. */
  /**
   * An unfinished civic building beside the player, unless someone or
   * something nearby wants the action button more: a resident, a ghost, or a
   * town hotspot always wins over laying a piece.
   */
  private civicPrompt(): ReturnType<typeof nearbyCivicWorksite> | ReturnType<typeof nearbyCharterStones> {
    // The charter stones in the Elaris square share the Rebuild Elaris prompt.
    return this.nearbyTownHotspot() ? null : nearbyCivicWorksite(this.state) ?? nearbyCharterStones(this.state);
  }

  private nearbyTownHotspot(): TownHotspotTarget | null {
    const building = townBuildingAroundPlayer(this.state);
    if (!building) return null;
    const interior = npcTownInterior(this.state, building);
    if (!interior) return null;
    const hotspot = nearestInteriorHotspot(interior,
      this.state.player.x / TILE_SIZE - building.footprint.tileX,
      this.state.player.y / TILE_SIZE - building.footprint.tileY);
    return hotspot ? this.townHotspotTarget(building, hotspot) : null;
  }

  private townHotspotTarget(building: TownBuildingDefinition, hotspot: InteriorHotspot): TownHotspotTarget {
    return {
      building, hotspot,
      x: Math.round((building.footprint.tileX + hotspot.x) * TILE_SIZE),
      y: Math.round((building.footprint.tileY + hotspot.y) * TILE_SIZE),
    };
  }

  /** Resolve a `${buildingId}:${hotspotId}` target id in the player's building. */
  private townHotspotById(id: string): TownHotspotTarget | null {
    const building = townBuildingAroundPlayer(this.state);
    if (!building || !id.startsWith(`${building.id}:`)) return null;
    const hotspotId = id.slice(building.id.length + 1);
    const hotspot = npcTownInterior(this.state, building)?.hotspots.find((candidate) => candidate.id === hotspotId);
    return hotspot ? this.townHotspotTarget(building, hotspot) : null;
  }

  /** The hotspot a world tap landed on, inside the building the player stands in. */
  private townHotspotAtWorld(worldX: number, worldY: number): TownHotspotTarget | null {
    const building = townBuildingAroundPlayer(this.state);
    if (!building) return null;
    const interior = npcTownInterior(this.state, building);
    if (!interior) return null;
    const tapped = nearestInteriorHotspot(interior,
      worldX / TILE_SIZE - building.footprint.tileX,
      worldY / TILE_SIZE - building.footprint.tileY, 0.85);
    return tapped ? this.townHotspotTarget(building, tapped) : null;
  }

  private performTownHotspot(target: TownHotspotTarget): void {
    const distance = Math.hypot(target.x - this.state.player.x, target.y - this.state.player.y) / TILE_SIZE;
    if (distance > INTERIOR_INTERACTION_RANGE_TILES + 0.05) {
      this.hud.showFeedback(target.hotspot.kind === 'service'
        ? `Move closer to ${npcDefinition(target.hotspot.npcId).name}`
        : `Move closer to ${target.hotspot.label.toLowerCase()}`, false);
      return;
    }
    if (target.hotspot.kind === 'examine') {
      const ghost = npcTownInterior(this.state, target.building)?.npcSpawns.find(spawn => spawn.ghost && target.hotspot.id === `ghost-${spawn.npcId}`);
      if (ghost) {
        if (!this.state.npcConsequences.seenGhosts.includes(ghost.npcId)) this.state.npcConsequences.seenGhosts.push(ghost.npcId);
        this.openNpcDialogue(target.building.id, ghost.npcId); return;
      }
      this.hud.showFeedback(target.hotspot.text, true);
      return;
    }
    if (npcIsHostile(this.state, target.hotspot.npcId)) this.performNpcAttack(target.hotspot.npcId);
    else this.openNpcDialogue(target.building.id, target.hotspot.npcId);
  }

  private openNpcDialogue(buildingId: TownBuildingId, npcId: NpcId): void {
    resetGridMovement(this.gridMovement);
    this.intent = NO_MOVE;
    this.interiorSession.beginDialogue(buildingId, npcId);
    const recentPurchaseService = this.recentNpcPurchase?.npcId === npcId
      ? this.recentNpcPurchase.service
      : undefined;
    const view = this.npcDialogueController.start(
      this.state,
      npcId,
      recentPurchaseService ? { recentPurchaseService } : {},
    );
    if (recentPurchaseService) this.recentNpcPurchase = null;
    this.npcBark.hide();
    this.npcDialogue.open(view);
    this.onCriticalChanged();
    this.refreshHudNow();
  }

  private performDialogueChoice(choiceId: string): void {
    this.handleDialogueResult(this.npcDialogueController.choose(choiceId));
  }

  private handleDialogueResult(result: DialogueChoiceResult): void {
    if (result.kind === 'view') {
      this.npcDialogue.update(result.view);
      this.onCriticalChanged();
      this.refreshHudNow();
      return;
    }
    if (result.kind === 'close') {
      this.closeNpcDialogue();
      return;
    }
    const buildingId = this.interiorSession.buildingId;
    // A district building shares its blueprint with the refuge beside it, so
    // prefer the placement the player stands in over the first by blueprint.
    const around = townBuildingAroundPlayer(this.state);
    const building = around?.id === buildingId ? around
      : townBuildingsInArea(this.state.currentArea.key).find((candidate) => candidate.id === buildingId);
    if (!building || building.service !== result.service) return;
    const blocked = npcServiceBlockedReason(this.state, result.npcId);
    if (blocked) { this.closeNpcDialogue(); this.hud.showFeedback(blocked, false); return; }
    this.npcDialogue.close();
    this.npcDialogueController.close();
    this.interiorSession.openService(result.npcId);
    const interior = interiorDefinitionById(building.interiorId);
    this.npcBark.hide();
    this.npcServiceOverlay.open(building, {
      npcId: result.npcId,
      closeLabel: `Back to ${interior.displayName}`,
      closeAriaLabel: `Return to ${interior.displayName}`,
      closeHint: `Press Escape or choose Back to ${interior.displayName} to continue exploring`,
    });
  }

  /** Said on arriving in Elaris while Nell is still waiting to be found. */
  private ruinsArrivalLine(): string | null {
    return this.state.currentArea.key === '0,0' && ruinsArrivalStep(this.state)?.id === 'nell'
      ? `${areaDisplayName(this.state)}. A survivor is waiting inside the west gate, X 64, Y 84.` : null;
  }

  private performRuinsChoice(choiceId: string): void {
    if (choiceId === STORY_NEXT && this.story) {
      this.story.page += 1;
      this.ruinsDialogue.update(storyView(this.story.speaker, this.story.pages, this.story.page));
      return;
    }
    if (choiceId.startsWith('nell-page-')) { this.ruinsDialogue.update(nellView(Number(choiceId.slice('nell-page-'.length)))); return; }
    this.story = null;
    this.ruinsDialogue.close();
    if (choiceId !== NELL_FINISH && choiceId !== BOARD_CLOSE && !choiceId.startsWith(BOARD_PIN_PREFIX)) return;
    const result = this.completeRestorationAction({ ruins: this.state.ruinsArrival.step });
    if (result.ok && choiceId.startsWith(BOARD_PIN_PREFIX)) pinQuest(choiceId.slice(BOARD_PIN_PREFIX.length));
    if (result.ok) this.showStory(choiceId === NELL_FINISH ? NELL_SPEAKER : storySpeaker('Survivor board', 'Elaris square'), result.message);
    else this.hud.showFeedback(result.message, false);
    this.refreshHudNow();
  }

  /**
   * Story text the player steps through with Next, like a conversation, so it
   * stays until they have read it. Falls back to a long toast when another
   * conversation already holds the screen.
   */
  private showStory(speaker: StorySpeaker, text: string, ok = true): void {
    if (this.npcDialogue.isOpen || (this.ruinsDialogue.isOpen && !this.story)) {
      this.hud.showFeedback(text, ok, 9000);
      return;
    }
    this.story = { speaker, pages: storyPages(text), page: 0 };
    const view = storyView(speaker, this.story.pages, 0);
    if (this.ruinsDialogue.isOpen) this.ruinsDialogue.update(view); else this.ruinsDialogue.open(view);
  }

  private closeNpcDialogue(): void {
    if (this.interiorSession.mode.kind !== 'dialogue') return;
    this.npcDialogue.close();
    this.npcDialogueController.close();
    this.interiorSession.endConversation();
    this.refreshHudNow();
  }

  private showNpcBark(npcId: NpcId, kind: 'arrival' | 'nearby' | 'afterService'): void {
    if (npcIsDead(this.state, npcId)) return;
    const bark = this.npcBarkController.request(npcId, kind, performance.now());
    if (bark) this.npcBark.show({ ...bark, text: npcAngerLine(this.state, npcId) ?? bark.text });
  }

  private npcActionTarget() {
    const lock = firstPersonView.active && this.tapLock?.kind === 'npc' ? this.tapLock : null;
    const selected = lock && livingNpcsInRoom(this.state).find(npc => npc.id === lock.id);
    if (selected) return selected;
    // An explicit lock on something else keeps the action on that target.
    if (firstPersonView.active && this.tapLock) return null;
    return nearestHostileNpc(this.state, equippedBow(this.state) ? playerShotRangePx(this.state) : npcMeleeReach(this.state));
  }

  /**
   * Hit a practice dummy with whatever is in hand: a bow shoots it, anything
   * else (fists included) swings. The swing's number joins the same practice
   * readout spells and arrows feed, so every weapon's baseline can be read.
   */
  private performDummyAttack(dummyId: string): void {
    if (!this.interiorSession.allowsWorldInteraction || this.openingPanel.isOpen) return;
    if (equippedBow(this.state)) { this.performBowShot({ kind: 'dummy', id: dummyId }); return; }
    const result = strikePracticeDummy(this.state, dummyId);
    if (!result.ok) {
      this.whiffSwing();
      if (result.message !== 'Not ready yet') this.hud.showFeedback(result.message, false);
      this.refreshHudNow();
      return;
    }
    this.playerActionVisual = { kind: this.heldStrikeVisualStyle(), startedAt: this.time.now, x: result.x!, y: result.y!, arrowTracked: false };
    this.spawnFloatingText(result.x!, result.y!, `−${result.damage}`);
    const practice = this.practiceReadout.record(this.time.now, [{ id: result.id!, damage: result.damage! }],
      id => spellStatusesOn(this.state, 'dummy', id));
    this.hud.showFeedback(practice ?? result.message, true, 3_500);
    this.onCriticalChanged();
    this.refreshHudNow();
  }

  private performNpcAttack(npcId: NpcId): void {
    if (!this.interiorSession.allowsWorldInteraction) return;
    if (equippedBow(this.state)) {
      const npc = livingNpcsInRoom(this.state).find(npc => npc.id === npcId);
      if (!npc || Math.hypot(npc.x - this.state.player.x, npc.y - this.state.player.y) > playerShotRangePx(this.state)) {
        this.hud.showFeedback('Too far to shoot — move closer', false);
        return;
      }
      this.performBowShot({ kind: 'npc', id: npcId });
      return;
    }
    const result = strikeNpc(this.state, npcId);
    if (result.ok) {
      this.playerActionVisual = { kind: this.heldStrikeVisualStyle(), startedAt: this.time.now, x: result.x!, y: result.y!, arrowTracked: false };
      this.spawnFloatingText(result.x!, result.y!, `−${result.damage}${result.killed ? ' · Down!' : ''}`);
      if (result.killed) this.simulationVisualsDirty = true;
      this.onCriticalChanged();
    } else this.whiffSwing();
    if (result.message !== 'Not ready yet') this.hud.showFeedback(result.message, result.ok);
    this.refreshHudNow();
  }

  /**
   * Throw a snare at the locked creature, which is the way into taming now that
   * a tap on a creature is a swing. Deliberately an explicit, separate press:
   * the whole point of the split is that wanting something dead and wanting it
   * alive can never be the same gesture.
   */
  /**
   * The creature both taming buttons act on: the lock while it is within
   * throwing range, otherwise the nearest one that is. It does not insist on a
   * lock, because a tap is a swing — and a swing sends a skittish creature
   * running, so "select it first" would be the one way to lose a stag.
   */
  private tameCandidate(): WildCreatureState | null {
    if (this.openingPanel?.isOpen || this.state.pendingRespawn) return null;
    const crosshairCreatureId = firstPersonView.active && this.crosshairTarget?.kind === 'creature'
      ? this.crosshairTarget.id
      : null;
    const lockedId = crosshairCreatureId ?? (this.stickyTarget?.kind === 'creature' ? this.stickyTarget.id : null);
    const locked = lockedId
      ? this.state.wildCreatures.find((creature) => creature.id === lockedId) ?? null
      : null;
    if (locked && locked.hp > 0
      && Math.hypot(locked.x - this.state.player.x, locked.y - this.state.player.y) <= SNARE_THROW_RANGE_PX) {
      return dungeonBossFor(this.state.currentArea.key, locked.id) ? null : locked;
    }
    const nearest = nearestWildCreature(this.state, SNARE_THROW_RANGE_PX);
    return nearest && !isOpeningTuftle(this.state, nearest.id) && !dungeonBossFor(this.state.currentArea.key, nearest.id) ? nearest : null;
  }

  /**
   * Use a food or snare slot from the hotbar. Food goes to the creature close
   * enough to feed; a snare is thrown in front of the character — at the lock
   * when there is one in range, otherwise along the first-person look or the
   * last direction moved — and resolves on whatever it hits.
   */
  private performHotbarItem(resource: ResourceId): void {
    if (this.openingPanel.isOpen || this.state.pendingRespawn || !this.interiorSession.allowsWorldInteraction) return;
    // A potion can be drunk one-handed.
    if (!resource.endsWith('-potion') && this.busyFlying()) return;
    if (resource === 'teleporter') {
      const blocked = teleportBlockedReason(this.state);
      if (blocked) this.hud.showFeedback(blocked, false);
      else this.navigator.openTeleportMap();
      return;
    }
    const crosshairCreatureId = firstPersonView.active && this.crosshairTarget?.kind === 'creature' ? this.crosshairTarget.id : null;
    const lockedCreatureId = crosshairCreatureId ?? (this.stickyTarget?.kind === 'creature' ? this.stickyTarget.id : null);
    const forward = this.aimForward();
    const inventoryBefore = { ...this.state.inventory };
    const wasBefriended = this.state.onboarding.completedMilestoneIds.includes('befriend-tuftle');
    const result = useHotbarItem(this.state, resource, {
      dirX: Math.round(forward.x * 1_000), dirY: Math.round(forward.y * 1_000), lockedCreatureId,
    });
    this.hud.showFeedback(result.message, result.ok && !result.missed && !result.landed);
    if (!result.ok) { this.refreshHudNow(); return; }
    if (result.thrownTo) {
      this.tameThrowVisual = { id: this.time.now, outcome: result.tamed ? 'tamed' : 'missed', ...result.thrownTo };
      if (!result.landed) this.spawnFloatingText(result.thrownTo.x, result.thrownTo.y, result.tamed ? 'Tamed!' : 'Broke free!');
    }
    if (result.fed && result.creatureId) {
      const fed = this.state.wildCreatures.find((wild) => wild.id === result.creatureId);
      if (fed) this.spawnFloatingText(fed.x, fed.y, 'Eating…');
    }
    if (result.tamed) { this.stickyTarget = null; this.syncWildCreatures(); }
    if (result.landed) this.syncGroundDrops();
    this.reportResourceCollection(inventoryBefore);
    this.onCriticalChanged();
    if (!wasBefriended && this.state.onboarding.completedMilestoneIds.includes('befriend-tuftle')) this.openingPanel.openName();
    this.refreshHudNow();
  }

  /**
   * Attack a wild creature in the overworld: shoot it if a bow can reach, and
   * swing otherwise. Exactly the order performPlayerShot uses on a raider — the
   * bow hits harder and further, and melee is the answer for the player with no
   * bow, no arrows, or something already on top of them.
   */
  private performOpeningTrust(): void {
    if (this.openingPanel.isOpen || !this.interiorSession.allowsWorldInteraction) return;
    const result = beginOpeningTrust(this.state);
    this.hud.showFeedback(result.message, result.ok);
    if (!result.ok) return;
    this.areaSplash?.remove();
    this.areaSplash = null;
    this.syncGroundDrops();
    this.onCriticalChanged();
    this.refreshHudNow();
  }

  private performCreatureAttack(creatureId?: string): void {
    if (this.busyFlying()) return;
    if (equippedBow(this.state)) { this.performBowShot(creatureId ? { kind: 'creature', id: creatureId } : undefined); return; }
    const swingStyle = this.heldStrikeVisualStyle();
    if (this.openingPanel.isOpen) return;
    if (creatureId && isOpeningTuftle(this.state, creatureId)) { this.performOpeningTrust(); return; }
    const before = new Map(this.state.wildCreatures.map(creature => [creature.id, { ...creature }]));

    let style: StrikeStyle = 'ranged';
    let result = fireCreatureShot(this.state, creatureId);
    if (!result.ok) {
      const swing = strikeCreatureMelee(this.state, creatureId);
      if (swing.ok) {
        style = swingStyle;
        result = swing;
      } else {
        // Both refused. The swing's complaint is the useful one whenever
        // something is close enough to swing at; otherwise the shot explains
        // itself — except when it had nothing to aim at at all, which is an
        // ordinary press over empty ground and deserves no toast.
        const inReach = creatureId
          ? this.state.wildCreatures.some((creature) => creature.id === creatureId)
          : nearestCreatureInRange(this.state, strikeReachPx(this.state)) !== null;
        if (inReach) this.hud.showFeedback(swing.message, true);
        else if (result.message !== NO_SHOT_CREATURE_MESSAGE) this.hud.showFeedback(result.message, true);
        this.whiffSwing();
        return;
      }
    }
    this.reportCreatureAttack(result, before, style);
  }

  /**
   * A held spell button keeps casting attack spells at their own cadence, so
   * the player can strafe and aim (the held thumb steers the look) while the
   * fight goes on. Toggles and buffs — Levitation, Shield, Gale — stay one
   * cast per press: repeating them would flip them on and off or waste MP.
   * A held cast that fails for any reason but cooldown goes quiet for a beat
   * instead of toasting every frame; the first press already said why.
   */
  private repeatHeldMagic(): void {
    if (this.time.now < this.heldMagicRetryAt) return;
    const spell = castingMagic(this.state);
    if (spell !== 'lightning' && spell !== 'fireball' && !isAreaSpell(spell)) return;
    if (spell === 'lightning' && !drawnWand(this.state) && this.state.player.mana < boltBalance(this.state).manaCost) return;
    this.performMagicAttack(true);
  }

  private performMagicAttack(heldRepeat = false): void {
    if (this.openingPanel.isOpen || this.adminPanel.open || this.navigator.largeMapOpen
      || this.buildMenu.isBuildMode || this.interiorSession.ownsOverlayInput
      || !this.interiorSession.allowsWorldInteraction || this.state.pendingRespawn || this.busyFlying()) return;
    const spell = castingMagic(this.state);
    const range = runeRangePx(this.state, spell, boltBalance(this.state).rangePx);
    // Read before the cast: a wand's last charge takes it off the belt.
    const masterwork = masterworkFor(spell, drawnWand(this.state)?.modifiers ?? comboModifiers(this.state, spell as PacketSpell));
    const aim = this.projectileAim(range, spell === 'fireball' ? 'fireball' : 'lightning',
      (forward, pitch, selected) => autoTargetLightningAim(this.state, forward, pitch, selected));
    const result = castSelectedMagic(this.state, aim.direction, aim.pitchDegrees, aim.lock);
    if (!result.ok) {
      if (result.message === 'Not ready yet') return;
      if (heldRepeat) this.heldMagicRetryAt = this.time.now + HELD_REPEAT_RETRY_MS;
      else this.hud.showFeedback(result.message, false);
      return;
    }
    this.playerActionVisual = { kind: 'magic', startedAt: this.time.now,
      castColor: masterwork ? MASTERWORKS[masterwork].color : CAST_COLORS[spell],
      x: this.state.player.x + aim.direction.x * range,
      y: this.state.player.y + aim.direction.y * range, arrowTracked: true };
    this.onCriticalChanged();
    this.refreshHudNow();
  }

  /**
   * Where an arrow or spell flies. First person: exactly along the look, yaw
   * and pitch, with no auto-aim at enemies (temple parts near the aim still
   * catch it). Third person: at the selected target (tapped, locked, or the
   * one the HUD names) when it is in range, else exactly where the crosshair
   * points — behind the character's back is fine; the body does not turn and
   * nothing auto-aims. Overhead (admin): the lock, else the nearest threat,
   * else the last way walked.
   */
  private projectileAim(
    range: number,
    projectile: 'arrow' | 'lightning' | 'fireball',
    autoAim: (forward: { x: number; y: number }, pitchDegrees: number, selected: { kind: string; id: string } | null) =>
      { direction: { x: number; y: number }; pitchDegrees: number; target?: { kind: string; id: string } },
    explicit?: CombatTarget | { kind: 'npc'; id: NpcId } | { kind: 'dummy'; id: string },
  ): { direction: { x: number; y: number }; pitchDegrees: number; lock: { kind: string; id: string } | null } {
    if (firstPersonView.active && !firstPersonView.thirdPerson && !explicit) {
      const forward = groundForward(firstPersonView.look.yawDegrees);
      const temple = templeAimAssist(this.state, forward, projectile, range);
      // Launched exactly along the look; the crosshair target (a tap lock, or
      // the auto-picked one) only bends the flight toward itself, turn-limited.
      return { direction: temple ?? forward, pitchDegrees: temple ? 0 : firstPersonView.look.pitchDegrees,
        lock: temple ? null : this.crosshairTarget };
    }
    const forward = this.aimForward();
    const selected = explicit ?? (firstPersonView.active ? this.crosshairTarget : null) ?? this.stickyTarget;
    const thirdPerson = firstPersonView.active && firstPersonView.thirdPerson;
    const look = groundForward(firstPersonView.look.yawDegrees);
    if (firstPersonView.active && selected) {
      const point = this.aimAtTarget(selected, range);
      // Third person: the target is picked by body facing, so it only takes the
      // shot while the crosshair is on it; aiming elsewhere fires there instead.
      const onCrosshair = !thirdPerson || !point
        || point.direction.x * look.x + point.direction.y * look.y >= Math.cos(CROSSHAIR_CONE_DEGREES * Math.PI / 180);
      if (point && onCrosshair) return { ...point, lock: selected };
    }
    if (thirdPerson) {
      const temple = templeAimAssist(this.state, look, projectile, range);
      if (temple) return { direction: temple, pitchDegrees: 0, lock: null };
      const { yawDegrees, pitchDegrees } = firstPersonView.look;
      const zoom = firstPersonView.thirdPersonZoom;
      return {
        direction: thirdPersonAimDirection(yawDegrees, pitchDegrees, range / TILE_SIZE, zoom),
        pitchDegrees: thirdPersonAimPitch(pitchDegrees, range / TILE_SIZE, zoom),
        lock: null,
      };
    }
    if (explicit?.kind === 'npc') {
      const point = this.aimAtTarget(explicit, range);
      if (point) return { ...point, lock: explicit };
    }
    const auto = autoAim(forward, 0, selected);
    return { direction: auto.direction, pitchDegrees: auto.pitchDegrees, lock: auto.target ?? selected };
  }

  /** A shot straight at a hittable target in range, dropped from a raised launch point; else null. */
  private aimAtTarget(target: { kind: string; id: string }, range: number): { direction: { x: number; y: number }; pitchDegrees: number } | null {
    let point: { x: number; y: number } | null = null;
    if (target.kind === 'raider') point = this.state.raiders.find((raider) => raider.id === target.id && raider.hp > 0) ?? null;
    else if (target.kind === 'creature') point = this.creaturesById.get(target.id) ?? null;
    else if (target.kind === 'npc') point = livingNpcsInRoom(this.state).find(npc => npc.id === target.id) ?? null;
    else if (target.kind === 'dummy') point = practiceDummy(this.state, target.id) ?? null;
    else if (target.kind === 'resource') point = this.resourceNodesById.get(target.id) ?? null;
    else if (['building', 'facility', 'garden', 'woodlot'].includes(target.kind)) {
      const building = this.buildingsById.get(target.id);
      point = building && structureMaxHp(building, this.state.gameBalance) !== null ? buildingCenterPx(building) : null;
    }
    if (!point || ('hp' in point && typeof point.hp === 'number' && point.hp <= 0)) return null;
    const x = point.x - this.state.player.x;
    const y = point.y - this.state.player.y;
    const length = Math.hypot(x, y);
    if (!(length > 0) || length > range) return null;
    const elevation = this.state.player.elevation ?? 0;
    const pitchDegrees = elevation > 0 ? Math.atan2(-elevation / 1000, length / TILE_SIZE) * 180 / Math.PI : 0;
    return { direction: { x: x / length, y: y / length }, pitchDegrees };
  }

  private performBowShot(target?: CombatTarget | { kind: 'npc'; id: NpcId } | { kind: 'dummy'; id: string }): void {
    if (this.busyFlying()) return;
    if (this.openingPanel.isOpen || !this.interiorSession.allowsWorldInteraction || this.state.pendingRespawn) return;
    const aim = this.projectileAim(playerShotRangePx(this.state), 'arrow', (forward, pitch, selected) => autoTargetArrowAim(this.state, forward, pitch,
      selected?.kind === 'raider' || selected?.kind === 'creature' || selected?.kind === 'npc' ? { kind: selected.kind, id: selected.id } : null), target);
    const result = fireDirectionalArrow(this.state, aim.direction, aim.pitchDegrees, aim.lock);
    if (!result.ok) {
      if (result.message !== 'Not ready yet') this.hud.showFeedback(result.message, false);
      return;
    }
    this.playerActionVisual = { kind: 'ranged', startedAt: this.time.now, x: this.state.player.x + aim.direction.x * playerShotRangePx(this.state), y: this.state.player.y + aim.direction.y * playerShotRangePx(this.state), arrowTracked: true };
    this.onCriticalChanged();
    this.refreshHudNow();
  }

  /** Feedback, lock follow-through, and damage numbers for a landed attack. */
  private reportCreatureAttack(
    result: CreatureStrikeResult,
    before: ReadonlyMap<string, WildCreatureState>,
    style: StrikeStyle,
  ): void {
    this.hud.showFeedback(result.message, result.ok);
    if (!result.ok) return;
    const struck = result.creatureId ? before.get(result.creatureId) : undefined;
    if(struck)this.playerActionVisual={kind:style,startedAt:this.time.now,x:struck.x,y:struck.y,arrowTracked:false};

    // The lock follows what was actually struck, exactly as the raider and
    // resource paths do, so a creature engaged from the action button still
    // lights up and names itself.
    if (result.creatureId && !result.killed) {
      this.stickyTarget = { kind: 'creature', id: result.creatureId };
    } else if (result.killed && this.stickyTarget?.id === result.creatureId) {
      this.stickyTarget = null;
    }

    this.syncWildCreatures();
    // A defeat with a full bag spills its loot onto the ground, exactly as a
    // raider's does, so the drops have to be synced or the pile is invisible.
    this.syncGroundDrops();
    this.onCriticalChanged();
    this.refreshHudNow();
  }

  private performCompanionAbilitySelection(abilityId: import('../simulation/state').CompanionAbilityId, creatureId?: string): void {
    const result = selectCompanionAbility(this.state, abilityId, creatureId);
    this.hud.showFeedback(result.message, result.ok);
    if (result.ok) this.onCriticalChanged();
    this.refreshHudNow();
  }

  private performCreatureRole(creatureId: string, role: import('../simulation/state').CreatureRole): void {
    const result = setCreatureRole(this.state, creatureId, role);
    this.hud.showFeedback(result.message, result.ok);
    if (result.ok) {
      this.onCriticalChanged();
    }
    this.refreshHudNow();
  }

  /** Swing at a struck wall; its health bar is picked up by the next redraw. */
  private onWallDamaged(wall: BuildingState, destroyed: boolean): void {
    const center = buildingCenterPx(wall);
    this.playerActionVisual={kind:'melee',startedAt:this.time.now,x:center.x,y:center.y,arrowTracked:false};
    this.gatheringKind = null;
    this.gatheringUntil = this.time.now + 280;
    if (destroyed) {
      this.spawnFloatingText(center.x, center.y, 'Destroyed');
      this.buildMode.syncPlaced();
      this.syncBuildingQueryIndex();
    }
    this.onCriticalChanged();
  }

  /**
   * A hold on a placed floor, wall, or utility drops straight into Delete mode
   * with that part already lit: the thing under the thumb is what the player
   * meant, and the d-pad can still walk the cursor onto its neighbours before
   * Delete commits.
   */
  private enterDeleteModeOn(building: BuildingState): void {
    if (!this.buildMenu.isBuildMode) return;
    this.buildMenu.enterDeleteMode();
    this.buildMode.focusDeleteTarget(building);
  }

  /** Open the repair prompt for a damaged wall the player tapped. */
  private openBuildingItemMenu(building: BuildingState, clientX: number, clientY: number): void {
    if (!this.buildMenu.isBuildMode) return;
    this.inventoryPanel.close();
    this.buildMode.setSelectedBuilding(building.id);
    this.buildingItemMenu.open(building, clientX, clientY);
  }

  /** Restore a damaged wall to full for the price of a new one. */
  private repairWallById(buildingId: string): boolean {
    const result = repairStructure(this.state, buildingId);
    this.hud.showFeedback(result.message, result.ok);
    if (result.ok) {
      const wall = this.state.buildings.find((building) => building.id === buildingId);
      if (wall) {
        const center = buildingCenterPx(wall);
        this.spawnFloatingText(center.x, center.y, 'Repaired');
      }
      this.onCriticalChanged();
      this.refreshHudNow();
    }
    return result.ok;
  }

  /** The breakable part the first-person crosshair touches within a swing's reach, or null. */
  private structureUnderCrosshair(): BuildingState | null {
    if (!firstPersonView.active) return null;
    const { yawDegrees, pitchDegrees } = firstPersonView.look;
    const shoulder = firstPersonView.thirdPerson
      ? thirdPersonShoulderOffset(yawDegrees, firstPersonView.thirdPersonZoom) : { x: 0, y: 0 };
    const player = { x: this.state.player.x / TILE_SIZE + shoulder.x, y: this.state.player.y / TILE_SIZE + shoulder.y };
    const ray = firstPersonEyeRay(player, yawDegrees, pitchDegrees, this.renderElevation);
    const picked = pickBuildingAlongRay(this.state.buildings, ray.origin, ray.direction, STRUCTURE_STRIKE_REACH_TILES);
    return picked && structureMaxHp(picked, this.state.gameBalance) !== null ? picked : null;
  }

  /** "Stone Wall 14/20" for a built structure, or null once it is gone or has no health pool. */
  private structureHealthLine(buildingId: string): string | null {
    const building = this.state.buildings.find((candidate) => candidate.id === buildingId);
    if (!building) return null;
    const max = structureMaxHp(building, this.state.gameBalance);
    if (max === null) return null;
    return `${buildableById(building.definitionId).displayName} ${structureHp(building, this.state.gameBalance)}/${max}`;
  }

  private spawnFloatingText(_x: number, _y: number, text: string): void { this.hud.showFeedback(text,true); }

  /** Report only positive Bag deltas from one player-triggered action. */
  private reportResourceCollection(before: Readonly<GameState['inventory']>): boolean {
    const gains = (Object.keys(this.state.inventory) as ResourceId[])
      .map((resource) => ({
        resource,
        amount: this.state.inventory[resource] - before[resource],
        total: this.state.inventory[resource],
      }))
      .filter(({ amount }) => amount > 0);
    if (gains.length === 0) return false;

    this.hud.showResourceCollection(gains);
    return true;
  }

  /**
   * The simulation grants levels deep inside command handlers, so the scene
   * watches the player's level instead of threading a callback through each of
   * them. Loads and admin edits can move the level down; those only reseed.
   */
  private watchForLevelUp(): void {
    const level = this.state.player.level;
    if (level > this.lastCelebratedLevel && this.lastCelebratedLevel > 0) this.playLevelUpCelebration(level);
    this.lastCelebratedLevel = level;
  }

  private playLevelUpCelebration(level: number): void { this.hud.showFeedback(`Level Up! You are now level ${level}.`,true); }

  private performCraft(definitionId: import('../simulation/state').ToolDefinitionId): void {
    const result = craftTool(this.state, definitionId);
    this.hud.showFeedback(result.message, result.ok);
    if (result.ok) this.onCriticalChanged();
    this.refreshHudNow();
  }

  private performToolCommand(command: () => CommandResult, critical: boolean): void {
    const inventoryBefore = { ...this.state.inventory };
    const result = command();
    const collected = result.ok && this.reportResourceCollection(inventoryBefore);
    if (!collected) this.hud.showFeedback(result.message, result.ok);
    if (result.ok) {
      this.buildMode.syncPlaced();
      this.syncGroundDrops();
      if (critical || result.critical) this.onCriticalChanged();
      else this.onMoved();
    }
    this.refreshHudNow();
  }

  private onPlacementAttempt(result: PlaceResult): void {
    this.hud.showFeedback(result.message, result.ok);
    if (result.ok) {
      this.pruneRetiredResourceNodes();
      this.syncBuildingQueryIndex();
      // Buildings now persist to state.buildings — save the structural change now.
      this.onCriticalChanged();
      this.refreshHudNow();
    }
  }

  private onPlacementUndo(result: CommandResult): void {
    this.hud.showFeedback(result.message, result.ok);
    if (!result.ok) return;
    this.syncBuildingQueryIndex();
    this.syncGroundDrops();
    this.onCriticalChanged();
    this.refreshHudNow();
  }

  /** Reconcile interaction indexes after construction retires resource nodes. */
  private pruneRetiredResourceNodes(): void { this.buildResourceNodes(); }

  private deleteBuilding(buildingId: string): boolean {
    const result = removeBuilding(this.state, buildingId);
    this.hud.showFeedback(result.message, result.ok);
    if (result.ok) {
      this.buildMode.syncPlaced();
      this.syncBuildingQueryIndex();
      this.syncGroundDrops();
      this.onCriticalChanged();
      this.refreshHudNow();
    }
    return result.ok;
  }

  /**
   * Demolish whatever the Delete-mode cursor is lighting, then re-anchor the
   * cursor so a row of walls comes down with repeated Delete presses.
   */
  /** Upgrade the part the Upgrade-mode cursor lights, or every wall and door of its room. */
  private upgradeSelectedPart(wholeRoom: boolean): void {
    const target = this.buildMode.deleteTarget;
    if (!target) return;
    const result = wholeRoom
      ? upgradeBuildingBatch(this.state, roomUpgradeIds(this.state, target))
      : upgradeBuildingMaterial(this.state, target.id);
    this.hud.showFeedback(result.message, result.ok);
    if (result.ok) {
      this.buildMode.syncPlaced();
      this.onCriticalChanged();
      this.refreshHudNow();
    }
    // Re-read the lit part: its material and price just changed.
    this.buildMode.refreshDeleteSelection();
  }

  private deleteSelectedBuilding(): boolean {
    const target = this.buildMode.deleteTarget;
    if (!target) return false;
    const removed = this.deleteBuilding(target.id);
    this.buildMode.refreshDeleteSelection();
    return removed;
  }

  /**
   * Pay out a quest the player tapped. The reward is only credited here, so
   * the coins land while the celebration is on screen.
   */
  /** Settings → Replay tutorial: back to the first beat, coins already paid are not paid again. */
  private replayTutorialNow(): void {
    if (!replayTutorial(this.state)) { this.hud.showFeedback('The tutorial is already running.', false); return; }
    this.onCriticalChanged();
    this.refreshHudNow();
  }

  /** The prompt card's Skip: Bolt is taught, the controls come back, nothing is paid. */
  private skipTutorialNow(): void {
    if (!skipTutorial(this.state)) return;
    this.hud.showFeedback('Tutorial skipped. Replay it from Settings any time.', true);
    this.onCriticalChanged();
    this.refreshHudNow();
  }

  /** A tutorial action happened (tutorial-plan.md): advance the beat and save it. */
  private reportTutorialEvent(event: TutorialEvent): void {
    if (!recordTutorialEvent(this.state, event)) return;
    this.onCriticalChanged();
    this.refreshHudNow();
  }

  private claimQuestReward(questId: string): boolean {
    if (!claimQuestReward(this.state, questId)) return false;
    this.onCriticalChanged();
    this.refreshHudNow();
    return true;
  }

  /**
   * Push current inventory/tool/target data into the DOM HUD after a command.
   * `deferMenus` (the timed refresh while playing) leaves the menu pages to
   * the next frame, so no single frame pays for both halves.
   */
  private refreshHudNow(deferMenus = false): void {
    const openingStatus = this.state.onboarding.status;
    const wildCount = this.state.wildCreatures.length;
    const elarisHadFallen = this.state.restoration.fallenAtTick !== null;
    if (reconcileQuestProgress(this.state)) {
      if (!elarisHadFallen && this.state.restoration.fallenAtTick !== null) {
        const inElaris = this.state.currentArea.key === '0,0';
        this.showStory(storySpeaker(inElaris ? 'Elaris has fallen' : 'Smoke over Elaris', 'Elaris'), inElaris
          ? 'Elaris has fallen. The Ward flared and the Hollow broke in. Nell is waiting inside the west gate, X 64, Y 84.'
          : 'Smoke is rising over Elaris. Go back and see what happened: Nell is waiting inside the west gate.', false);
      }
      if (openingStatus !== this.state.onboarding.status || wildCount !== this.state.wildCreatures.length) this.syncWildCreatures();
      for (const node of this.state.resourceNodes) {
        if (this.resourceNodesById.has(node.id)) continue;
        this.resourceNodesById.set(node.id, node);
        this.resourceChunks.upsert(node.id, node.x, node.y);
        this.entityActivationDirty = true;
      }
      this.onCriticalChanged();
    }
    const targets = this.hudTargets(this.findNearbyTargets());
    this.hud.refresh(targets.node, targets.drop, targets.creature, targets.locked, targets.tame);
    this.hotbar.refresh();
    this.respawnPanel.refresh();
    const battling = this.openingPanel.isOpen;
    this.hud.setBattleMode(battling);
    this.navigator.setBattleMode(battling);
    this.hudDirty = false;
    this.lastHudRefreshAt = this.time.now;
    this.lastTargetKey = null; // force indicator re-sync next frame
    this.menuRefreshPending = true;
    if (!deferMenus) this.refreshMenusNow();
  }

  /** The menu pages' half of a HUD refresh: build palette, bag, blueprints and guides. */
  private refreshMenusNow(): void {
    this.menuRefreshPending = false;
    this.buildMenu.refreshAffordability();
    this.inventoryPanel.refresh();
    this.blueprintsPanel.refresh();
    if (this.state.onboarding.status === 'active' || this.inventoryPanel.open) this.shelterGuide?.refresh();
    if (this.state.onboarding.status === 'active' || this.inventoryPanel.open) this.paddockGuide?.refresh();
    if (this.state.onboarding.supplyRun?.site || this.inventoryPanel.open) this.supplyRunGuide?.refresh();
    if (this.inventoryPanel.open) this.supplyRunBoard?.refresh();
    if (openingGardenAvailable(this.state) || this.inventoryPanel.open) this.gardenGuide?.refresh();
    if (this.inventoryPanel.open) this.restorationGuide?.refresh();
  }

  private refreshHudIfDue(): void {
    if (this.menuRefreshPending) { this.refreshMenusNow(); return; }
    if (!this.hudDirty || this.time.now - this.lastHudRefreshAt < HUD_REFRESH_INTERVAL_MS) return;
    this.refreshHudNow(true);
  }

  private nearbyEquipmentPickup() {
    if (!this.interiorSession.allowsWorldInteraction || this.state.pendingRespawn
      || nearestHostileNpc(this.state, npcMeleeReach(this.state)) || nearestRaiderInRange(this.state)
      || nearestHuntableCreature(this.state, this.playerEngageRangePx())) return null;
    return nearestEquipmentDrop(this.state);
  }

  private nearestDropInRange(candidates: Iterable<GroundDropState>): GroundDropState | null {
    let nearest: GroundDropState | null = null;
    let nearestDistance = INTERACTION_RANGE_PX;
    for (const drop of candidates) {
      const distance = Math.hypot(drop.x - this.state.player.x, drop.y - this.state.player.y);
      if (distance <= nearestDistance) {
        nearest = drop;
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  private findNearbyTargets(): NearbyTargets {
    const startedAt = globalThis.performance.now();
    // Gathering reaches as far as the equipped tool's Range, so the chunk sweep
    // has to widen with it or a long-reach tool would find nothing to hit.
    const gatherRange = strikeReachPx(this.state);
    const queryRange = Math.max(INTERACTION_RANGE_PX, TAMING_RANGE_PX, FACILITY_INTERACTION_RANGE_PX, gatherRange);
    const { x, y } = this.state.player;
    const chunkKeys = activeEntityChunkKeys({
      left: x - queryRange,
      right: x + queryRange,
      top: y - queryRange,
      bottom: y + queryRange,
    }, 0);
    const resources = this.valuesInChunks(this.resourceChunks, this.resourceNodesById, chunkKeys);
    const drops = this.valuesInChunks(this.dropChunks, this.dropsById, chunkKeys);
    const creatures = this.valuesInChunks(this.creatureChunks, this.creaturesById, chunkKeys);
    const buildings = this.valuesInChunks(this.buildingChunks, this.buildingsById, chunkKeys);
    this.lastInteractionCandidateCount = resources.length + drops.length + creatures.length + buildings.length;
    // The town bench is not in the building chunks — it is town content — so it
    // is offered as a walk-up facility alongside whatever the sweep found.
    const townBench = elarisPublicWorkbenchFacility(this.state);

    const targets: NearbyTargets = {
      node: nearestLiveNode(this.state, gatherRange, resources),
      drop: this.nearestDropInRange(drops),
      creature: nearestWildCreature(this.state, TAMING_RANGE_PX, creatures),
      facility: nearestUsableFacility(
        this.state,
        FACILITY_INTERACTION_RANGE_PX,
        [
          ...buildings.filter((building) => building.definitionId === 'field-cache'
            || building.definitionId === 'workbench'
            || building.definitionId === 'furnace'
            || building.definitionId === 'farm-counter'
            || building.definitionId === 'small-pen'
            || building.definitionId === 'barn'
            || building.definitionId === 'stone-yard'
            || building.definitionId === 'cart-dock'),
          ...(townBench ? [townBench] : []),
          ...(elarisPublicStorage(this.state) ? [this.state.publicStorage] : []),
        ],
      ),
      bed: nearestGardenBed(this.state, INTERACTION_RANGE_PX, buildings),
      planter: nearestWoodlotPlanter(this.state, INTERACTION_RANGE_PX, buildings),
      hotspot: this.nearbyTownHotspot(),
    };
    this.interactionQueryTimes.record(globalThis.performance.now() - startedAt);
    return targets;
  }

  private valuesInChunks<T>(
    index: EntityChunkIndex,
    valuesById: ReadonlyMap<string, T>,
    chunkKeys: ReadonlySet<string>,
  ): T[] {
    const values: T[] = [];
    for (const id of index.idsInChunks(chunkKeys)) {
      const value = valuesById.get(id);
      if (value !== undefined) values.push(value);
    }
    return values;
  }

  /**
   * What the HUD's target banner and action button describe. Overhead that is
   * the nearest thing in reach; in first person it is what sits under the
   * crosshair, because that is what the action button will hit. Every HUD
   * writer goes through here so the banner never alternates between answers.
   */
  private hudTargets(nearby: NearbyTargets): {
    node: ResourceNodeState | null;
    drop: GroundDropState | null;
    creature: WildCreatureState | null;
    locked: ResolvedCombatTarget | null;
    tame: WildCreatureState | null;
  } {
    const tame = this.tameCandidate();
    const visibleLock = (target: ResolvedCombatTarget | null) =>
      this.hideRaiderNameplates && target?.kind === 'raider' ? { ...target, label: 'Hollow' } : target;
    if (!firstPersonView.active) {
      return {
        node: nearby.node,
        drop: nearby.node ? null : nearby.drop,
        creature: nearby.creature,
        locked: visibleLock(this.resolveStickyTarget()),
        tame,
      };
    }
    const aim = this.crosshairTarget;
    const node = aim?.kind === 'resource' ? this.resourceNodesById.get(aim.id) ?? null : null;
    const raiderTarget = aim?.kind === 'raider' ? { kind: 'raider' as const, id: aim.id } : null;
    return {
      node,
      drop: aim?.kind === 'drop' ? this.dropsById.get(aim.id) ?? null : null,
      creature: aim?.kind === 'creature' ? this.creaturesById.get(aim.id) ?? null : null,
      locked: visibleLock(node
        ? resolveCombatTarget(this.state, { kind: 'resource', id: node.id }, 'melee')
        : raiderTarget ? resolveCombatTarget(this.state, raiderTarget, loadoutStrikeStyle(this.state, raiderTarget))
          : this.resolveStickyTarget()),
      tame,
    };
  }

  private updateTargetIndicators(): void {
    if (this.interiorSession.mode.kind !== 'world') {
      this.presentationTarget = null;
      this.hud.setContextActionOverride(null);
      return;
    }
    const angryNpc = this.npcActionTarget();
    if (angryNpc && !this.buildMenu.isBuildMode && !this.buildMode.placing && !this.buildMode.deleteMode) {
      const label = `${equippedBow(this.state) ? 'Shoot' : 'Attack'} ${npcDefinition(angryNpc.id).name}`;
      this.hud.setContextActionOverride(label, `${npcHp(this.state, angryNpc.id)}/${NPC_VITALS[angryNpc.id].hp} HP · Death is permanent`);
      this.presentationTarget = { kind: 'npc', id: angryNpc.id, x: angryNpc.x, y: angryNpc.y, label,
        value: npcHp(this.state, angryNpc.id), maxValue: NPC_VITALS[angryNpc.id].hp };
      return;
    }
    const dummyAim = firstPersonView.active && this.crosshairTarget?.kind === 'dummy' ? this.crosshairTarget : null;
    if (dummyAim && !this.buildMenu.isBuildMode && !this.buildMode.placing && !this.buildMode.deleteMode) {
      this.hud.setContextActionOverride(`${equippedBow(this.state) ? 'Shoot' : 'Hit'} dummy`, 'Shows the damage · never counts');
      this.presentationTarget = { kind: 'dummy', id: dummyAim.id, x: dummyAim.x, y: dummyAim.y, label: dummyAim.label };
      return;
    }
    const hoveredRaider = !firstPersonView.active && !this.buildMenu.isBuildMode && this.hoverWorldPoint
      ? this.raiderAtWorld(this.hoverWorldPoint.x, this.hoverWorldPoint.y) : null;
    if (hoveredRaider && hoveredRaider.hp > 0) {
      this.presentationTarget = { kind: 'raider', id: hoveredRaider.id, x: hoveredRaider.x, y: hoveredRaider.y,
        label: leveledRaiderDefinition(this.state, hoveredRaider).displayName, value: hoveredRaider.hp, maxValue: hoveredRaider.maxHp };
      this.hud.setContextActionOverride(null);
      return;
    }
    // Elemental temples: a door, shrine, cache, barrier, plate or altar in reach owns the button.
    const adventureAction = !this.buildMode.placing && !this.buildMode.deleteMode ? this.nearbyAdventure() : null;
    if (adventureAction) {
      this.hud.setContextActionOverride(adventureAction.label, adventureAction.hint);
      this.presentationTarget = { kind: 'restoration', id: adventureAction.id, x: adventureAction.x, y: adventureAction.y, label: adventureAction.label };
      return;
    }
    const templeAction = !this.buildMode.placing && !this.buildMode.deleteMode ? this.nearbyUndergroundAction() : null;
    if (templeAction) {
      this.hud.setContextActionOverride(templeAction.label, templeAction.hint);
      this.presentationTarget = { kind: 'restoration', id: templeAction.partId, x: templeAction.x, y: templeAction.y, label: templeAction.label };
      return;
    }
    const forgeAction = this.nearbyForgeAction();
    if (forgeAction) {
      const hint = forgeAction.kind === 'facility' ? 'Public workbench'
        : forgeAction.kind === 'restoration' ? 'Finish Mara’s return' : 'Mara’s Forge';
      this.hud.setContextActionOverride(forgeAction.label, `${hint} · E`);
      this.presentationTarget = forgeAction;
      return;
    }
    if (equippedBow(this.state) && !this.buildMode.placing && !this.buildMode.deleteMode) {
      this.hud.setContextActionOverride(null);
      this.presentationTarget = null;
      return;
    }
    if (equippedRod(this.state) && !this.buildMenu.isBuildMode) {
      const session = this.state.fishing.session;
      const aim = this.fishingAim();
      const [label, hint] = !session
        ? canCastFrom(this.state, aim.x, aim.y) ? ['Cast', 'Fishing · E'] : ['Cast', 'Face the water to cast']
        : session.stage === 'waiting' ? ['Waiting…', 'Hooking early spooks the fish']
          // The fishing panel carries the instructions; a hint chip here would cover its bar.
          : session.stage === 'bite' ? ['Hook!', ''] : ['Reel', ''];
      this.hud.setContextActionOverride(label, hint);
      this.presentationTarget = null;
      return;
    }
    // A resource under the first-person crosshair owns the action button, so
    // no walk-up prompt (Tuftle, a hotspot, a site) talks over it.
    const aimingAtResource = firstPersonView.active && this.crosshairTarget?.kind === 'resource';
    if (!aimingAtResource && nearbyRestorationWorksite(this.state) && !this.buildMode.placing && !this.buildMode.deleteMode
      && !nearestRaiderInRange(this.state) && !nearestHuntableCreature(this.state, this.playerEngageRangePx())
      && this.stickyTarget?.kind !== 'creature' && this.stickyTarget?.kind !== 'raider' && this.stickyTarget?.kind !== 'resource') {
      const worksite = nearbyRestorationWorksite(this.state)!;
      const offer = restorationWalkUp(this.state);
      this.hud.setContextActionOverride(offer?.ready || offer?.challengeId ? offer.label : 'Rebuild Elaris',
        offer ? `${offer.detail} · E` : `${worksite.label} · E`);
      this.presentationTarget = { kind: 'restoration', id: 'resident-worksite', x: (worksite.tileX + .5) * TILE_SIZE, y: (worksite.tileY + .5) * TILE_SIZE, label: worksite.label };
      return;
    }
    const civicSite = aimingAtResource ? null : this.civicPrompt();
    if (civicSite && !this.buildMode.placing && !this.buildMode.deleteMode
      && !nearestRaiderInRange(this.state) && !nearestHuntableCreature(this.state, this.playerEngageRangePx())
      && this.stickyTarget?.kind !== 'creature' && this.stickyTarget?.kind !== 'raider' && this.stickyTarget?.kind !== 'resource') {
      const offer = civicSite.id !== 'charter' ? restorationWalkUp(this.state) : null;
      this.hud.setContextActionOverride(offer?.ready ? offer.label : 'Rebuild Elaris',
        offer ? `${civicSite.hint} · ${offer.detail} · E` : `${civicSite.hint} · E`);
      this.presentationTarget = { kind: 'restoration', id: `civic-${civicSite.id}`, x: civicSite.x, y: civicSite.y, label: civicSite.label };
      return;
    }
    const opening = aimingAtResource ? null : nearbyOpeningTuftle(this.state);
    if (opening && !this.buildMode.placing && !this.buildMode.deleteMode) {
      const done = this.state.onboarding.completedMilestoneIds;
      this.hud.setContextActionOverride('Help Tuftle', done.includes('meet-tuftle')
        ? 'Hotbar Items: Berry first, then Snare'
        : done.includes('craft-snare')
          ? 'A nervous Tuftle waits by the road · E'
          : 'Too nervous for now · bring berries and a snare');
      this.presentationTarget = { kind: 'creature', id: opening.id, x: opening.x, y: opening.y, label: 'Help Tuftle' };
      return;
    }
    const clothing = !aimingAtResource && !this.buildMenu.isBuildMode ? this.nearbyEquipmentPickup() : null;
    if (clothing) {
      const label = `Pick up ${equipmentDefinition(clothing.item.definitionId).name}`;
      this.hud.setContextActionOverride(label, 'Equipment · E');
      this.presentationTarget = { kind: 'drop', id: clothing.id, x: clothing.x, y: clothing.y, label };
      return;
    }
    const nearby = this.findNearbyTargets();
    const target = nearby.node;
    const drop = target ? null : nearby.drop;
    const creature = nearby.creature;
    const facility = nearby.facility;
    const bed = nearby.bed;
    const planter = nearby.planter;
    const townHotspot = nearby.hotspot;
    const siteAction = townHotspot ? null : this.siteContextAction();
    // Named only when the press would open it: a fight or a locked target comes first.
    const container = townHotspot || siteAction || aimingAtResource || this.stickyTarget
      || this.buildMenu.isBuildMode || this.buildMode.placing || this.buildMode.deleteMode
      ? null : nearestUnopenedContainer(this.state);
    const openAction = container && !nearestRaiderInRange(this.state)
      && !nearestHuntableCreature(this.state, this.playerEngageRangePx()) ? containerPrompt(container, this.state.seed) : null;
    if (aimingAtResource) {
      this.hud.setContextActionOverride(null);
    } else {
      this.hud.setContextActionOverride(
        townHotspot ? townHotspotLabel(townHotspot.hotspot) : siteAction?.label ?? openAction?.label ?? null,
        townHotspot ? `${townHotspot.building.displayName} · E` : siteAction?.hint ?? openAction?.hint ?? '',
      );
    }
    this.presentationTarget = townHotspot
      ? {
          kind: 'town-hotspot', id: `${townHotspot.building.id}:${townHotspot.hotspot.id}`,
          x: townHotspot.x, y: townHotspot.y,
          label: townHotspotLabel(townHotspot.hotspot),
        }
      : target
      ? {
          kind: 'resource', id: target.id, x: target.x, y: target.y,
          label: target.kind === 'berry-bush' ? 'Berry bush' : target.kind[0]!.toUpperCase() + target.kind.slice(1),
          value: target.hp, maxValue: target.maxHp,
        }
      : drop
        ? { kind: 'drop', id: drop.id, x: drop.x, y: drop.y, label: `Pick up ${drop.amount} ${itemWord(drop.resource)}` }
        : creature
          ? this.creatureTargetPresentation(creature)
          : facility
            ? {
                kind: 'facility', id: facility.id,
                x: (facility.tileX + 0.5) * TILE_SIZE, y: (facility.tileY + 0.5) * TILE_SIZE,
                label: facility.definitionId === 'field-cache' ? 'Open storage' : `Use ${facility.definitionId}`,
              }
            : bed
              ? {
                  kind: 'garden', id: bed.id,
                  x: (bed.tileX + 1) * TILE_SIZE, y: (bed.tileY + 0.5) * TILE_SIZE,
                  label: (bed.garden?.readyFiber ?? 0) > 0 ? 'Harvest fiber' : 'Garden growing',
                }
              : planter
                ? {
                    kind: 'woodlot', id: planter.id,
                    x: (planter.tileX + 1) * TILE_SIZE, y: (planter.tileY + 1) * TILE_SIZE,
                    label: (planter.woodlot?.readyWood ?? 0) > 0 ? 'Harvest wood' : 'Saplings growing',
                  }
                : null;
    // The lock joins the cache key: its label and in-range state change as the
    // player walks, and a stale key would freeze the action button's wording.
    // The snare button appears at taming range, which is shorter than any
    // attack reach, so the lock's own in-range flag cannot stand in for it.
    // The tame candidate's whole chance joins the key: hp, food, stagger and
    // noticing all move it, and the Snare button has to show the live number.
    const hud = this.hudTargets(nearby);
    const { locked, tame } = hud;
    const tameKey = tame
      ? `${tame.id}:${tameChance(this.state, tame).chanceBps}:${isEating(this.state, tame)}:${Math.round(tame.x / 8)}:${Math.round(tame.y / 8)}`
      : '';
    const key = `${townHotspot?.hotspot.id ?? ''}|${openAction && container ? container.id : ''}|${hud.node?.id ?? ''}|${hud.node?.hp ?? ''}|${hud.drop?.id ?? ''}|${hud.creature?.id ?? ''}|${facility?.id ?? ''}`
      + `|${locked?.id ?? ''}|${locked?.inRange ?? ''}|${tameKey}|${this.state.inventory['taming-snare']}|${this.state.inventory['reinforced-snare']}|${this.state.inventory.berry}`;
    if (key === this.lastTargetKey) return;
    this.lastTargetKey = key;

    this.hud.refreshTargets(hud.node, hud.drop, hud.creature, locked, tame);
  }

  /**
   * Style the current loadout strikes with — read off the tool in hand rather
   * than off what is locked.
   *
   * It used to be inferred from the lock (raider meant ranged), which was wrong
   * in both directions the moment a bow could shoot wildlife: a stag lock drew
   * a fist-sized ring around a six-tile shot, and a raider lock drew a six-tile
   * ring for a player holding nothing but an axe. Resources are always swung
   * at, whatever is in hand.
   */
  private currentStrikeStyle(): StrikeStyle {
    return loadoutStrikeStyle(this.state, this.stickyTarget);
  }

  /** How far the current loadout can start a fight: bow range, or a swing. */
  private playerEngageRangePx(): number {
    return Math.max(strikeReachPx(this.state), this.currentStrikeStyle() === 'ranged' ? playerShotRangePx(this.state) : 0);
  }

  /** Resolve the lock, dropping it when its subject is gone or out of leash. */
  private resolveStickyTarget(): ResolvedCombatTarget | null {
    const resolved = resolveCombatTarget(this.state, this.stickyTarget, this.currentStrikeStyle());
    if (!resolved) this.stickyTarget = null;
    return resolved;
  }

  private gatherInput(): MoveIntent {
    return this.alignIntentToPresentation(this.gatherRawInput());
  }

  /** A d-pad tap outside Build: exactly one tile in that direction. */
  private queueStep(x: number, y: number): void {
    this.queuedStep = { x, y, expiresAt: performance.now() + QUEUED_STEP_TIMEOUT_MS };
  }

  /**
   * Drop a queued step once the tile it asked for is under way (or already
   * done — a short tile can start and finish inside one frame). A move that was
   * still running when the tap landed is not that tile, so the queue waits it
   * out. The deadline covers a step nothing ever accepted.
   */
  private retireQueuedStep(movingBefore: boolean, poseBefore: QueuedStepPose): void {
    if (!this.queuedStep) return;
    const accepted = !movingBefore
      && (this.gridMovement.moving
        || this.state.player.x !== poseBefore.x
        || this.state.player.y !== poseBefore.y);
    if (accepted || performance.now() >= this.queuedStep.expiresAt) this.queuedStep = null;
  }

  private queuedStepPose(): QueuedStepPose {
    return {
      x: this.state.player.x,
      y: this.state.player.y,
    };
  }

  private gatherRawInput(): MoveIntent {
    // Keyboard travel sprints while the Shift toggle is on.
    const sprint = this.keyboardSprint;
    // A queued tile outranks the stick and keys: the stick is at rest during a
    // tap anyway, and the queue clears the instant the tile starts.
    if (this.queuedStep) return { x: this.queuedStep.x, y: this.queuedStep.y, slow: false, sprint };
    const stick = this.joystick.getVector();
    if (stick.magnitude > 0.05) {
      // A light push walks; pushing the stick most of the way out sprints.
      const stickSprint = stick.magnitude >= STICK_SPRINT_MAGNITUDE;
      return { x: stick.x, y: stick.y, slow: false, sprint: stickSprint, continuous: true };
    }

    let x = 0;
    let y = 0;
    for (const set of [this.keys, this.altKeys]) {
      if (!set) continue;
      // In first person the left/right arrows turn the view instead.
      const turnsInstead = set === this.altKeys && firstPersonView.active;
      if (set.left.isDown && !turnsInstead) x -= 1;
      if (set.right.isDown && !turnsInstead) x += 1;
      if (set.up.isDown) y -= 1;
      if (set.down.isDown) y += 1;
    }
    x = Math.max(-1, Math.min(1, x));
    y = Math.max(-1, Math.min(1, y));
    return { x, y, slow: false, sprint, continuous: true };
  }

  private toggleKeyboardSprint(): void {
    this.keyboardSprint = !this.keyboardSprint;
    this.hud.showFeedback(this.keyboardSprint ? 'Sprint on (Shift)' : 'Sprint off (Shift)', true);
  }

  private alignIntentToPresentation(intent: MoveIntent): MoveIntent {
    if (firstPersonView.active) {
      // The stick is relative to where the player is looking, and the heading
      // keeps the character facing the view while strafing.
      return {
        ...screenToCameraWorldIntent(intent, firstPersonView.look.yawDegrees),
        heading: firstPersonView.look.heading(),
      };
    }
    // The published camera angle is what the player is looking through, so the
    // stick is rotated onto the ground plane by that same yaw.
    const yaw = cameraOrientationFromTenths(this.state.gameBalance.camera).yawDegrees;
    return screenToCameraWorldIntent(intent, yaw);
  }

  private playGatherHit(kind: ResourceNodeState['kind']): void {
    this.playerActionVisual = null;
    this.gatheringKind = kind;
    this.gatheringUntil = this.time.now + 280;
    this.soundEffects.resourceHit(kind);
  }

  private barrierAim() {
    const forward = firstPersonView.active ? this.aimForward() : this.bodyFacing();
    return { ...forward, minDot: Math.cos(CROSSHAIR_CONE_DEGREES * Math.PI / 180) };
  }

  private nearbyUndergroundAction() {
    return nearbyDungeonInteraction(this.state) ?? nearbyTempleInteraction(this.state, this.barrierAim());
  }

  private performUndergroundAction(): void {
    if (this.state.pendingRespawn) return;
    const areaBefore = this.state.currentArea.key;
    const action = nearbyDungeonInteraction(this.state);
    const inventoryBefore = action?.kind === 'treasure' ? { ...this.state.inventory } : null;
    const templeResult = action ? null : performTempleInteraction(this.state, this.barrierAim());
    if (templeResult?.sign) {
      this.heldBarrierId = null;
      // A second press on the open sign reads closer; otherwise reopen where the player left off.
      this.showTempleSign(templeResult.sign, this.templeSignCard?.openSign?.sign.id === templeResult.sign.sign.id);
      return;
    }
    const result = templeResult ?? performDungeonInteraction(this.state);
    const hit = templeResult?.barrierHit;
    if (hit) {
      this.playGatherHit(hit.material);
      this.heldBarrierId = hit.done ? null : hit.id;
    } else if (result.message !== 'Not ready yet') {
      this.heldBarrierId = null;
    }
    // A temple's treasure is found once, so its message waits for the player to dismiss it.
    const treasure = result.ok ? templeResult?.treasure : undefined;
    if (treasure) this.showStory(storySpeaker(treasure.name, treasure.place), result.message);
    else this.hud.showFeedback(result.message, result.ok, action?.kind === 'evidence' && result.ok ? 10_000 : undefined);
    if (result.ok) {
      if (inventoryBefore) {
        this.syncGroundDrops();
        this.reportResourceCollection(inventoryBefore);
      }
      this.simulationVisualsDirty = true;
      this.onCriticalChanged();
    }
    this.refreshHudNow();
    if (this.state.currentArea.key !== areaBefore) this.beginAreaTransition();
  }

  private showTempleSign(read: TempleSignRead, closer: boolean): void {
    const id = read.sign.id, count = read.sign.lines.length;
    const level = closer || templeSignReadLevel(id) === 0 ? readTempleSign(id, count) : templeSignReadLevel(id);
    this.templeSignCard?.show(read, level);
    this.simulationVisualsDirty = true;
  }

  private nearbyAdventure() {
    return import.meta.env.DEV && this.state.currentArea.key === FROSTMERE
      ? nearbyBell(this.state) : nearbySilverfallInteraction(this.state);
  }

  private performAdventureAction(): void {
    if (import.meta.env.DEV && this.state.currentArea.key === FROSTMERE && nearbyBell(this.state)) {
      this.state.currentArea.previewBridge = true;
      this.soundEffects.play('temple-shift');
      this.hud.showFeedback('Bridge lowered · Walk south to shore', true);
      this.refreshHudNow();
      return;
    }
    const result = performSilverfallInteraction(this.state);
    if (result.moved) {
      resetGridMovement(this.gridMovement);
      this.gridMovement.lastSafe = null;
      this.gridMovement.grounded = true;
    }
    this.hud.showFeedback(result.message, result.ok);
    if (result.ok) { this.simulationVisualsDirty = true; this.onCriticalChanged(); }
    this.refreshHudNow();
  }

  /**
   * A walking crossing into a neighbour the 3D renderer already built: no
   * travel cover. Area-bound menus close, the Phaser-side indexes rebuild at
   * once, and a name label stands in for the reveal.
   */
  private continueAcrossBorder(): void {
    resetGridMovement(this.gridMovement);
    this.buildMenu.close();
    this.buildingItemMenu.close();
    this.hud.closeFacility();
    this.onTransitionStarted();
    this.rebuildAreaWorld();
    this.hud.showFeedback(this.ruinsArrivalLine() ?? areaDisplayName(this.state), true, this.ruinsArrivalLine() ? 6000 : undefined);
    if (this.transitionSaveTimer !== null) clearTimeout(this.transitionSaveTimer);
    this.transitionSaveTimer = setTimeout(() => {
      this.transitionSaveTimer = null;
      if (this.sys.isActive()) this.onCriticalChanged();
    }, 260);
  }

  private beginAreaTransition(): void {
    if (this.transitioningArea) return;
    this.transitioningArea = true;
    this.transitionAreaKey = this.state.currentArea.key;
    this.intent = NO_MOVE;
    resetGridMovement(this.gridMovement);
    this.buildMenu.close();
    this.inventoryPanel.close();
    this.buildingItemMenu.close();
    this.hud.closeCraft();
    this.hud.closeFacility();
    this.showTravelOverlay(document.getElementById('app') ?? document.body);
    this.onTransitionStarted();
    const startedAt = performance.now();

    // Two animation frames are deliberate: the first commits the overlay and
    // the second reconciles the area after it has painted.
    this.transitionFrameA = requestAnimationFrame(() => {
      this.transitionFrameA = null;
      this.transitionFrameB = requestAnimationFrame(() => {
        this.transitionFrameB = null;
        if (!this.sys.isActive() || this.transitionAreaKey !== this.state.currentArea.key) return;
        this.rebuildAreaWorld();

        // Keep the cover through the destination's first rendered frame, then
        // fade it away and persist after the animation is safely on screen.
        const awaitPresentation = (): void => {
          this.transitionFrameB = null;
          if (!this.sys.isActive()) return;
          // The 3D renderer compiles the new area's shaders behind the cover.
          if (!this.areaPresented() && performance.now() - startedAt < AREA_PRESENTATION_TIMEOUT_MS) {
            this.transitionFrameB = requestAnimationFrame(awaitPresentation);
            return;
          }
          this.areaTransitionTimes.record(performance.now() - startedAt);
          const finishTransition = (): void => {
            this.transitionFinishTimer = null;
            this.transitioningArea = false;
            this.transitionAreaKey = null;
            const splash = this.areaSplash;
            if (splash) splash.style.opacity = '0';
            window.setTimeout(() => {
              splash?.remove();
              if (this.areaSplash === splash) this.areaSplash = null;
            }, 240);
            this.transitionSaveTimer = setTimeout(() => {
              this.transitionSaveTimer = null;
              if (this.sys.isActive()) this.onCriticalChanged();
            }, 260);
          };
          const remainingSplashMs = Math.max(0, AREA_TRANSITION_SPLASH_MS - (performance.now() - startedAt));
          if (remainingSplashMs > 0) {
            this.transitionFinishTimer = setTimeout(finishTransition, remainingSplashMs);
          } else {
            finishTransition();
          }
        };
        this.transitionFrameB = requestAnimationFrame(awaitPresentation);
      });
    });
  }

  private rebuildAreaWorld(): void {
    this.time.removeAllEvents();
    this.buildMode.clearForAreaSwap();
    this.gatheringUntil=0; this.playerActionVisual=null; this.gatherAssistance=null;
    this.stickyTarget=null; this.tapLock=null; this.lastTargetKey=null; this.activeChunkSignature=null;
    this.entityActivationDirty=true; this.hudDirty=true;
    this.buildResourceNodes(); this.syncWildCreatures(); this.syncGroundDrops(); this.syncBuildingQueryIndex();
    this.snapRenderPoseToState();
    this.navigator.refresh(true); this.hotbar.setSuppressed(false); this.refreshHudNow();
  }

  private showTravelOverlay(parent: HTMLElement): void {
    this.areaSplash?.remove();
    const overlay = document.createElement('div');
    overlay.setAttribute('role', 'status');
    overlay.setAttribute('aria-live', 'polite');
    Object.assign(overlay.style, {
      position: 'absolute', inset: '0', display: 'grid', placeItems: 'center',
      padding: '24px', background: 'rgba(5, 12, 9, 0.76)', backdropFilter: 'blur(2px)',
      color: '#fff3c4', pointerEvents: 'all', opacity: '1',
      transition: 'opacity 220ms ease', zIndex: '1000000',
    } satisfies Partial<CSSStyleDeclaration>);
    const card = document.createElement('div');
    Object.assign(card.style, {
      minWidth: 'min(280px, 78vw)', padding: '18px 22px', borderRadius: '14px',
      textAlign: 'center', background: 'rgba(8, 17, 13, 0.94)',
      border: '1px solid rgba(255,255,255,0.2)', boxShadow: '0 12px 36px rgba(0,0,0,0.42)',
      font: '700 19px system-ui, sans-serif', letterSpacing: '0.02em',
    } satisfies Partial<CSSStyleDeclaration>);
    const label = document.createElement('div');
    label.textContent = 'Travelling to';
    Object.assign(label.style, { fontSize: '11px', textTransform: 'uppercase', opacity: '0.68', letterSpacing: '0.12em' });
    const name = document.createElement('div');
    name.textContent = areaDisplayName(this.state);
    name.style.marginTop = '5px';
    const detail = document.createElement('div');
    detail.textContent = 'Preparing the nearby terrain…';
    Object.assign(detail.style, { marginTop: '8px', fontSize: '12px', fontWeight: '500', opacity: '0.72' });
    card.append(label, name, detail);
    overlay.appendChild(card);
    parent.appendChild(overlay);
    this.areaSplash = overlay;
  }

  private showAreaSplash(parent: HTMLElement): void {
    this.areaSplash?.remove();
    const splash = document.createElement('div');
    splash.dataset.areaSplash = '';
    splash.textContent = `Entering ${areaDisplayName(this.state)}`;
    splash.setAttribute('role', 'status');
    Object.assign(splash.style, {
      position: 'absolute', left: '50%', top: '18%', transform: 'translate(-50%, -12px)',
      padding: '12px 22px', borderRadius: '12px', background: 'rgba(8, 17, 13, 0.88)',
      border: '1px solid rgba(255,255,255,0.2)', boxShadow: '0 8px 28px rgba(0,0,0,0.38)',
      color: '#fff3c4', font: '700 19px system-ui, sans-serif', letterSpacing: '0.03em',
      opacity: '0', transition: 'opacity 220ms ease, transform 220ms ease', pointerEvents: 'none', zIndex: '1000000',
    } satisfies Partial<CSSStyleDeclaration>);
    parent.appendChild(splash);
    this.areaSplash = splash;
    requestAnimationFrame(() => {
      splash.style.opacity = '1'; splash.style.transform = 'translate(-50%, 0)';
    });
    window.setTimeout(() => {
      splash.style.opacity = '0'; splash.style.transform = 'translate(-50%, -8px)';
      window.setTimeout(() => { splash.remove(); if (this.areaSplash === splash) this.areaSplash = null; }, 240);
    }, 1350);
  }

  private onCraftShortcut = (): void => { if (!this.state.pendingRespawn && this.interiorSession.allowsWorldInteraction) this.inventoryPanel.toggleTab('craft'); };
  private onBuildShortcut = (): void => { if (!this.state.pendingRespawn && this.interiorSession.allowsWorldInteraction) this.inventoryPanel.toggleTab('build'); };
  private panelKeys: [Phaser.Input.Keyboard.Key, () => void][] = [];
  private readonly clearProcessedKeys = (): void => {
    // `queue` is internal to Phaser's KeyboardManager (cleared by its postUpdate).
    const keyboard = this.input.manager.keyboard as unknown as { queue: KeyboardEvent[] } | null;
    if (keyboard) keyboard.queue = [];
  };
  private openMenuShortcut(tab: MenuTabId): void {
    if (!this.state.pendingRespawn && this.interiorSession.allowsWorldInteraction) this.inventoryPanel.toggleTab(tab);
  }
  private readonly onJournalShortcut = (): void => this.openMenuShortcut('quests');
  /** G closes an open temple sign first; otherwise it collects the reward on the quest banner, so a captured mouse never needs to click it. */
  private readonly onClaimRewardShortcut = (): void => {
    if (this.state.pendingRespawn || this.templeSignCard?.close()) return;
    this.hud.claimShownQuestReward();
  };
  /** X draws the next wand, then puts it away. */
  private readonly onWandShortcut = (): void => {
    if (!this.state.pendingRespawn && !this.interiorSession.ownsOverlayInput && this.interiorSession.allowsWorldInteraction) this.hotbar.cycleWand();
  };
  private readonly onMagicShortcut = (): void => this.openMenuShortcut('magic');
  private readonly onCompanionsShortcut = (): void => this.openMenuShortcut('creatures');
  private onMapShortcut = (): void => {
    if (!this.state.pendingRespawn && !this.openingPanel.isOpen && this.interiorSession.allowsWorldInteraction) this.navigator.toggleWorldMap();
  };
  /** F throws a snare: the one on the hotbar if any, else the first one carried. */
  private onSnareShortcut = (): void => {
    if (this.state.pendingRespawn || !this.interiorSession.allowsWorldInteraction || this.interiorSession.ownsOverlayInput) return;
    const snares = ['taming-snare', 'reinforced-snare'] as const satisfies readonly ResourceId[];
    const carried = snares.filter(snare => (this.state.inventory[snare] ?? 0) > 0);
    const pick = carried.find(snare => this.hotbar.isItemAssigned(snare)) ?? carried[0];
    if (pick) this.performHotbarItem(pick);
    else this.hud.showFeedback('No snare carried · craft one in Make', false);
  };
  private onInventoryShortcut = (): void => { if (!this.state.pendingRespawn && this.interiorSession.allowsWorldInteraction) this.inventoryPanel.toggle(); };
  /** V swaps first and third person; it is presentation only, so it works anywhere. */
  private onCameraViewShortcut = (): void => { firstPersonView.toggleThirdPerson(); };
  /**
   * Tab turns the hotbar page: Tools, Magic, Items. Bound without capture so Tab
   * still walks focus through menus, dialogs and text fields; it acts (and
   * only then eats the browser's focus move) when focus is outside those.
   */
  private onHotbarPageShortcut = (_key: Phaser.Input.Keyboard.Key, event?: KeyboardEvent): void => {
    if (this.state.pendingRespawn || this.interiorSession.ownsOverlayInput || !this.interiorSession.allowsWorldInteraction) return;
    const focused = document.activeElement;
    if (isTypingTarget(focused) || focused?.closest('[aria-modal="true"], dialog')) return;
    event?.preventDefault();
    this.hotbar.togglePage();
  };
  private onConfirmShortcut = (): void => {
    if (!this.state.pendingRespawn && this.interiorSession.allowsWorldInteraction && this.buildMode.placing) this.buildMode.confirm(!firstPersonView.active);
  };
  private onRotateShortcut = (): void => {
    if (!this.state.pendingRespawn && this.interiorSession.allowsWorldInteraction && this.buildMode.placing) {
      this.buildMode.toggleRotation();
    }
  };
  private onUndoShortcut = (): void => {
    if (!this.state.pendingRespawn && this.interiorSession.allowsWorldInteraction && this.buildMode.placing) this.buildMode.undoLastPlacement();
  };
  private onBuildCancelShortcut = (): void => {
    if (this.buildMenu.isBuildMode && !this.interiorSession.ownsOverlayInput) this.buildMenu.close();
  };
  private onCancelShortcut = (): void => {
    if (this.openingPanel.isOpen) { this.openingPanel.close(); return; }
    if (this.state.pendingRespawn) return;
    if (this.interiorSession.isActive) {
      if (this.interiorSession.mode.kind === 'dialogue') {
        this.closeNpcDialogue();
        return;
      }
      if (this.interiorSession.mode.kind === 'service') {
        this.npcServiceOverlay.close();
        return;
      }
      return;
    }
    this.buildMenu.close();
    this.hud.closeCraft();
    this.hud.closeFacility();
    this.inventoryPanel.close();
  };

  private teardown(): void {
    this.templeObjective?.destroy();
    this.tutorialPrompt?.destroy();
    this.templeSignCard?.destroy();
    this.templeSignCard = null;
    this.adventureObjective?.destroy();
    this.adventureObjective = null;
    this.templeObjective = null;
    this.firstPersonHud?.destroy();
    this.firstPersonHud = null;
    this.compassStrip?.destroy();
    this.compassStrip = null;
    this.questChallengePanel?.destroy();
    this.questChallengePanel = null;
    this.searchRing?.destroy();
    this.searchRing = null;
    firstPersonView.active = false;
    this.openingPanel.destroy();
    this.shelterGuide.destroy();
    this.paddockGuide.destroy();
    this.supplyRunGuide.destroy();
    this.supplyRunBoard.destroy();
    this.gardenGuide.destroy();
    this.restorationGuide.destroy();
    this.interiorAudio.dispose();
    this.soundEffects.dispose();
    this.interiorSession.recoverToWorld();
    this.townVisitKey = null;
    if (this.transitionFrameA !== null) cancelAnimationFrame(this.transitionFrameA);
    if (this.transitionFrameB !== null) cancelAnimationFrame(this.transitionFrameB);
    if (this.transitionFinishTimer !== null) clearTimeout(this.transitionFinishTimer);
    if (this.transitionSaveTimer !== null) clearTimeout(this.transitionSaveTimer);
    this.transitionFrameA = null;
    this.transitionFrameB = null;
    this.transitionFinishTimer = null;
    this.transitionSaveTimer = null;
    this.transitioningArea = false;
    this.transitionAreaKey = null;
    this.areaSplash?.remove();
    this.areaSplash = null;
    this.actionKey?.off('down', this.onActionShortcut);
    for (const [key, handler] of this.panelKeys) key.off('down', handler);
    this.panelKeys = [];
    this.input.manager?.events.off(Phaser.Input.Events.MANAGER_PROCESS, this.clearProcessedKeys);
    this.removeHudFocusGuard?.(); this.removeHudFocusGuard = null;
    this.flightControls?.destroy(); this.flightControls = null;
    this.jumpKey?.off('down', this.onJumpShortcut);
    this.craftKey?.off('down', this.onCraftShortcut);
    this.buildKey?.off('down', this.onBuildShortcut);
    this.inventoryKey?.off('down', this.onInventoryShortcut);
    this.cameraViewKey?.off('down', this.onCameraViewShortcut);
    this.hotbarPageKey?.off('down', this.onHotbarPageShortcut);
    this.cancelKey?.off('down', this.onCancelShortcut);
    this.confirmKey?.off('down', this.onConfirmShortcut);
    this.rotateKey?.off('down', this.onRotateShortcut);
    this.buildCancelKey?.off('down', this.onBuildCancelShortcut);
    this.undoKey?.off('down', this.onUndoShortcut);
    this.bareHandsKey?.off('down', this.onBareHandsShortcut);
    // A restart triggered from a DOM button (Admin's Reset Game) can reach
    // shutdown after the camera manager is already down; the throw used to abort
    // teardown here and leave the old HUD/panels in the page beside the new ones.
    this.cameras?.main?.stopFollow();
    this.runeKeys.forEach((key, index) => key.off('down', this.runeShortcutHandlers[index]!));
    this.hotbarKeys.forEach((key, slot) => key.off('down', this.hotbarShortcutHandlers[slot]!));
    this.joystick.destroy();
    this.hud.destroy();
    this.buildMenu.destroy();
    this.buildMode.destroy();
    this.buildingItemMenu.destroy();
    this.hotbar.destroy();
    this.inventoryPanel.destroy();
    this.blueprintsPanel.destroy();
    this.navigator.destroy();
    this.respawnPanel.destroy();
    this.fishingPanel.destroy();
    this.npcServiceOverlay.destroy();
    this.npcDialogue.destroy();
    this.ruinsDialogue.destroy();
    this.npcBark.destroy();
    this.adminPanel.destroy();
    this.resourceNodesById.clear();
    this.dropsById.clear();
    this.creaturesById.clear();
    this.buildingsById.clear();
    this.resourceChunks.clear();
    this.dropChunks.clear();
    this.creatureChunks.clear();
    this.buildingChunks.clear();
    this.activeResourceIds.clear();
    this.activeDropIds.clear();
    this.activeCreatureIds.clear();
  }
}
