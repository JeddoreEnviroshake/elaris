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

## Exceptions

Ghost lines in `src/simulation/npcConsequences.ts` are deliberately eerie and
fragmentary. They are mood, not instructions, and stay that way.

## Lore reference

- **Elarium**: the crystal every spell runs on.
- **The Ward**: the shield over Elaris, powered by the Elarium keystone under
  it. It turned storms aside for a century.
- **The fall**: the Ward flashed, the Breakers smashed the north gate, and the
  Hollow dragged the keystone out through the shafts while the town fought.
  Poison fog followed.
- **The Hollow**: creatures that feed on magic and come up through shafts
  under the roads.
- **Breakers and Stalkers**: raiders. Breakers are the big ones that tear
  through walls; Stalkers hunt from the flanks and use the shaft vents.
- **Ward stones**: old stones in the regions that relay the Ward. When one
  cracked, the pulse burned Orin's crops in a ring.
