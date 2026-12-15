import type { DifficultyId, ReactorId } from './config';
import { importState, exportState } from './serialize';
import type { World } from './types';

export const SAVE_KEY = 'voidfoundry:expedition';
export const SETTINGS_KEY = 'voidfoundry:settings';

export interface Settings {
  music: number;
  sfx: number;
  vfx: 'full' | 'low' | 'off';
  motion: 'full' | 'reduced';
  difficulty: DifficultyId;
  reactor: ReactorId;
  seed: number;
}

export function defaultSettings(): Settings {
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    music: 0.55,
    sfx: 0.7,
    vfx: 'full',
    motion: reduce ? 'reduced' : 'full',
    difficulty: 'standard',
    reactor: 'foundry',
    seed: 1 + Math.floor(Math.random() * 999998),
  };
}

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* private mode still plays */ }
}

export function loadSettings(): Settings {
  const base = defaultSettings();
  const raw = read(SETTINGS_KEY);
  if (!raw) return base;
  try {
    const data = JSON.parse(raw) as Partial<Settings>;
    return {
      music: clamp01(data.music, base.music),
      sfx: clamp01(data.sfx, base.sfx),
      vfx: data.vfx === 'low' || data.vfx === 'off' ? data.vfx : 'full',
      motion: data.motion === 'reduced' ? 'reduced' : data.motion === 'full' ? 'full' : base.motion,
      difficulty: data.difficulty === 'relaxed' || data.difficulty === 'expert' ? data.difficulty : 'standard',
      reactor: data.reactor === 'solar' || data.reactor === 'bulwark' ? data.reactor : 'foundry',
      seed: Number.isFinite(data.seed) ? Math.max(1, Math.floor(data.seed as number)) : base.seed,
    };
  } catch {
    return base;
  }
}

function clamp01(n: unknown, fallback: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
}

export function saveSettings(settings: Settings) {
  write(SETTINGS_KEY, JSON.stringify(settings));
}

export function saveExpedition(world: World) {
  write(SAVE_KEY, JSON.stringify(exportState(world)));
}

export function loadExpedition(): World | null {
  const raw = read(SAVE_KEY);
  if (!raw) return null;
  try { return importState(JSON.parse(raw)); } catch { return null; }
}

export function clearExpedition() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
}

export function hasExpedition(): boolean {
  return !!read(SAVE_KEY);
}
