import type { GameState } from '../simulation/state';
import { PROTECTION_CHAPTERS } from './elarisProtections';
import type { OpeningMilestoneId } from './onboarding';
import type { QuestCategory } from './quests';
import { RESIDENT_CHAPTERS } from './residentRestoration';
import { SUPPLY_RUN_QUEST_ID } from './supplyRuns';

/**
 * Which Journal tab each quest lives on, and which line it belongs to there.
 * `quests` is the story alone; Shelter, Supply Run and Garden are questlines
 * that open with one starter quest; `goals` holds everything optional.
 */
export type JournalTab = 'quests' | 'shelter' | 'supply-run' | 'garden' | 'goals';
export type HomesteadTab = 'shelter' | 'supply-run' | 'garden';
export const JOURNAL_TABS: readonly JournalTab[] = ['quests', 'shelter', 'supply-run', 'garden', 'goals'];

export interface JournalPlace { tab: JournalTab; line: string }

export interface HomesteadStarter {
  questId: string;
  title: string;
  /** The opening step that finishes the starter and opens the rest of the tab. */
  milestone: OpeningMilestoneId;
  /** The last opening step the tab's walkthrough helps with; it folds away afterwards. */
  guideUntil: OpeningMilestoneId;
  objective: string;
  /** The opening step before this one; until it is done the card says to finish it first. */
  after: OpeningMilestoneId;
  coins: number;
}

export const HOMESTEAD_STARTERS: Readonly<Record<HomesteadTab, HomesteadStarter>> = {
  shelter: {
    questId: 'starter-shelter', title: 'A home together', milestone: 'build-shelter', guideUntil: 'weather-fog', after: 'gather-together', coins: 5,
    objective: 'Build an enclosed eight-tile room with a door, an Air Purifier and a Storage Box. The guide below has a layout you can use.',
  },
  'supply-run': {
    questId: 'starter-supply-run', title: 'The lost supply cart', milestone: 'recover-supplies', guideUntil: 'collect-discovery', after: 'return-to-follow', coins: 5,
    objective: 'Follow Elaris’s west road to the lost supply cart and recover its cargo. The guide below has directions.',
  },
  garden: {
    questId: 'starter-garden', title: 'Our first garden harvest', milestone: 'harvest-garden', guideUntil: 'harvest-garden', after: 'collect-discovery', coins: 5,
    objective: 'Register the Garden Bed blueprint from the supply cart, build the bed in Elaris, then collect its first fiber.',
  },
};

export const isHomesteadTab = (tab: JournalTab): tab is HomesteadTab => tab in HOMESTEAD_STARTERS;

type Opening = Pick<GameState, 'onboarding'>;

/** Characters from before the opening chapter never had the starters, so their tabs are open. */
export function homesteadTabOpen(state: Opening, tab: HomesteadTab): boolean {
  return state.onboarding.status === 'legacy' || state.onboarding.completedMilestoneIds.includes(HOMESTEAD_STARTERS[tab].milestone);
}

const SHELTER_HOME = new Set(['starter-shelter', 'lay-floor-tiles', 'build-nook', 'build-air-purifier', 'build-shelter-workbench',
  'shelter-from-wilds', 'set-up-shop', 'thatch-nook', 'wooden-cabin', 'wooden-great-hall', 'timber-homestead', 'home-comforts']);
const SHELTER_YARDS = new Set(['create-work-yard', 'working-yard', 'master-builder']);
const SHELTER_DEFENCES = new Set(['prepare-night-raid', 'defensible-yard']);
const SHELTER_STORAGE = new Set(['organized-supplies', 'storage-network']);
const GARDEN_BEDS = new Set(['starter-garden', 'first-harvest', 'community-garden', 'self-sufficient']);
const GARDEN_WOODLOTS = new Set(['first-woodlot', 'sustainable-timber']);
const SUPPLY_MARKET = new Set(['market-regular', 'trading-company']);
const SUPPLY_CARTS = new Set([SUPPLY_RUN_QUEST_ID, 'cart-finder', 'cart-runner', 'road-keeper']);
const SUPPLY_ROADS = new Set(['starter-supply-run', 'leaving-elaris', 'pathfinder', 'cartographer']);
/** Early lessons once filed under the main journey. None of them moves the story. */
const FIRST_LESSONS = new Set(['gather-fiber', 'craft-wooden-sickle', 'craft-pick-gather-stone', 'craft-workbench', 'basic-stockpile']);
const HELPER_LESSONS = new Set(['place-worker-infrastructure', 'tame-tuftle', 'put-tuftle-to-work', 'workers-yard']);
const WARD_STORY = new Set(['missing-farm-shipments', 'blights-trail', 'news-for-elaris']);

const CHAPTER_LINES: readonly (readonly [prefix: string, line: string])[] = [
  ...RESIDENT_CHAPTERS.map(chapter => [`${chapter.id}-restoration-`, `${chapter.name}: ${chapter.title}`] as const),
  ...PROTECTION_CHAPTERS.map(chapter => [`protection-${chapter.id}-`, chapter.title] as const),
  ['ruins-arrival-', 'The ruins of Elaris'],
  ['keeper-', 'Selene: Letters on the Pane'],
  ['lyra-temple-', 'Lyra and the temples'],
  ['mara-', 'Mara: A Fire for Elaris'],
  ['opening-', 'First steps'],
  ['tutorial-', 'First steps'],
];

const GOAL_LINES: Partial<Record<QuestCategory, string>> = {
  unlocks: 'Blueprints & recipes', crafting: 'Crafting', creatures: 'Creatures & bonds',
  facilities: 'Workshop', economy: 'Mara’s upgrades', exploration: 'Character',
};

function placeOf(id: string, category: QuestCategory): JournalPlace {
  if (SHELTER_HOME.has(id)) return { tab: 'shelter', line: 'Home' };
  if (SHELTER_YARDS.has(id) || id.startsWith('area-')) return { tab: 'shelter', line: 'Bigger builds' };
  if (SHELTER_DEFENCES.has(id)) return { tab: 'shelter', line: 'Defences' };
  if (SHELTER_STORAGE.has(id)) return { tab: 'shelter', line: 'Storage' };
  if (id.startsWith('rating-')) return { tab: 'shelter', line: 'Homestead rating' };
  if (category === 'building') return { tab: 'shelter', line: 'Building materials' };
  if (GARDEN_BEDS.has(id)) return { tab: 'garden', line: 'Garden beds' };
  if (GARDEN_WOODLOTS.has(id)) return { tab: 'garden', line: 'Woodlots' };
  if (SUPPLY_CARTS.has(id)) return { tab: 'supply-run', line: 'Lost carts' };
  if (SUPPLY_ROADS.has(id)) return { tab: 'supply-run', line: 'On the road' };
  if (SUPPLY_MARKET.has(id) || id.endsWith('-merchant')) return { tab: 'supply-run', line: 'Tavi’s market' };
  if (id.startsWith('farm-order-') || id === 'trusted-stockkeeper') return { tab: 'supply-run', line: 'Orin’s farm orders' };
  if (FIRST_LESSONS.has(id)) return { tab: 'goals', line: 'Tools & materials' };
  if (HELPER_LESSONS.has(id)) return { tab: 'goals', line: 'Helpers at home' };
  if (category !== 'main') return { tab: 'goals', line: GOAL_LINES[category] ?? 'Goals' };
  if (WARD_STORY.has(id)) return { tab: 'quests', line: 'The failing Ward' };
  const chapter = CHAPTER_LINES.find(([prefix]) => id.startsWith(prefix));
  // Evidence quests take their ids from each dungeon; every other story id has a prefix.
  return { tab: 'quests', line: chapter?.[1] ?? 'The Hollow' };
}

const places = new Map<string, JournalPlace>();
/** Fixed per quest, so it is worked out once. */
export function journalPlace(quest: { id: string; category: QuestCategory }): JournalPlace {
  let place = places.get(quest.id);
  if (!place) places.set(quest.id, place = placeOf(quest.id, quest.category));
  return place;
}
