# Spells and Runes

Status, 2026-12-21: built locally (save 166, content 131). Not committed, not deployed, not play-tested.
Replaces the player-facing half of `spell-modifiers-plan.md`: modifiers, reactions, Masterworks, the Grimoire and wands are switched off.

## The user's decisions

- Spells are learned the way they always were. Runes modify spells, are unlocked by using spells, and level up from being used.
- Four hotbar slots (keys 6–9). Each holds one spell and up to three runes. Any mix is allowed, such as four Bolts with different runes. Slots and rune spaces may be empty.
- Only the 11 runes below. The old modifiers stay in code but are off (`OLD_MODIFIERS_ENABLED` in `src/content/runes.ts`).
- Using any spell fills one shared magic bar. Each time it fills, the player picks which rune to unlock.

## Runes (level 1 to 5, tuned in Admin → Balance → Spells & magic → Runes)

| Rune | Per level | Works with |
|---|---|---|
| Damage | +15% damage | Bolt, Fireball, Flame Nova, Meteor |
| Speed | 8% shorter cooldown | those four, Shield, Levitation |
| Range | +12% range (Flame Nova: a wider ring) | those four |
| Multishot | +1 shot in a fan, 50% damage each | Bolt, Fireball, Meteor |
| Double Shot | fires once more 0.2 s later, at 40% damage, +15% a level (100% at level 5) | Bolt, Fireball |
| Ricochet | +1 jump, to an enemy within 6 tiles | Bolt, Fireball |
| Piercing | passes through +1 enemy | Bolt, Fireball |
| Stun | +0.3 s, not the same enemy twice in 3 s | those four |
| Knockback | 1 tile back | those four |
| Gravity | pulls enemies within 2.5 tiles 1 tile in | those four |
| Leech | 1 HP per hit, up to 3 hits a cast | those four |

## Rules

- Runes never change a spell's MP. Gale takes no runes.
- Gravity and Knockback cannot share a slot: they undo each other.
- Double Shot repeats the whole volley, Multishot fan included, from where the player stands by then. It costs no MP.
- One volley makes at most 8 shots. Shots past that hand their damage to the ones that fly.
- Runes change anywhere, even in a fight. Spells in slots change only out of combat and danger.
- XP comes from damage and defeats, Shield raised in combat, and time aloft. Burns and practice dummies give none. The same XP goes to the spell, the magic bar and every rune in the cast's slot.
- Rune levels start at 0, 200, 600, 1,400 and 3,000 XP. The 11 choices come at 50 to 7,200 XP on the bar.
- Vaela, and an old Chain Lightning scroll, teach Bolt and the Ricochet rune without a choice.
- Old rune pages and glyph recipes no longer drop. Filing one still in the Bag gives 100 XP on the magic bar.

## Old saves (165)

Spells keep their places on the bar. Fork, Chain, Ricochet, Pierce, Rapid, Reach, Stun, Knockback and Siphon become their rune at level 2. Other learned modifiers, and XP spells already have, become free rune choices.

## Where it lives

- `src/content/runes.ts`: the table, XP, numbers and wording.
- `src/simulation/runes.ts`: slots, unlocking, levels.
- `applyRunes` in `src/simulation/spellPacket.ts`: what a rune does to a cast.
- `src/ui/spellbookPanel.ts` (slots and spells) and `src/ui/runesPanel.ts` (rune levels).
- Tests: `tests/unit/runes.test.ts`, `tests/e2e/spell-mastery.spec.ts`.

## For ChatGPT

Rune icons are emoji stand-ins: `RUNES[id].icon`, shown at 8 to 18 px on the hotbar slot, the slot cards and the Runes page.
