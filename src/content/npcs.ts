export type NpcId =
  | 'mara-smith'
  | 'orin-stockkeeper'
  | 'tavi-trader'
  | 'elowen-caretaker'
  | 'garrick-armourer'
  | 'lyra-apprentice'
  | 'selene-arcanist'
  | 'bram-innkeeper'
  | 'kael-arena-master'
  // District residents (shared-elaris-plan.md): they arrive when their building is complete.
  | 'dorran-forgemaster'
  | 'hesta-drillmaster'
  | 'brannoc-armourer'
  | 'sefa-quartermaster'
  | 'maelis-infirmarian'
  | 'ondine-contemplative'
  | 'ithren-alchemist'
  | 'vaela-lector'
  | 'corvin-champion'
  | 'isolde-fencer'
  | 'wren-guildmistress'
  | 'pell-cartographer'
  | 'juno-outfitter'
  | 'marek-caravan-master'
  | 'hollis-drover'
  | 'tamsin-trapper';
export type NpcService =
  | 'weaponsmith'
  | 'farm'
  | 'market'
  | 'church'
  | 'armoury'
  | 'magic-shop'
  | 'tavern'
  | 'arena';

export type NpcDialogueId =
  | 'mara-forge' | 'orin-stockhouse' | 'tavi-market' | 'elowen-sanctuary'
  | 'garrick-armoury' | 'lyra-magic-shop' | 'selene-arcanum' | 'bram-tavern' | 'kael-arena'
  | 'dorran-forgeworks' | 'hesta-proving-hall' | 'brannoc-armour-hall' | 'sefa-quartermaster'
  | 'maelis-infirmary' | 'ondine-cloister' | 'ithren-apothecary' | 'vaela-lyceum' | 'corvin-training-yard' | 'isolde-fencing-hall' | 'wren-guild-hall' | 'pell-map-room' | 'juno-outfitters' | 'marek-caravanserai' | 'hollis-stockyards' | 'tamsin-feed-barn';
export type NpcIdleBehavior =
  | 'hammering' | 'checking-ledger' | 'arranging-stock' | 'quiet-reflection'
  | 'armour-drill' | 'arcane-study' | 'serving-patrons' | 'coaching';

export interface NpcAppearance {
  portraitInitials: string;
  primaryColor: string;
  accentColor: string;
  description: string;
}

export interface NpcBarkSet {
  arrival: readonly string[];
  nearby: readonly string[];
  afterService: readonly string[];
}

/** Immutable identities; health, hostility, and permanent deaths live in the saved world. */
export interface NpcDefinition {
  id: NpcId;
  name: string;
  title: string;
  service: NpcService;
  serviceLabel: string;
  summary: string;
  greeting: string;
  servicePreview: string;
  availability: string;
  appearance: NpcAppearance;
  interactionRadiusTiles: number;
  idleBehavior: NpcIdleBehavior;
  dialogueId: NpcDialogueId;
  barks: NpcBarkSet;
}

export const NPC_DEFINITIONS: readonly NpcDefinition[] = [
  {
    id: 'mara-smith',
    name: 'Mara',
    title: 'The Smith',
    service: 'weaponsmith',
    serviceLabel: 'Weaponsmith services',
    summary: 'Repairs, buys and sells wooden and stone tools. Iron work and upgrades belong to Cinderpost.',
    greeting: 'Wooden and stone tools, bought, sold and mended. Iron work is Dorran’s, over in Cinderpost.',
    servicePreview: 'Mara sells wooden and stone tools, repairs them, and buys yours back.',
    availability: 'Open now — fixed coin prices; nothing fails randomly.',
    appearance: { portraitInitials: 'M', primaryColor: '#8f3d32', accentColor: '#ffb24d', description: 'A broad-shouldered smith in a soot-red apron, carrying a square-faced hammer.' },
    interactionRadiusTiles: 2,
    idleBehavior: 'hammering',
    dialogueId: 'mara-forge',
    barks: { arrival: ['Wooden and stone tools on the rack. Iron work is Dorran’s, in Cinderpost.'], nearby: ['Set it on the anvil and I’ll tell you what’s wrong with it.'], afterService: ['Bring it back when it breaks. I mend tools for coin.'] },
  },
  {
    id: 'orin-stockkeeper',
    name: 'Orin',
    title: 'The Stockkeeper',
    service: 'farm',
    serviceLabel: 'Farm services',
    summary: 'Sells snares and trained copies of species you have tamed, and sends creatures out to gather.',
    greeting: 'Snares, trained animals, and expeditions for the creatures you already have.',
    servicePreview: 'Orin arranges trained copies of species you have already tamed.',
    availability: 'Open now — tame a species once before ordering a trained copy.',
    appearance: { portraitInitials: 'O', primaryColor: '#77603b', accentColor: '#d8c36d', description: 'A patient stockkeeper in a weathered vest, with a ledger always close at hand.' },
    interactionRadiusTiles: 2,
    idleBehavior: 'checking-ledger',
    dialogueId: 'orin-stockhouse',
    barks: { arrival: ['Tamed a new species? I can order you a trained copy.'], nearby: ['Idle creatures can go out on expeditions. Ask me.'], afterService: ['Expeditions keep gathering while you’re away.'] },
  },
  {
    id: 'tavi-trader',
    name: 'Tavi',
    title: 'The Trader',
    service: 'market',
    serviceLabel: 'Market services',
    summary: 'Buys resources, salvage and fish; sells rods, snares, masks and basic materials.',
    greeting: 'I buy what you gather and sell what you need to keep gathering.',
    servicePreview: 'Tavi buys at fixed prices and sells wood, stone, fiber and iron ore at twice what she pays.',
    availability: 'Open now — sell one item or an entire resource stack.',
    appearance: { portraitInitials: 'T', primaryColor: '#315f68', accentColor: '#f0c85b', description: 'A quick-eyed trader with rolled sleeves and a bright tally cord around one wrist.' },
    interactionRadiusTiles: 2,
    idleBehavior: 'arranging-stock',
    dialogueId: 'tavi-market',
    barks: { arrival: ['Selling? I buy resources, salvage and fish.'], nearby: ['Cloth masks are on the left, for the Whiteout.'], afterService: ['Need it back? I sell wood, stone, fiber and ore at twice what I pay.'] },
  },
  {
    id: 'elowen-caretaker',
    name: 'Elowen',
    title: 'The Caretaker',
    service: 'church',
    serviceLabel: 'Church training',
    summary: 'Sells stamina potions and the Safeguard Charm. Her deeper teaching waits in Stillwater.',
    greeting: 'Stamina potions and the Safeguard Charm. And a quiet place to sit, free.',
    servicePreview: 'Elowen sells Minor Stamina Potions and the Safeguard Charm.',
    availability: 'Open now — fixed coin prices.',
    appearance: { portraitInitials: 'E', primaryColor: '#6e7f9e', accentColor: '#f5dfa0', description: 'A silver-haired caretaker in layered blue robes, carrying a small lantern.' },
    interactionRadiusTiles: 2,
    idleBehavior: 'quiet-reflection',
    dialogueId: 'elowen-sanctuary',
    barks: { arrival: ['Stamina potions and the Safeguard Charm, on the shelf.'], nearby: ['Sit down if you need to. The bench is free.'], afterService: ['Come back when you’re low on potions.'] },
  },
  {
    id: 'garrick-armourer',
    name: 'Garrick',
    title: 'The Armourer',
    service: 'armoury',
    serviceLabel: 'Armoury training',
    summary: 'Sells basic armour and health potions. Packs and finer armour wait in Ironwatch.',
    greeting: 'Basic armour and health potions. Better gear is up at Ironwatch.',
    servicePreview: 'Garrick sells the common armour pieces and Minor Health Potions.',
    availability: 'Open now — fixed coin prices.',
    appearance: { portraitInitials: 'G', primaryColor: '#59696a', accentColor: '#dce5e3', description: 'A compact armourer in a fitted leather coat, measuring every movement.' },
    interactionRadiusTiles: 2,
    idleBehavior: 'armour-drill',
    dialogueId: 'garrick-armoury',
    barks: { arrival: ['Basic armour and health potions. Have a look.'], nearby: ['Finer armour and packs are up at Ironwatch, with Brannoc and Sefa.'], afterService: ['Keep a health potion on your hotbar.'] },
  },
  {
    id: 'lyra-apprentice', name: 'Lyra', title: 'The Arcane Apprentice',
    service: 'magic-shop', serviceLabel: 'Magic Shop training and wares',
    summary: 'Keeps Elaris’s magic shop and sells mana potions. Selene teaches at the Sylvaren Arcanum.',
    greeting: 'Mana potions on the shelf, and the Magic Staff in the case if you’re saving up.',
    servicePreview: 'Lyra sells Minor Mana Potions. Selene sells the staff and teaches Magic at the Sylvaren Arcanum to the east.',
    availability: 'Open from your first visit.',
    appearance: { portraitInitials: 'L', primaryColor: '#536786', accentColor: '#b8a0ed', description: 'A young shopkeeper in blue robes, with ink-stained cuffs and a silver crystal brooch.' },
    interactionRadiusTiles: 2, idleBehavior: 'arcane-study', dialogueId: 'lyra-magic-shop',
    barks: { arrival: ['Mana potions on the shelf. The staff’s in the case.'], nearby: ['Selene sends her notes from Sylvaren.',
      'Put Chain and Storm in one Bolt. Together they do more than either does alone.',
      'Selene wrote that a Flame Nova with Frost and Linger freezes harder than it should.'], afterService: ['Practise that one before you need it.'] },
  },
  {
    id: 'selene-arcanist',
    name: 'Selene',
    title: 'The Arcanist',
    service: 'magic-shop',
    serviceLabel: 'Magic Shop training and wares',
    summary: 'Develops Magic through guided study and sells enchanted staves.',
    greeting: 'Enchanted staves and arcane study. Step into the rune circle to begin.',
    servicePreview: 'Selene sells the shop-exclusive Magic Staff and Arcane Study.',
    availability: 'Open now — each lesson grants one skill point immediately.',
    appearance: { portraitInitials: 'S', primaryColor: '#684c87', accentColor: '#77e5f0', description: 'An arcanist in ink-dark robes, surrounded by the faint glow of suspended runes.' },
    interactionRadiusTiles: 2,
    idleBehavior: 'arcane-study',
    dialogueId: 'selene-arcanum',
    barks: { arrival: ['Step into the rune circle when you want a lesson.'], nearby: ['Aim first, then cast.'], afterService: ['That’s one skill point, yours now.'] },
  },
  {
    id: 'bram-innkeeper',
    name: 'Bram',
    title: 'The Innkeeper',
    service: 'tavern',
    serviceLabel: 'Tavern training',
    summary: 'Posts commissions and sells rumours that point at what the region still hides.',
    greeting: 'Commissions on the board and rumours for sale. First cup’s on the house.',
    servicePreview: 'Bram keeps the commission board, buys fish, and sells rumours.',
    availability: 'Open now — commissions turn over each time the field sites refill.',
    appearance: { portraitInitials: 'B', primaryColor: '#74462e', accentColor: '#ffbc68', description: 'A warm-faced innkeeper with a flour-dusted apron and an inexhaustible smile.' },
    interactionRadiusTiles: 2,
    idleBehavior: 'serving-patrons',
    dialogueId: 'bram-tavern',
    barks: { arrival: ['Commissions are on the board. First cup’s free.'], nearby: ['I buy fish, if you’ve been out with a rod.'], afterService: ['The board turns over each time the field sites refill.'] },
  },
  {
    id: 'kael-arena-master',
    name: 'Kael',
    title: 'The Arena Master',
    service: 'arena',
    serviceLabel: 'Arena training',
    summary: 'Runs trials, drills you with your companion, and helps you unlearn a point to spend again.',
    greeting: 'Trials, companion drills, and skill-point resets.',
    servicePreview: 'Kael offers trials against the Hollow, companion drills, and unlearning.',
    availability: 'Open now — the first trial won each day pays an Elarium.',
    appearance: { portraitInitials: 'K', primaryColor: '#8b3d32', accentColor: '#ffd181', description: 'A scarred arena master in a red sash, forever counting someone’s footwork.' },
    interactionRadiusTiles: 2,
    idleBehavior: 'coaching',
    dialogueId: 'kael-arena',
    barks: { arrival: ['The first trial you win each day pays an Elarium.'], nearby: ['Again. Cleaner this time.',
      'I saw a fighter drop a Meteor with Stun and Earth in it. Nobody got up for a while.',
      'Fork and Rapid in the same Bolt. Try it on a practice dummy before you try it on me.'], afterService: ['Same time tomorrow.'] },
  },
  // Cinderpost, the forge district.
  {
    id: 'dorran-forgemaster', name: 'Dorran', title: 'The Forgemaster',
    service: 'weaponsmith', serviceLabel: 'Forgeworks services',
    summary: 'Sells iron tools, repairs every tool, and works Power, Speed and Durability ranks.',
    greeting: 'Mara taught half the smiths in the west. I taught the other half to listen to her.',
    servicePreview: 'Dorran sells iron tools, repairs anything with an edge, and upgrades it.',
    availability: 'Open now — fixed coin prices; nothing fails randomly.',
    appearance: { portraitInitials: 'D', primaryColor: '#5b3a2e', accentColor: '#f09a4a', description: 'A grey-bearded forgemaster in a scorched leather apron, sleeves rolled past the burns.' },
    interactionRadiusTiles: 2, idleBehavior: 'hammering', dialogueId: 'dorran-forgeworks',
    barks: { arrival: ['Iron tools, repairs, and Power, Speed and Durability ranks.'], nearby: ['Don’t touch anything that’s glowing.'], afterService: ['Bring it back for the next rank when you have the coin.'] },
  },
  {
    id: 'hesta-drillmaster', name: 'Hesta', title: 'The Drillmaster',
    service: 'armoury', serviceLabel: 'Proving Hall training',
    summary: 'Trains Melee Damage through hammer drills.',
    greeting: 'Hammer drills for Melee Damage. Flat fee per lesson.',
    servicePreview: 'Hesta offers Melee Damage skill points for a fixed coin fee.',
    availability: 'Open now — each lesson grants one skill point immediately.',
    appearance: { portraitInitials: 'H', primaryColor: '#7a4b3a', accentColor: '#e8c07a', description: 'A broad drillmaster with a braided queue and a pair of weighted dice on a cord.' },
    interactionRadiusTiles: 2, idleBehavior: 'armour-drill', dialogueId: 'hesta-proving-hall',
    barks: { arrival: ['Feet apart. Breathe out on the strike.'], nearby: ['One lesson, one Melee Damage point. Flat fee.'], afterService: ['That point’s yours. Go hit a raider and feel the difference.'] },
  },
  // Ironwatch, the armoury district.
  {
    id: 'brannoc-armourer', name: 'Brannoc', title: 'The Master Armourer',
    service: 'armoury', serviceLabel: 'Armour Hall services',
    summary: 'Sells finer armour, reinforces worn pieces, and sells greater health potions.',
    greeting: 'Garrick sends the ones who survive his drills. I make sure they survive the next ones.',
    servicePreview: 'Brannoc sells uncommon armour, reinforces what you wear, and sells Greater Health Potions.',
    availability: 'Open now — fixed coin prices.',
    appearance: { portraitInitials: 'B', primaryColor: '#46555a', accentColor: '#c9d6d4', description: 'A tall armourer in riveted plate, measuring tape looped over one pauldron.' },
    interactionRadiusTiles: 2, idleBehavior: 'armour-drill', dialogueId: 'brannoc-armour-hall',
    barks: { arrival: ['Worn armour? I reinforce it. Bring it in.'], nearby: ['Greater Health Potions are behind the counter.'], afterService: ['Bring it back for another reinforcement when you have the coin.'] },
  },
  {
    id: 'sefa-quartermaster', name: 'Sefa', title: 'The Quartermaster',
    service: 'armoury', serviceLabel: 'Quartermaster stores',
    summary: 'Fits Reinforced Packs and trains Health and Weight with loaded marches.',
    greeting: 'Everything a march needs, counted twice. Sign here, then carry it.',
    servicePreview: 'Sefa fits Reinforced Pack ranks and offers Health and Weight skill points.',
    availability: 'Open now — fixed coin prices.',
    appearance: { portraitInitials: 'S', primaryColor: '#5d6b3f', accentColor: '#e2d39a', description: 'A brisk quartermaster in a field coat, a ledger and a stub of chalk always in hand.' },
    interactionRadiusTiles: 2, idleBehavior: 'checking-ledger', dialogueId: 'sefa-quartermaster',
    barks: { arrival: ['Reinforced Packs fitted here. Health and Weight drills too.'], nearby: ['Each pack rank lets you carry more.'], afterService: ['Signed and counted. Off you go.'] },
  },
  // Districts SP6 (shared-elaris-plan.md, Phase 6). Names are placeholders.
  {
    id: 'maelis-infirmarian', name: 'Maelis', title: 'The Infirmarian',
    service: 'church', serviceLabel: 'Infirmary services',
    summary: 'Sells Greater Stamina Potions and the Beacon Blessing that keeps a death cache waiting twice as long.',
    greeting: 'Greater Stamina Potions and the Beacon Blessing. Sit down first.',
    servicePreview: 'Maelis sells Greater Stamina Potions and Beacon Blessings.',
    availability: 'Open now — fixed coin prices.',
    appearance: { portraitInitials: 'M', primaryColor: '#5f7a8c', accentColor: '#e9e2c4', description: 'A soft-spoken infirmarian in grey linen, a sprig of bitterleaf pinned at the collar.' },
    interactionRadiusTiles: 2, idleBehavior: 'quiet-reflection', dialogueId: 'maelis-infirmary',
    barks: { arrival: ['Mind the cots. Someone is sleeping.'], nearby: ['A Beacon Blessing keeps your death cache waiting twice as long.'], afterService: ['Stock up on stamina potions before a long trip out.'] },
  },
  {
    id: 'ondine-contemplative', name: 'Ondine', title: 'The Contemplative',
    service: 'church', serviceLabel: 'Cloister training',
    summary: 'Sells a Rest in the cloister that restores health, stamina and mana to full.',
    greeting: 'Lie down. In for four, out for six. You will wake whole.',
    servicePreview: 'Ondine sells a Rest that fully restores health, stamina and mana.',
    availability: 'Open now — fixed coin price.',
    appearance: { portraitInitials: 'O', primaryColor: '#4f6b5a', accentColor: '#cfe3d2', description: 'A barefoot contemplative in a moss-green robe, counting breaths on a string of river stones.' },
    interactionRadiusTiles: 2, idleBehavior: 'quiet-reflection', dialogueId: 'ondine-cloister',
    barks: { arrival: ['One Rest fills your health, stamina and mana.'], nearby: ['Lie down when you’re ready. In for four, out for six.'], afterService: ['You’re full again. Go while it lasts.'] },
  },
  {
    id: 'ithren-alchemist', name: 'Ithren', title: 'The Alchemist',
    service: 'magic-shop', serviceLabel: 'Apothecary',
    summary: 'Distils Greater Mana Potions from moonbark sap and well water.',
    greeting: 'Lyra brings me questions. I give her answers in small blue bottles.',
    servicePreview: 'Ithren sells Greater Mana Potions.',
    availability: 'Open now — fixed coin prices.',
    appearance: { portraitInitials: 'I', primaryColor: '#3f4f86', accentColor: '#9fd3ff', description: 'A lean elven alchemist with stained fingertips and a monocle of polished moonstone.' },
    interactionRadiusTiles: 2, idleBehavior: 'arcane-study', dialogueId: 'ithren-apothecary',
    barks: { arrival: ['Greater Mana Potions are the blue ones. Not the other blue ones.'], nearby: ['I distil them from moonbark sap and well water.'], afterService: ['Shake before drinking. Gently.'] },
  },
  {
    id: 'vaela-lector', name: 'Vaela', title: 'The Lector',
    service: 'magic-shop', serviceLabel: 'Lyceum lessons',
    summary: 'Trains Mana in the old Sylvaren lyceum.',
    greeting: 'Selene teaches the will. I teach the well it draws from.',
    servicePreview: 'Vaela offers Mana skill points for a fixed coin fee.',
    availability: 'Open now — each lesson grants one skill point immediately.',
    appearance: { portraitInitials: 'V', primaryColor: '#5a3f7a', accentColor: '#e0c8ff', description: 'A tall lector in a violet mantle, reading two books at once on a floating lectern.' },
    interactionRadiusTiles: 2, idleBehavior: 'arcane-study', dialogueId: 'vaela-lyceum',
    barks: { arrival: ['Mana lessons. One point each, flat fee.'], nearby: ['Hold it longer this time.',
      'Bury a Flame Nova with Mine and give it Linger. The lyceum lost a courtyard to that one.',
      'A Fireball with Ricochet and Water bounces once more than the sums allow. We checked twice.'], afterService: ['Your mana pool’s bigger now. Try a costlier spell.'] },
  },
  {
    id: 'corvin-champion', name: 'Corvin', title: 'The Champion',
    service: 'armoury', serviceLabel: 'Training yard drills',
    summary: 'Runs the yard: Stamina and Movement Speed drills for anyone Kael sends.',
    greeting: 'Kael taught me to win. The yard taught me to keep going after.',
    servicePreview: 'Corvin offers Stamina and Movement Speed skill points for a fixed coin fee.',
    availability: 'Open now — each lesson grants one skill point immediately.',
    appearance: { portraitInitials: 'C', primaryColor: '#7a3e2e', accentColor: '#ffcc8a', description: 'A retired arena champion with a laurel scar on one cheek, timing laps on a sand glass.' },
    interactionRadiusTiles: 2, idleBehavior: 'coaching', dialogueId: 'corvin-training-yard',
    barks: { arrival: ['Run it again. Faster.'], nearby: ['Stamina or Movement Speed. One point per lesson.'], afterService: ['You’ll feel that on your next sprint.'] },
  },
  {
    id: 'isolde-fencer', name: 'Isolde', title: 'The Fencing Master',
    service: 'armoury', serviceLabel: 'Fencing lessons',
    summary: 'Tunes bows: each Draw rank adds damage to every arrow.',
    greeting: 'Loose wrist, steady draw.',
    servicePreview: 'Isolde raises a bow’s Draw rank, adding damage to every arrow it looses.',
    availability: 'Open now — fixed coin prices.',
    appearance: { portraitInitials: 'I', primaryColor: '#3e4f5a', accentColor: '#f2d7a0', description: 'A narrow fencing master in a quilted doublet, a capped foil tucked under one arm.' },
    interactionRadiusTiles: 2, idleBehavior: 'armour-drill', dialogueId: 'isolde-fencing-hall',
    barks: { arrival: ['Bring me your bow. Each Draw rank adds damage to every arrow.'], nearby: ['Wrist, not shoulder.'], afterService: ['Try the new draw on a target before a real fight.'] },
  },
  {
    id: 'wren-guildmistress', name: 'Wren', title: 'The Guildmistress',
    service: 'tavern', serviceLabel: 'Guild board',
    summary: 'Keeps the Fallowmere guild board: three commissions at once, every site Bram posts.',
    greeting: 'Bram finds the work. I find the people who finish it.',
    servicePreview: 'Wren holds up to three commissions at once on the guild board.',
    availability: 'Open now — report here or at Bram’s.',
    appearance: { portraitInitials: 'W', primaryColor: '#6a5030', accentColor: '#f0d48a', description: 'A wiry guildmistress with ink to the wrist, a stack of sealed contracts under one arm.' },
    interactionRadiusTiles: 2, idleBehavior: 'checking-ledger', dialogueId: 'wren-guild-hall',
    barks: { arrival: ['Guild board. Hold up to three commissions at once.'], nearby: ['Three at a time. No more.'], afterService: ['Report here or at Bram’s before the field sites refill.'] },
  },
  {
    id: 'pell-cartographer', name: 'Pell', title: 'The Cartographer',
    service: 'tavern', serviceLabel: 'Map room',
    summary: 'Charts the region: for a few coins, points you at the nearest unopened cache or sealed crate.',
    greeting: 'A few coins and I’ll mark the nearest unopened cache on your map.',
    servicePreview: 'Pell sells charted rumours for less than Bram’s.',
    availability: 'Open now — fixed coin prices.',
    appearance: { portraitInitials: 'P', primaryColor: '#4e5a3a', accentColor: '#e6d9a8', description: 'A stooped cartographer with three pencils behind one ear and a compass on a long chain.' },
    interactionRadiusTiles: 2, idleBehavior: 'checking-ledger', dialogueId: 'pell-map-room',
    barks: { arrival: ['A few coins and I’ll mark the nearest unopened cache.'], nearby: ['My charts cost less than Bram’s rumours.'], afterService: ['It’s on your map now. Go before anyone else opens it.'] },
  },
  {
    id: 'juno-outfitter', name: 'Juno', title: 'The Outfitter',
    service: 'market', serviceLabel: 'Outfitters',
    summary: 'Sells Willow Rods and the road supplies Tavi restocks.',
    greeting: 'Tavi sells what you need. I sell what you forgot you needed.',
    servicePreview: 'Juno sells Willow Rods and road supplies.',
    availability: 'Open now — fixed coin prices.',
    appearance: { portraitInitials: 'J', primaryColor: '#7a4f6a', accentColor: '#ffd0e0', description: 'A cheerful outfitter in a many-pocketed coat, a coiled fishing line looped over one shoulder.' },
    interactionRadiusTiles: 2, idleBehavior: 'arranging-stock', dialogueId: 'juno-outfitters',
    barks: { arrival: ['Willow Rods and road supplies, all on the wall.'], nearby: ['Take a spare rod. You’ll want one.'], afterService: ['Mind the hooks on the way out.'] },
  },
  {
    id: 'marek-caravan-master', name: 'Marek', title: 'The Caravan Master',
    service: 'market', serviceLabel: 'Caravanserai',
    summary: 'Buys whatever the caravans can carry, at the market’s prices.',
    greeting: 'A wagon going out empty is a wagon losing money.',
    servicePreview: 'Marek buys your goods at market prices.',
    availability: 'Open now — fixed coin prices.',
    appearance: { portraitInitials: 'M', primaryColor: '#6a5a3a', accentColor: '#e6c27a', description: 'A heavy-set caravan master with a weathered hat and a ledger chained to his belt.' },
    interactionRadiusTiles: 2, idleBehavior: 'checking-ledger', dialogueId: 'marek-caravanserai',
    barks: { arrival: ['I buy whatever the wagons can carry, at market prices.'], nearby: ['Selling here frees bag weight for the walk home.'], afterService: ['Paid in full. Bring more any time.'] },
  },
  {
    id: 'hollis-drover', name: 'Hollis', title: 'The Drover',
    service: 'farm', serviceLabel: 'Stockyard fittings',
    summary: 'Fits saddlebags for expeditions: each rank brings home more of what your creatures carry.',
    greeting: 'Orin trains them. I make sure they come home loaded.',
    servicePreview: 'Hollis fits saddlebag ranks that raise every expedition’s haul.',
    availability: 'Open now — fixed coin prices.',
    appearance: { portraitInitials: 'H', primaryColor: '#5a6a3a', accentColor: '#e6dc9a', description: 'A sun-browned drover in a long oilcloth coat, a coil of halter rope over one shoulder.' },
    interactionRadiusTiles: 2, idleBehavior: 'arranging-stock', dialogueId: 'hollis-stockyards',
    barks: { arrival: ['Saddlebags fitted here. Each rank brings expeditions home heavier.'], nearby: ['Orin sends the expeditions out. I make the bags.'], afterService: ['Your next expedition comes home with more.'] },
  },
  {
    id: 'tamsin-trapper', name: 'Tamsin', title: 'The Trapper',
    service: 'farm', serviceLabel: 'Feed barn stores',
    summary: 'Sells snares and reinforced snares from the feed barn.',
    greeting: 'Nothing tames a wild thing like patience and a good snare.',
    servicePreview: 'Tamsin sells Taming Snares and Reinforced Snares.',
    availability: 'Open now — fixed coin prices.',
    appearance: { portraitInitials: 'T', primaryColor: '#6a4a2e', accentColor: '#f0c890', description: 'A quiet trapper with burr-covered sleeves and a bundle of snares over each shoulder.' },
    interactionRadiusTiles: 2, idleBehavior: 'arranging-stock', dialogueId: 'tamsin-feed-barn',
    barks: { arrival: ['Close the door. The cats get in.'], nearby: ['Reinforced Snares raise your tame chance.'], afterService: ['Good hunting.'] },
  },
] as const;

export function npcDefinition(id: NpcId): NpcDefinition {
  const definition = NPC_DEFINITIONS.find((npc) => npc.id === id);
  if (!definition) throw new Error(`unknown NPC ${id}`);
  return definition;
}

export const NPC_IDS = NPC_DEFINITIONS.map((npc) => npc.id) as readonly NpcId[];

export function isNpcId(value: unknown): value is NpcId {
  return typeof value === 'string' && NPC_IDS.includes(value as NpcId);
}
