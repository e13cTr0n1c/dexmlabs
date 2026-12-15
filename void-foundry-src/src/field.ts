import { dist, inBounds, isReactorCell, reactorCenter } from './grid';
import { hash2, makeRng } from './rng';
import type { Asteroid, AsteroidKind } from './types';

/** Seeded asteroid field. The centre stays clear so the first machines have room. */
export function generateField(seed: number): Asteroid[] {
  const rng = makeRng((seed ^ 0x51f15e) >>> 0);
  const list: Asteroid[] = [];
  const used = new Set<string>();
  const c = reactorCenter();

  const place = (x: number, y: number, kind: AsteroidKind) => {
    const gx = Math.round(x);
    const gy = Math.round(y);
    if (!inBounds(gx, gy) || isReactorCell(gx, gy)) return;
    const key = gx + ',' + gy;
    if (used.has(key)) return;
    const d = dist(gx + 0.5, gy + 0.5, c.x, c.y);
    if (d < 4.2 || d > 13.4) return;
    used.add(key);
    const roll = rng.next();
    const ore = kind === 'rich'
      ? 150 + Math.floor(roll * 50)
      : kind === 'ice'
        ? 40 + Math.floor(roll * 18)
        : 76 + Math.floor(roll * 36);
    const h = hash2(gx, gy);
    list.push({
      x: gx, y: gy, kind, ore, max: ore, ox: 0, oy: 0, split: false,
      vx: ((h % 100) / 100 - 0.5) * 0.1,
      vy: (((h >>> 8) % 100) / 100 - 0.5) * 0.1,
    });
  };

  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + 0.55;
    place(c.x + Math.cos(ang) * 6.35, c.y + Math.sin(ang) * 6.35, i === 0 ? 'rich' : 'rock');
  }

  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2 + rng.next() * 0.4;
    const rad = 6.4 + rng.next() * 4.2;
    const cx = c.x + Math.cos(ang) * rad;
    const cy = c.y + Math.sin(ang) * rad;
    const kind: AsteroidKind = i === 1 ? 'ice' : i === 2 ? 'rich' : 'rock';
    const blob = 4 + Math.floor(rng.next() * 4);
    for (let k = 0; k < blob; k++) {
      const jx = Math.round((rng.next() - 0.5) * 3.4);
      const jy = Math.round((rng.next() - 0.5) * 3.4);
      const kk: AsteroidKind = k === 0 ? kind : rng.next() < 0.14 ? 'ice' : rng.next() < 0.2 ? 'rich' : 'rock';
      place(cx + jx, cy + jy, kk);
    }
  }

  for (let n = 0; n < 16; n++) {
    const ang = rng.next() * Math.PI * 2;
    const rad = 5.4 + rng.next() * 7.2;
    place(c.x + Math.cos(ang) * rad, c.y + Math.sin(ang) * rad, rng.next() < 0.16 ? 'ice' : 'rock');
  }

  if (list.length < 28) {
    for (let n = 0; list.length < 28 && n < 40; n++) {
      const ang = (n / 40) * Math.PI * 2;
      place(c.x + Math.cos(ang) * 7.2, c.y + Math.sin(ang) * 7.2, 'rock');
    }
  }
  return list;
}

export function fieldOre(list: readonly Asteroid[]): number {
  let n = 0;
  for (const a of list) n += a.ore;
  return n;
}
