import { describe, expect, it } from 'vitest';
import { staleQuestStepMessage } from '../../src/simulation/questStepGuard';

describe('stale quest step messages', () => {
  it('tells a repeated step from an early one and names the current objective', () => {
    expect(staleQuestStepMessage(1, 3, 'Talk to Lyra, X 98, Y 79.')).toBe('You’ve already done that. Next: Talk to Lyra, X 98, Y 79.');
    expect(staleQuestStepMessage(4, 3, 'Talk to Lyra, X 98, Y 79.')).toBe('Not yet. First: Talk to Lyra, X 98, Y 79.');
    expect(staleQuestStepMessage(2, 6, null)).toBe('You’ve finished this quest.');
  });
});
