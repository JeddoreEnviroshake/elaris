import { describe, expect, it } from 'vitest';
import { NPC_DEFINITIONS } from '../../src/content/npcs';
import { DIALOGUE_DEFINITIONS } from '../../src/content/dialogues';
import { RESIDENT_CHAPTERS } from '../../src/content/residentRestoration';
import { PROTECTION_CHAPTERS } from '../../src/content/elarisProtections';
import { LYRA_TEMPLE_COMPLETE, LYRA_TEMPLE_STEPS } from '../../src/content/lyraTempleChapter';
import { KEEPER_STEPS } from '../../src/content/keeperChapter';
import { NELL_PAGES, RUINS_ARRIVAL_STEPS } from '../../src/content/ruinsArrival';
import { QUEST_CHALLENGES } from '../../src/content/questChallenges';
import { QUEST_DEFINITIONS } from '../../src/content/quests';
import { OPENING_MILESTONES } from '../../src/content/onboarding';

/**
 * docs/dialogue-style.md as a test. Every line a player reads should say what
 * to do, where and why, with no fortune-cookie phrasing. This catches the
 * phrases the guide bans; it can't judge tone, so read new lines too.
 * Ghost lines in src/simulation/npcConsequences.ts are deliberately excluded.
 */

interface Line { readonly where: string; readonly text: string }

/** Every prose string (two words or more) under `value`, with its path. */
function collect(value: unknown, where: string, out: Line[] = []): Line[] {
  if (typeof value === 'string') {
    if (/[A-Za-z]/.test(value) && /\s/.test(value.trim())) out.push({ where, text: value });
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => collect(item, `${where}[${index}]`, out));
  } else if (value && typeof value === 'object') {
    const id = (value as { id?: unknown }).id;
    for (const [key, item] of Object.entries(value)) {
      if (key === 'id' || key === 'appearance') continue;
      collect(item, `${where}${typeof id === 'string' ? `<${id}>` : ''}.${key}`, out);
    }
  }
  return out;
}

/** Every content module, so new text is checked without anyone listing it here. */
const CONTENT_MODULES = import.meta.glob('../../src/content/*.ts', { eager: true }) as Record<string, Record<string, unknown>>;
const NAMED = new Set<unknown>([NPC_DEFINITIONS, DIALOGUE_DEFINITIONS, RESIDENT_CHAPTERS, PROTECTION_CHAPTERS, LYRA_TEMPLE_STEPS,
  LYRA_TEMPLE_COMPLETE, KEEPER_STEPS, RUINS_ARRIVAL_STEPS, NELL_PAGES, QUEST_CHALLENGES, QUEST_DEFINITIONS, OPENING_MILESTONES]);
const OTHER_CONTENT: Line[] = Object.entries(CONTENT_MODULES).flatMap(([path, exports]) => {
  const module = path.replace(/^.*\//, '').replace(/\.ts$/, '');
  return Object.entries(exports)
    .filter(([, value]) => typeof value !== 'function' && !NAMED.has(value))
    .flatMap(([name, value]) => collect(value, `${module}.${name}`));
});

const ALL_TEXT: readonly Line[] = [
  ...OTHER_CONTENT,
  ...collect(NPC_DEFINITIONS, 'npcs'),
  ...collect(DIALOGUE_DEFINITIONS, 'dialogues'),
  ...collect(RESIDENT_CHAPTERS, 'residents'),
  ...collect(PROTECTION_CHAPTERS, 'protections'),
  ...collect(LYRA_TEMPLE_STEPS, 'lyraTemple'),
  ...collect(LYRA_TEMPLE_COMPLETE, 'lyraTemple.complete'),
  ...collect(KEEPER_STEPS, 'keeper'),
  ...collect(RUINS_ARRIVAL_STEPS, 'ruinsArrival'),
  ...collect(NELL_PAGES, 'nellPages'),
  ...collect(QUEST_CHALLENGES, 'challenges'),
  ...collect(QUEST_DEFINITIONS, 'quests'),
  ...collect(OPENING_MILESTONES, 'opening'),
];

/** What a person says: anything inside “…” plus every bark and greeting. */
function spoken(line: Line): string[] {
  if (/\.barks\./.test(line.where) || /\.greeting$/.test(line.where)) return [line.text];
  return [...line.text.matchAll(/“([^”]*)”/g)].map((match) => match[1] ?? '');
}

const BANNED: readonly { readonly rule: string; readonly pattern: RegExp }[] = [
  { rule: '"Good." on its own', pattern: /(^|[“\s])Good\.(?=\s|”|$)/ },
  { rule: '"remember"', pattern: /\bremember\b/i },
  { rule: '"promise"', pattern: /\bpromis(e|ed|es)\b/i },
  { rule: '"begin again"', pattern: /\bbegin(s)? again\b/i },
  { rule: '"something" (name the thing)', pattern: /\bsomething\b/i },
];

function report(hits: readonly string[]): string {
  return hits.length === 0 ? '' : `\n${hits.join('\n')}\n(see docs/dialogue-style.md)`;
}

describe('dialogue style (docs/dialogue-style.md)', () => {
  it('collects the game text it checks', () => {
    expect(ALL_TEXT.length).toBeGreaterThan(500);
    expect(ALL_TEXT.filter((line) => /\.barks\./.test(line.where)).length).toBeGreaterThanOrEqual(NPC_DEFINITIONS.length * 3);
  });

  it('avoids the stock phrases the guide bans', () => {
    const hits = ALL_TEXT.flatMap((line) => BANNED
      .filter(({ pattern }) => pattern.test(line.text))
      .map(({ rule }) => `${line.where}: ${rule} in "${line.text}"`));
    expect(report(hits)).toBe('');
  });

  it('keeps speech free of dramatic dashes and trailing ellipses', () => {
    const hits = ALL_TEXT.flatMap((line) => spoken(line)
      .filter((said) => /—|–| - |…|\.\.\./.test(said))
      .map((said) => `${line.where}: "${said}"`));
    expect(report(hits)).toBe('');
  });

  it('gives every questline objective a place and coordinates', () => {
    const steps = [
      ...RESIDENT_CHAPTERS.flatMap((chapter) => chapter.steps.map((step) => ({ where: `residents<${chapter.id}>.${step.id}`, objective: step.objective }))),
      ...PROTECTION_CHAPTERS.flatMap((chapter) => chapter.steps.map((step) => ({ where: `protections<${chapter.id}>.${step.id}`, objective: step.objective }))),
      ...LYRA_TEMPLE_STEPS.map((step) => ({ where: `lyraTemple.${step.id}`, objective: step.objective })),
      ...KEEPER_STEPS.map((step) => ({ where: `keeper.${step.id}`, objective: step.objective })),
      ...RUINS_ARRIVAL_STEPS.map((step) => ({ where: `ruinsArrival.${step.id}`, objective: step.objective })),
    ];
    const hits = steps
      .filter(({ objective }) => !/X -?\d+, Y -?\d+/.test(objective))
      .map(({ where, objective }) => `${where}: no "X n, Y n" in "${objective}"`);
    expect(report(hits)).toBe('');
  });

  it('keeps barks short enough to read in passing', () => {
    const hits = NPC_DEFINITIONS.flatMap((npc) => Object.values(npc.barks).flat()
      .filter((bark) => bark.split(/\s+/).length > 22)
      .map((bark) => `${npc.id}: ${bark.split(/\s+/).length} words in "${bark}"`));
    expect(report(hits)).toBe('');
  });
});
