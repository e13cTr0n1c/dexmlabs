import { expect, it } from 'vitest';
import { runStrategy } from '../src/bot';
import { createWorld } from '../src/sim';
import type { DifficultyId, ReactorId } from '../src/config';
import type { Strategy } from '../src/bot';

const runs: [number, DifficultyId, ReactorId, Strategy][] = [
  [7, 'standard', 'foundry', 'balanced'],
  [99, 'standard', 'foundry', 'balanced'],
  [3, 'expert', 'foundry', 'balanced'],
  [42, 'expert', 'bulwark', 'turtle'],
  [42, 'relaxed', 'solar', 'energy'],
];

it('several seeds and all three difficulties can be finished or clearly lost', () => {
  for (const [seed, difficulty, reactor, strategy] of runs) {
    const report = runStrategy(createWorld({ seed, difficulty, reactor }), strategy);
    expect(report.status, `${strategy} ${reactor} ${difficulty} ${seed}`).toBe('won');
    expect(report.seconds).toBeGreaterThan(120);
    expect(report.seconds).toBeLessThan(16 * 60);
  }
}, 120000);
