import { describe, expect, it } from 'vitest';
import { runStrategy } from '../src/bot';
import { createWorld } from '../src/sim';

describe('full expeditions', () => {
  it('a balanced foundry clears a standard seed', () => {
    const world = createWorld({ seed: 14021, difficulty: 'standard', reactor: 'foundry' });
    const report = runStrategy(world, 'balanced');
    console.log('balanced', JSON.stringify(report));
    expect(report.status).toBe('won');
    expect(report.seconds).toBeGreaterThan(150);
    expect(report.seconds).toBeLessThan(22 * 60);
    expect(report.techs.length).toBeGreaterThan(4);
    expect(report.discoveries.length).toBeGreaterThanOrEqual(4);
  }, 60000);

  it('ignoring defence loses the core', () => {
    const world = createWorld({ seed: 14021, difficulty: 'standard', reactor: 'foundry' });
    const report = runStrategy(world, 'greedy', 10 * 60);
    console.log('greedy', JSON.stringify(report));
    expect(report.status).toBe('lost');
    expect(report.cause.length).toBeGreaterThan(5);
    expect(report.seconds).toBeLessThan(10 * 60);
  }, 60000);

  it('a bulwark line and a solar heart also clear the field', () => {
    const turtle = runStrategy(createWorld({ seed: 42, difficulty: 'standard', reactor: 'bulwark' }), 'turtle');
    const energy = runStrategy(createWorld({ seed: 42, difficulty: 'standard', reactor: 'solar' }), 'energy');
    console.log('turtle', JSON.stringify(turtle));
    console.log('energy', JSON.stringify(energy));
    expect(turtle.status).toBe('won');
    expect(energy.status).toBe('won');
  }, 90000);
});
