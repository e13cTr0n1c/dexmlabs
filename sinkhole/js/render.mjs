// 2.5D city and the swirling hole. All drawing is Canvas 2D, in world units.

import { skinById } from './data.mjs';

const PAL = [
  { front: '#f28b6a', side: '#c45a42', roof: '#8e4634', win: '#d7ecf8' },
  { front: '#ffd36b', side: '#d9a441', roof: '#b07f2a', win: '#fff4d4' },
  { front: '#7ec8e3', side: '#3e8eae', roof: '#2c6e8a', win: '#f4fbff' },
  { front: '#90d18a', side: '#4f9458', roof: '#3d7844', win: '#f3fff0' },
  { front: '#f3efe6', side: '#c9c2b4', roof: '#a39c90', win: '#8eb7d4' },
  { front: '#e38bba', side: '#b45a86', roof: '#8a3d68', win: '#fff0f6' },
  { front: '#c0a6ee', side: '#7d62b4', roof: '#624c90', win: '#f7f3ff' },
  { front: '#f0a36e', side: '#c46d3c', roof: '#8f512c', win: '#ffe8d2' }
];

const CAR = ['#e23b3b', '#3d7ee8', '#f4f4f6', '#2f9e6b', '#f08a24', '#6b5bd6', '#22262c', '#d4527a'];

function pal(o) {
  return PAL[o.variant % PAL.length];
}

export function render(ctx, state, opts) {
  const w = opts.w;
  const h = opts.h;
  const time = opts.time || 0;
  const dpr = opts.dpr || 1;
  const hole = state.hole;
  const view = opts.viewW || Math.max(210, hole.displayR * 8.2);
  const scale = w / view;
  const camX = opts.camX == null ? hole.x : opts.camX;
  const camY = opts.camY == null ? hole.y : opts.camY;
  const mag = state.shake || 0;
  const ox = Math.sin(time * 46) * mag * dpr;
  const oy = Math.cos(time * 39) * mag * dpr * 0.65;
  const px = 1 / scale;
  const city = state.city;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = city.ground;
  ctx.fillRect(0, 0, w, h);

  ctx.setTransform(scale, 0, 0, scale, w / 2 - camX * scale + ox, h / 2 - camY * scale + oy);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const viewW = view;
  const viewH = h / scale;
  const left = camX - viewW / 2 - 260;
  const right = camX + viewW / 2 + 260;
  const top = camY - viewH / 2 - 360;
  const bot = camY + viewH / 2 + 80;
  const see = (x, y, m = 0) => x + m > left && x - m < right && y + m > top && y - m < bot;

  drawGround(ctx, city, time, see);
  const drawables = [];
  for (const o of state.objects) {
    if (o.phase === 'fall') continue;
    if (!see(o.x, o.y, o.h + o.r)) continue;
    drawables.push(o);
  }
  drawables.sort((a, b) => a.y - b.y);
  for (const o of drawables) drawObject(ctx, o, px, time, false);

  const holes = state.rivals.filter((r) => r.down <= 0).slice().sort((a, b) => a.displayR - b.displayR);
  holes.push(hole);
  for (const h of holes) drawAbyss(ctx, h, time);
  for (const h of holes) drawFalls(ctx, state, h, px, time);
  const skin = skinById(state.skin);
  for (const h of holes) {
    const use = h.isPlayer ? skin : rivalSkin(h.colour);
    drawRim(ctx, h, use, time, h.isPlayer ? state.combo : 0, px);
  }
  drawPulses(ctx, state, skin, px);
  drawSparks(ctx, state);

  ctx.setTransform(dpr, 0, 0, dpr, ox, oy);
  const cssW = w / dpr;
  const cssH = h / dpr;
  ctx.font = '700 ' + Math.round(15 * Math.min(dpr, 2)) + 'px ui-sans-serif, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  for (const p of state.popups) {
    const sx = (p.x - camX) * scale / dpr + cssW / 2;
    const sy = (p.y - camY) * scale / dpr + cssH / 2;
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 0.3));
    ctx.strokeStyle = '#14120e';
    ctx.fillStyle = p.kind === 'hurt' ? '#ffb4a8' : p.kind === 'combo' ? skin.rim : '#fffaf2';
    ctx.strokeText(p.text, sx, sy);
    ctx.fillText(p.text, sx, sy);
  }
  ctx.globalAlpha = 1;
  if (view > 280) {
    ctx.font = '700 ' + Math.round(12) + 'px ui-monospace, monospace';
    for (const r of state.rivals) {
      if (r.down > 0) continue;
      if (r.displayR * scale < 16 * dpr) continue;
      const sx = (r.x - camX) * scale / dpr + cssW / 2;
      const sy = (r.y - camY) * scale / dpr + cssH / 2 - r.displayR * scale / dpr - 8;
      ctx.strokeStyle = '#14120e';
      ctx.fillStyle = '#fffaf2';
      ctx.strokeText(r.name, sx, sy);
      ctx.fillText(r.name, sx, sy);
    }
  }
  ctx.globalAlpha = 1;
}

function rivalSkin(colour) {
  return { rim: colour, deep: '#100c12', mid: '#2a2030', glow: colour, ink: '#fff' };
}

function drawGround(ctx, city, time, see) {
  const sun = ctx.createRadialGradient(city.world * 0.22, city.world * 0.18, 30, city.world * 0.3, city.world * 0.2, city.world * 0.75);
  sun.addColorStop(0, 'rgba(255, 236, 190, 0.55)');
  sun.addColorStop(1, 'rgba(255, 236, 190, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, city.world, city.world);

  for (const y of city.yards) {
    if (!see(y.x + y.w / 2, y.y + y.h / 2, y.w)) continue;
    ctx.fillStyle = '#ddd6cc';
    ctx.fillRect(y.x, y.y, y.w, y.h);
    ctx.strokeStyle = 'rgba(224, 168, 60, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(y.x + 8, y.y + 8, y.w - 16, y.h - 16);
    ctx.setLineDash([]);
  }
  for (const p of city.parks) {
    if (!see(p.x + p.w / 2, p.y + p.h / 2, p.w)) continue;
    round(ctx, p.x, p.y, p.w, p.h, 16);
    ctx.fillStyle = city.grass;
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (const b of p.blobs) {
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.rx, b.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#5aaa3c';
    for (const b of p.blobs) {
      ctx.beginPath();
      ctx.ellipse(b.x - 4, b.y - 3, b.rx * 0.55, b.ry * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (p.path) {
      ctx.strokeStyle = '#e4d2b0';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(p.path.x1, p.path.y1);
      ctx.lineTo(p.path.x2, p.path.y2);
      ctx.stroke();
    }
    if (p.pond) {
      ctx.fillStyle = '#8fd4ea';
      ctx.beginPath();
      ctx.ellipse(p.pond.x, p.pond.y, p.pond.rx, p.pond.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3aa8c8';
      ctx.beginPath();
      ctx.ellipse(p.pond.x - p.pond.rx * 0.1, p.pond.y - p.pond.ry * 0.08, p.pond.rx * 0.72, p.pond.ry * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(p.pond.x - p.pond.rx * 0.2, p.pond.y - p.pond.ry * 0.2, p.pond.rx * 0.28, p.pond.ry * 0.16, -0.4, 0, Math.PI * 1.4);
      ctx.stroke();
    }
  }
  for (const r of city.roads) {
    ctx.fillStyle = '#efe4d4';
    ctx.fillRect(r.x - 5, r.y - 5, r.w + 10, r.h + 10);
  }
  for (const r of city.roads) {
    ctx.fillStyle = city.asphalt;
    const inset = r.vertical ? { x: r.x + 7, y: r.y, w: r.w - 14, h: r.h } : { x: r.x, y: r.y + 7, w: r.w, h: r.h - 14 };
    ctx.fillRect(inset.x, inset.y, inset.w, inset.h);
  }
  ctx.strokeStyle = 'rgba(246, 230, 196, 0.9)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 9]);
  ctx.beginPath();
  for (const m of city.marks) {
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#fffaf3';
  const rw = city.road || 90;
  for (const c of city.crossings) {
    if (!see(c.x, c.y, 40)) continue;
    const span = Math.min(22, rw * 0.2);
    for (let i = -3; i <= 3; i++) {
      ctx.fillRect(c.x - span, c.y + i * 4.2 - 1, span * 2, 2);
    }
  }
  for (const water of city.waters) {
    const g = ctx.createLinearGradient(water.x, water.y, water.x, water.y + water.h);
    g.addColorStop(0, '#8fd0e6');
    g.addColorStop(0.2, city.water);
    g.addColorStop(1, '#1c7494');
    ctx.fillStyle = g;
    ctx.fillRect(water.x, water.y, water.w, water.h);
    ctx.fillStyle = '#e7d3b0';
    ctx.fillRect(water.x, water.y - 8, water.w, 10);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) {
      const y = water.y + 24 + i * 28;
      ctx.beginPath();
      for (let x = 0; x <= water.w; x += 28) {
        const yy = y + Math.sin(time * 1.4 + x * 0.02 + i) * 2.2;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const px = 80 + i * (water.w / 4);
      ctx.fillStyle = '#d7c4a4';
      ctx.fillRect(px, water.y, 16, 36);
      ctx.fillStyle = '#f4f7fb';
      ctx.beginPath();
      ctx.moveTo(px - 10, water.y + 34);
      ctx.lineTo(px + 8, water.y + 18);
      ctx.lineTo(px + 26, water.y + 34);
      ctx.fill();
    }
  }
}

function drawAbyss(ctx, hole, time) {
  const R = hole.displayR;
  ctx.save();
  ctx.translate(hole.x, hole.y);
  ctx.fillStyle = 'rgba(40, 24, 18, 0.22)';
  ctx.beginPath();
  ctx.ellipse(5, 7, R * 1.02, R * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(-R * 0.12, -R * 0.14, R * 0.08, 0, 0, R);
  g.addColorStop(0, '#1a1222');
  g.addColorStop(0.45, '#120c18');
  g.addColorStop(1, '#07060b');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = hole.invuln > 0 ? 0.35 + Math.sin(time * 24) * 0.15 : 0.55;
  ctx.strokeStyle = hole.colour || '#8b6cff';
  ctx.lineWidth = Math.max(1.6, R * 0.035);
  for (let i = 0; i < 3; i++) {
    const rot = time * 1.7 + i * (Math.PI * 2 / 3);
    ctx.beginPath();
    for (let a = 0.2; a < Math.PI * 3.1; a += 0.18) {
      const rad = R * (0.08 + (a / (Math.PI * 3.1)) * 0.78);
      const x = Math.cos(a + rot) * rad;
      const y = Math.sin(a + rot) * rad * 0.96;
      if (a === 0.2) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(hole.x, hole.y);
  const pit = ctx.createRadialGradient(0, 0, 1, 0, 0, R * 0.28);
  pit.addColorStop(0, '#050308');
  pit.addColorStop(1, 'rgba(8, 6, 12, 0)');
  ctx.fillStyle = pit;
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFalls(ctx, state, hole, px, time) {
  const mine = [];
  for (const o of state.objects) if (o.phase === 'fall' && o.eater === hole) mine.push(o);
  if (!mine.length) return;
  ctx.save();
  ctx.beginPath();
  ctx.arc(hole.x, hole.y, hole.displayR * 0.9, 0, Math.PI * 2);
  ctx.clip();
  for (const o of mine) {
    const sc = 1 - o.sink * 0.78;
    ctx.save();
    ctx.translate(hole.x, hole.y + o.sink * hole.displayR * 0.28);
    ctx.scale(sc, sc * (1 - o.sink * 0.25));
    ctx.translate(-hole.x, -hole.y);
    ctx.globalAlpha = 1 - o.sink * 0.2;
    drawObject(ctx, o, px, time, true);
    ctx.restore();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawRim(ctx, hole, skin, time, combo, px) {
  const R = hole.displayR;
  ctx.save();
  ctx.translate(hole.x, hole.y);
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(3 * px, R * 0.075);
  ctx.strokeStyle = skin.rim;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.9, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(px, R * 0.02);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.stroke();
  if (combo >= 2) {
    const aura = 1 + (combo % 4) * 0.15;
    ctx.globalAlpha = 0.45 + Math.sin(time * 8) * 0.15;
    ctx.beginPath();
    ctx.arc(0, 0, R + 4 + Math.sin(time * 7) * 2, 0, Math.PI * 2);
    ctx.lineWidth = 3 + Math.min(combo, 8) * 0.4;
    ctx.strokeStyle = skin.glow;
    ctx.stroke();
    ctx.globalAlpha = 0.2 * aura;
    ctx.beginPath();
    ctx.arc(0, 0, R + 10, 0, Math.PI * 2);
    ctx.lineWidth = 8;
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawPulses(ctx, state, skin, px) {
  for (const p of state.pulses) {
    const t = 1 - p.life / p.max;
    ctx.beginPath();
    ctx.arc(p.x, p.y, state.hole.displayR * (1 + t * 0.85), 0, Math.PI * 2);
    ctx.strokeStyle = skin.rim;
    ctx.globalAlpha = (1 - t) * 0.7;
    ctx.lineWidth = Math.max(2 * px, 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawSparks(ctx, state) {
  for (const s of state.sparks) {
    ctx.globalAlpha = Math.max(0, s.life / s.max);
    ctx.fillStyle = s.colour;
    ctx.fillRect(s.x, s.y, s.s, s.s);
  }
  ctx.globalAlpha = 1;
}

function drawObject(ctx, o, px, time, inner) {
  ctx.save();
  ctx.translate(o.x, o.y);
  if (!inner && o.wobble > 0) ctx.rotate(Math.sin(time * 26 + o.id) * o.wobble * 0.16);
  if (o.phase === 'pull' || o.phase === 'fall') ctx.rotate((o.tilt || 0) * (o.tiltSign || 1));
  if (o.group === 'vehicle') ctx.rotate(o.facing || 0);
  const fn = DRAW[o.kind] || DRAW.cone;
  fn(ctx, o, px, time);
  ctx.restore();
}

function shadow(ctx, rx, ry) {
  ctx.fillStyle = 'rgba(70, 46, 28, 0.16)';
  ctx.beginPath();
  ctx.ellipse(rx * 0.15, ry * 0.35, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function round(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function building(ctx, o, px, extras) {
  const w = o.r * 1.42;
  const d = o.r * 0.92;
  const h = o.h;
  const p = pal(o);
  const skew = d * 0.5;
  const rise = d * 0.36;
  shadow(ctx, w * 0.62, d * 0.28);
  ctx.beginPath();
  ctx.moveTo(w / 2, 0);
  ctx.lineTo(w / 2 + skew, -rise);
  ctx.lineTo(w / 2 + skew, -rise - h);
  ctx.lineTo(w / 2, -h);
  ctx.closePath();
  ctx.fillStyle = p.side;
  ctx.fill();
  ctx.fillStyle = p.front;
  ctx.fillRect(-w / 2, -h, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(-w / 2, -h, w, Math.min(7, h * 0.07));
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.fillRect(-w / 2, -6, w, 6);
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h);
  ctx.lineTo(w / 2, -h);
  ctx.lineTo(w / 2 + skew, -h - rise);
  ctx.lineTo(-w / 2 + skew, -h - rise);
  ctx.closePath();
  ctx.fillStyle = p.roof;
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h);
  ctx.lineTo(-w / 2 + skew, -h - rise);
  ctx.lineTo(w / 2 + skew, -h - rise);
  ctx.lineTo(w / 2, -h);
  ctx.closePath();
  ctx.fill();
  if (h > 24 && w * px > 2.2) {
    const cols = Math.max(2, Math.round(w / 12));
    const rows = Math.max(2, Math.round(h / 16));
    const gw = (w * 0.74) / cols;
    const gh = (h * 0.7) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lit = (o.id + r * 3 + c) % 6 !== 0;
        ctx.fillStyle = lit ? ((r + c + o.variant) % 4 === 0 ? '#ffe1a8' : p.win) : '#24303c';
        ctx.fillRect(-w * 0.37 + c * gw, -h * 0.84 + r * gh, gw * 0.52, gh * 0.58);
      }
    }
  }
  if (extras) extras(ctx, o, w, h, skew, rise, p, px);
}

const DRAW = {
  cone(ctx, o) {
    shadow(ctx, 7, 3.2);
    ctx.fillStyle = o.variant % 2 ? '#ff9a1f' : '#ffd23a';
    ctx.beginPath();
    ctx.moveTo(0, -o.h);
    ctx.lineTo(6.5, 0);
    ctx.lineTo(-6.5, 0);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(-6.2, -5, 12.4, 2.1);
  },
  bollard(ctx, o) {
    shadow(ctx, 5, 2.4);
    ctx.fillStyle = '#2b2b2b';
    ctx.fillRect(-3.2, -o.h, 6.4, o.h);
    ctx.fillStyle = '#f2f2f2';
    ctx.fillRect(-3.2, -o.h + 2, 6.4, 2.4);
    ctx.fillStyle = '#ffb703';
    ctx.fillRect(-3.2, -6, 6.4, 2.2);
  },
  hydrant(ctx) {
    shadow(ctx, 6, 3);
    ctx.fillStyle = '#e23b3b';
    ctx.fillRect(-4, -4, 8, 4);
    ctx.fillRect(-3.2, -13, 6.4, 10);
    ctx.fillStyle = '#b42323';
    ctx.fillRect(-7, -9, 4, 2);
    ctx.fillRect(3, -9, 4, 2);
    ctx.beginPath();
    ctx.arc(0, -14, 3.1, 0, Math.PI * 2);
    ctx.fillStyle = '#f2f2f2';
    ctx.fill();
  },
  bin(ctx, o) {
    shadow(ctx, 8, 3.4);
    ctx.fillStyle = o.variant % 2 ? '#2f6f4e' : '#3d4c5c';
    round(ctx, -7, -15, 14, 15, 2);
    ctx.fill();
    ctx.fillStyle = '#d5d8de';
    ctx.fillRect(-7.4, -16, 14.8, 2.4);
  },
  sign(ctx, o) {
    shadow(ctx, 4, 2);
    ctx.fillStyle = '#8d8a84';
    ctx.fillRect(-1.1, -o.h, 2.2, o.h);
    ctx.fillStyle = o.variant % 2 ? '#2457c5' : '#1f7a43';
    round(ctx, -8, -o.h - 1, 16, 9, 1.5);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(-2, -o.h + 3);
    ctx.lineTo(4, -o.h + 3.5);
    ctx.lineTo(-2, -o.h + 6);
    ctx.fill();
  },
  pedestrian(ctx, o, px, time) {
    const bob = Math.sin(time * 8 + o.id) * 0.7;
    shadow(ctx, 4, 2);
    const shirt = CAR[o.variant % CAR.length];
    ctx.fillStyle = '#3a2a22';
    ctx.fillRect(-2.2, -3 + bob, 1.6, 4);
    ctx.fillRect(0.6, -3 + bob, 1.6, 4);
    ctx.fillStyle = shirt;
    round(ctx, -3.1, -9 + bob, 6.2, 6.4, 1.4);
    ctx.fill();
    ctx.fillStyle = '#f3c8a4';
    ctx.beginPath();
    ctx.arc(0, -11 + bob, 2.3, 0, Math.PI * 2);
    ctx.fill();
  },
  bush(ctx, o) {
    shadow(ctx, 10, 4);
    ctx.fillStyle = '#3e8f3a';
    ctx.beginPath();
    ctx.arc(-4, -4, 6, 0, Math.PI * 2);
    ctx.arc(4, -3, 6.5, 0, Math.PI * 2);
    ctx.arc(0, -8, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = o.variant % 3 === 0 ? '#e85d8c' : '#67c45a';
    ctx.beginPath();
    ctx.arc(-2, -9, 2.2, 0, Math.PI * 2);
    ctx.fill();
  },
  bench(ctx) {
    shadow(ctx, 16, 5);
    ctx.fillStyle = '#8a5a32';
    ctx.fillRect(-14, -3, 3, 6);
    ctx.fillRect(11, -3, 3, 6);
    ctx.fillStyle = '#c9844a';
    ctx.fillRect(-16, -6, 32, 4);
    ctx.fillStyle = '#a86b38';
    ctx.fillRect(-16, -12, 32, 4);
  },
  lamp(ctx, o, px, time) {
    shadow(ctx, 5, 2.4);
    ctx.fillStyle = '#4b5563';
    ctx.fillRect(-1.4, -o.h, 2.8, o.h);
    ctx.fillRect(-1.4, -o.h, 12, 2);
    const glow = 0.35 + Math.sin(time * 2 + o.id) * 0.08;
    ctx.fillStyle = `rgba(255, 226, 150, ${0.85 + glow})`;
    ctx.beginPath();
    ctx.arc(12, -o.h + 1, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 214, 120, 0.18)';
    ctx.beginPath();
    ctx.arc(12, -o.h + 6, 8, 0, Math.PI * 2);
    ctx.fill();
  },
  letterbox(ctx) {
    shadow(ctx, 6, 3);
    ctx.fillStyle = '#d21f2b';
    round(ctx, -5, -18, 10, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#f2d15a';
    ctx.fillRect(-3, -8, 6, 3);
  },
  stall(ctx, o) {
    shadow(ctx, 18, 7);
    ctx.fillStyle = '#c9844a';
    ctx.fillRect(-16, -4, 32, 4);
    ctx.fillRect(-15, -14, 2, 10);
    ctx.fillRect(13, -14, 2, 10);
    ctx.fillStyle = o.variant % 2 ? '#e23b3b' : '#2f6fed';
    ctx.beginPath();
    ctx.moveTo(-18, -14);
    ctx.lineTo(0, -22);
    ctx.lineTo(18, -14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(-8, -15);
    ctx.lineTo(0, -20);
    ctx.lineTo(0, -14);
    ctx.fill();
  },
  scooter(ctx, o) {
    shadow(ctx, 12, 4);
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(-7, 0, 3.2, 0, Math.PI * 2);
    ctx.arc(8, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = CAR[o.variant % CAR.length];
    round(ctx, -8, -7, 16, 6, 2);
    ctx.fill();
    ctx.fillStyle = '#d9dde3';
    ctx.fillRect(4, -13, 2, 7);
  },
  fence(ctx) {
    shadow(ctx, 16, 3);
    ctx.fillStyle = '#d8d2c6';
    for (let i = -3; i <= 3; i++) ctx.fillRect(i * 5 - 1, -12, 2.2, 12);
    ctx.fillRect(-16, -10, 32, 2);
    ctx.fillRect(-16, -4, 32, 2);
  },
  hedge(ctx) {
    shadow(ctx, 18, 5);
    ctx.fillStyle = '#2f8a3e';
    round(ctx, -18, -14, 36, 14, 4);
    ctx.fill();
    ctx.fillStyle = '#46a854';
    round(ctx, -14, -16, 24, 6, 3);
    ctx.fill();
  },
  car(ctx, o) { vehicle(ctx, o, 1, 11, false); },
  taxi(ctx, o) { vehicle(ctx, o, 1, 11, 'taxi'); },
  van(ctx, o) { vehicle(ctx, o, 1.25, 14, 'van'); },
  bus(ctx, o) { vehicle(ctx, o, 1.7, 18, 'bus'); },
  lorry(ctx, o) { vehicle(ctx, o, 1.85, 16, 'lorry'); },
  tree(ctx, o) {
    shadow(ctx, 14, 6);
    ctx.fillStyle = '#6b4428';
    ctx.fillRect(-2.4, -16, 4.8, 16);
    ctx.fillStyle = '#2f8a3a';
    ctx.beginPath();
    ctx.arc(0, -28, 14, 0, Math.PI * 2);
    ctx.arc(-8, -20, 10, 0, Math.PI * 2);
    ctx.arc(8, -20, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#49a84c';
    ctx.beginPath();
    ctx.arc(-3, -32, 7, 0, Math.PI * 2);
    ctx.fill();
  },
  busstop(ctx) {
    shadow(ctx, 16, 5);
    ctx.fillStyle = '#6b7280';
    ctx.fillRect(-14, -3, 2, 10);
    ctx.fillRect(12, -3, 2, 10);
    ctx.fillStyle = '#dbe7ef';
    ctx.fillRect(-14, -16, 28, 12);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-14, -18, 28, 3);
    ctx.fillStyle = '#f4d35e';
    ctx.fillRect(-6, -2, 10, 3);
  },
  phonebox(ctx) {
    shadow(ctx, 8, 4);
    ctx.fillStyle = '#d21f2b';
    ctx.fillRect(-8, -30, 16, 30);
    ctx.fillStyle = '#f8e7c2';
    for (let r = 0; r < 4; r++) ctx.fillRect(-5, -26 + r * 6, 10, 3.2);
    ctx.fillStyle = '#f2d15a';
    ctx.fillRect(-8, -32, 16, 3);
  },
  kiosk(ctx, o) {
    building(ctx, { ...o, h: 28, r: 22 }, 1, (c, oo, w, h) => {
      c.fillStyle = '#f4d35e';
      c.fillRect(-w * 0.3, -h * 0.4, w * 0.6, h * 0.16);
    });
  },
  house(ctx, o, px) {
    building(ctx, o, px, (c, oo, w, h) => {
      c.fillStyle = '#5b3a28';
      c.fillRect(-w * 0.08, -h * 0.28, w * 0.16, h * 0.28);
      c.fillStyle = '#9fd0ea';
      c.fillRect(-w * 0.32, -h * 0.62, w * 0.18, h * 0.16);
      c.fillRect(w * 0.12, -h * 0.62, w * 0.18, h * 0.16);
    });
  },
  shop(ctx, o, px) {
    building(ctx, o, px, (c, oo, w, h) => {
      c.fillStyle = oo.variant % 2 ? '#e23b3b' : '#2f6fed';
      c.fillRect(-w * 0.42, -h * 0.4, w * 0.84, h * 0.08);
      c.fillStyle = '#d7ecf8';
      c.fillRect(-w * 0.34, -h * 0.3, w * 0.68, h * 0.14);
      c.fillStyle = '#5b3a28';
      c.fillRect(-w * 0.08, -h * 0.16, w * 0.16, h * 0.16);
    });
  },
  fountain(ctx, o, px, time) {
    shadow(ctx, 18, 7);
    ctx.fillStyle = '#d9d3c8';
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7ec8e3';
    ctx.beginPath();
    ctx.ellipse(0, -1, 12, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9c2b4';
    ctx.fillRect(-2, -16, 4, 14);
    ctx.fillStyle = 'rgba(190, 230, 246, 0.8)';
    ctx.beginPath();
    ctx.arc(0, -16, 3 + Math.sin(time * 4 + o.id), 0, Math.PI * 2);
    ctx.fill();
  },
  statue(ctx) {
    shadow(ctx, 10, 4);
    ctx.fillStyle = '#d2cbbf';
    ctx.fillRect(-8, -4, 16, 5);
    ctx.fillRect(-3, -16, 6, 12);
    ctx.beginPath();
    ctx.arc(0, -20, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-7, -14, 14, 3);
  },
  office(ctx, o, px) { building(ctx, o, px, roofBits); },
  flats(ctx, o, px) { building(ctx, o, px, roofBits); },
  warehouse(ctx, o, px) {
    building(ctx, { ...o, h: o.h }, px, (c, oo, w, h) => {
      c.fillStyle = '#2457c5';
      c.fillRect(-w * 0.2, -h * 0.55, w * 0.5, h * 0.28);
      c.fillStyle = 'rgba(255,255,255,0.7)';
      c.fillRect(-w * 0.16, -h * 0.48, w * 0.42, h * 0.06);
    });
  },
  crane(ctx, o) {
    shadow(ctx, 20, 6);
    ctx.fillStyle = '#f0b429';
    ctx.fillRect(-3, -o.h, 6, o.h);
    ctx.fillRect(-8, -o.h, o.r * 0.9, 4);
    ctx.fillStyle = '#c4841a';
    ctx.fillRect(-o.r * 0.15, -o.h - 6, 12, 8);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(o.r * 0.55, -o.h);
    ctx.lineTo(o.r * 0.55, -o.h * 0.55);
    ctx.stroke();
    ctx.fillStyle = '#e23b3b';
    ctx.fillRect(o.r * 0.48, -o.h * 0.55, 8, 6);
  },
  tower(ctx, o, px) { building(ctx, o, px, (c, oo, w, h, skew, rise) => { roofBits(c, oo, w, h, skew, rise); antenna(c, w, h, rise); }); },
  clock(ctx, o, px, time) {
    building(ctx, o, px, (c, oo, w, h) => {
      c.fillStyle = '#f7f4ee';
      c.beginPath();
      c.arc(0, -h * 0.72, Math.min(w * 0.22, 14), 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#2b2b2b';
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(0, -h * 0.72, Math.min(w * 0.22, 14), 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.moveTo(0, -h * 0.72);
      c.lineTo(0, -h * 0.72 - 7);
      c.moveTo(0, -h * 0.72);
      c.lineTo(5 * Math.sin(time * 0.4 + oo.id), -h * 0.72 + 4);
      c.stroke();
    });
  },
  mast(ctx, o) {
    shadow(ctx, 8, 3);
    ctx.strokeStyle = '#d5d8de';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -o.h);
    ctx.moveTo(-10, -o.h * 0.15);
    ctx.lineTo(0, -o.h * 0.45);
    ctx.lineTo(10, -o.h * 0.15);
    ctx.moveTo(-7, -o.h * 0.45);
    ctx.lineTo(0, -o.h * 0.7);
    ctx.lineTo(7, -o.h * 0.45);
    ctx.stroke();
    ctx.fillStyle = '#e23b3b';
    ctx.beginPath();
    ctx.arc(0, -o.h, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9aa3af';
    ctx.beginPath();
    ctx.ellipse(8, -o.h * 0.62, 7, 3, 0.4, 0, Math.PI * 2);
    ctx.fill();
  },
  stadium(ctx, o) {
    shadow(ctx, o.r * 0.7, o.r * 0.32);
    ctx.fillStyle = '#d7d2c8';
    ctx.beginPath();
    ctx.ellipse(0, -6, o.r * 0.72, o.r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal(o).front;
    ctx.beginPath();
    ctx.ellipse(0, -10, o.r * 0.58, o.r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#67c45a';
    ctx.beginPath();
    ctx.ellipse(0, -12, o.r * 0.32, o.r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -10, o.r * 0.5, o.r * 0.26, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
};

function vehicle(ctx, o, lenMul, wide, kind) {
  const len = o.r * 0.85 * lenMul;
  const wid = wide;
  shadow(ctx, len * 0.55, wid * 0.45);
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(-len * 0.32, wid * 0.45, 2.4, 0, Math.PI * 2);
  ctx.arc(len * 0.32, wid * 0.45, 2.4, 0, Math.PI * 2);
  ctx.arc(-len * 0.32, -wid * 0.45, 2.4, 0, Math.PI * 2);
  ctx.arc(len * 0.32, -wid * 0.45, 2.4, 0, Math.PI * 2);
  ctx.fill();
  let body = CAR[o.variant % CAR.length];
  if (kind === 'taxi') body = '#f5c400';
  if (kind === 'bus') body = '#d21f2b';
  if (kind === 'lorry') body = '#f4f4f6';
  if (kind === 'van') body = '#f4f7fb';
  ctx.fillStyle = body;
  round(ctx, -len / 2, -wid / 2, len, wid, 3);
  ctx.fill();
  if (kind === 'bus') {
    ctx.fillStyle = '#b41922';
    round(ctx, -len / 2, -wid / 2 - 6, len, wid * 0.7, 3);
    ctx.fill();
    ctx.fillStyle = '#d7ecf8';
    for (let i = 0; i < 5; i++) {
      ctx.fillRect(-len * 0.38 + i * len * 0.16, -wid * 0.28, len * 0.08, 3);
      ctx.fillRect(-len * 0.38 + i * len * 0.16, -wid * 0.28 - 5, len * 0.08, 2.4);
    }
  } else if (kind === 'lorry') {
    ctx.fillStyle = '#94a3b8';
    round(ctx, -len * 0.15, -wid / 2, len * 0.62, wid, 2);
    ctx.fill();
    ctx.fillStyle = '#2457c5';
    round(ctx, -len / 2, -wid * 0.4, len * 0.28, wid * 0.8, 2);
    ctx.fill();
  } else {
    ctx.fillStyle = kind === 'taxi' ? '#1f2937' : '#d7ecf8';
    round(ctx, -len * 0.12, -wid * 0.34, len * 0.36, wid * 0.68, 2);
    ctx.fill();
    if (kind === 'taxi') {
      ctx.fillStyle = '#f5c400';
      ctx.fillRect(-2, -wid * 0.55, 4, 3);
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(-len / 2, -wid / 2, len, 1.4);
}

function roofBits(ctx, o, w, h, skew, rise) {
  if (o.variant % 2 === 0) {
    ctx.fillStyle = '#d9dde3';
    ctx.fillRect(-w * 0.02, -h - rise * 0.45 - 5, w * 0.14, 5);
    ctx.fillRect(w * 0.16, -h - rise * 0.35 - 3.5, w * 0.1, 3.5);
  }
  if (o.variant % 5 === 0) {
    ctx.strokeStyle = '#f4f2ea';
    ctx.lineWidth = 1.3;
    const hx = skew * 0.4;
    const hy = -h - rise * 0.5;
    ctx.beginPath();
    ctx.arc(hx, hy, 7, 0, Math.PI * 2);
    ctx.moveTo(hx - 4, hy);
    ctx.lineTo(hx + 4, hy);
    ctx.moveTo(hx, hy - 4);
    ctx.lineTo(hx, hy + 4);
    ctx.stroke();
  }
}

function antenna(ctx, w, h, rise) {
  ctx.strokeStyle = '#d5d8de';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.1, -h - rise);
  ctx.lineTo(w * 0.1, -h - rise - 18);
  ctx.stroke();
  ctx.fillStyle = '#e23b3b';
  ctx.beginPath();
  ctx.arc(w * 0.1, -h - rise - 18, 2, 0, Math.PI * 2);
  ctx.fill();
}
