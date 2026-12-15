/** Mulberry32. State is a uint32 so a save can resume the same sequence. */
export function makeRng(seed: number): { next: () => number; state: () => number; set: (s: number) => void } {
  let a = seed >>> 0;
  if (a === 0) a = 0x6d2b79f5;
  return {
    next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    state: () => a >>> 0,
    set(s: number) { a = s >>> 0; },
  };
}

export function hash2(x: number, y: number): number {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}
