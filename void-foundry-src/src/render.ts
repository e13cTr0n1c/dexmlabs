import { CONFIG } from './config';
import { isReactorCell, reactorCenter } from './grid';
import { hash2 } from './rng';
import type { Machine, MachineKind, SimEvent, World } from './types';

export interface Camera { x: number; y: number; zoom: number; }

export interface PaintOpts {
  tool: MachineKind | 'select';
  hoverX: number;
  hoverY: number;
  hover: boolean;
  selected: { kind: 'none' | 'machine' | 'asteroid' | 'reactor' | 'threat'; id?: number; x?: number; y?: number };
  vfx: 'full' | 'low' | 'off';
  motion: 'full' | 'reduced';
  placeOk: boolean;
  time: number;
}

interface Mote { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; r: number; kind: 'dot' | 'spark' | 'ring'; }
interface Debris { x: number; y: number; vx: number; vy: number; s: number; a: number; }

const CYAN = '#5ce1ff';
const AMBER = '#f0a35a';
const VIOLET = '#c3b4ff';
const DANGER = '#ff6d5c';

export class Stage {
  private far: HTMLCanvasElement | null = null;
  private mid: HTMLCanvasElement | null = null;
  private near: HTMLCanvasElement | null = null;
  private nebula: HTMLCanvasElement | null = null;
  private vignette: HTMLCanvasElement | null = null;
  private glow: HTMLCanvasElement | null = null;
  private motes: Mote[] = [];
  private debris: Debris[] = [];
  private ring = 0;
  private shake = 0;
  private flashes: { x: number; y: number; life: number; color: string }[] = [];
  w = 1;
  h = 1;
  dpr = 1;

  resize(w: number, h: number, dpr: number) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.far = this.mid = this.near = this.nebula = this.vignette = null;
    if (!this.debris.length) {
      for (let i = 0; i < 42; i++) {
        this.debris.push({
          x: (hash2(i, 4) % 3200) / 100,
          y: (hash2(i, 8) % 3200) / 100,
          vx: ((hash2(i, 2) % 40) - 20) / 400,
          vy: ((hash2(i, 6) % 40) - 20) / 500,
          s: 1 + (hash2(i, 9) % 3),
          a: 0.15 + (hash2(i, 1) % 30) / 100,
        });
      }
    }
  }

  absorb(events: SimEvent[], vfx: PaintOpts['vfx'], motion: PaintOpts['motion']) {
    const quiet = motion === 'reduced';
    const off = vfx === 'off';
    const n = vfx === 'low' ? 3 : 8;
    for (const e of events) {
      if ((e.type === 'hit' || e.type === 'lose' || e.type === 'storm') && !quiet) this.shake = Math.max(this.shake, e.type === 'lose' ? 10 : 6);
      if (e.type === 'storm' && e.text === 'Shard storm') this.ring = 1;
      if (off) continue;
      if (e.type === 'mine' && e.x2 !== undefined && e.y2 !== undefined) {
        for (let i = 0; i < n; i++) this.motes.push({ x: e.x2, y: e.y2, vx: (Math.random() - 0.5) * 1.4, vy: (Math.random() - 0.5) * 1.4, life: 0.45, max: 0.45, color: AMBER, r: 1.4, kind: 'spark' });
      } else if (e.type === 'shot') {
        this.motes.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.12, max: 0.12, color: CYAN, r: 4, kind: 'ring' });
      } else if (e.type === 'place') {
        this.flashes.push({ x: e.x + 0.5, y: e.y + 0.5, life: 0.45, color: CYAN });
        for (let i = 0; i < n; i++) this.motes.push({ x: e.x + 0.5, y: e.y + 0.5, vx: Math.cos(i) * 0.8, vy: Math.sin(i) * 0.8, life: 0.4, max: 0.4, color: CYAN, r: 1.6, kind: 'spark' });
      } else if (e.type === 'upgrade') {
        this.flashes.push({ x: e.x, y: e.y, life: 0.55, color: AMBER });
        if (!quiet) this.shake = Math.max(this.shake, 3);
      } else if (e.type === 'hit' || e.type === 'depleted' || (e.type === 'warn' && e.text === 'Burster')) {
        const count = e.type === 'depleted' ? n + 4 : n + 2;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2;
          this.motes.push({ x: e.x, y: e.y, vx: Math.cos(a) * (1 + i % 3), vy: Math.sin(a) * (1 + i % 3), life: 0.55, max: 0.55, color: e.type === 'depleted' ? '#c5ccd4' : DANGER, r: e.type === 'depleted' ? 2.2 : 1.8, kind: 'spark' });
        }
      }
      if (this.motes.length > 500) this.motes.splice(0, this.motes.length - 500);
    }
  }

  stepFx(dt: number, motion: PaintOpts['motion']) {
    this.shake = Math.max(0, this.shake - dt * 16);
    this.ring = Math.max(0, this.ring - dt * 0.65);
    const still = motion === 'reduced';
    for (const m of this.motes) {
      m.life -= dt;
      if (!still) { m.x += m.vx * dt; m.y += m.vy * dt; }
    }
    this.motes = this.motes.filter((m) => m.life > 0);
    for (const f of this.flashes) f.life -= dt;
    this.flashes = this.flashes.filter((f) => f.life > 0);
    if (!still) {
      for (const d of this.debris) {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.x < -2) d.x = 34;
        if (d.x > 36) d.x = -2;
        if (d.y < -2) d.y = 34;
        if (d.y > 36) d.y = -2;
      }
    }
  }

  paint(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    const { w, h } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#05070d';
    ctx.fillRect(0, 0, w, h);
    this.drawBackdrop(ctx, cam, opts);
    if (this.shake > 0) {
      ctx.save();
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    this.drawGrid(ctx, cam, opts.tool !== 'select');
    this.drawAsteroids(ctx, world, cam, opts);
    this.drawLinks(ctx, world, cam, opts);
    this.drawReactor(ctx, world, cam, opts);
    for (const m of world.machines) this.drawMachine(ctx, world, cam, m, opts, false);
    this.drawDrones(ctx, world, cam, opts);
    this.drawBeams(ctx, world, cam, opts);
    this.drawThreats(ctx, world, cam, opts);
    if (opts.vfx !== 'off') this.drawLights(ctx, world, cam, opts);
    this.drawMotes(ctx, cam, opts);
    if (opts.tool !== 'select' && opts.hover) this.drawGhost(ctx, world, cam, opts);
    this.drawSelection(ctx, world, cam, opts);
    this.drawArrows(ctx, world, cam);
    if (world.storm.mode === 'telegraph') this.drawStormWarn(ctx, world, cam, opts);
    if (this.ring > 0 && opts.vfx !== 'off') this.drawStormRing(ctx, cam);
    if (this.shake > 0) ctx.restore();
    this.drawVignette(ctx);
    if (world.hull < world.hullMax * 0.35 && world.status === 'run') {
      ctx.fillStyle = `rgba(255, 70, 50, ${0.06 + (1 - world.hull / world.hullMax) * 0.14})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  icon(ctx: CanvasRenderingContext2D, kind: MachineKind, size: number) {
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#10161e';
    ctx.fillRect(0, 0, size, size);
    const fake: Machine = { id: 1, kind, x: 0, y: 0, level: 2, stunned: 0, worked: true, born: 0, cool: 0, targetX: -1, targetY: -1, angle: -0.5, latch: 0 };
    this.sprite(ctx, fake, 3, 3, size - 6, 800, true, 'work');
  }

  private toScreen(cam: Camera, wx: number, wy: number) {
    return { x: this.w / 2 + (wx - cam.x) * cam.zoom, y: this.h / 2 + (wy - cam.y) * cam.zoom };
  }

  private layer(count: number, seed: number, alpha: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.floor(this.w));
    c.height = Math.max(2, Math.floor(this.h));
    const g = c.getContext('2d');
    if (!g) return c;
    for (let i = 0; i < count; i++) {
      const x = hash2(i, seed) % c.width;
      const y = hash2(i, seed + 3) % c.height;
      const b = hash2(i, seed + 1) % 10;
      g.fillStyle = `rgba(${180 + b * 6},${200 + b * 3},${220},${alpha})`;
      const s = b > 8 ? 2 : 1;
      g.fillRect(x, y, s, s);
    }
    return c;
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D, cam: Camera, opts: PaintOpts) {
    if (!this.nebula || !this.far || !this.mid || !this.near) {
      this.far = this.layer(90, 11, 0.35);
      this.mid = this.layer(140, 21, 0.55);
      this.near = this.layer(70, 31, 0.8);
      const n = document.createElement('canvas');
      n.width = Math.max(2, this.w);
      n.height = Math.max(2, this.h);
      const g = n.getContext('2d');
      if (g) {
        const blobs: [number, number, string][] = [[0.22, 0.28, 'rgba(36, 92, 150, 0.72)'], [0.74, 0.2, 'rgba(92, 48, 128, 0.55)'], [0.58, 0.74, 'rgba(24, 78, 96, 0.62)'], [0.16, 0.72, 'rgba(120, 64, 28, 0.32)'], [0.48, 0.48, 'rgba(20, 40, 70, 0.4)']];
        for (const [px, py, color] of blobs) {
          const rad = g.createRadialGradient(n.width * px, n.height * py, 10, n.width * px, n.height * py, n.width * 0.42);
          rad.addColorStop(0, color);
          rad.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = rad;
          g.fillRect(0, 0, n.width, n.height);
        }
      }
      this.nebula = n;
    }
    const still = opts.motion === 'reduced' ? 0 : opts.time * 0.004;
    this.blit(ctx, this.nebula, cam.x * 4 + still, cam.y * 3);
    this.blit(ctx, this.far, cam.x * 6, cam.y * 5);
    this.blit(ctx, this.mid, cam.x * 14, cam.y * 11);
    this.blit(ctx, this.near, cam.x * 26, cam.y * 20);
    if (opts.vfx === 'off') return;
    ctx.save();
    for (const d of this.debris) {
      const p = this.toScreen(cam, d.x, d.y);
      if (p.x < -20 || p.y < -20 || p.x > this.w + 20 || p.y > this.h + 20) continue;
      ctx.globalAlpha = Math.min(0.85, d.a + 0.25);
      ctx.fillStyle = '#b7c4d0';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + d.s * 4, p.y + d.s);
      ctx.lineTo(p.x + d.s * 2.2, p.y + d.s * 3.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private blit(ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, ox: number, oy: number) {
    const x = ((ox % this.w) + this.w) % this.w;
    const y = ((oy % this.h) + this.h) % this.h;
    ctx.drawImage(src, -x, -y);
    ctx.drawImage(src, this.w - x, -y);
    ctx.drawImage(src, -x, this.h - y);
    ctx.drawImage(src, this.w - x, this.h - y);
  }

  private drawVignette(ctx: CanvasRenderingContext2D) {
    if (!this.vignette) {
      const c = document.createElement('canvas');
      c.width = Math.max(2, Math.floor(this.w));
      c.height = Math.max(2, Math.floor(this.h));
      const g = c.getContext('2d');
      if (!g) return;
      const rad = g.createRadialGradient(c.width / 2, c.height / 2, c.height * 0.25, c.width / 2, c.height / 2, c.height * 0.72);
      rad.addColorStop(0, 'rgba(0,0,0,0)');
      rad.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = rad;
      g.fillRect(0, 0, c.width, c.height);
      this.vignette = c;
    }
    ctx.drawImage(this.vignette, 0, 0);
  }

  private drawGrid(ctx: CanvasRenderingContext2D, cam: Camera, strong: boolean) {
    const z = cam.zoom;
    const x0 = Math.floor(cam.x - this.w / 2 / z) - 1;
    const y0 = Math.floor(cam.y - this.h / 2 / z) - 1;
    const x1 = Math.ceil(cam.x + this.w / 2 / z) + 1;
    const y1 = Math.ceil(cam.y + this.h / 2 / z) + 1;
    ctx.beginPath();
    ctx.strokeStyle = strong ? 'rgba(150, 200, 220, 0.16)' : 'rgba(140, 170, 190, 0.045)';
    ctx.lineWidth = 1;
    for (let x = x0; x <= x1; x++) {
      const p = this.toScreen(cam, x, 0);
      ctx.moveTo(p.x, 0);
      ctx.lineTo(p.x, this.h);
    }
    for (let y = y0; y <= y1; y++) {
      const p = this.toScreen(cam, 0, y);
      ctx.moveTo(0, p.y);
      ctx.lineTo(this.w, p.y);
    }
    ctx.stroke();
  }

  private drawAsteroids(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    for (const a of world.asteroids) {
      if (a.ore <= 0) continue;
      const p = this.toScreen(cam, a.x + (a.ox ?? 0), a.y + (a.oy ?? 0));
      const s = cam.zoom;
      const h = hash2(a.x * 3, a.y * 5);
      const n = 7 + (h % 3);
      const rad = s * (0.4 + (h % 4) * 0.02) * (0.75 + (a.ore / a.max) * 0.25);
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + ((h % 20) / 20);
        const rr = rad * (0.72 + ((h >> (i % 6)) & 7) * 0.04);
        const x = p.x + s / 2 + Math.cos(ang) * rr;
        const y = p.y + s / 2 + Math.sin(ang) * rr * 0.88;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      const g = ctx.createLinearGradient(p.x, p.y, p.x + s, p.y + s);
      if (a.kind === 'ice') { g.addColorStop(0, '#35586c'); g.addColorStop(1, '#121820'); }
      else if (a.kind === 'rich') { g.addColorStop(0, '#6a5340'); g.addColorStop(1, '#241910'); }
      else { g.addColorStop(0, '#4a5564'); g.addColorStop(1, '#161b22'); }
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(210, 220, 230, 0.35)';
      ctx.stroke();
      const cracked = a.ore < a.max * 0.5;
      ctx.strokeStyle = cracked ? 'rgba(255, 140, 90, 0.9)' : a.kind === 'ice' ? 'rgba(150, 230, 255, 0.75)' : 'rgba(240, 180, 100, 0.8)';
      ctx.lineWidth = Math.max(1, s * 0.045);
      ctx.beginPath();
      const cx = p.x + s / 2;
      const cy = p.y + s / 2;
      ctx.moveTo(cx - rad * 0.4, cy + rad * 0.05);
      ctx.lineTo(cx, cy - rad * 0.2);
      ctx.lineTo(cx + rad * 0.32, cy + rad * 0.12);
      if (cracked) {
        ctx.moveTo(cx - rad * 0.1, cy - rad * 0.15);
        ctx.lineTo(cx + rad * 0.05, cy + rad * 0.28);
      }
      ctx.stroke();
      if (a.split && opts.vfx !== 'off') {
        ctx.globalAlpha = 0.7;
        ctx.fillStyle = '#9aa4ae';
        ctx.fillRect(cx + rad * 0.45, cy - rad * 0.2, s * 0.08, s * 0.06);
        ctx.globalAlpha = 1;
      }
    }
  }

  private drawReactor(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    const p = this.toScreen(cam, CONFIG.grid.rx, CONFIG.grid.ry);
    const s = cam.zoom * 2;
    const pulse = opts.motion === 'reduced' ? 0.6 : 0.45 + Math.sin(opts.time * 0.003) * 0.55;
    ctx.save();
    ctx.translate(p.x, p.y);
    round(ctx, s * 0.08, s * 0.08, s * 0.84, s * 0.84, s * 0.08);
    const g = ctx.createLinearGradient(0, 0, s, s);
    g.addColorStop(0, '#c5d0dc');
    g.addColorStop(0.35, '#5c6978');
    g.addColorStop(1, '#1a212b');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(230, 240, 248, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(20, 24, 30, 0.65)';
    ctx.strokeRect(s * 0.18, s * 0.18, s * 0.64, s * 0.12);
    ctx.strokeRect(s * 0.18, s * 0.7, s * 0.64, s * 0.1);
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.28, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(92, 225, 255, ${0.35 + pulse * 0.45})`;
    ctx.lineWidth = 3;
    ctx.setLineDash(opts.motion === 'reduced' ? [] : [8, 6]);
    ctx.lineDashOffset = opts.motion === 'reduced' ? 0 : -opts.time * 0.04;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.16, 0, Math.PI * 2);
    const core = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s * 0.18);
    const glow = world.cosmetic === 'cyan' ? '#d8fbff' : world.cosmetic === 'violet' ? '#f0e6ff' : '#fff6d8';
    const mid = world.cosmetic === 'cyan' ? CYAN : world.cosmetic === 'violet' ? VIOLET : AMBER;
    core.addColorStop(0, glow);
    core.addColorStop(0.5, mid);
    core.addColorStop(1, 'rgba(92, 225, 255, 0.05)');
    ctx.fillStyle = core;
    ctx.fill();
    if (world.hull < world.hullMax * 0.55) {
      ctx.strokeStyle = 'rgba(255, 109, 92, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(s * 0.28, s * 0.34);
      ctx.lineTo(s * 0.46, s * 0.58);
      ctx.lineTo(s * 0.66, s * 0.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  private stateOf(m: Machine): 'work' | 'idle' | 'dark' {
    if (m.stunned > 0 || (m.latch && m.kind !== 'turret')) return 'dark';
    if (m.worked || m.kind === 'solar' || m.kind === 'capacitor') return m.worked || m.kind === 'solar' ? 'work' : 'idle';
    return 'idle';
  }

  private drawMachine(ctx: CanvasRenderingContext2D, world: World, cam: Camera, m: Machine, opts: PaintOpts, ghost: boolean) {
    const p = this.toScreen(cam, m.x, m.y);
    const age = world.time - m.born;
    const pop = opts.motion === 'reduced' ? 1 : Math.min(1, Math.max(0, age) / 0.32);
    const scale = ghost ? 1 : 0.35 + 0.65 * (Number.isFinite(pop) ? pop : 1);
    ctx.save();
    ctx.translate(p.x + cam.zoom / 2, p.y + cam.zoom / 2);
    ctx.scale(scale, scale);
    ctx.translate(-cam.zoom / 2, -cam.zoom / 2);
    const state = ghost ? 'idle' : this.stateOf(m);
    if (state === 'dark') ctx.globalAlpha = 0.5;
    if (ghost) ctx.globalAlpha = opts.placeOk ? 0.7 : 0.4;
    this.sprite(ctx, m, 0, 0, cam.zoom, opts.time, opts.motion === 'reduced', state);
    if (!ghost && pop < 1 && opts.vfx !== 'off') {
      ctx.globalAlpha = 1 - pop;
      ctx.strokeStyle = CYAN;
      ctx.lineWidth = 2;
      ctx.strokeRect(4, 4, cam.zoom - 8, cam.zoom - 8);
    }
    ctx.restore();
  }

  private sprite(ctx: CanvasRenderingContext2D, m: Machine, x: number, y: number, s: number, time: number, still: boolean, state: 'work' | 'idle' | 'dark') {
    const spin = still || state === 'dark' ? 0 : time * (state === 'work' ? 0.008 : 0.002);
    const glowA = state === 'work' ? 1 : state === 'idle' ? 0.45 : 0.15;
    plate(ctx, x + s * 0.08, y + s * 0.1, s * 0.84, s * 0.8);
    tierMarks(ctx, x, y, s, m.level);
    if (m.kind === 'laser') this.drawLaser(ctx, x, y, s, m, spin, glowA, state);
    else if (m.kind === 'refinery') this.drawRefinery(ctx, x, y, s, spin, glowA, state);
    else if (m.kind === 'solar') this.drawSolar(ctx, x, y, s, spin, glowA);
    else if (m.kind === 'capacitor') this.drawCap(ctx, x, y, s, glowA, state);
    else if (m.kind === 'lab') this.drawLab(ctx, x, y, s, spin, glowA);
    else if (m.kind === 'turret') this.drawTurret(ctx, x, y, s, m, glowA);
    else if (m.kind === 'bay') this.drawBay(ctx, x, y, s, spin, glowA);
    else if (m.kind === 'fab') this.drawFab(ctx, x, y, s, spin, glowA, state);
    else if (m.kind === 'amp') this.drawAmp(ctx, x, y, s, spin, glowA);
    else if (m.kind === 'repair') this.drawRepair(ctx, x, y, s, glowA, state);
    else if (m.kind === 'convert') this.drawConvert(ctx, x, y, s, spin, glowA);
    else this.drawRelay(ctx, x, y, s, spin, glowA);
  }

  private drawLaser(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, m: Machine, spin: number, glow: number, state: string) {
    ctx.save();
    ctx.translate(x + s * 0.42, y + s * 0.55);
    ctx.rotate(m.angle || -0.2);
    metal(ctx, 0, -s * 0.12, s * 0.52, s * 0.24, 3);
    ctx.fillStyle = '#121820';
    ctx.fillRect(s * 0.28, -s * 0.05, s * 0.22, s * 0.1);
    ctx.fillStyle = `rgba(92, 225, 255, ${glow})`;
    ctx.beginPath();
    ctx.arc(s * 0.5, 0, s * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = AMBER;
    ctx.fillRect(x + s * 0.16, y + s * 0.62, s * 0.16, s * 0.1);
    if (state === 'work' && spin) {
      ctx.strokeStyle = 'rgba(240, 180, 90, 0.7)';
      ctx.beginPath();
      ctx.arc(x + s * 0.24, y + s * 0.4, s * 0.06, spin, spin + 1.4);
      ctx.stroke();
    }
  }

  private drawRefinery(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, spin: number, glow: number, state: string) {
    metal(ctx, x + s * 0.18, y + s * 0.38, s * 0.64, s * 0.4, 4);
    ctx.fillStyle = '#242c36';
    ctx.fillRect(x + s * 0.28, y + s * 0.18, s * 0.12, s * 0.24);
    ctx.fillRect(x + s * 0.58, y + s * 0.14, s * 0.12, s * 0.28);
    ctx.fillStyle = `rgba(240, 163, 90, ${0.35 + glow * 0.55})`;
    ctx.fillRect(x + s * 0.36, y + s * 0.48, s * 0.28, s * 0.18);
    if (state === 'work') {
      ctx.fillStyle = `rgba(255, 220, 160, ${0.3 + Math.sin(spin * 40) * 0.2})`;
      ctx.fillRect(x + s * 0.3, y + s * 0.12, s * 0.08, s * 0.08);
      ctx.fillRect(x + s * 0.6, y + s * 0.08, s * 0.08, s * 0.08);
    }
  }

  private drawSolar(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, spin: number, glow: number) {
    ctx.fillStyle = '#141c26';
    ctx.fillRect(x + s * 0.1, y + s * 0.22, s * 0.8, s * 0.5);
    ctx.strokeStyle = '#d5dee8';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x + s * 0.1, y + s * 0.22, s * 0.8, s * 0.5);
    ctx.strokeStyle = `rgba(92, 225, 255, ${0.4 + glow * 0.5})`;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      ctx.moveTo(x + s * 0.18 + i * s * 0.14, y + s * 0.28);
      ctx.lineTo(x + s * 0.26 + i * s * 0.14, y + s * 0.66);
    }
    ctx.stroke();
    ctx.save();
    ctx.translate(x + s * 0.5, y + s * 0.18);
    ctx.rotate(spin);
    ctx.fillStyle = CYAN;
    ctx.fillRect(-1, -s * 0.08, 2, s * 0.08);
    ctx.restore();
  }

  private drawCap(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, glow: number, state: string) {
    metal(ctx, x + s * 0.3, y + s * 0.18, s * 0.4, s * 0.64, s * 0.18);
    ctx.strokeStyle = `rgba(92, 225, 255, ${0.3 + glow * 0.7})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + s * 0.5, y + s * 0.26);
    ctx.lineTo(x + s * 0.5, y + s * 0.74);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(200, 220, 230, 0.55)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) ctx.strokeRect(x + s * 0.36, y + s * (0.32 + i * 0.14), s * 0.28, s * 0.08);
    if (state !== 'dark') {
      ctx.fillStyle = `rgba(180, 245, 255, ${glow})`;
      ctx.beginPath();
      ctx.arc(x + s * 0.5, y + s * 0.22, s * 0.04, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawLab(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, spin: number, glow: number) {
    metal(ctx, x + s * 0.16, y + s * 0.48, s * 0.68, s * 0.32, 3);
    ctx.fillStyle = '#243240';
    ctx.beginPath();
    ctx.arc(x + s * 0.46, y + s * 0.5, s * 0.2, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = `rgba(195, 179, 255, ${0.4 + glow * 0.6})`;
    ctx.stroke();
    ctx.save();
    ctx.translate(x + s * 0.72, y + s * 0.36);
    ctx.rotate(spin * 2);
    ctx.strokeStyle = CYAN;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(s * 0.16, -s * 0.08);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s * 0.18, -s * 0.1, s * 0.04, 0, Math.PI * 2);
    ctx.fillStyle = VIOLET;
    ctx.fill();
    ctx.restore();
  }

  private drawTurret(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, m: Machine, glow: number) {
    ctx.beginPath();
    ctx.fillStyle = '#303a46';
    ctx.arc(x + s * 0.5, y + s * 0.58, s * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d5dee6';
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.4;
      ctx.fillStyle = '#9aa6b2';
      ctx.fillRect(x + s * 0.5 + Math.cos(a) * s * 0.18 - 1.5, y + s * 0.58 + Math.sin(a) * s * 0.18 - 1.5, 3, 3);
    }
    ctx.save();
    ctx.translate(x + s * 0.5, y + s * 0.58);
    ctx.rotate(m.angle || 0);
    ctx.fillStyle = '#121820';
    ctx.fillRect(0, -s * 0.06, s * 0.36, s * 0.045);
    ctx.fillRect(0, s * 0.02, s * 0.36, s * 0.045);
    ctx.fillStyle = `rgba(255, 109, 92, ${0.4 + glow * 0.6})`;
    ctx.fillRect(s * 0.3, -s * 0.02, s * 0.06, s * 0.04);
    ctx.restore();
  }

  private drawBay(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, spin: number, glow: number) {
    metal(ctx, x + s * 0.16, y + s * 0.4, s * 0.68, s * 0.38, 4);
    ctx.strokeStyle = `rgba(92, 225, 255, ${0.35 + glow * 0.6})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x + s * 0.5, y + s * 0.42, s * 0.2, spin, spin + Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + s * 0.5, y + s * 0.42, s * 0.08, 0, Math.PI * 2);
    ctx.fillStyle = CYAN;
    ctx.fill();
  }

  private drawFab(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, spin: number, glow: number, state: string) {
    metal(ctx, x + s * 0.14, y + s * 0.32, s * 0.72, s * 0.46, 3);
    const h = state === 'work' ? s * (0.12 + (Math.sin(spin * 30) * 0.5 + 0.5) * 0.12) : s * 0.1;
    ctx.fillStyle = `rgba(240, 163, 90, ${0.4 + glow * 0.5})`;
    ctx.fillRect(x + s * 0.34, y + s * 0.46, s * 0.32, h);
    ctx.strokeStyle = '#dfe6ee';
    ctx.strokeRect(x + s * 0.22, y + s * 0.22, s * 0.2, s * 0.14);
    ctx.strokeRect(x + s * 0.56, y + s * 0.22, s * 0.2, s * 0.14);
  }

  private drawAmp(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, spin: number, glow: number) {
    metal(ctx, x + s * 0.4, y + s * 0.28, s * 0.2, s * 0.52, 2);
    ctx.strokeStyle = `rgba(92, 225, 255, ${0.4 + glow * 0.6})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x + s * 0.5, y + s * 0.26, s * 0.18, spin, spin + 2.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + s * 0.5, y + s * 0.26, s * 0.1, spin + 1, spin + 2.4);
    ctx.stroke();
  }

  private drawRepair(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, glow: number, state: string) {
    metal(ctx, x + s * 0.18, y + s * 0.36, s * 0.64, s * 0.4, 3);
    ctx.strokeStyle = `rgba(150, 255, 180, ${0.35 + glow * 0.65})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + s * 0.5, y + s * 0.42);
    ctx.lineTo(x + s * 0.5, y + s * 0.68);
    ctx.moveTo(x + s * 0.36, y + s * 0.55);
    ctx.lineTo(x + s * 0.64, y + s * 0.55);
    ctx.stroke();
    if (state === 'work') {
      ctx.globalAlpha = 0.35 + glow * 0.3;
      ctx.strokeRect(x + s * 0.22, y + s * 0.4, s * 0.56, s * 0.32);
      ctx.globalAlpha = 1;
    }
  }

  private drawConvert(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, spin: number, glow: number) {
    metal(ctx, x + s * 0.12, y + s * 0.34, s * 0.34, s * 0.4, 3);
    metal(ctx, x + s * 0.54, y + s * 0.34, s * 0.34, s * 0.4, 3);
    ctx.fillStyle = `rgba(240, 163, 90, ${glow})`;
    ctx.fillRect(x + s * 0.22, y + s * 0.48, s * 0.14, s * 0.12);
    ctx.fillStyle = `rgba(92, 225, 255, ${glow})`;
    ctx.fillRect(x + s * 0.64, y + s * 0.48, s * 0.14, s * 0.12);
    ctx.save();
    ctx.translate(x + s * 0.5, y + s * 0.54);
    ctx.rotate(spin * 3);
    ctx.strokeStyle = '#e8eef4';
    ctx.beginPath();
    ctx.moveTo(-s * 0.08, 0);
    ctx.lineTo(s * 0.08, 0);
    ctx.moveTo(s * 0.04, -s * 0.04);
    ctx.lineTo(s * 0.08, 0);
    ctx.lineTo(s * 0.04, s * 0.04);
    ctx.stroke();
    ctx.restore();
  }

  private drawRelay(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, spin: number, glow: number) {
    metal(ctx, x + s * 0.28, y + s * 0.28, s * 0.44, s * 0.44, s * 0.2);
    ctx.strokeStyle = `rgba(195, 179, 255, ${0.4 + glow * 0.6})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x + s * 0.5, y + s * 0.5, s * 0.12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + s * 0.5, y + s * 0.5, s * 0.22, spin, spin + 1.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + s * 0.5, y + s * 0.5, s * 0.22, spin + Math.PI, spin + Math.PI + 1.1);
    ctx.stroke();
  }

  private drawLinks(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    if (opts.vfx === 'off') return;
    const core = reactorCenter();
    ctx.save();
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 7]);
    ctx.lineDashOffset = opts.motion === 'reduced' ? 0 : -opts.time * 0.05;
    let drawn = 0;
    for (const m of world.machines) {
      if (drawn > 48) break;
      if (m.kind !== 'solar' && m.kind !== 'capacitor' && m.kind !== 'bay' && m.kind !== 'laser') continue;
      let tx = core.x;
      let ty = core.y;
      let best = 1e9;
      const prefer = m.kind === 'laser' || m.kind === 'bay' ? 'refinery' : 'capacitor';
      for (const c of world.machines) {
        if (c.kind !== prefer && !(m.kind === 'capacitor' && c.kind === 'capacitor')) continue;
        const d = Math.hypot(c.x - m.x, c.y - m.y);
        if (d > 0 && d < best) { best = d; tx = c.x + 0.5; ty = c.y + 0.5; }
      }
      if (Math.hypot(tx - (m.x + 0.5), ty - (m.y + 0.5)) > 9) continue;
      const a = this.toScreen(cam, m.x + 0.5, m.y + 0.5);
      const b = this.toScreen(cam, tx, ty);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 - cam.zoom * 0.35;
      const matter = m.kind === 'laser' || m.kind === 'bay';
      ctx.strokeStyle = matter ? 'rgba(240, 176, 96, 0.45)' : 'rgba(92, 225, 255, 0.4)';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.stroke();
      const count = opts.vfx === 'low' ? 1 : 2;
      for (let i = 0; i < count; i++) {
        const t = ((opts.time * 0.00035) + m.id * 0.13 + i * 0.45) % 1;
        const u = 1 - t;
        const px = u * u * a.x + 2 * u * t * mx + t * t * b.x;
        const py = u * u * a.y + 2 * u * t * my + t * t * b.y;
        ctx.fillStyle = matter ? AMBER : CYAN;
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      drawn++;
    }
    ctx.restore();
  }

  private drawDrones(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    for (const d of world.drones) {
      const p = this.toScreen(cam, d.x, d.y);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(d.ty - d.y, d.tx - d.x));
      ctx.fillStyle = '#2a3440';
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-6, 5);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-6, -5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = d.carry > 0.2 ? AMBER : CYAN;
      ctx.stroke();
      if (opts.vfx !== 'off' && opts.motion !== 'reduced') {
        ctx.strokeStyle = 'rgba(92, 225, 255, 0.5)';
        ctx.beginPath();
        ctx.arc(0, 0, 7 + (opts.time * 0.02 + d.id) % 4, 0, Math.PI * 1.2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawBeams(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    for (const m of world.machines) {
      if (m.kind !== 'laser' || m.targetX < 0) continue;
      const a = this.toScreen(cam, m.x + 0.5, m.y + 0.5);
      const b = this.toScreen(cam, m.targetX, m.targetY);
      ctx.strokeStyle = m.worked ? 'rgba(255, 196, 120, 0.95)' : 'rgba(255, 196, 120, 0.25)';
      ctx.lineWidth = m.worked ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      if (m.worked && opts.vfx !== 'off') {
        const t = (opts.time * 0.002) % 1;
        ctx.fillStyle = '#fff2d0';
        ctx.beginPath();
        ctx.arc(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawLights(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    if (!this.glow) {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const g = c.getContext('2d');
      if (g) {
        const rad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
        rad.addColorStop(0, 'rgba(255,255,255,0.9)');
        rad.addColorStop(0.4, 'rgba(255,255,255,0.25)');
        rad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = rad;
        g.fillRect(0, 0, 64, 64);
      }
      this.glow = c;
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const blob = (wx: number, wy: number, radius: number, color: string, alpha: number) => {
      const p = this.toScreen(cam, wx, wy);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
    };
    const core = reactorCenter();
    const pulse = opts.motion === 'reduced' ? 0.22 : 0.16 + Math.sin(opts.time * 0.003) * 0.08;
    blob(core.x, core.y, cam.zoom * 1.6, world.cosmetic === 'violet' ? VIOLET : world.cosmetic === 'cyan' ? CYAN : AMBER, pulse);
    if (opts.vfx === 'full') {
      let n = 0;
      for (const m of world.machines) {
        if (n > 28) break;
        if (m.kind === 'solar' || m.kind === 'capacitor' || (m.worked && (m.kind === 'laser' || m.kind === 'lab' || m.kind === 'relay'))) {
          const col = m.kind === 'laser' ? AMBER : m.kind === 'lab' || m.kind === 'relay' ? VIOLET : CYAN;
          blob(m.x + 0.5, m.y + 0.5, cam.zoom * 0.7, col, m.worked ? 0.16 : 0.08);
          n++;
        }
      }
    }
    for (const f of this.flashes) blob(f.x, f.y, cam.zoom * (0.4 + (1 - f.life) * 1.2), f.color, f.life * 0.45);
    ctx.restore();
  }

  private drawThreats(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    for (const t of world.threats) {
      const p = this.toScreen(cam, t.x, t.y);
      if (t.kind === 'drifter' || t.kind === 'splitter') {
        ctx.save();
        ctx.translate(p.x, p.y);
        if (opts.motion !== 'reduced') ctx.rotate(t.age * (t.kind === 'splitter' ? 0.6 : 1));
        ctx.beginPath();
        const r = cam.zoom * (t.kind === 'splitter' ? 0.34 : 0.26);
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.8, -r * 0.1);
        ctx.lineTo(r * 0.4, r * 0.85);
        ctx.lineTo(-r * 0.7, r * 0.55);
        ctx.closePath();
        ctx.fillStyle = t.kind === 'splitter' ? '#4a342c' : '#3a2a28';
        ctx.fill();
        ctx.strokeStyle = t.kind === 'splitter' ? '#e0a070' : DANGER;
        ctx.stroke();
        ctx.restore();
      } else if (t.kind === 'siphon') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(t.angle);
        ctx.beginPath();
        ctx.moveTo(cam.zoom * 0.3, 0);
        ctx.lineTo(-cam.zoom * 0.18, cam.zoom * 0.14);
        ctx.lineTo(-cam.zoom * 0.08, 0);
        ctx.lineTo(-cam.zoom * 0.18, -cam.zoom * 0.14);
        ctx.closePath();
        ctx.fillStyle = '#2a2140';
        ctx.fill();
        ctx.strokeStyle = VIOLET;
        ctx.stroke();
        ctx.restore();
      } else if (t.kind === 'wisp') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, cam.zoom * 0.16, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(92, 225, 255, 0.35)';
        ctx.fill();
        ctx.strokeStyle = CYAN;
        ctx.stroke();
      } else if (t.kind === 'burster') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, cam.zoom * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = '#5a241c';
        ctx.fill();
        ctx.strokeStyle = DANGER;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(p.x, p.y, cam.zoom * 0.08, 0, Math.PI * 2);
        ctx.fillStyle = AMBER;
        ctx.fill();
      } else if (t.kind === 'bolt') {
        ctx.strokeStyle = AMBER;
        ctx.lineWidth = 2;
        const core = reactorCenter();
        const dir = Math.atan2(core.y - t.y, core.x - t.x);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(dir) * 16, p.y - Math.sin(dir) * 16);
        ctx.stroke();
      } else {
        const rad = cam.zoom * 1.45;
        ctx.save();
        ctx.translate(p.x, p.y);
        if (opts.motion !== 'reduced') ctx.rotate(t.angle);
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(240, 163, 90, 0.9)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          ctx.moveTo(Math.cos(a) * rad * 0.4, Math.sin(a) * rad * 0.4);
          ctx.lineTo(Math.cos(a) * rad * 1.15, Math.sin(a) * rad * 1.15);
        }
        ctx.strokeStyle = '#b7c2ce';
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = t.hp < t.maxHp * 0.5 ? DANGER : AMBER;
        ctx.fill();
        ctx.restore();
        const ratio = Math.max(0, t.hp / t.maxHp);
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(p.x - rad, p.y + rad + 8, rad * 2, 5);
        ctx.fillStyle = AMBER;
        ctx.fillRect(p.x - rad, p.y + rad + 8, rad * 2 * ratio, 5);
      }
    }
  }

  private drawMotes(ctx: CanvasRenderingContext2D, cam: Camera, opts: PaintOpts) {
    for (const m of this.motes) {
      const p = this.toScreen(cam, m.x, m.y);
      ctx.globalAlpha = Math.max(0, m.life / m.max);
      ctx.strokeStyle = m.color;
      ctx.fillStyle = m.color;
      if (m.kind === 'ring') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, m.r * (1.2 - m.life / m.max) * 3, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    void opts;
  }

  private drawGhost(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    if (opts.tool === 'select') return;
    const m: Machine = {
      id: 0, kind: opts.tool, x: opts.hoverX, y: opts.hoverY, level: 1, stunned: 0, worked: false,
      born: world.time, cool: 0, targetX: -1, targetY: -1, angle: 0, latch: 0,
    };
    this.drawMachine(ctx, world, cam, m, opts, true);
    if (opts.tool === 'laser' || opts.tool === 'turret' || opts.tool === 'bay') {
      const range = opts.tool === 'laser' ? CONFIG.laser.range : opts.tool === 'bay' ? 6 : CONFIG.turret.range;
      const p = this.toScreen(cam, opts.hoverX + 0.5, opts.hoverY + 0.5);
      ctx.beginPath();
      ctx.arc(p.x, p.y, range * cam.zoom, 0, Math.PI * 2);
      ctx.strokeStyle = opts.placeOk ? 'rgba(92, 225, 255, 0.35)' : 'rgba(255, 109, 92, 0.4)';
      ctx.stroke();
    }
  }

  private drawSelection(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    const mark = (x: number, y: number, w: number, h: number) => {
      const p = this.toScreen(cam, x, y);
      const s = cam.zoom;
      ctx.strokeStyle = CYAN;
      ctx.lineWidth = 1.6;
      const len = Math.max(7, s * 0.22);
      const x0 = p.x + 2;
      const y0 = p.y + 2;
      const x1 = p.x + s * w - 2;
      const y1 = p.y + s * h - 2;
      ctx.beginPath();
      ctx.moveTo(x0, y0 + len); ctx.lineTo(x0, y0); ctx.lineTo(x0 + len, y0);
      ctx.moveTo(x1 - len, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + len);
      ctx.moveTo(x0, y1 - len); ctx.lineTo(x0, y1); ctx.lineTo(x0 + len, y1);
      ctx.moveTo(x1 - len, y1); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 - len);
      ctx.stroke();
    };
    const sel = opts.selected;
    if (sel.kind === 'machine') {
      const m = world.machines.find((mm) => mm.id === sel.id);
      if (m) mark(m.x, m.y, 1, 1);
    } else if (sel.kind === 'asteroid' && sel.x !== undefined && sel.y !== undefined) mark(sel.x, sel.y, 1, 1);
    else if (sel.kind === 'reactor') mark(CONFIG.grid.rx, CONFIG.grid.ry, 2, 2);
    if (opts.hover && opts.tool === 'select') {
      const p = this.toScreen(cam, opts.hoverX, opts.hoverY);
      ctx.strokeStyle = 'rgba(180, 210, 220, 0.35)';
      ctx.strokeRect(p.x + 1, p.y + 1, cam.zoom - 2, cam.zoom - 2);
    }
  }

  private drawArrows(ctx: CanvasRenderingContext2D, world: World, cam: Camera) {
    const pad = 18;
    for (const t of world.threats) {
      const p = this.toScreen(cam, t.x, t.y);
      if (p.x > pad && p.y > pad && p.x < this.w - pad && p.y < this.h - pad) continue;
      const ang = Math.atan2(p.y - this.h / 2, p.x - this.w / 2);
      const x = Math.max(pad, Math.min(this.w - pad, p.x));
      const y = Math.max(pad + 56, Math.min(this.h - pad - 80, p.y));
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-6, 5);
      ctx.lineTo(-6, -5);
      ctx.closePath();
      ctx.fillStyle = t.kind === 'siphon' || t.kind === 'wisp' ? VIOLET : t.kind === 'guardian' ? AMBER : DANGER;
      ctx.fill();
      ctx.restore();
    }
  }

  private drawStormWarn(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    const alpha = opts.motion === 'reduced' ? 0.28 : 0.16 + Math.sin(opts.time * 0.01) * 0.1;
    const core = this.toScreen(cam, reactorCenter().x, reactorCenter().y);
    ctx.beginPath();
    ctx.arc(core.x, core.y, cam.zoom * 13, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(240, 163, 90, ${alpha})`;
    ctx.lineWidth = 10;
    ctx.stroke();
    void world;
  }

  private drawStormRing(ctx: CanvasRenderingContext2D, cam: Camera) {
    const core = this.toScreen(cam, reactorCenter().x, reactorCenter().y);
    ctx.beginPath();
    ctx.arc(core.x, core.y, cam.zoom * (2 + (1 - this.ring) * 12), 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(190, 230, 255, ${this.ring * 0.5})`;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function metal(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  round(ctx, x, y, w, h, r);
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#d5dee8');
  g.addColorStop(0.35, '#7d8b9a');
  g.addColorStop(0.7, '#3c4652');
  g.addColorStop(1, '#1c232c');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(236, 242, 248, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function plate(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = 'rgba(8, 12, 16, 0.35)';
  ctx.fillRect(x, y + h - 3, w, 3);
}

function tierMarks(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, level: number) {
  ctx.fillStyle = level >= 3 ? '#fff1c9' : AMBER;
  for (let i = 0; i < Math.min(3, level); i++) ctx.fillRect(x + s * 0.16 + i * s * 0.12, y + s * 0.82, s * 0.08, s * 0.05);
}

export function cellAt(cam: Camera, viewW: number, viewH: number, sx: number, sy: number): { x: number; y: number; wx: number; wy: number } {
  const wx = cam.x + (sx - viewW / 2) / cam.zoom;
  const wy = cam.y + (sy - viewH / 2) / cam.zoom;
  return { x: Math.floor(wx), y: Math.floor(wy), wx, wy };
}

export function isReactor(x: number, y: number): boolean {
  return isReactorCell(x, y);
}
