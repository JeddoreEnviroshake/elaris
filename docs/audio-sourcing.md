# Audio sourcing shortlist for Elaris

Status (2026-11-24): the five Kenney packs are downloaded to
`public/audio/kenney/` (417 .ogg files, about 5 MB, logged in
`public/audio/CREDITS.md`). They are wired in: `src/audio/sfxCatalog.ts`
maps cues to files, `stateSounds.ts` turns frame-to-frame state changes into
cues (footsteps, gathering, strikes, hurt, coins, jingles), and
`gameSounds.ts` adds a click to every enabled button. Fishing cues and
interior room tones are still synthesised. Elemental Forces was bought 2026-11-24 (CC0; original zip in
`assets-src/`, git-ignored). Nine trimmed WAV spell casts are in
`public/audio/elemental-forces/`, one cue per spell (`SPELL_CUES`). Outdoor
ambience beds (2026-11-25) use four pack loops in `public/audio/ambience/`
plus synthesised birds and crickets; the CC0 beds below are the upgrade
path for those two. Not yet
downloaded: the Sonniss bundle (7.47 GB of raw WAV, which must not go
into `public/`). Everything else on this list is still a candidate. The
`.ogg` files are not in the PWA precache globs, so they load only when played.

License rule: prefer **CC0** (no credit needed). CC-BY is allowed only with an
entry in a credits file. Never use NC (non-commercial), ND or SA (share-alike) tracks.
OpenGameArt blocks automated page reads, so the licenses below come from
search listings. **Re-check each page's license when downloading** and log it
in `public/audio/CREDITS.md`.

## Tier 1: covers most of the game cheaply

| Need | Pick | License | Link |
|---|---|---|---|
| UI taps, menus, coins | Kenney *Interface Sounds* + *UI Audio* | CC0 | https://kenney.nl/assets/interface-sounds · https://kenney.nl/assets/ui-audio |
| Footsteps, cloth, doors, chops, metal, coins | Kenney *RPG Audio* (50 files) | CC0 (verified) | https://kenney.nl/assets/rpg-audio |
| Gather hits, creature/raider hits | Kenney *Impact Sounds* | CC0 | https://kenney.nl/assets/impact-sounds |
| Quest claim, level up, blueprint found | Kenney *Music Jingles* | CC0 | https://kenney.nl/assets/music-jingles |
| Spells (fire, water, earth, air) and temple puzzles | *Elemental Forces Sound Pack* (134 SFX) | CC0, $1 minimum | https://morphonaut.itch.io/elemental-forces-sound-pack |
| Everything else (ambience, creatures, magic, foley) | Sonniss GDC 2026 bundle (7.47 GB WAV) | Royalty-free, no credit needed (can't be resold as raw sounds) | https://sonniss.com/gameaudiogdc |

## Music by place and mood

| Elaris moment | Track | License | Link |
|---|---|---|---|
| Elaris town (rebuilt, calm day) | cynicmusic *Town Theme RPG* | CC0 | https://opengameart.org/content/town-theme-rpg |
| Elaris town, alternate / market | Geomancer *Town 1, Town 2, Market* | CC0 | https://opengameart.org/node/20593 (verify) |
| Ruined Elaris after level 7 | *Dark Shrine Loop* (sparse, mournful) | CC0 | search "Dark Shrine Loop" on OpenGameArt |
| Tavern interior | *Medieval: The Old Tower Inn* (has loop) | CC0 | https://opengameart.org/content/medieval-the-old-tower-inn |
| Tavern / feast alternates | *Medieval: Minstrel Dance*, *Medieval Kings Feast* | CC0 | https://opengameart.org/content/medieval-minstrel-dance · https://opengameart.org/content/medieval-kings-feast |
| Wilderness exploring | *Medieval Exploration* | verify | https://opengameart.org/content/medieval-exploration |
| Calm field sites / fishing | SubspaceAudio *JRPG Pack 4 Calm* | CC0 | https://opengameart.org/content/jrpg-pack-4-calm |
| Temples (all four) | *Dark Shrine Loop*; *Heavy Dungeon* for the harder rooms | CC0 | OpenGameArt |
| Night raids / combat | *JRPG Epic Rock Battle Theme #1* (intro + loop) | CC0 | https://opengameart.org/content/jrpg-epic-rock-battle-theme-1 |
| Boss / temple guardian | *Duel of the Dungeons* | CC0 | https://opengameart.org/content/duel-of-the-dungeons |

The free CC0 music is fine for prototyping, but it comes from many composers and
won't sound like one game. Once moods are proven in-game, replace the core
themes (Elaris rebuilt, Elaris ruined, wilderness, night raid) with one
commissioned composer or one paid pack. Options: SubspaceAudio's full 400 loops
($23.97, https://subspaceaudio.itch.io/indie-game-music-loops) or a Humble game-audio bundle.

## Ambience beds

| Where | Source | License |
|---|---|---|
| Day wilderness: birds, wind, river | OGA *Park Ambiences* (separate birds/river/wind) | CC0 — https://opengameart.org/content/park-ambiences |
| Open plains wind | OGA *Birds and Wind* | CC0 — https://opengameart.org/content/birds-and-wind-ambient-birds-wind-and-synth |
| Night | OGA *Crickets ambient noise loopable* | CC0 — https://opengameart.org/content/crickets-ambient-noise-loopable |
| Forge interior | OGA *Hammer on anvil*, BigSoundBank *Anvil #1* | CC0 — https://bigsoundbank.com/anvil-1-s3589.html |
| Market, arena, sanctuary, arcanum, stockhouse, armoury | Sonniss bundle (crowds, room tones, choirs) | Royalty-free |
| Poison fog, rain, fire, water temple drips | Sonniss bundle | Royalty-free |

These map onto the eight soundscape ids already authored in
`src/content/interiors.ts`: interior-tavern, -forge, -market, -arena,
-armoury, -arcanum, -sanctuary and -stockhouse.

## Footsteps (surface-aware)

- TinyWorlds *Different steps on wood, stone, leaves, gravel and mud*: CC0, https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud
- *Fantozzi's Footsteps (grass/sand & stone)*: CC0, https://opengameart.org/node/21492

## Shipping notes

- Convert to Opus `.webm` (or `.ogg`) at about 64–96 kbps for music and mono 48 kbps for SFX. Add an `.m4a` fallback for iOS Safari.
- Stream music on demand and never preload it into the boot bundle. Decode SFX once and pool them. This follows the no-lag rule.
- Keep the fishing cues synthesised unless a recorded set is clearly better.
