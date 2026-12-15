import { CONFIG } from './config';

export const D8: ReadonlyArray<readonly [number, number]> = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
];
export const D4: ReadonlyArray<readonly [number, number]> = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
];

export function inBounds(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < CONFIG.grid.w && y < CONFIG.grid.h;
}

export function isReactorCell(x: number, y: number): boolean {
  return x >= CONFIG.grid.rx && x < CONFIG.grid.rx + 2 && y >= CONFIG.grid.ry && y < CONFIG.grid.ry + 2;
}

export function reactorCenter(): { x: number; y: number } {
  return { x: CONFIG.grid.rx + 1, y: CONFIG.grid.ry + 1 };
}

export function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x1 - x2, y1 - y2);
}

export function clamp(n: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, n));
}
