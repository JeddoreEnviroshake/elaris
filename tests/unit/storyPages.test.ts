import { describe, expect, it } from 'vitest';
import { STORY_DONE, STORY_NEXT, storyPages, storySpeaker, storyView } from '../../src/presentation/ruinsArrival';
import { RUINS_ARRIVAL_STEPS } from '../../src/content/ruinsArrival';

describe('story pages after the fall', () => {
  it('splits long clues into whole-sentence pages and keeps every word', () => {
    for (const step of RUINS_ARRIVAL_STEPS) {
      const pages = storyPages(step.result);
      expect(pages.join(' ')).toBe(step.result);
      for (const page of pages) expect(page).toMatch(/[.!?][’”"]?$/);
    }
    expect(storyPages(RUINS_ARRIVAL_STEPS.find(step => step.id === 'ward')!.result).length).toBeGreaterThan(1);
  });

  it('steps with Next and ends with Continue', () => {
    const pages = ['One.', 'Two.'];
    const speaker = storySpeaker('The Empty Socket', 'Elaris');
    expect(storyView(speaker, pages, 0).choices).toEqual([{ id: STORY_NEXT, label: 'Next' }]);
    expect(storyView(speaker, pages, 1).choices).toEqual([{ id: STORY_DONE, label: 'Continue' }]);
    expect(storyView(speaker, pages, 1).text).toBe('Two.');
  });
});
