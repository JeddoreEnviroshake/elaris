# Dialogue and quest writing style

Every line a player reads should tell them something they can act on. Lore
is welcome, one small piece at a time, stated plainly.

## The core shape

**What to do, where, and why.** For example: "My father's tool roll is still
under the forge doorway in the ruins, X 76, Y 80. Bring it back and we can
start rebuilding." Vary the order so lines don't all sound alike:

- Why first: "The filter pattern went to Stillwater with the survivors. It's
  on the message board there, X 78, Y 76."
- Where first: "Ironwatch, X 79, Y 73. The wall survey is under the old
  counter."
- A warning: "Bring masks. The Earth Temple is full of fog."
- A short reminder when the player already knows the task: "Forge doorway,
  X 76, Y 80. Don't forget the ore."

## Rules

1. **Name the place, then the coordinates.** Give the region name (and its
   region number when it's outside Elaris) and X, Y.
2. **One lore beat per line, stated as fact.** "The Hollow dragged the
   keystone out of the Ward while we fought at the gate." Never hint at
   something the speaker knows ("Those ruts tell us what mattered to them").
3. **Explain a proper noun the first time a speaker uses it.** "The Hollow,
   the things that broke the Ward", "Elarium, the crystal every spell runs on".
4. **Greetings say who the NPC is and what they offer, plus one trait.**
   No sayings or proverbs.
5. **People talk like people.** Contractions, short sentences, plain words.
   A gesture in narration is fine; keep it to a few words.
6. **The objective line is a tracker,** not a second voice. Dialogue shows it
   after a `→`. It's one imperative sentence with the place and coordinates.
7. **Results report what you found or what changed.** "The driver saw the
   Hollow carry the Elarium north to Glowstone Cave."

## Avoid

- Fortune-cookie lines: "Metal improves under steady hands", "A town begins
  again with one familiar sound".
- Stock phrases: "Good.", "the road" (as a metaphor), "remember", "promise",
  "begin again", "something".
- Dashes used for drama, and lines that end on a mysterious note.
- Every NPC opening with "[Name] [does something with a prop]."

## Barks

Barks are the one-liners NPCs say as you arrive, stand nearby, or finish
buying. Each one says what the NPC offers or gives a true tip ("The first
trial you win each day pays an Elarium."). A short in-scene line ("Mind the
cots. Someone is sleeping.") is fine now and then; a saying is not.

## The test

`tests/unit/dialogueStyle.test.ts` enforces the mechanical rules: no banned
stock phrases ("Good." on its own, "remember", "promise", "begin again",
"something"), no dashes or trailing ellipses in speech, an X, Y in every
questline objective, and barks under 22 words. It reads every export of every
`src/content` module, so new content is covered without listing it. It can't
judge tone, so read new lines too.

## System messages

Toasts and refusals say what's wrong and what to do: "Need 3 more Iron Ore",
"Respawn first", "Wait for it to end". Show items by name through
`bagItemLabel(id)`, never the raw id. Backtrack-secret chamber goals are the
exception to naming things: they never name the spell they need.

## Exceptions

Ghost lines in `src/simulation/npcConsequences.ts` are deliberately eerie and
fragmentary. They are mood, not instructions, and stay that way.

## Lore reference

- **The globe**: the whole world sits inside a snow globe in a giant's room.
  Residents call its glass **the Pane**. They know the Pane and the Shake as
  everyday facts, but not what lies beyond.
- **The Far Room**: the blurred room beyond the Pane (window, hearth,
  shelves). Nobody has been there.
- **The Keeper**: the one who shakes the globe. Half legend, but the eye that
  looks in during the Shake is real.
- **The Shake**: the danger phase where the globe is shaken (the code id stays
  `storm`). Glitter whirls and strikes land; walls are the only cover. What it
  scatters are **glitter drifts**.
- **Elarium**: the crystal every spell runs on, and the glitter snow that falls
  inside the Pane.
- **The fall**, in globe terms: the globe fell and the Pane cracked. Everything
  below happened in that night.
- **Giant fallen objects**: a button, thimble, pin, matchstick, glass bead
  and coin from the Far Room, fallen in through the crack and lying in the
  wilderness. Residents treat them as landmarks.
- **The hollow base**: under the ground are the globe's music-box works.
  Gears show in cave walls; Clockwork, Glass Lens and Construct Cores are
  salvage from it and from the Pane.
- **Writing on the Pane**: every few days a word shows in the frost on the
  outside of the glass, low in the north-east, written backwards from the Far
  Room. Selene copies them. Nobody knows who writes them; never say.
- **The Globe Key**: the winding key of the music box under Elaris, beside the
  arena lane. Once the town rebuilds it, the tune is heard faintly everywhere.
- **The crack**: high in the south-west of the Pane, seen from anywhere once
  Elaris has fallen. The Whiteout seeps through it while it blows. Each protection the
  town restores (walls, purifier, Ward) seals part of it; all three leave a
  sealed scar.
- **The Ward**: the shield over Elaris, powered by the Elarium keystone under
  it. It turned storms aside for a century.
- **Before the fall** (the opening tutorial, Lyra's first talk): Elaris was
  built on the biggest Elarium vein in the Pane. Lately the Ward flickers at
  night, the keystone loses power faster than it should, and the night watch
  hear scratching in the old shafts under the roads. Selene puts it down to
  age. Nobody before the fall names the Hollow; that is the fall's reveal.
- **The fall**: the Ward flashed, the Breakers smashed the north gate, and the
  Hollow dragged the keystone out through the shafts while the town fought.
  The Whiteout followed.
- **The Hollow**: creatures that feed on magic and come up through shafts
  under the roads.
- **Breakers and Stalkers**: raiders. Breakers are the big ones that tear
  through walls; Stalkers hunt from the flanks and use the shaft vents.
- **Ward stones**: old stones in the regions that relay the Ward. When one
  cracked, the pulse burned Orin's crops in a ring.
