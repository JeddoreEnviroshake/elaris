# Blender queue

Asked for on December 23, 2026: work through a long list, one model at a time,
without stopping for approval between them.

**Rules for each model**

1. One model at a time. Commit each one on its own, with only its own files.
2. It must cost no more than the art it replaces: draws, near triangles, render time.
3. It must pass its model tests, the full unit suite and the build before the commit.
4. Look at it in the review picture and in the game before the commit.
5. Rules, damage, timing and hit sizes do not change.
6. Do not deploy or push. The user looks first.
7. If a model cannot meet these, leave the old art in, write why here, and go on.

| # | Model | State |
|---|---|---|
| 1 | Breaker (also the Lieutenant and the Southwatch Breaker) | done |
| 2 | Spitter | done |
| 3 | Snarlfox | done |
| 4 | Bulwark Boar | done |
| 5 | Glade Stag | done |
| 6 | Craghopper | done |
| 7 | Masonmole | done |
| 8 | Slingtail | done |
| 9 | Tuftle | done |
| 10 | Quillfinch | done |
| 11 | Mistmoth | done |
| 12 | Lost supply cart (`supplyCart.ts`) | done |
| 13 | Globe Key (`globeKey.ts`) | done |
| 14 | Other grey stand-ins: only the wood and stone building pillars were still grey | done, shaped in code to share the wall material |

Not in this queue: first-person hands, terrain, sky, giant props, and anything
ChatGPT has already restyled.

**Checked and left alone.** The Fire Temple cues (`templePlaceholders/fireCues.ts`)
call themselves stand-ins, but they are gauges the player reads: unlit, bright and
exact. Baked models would make them harder to read.
