// World-layer effects: entities, hazards, particles, decals and ambient particles.
import { clamp, lerp } from './physics.js';
import { TAU, rgba, rr, poly, glow, lin } from './arenas.js';

const FONT = "'Lilita One', 'Arial Black', 'Trebuchet MS', sans-serif";
const pr = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

function drawImg(ctx, images, name, x, y, size, rot = 0, alpha = 1, flipX = 1) {
  const im = images[name];
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); if (flipX !== 1) ctx.scale(flipX, 1);
  ctx.globalAlpha *= alpha;
  if (im && im.complete && im.naturalWidth) ctx.drawImage(im, -size / 2, -size / 2, size, size);
  else { ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.arc(0, 0, size * 0.36, 0, TAU); ctx.fill(); }
  ctx.restore();
}

// ───────────────────────────── ENTITIES ─────────────────────────────
export function drawEntities(ctx, engine, images) {
  const fy = engine.floorY, W = engine.W;
  for (const e of engine.entities) {
    if (e.dead) continue;
    const lift = clamp(1 - (fy - e.y) / 620, 0, 1);
    // shadow
    ctx.save(); ctx.globalAlpha = 0.28 * (0.35 + 0.65 * lift);
    ctx.fillStyle = '#05060c'; ctx.beginPath(); ctx.ellipse(clamp(e.x, 16, W - 16), fy - 3, e.r * (1.35 - 0.35 * lift), e.r * (0.32 - 0.08 * lift), 0, 0, TAU); ctx.fill(); ctx.restore();

    const flying = e.kind === 'projectile' || e.kind === 'drop' || e.kind === 'explosive';
    const trailCol = e.def.exColor || (e.def.homing ? '#ffb347' : (e.def.tidal ? '#7fd8ff' : '#ffe6b0'));
    // motion streak
    if (flying && (Math.abs(e.vx) + Math.abs(e.vy)) > 260) {
      const k = 0.055, tx = e.x - e.vx * k, ty = e.y - e.vy * k;
      const g = ctx.createLinearGradient(tx, ty, e.x, e.y);
      g.addColorStop(0, rgba(trailCol, 0)); g.addColorStop(1, rgba(trailCol, e.kind === 'explosive' ? 0.5 : 0.34));
      ctx.strokeStyle = g; ctx.lineWidth = e.r * (e.kind === 'explosive' ? 1.5 : 0.95); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(e.x, e.y); ctx.stroke();
    }
    // aura for energy projectiles / burning explosives
    if (e.def.glow) glow(ctx, e.x, e.y, e.size * 0.85, e.def.glow, 0.5);
    if (e.kind === 'explosive') {
      const u = clamp(1 - e.fuse / 1.1, 0, 1);
      const pulse = 0.5 + 0.5 * Math.sin(engine.time * (14 + u * 40));
      glow(ctx, e.x, e.y, e.size * (0.62 + pulse * 0.16), '#ff7a2a', 0.25 + 0.4 * u);
      if (e.icon === 'nuke' || e.icon === 'antimatter') glow(ctx, e.x, e.y, e.size * 0.9, e.def.exColor || '#ffcf4a', 0.25 + 0.25 * pulse);
    }
    if (e.hovering || e.kind === 'vehicle' || (e.kind === 'creature' && !e.def.fly)) {
      // ground glow / dust under heavy movers
      glow(ctx, e.x, fy - 6, e.size * 0.75, trailCol, 0.16);
    }
    const fadeStart = e.life - 0.45;
    const alpha = e.age > fadeStart ? clamp(1 - (e.age - fadeStart) / 0.45, 0, 1) : 1;
    let flip = 1;
    if ((e.kind === 'vehicle' || e.kind === 'creature') && e.dir > 0) flip = -1;
    const bob = e.kind === 'creature' && e.def.fly ? 0 : 0;
    drawImg(ctx, images, e.icon, e.x, e.y + bob, e.size, e.rot || 0, alpha, flip);

    // drop-in warning marker under falling items
    if (e.kind === 'drop' && e.y < 90) {
      const wx = clamp(e.x, 20, W - 20);
      ctx.save(); ctx.globalAlpha = 0.7;
      ctx.strokeStyle = rgba(trailCol, 0.85); ctx.lineWidth = 3; ctx.setLineDash([7, 6]);
      ctx.beginPath(); ctx.ellipse(wx, fy - 4, e.r * 1.5, e.r * 0.38, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();
    }
    // fuse spark for explosives
    if (e.kind === 'explosive') {
      const sx = e.x + Math.cos(-Math.PI / 4 + (e.rot || 0)) * e.size * 0.32, sy = e.y + Math.sin(-Math.PI / 4 + (e.rot || 0)) * e.size * 0.32;
      glow(ctx, sx, sy, 14, '#ffe066', 0.8);
      ctx.fillStyle = '#fffbe0'; ctx.beginPath(); ctx.arc(sx, sy, 2.5, 0, TAU); ctx.fill();
    }
  }
}

// ───────────────────────────── HAZARDS ─────────────────────────────
function badge(ctx, images, x, y, icon, name, t, ttl, col, power = 1) {
  const alpha = clamp(ttl / 0.25, 0, 1);
  const bob = Math.sin(t * 5.2) * 5;
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y + bob);
  const pulse = 0.5 + 0.5 * Math.sin(t * 7);
  glow(ctx, 0, 0, 86 + pulse * 14, col, 0.4);
  ctx.fillStyle = 'rgba(10,14,32,.72)'; ctx.beginPath(); ctx.arc(0, 0, 50, 0, TAU); ctx.fill();
  ctx.strokeStyle = rgba(col, 0.9); ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 50, 0, TAU); ctx.stroke();
  ctx.strokeStyle = rgba(col, 0.35 + 0.35 * pulse); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, 60 + pulse * 7, 0, TAU); ctx.stroke();
  if (power > 1) glow(ctx, 0, 0, 60 * power, col, 0.25);
  drawImg(ctx, images, icon, 0, 0, 78 * Math.min(1.15, power), 0, 1, 1);
  if (name) {
    ctx.font = `700 15px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = Math.max(70, ctx.measureText(name).width + 26);
    ctx.fillStyle = 'rgba(8,11,24,.8)'; rr(ctx, -w / 2, 62, w, 26, 13); ctx.fill();
    ctx.strokeStyle = rgba(col, 0.55); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#fff6e0'; ctx.fillText(name, 0, 76);
  }
  ctx.restore();
}

function drawTornado(ctx, engine, images, h, t, shark) {
  const fy = engine.floorY, cx = h.x, R = h.radius || 185, s = h.data.dir || 1;
  const topY = Math.max(54, h.y - R * 0.92), bottomY = fy;
  const fadeIn = clamp(h.t / 0.25, 0, 1), fadeOut = clamp((h.dur - h.t) / 0.3, 0, 1);
  ctx.save(); ctx.globalAlpha = Math.min(fadeIn, fadeOut);
  const g = ctx.createLinearGradient(cx - R, 0, cx + R, 0);
  g.addColorStop(0, 'rgba(170,198,228,0)'); g.addColorStop(0.5, shark ? 'rgba(110,180,220,.26)' : 'rgba(185,210,236,.22)'); g.addColorStop(1, 'rgba(170,198,228,0)');
  poly(ctx, [[cx - 18, topY], [cx + 18, topY], [cx + R * 1.02, bottomY], [cx - R * 1.02, bottomY]]); ctx.fillStyle = g; ctx.fill();
  glow(ctx, cx, bottomY - 10, R * 1.1, shark ? '#5cc8ff' : '#9fb6d9', 0.22);
  // ribbon swirls
  for (let i = 0; i < 13; i++) {
    const u = ((i / 13) + t * 0.34 * s) % 1;
    const yy = lerp(topY + 8, bottomY - 6, u);
    const rad = lerp(16, R * 0.96, Math.pow(u, 1.3));
    const a0 = t * 5.4 * s + i * 2.1;
    ctx.strokeStyle = `rgba(222,238,255,${0.16 + 0.34 * u})`;
    ctx.lineWidth = 2.5 + 4.5 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(cx + Math.sin(a0) * rad * 0.2, yy, rad * 0.86, rad * 0.24, 0, a0, a0 + 2.1); ctx.stroke();
  }
  // debris
  const cols = ['#ffd166', '#ff7eb6', '#7df9ff', '#7dff8a', '#c9c3b8'];
  for (let i = 0; i < 11; i++) {
    const u = ((i * 0.37) + t * 0.23 * s + 10) % 1;
    const yy = lerp(topY + 24, bottomY - 10, u), rad = lerp(22, R * 0.9, Math.pow(u, 1.3));
    const a = t * 4.6 * s + i * 2.3;
    const px = cx + Math.cos(a) * rad * 0.8, py = yy + Math.sin(a) * rad * 0.22;
    ctx.save(); ctx.translate(px, py); ctx.rotate(a * 1.7); ctx.fillStyle = cols[i % cols.length];
    rr(ctx, -4 - u * 3, -3 - u * 2, 8 + u * 6, 6 + u * 4, 2); ctx.fill(); ctx.restore();
  }
  if (shark) {
    for (let i = 0; i < 4; i++) {
      const u = [0.22, 0.46, 0.68, 0.86][i];
      const yy = lerp(topY + 30, bottomY - 22, u), rad = lerp(28, R * 0.86, Math.pow(u, 1.3));
      const a = t * 3.8 * s + i * 1.57 + 0.4;
      const px = cx + Math.cos(a) * rad * 0.82, py = yy + Math.sin(a) * rad * 0.22;
      drawImg(ctx, images, 'ui_shark', px, py, lerp(38, 72, u), Math.sin(a) * 0.5 + (s > 0 ? -0.3 : 0.3), 1, s > 0 ? -1 : 1);
    }
  }
  ctx.restore();
}

function drawSpin(ctx, engine, h, t) {
  const fy = engine.floorY, cx = h.x, R = h.radius || 150, dir = h.data.dir || 1;
  const cy = fy - 168;
  const fadeIn = clamp(h.t / 0.25, 0, 1), fadeOut = clamp((h.dur - h.t) / 0.3, 0, 1);
  ctx.save(); ctx.globalAlpha = Math.min(fadeIn, fadeOut);
  // base platform
  ctx.fillStyle = 'rgba(8,10,22,.45)'; ctx.beginPath(); ctx.ellipse(cx, fy - 6, R * 0.95, 26, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3b2a6b'; ctx.beginPath(); ctx.ellipse(cx, fy - 12, R * 0.78, 20, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4; ctx.setLineDash([14, 10]); ctx.lineDashOffset = -t * 60 * dir;
  ctx.beginPath(); ctx.ellipse(cx, fy - 12, R * 0.78, 20, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  // light beams from pole
  glow(ctx, cx, cy, R * 1.05, '#ffd166', 0.25);
  // central pole
  const pg = ctx.createLinearGradient(cx - 8, 0, cx + 8, 0); pg.addColorStop(0, '#8a6b2a'); pg.addColorStop(0.4, '#ffe08a'); pg.addColorStop(1, '#7a5a22');
  ctx.fillStyle = pg; rr(ctx, cx - 7, cy - 98, 14, fy - 12 - (cy - 98), 5); ctx.fill();
  // spinning seats
  const cols = ['#ff7eb6', '#ffd166', '#7df9ff', '#b388ff', '#7dff8a', '#ff9f5a'];
  const items = [];
  for (let i = 0; i < 6; i++) {
    const a = t * 2.5 * dir + i * TAU / 6;
    items.push({ i, a, depth: Math.sin(a), sx: cx + Math.cos(a) * R * 0.82, sy: cy + 26 + Math.sin(a) * R * 0.3, col: cols[i] });
  }
  items.sort((p, q) => p.depth - q.depth);
  for (const it of items) {
    const sc = 0.82 + 0.22 * (it.depth * 0.5 + 0.5);
    // pole
    ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 4 * sc; ctx.beginPath(); ctx.moveTo(cx, cy - 86); ctx.lineTo(it.sx, it.sy - 14); ctx.stroke();
    ctx.save(); ctx.translate(it.sx, it.sy); ctx.scale(sc, sc); ctx.rotate(Math.cos(it.a) * 0.12 * dir);
    // little carousel horse-ish seat
    ctx.fillStyle = 'rgba(8,10,22,.35)'; ctx.beginPath(); ctx.ellipse(0, 27, 26, 6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f4f7ff'; rr(ctx, -25, -6, 42, 24, 10); ctx.fill();
    ctx.fillStyle = it.col; rr(ctx, -19, -1, 28, 13, 6); ctx.fill();
    ctx.fillStyle = '#fff'; rr(ctx, 9, -22, 16, 24, 7); ctx.fill();
    ctx.fillStyle = '#ffe08a'; rr(ctx, 4, -25, 28, 7, 3); ctx.fill();
    ctx.fillStyle = '#1c1330'; ctx.beginPath(); ctx.arc(18, -12, 2.2, 0, TAU); ctx.fill();
    ctx.fillStyle = it.col; rr(ctx, -17, 16, 7, 16, 3); ctx.fill(); rr(ctx, 6, 16, 7, 16, 3); ctx.fill();
    ctx.restore();
  }
  // canopy (umbrella)
  const rimY = cy - 78, apexY = cy - 150, rimR = R * 0.86;
  for (let i = 0; i < 10; i++) {
    const x0 = cx - rimR + (2 * rimR / 10) * i, x1 = x0 + (2 * rimR / 10);
    ctx.fillStyle = i % 2 ? '#fff3e0' : '#ff5d8f';
    poly(ctx, [[cx, apexY], [x0, rimY], [x1, rimY]]); ctx.fill();
  }
  ctx.fillStyle = '#ffd166';
  for (let i = 0; i < 10; i++) { const x = cx - rimR + (2 * rimR / 10) * (i + 0.5); ctx.beginPath(); ctx.arc(x, rimY, 11, 0, Math.PI); ctx.fill(); }
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(cx, apexY - 4, 10, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawFan(ctx, engine, images, h, t) {
  const fy = engine.floorY, W = engine.W, cx = h.x, cy = h.y, dir = h.data.dir || 1;
  const fadeIn = clamp(h.t / 0.2, 0, 1), fadeOut = clamp((h.dur - h.t) / 0.3, 0, 1);
  ctx.save(); ctx.globalAlpha = Math.min(fadeIn, fadeOut);
  // wind streaks across arena
  ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const u = ((t * (0.7 + (i % 3) * 0.12) + i * 0.117) % 1);
    const x = clamp(cx + dir * (20 + u * (W + 120)), -60, W + 60);
    const y = 110 + ((i * 67 + 25) % Math.max(120, fy - 190)) + Math.sin(t * 4 + i) * 12;
    const len = 70 + (i % 4) * 26;
    const al = 0.32 * Math.sin(Math.PI * clamp(u, 0, 1));
    const g = ctx.createLinearGradient(x, y, x - dir * len, y);
    g.addColorStop(0, `rgba(225,246,255,${al})`); g.addColorStop(1, 'rgba(225,246,255,0)');
    ctx.strokeStyle = g; ctx.lineWidth = 3 + (i % 3);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - dir * len * 0.5, y - 12, x - dir * len, y + 4); ctx.stroke();
  }
  // dust puffs carried by wind
  for (let i = 0; i < 5; i++) { const u = ((t * 0.9 + i * 0.23) % 1); glow(ctx, clamp(cx + dir * u * (W + 80), 0, W), fy - 14, 34, dir > 0 ? '#ffd166' : '#ffd166', 0.2 * Math.sin(Math.PI * u)); }
  // fan housing
  ctx.fillStyle = '#1d2540'; rr(ctx, cx - 10, cy - 6, 20, fy - cy - 4, 6); ctx.fill();
  ctx.fillStyle = '#2c3658'; rr(ctx, cx - 40, fy - 20, 80, 16, 6); ctx.fill();
  ctx.fillStyle = '#121729'; ctx.beginPath(); ctx.arc(cx, cy, 58, 0, TAU); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, 50, 0, TAU); ctx.clip();
  const grad = ctx.createRadialGradient(cx, cy, 6, cx, cy, 56); grad.addColorStop(0, '#2a365c'); grad.addColorStop(1, '#131a30');
  ctx.fillStyle = grad; ctx.fillRect(cx - 60, cy - 60, 120, 120);
  for (let i = 0; i < 4; i++) {
    const a = t * 17 * dir + i * TAU / 4;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
    ctx.fillStyle = i % 2 ? '#8fd8ff' : '#c3ecff';
    ctx.beginPath(); ctx.moveTo(10, -6); ctx.quadraticCurveTo(36, -24, 46, -4); ctx.quadraticCurveTo(38, 16, 10, 8); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // cage rings
  ctx.strokeStyle = '#8ea4c9'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, 56, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(200,220,250,.55)'; ctx.lineWidth = 2;
  for (const r of [18, 34, 48]) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke(); }
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(cx, cy, 10, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(200,220,250,.35)'; ctx.lineWidth = 2.5;
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 12, cy + Math.sin(a) * 12); ctx.lineTo(cx + Math.cos(a) * 55, cy + Math.sin(a) * 55); ctx.stroke(); }
  ctx.restore();
}

function drawQuake(ctx, engine, h, t) {
  const fy = engine.floorY, W = engine.W;
  const fadeIn = clamp(h.t / 0.2, 0, 1), fadeOut = clamp((h.dur - h.t) / 0.3, 0, 1);
  ctx.save(); ctx.globalAlpha = Math.min(fadeIn, fadeOut);
  const amp = 0.6 + 0.4 * Math.sin(t * 23);
  // fissures on the ground
  for (let layer = 0; layer < 2; layer++) {
    ctx.beginPath();
    const n = 18, x0 = 6 + layer * 5;
    for (let i = 0; i <= n; i++) {
      const x = x0 + (W - 12 - layer * 10) * i / n;
      const y = fy + 8 + layer * 22 + (i === 0 || i === n ? 0 : (pr(i + layer * 31) - 0.5) * 26) + Math.sin(t * 40 + i) * 2;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = layer ? 'rgba(255,140,50,.35)' : 'rgba(20,10,10,.8)'; ctx.lineWidth = layer ? 9 : 5; ctx.lineJoin = 'miter'; ctx.stroke();
    ctx.strokeStyle = layer ? 'rgba(255,224,120,.9)' : 'rgba(255,170,80,.55)'; ctx.lineWidth = layer ? 2.2 : 2; ctx.stroke();
  }
  // hopping rubble
  for (let i = 0; i < 12; i++) {
    const x = 22 + i * 39 + (pr(i * 7) - 0.5) * 20;
    const hop = Math.abs(Math.sin(t * (6.5 + pr(i) * 4) + i * 1.9));
    const y = fy - 6 - hop * (26 + pr(i * 3) * 22) * amp;
    const s = 5 + pr(i * 5) * 7;
    ctx.save(); ctx.translate(x, y); ctx.rotate((pr(i * 11) + t * 5) * 2);
    ctx.fillStyle = i % 3 ? '#8a7a68' : '#5d5148'; rr(ctx, -s, -s * 0.7, s * 2, s * 1.4, 2.5); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,160,.35)'; rr(ctx, -s * 0.7, -s * 0.5, s * 0.9, s * 0.35, 1.5); ctx.fill();
    ctx.restore();
  }
  // dust clouds
  for (let i = 0; i < 7; i++) {
    const u = ((t * 0.9 + i * 0.19) % 1);
    const x = 30 + i * 66 + Math.sin(t * 3 + i) * 18;
    glow(ctx, x, fy - 10 - u * 34, 30 + u * 30, '#e2c9a4', 0.32 * (1 - u));
  }
  // intensity lines from top center
  ctx.strokeStyle = 'rgba(255,224,120,.32)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.36; const r0 = 40 + (t * 60 % 26), r1 = 70 + (t * 60 % 26); ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(a) * r0, 170 + Math.sin(a) * r0); ctx.lineTo(W / 2 + Math.cos(a) * r1, 170 + Math.sin(a) * r1); ctx.stroke(); }
  ctx.restore();
}

function drawMagnet(ctx, engine, images, h, t) {
  const fy = engine.floorY, cx = clamp(h.x, 40, engine.W - 40), topY = 74, botY = h.anchorY || (fy - 320);
  const bubbles = h.mode === 'bubbles';
  const col = bubbles ? '#9ee8ff' : (h.def.ufo ? '#7dffb0' : '#ffd34d');
  const icon = bubbles ? 'bubble_blower' : (h.def.ufo ? 'alien_abduction' : 'giant_magnet');
  ctx.save();
  const flick = clamp((h.dur - h.t) / 0.35, 0, 1);
  // tractor cone
  const g = ctx.createLinearGradient(0, topY - 20, 0, botY);
  g.addColorStop(0, rgba(col, 0.34)); g.addColorStop(0.6, rgba(col, 0.16)); g.addColorStop(1, rgba(col, 0.04));
  poly(ctx, [[cx - 12, topY], [cx + 12, topY], [cx + 66, botY + 26], [cx - 66, botY + 26]]); ctx.fillStyle = g; ctx.fill();
  // rings travelling up the beam
  for (let i = 0; i < 8; i++) {
    const u = ((t * 0.85 + i / 8) % 1);
    const yy = lerp(botY + 20, topY + 16, u), rx = lerp(64, 16, u);
    ctx.strokeStyle = rgba(col, 0.6 * (1 - u * 0.5) * flick); ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.ellipse(cx, yy, rx, rx * 0.28, 0, 0, TAU); ctx.stroke();
  }
  if (bubbles) {
    for (let i = 0; i < 12; i++) {
      const u = ((t * 0.5 + i * 0.173) % 1);
      const yy = lerp(botY + 20, topY + 20, u), rx = lerp(58, 18, u);
      const bx = cx + Math.cos(i * 2.4 + t * 2) * rx, br = 7 + (i % 4) * 3.5 + u * 5;
      ctx.strokeStyle = `rgba(190,240,255,${0.75 * (1 - u * 0.5)})`; ctx.lineWidth = 2.2; ctx.fillStyle = 'rgba(158,232,255,.14)';
      ctx.beginPath(); ctx.arc(bx, yy, br, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(bx, yy, br * 0.62, -2.4, -1.4); ctx.stroke();
    }
  }
  // vortex ground glow
  glow(ctx, cx, botY + 14, 96, col, 0.26 * flick);
  ctx.strokeStyle = rgba(col, 0.4 * flick); ctx.lineWidth = 3; ctx.setLineDash([10, 9]); ctx.lineDashOffset = t * 50;
  ctx.beginPath(); ctx.ellipse(cx, botY + 14, 70, 16, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  // emitter emitter at top
  const bob = Math.sin(t * 3.4) * 6;
  glow(ctx, cx, topY + 4 + bob, 76, col, 0.45);
  drawImg(ctx, images, icon, cx, topY + 4 + bob, 74, 0, 1, 1);
  // using-gadget badge
  const nm = h.def.name ? h.def.name.toUpperCase() : '';
  if (nm) { ctx.font = `700 13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(6,10,22,.62)'; const w = ctx.measureText(nm).width + 22; rr(ctx, cx - w / 2, 14, w, 22, 11); ctx.fill(); ctx.fillStyle = '#fff3d6'; ctx.fillText(nm, cx, 25.5); }
  ctx.restore();
}

function drawBlackhole(ctx, engine, h, t) {
  const cx = h.x, cy = h.y, R = h.radius || 230, s = t;
  const fadeOut = clamp((h.dur - h.t) / 0.25, 0, 1);
  const grow = clamp(h.t / 0.4, 0, 1);
  ctx.save(); ctx.globalAlpha = fadeOut;
  // swirling accretion arms
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  glow(ctx, cx, cy, R * 1.25, '#7c3aed', 0.3 * grow);
  for (let arm = 0; arm < 3; arm++) {
    ctx.strokeStyle = `rgba(170,120,255,${0.34 * grow})`; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k <= 34; k++) {
      const u = k / 34; const a = arm * 2.094 + s * 3.4 + u * 4.6; const rr2 = R * (0.18 + u * 0.82);
      const x = cx + Math.cos(a) * rr2, y = cy + Math.sin(a) * rr2 * 0.72;
      if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // infalling particles
  for (let i = 0; i < 30; i++) {
    const life = ((s * (0.55 + (i % 5) * 0.06) + i * 0.137) % 1);
    const a = i * 2.399 + s * 5 * (1 - life * 0.75);
    const rr2 = R * (0.16 + (1 - life) * 0.92) * (1 - Math.pow(life, 3) * 0.9);
    const x = cx + Math.cos(a) * rr2, y = cy + Math.sin(a) * rr2 * 0.78;
    const sz = 1.6 + (1 - life) * 3.4, al = 0.3 + 0.65 * (1 - life);
    ctx.fillStyle = i % 3 === 0 ? `rgba(125,249,255,${al})` : i % 3 === 1 ? `rgba(216,180,254,${al})` : `rgba(255,255,255,${al})`;
    ctx.beginPath(); ctx.arc(x, y, sz, 0, TAU); ctx.fill();
    if (i % 6 === 0) { ctx.strokeStyle = `rgba(200,160,255,${al * 0.5})`; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(cx + Math.cos(a + 0.2) * rr2 * 0.86, cy + Math.sin(a + 0.2) * rr2 * 0.86 * 0.78); ctx.stroke(); }
  }
  ctx.restore();
  // event horizon
  const hr = (26 + 20 * grow) * (0.92 + 0.08 * Math.sin(s * 12));
  const hg = ctx.createRadialGradient(cx, cy, 2, cx, cy, hr * 1.9);
  hg.addColorStop(0, '#000'); hg.addColorStop(0.42, '#0a0418'); hg.addColorStop(0.56, 'rgba(167,139,250,.85)'); hg.addColorStop(0.7, 'rgba(125,249,255,.35)'); hg.addColorStop(1, 'rgba(125,249,255,0)');
  ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(cx, cy, hr * 1.9, 0, TAU); ctx.fill();
  ctx.fillStyle = '#020106'; ctx.beginPath(); ctx.arc(cx, cy, hr * 0.62, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, hr * 0.68, s * 3, s * 3 + 2.2); ctx.stroke();
  ctx.restore();
}

function drawNova(ctx, engine, h, t) {
  const u = clamp(h.t / h.dur, 0, 1), cx = h.x, cy = h.y;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  glow(ctx, cx, cy, 40 + 150 * u, '#ffe066', 0.7);
  glow(ctx, cx, cy, 16 + 50 * u, '#ffffff', 0.95);
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12 + t * 3;
    const r0 = (1 - u) * 170 + 20, r1 = r0 + 34 * (1 - u) + 10;
    ctx.strokeStyle = `rgba(255,236,160,${0.3 + 0.5 * u})`; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.stroke();
  }
  ctx.restore();
}

function drawLaser(ctx, engine, images, h, t) {
  const fy = engine.floorY, cx = h.x;
  const fadeOut = clamp((h.dur - h.t) / 0.2, 0, 1), fadeIn = clamp(h.t / 0.15, 0, 1);
  const al = Math.min(fadeIn, fadeOut);
  ctx.save(); ctx.globalAlpha = al; ctx.globalCompositeOperation = 'lighter';
  const w = 20 + Math.sin(t * 34) * 5;
  // outer beam
  let g = ctx.createLinearGradient(cx - w * 2.2, 0, cx + w * 2.2, 0);
  g.addColorStop(0, 'rgba(255,70,90,0)'); g.addColorStop(0.5, 'rgba(255,80,100,.34)'); g.addColorStop(1, 'rgba(255,70,90,0)');
  ctx.fillStyle = g; ctx.fillRect(cx - w * 2.2, 66, w * 4.4, fy - 66);
  g = ctx.createLinearGradient(cx - w, 0, cx + w, 0);
  g.addColorStop(0, 'rgba(255,120,140,0)'); g.addColorStop(0.5, 'rgba(255,190,200,.78)'); g.addColorStop(1, 'rgba(255,120,140,0)');
  ctx.fillStyle = g; ctx.fillRect(cx - w, 66, w * 2, fy - 66);
  ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fillRect(cx - w * 0.24, 66, w * 0.48, fy - 66);
  // impact flare
  glow(ctx, cx, fy - 8, 74, '#ff7a8a', 0.85);
  ctx.strokeStyle = 'rgba(255,220,220,.85)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(cx, fy - 6, 44 + Math.sin(t * 20) * 5, 12, 0, 0, TAU); ctx.stroke();
  // target lock ring on ragdoll height
  ctx.restore();
  ctx.save(); ctx.globalAlpha = al;
  // satellite body
  const sy = 44 + Math.sin(t * 4) * 3;
  ctx.fillStyle = '#243056'; rr(ctx, cx - 15, sy - 15, 30, 30, 6); ctx.fill();
  ctx.fillStyle = '#4f6fb8'; rr(ctx, cx - 68, sy - 9, 40, 18, 4); ctx.fill(); rr(ctx, cx + 28, sy - 9, 40, 18, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(160,200,255,.55)'; ctx.lineWidth = 1.5; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(cx - 68 + i * 10, sy - 9); ctx.lineTo(cx - 68 + i * 10, sy + 9); ctx.moveTo(cx + 28 + i * 10, sy - 9); ctx.lineTo(cx + 28 + i * 10, sy + 9); ctx.stroke(); }
  glow(ctx, cx, sy + 15, 26, '#ff5a6e', 0.85);
  ctx.fillStyle = '#ffe0e0'; ctx.beginPath(); ctx.arc(cx, sy + 13, 5, 0, TAU); ctx.fill();
  ctx.restore();
}

// ───────────────────────────── MAIN HAZARD DRAW ─────────────────────────────
export function drawHazards(ctx, engine, images, layer) {
  const t = engine.time;
  for (const h of engine.hazards) {
    if (h.dead) continue;
    const front = h.mode === 'laser';
    if ((layer === 'front') !== front) continue;
    switch (h.mode) {
      case 'visual': {
        const def = h.def || {};
        const col = def.exColor || '#ffd166';
        badge(ctx, images, h.x, h.y, h.icon, def.name ? def.name.toUpperCase() : '', t, (h.ttl ?? h.dur) - h.t, col, def.dur >= 6 ? 1.08 : 1);
        break;
      }
      case 'tornado': drawTornado(ctx, engine, images, h, t, false); break;
      case 'sharknado': drawTornado(ctx, engine, images, h, t, true); break;
      case 'spin': drawSpin(ctx, engine, h, t); break;
      case 'fan': drawFan(ctx, engine, images, h, t); break;
      case 'quake': drawQuake(ctx, engine, h, t); break;
      case 'magnet': case 'bubbles': drawMagnet(ctx, engine, images, h, t); break;
      case 'blackhole': drawBlackhole(ctx, engine, h, t); break;
      case 'nova': drawNova(ctx, engine, h, t); break;
      case 'laser': drawLaser(ctx, engine, images, h, t); break;
      default: break;
    }
  }
}

// ───────────────────────────── GROUND & AIR FX ─────────────────────────────
export function drawArenaGroundFx(ctx, engine, t) {
  const fy = engine.floorY, W = engine.W;
  // decals
  for (const d of engine.decals) {
    const a = d.alpha * (1 - d.age / d.life);
    ctx.save(); ctx.translate(d.x, fy - 2); ctx.scale(1, 0.26);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, d.w * 0.62); g.addColorStop(0, `rgba(8,6,10,${a})`); g.addColorStop(0.6, `rgba(8,6,10,${a * 0.5})`); g.addColorStop(1, 'rgba(8,6,10,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, d.w * 0.62, 0, TAU); ctx.fill(); ctx.restore();
  }
  // ice sheen
  if (engine.status.ice > 0) {
    const a = clamp(Math.min(engine.status.ice / 1.2, 1), 0, 1);
    const g = ctx.createLinearGradient(0, fy, 0, fy + 150); g.addColorStop(0, `rgba(190,240,255,${0.34 * a})`); g.addColorStop(1, 'rgba(190,240,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, fy, W, 150);
    ctx.save(); ctx.globalAlpha = 0.3 * a; ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) { const x = ((i * 115 + t * 46) % (W + 160)) - 80; ctx.beginPath(); ctx.moveTo(x, fy + 70); ctx.lineTo(x + 44, fy + 34); ctx.stroke(); }
    ctx.restore();
  }
  // midas glitter
  if (engine.status.midas > 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) { const x = (pr(i * 3.1) * W + Math.sin(t * 2 + i) * 20); const y = fy - 40 - ((t * 60 + i * 53) % 260); glow(ctx, x, y, 12, '#ffd34d', 0.5); }
    ctx.restore();
  }
  // trampoline pad
  if (engine.pad) {
    const p = engine.pad, x = p.x - p.w / 2, bob = Math.sin(t * 9) * 3;
    ctx.save(); ctx.globalAlpha = clamp(p.t / 0.6, 0, 1); ctx.translate(0, bob * 0.5);
    // legs
    ctx.fillStyle = '#1c2c52'; rr(ctx, x + 14, fy - 20, 16, 22, 4); ctx.fill(); rr(ctx, x + p.w - 30, fy - 20, 16, 22, 4); ctx.fill();
    // inflatable cushion
    const g = ctx.createLinearGradient(0, fy - 56, 0, fy - 4); g.addColorStop(0, '#7df9ff'); g.addColorStop(0.5, '#38bdf8'); g.addColorStop(1, '#2563eb');
    ctx.fillStyle = g; rr(ctx, x, fy - 60, p.w, 46, 22); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3; rr(ctx, x + 3, fy - 57, p.w - 6, 40, 20); ctx.stroke();
    // bouncy arcs
    ctx.fillStyle = 'rgba(255,255,255,.85)'; rr(ctx, x + 10, fy - 54, p.w - 20, 8, 4); ctx.fill();
    for (let i = 0; i < 4; i++) {
      const cx = x + p.w * (0.18 + i * 0.215);
      const col = ['#ff7eb6', '#ffd166', '#7dff8a', '#ffffff'][i];
      ctx.fillStyle = col; poly(ctx, [[cx, fy - 44], [cx - 16, fy - 22], [cx + 16, fy - 22]]); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(cx, fy - 24, 4, 0, TAU); ctx.fill();
    }
    // bounce arrows
    ctx.strokeStyle = 'rgba(125,249,255,.85)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const ax = x + p.w * (0.25 + i * 0.25), ph = (t * 2.2 + i * 0.33) % 1; const ay = fy - 70 - ph * 26; ctx.globalAlpha = (1 - ph) * clamp(p.t / 0.6, 0, 1); ctx.beginPath(); ctx.moveTo(ax, ay + 12); ctx.lineTo(ax, ay); ctx.moveTo(ax - 7, ay + 7); ctx.lineTo(ax, ay); ctx.lineTo(ax + 7, ay + 7); ctx.stroke(); }
    ctx.restore();
  }
}

export function drawAmbient(ctx, engine, t, dt) {
  const fy = engine.floorY, W = engine.W, id = engine.arena.id;
  ctx.save();
  if (id === 'warehouse') {
    ctx.fillStyle = 'rgba(255,214,150,.22)';
    for (let i = 0; i < 16; i++) {
      const x = (pr(i) * W + Math.sin(t * 0.4 + i) * 40 + t * 8) % W;
      const y = 90 + ((pr(i + 9) * (fy - 180)) + Math.sin(t * 0.6 + i * 2) * 26 + t * 6) % (fy - 180);
      ctx.beginPath(); ctx.arc(x, y, 1.4 + (i % 3) * 0.8, 0, TAU); ctx.fill();
    }
  } else if (id === 'rooftop') {
    // drifting embers / petals
    for (let i = 0; i < 12; i++) {
      const x = ((pr(i * 2) * W + t * (16 + i * 2)) % (W + 20)) - 10, y = 80 + ((pr(i * 3) * (fy - 140)) + Math.sin(t * 1.2 + i) * 16 + t * 12) % (fy - 140);
      ctx.fillStyle = i % 3 ? 'rgba(255,180,130,.32)' : 'rgba(255,224,150,.4)'; ctx.beginPath(); ctx.ellipse(x, y, 3, 1.8, Math.sin(t + i), 0, TAU); ctx.fill();
    }
  } else if (id === 'frozen') {
    ctx.fillStyle = 'rgba(255,255,255,.72)';
    for (let i = 0; i < 54; i++) {
      const sp = 26 + (i % 5) * 12;
      const x = (pr(i) * W + Math.sin(t * 0.9 + i) * 22 - t * 9 + W * 5) % W;
      const y = ((t * sp + pr(i + 17) * fy) % (fy + 10)) - 6;
      const r = 1 + (i % 3) * 0.8;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
  } else if (id === 'lava') {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) {
      const x = ((pr(i * 1.7) * W + Math.sin(t * 0.8 + i) * 30 + W) % W);
      const cyc = (t * (22 + (i % 5) * 9) + pr(i * 2.3) * (fy + 40)) % (fy + 40);
      const y = fy - cyc;
      const a = clamp(1 - cyc / (fy * 0.95), 0, 1);
      glow(ctx, x, y, 7 + (i % 3) * 3, i % 2 ? '#ffb21c' : '#ff6a1f', 0.55 * a);
    }
    ctx.restore();
  } else if (id === 'space') {
    for (let i = 0; i < 26; i++) {
      const x = pr(i * 5.3) * W, y = pr(i * 7.1) * (fy - 40);
      const tw = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * (1.4 + (i % 4) * 0.5) + i * 2.1), 3);
      ctx.fillStyle = `rgba(210,235,255,${tw})`; ctx.beginPath(); ctx.arc(x, y, 1 + (i % 3) * 0.6, 0, TAU); ctx.fill();
    }
  } else if (id === 'toy') {
    const cols = ['#ffe066', '#7df9ff', '#ff5d8f', '#7dff8a', '#ffffff', '#b388ff'];
    for (let i = 0; i < 22; i++) {
      const x = ((pr(i * 1.3) * W + Math.sin(t * 0.7 + i) * 30 + W) % W);
      const y = ((t * (26 + (i % 5) * 8) + pr(i * 2.9) * fy) % (fy + 20)) - 10;
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * (1 + (i % 3)) + i); ctx.fillStyle = cols[i % cols.length]; ctx.globalAlpha = 0.55;
      rr(ctx, -4, -2.5, 8, 5, 1.5); ctx.fill(); ctx.restore();
    }
  }
  ctx.restore();
}

// ───────────────────────────── PARTICLES, BOLTS, SLASHES ─────────────────────────────
function starPath(ctx, x, y, r, rot, n = 5) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = rot - Math.PI / 2 + i * Math.PI / n, rr2 = i % 2 ? r * 0.45 : r; const px = x + Math.cos(a) * rr2, py = y + Math.sin(a) * rr2; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
  ctx.closePath();
}

export function drawParticles(ctx, engine) {
  for (const p of engine.particles) {
    if (p.delay > 0) continue;
    const u = clamp(p.age / p.life, 0, 1), a = 1 - u;
    if (p.type === 'spark') {
      const len = Math.min(22, Math.hypot(p.vx, p.vy) * 0.028 + 3);
      const sp = Math.hypot(p.vx, p.vy) || 1;
      ctx.strokeStyle = rgba(p.color, a); ctx.lineWidth = p.size * 0.72; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx / sp * len, p.y - p.vy / sp * len); ctx.stroke();
    } else if (p.type === 'star') {
      ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = p.color; starPath(ctx, p.x, p.y, p.size * 1.5, p.rot); ctx.fill(); ctx.restore();
    } else if (p.type === 'smoke') {
      const r = p.size * (1 + u * 2.1);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, rgba(p.color, 0.5 * a)); g.addColorStop(0.6, rgba(p.color, 0.26 * a)); g.addColorStop(1, rgba(p.color, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
    } else if (p.type === 'ring') {
      const e = 1 - Math.pow(1 - u, 3);
      const rad = Math.max(2, p.size * (0.18 + 0.82 * e));
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(p.color, (1 - u) * 0.9); ctx.lineWidth = lerp(Math.max(2, p.size * 0.13), 1.2, u);
      ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, TAU); ctx.stroke();
      ctx.restore();
    } else if (p.type === 'glow') {
      glow(ctx, p.x, p.y, p.size * (0.7 + u * 0.6), p.color, a * 0.85);
    } else if (p.type === 'bubble') {
      ctx.save(); ctx.globalAlpha = Math.min(1, a * 1.5);
      ctx.fillStyle = 'rgba(158,232,255,.16)'; ctx.strokeStyle = 'rgba(200,244,255,.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.7 + 0.3 * Math.min(1, u * 4)), 0, TAU); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.62, -2.4, -1.4); ctx.stroke();
      ctx.restore();
    }
  }
}

export function drawBolts(ctx, engine) {
  for (const b of engine.bolts) {
    const a = clamp(b.life / b.max, 0, 1);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = `rgba(255,224,102,${0.4 * a})`; ctx.lineWidth = 18; ctx.beginPath(); b.pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
    ctx.strokeStyle = `rgba(255,240,170,${0.9 * a})`; ctx.lineWidth = 7; ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 2.6; ctx.stroke();
    // branches
    ctx.lineWidth = 2.2; ctx.strokeStyle = `rgba(255,236,160,${0.75 * a})`;
    for (let i = 1; i < b.pts.length - 1; i++) { const p = b.pts[i]; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + (pr(i * 3 + b.x) - 0.5) * 46, p.y + 14 + pr(i + b.y) * 16); ctx.stroke(); }
    ctx.restore();
  }
}

export function drawSlashes(ctx, engine) {
  for (const s of engine.slashes) {
    const u = 1 - s.life / s.max, a = clamp(s.life / s.max, 0, 1);
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.angle); ctx.globalCompositeOperation = 'lighter';
    // crescent slash
    const g = ctx.createLinearGradient(-100, 0, 100, 0); g.addColorStop(0, 'rgba(179,136,255,0)'); g.addColorStop(0.5, `rgba(216,180,254,${0.95 * a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-110 + u * 30, 14); ctx.quadraticCurveTo(0, -74, 110 - u * 30, 14); ctx.quadraticCurveTo(0, -38, -110 + u * 30, 14); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = `rgba(255,255,255,${0.85 * a})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-80 + u * 30, 12); ctx.quadraticCurveTo(0, -62, 80 - u * 30, 12); ctx.stroke();
    ctx.restore();
    // sparkles
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) { const ang = s.angle + (i - 1.5) * 0.6; glow(ctx, s.x + Math.cos(ang) * 70 * u, s.y + Math.sin(ang) * 50 * u, 16, '#d8b4fe', a * 0.8); }
    ctx.restore();
  }
}
