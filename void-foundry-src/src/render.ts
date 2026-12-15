import { CONFIG } from './config';
import type { MachineKind } from './types';
import { hash2 } from './rng';
import { isReactorCell, reactorCenter } from './grid';
import type { Machine, SimEvent, World } from './types';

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

interface Mote { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; r: number; }

const CYAN = '#5ce1ff';
const AMBER = '#f0a35a';
const VIOLET = '#c3b4ff';
const DANGER = '#ff6d5c';

export class Stage {
  private stars: HTMLCanvasElement | null = null;
  private vignette: HTMLCanvasElement | null = null;
  private motes: Mote[] = [];
  private ring = 0;
  private shake = 0;
  w = 1;
  h = 1;
  dpr = 1;

  resize(w: number, h: number, dpr: number) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.stars = null;
    this.vignette = null;
  }

  absorb(events: SimEvent[], vfx: PaintOpts['vfx'], motion: PaintOpts['motion']) {
    if (vfx === 'off') {
      for (const e of events) {
        if (e.type === 'hit' || e.type === 'lose') this.shake = motion === 'reduced' ? 0 : 5;
        if (e.type === 'storm' && e.text === 'Shard storm') this.ring = 1;
      }
      return;
    }
    const cap = vfx === 'low' ? 4 : 10;
    for (const e of events) {
      if (e.type === 'mine' && e.x2 !== undefined && e.y2 !== undefined) {
        for (let i = 0; i < (vfx === 'low' ? 2 : 4); i++) {
          this.motes.push({
            x: e.x2, y: e.y2,
            vx: (e.x - e.x2) * (0.4 + i * 0.15),
            vy: (e.y - e.y2) * (0.4 + i * 0.15),
            life: 0.45, max: 0.45, color: AMBER, r: 1.6,
          });
        }
      } else if (e.type === 'shot') {
        this.motes.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.12, max: 0.12, color: CYAN, r: 3 });
      } else if (e.type === 'place') {
        this.motes.push({ x: e.x + 0.5, y: e.y + 0.5, vx: 0, vy: 0, life: 0.35, max: 0.35, color: CYAN, r: 6 });
      } else if (e.type === 'hit' || e.type === 'lose') {
        this.shake = motion === 'reduced' ? 0 : 7;
      } else if (e.type === 'storm' && e.text === 'Shard storm') {
        this.ring = 1;
      }
      if (this.motes.length > 420) this.motes.splice(0, this.motes.length - 420);
      if (cap < 0) break;
    }
  }

  stepFx(dt: number, motion: PaintOpts['motion']) {
    this.shake = Math.max(0, this.shake - dt * 18);
    this.ring = Math.max(0, this.ring - dt * 0.7);
    const still = motion === 'reduced';
    for (const m of this.motes) {
      m.life -= dt;
      if (!still) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
      }
    }
    this.motes = this.motes.filter((m) => m.life > 0);
  }

  paint(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    const { w, h } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#070b12';
    ctx.fillRect(0, 0, w, h);
    this.drawStars(ctx, cam);
    if (this.shake > 0) {
      ctx.save();
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    this.drawGrid(ctx, cam, opts.tool !== 'select');
    this.drawAsteroids(ctx, world, cam);
    this.drawLinks(ctx, world, cam, opts);
    this.drawReactor(ctx, world, cam, opts);
    for (const m of world.machines) this.drawMachine(ctx, world, cam, m, opts, false);
    this.drawDrones(ctx, world, cam);
    this.drawBeams(ctx, world, cam, opts);
    this.drawThreats(ctx, world, cam, opts);
    this.drawMotes(ctx, cam);
    if (opts.tool !== 'select' && opts.hover) this.drawGhost(ctx, world, cam, opts);
    this.drawSelection(ctx, world, cam, opts);
    this.drawArrows(ctx, world, cam);
    if (world.storm.mode === 'telegraph') this.drawStormWarn(ctx, world, cam, opts);
    if (this.ring > 0 && opts.vfx !== 'off') this.drawStormRing(ctx, cam);
    if (this.shake > 0) ctx.restore();
    this.drawVignette(ctx);
    if (world.hull < world.hullMax * 0.35 && world.status === 'run') {
      ctx.fillStyle = `rgba(255, 80, 60, ${0.08 + (1 - world.hull / world.hullMax) * 0.12})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  icon(ctx: CanvasRenderingContext2D, kind: MachineKind, size: number) {
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#121820';
    ctx.fillRect(0, 0, size, size);
    const fake = { id: 0, kind, x: 0, y: 0, level: 1, stunned: 0, worked: true, born: 0, cool: 0, targetX: -1, targetY: -1, angle: -0.4, latch: 0 };
    this.sprite(ctx, fake, 4, 4, size - 8, 1, true);
  }

  private toScreen(cam: Camera, wx: number, wy: number) {
    return { x: this.w / 2 + (wx - cam.x) * cam.zoom, y: this.h / 2 + (wy - cam.y) * cam.zoom };
  }

  private drawStars(ctx: CanvasRenderingContext2D, cam: Camera) {
    if (!this.stars) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.floor(this.w));
      c.height = Math.max(1, Math.floor(this.h));
      const g = c.getContext('2d');
      if (!g) return;
      const neb = g.createRadialGradient(c.width * 0.7, c.height * 0.3, 20, c.width * 0.5, c.height * 0.4, c.width * 0.7);
      neb.addColorStop(0, 'rgba(18, 42, 68, 0.45)');
      neb.addColorStop(0.5, 'rgba(8, 16, 32, 0.2)');
      neb.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = neb;
      g.fillRect(0, 0, c.width, c.height);
      for (let i = 0; i < 180; i++) {
        const x = (hash2(i, 3) % c.width);
        const y = (hash2(i, 9) % c.height);
        const bright = hash2(i, 1) % 10;
        g.fillStyle = bright > 7 ? 'rgba(180, 220, 235, 0.75)' : 'rgba(140, 160, 180, 0.35)';
        g.fillRect(x, y, bright > 8 ? 2 : 1, bright > 8 ? 2 : 1);
      }
      this.stars = c;
    }
    const ox = ((cam.x * 8) % this.w + this.w) % this.w;
    const oy = ((cam.y * 8) % this.h + this.h) % this.h;
    ctx.drawImage(this.stars, -ox, -oy);
    ctx.drawImage(this.stars, this.w - ox, -oy);
    ctx.drawImage(this.stars, -ox, this.h - oy);
    ctx.drawImage(this.stars, this.w - ox, this.h - oy);
  }

  private drawVignette(ctx: CanvasRenderingContext2D) {
    if (!this.vignette) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.floor(this.w));
      c.height = Math.max(1, Math.floor(this.h));
      const g = c.getContext('2d');
      if (!g) return;
      const rad = g.createRadialGradient(c.width / 2, c.height / 2, c.height * 0.3, c.width / 2, c.height / 2, c.height * 0.75);
      rad.addColorStop(0, 'rgba(0,0,0,0)');
      rad.addColorStop(1, 'rgba(0,0,0,0.45)');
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
    ctx.strokeStyle = strong ? 'rgba(140, 190, 210, 0.16)' : 'rgba(140, 170, 190, 0.05)';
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

  private drawAsteroids(ctx: CanvasRenderingContext2D, world: World, cam: Camera) {
    for (const a of world.asteroids) {
      if (a.ore <= 0) continue;
      const p = this.toScreen(cam, a.x + (a.ox ?? 0), a.y + (a.oy ?? 0));
      const s = cam.zoom;
      const h = hash2(a.x, a.y);
      const n = 6 + (h % 3);
      const rad = s * (0.38 + (h % 5) * 0.012) * (0.88 + a.ore / a.max * 0.12);
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + 0.2;
        const rr = rad * (0.8 + ((h >> (i % 6)) & 3) * 0.07);
        const x = p.x + s / 2 + Math.cos(ang) * rr;
        const y = p.y + s / 2 + Math.sin(ang) * rr * 0.9;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      const g = ctx.createLinearGradient(p.x, p.y, p.x + s, p.y + s);
      if (a.kind === 'ice') {
        g.addColorStop(0, '#2a4454');
        g.addColorStop(1, '#121820');
      } else if (a.kind === 'rich') {
        g.addColorStop(0, '#4a3b2c');
        g.addColorStop(1, '#1c1612');
      } else {
        g.addColorStop(0, '#343c4a');
        g.addColorStop(1, '#161b22');
      }
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(190, 210, 220, 0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.strokeStyle = a.ore < a.max * 0.45 ? 'rgba(255, 120, 80, 0.85)' : a.kind === 'ice' ? 'rgba(140, 220, 255, 0.7)' : 'rgba(240, 170, 90, 0.75)';
      ctx.lineWidth = Math.max(1, s * 0.04);
      const cx = p.x + s / 2;
      const cy = p.y + s / 2;
      ctx.moveTo(cx - rad * 0.35, cy);
      ctx.lineTo(cx + rad * 0.1, cy - rad * 0.15);
      ctx.lineTo(cx + rad * 0.28, cy + rad * 0.12);
      ctx.stroke();
    }
  }

  private drawReactor(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    const p = this.toScreen(cam, CONFIG.grid.rx, CONFIG.grid.ry);
    const s = cam.zoom * 2;
    const pulse = opts.motion === 'reduced' ? 0.5 : 0.5 + Math.sin(opts.time * 0.002) * 0.5;
    ctx.save();
    ctx.translate(p.x, p.y);
    round(ctx, s * 0.06, s * 0.06, s * 0.88, s * 0.88, s * 0.08);
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, '#8b97a6');
    g.addColorStop(0.45, '#3e4854');
    g.addColorStop(1, '#1c222b');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(210, 230, 240, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.28, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(92, 225, 255, ${0.35 + pulse * 0.4})`;
    ctx.lineWidth = 2;
    ctx.setLineDash(opts.motion === 'reduced' ? [] : [6, 5]);
    ctx.lineDashOffset = opts.motion === 'reduced' ? 0 : -opts.time * 0.02;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.14, 0, Math.PI * 2);
    const core = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s * 0.16);
    const glow = world.cosmetic === 'cyan' ? '#bff6ff' : world.cosmetic === 'violet' ? '#e4d6ff' : '#fff4d2';
    const mid = world.cosmetic === 'cyan' ? CYAN : world.cosmetic === 'violet' ? VIOLET : AMBER;
    core.addColorStop(0, glow);
    core.addColorStop(0.45, mid);
    core.addColorStop(1, 'rgba(92, 225, 255, 0.15)');
    ctx.fillStyle = core;
    ctx.fill();
    if (world.hull < world.hullMax * 0.5) {
      ctx.strokeStyle = 'rgba(255, 109, 92, 0.8)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(s * 0.3, s * 0.35);
      ctx.lineTo(s * 0.48, s * 0.55);
      ctx.lineTo(s * 0.62, s * 0.42);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawMachine(ctx: CanvasRenderingContext2D, world: World, cam: Camera, m: Machine, opts: PaintOpts, ghost: boolean) {
    const p = this.toScreen(cam, m.x, m.y);
    const born = opts.motion === 'reduced' ? 1 : Math.min(1, (world.time - m.born) / 0.28);
    const scale = ghost ? 1 : 0.55 + 0.45 * (Number.isFinite(born) ? born : 1);
    ctx.save();
    ctx.translate(p.x + cam.zoom / 2, p.y + cam.zoom / 2);
    ctx.scale(scale, scale);
    ctx.translate(-cam.zoom / 2, -cam.zoom / 2);
    if (!ghost && m.stunned > 0) ctx.globalAlpha = 0.45;
    if (ghost) ctx.globalAlpha = 0.55;
    this.sprite(ctx, m, 0, 0, cam.zoom, opts.time, opts.motion === 'reduced');
    ctx.restore();
  }

  private sprite(ctx: CanvasRenderingContext2D, m: Machine, x: number, y: number, s: number, time: number, still: boolean) {
    const pad = s * 0.14;
    const body = s - pad * 2;
    if (m.kind === 'laser') {
      metal(ctx, x + pad, y + s * 0.32, body, s * 0.36, 3);
      ctx.fillStyle = '#1b242e';
      ctx.fillRect(x + s * 0.55, y + s * 0.4, s * 0.32, s * 0.2);
      ctx.fillStyle = CYAN;
      ctx.beginPath();
      ctx.arc(x + s * 0.84, y + s * 0.5, s * 0.07, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = AMBER;
      ctx.fillRect(x + s * 0.22, y + s * 0.42, s * 0.12, s * 0.16);
    } else if (m.kind === 'refinery') {
      metal(ctx, x + pad, y + s * 0.28, body, s * 0.5, 4);
      ctx.fillStyle = '#222a33';
      ctx.fillRect(x + s * 0.28, y + s * 0.16, s * 0.12, s * 0.16);
      ctx.fillRect(x + s * 0.58, y + s * 0.12, s * 0.12, s * 0.2);
      ctx.fillStyle = `rgba(240, 163, 90, ${0.45 + (still ? 0 : Math.sin(time * 0.008) * 0.2)})`;
      ctx.fillRect(x + s * 0.38, y + s * 0.4, s * 0.24, s * 0.22);
    } else if (m.kind === 'solar') {
      ctx.fillStyle = '#1a222c';
      ctx.fillRect(x + s * 0.12, y + s * 0.22, s * 0.76, s * 0.5);
      ctx.strokeStyle = '#8ea0b0';
      ctx.strokeRect(x + s * 0.12, y + s * 0.22, s * 0.76, s * 0.5);
      ctx.strokeStyle = 'rgba(92, 225, 255, 0.65)';
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        ctx.moveTo(x + s * 0.2 + i * s * 0.16, y + s * 0.28);
        ctx.lineTo(x + s * 0.32 + i * s * 0.16, y + s * 0.64);
      }
      ctx.stroke();
    } else if (m.kind === 'capacitor') {
      metal(ctx, x + s * 0.3, y + s * 0.2, s * 0.4, s * 0.62, s * 0.2);
      ctx.strokeStyle = CYAN;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x + s * 0.5, y + s * 0.28);
      ctx.lineTo(x + s * 0.5, y + s * 0.72);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(180, 210, 220, 0.5)';
      ctx.strokeRect(x + s * 0.34, y + s * 0.34, s * 0.32, s * 0.1);
      ctx.strokeRect(x + s * 0.34, y + s * 0.52, s * 0.32, s * 0.1);
    } else if (m.kind === 'lab') {
      metal(ctx, x + pad, y + s * 0.4, body, s * 0.38, 3);
      ctx.beginPath();
      ctx.fillStyle = '#24303c';
      ctx.arc(x + s * 0.5, y + s * 0.42, s * 0.2, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = VIOLET;
      ctx.beginPath();
      ctx.arc(x + s * 0.5, y + s * 0.42, s * 0.2, Math.PI, 0);
      ctx.stroke();
      ctx.strokeStyle = CYAN;
      ctx.beginPath();
      ctx.moveTo(x + s * 0.68, y + s * 0.36);
      ctx.lineTo(x + s * 0.82, y + s * 0.22);
      ctx.stroke();
      ctx.fillStyle = VIOLET;
      ctx.beginPath();
      ctx.arc(x + s * 0.84, y + s * 0.2, s * 0.04, 0, Math.PI * 2);
      ctx.fill();
      if (!still && m.worked) {
        ctx.strokeStyle = CYAN;
        ctx.beginPath();
        ctx.arc(x + s * 0.5, y + s * 0.42, s * 0.12, time * 0.004, time * 0.004 + 1.2);
        ctx.stroke();
      }
    } else if (m.kind === 'bay') {
      metal(ctx, x + pad, y + s * 0.34, body, s * 0.4, 4);
      ctx.strokeStyle = CYAN;
      ctx.beginPath();
      ctx.arc(x + s * 0.5, y + s * 0.52, s * 0.16, still ? 0 : time * 0.005, (still ? 0 : time * 0.005) + Math.PI * 1.4);
      ctx.stroke();
    } else if (m.kind === 'fab') {
      metal(ctx, x + pad, y + s * 0.28, body, s * 0.48, 3);
      ctx.fillStyle = AMBER;
      ctx.fillRect(x + s * 0.38, y + s * 0.4, s * 0.24, still ? s * 0.16 : s * (0.1 + (Math.sin(time * 0.01) * 0.5 + 0.5) * 0.12));
    } else if (m.kind === 'amp') {
      metal(ctx, x + s * 0.38, y + s * 0.22, s * 0.24, s * 0.56, 2);
      ctx.strokeStyle = CYAN;
      ctx.beginPath();
      ctx.arc(x + s * 0.5, y + s * 0.28, s * 0.16, 0, Math.PI * 2);
      ctx.stroke();
    } else if (m.kind === 'repair') {
      metal(ctx, x + pad, y + s * 0.32, body, s * 0.4, 3);
      ctx.strokeStyle = '#9dffb0';
      ctx.beginPath();
      ctx.moveTo(x + s * 0.5, y + s * 0.38);
      ctx.lineTo(x + s * 0.5, y + s * 0.66);
      ctx.moveTo(x + s * 0.36, y + s * 0.52);
      ctx.lineTo(x + s * 0.64, y + s * 0.52);
      ctx.stroke();
    } else if (m.kind === 'convert') {
      metal(ctx, x + pad, y + s * 0.3, body * 0.45, s * 0.4, 3);
      metal(ctx, x + s * 0.48, y + s * 0.3, body * 0.45, s * 0.4, 3);
      ctx.fillStyle = AMBER;
      ctx.fillRect(x + s * 0.22, y + s * 0.44, s * 0.12, s * 0.12);
      ctx.fillStyle = CYAN;
      ctx.fillRect(x + s * 0.62, y + s * 0.44, s * 0.12, s * 0.12);
    } else if (m.kind === 'relay') {
      metal(ctx, x + s * 0.28, y + s * 0.28, s * 0.44, s * 0.44, s * 0.2);
      ctx.strokeStyle = VIOLET;
      ctx.beginPath();
      ctx.arc(x + s * 0.5, y + s * 0.5, s * 0.12, 0, Math.PI * 2);
      ctx.stroke();
      if (!still) {
        ctx.beginPath();
        ctx.arc(x + s * 0.5, y + s * 0.5, s * 0.22, time * 0.003, time * 0.003 + 0.8);
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.fillStyle = '#2a333e';
      ctx.arc(x + s * 0.5, y + s * 0.58, s * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#a8b6c4';
      ctx.stroke();
      ctx.save();
      ctx.translate(x + s * 0.5, y + s * 0.58);
      ctx.rotate(m.angle);
      ctx.fillStyle = '#1a212a';
      ctx.fillRect(0, -s * 0.05, s * 0.34, s * 0.05);
      ctx.fillRect(0, s * 0.02, s * 0.34, s * 0.05);
      ctx.restore();
      ctx.fillStyle = DANGER;
      ctx.fillRect(x + s * 0.42, y + s * 0.5, s * 0.16, s * 0.06);
    }
    if (m.level >= 2) {
      ctx.fillStyle = AMBER;
      ctx.fillRect(x + s * 0.18, y + s * 0.78, s * 0.1, s * 0.06);
    }
  }

  private drawLinks(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    if (opts.vfx === 'off') return;
    const core = reactorCenter();
    ctx.save();
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 6]);
    ctx.lineDashOffset = opts.motion === 'reduced' ? 0 : -opts.time * 0.03;
    for (const m of world.machines) {
      if (m.kind !== 'solar' && m.kind !== 'capacitor') continue;
      let tx = core.x;
      let ty = core.y;
      let best = 1e9;
      if (m.kind === 'solar') {
        for (const c of world.machines) {
          if (c.kind !== 'capacitor') continue;
          const d = Math.hypot(c.x - m.x, c.y - m.y);
          if (d < best) { best = d; tx = c.x + 0.5; ty = c.y + 0.5; }
        }
      }
      if (Math.hypot(tx - (m.x + 0.5), ty - (m.y + 0.5)) > 8) continue;
      const a = this.toScreen(cam, m.x + 0.5, m.y + 0.5);
      const b = this.toScreen(cam, tx, ty);
      ctx.strokeStyle = m.worked || m.kind === 'solar' || m.kind === 'capacitor' ? 'rgba(92, 225, 255, 0.28)' : 'rgba(92, 225, 255, 0.08)';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 - cam.zoom * 0.4;
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.stroke();
      const t = ((opts.time * 0.0004) + m.id * 0.17) % 1;
      const u = 1 - t;
      const px = u * u * a.x + 2 * u * t * mx + t * t * b.x;
      const py = u * u * a.y + 2 * u * t * my + t * t * b.y;
      ctx.fillStyle = m.kind === 'solar' ? CYAN : AMBER;
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawDrones(ctx: CanvasRenderingContext2D, world: World, cam: Camera) {
    for (const d of world.drones) {
      const p = this.toScreen(cam, d.x, d.y);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(d.ty - d.y, d.tx - d.x));
      ctx.fillStyle = d.carry > 0.2 ? AMBER : CYAN;
      ctx.beginPath();
      ctx.moveTo(7, 0);
      ctx.lineTo(-5, 4);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-5, -4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  private drawBeams(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    for (const m of world.machines) {
      if (m.kind !== 'laser' || m.targetX < 0) continue;
      const a = this.toScreen(cam, m.x + 0.5, m.y + 0.5);
      const b = this.toScreen(cam, m.targetX, m.targetY);
      ctx.strokeStyle = m.worked ? 'rgba(240, 180, 100, 0.85)' : 'rgba(240, 180, 100, 0.25)';
      ctx.lineWidth = m.worked ? 1.6 : 1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      if (m.worked && opts.vfx !== 'off') {
        ctx.fillStyle = AMBER;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawThreats(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    for (const t of world.threats) {
      const p = this.toScreen(cam, t.x, t.y);
      if (t.kind === 'drifter') {
        ctx.save();
        ctx.translate(p.x, p.y);
        if (opts.motion !== 'reduced') ctx.rotate(t.age);
        ctx.beginPath();
        ctx.moveTo(0, -cam.zoom * 0.28);
        ctx.lineTo(cam.zoom * 0.22, -cam.zoom * 0.05);
        ctx.lineTo(cam.zoom * 0.12, cam.zoom * 0.24);
        ctx.lineTo(-cam.zoom * 0.18, cam.zoom * 0.16);
        ctx.closePath();
        ctx.fillStyle = '#3a2a28';
        ctx.fill();
        ctx.strokeStyle = DANGER;
        ctx.stroke();
        ctx.restore();
      } else if (t.kind === 'siphon') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(t.angle);
        ctx.beginPath();
        ctx.moveTo(cam.zoom * 0.28, 0);
        ctx.lineTo(-cam.zoom * 0.16, cam.zoom * 0.14);
        ctx.lineTo(-cam.zoom * 0.08, 0);
        ctx.lineTo(-cam.zoom * 0.16, -cam.zoom * 0.14);
        ctx.closePath();
        ctx.fillStyle = '#2a2140';
        ctx.fill();
        ctx.strokeStyle = VIOLET;
        ctx.stroke();
        ctx.restore();
      } else if (t.kind === 'wisp' || t.kind === 'burster' || t.kind === 'splitter') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, t.kind === 'burster' ? cam.zoom * 0.22 : cam.zoom * 0.16, 0, Math.PI * 2);
        ctx.fillStyle = t.kind === 'wisp' ? CYAN : t.kind === 'burster' ? DANGER : '#c47a55';
        ctx.fill();
      } else if (t.kind === 'bolt') {
        ctx.strokeStyle = AMBER;
        ctx.lineWidth = 2;
        ctx.beginPath();
        const core = reactorCenter();
        const dir = Math.atan2(core.y - t.y, core.x - t.x);
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(dir) * 14, p.y - Math.sin(dir) * 14);
        ctx.stroke();
      } else {
        const rad = cam.zoom * 1.35;
        ctx.save();
        ctx.translate(p.x, p.y);
        if (opts.motion !== 'reduced') ctx.rotate(t.angle);
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(240, 163, 90, 0.85)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          ctx.moveTo(Math.cos(a) * rad * 0.45, Math.sin(a) * rad * 0.45);
          ctx.lineTo(Math.cos(a) * rad * 1.15, Math.sin(a) * rad * 1.15);
        }
        ctx.strokeStyle = '#8b97a6';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = t.hp < t.maxHp * 0.5 ? DANGER : AMBER;
        ctx.fill();
        ctx.restore();
        const ratio = Math.max(0, t.hp / t.maxHp);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(p.x - rad, p.y + rad + 6, rad * 2, 4);
        ctx.fillStyle = AMBER;
        ctx.fillRect(p.x - rad, p.y + rad + 6, rad * 2 * ratio, 4);
      }
    }
  }

  private drawMotes(ctx: CanvasRenderingContext2D, cam: Camera) {
    for (const m of this.motes) {
      const p = this.toScreen(cam, m.x, m.y);
      ctx.globalAlpha = Math.max(0, m.life / m.max);
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, m.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  private drawGhost(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    if (opts.tool === 'select') return;
    const m: Machine = {
      id: 0, kind: opts.tool, x: opts.hoverX, y: opts.hoverY, level: 1, stunned: 0, worked: false,
      born: world.time, cool: 0, targetX: -1, targetY: -1, angle: 0, latch: 0,
    };
    ctx.save();
    if (!opts.placeOk) {
      const p = this.toScreen(cam, opts.hoverX, opts.hoverY);
      ctx.strokeStyle = 'rgba(255, 109, 92, 0.8)';
      ctx.strokeRect(p.x + 2, p.y + 2, cam.zoom - 4, cam.zoom - 4);
    }
    this.drawMachine(ctx, world, cam, m, opts, true);
    if (opts.tool === 'laser' || opts.tool === 'turret') {
      const range = opts.tool === 'laser' ? CONFIG.laser.range : CONFIG.turret.range;
      const p = this.toScreen(cam, opts.hoverX + 0.5, opts.hoverY + 0.5);
      ctx.beginPath();
      ctx.arc(p.x, p.y, range * cam.zoom, 0, Math.PI * 2);
      ctx.strokeStyle = opts.placeOk ? 'rgba(92, 225, 255, 0.35)' : 'rgba(255, 109, 92, 0.35)';
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawSelection(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    const mark = (x: number, y: number, w: number, h: number) => {
      const p = this.toScreen(cam, x, y);
      const s = cam.zoom;
      ctx.strokeStyle = CYAN;
      ctx.lineWidth = 1.5;
      const len = Math.max(6, s * 0.22);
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
      const cx = this.w / 2;
      const cy = this.h / 2;
      const ang = Math.atan2(p.y - cy, p.x - cx);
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
      ctx.fillStyle = t.kind === 'siphon' ? VIOLET : t.kind === 'guardian' ? AMBER : DANGER;
      ctx.fill();
      ctx.restore();
    }
  }

  private drawStormWarn(ctx: CanvasRenderingContext2D, world: World, cam: Camera, opts: PaintOpts) {
    const alpha = opts.motion === 'reduced' ? 0.25 : 0.18 + Math.sin(opts.time * 0.01) * 0.1;
    const core = this.toScreen(cam, reactorCenter().x, reactorCenter().y);
    ctx.beginPath();
    ctx.arc(core.x, core.y, cam.zoom * 14, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(240, 163, 90, ${alpha})`;
    ctx.lineWidth = 8;
    ctx.stroke();
    void world;
  }

  private drawStormRing(ctx: CanvasRenderingContext2D, cam: Camera) {
    const core = this.toScreen(cam, reactorCenter().x, reactorCenter().y);
    ctx.beginPath();
    ctx.arc(core.x, core.y, cam.zoom * (2 + (1 - this.ring) * 12), 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(180, 220, 255, ${this.ring * 0.45})`;
    ctx.lineWidth = 2;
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
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#b4c0cc');
  g.addColorStop(0.42, '#667484');
  g.addColorStop(1, '#242b34');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(230, 240, 245, 0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function cellAt(cam: Camera, viewW: number, viewH: number, sx: number, sy: number): { x: number; y: number; wx: number; wy: number } {
  const wx = cam.x + (sx - viewW / 2) / cam.zoom;
  const wy = cam.y + (sy - viewH / 2) / cam.zoom;
  return { x: Math.floor(wx), y: Math.floor(wy), wx, wy };
}

export function isReactor(x: number, y: number): boolean {
  return isReactorCell(x, y);
}
