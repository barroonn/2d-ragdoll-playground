// Procedural arena backdrops painted onto offscreen canvases.
export const TAU = Math.PI * 2;

export function hexToRgb(hex) {
  if (!hex || hex[0] !== '#') return [255, 255, 255];
  let h = hex.slice(1);
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgba = (hex, a = 1) => { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; };
export function rr(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
export function poly(ctx, pts) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}
export function glow(ctx, x, y, r, color, a = 0.6, stopMid = 0.5) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, a)); g.addColorStop(stopMid, rgba(color, a * 0.35)); g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}
export function lin(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([p, c]) => g.addColorStop(p, c));
  return g;
}
export function mulberry(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function stars(ctx, rnd, n, maxY, alpha = 1) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * 480, y = rnd() * maxY, r = rnd() * 1.4 + 0.4, a = (0.35 + rnd() * 0.65) * alpha;
    ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
}

function vignette(ctx, W, H, fy) {
  const g = ctx.createRadialGradient(W / 2, (fy * 0.55) + 60, W * 0.25, W / 2, fy * 0.6, H * 0.82);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.72, 'rgba(0,0,0,.12)'); g.addColorStop(1, 'rgba(0,0,0,.5)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

// ───────────────────────────── WAREHOUSE ─────────────────────────────
function paintWarehouse(c, W, H, fy) {
  const rnd = mulberry(101);
  c.fillStyle = lin(c, 0, 0, 0, fy, [[0, '#0c1224'], [0.55, '#1b2542'], [1, '#2b3659']]);
  c.fillRect(0, 0, W, fy);

  // corrugated wall panels
  for (let x = 0; x <= W; x += 48) {
    c.fillStyle = (x / 48) % 2 ? 'rgba(255,255,255,.028)' : 'rgba(0,0,0,.07)';
    c.fillRect(x, 0, 24, fy);
    c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(x + 23.5, 0, 1, fy);
  }
  // steel beams
  for (const by of [fy - 400, fy - 205]) {
    c.fillStyle = lin(c, 0, by, 0, by + 20, [[0, '#4d5a80'], [1, '#222b47']]); c.fillRect(0, by, W, 20);
    c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(0, by, W, 2);
    for (let x = 24; x < W; x += 64) { c.fillStyle = 'rgba(8,12,26,.7)'; c.beginPath(); c.arc(x, by + 10, 3, 0, TAU); c.fill(); }
  }

  // big sunset windows
  const win = (x, y, w, h) => {
    c.fillStyle = lin(c, 0, y, 0, y + h, [[0, '#ffcf88'], [0.5, '#ff9a57'], [1, '#ff6b4a']]);
    c.fillRect(x, y, w, h);
    // clouds + skyline in window
    c.fillStyle = 'rgba(255,236,200,.55)'; c.beginPath(); c.ellipse(x + w * 0.3, y + h * 0.32, w * 0.24, 10, 0, 0, TAU); c.fill();
    c.fillStyle = 'rgba(60,32,70,.55)';
    for (let i = 0; i < 6; i++) { const bw = w / 6, bh = 16 + rnd() * 34; c.fillRect(x + i * bw, y + h - bh, bw - 1.5, bh); }
    c.strokeStyle = '#1a2238'; c.lineWidth = 7; c.strokeRect(x, y, w, h);
    c.lineWidth = 5; c.beginPath(); c.moveTo(x + w / 2, y); c.lineTo(x + w / 2, y + h); c.moveTo(x, y + h / 2); c.lineTo(x + w, y + h / 2); c.stroke();
    // mullions
    c.lineWidth = 2; c.strokeStyle = 'rgba(20,28,50,.85)';
    for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(x + (w / 4) * i, y); c.lineTo(x + (w / 4) * i, y + h); c.stroke(); }
  };
  win(38, fy - 382, 150, 132); win(292, fy - 382, 150, 132);
  // light shafts from windows
  for (const wx of [110, 365]) {
    const g = c.createLinearGradient(wx, fy - 380, wx - 60, fy);
    g.addColorStop(0, 'rgba(255,190,110,.24)'); g.addColorStop(1, 'rgba(255,190,110,0)');
    c.fillStyle = g; poly(c, [[wx - 72, fy - 380], [wx + 72, fy - 380], [wx - 10, fy], [wx - 230, fy]]); c.fill();
  }

  // hanging lights
  for (const lx of [132, 348]) {
    const ly = fy - 470;
    c.strokeStyle = '#0b1020'; c.lineWidth = 3; c.beginPath(); c.moveTo(lx, 0); c.lineTo(lx, ly); c.stroke();
    c.fillStyle = '#2c3654'; poly(c, [[lx - 34, ly + 22], [lx - 16, ly], [lx + 16, ly], [lx + 34, ly + 22]]); c.fill();
    c.fillStyle = '#ffe6a8'; c.beginPath(); c.ellipse(lx, ly + 24, 24, 6, 0, 0, TAU); c.fill();
    glow(c, lx, ly + 30, 120, '#ffb765', 0.28);
  }

  // shelves & crates (back)
  c.fillStyle = 'rgba(10,14,28,.55)'; c.fillRect(0, fy - 190, W, 190);
  const crate = (x, y, w, h, base, mark = true) => {
    c.fillStyle = lin(c, x, y, x, y + h, [[0, base], [1, '#0e1322']]); rr(c, x, y, w, h, 5); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 2; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.14)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 5, y + 5); c.lineTo(x + w - 5, y + 5); c.stroke();
    c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 4, y + 4); c.lineTo(x + w - 4, y + h - 4); c.moveTo(x + w - 4, y + 4); c.lineTo(x + 4, y + h - 4); c.stroke();
    if (mark) { c.fillStyle = 'rgba(255,181,101,.42)'; c.fillRect(x + w / 2 - 12, y + h / 2 - 6, 24, 12); }
  };
  crate(8, fy - 96, 84, 96, '#7a4a2c'); crate(94, fy - 66, 66, 66, '#60402a'); crate(18, fy - 150, 58, 54, '#86603c');
  crate(404, fy - 116, 72, 116, '#6b3f27'); crate(334, fy - 58, 68, 58, '#7a4a2c'); crate(382, fy - 166, 76, 50, '#5a3a28');
  // barrels
  for (const [bx, by, bw, bh, col] of [[168, fy - 70, 40, 70, '#8a3b2e'], [204, fy - 58, 34, 58, '#3f6f8f'], [270, fy - 74, 42, 74, '#5f7a3a']]) {
    c.fillStyle = lin(c, bx, 0, bx + bw, 0, [[0, '#151a2a'], [0.35, col], [1, '#121624']]); rr(c, bx, by, bw, bh, 8); c.fill();
    c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(bx + 3, by + 10, bw - 6, 4); c.fillRect(bx + 3, by + bh - 16, bw - 6, 4);
  }
  // floor
  c.fillStyle = lin(c, 0, fy, 0, H, [[0, '#474d68'], [0.3, '#313650'], [1, '#151827']]);
  c.fillRect(0, fy, W, H - fy);
  // hazard stripe on lip
  c.save(); c.beginPath(); c.rect(0, fy, W, 12); c.clip();
  c.fillStyle = '#1c1e2b'; c.fillRect(0, fy, W, 12);
  c.fillStyle = '#f2b632'; for (let x = -20; x < W + 20; x += 34) { poly(c, [[x, fy + 12], [x + 16, fy + 12], [x + 28, fy], [x + 12, fy]]); c.fill(); }
  c.restore();
  c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(0, fy + 12, W, 2);
  c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = 2;
  for (let i = 0; i <= 6; i++) { c.beginPath(); c.moveTo(W / 2 + (i - 3) * 140, fy + 12); c.lineTo(W / 2 + (i - 3) * 260, H); c.stroke(); }
  for (const gy of [fy + 46, fy + 96, fy + 160, fy + 240]) { c.beginPath(); c.moveTo(0, gy); c.lineTo(W, gy); c.stroke(); }
  // chains + hook silhouettes framing top corners
  c.strokeStyle = 'rgba(6,9,18,.75)'; c.lineWidth = 5; c.setLineDash([9, 6]);
  c.beginPath(); c.moveTo(26, 0); c.lineTo(26, fy - 520); c.moveTo(454, 0); c.lineTo(454, fy - 470); c.stroke(); c.setLineDash([]);
  for (const [cx, cy] of [[26, fy - 520], [454, fy - 470]]) {
    c.fillStyle = '#1a2036'; c.beginPath(); c.arc(cx, cy + 12, 12, 0, TAU); c.fill();
    c.strokeStyle = '#39456b'; c.lineWidth = 4; c.beginPath(); c.arc(cx, cy + 12, 8, 0.3, 4.2); c.stroke();
  }
}

// ───────────────────────────── ROOFTOP ─────────────────────────────
function paintRooftop(c, W, H, fy) {
  const rnd = mulberry(202);
  c.fillStyle = lin(c, 0, 0, 0, fy, [[0, '#1f1242'], [0.28, '#5a2468'], [0.55, '#c0446b'], [0.78, '#ff8657'], [1, '#ffd166']]);
  c.fillRect(0, 0, W, fy);
  stars(c, rnd, 36, fy * 0.34, 0.7);
  // sun
  const sunX = 336, sunY = fy - 196;
  glow(c, sunX, sunY, 190, '#ffd166', 0.55);
  const sg = c.createLinearGradient(0, sunY - 74, 0, sunY + 74); sg.addColorStop(0, '#fff3b0'); sg.addColorStop(1, '#ff7e5f');
  c.fillStyle = sg; c.beginPath(); c.arc(sunX, sunY, 72, 0, TAU); c.fill();
  // clouds
  for (const [cx, cy, cw, col] of [[92, 150, 150, 'rgba(255,170,150,.3)'], [300, 92, 190, 'rgba(255,200,160,.22)'], [410, 240, 140, 'rgba(255,150,130,.3)'], [140, 320, 210, 'rgba(255,190,120,.28)']]) {
    c.fillStyle = col;
    for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(cx + i * cw * 0.22 - cw * 0.3, cy + Math.sin(i * 2) * 5, cw * 0.3, 11 + (i % 2) * 5, 0, 0, TAU); c.fill(); }
  }
  // far skyline
  const skyline = (baseY, minH, maxH, col, lit, wMin = 24, wMax = 54) => {
    let x = -10;
    while (x < W + 10) {
      const w = wMin + rnd() * (wMax - wMin), h = minH + rnd() * (maxH - minH);
      c.fillStyle = col; c.fillRect(x, baseY - h, w, h + 4);
      if (rnd() < 0.3) c.fillRect(x + w * 0.35, baseY - h - 14, w * 0.3, 14);
      if (lit) {
        for (let wy = baseY - h + 8; wy < baseY - 8; wy += 11) for (let wx = x + 5; wx < x + w - 5; wx += 9) {
          if (rnd() < 0.36) { c.fillStyle = rnd() < 0.5 ? 'rgba(255,214,120,.78)' : 'rgba(255,170,120,.65)'; c.fillRect(wx, wy, 4, 5); }
        }
      }
      x += w + 1 + rnd() * 5;
    }
  };
  skyline(fy - 36, 60, 150, '#4a1f5c', true);
  skyline(fy - 22, 34, 96, '#2a123f', true, 34, 64);
  // water tower on a far roof
  c.fillStyle = '#241038'; c.fillRect(64, fy - 132, 64, 46); c.beginPath(); c.moveTo(58, fy - 132); c.lineTo(96, fy - 160); c.lineTo(134, fy - 132); c.closePath(); c.fill();
  c.fillRect(70, fy - 88, 5, 56); c.fillRect(117, fy - 88, 5, 56); c.strokeStyle = '#241038'; c.lineWidth = 3; c.beginPath(); c.moveTo(72, fy - 62); c.lineTo(118, fy - 88); c.moveTo(118, fy - 62); c.lineTo(72, fy - 88); c.stroke();
  // rooftop ledge
  c.fillStyle = '#2c1840'; c.fillRect(0, fy - 34, W, 34);
  c.fillStyle = 'rgba(255,160,110,.35)'; c.fillRect(0, fy - 34, W, 3);
  // railing
  c.strokeStyle = '#1b0f2c'; c.lineWidth = 5;
  c.beginPath(); c.moveTo(0, fy - 78); c.lineTo(W, fy - 78); c.stroke();
  c.lineWidth = 3.5;
  for (let x = 10; x < W; x += 34) { c.beginPath(); c.moveTo(x, fy - 78); c.lineTo(x, fy - 34); c.stroke(); }
  c.fillStyle = '#1b0f2c'; for (const px of [0, 168, 336, 476]) c.fillRect(px - 5, fy - 86, 10, 52);
  // AC units + vent
  c.fillStyle = '#3b2456'; rr(c, 356, fy - 74, 82, 40, 6); c.fill();
  c.fillStyle = '#1d102e'; c.beginPath(); c.arc(380, fy - 54, 15, 0, TAU); c.fill();
  c.strokeStyle = '#68518a'; c.lineWidth = 2.5; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(380, fy - 54); c.lineTo(380 + Math.cos(i * 2.1) * 12, fy - 54 + Math.sin(i * 2.1) * 12); c.stroke(); }
  c.fillStyle = '#1d102e'; for (let i = 0; i < 4; i++) c.fillRect(402, fy - 68 + i * 8, 28, 3);
  // antenna
  c.strokeStyle = '#1b0f2c'; c.lineWidth = 4; c.beginPath(); c.moveTo(300, fy - 34); c.lineTo(300, fy - 150); c.stroke();
  c.lineWidth = 2.5; for (const [ly, lw] of [[fy - 118, 30], [fy - 132, 22], [fy - 144, 14]]) { c.beginPath(); c.moveTo(300 - lw / 2, ly); c.lineTo(300 + lw / 2, ly); c.stroke(); }
  c.fillStyle = '#ff5a6e'; c.beginPath(); c.arc(300, fy - 154, 4, 0, TAU); c.fill(); glow(c, 300, fy - 154, 26, '#ff5a6e', 0.5);
  // floor
  c.fillStyle = lin(c, 0, fy, 0, H, [[0, '#4a3358'], [0.35, '#2f2040'], [1, '#170f24']]);
  c.fillRect(0, fy, W, H - fy);
  c.fillStyle = 'rgba(255,170,120,.4)'; c.fillRect(0, fy, W, 3);
  c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 2;
  for (let i = 0; i <= 6; i++) { c.beginPath(); c.moveTo(W / 2 + (i - 3) * 130, fy); c.lineTo(W / 2 + (i - 3) * 250, H); c.stroke(); }
  for (const gy of [fy + 50, fy + 110, fy + 186, fy + 280]) { c.beginPath(); c.moveTo(0, gy); c.lineTo(W, gy); c.stroke(); }
  // puddles reflecting sunset
  for (const [px, py, prx, pry] of [[110, fy + 70, 70, 10], [360, fy + 130, 86, 12], [220, fy + 200, 100, 14]]) {
    const pg = c.createRadialGradient(px, py, 2, px, py, prx);
    pg.addColorStop(0, 'rgba(255,170,110,.32)'); pg.addColorStop(1, 'rgba(255,170,110,0)');
    c.fillStyle = pg; c.beginPath(); c.ellipse(px, py, prx, pry, 0, 0, TAU); c.fill();
  }
}

// ───────────────────────────── FROZEN PEAK ─────────────────────────────
function paintFrozen(c, W, H, fy) {
  const rnd = mulberry(303);
  c.fillStyle = lin(c, 0, 0, 0, fy, [[0, '#06162d'], [0.35, '#0f3052'], [0.7, '#2f6f96'], [1, '#a5def2']]);
  c.fillRect(0, 0, W, fy);
  stars(c, rnd, 60, fy * 0.5, 0.85);
  // moon
  glow(c, 372, 136, 130, '#cfefff', 0.4);
  c.fillStyle = '#eef9ff'; c.beginPath(); c.arc(372, 136, 44, 0, TAU); c.fill();
  c.fillStyle = 'rgba(140,180,210,.35)'; c.beginPath(); c.arc(360, 124, 9, 0, TAU); c.arc(386, 150, 6, 0, TAU); c.arc(376, 118, 4, 0, TAU); c.fill();
  // aurora ribbons
  for (const [y0, amp, col, off] of [[120, 34, '#5dffc0', 0], [168, 42, '#6ad7ff', 1.4], [210, 30, '#b28cff', 2.6]]) {
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 3; k++) {
      c.strokeStyle = rgba(col, 0.1 - k * 0.022); c.lineWidth = 26 - k * 6; c.lineCap = 'round';
      c.beginPath();
      for (let x = -20; x <= W + 20; x += 24) {
        const y = y0 + Math.sin(x * 0.016 + off + k * 0.3) * amp + Math.sin(x * 0.04 + off * 2) * 10 + k * 10;
        if (x === -20) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
    }
    c.restore();
  }
  // far mountains
  const peak = (pts, base, fillStops, snow) => {
    c.fillStyle = lin(c, 0, Math.min(...pts.map(p => p[1])), 0, base, fillStops);
    poly(c, [[0, base], ...pts, [W, base]]); c.fill();
    if (snow) {
      for (const [px, py, pw] of snow) {
        c.fillStyle = 'rgba(235,248,255,.82)';
        poly(c, [[px, py], [px - pw, py + pw * 0.72], [px - pw * 0.45, py + pw * 0.56], [px - pw * 0.1, py + pw * 0.8], [px + pw * 0.32, py + pw * 0.52], [px + pw * 0.82, py + pw * 0.76]]); c.fill();
      }
    }
  };
  peak([[30, fy - 190], [118, fy - 320], [190, fy - 200], [262, fy - 290], [350, fy - 180], [430, fy - 270], [480, fy - 200]], fy - 30,
    [[0, '#6f9fc4'], [1, '#3d6d96']], [[118, fy - 320, 34], [262, fy - 290, 26], [430, fy - 270, 28]]);
  peak([[-20, fy - 110], [70, fy - 240], [160, fy - 130], [246, fy - 210], [330, fy - 120], [420, fy - 230], [510, fy - 130]], fy - 14,
    [[0, '#3f6f99'], [1, '#1d4368']], [[70, fy - 240, 32], [246, fy - 210, 26], [420, fy - 230, 34]]);
  // pine trees along the horizon
  const pine = (x, base, h, col) => {
    c.fillStyle = '#122c47'; c.fillRect(x - 2.5, base - h * 0.2, 5, h * 0.22);
    c.fillStyle = col;
    for (let k = 0; k < 3; k++) {
      const yy = base - h * 0.16 - k * h * 0.25, ww = h * 0.3 * (1 - k * 0.2);
      poly(c, [[x, yy - h * 0.42], [x - ww, yy], [x + ww, yy]]); c.fill();
      c.fillStyle = 'rgba(225,245,255,.55)'; poly(c, [[x, yy - h * 0.42], [x - ww * 0.4, yy - h * 0.16], [x + ww * 0.1, yy - h * 0.2]]); c.fill();
      c.fillStyle = col;
    }
  };
  for (const [x, h] of [[18, 86], [52, 62], [98, 74], [300, 58], [342, 78], [452, 92], [478, 66]]) pine(x, fy - 8, h, '#173a5c');
  // snow bank at horizon
  c.fillStyle = '#d8f1fc'; c.beginPath(); c.moveTo(0, fy); c.lineTo(0, fy - 16);
  for (let x = 0; x <= W; x += 30) c.quadraticCurveTo(x + 15, fy - 22 - Math.sin(x * 0.05) * 8, x + 30, fy - 12);
  c.lineTo(W, fy); c.closePath(); c.fill();
  // floor: polished ice
  c.fillStyle = lin(c, 0, fy, 0, H, [[0, '#b9e6fb'], [0.3, '#6db9e2'], [0.75, '#2b6c9c'], [1, '#143c64']]);
  c.fillRect(0, fy, W, H - fy);
  // ice reflections
  for (const [x, w] of [[70, 70], [210, 110], [370, 84]]) {
    const g = c.createLinearGradient(0, fy, 0, fy + 200); g.addColorStop(0, 'rgba(255,255,255,.34)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; poly(c, [[x, fy], [x + w, fy], [x + w + 60, fy + 210], [x + 40, fy + 210]]); c.fill();
  }
  // cracks
  c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2; c.lineJoin = 'round';
  for (const [sx, sy] of [[90, fy + 36], [300, fy + 62], [190, fy + 128], [400, fy + 156]]) {
    c.beginPath(); c.moveTo(sx, sy);
    for (let k = 0; k < 4; k++) c.lineTo(sx + (rnd() - 0.5) * 90, sy + 14 + k * 14 + rnd() * 12);
    c.stroke();
  }
  c.fillStyle = 'rgba(255,255,255,.65)'; c.fillRect(0, fy, W, 2.5);
}

// ───────────────────────────── LAVA LAB ─────────────────────────────
function paintLava(c, W, H, fy) {
  const rnd = mulberry(404);
  c.fillStyle = lin(c, 0, 0, 0, fy, [[0, '#140509'], [0.45, '#3a0d14'], [0.8, '#7a1d1a'], [1, '#ff6a1f']]);
  c.fillRect(0, 0, W, fy);
  // smoke clouds
  for (const [cx, cy, cr, a] of [[90, 90, 130, 0.22], [360, 60, 150, 0.2], [240, 170, 190, 0.14]]) {
    const g = c.createRadialGradient(cx, cy, 10, cx, cy, cr); g.addColorStop(0, `rgba(20,8,14,${a + 0.15})`); g.addColorStop(1, 'rgba(20,8,14,0)');
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, cr, 0, TAU); c.fill();
  }
  glow(c, W / 2, fy, 330, '#ff5a1f', 0.35);
  // volcano
  c.fillStyle = lin(c, 0, fy - 270, 0, fy, [[0, '#3a1a24'], [1, '#1c0b12']]);
  poly(c, [[40, fy], [180, fy - 250], [210, fy - 262], [226, fy - 250], [250, fy - 262], [266, fy - 250], [400, fy], [40, fy]]); c.fill();
  // crater glow + lava streams
  glow(c, 232, fy - 256, 86, '#ffb21c', 0.7);
  c.strokeStyle = '#ffb21c'; c.lineWidth = 5; c.lineCap = 'round';
  c.beginPath(); c.moveTo(224, fy - 252); c.quadraticCurveTo(204, fy - 180, 236, fy - 130); c.quadraticCurveTo(258, fy - 90, 246, fy - 40); c.stroke();
  c.beginPath(); c.moveTo(240, fy - 254); c.quadraticCurveTo(262, fy - 196, 300, fy - 150); c.quadraticCurveTo(330, fy - 110, 356, fy - 50); c.stroke();
  c.strokeStyle = '#ffe066'; c.lineWidth = 2; c.stroke();
  // secondary peaks
  c.fillStyle = '#1f0c14'; poly(c, [[300, fy], [420, fy - 170], [480, fy - 190], [480, fy]]); c.fill();
  // lava lake band
  c.fillStyle = lin(c, 0, fy - 54, 0, fy, [[0, '#ffb21c'], [0.5, '#ff6a1f'], [1, '#c2311a']]);
  c.fillRect(0, fy - 50, W, 50);
  for (let i = 0; i < 14; i++) { c.fillStyle = `rgba(255,230,120,${0.15 + rnd() * 0.25})`; c.beginPath(); c.ellipse(rnd() * W, fy - 46 + rnd() * 40, 18 + rnd() * 30, 2.5 + rnd() * 2, 0, 0, TAU); c.fill(); }
  // basalt rock islands in the lava
  c.fillStyle = '#1c0c12'; for (const [x, w, h] of [[40, 70, 26], [200, 46, 18], [390, 86, 30], [300, 34, 14]]) { poly(c, [[x, fy - 30], [x + w * 0.2, fy - 30 - h], [x + w * 0.8, fy - 30 - h * 0.8], [x + w, fy - 30]]); c.fill(); }
  // stalactites from ceiling
  c.fillStyle = '#180a10';
  for (let x = -10; x < W + 20; x += 38) { const w = 22 + rnd() * 22, h = 26 + rnd() * 62; poly(c, [[x, 0], [x + w, 0], [x + w * 0.55, h], [x + w * 0.2, h * 0.5]]); c.fill(); }
  // floor: basalt
  c.fillStyle = lin(c, 0, fy, 0, H, [[0, '#341b1d'], [0.4, '#201014'], [1, '#0c0608']]);
  c.fillRect(0, fy, W, H - fy);
  c.fillStyle = 'rgba(255,140,60,.55)'; c.fillRect(0, fy, W, 3);
  // glowing cracks in floor
  for (const [sx, sy, len] of [[40, fy + 40, 110], [180, fy + 74, 150], [350, fy + 48, 120], [100, fy + 150, 170], [300, fy + 170, 130]]) {
    c.strokeStyle = 'rgba(255,120,40,.28)'; c.lineWidth = 8; c.beginPath(); c.moveTo(sx, sy);
    const pts = [[sx, sy]]; for (let k = 0; k < 4; k++) pts.push([sx + (k + 1) * len / 4 + (rnd() - 0.5) * 24, sy + (rnd() - 0.5) * 20 + (k % 2 ? 8 : -6)]);
    pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : null); c.stroke();
    c.strokeStyle = 'rgba(255,210,90,.85)'; c.lineWidth = 2.2; c.stroke();
  }
}

// ───────────────────────────── ORBIT STATION ─────────────────────────────
function paintSpace(c, W, H, fy) {
  const rnd = mulberry(505);
  c.fillStyle = lin(c, 0, 0, 0, fy, [[0, '#030616'], [0.5, '#0b0f36'], [1, '#22185a']]);
  c.fillRect(0, 0, W, fy);
  stars(c, rnd, 130, fy - 40, 1);
  for (let i = 0; i < 14; i++) { const x = rnd() * W, y = rnd() * fy * 0.85, r = 6 + rnd() * 10; glow(c, x, y, r, '#9fd8ff', 0.5); }
  // nebula
  glow(c, 110, 190, 220, '#5b3bd6', 0.4); glow(c, 380, 300, 250, '#1f7aa8', 0.34); glow(c, 240, 120, 180, '#b23bd6', 0.2);
  // ringed planet
  const px = 350, py = fy - 300, pr = 66;
  glow(c, px, py, 150, '#7df9ff', 0.22);
  c.save(); c.translate(px, py); c.rotate(-0.32);
  c.strokeStyle = 'rgba(255,190,120,.6)'; c.lineWidth = 7; c.beginPath(); c.ellipse(0, 0, pr * 1.9, pr * 0.5, 0, 0, TAU); c.stroke();
  c.strokeStyle = 'rgba(255,225,170,.35)'; c.lineWidth = 3; c.beginPath(); c.ellipse(0, 0, pr * 2.2, pr * 0.6, 0, 0, TAU); c.stroke();
  const pg = c.createRadialGradient(-pr * 0.35, -pr * 0.35, 6, 0, 0, pr); pg.addColorStop(0, '#ffd29a'); pg.addColorStop(0.45, '#ff8a5c'); pg.addColorStop(1, '#5a2470');
  c.fillStyle = pg; c.beginPath(); c.arc(0, 0, pr, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,240,200,.25)'; c.beginPath(); c.ellipse(-10, 12, pr * 0.8, 9, 0.1, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(255,200,140,.5)'; c.lineWidth = 6; c.beginPath(); c.ellipse(0, 0, pr * 1.9, pr * 0.5, 0, -0.2, Math.PI + 0.2); c.stroke();
  c.restore();
  // small moon
  glow(c, 82, 132, 60, '#9fb6ff', 0.3); c.fillStyle = '#cdd6f5'; c.beginPath(); c.arc(82, 132, 22, 0, TAU); c.fill();
  c.fillStyle = 'rgba(110,120,170,.5)'; c.beginPath(); c.arc(74, 126, 5, 0, TAU); c.arc(90, 138, 3.5, 0, TAU); c.fill();
  // hangar frame pillars
  for (const side of [0, 1]) {
    const x = side ? W - 30 : 0;
    c.fillStyle = lin(c, x, 0, x + 30, 0, side ? [[0, '#0f1530'], [1, '#28335e']] : [[0, '#28335e'], [1, '#0f1530']]);
    c.fillRect(x, 0, 30, fy);
    c.fillStyle = 'rgba(125,249,255,.5)'; c.fillRect(side ? W - 34 : 30, 0, 4, fy);
    c.fillStyle = 'rgba(125,249,255,.75)'; for (let y = 40; y < fy - 20; y += 70) { rr(c, side ? W - 55 : 10, y, 15, 30, 4); c.fill(); }
    c.strokeStyle = 'rgba(10,14,32,.9)'; c.lineWidth = 2; for (let y = 90; y < fy; y += 70) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 30, y); c.stroke(); }
  }
  // overhead truss
  c.fillStyle = '#0c1230'; c.fillRect(0, 0, W, 26);
  c.strokeStyle = '#27315e'; c.lineWidth = 3; c.beginPath();
  for (let x = 0; x < W; x += 40) { c.moveTo(x, 26); c.lineTo(x + 20, 8); c.lineTo(x + 40, 26); }
  c.stroke();
  // floor deck
  c.fillStyle = lin(c, 0, fy, 0, H, [[0, '#232e5c'], [0.3, '#141c40'], [1, '#070b20']]);
  c.fillRect(0, fy, W, H - fy);
  const lg = c.createLinearGradient(0, fy, 0, fy + 10); lg.addColorStop(0, '#7df9ff'); lg.addColorStop(1, 'rgba(125,249,255,0)');
  c.fillStyle = lg; c.fillRect(0, fy, W, 10);
  c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(0, fy, W, 2);
  // deck plates perspective
  c.strokeStyle = 'rgba(125,249,255,.18)'; c.lineWidth = 2;
  for (let i = 0; i <= 6; i++) { c.beginPath(); c.moveTo(W / 2 + (i - 3) * 120, fy); c.lineTo(W / 2 + (i - 3) * 240, H); c.stroke(); }
  for (const gy of [fy + 48, fy + 104, fy + 176, fy + 262]) { c.beginPath(); c.moveTo(30, gy); c.lineTo(W - 30, gy); c.stroke(); }
  for (const [gx, gy] of [[86, fy + 78], [240, fy + 130], [392, fy + 92], [150, fy + 200], [330, fy + 220]]) { c.fillStyle = 'rgba(255,255,255,.1)'; rr(c, gx - 34, gy - 12, 68, 24, 6); c.fill(); c.fillStyle = 'rgba(255,180,80,.85)'; c.beginPath(); c.arc(gx - 22, gy, 3, 0, TAU); c.fill(); c.fillStyle = 'rgba(125,249,255,.85)'; c.beginPath(); c.arc(gx + 22, gy, 3, 0, TAU); c.fill(); }
}

// ───────────────────────────── TOY FACTORY ─────────────────────────────
function paintToy(c, W, H, fy) {
  const rnd = mulberry(606);
  c.fillStyle = lin(c, 0, 0, 0, fy, [[0, '#2e1766'], [0.35, '#64258c'], [0.68, '#e3529b'], [1, '#ffb27a']]);
  c.fillRect(0, 0, W, fy);
  // polka dots
  for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(255,255,255,${0.05 + rnd() * 0.07})`; c.beginPath(); c.arc(rnd() * W, rnd() * fy, 10 + rnd() * 26, 0, TAU); c.fill(); }
  glow(c, W / 2, fy, 300, '#ffe066', 0.25);
  // bunting flags
  const flagCols = ['#ffe066', '#7df9ff', '#ff5d8f', '#7dff8a', '#ffffff'];
  for (let k = 0; k < 2; k++) {
    const y0 = 14 + k * 16;
    c.strokeStyle = 'rgba(20,10,40,.65)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, y0); c.quadraticCurveTo(W / 2, y0 + 46 + k * 12, W, y0); c.stroke();
    for (let i = 0; i < 13; i++) {
      const t = (i + 0.5) / 13; const x = t * W; const y = y0 + Math.sin(t * Math.PI) * (44 + k * 9);
      c.fillStyle = flagCols[(i + k * 2) % flagCols.length]; poly(c, [[x - 15, y], [x + 15, y], [x, y + 30]]); c.fill();
      c.fillStyle = 'rgba(0,0,0,.16)'; poly(c, [[x + 15, y], [x, y + 30], [x + 4, y]]); c.fill();
    }
  }
  // giant gears
  const gear = (gx, gy, gr, teeth, col, rot) => {
    c.save(); c.translate(gx, gy); c.rotate(rot);
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < teeth * 2; i++) { const a = i * Math.PI / teeth, r = i % 2 ? gr * 0.82 : gr; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); }
    c.closePath(); c.fill();
    c.fillStyle = 'rgba(20,10,40,.8)'; c.beginPath(); c.arc(0, 0, gr * 0.34, 0, TAU); c.fill();
    c.fillStyle = col; c.beginPath(); c.arc(0, 0, gr * 0.2, 0, TAU); c.fill();
    c.restore();
  };
  gear(56, fy - 210, 78, 10, '#ffd166', 0.2); gear(126, fy - 150, 52, 8, '#7df9ff', 0.5);
  gear(432, fy - 240, 86, 11, '#ff7eb6', 0.1); gear(372, fy - 160, 48, 8, '#7dff8a', 0.4);
  // giant toy blocks
  const block = (x, y, s, col, shade, letter) => {
    c.fillStyle = shade; rr(c, x, y, s, s, 10); c.fill();
    c.fillStyle = col; rr(c, x + 3, y + 3, s - 6, s - 14, 9); c.fill();
    c.fillStyle = 'rgba(255,255,255,.28)'; rr(c, x + 10, y + 9, s - 20, 10, 5); c.fill();
    c.fillStyle = 'rgba(20,10,40,.55)'; c.font = `900 ${Math.round(s * 0.5)}px ${'Arial Black, sans-serif'}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(letter, x + s / 2, y + s / 2 - 4);
  };
  block(18, fy - 96, 86, '#ffd166', '#c98a1a', 'A'); block(96, fy - 64, 60, '#7df9ff', '#2a9cc0', 'B');
  block(384, fy - 92, 80, '#7dff8a', '#2f9a54', 'C');
  // balloons
  for (const [bx, by, col] of [[150, fy - 330, '#ff5d8f'], [190, fy - 372, '#ffe066'], [332, fy - 350, '#7df9ff'], [300, fy - 400, '#b388ff']]) {
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(bx, by + 34); c.quadraticCurveTo(bx + 10, by + 80, bx - 6, by + 118); c.stroke();
    const bg = c.createRadialGradient(bx - 10, by - 12, 3, bx, by, 36); bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.25, col); bg.addColorStop(1, rgba(col, 0.75));
    c.fillStyle = bg; c.beginPath(); c.ellipse(bx, by, 28, 34, 0, 0, TAU); c.fill();
    c.fillStyle = col; poly(c, [[bx - 5, by + 33], [bx + 5, by + 33], [bx, by + 42]]); c.fill();
  }
  // soft clouds of cotton candy near horizon
  for (const [cx, cy, cw, col] of [[70, fy - 60, 150, 'rgba(255,230,255,.4)'], [380, fy - 80, 170, 'rgba(255,220,240,.35)'], [230, fy - 44, 190, 'rgba(255,240,220,.35)']]) {
    c.fillStyle = col; for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(cx + (i - 2) * cw * 0.2, cy + Math.sin(i * 1.9) * 7, cw * 0.22, 24, 0, 0, TAU); c.fill(); }
  }
  // floor: bouncy conveyor
  c.fillStyle = lin(c, 0, fy, 0, H, [[0, '#ff7eb6'], [0.3, '#b23a86'], [0.72, '#5a1d70'], [1, '#2a0f45']]);
  c.fillRect(0, fy, W, H - fy);
  // conveyor belt stripes
  c.save(); c.beginPath(); c.rect(0, fy + 6, W, 54); c.clip();
  for (let x = -80; x < W + 80; x += 64) { c.fillStyle = (x / 64) % 2 ? 'rgba(255,224,102,.75)' : 'rgba(255,126,182,.8)'; poly(c, [[x, fy + 60], [x + 32, fy + 60], [x + 62, fy + 6], [x + 30, fy + 6]]); c.fill(); }
  c.restore();
  c.fillStyle = '#ffd166'; c.fillRect(0, fy, W, 8);
  c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, fy + 8, W, 3);
  c.fillStyle = '#ffe9a8'; for (let x = 14; x < W; x += 34) { c.beginPath(); c.arc(x, fy + 34, 4.5, 0, TAU); c.fill(); }
  // lower floor
  c.fillStyle = lin(c, 0, fy + 60, 0, H, [[0, '#3a1658'], [1, '#170a2c']]);
  c.fillRect(0, fy + 60, W, H - fy - 60);
  c.strokeStyle = 'rgba(255,255,255,.09)'; c.lineWidth = 2;
  for (let i = 0; i <= 6; i++) { c.beginPath(); c.moveTo(W / 2 + (i - 3) * 130, fy + 60); c.lineTo(W / 2 + (i - 3) * 250, H); c.stroke(); }
  for (const gy of [fy + 108, fy + 170, fy + 250]) { c.beginPath(); c.moveTo(0, gy); c.lineTo(W, gy); c.stroke(); }
  // stars decals
  for (const [sx, sy, r, col] of [[40, fy + 96, 12, 'rgba(255,224,102,.5)'], [430, fy + 130, 16, 'rgba(125,249,255,.45)'], [250, fy + 190, 11, 'rgba(255,255,255,.3)']]) {
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 ? r * 0.45 : r; const x = sx + Math.cos(a) * rr2, y = sy + Math.sin(a) * rr2; if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); }
    c.closePath(); c.fill();
  }
}

const PAINTERS = { warehouse: paintWarehouse, rooftop: paintRooftop, frozen: paintFrozen, lava: paintLava, space: paintSpace, toy: paintToy };

export function paintArenaBg(arenaId, W, H, fy, bgScale = 1) {
  const cvs = document.createElement('canvas');
  cvs.width = Math.round(W * bgScale); cvs.height = Math.round(H * bgScale);
  const c = cvs.getContext('2d');
  c.scale(bgScale, bgScale);
  (PAINTERS[arenaId] || paintWarehouse)(c, W, H, fy);
  vignette(c, W, H, fy);
  return cvs;
}
